# ingestion_engine.py
import fitz  # PyMuPDF
import json
import re
from groq import Groq
from enrichment_engine import generate_stable_id

INGESTION_MODEL = "llama-3.3-70b-versatile"
MAX_TEXT_TOKENS = 6000  # ~24000 chars before chunking fallback

def extract_text_from_pdf(file_bytes: bytes) -> str:
    """
    PyMuPDF extraction preserving reading order and block structure.
    Returns clean text with section boundaries intact.
    """
    doc = fitz.open(stream=file_bytes, filetype="pdf")
    sections =[]
    
    for page in doc:
        # Extract text blocks sorted by vertical position (reading order)
        blocks = page.get_text("blocks", sort=True)
        page_text = ""
        for block in blocks:
            if block[6] == 0:  # text block, not an image
                text = block[4].strip()
                if text:
                    page_text += text + "\n"
        sections.append(page_text)
    
    return "\n\n--- PAGE BREAK ---\n\n".join(sections)

def extract_urls_from_pdf(file_bytes: bytes) -> dict:
    """
    Extract clickable URLs — LinkedIn, GitHub, portfolio links.
    pdfplumber misses these entirely. PyMuPDF reads them from annotations.
    """
    doc = fitz.open(stream=file_bytes, filetype="pdf")
    urls = {"linkedin": "", "github": "", "other":[]}
    
    for page in doc:
        for link in page.get_links():
            uri = link.get("uri", "")
            if not uri:
                continue
            if "linkedin.com" in uri:
                urls["linkedin"] = uri
            elif "github.com" in uri:
                urls["github"] = uri
            elif uri.startswith("http"):
                urls["other"].append(uri)
    
    return urls

def parse_cv_with_llm(text: str, urls: dict, client: Groq) -> dict:
    """
    Single 70B call to extract structured profile from CV text.
    Schema enforced strictly — no optional fields.
    """
    prompt = f"""
    Extract this CV/Resume into a strict JSON object.
    
    EXTRACTED URLS (use these for contact info — more reliable than text):
    LinkedIn: {urls.get('linkedin', '')}
    GitHub: {urls.get('github', '')}
    
    CV TEXT:
    {text}
    
    RETURN ONLY this JSON schema, no other text:
    {{
      "personal_info": {{
        "name": "Full Name",
        "contact": {{
          "email": "email@example.com",
          "phone": "+1 234 567 8900",
          "linkedin": "{urls.get('linkedin', '')}",
          "github": "{urls.get('github', '')}"
        }},
        "languages": ["English (Native)", "French (B2)"],
        "summary": "Professional summary if present, else empty string"
      }},
      "master_skills":[
        {{
          "category": "Category Name",
          "skills": ["Skill 1", "Skill 2"]
        }}
      ],
      "master_experience":[
        {{
          "company": "Company Name",
          "role": "Job Title - City",
          "dates": "Month Year - Month Year",
          "tags": [],
          "bullet_points_raw":[
            "Achievement or responsibility as written in CV"
          ]
        }}
      ],
      "education":[
        {{
          "School": "University Name",
          "Major": "Degree / Field of Study",
          "dates": "Year - Year"
        }}
      ]
    }}
    
    RULES:
    1. bullet_points_raw must extract exact facts from the text. If the CV uses paragraphs instead of bullets, split the paragraph into logical bullet points.
    2. CRITICAL: If a job has NO description text beneath it (only a title and dates), the bullet_points_raw array MUST BE EMPTY[]. DO NOT invent generic responsibilities.
    3. If a field is not present, use empty string "" or empty array[].
    4. Never invent information not present in the CV text.
    5. Categorize skills logically — Technical, Soft Skills, Languages, Tools etc.
    6. education goes inside personal_info.
    """
    
    response = client.chat.completions.create(
        model=INGESTION_MODEL,
        messages=[{"role": "user", "content": prompt}],
        response_format={"type": "json_object"},
        temperature=0.1  # Low temp for highly structured extraction
    )
    
    return json.loads(response.choices[0].message.content)

def inject_stable_ids(profile: dict) -> dict:
    """
    Attach stable IDs to every experience at ingestion time.
    IDs are deterministic — same company+role+dates always produces same ID.
    """
    experiences = profile.get("master_experience",[])
    for job in experiences:
        if "id" not in job:
            job["id"] = generate_stable_id(
                job.get("company", ""),
                job.get("role", ""),
                job.get("dates", "")
            )
    return profile

def validate_profile(profile: dict) -> list:
    """Returns list of warnings — not errors, never block the save."""
    warnings =[]
    if not profile.get("personal_info", {}).get("name"):
        warnings.append("No name detected")
    if not profile.get("master_experience"):
        warnings.append("No experience entries found")
    if not profile.get("master_skills"):
        warnings.append("No skills detected")
    return warnings

def process_uploaded_cv(file_bytes: bytes, client: Groq) -> dict:
    """
    Main entry point. Called by FastAPI route.
    Returns the complete structured profile ready for Master_Profile.json.
    """
    text = extract_text_from_pdf(file_bytes)
    urls = extract_urls_from_pdf(file_bytes)
    
    # Token guard — truncate if too long
    if len(text) > MAX_TEXT_TOKENS * 4:
        text = text[:MAX_TEXT_TOKENS * 4]
        print(f"⚠️  CV text truncated to {MAX_TEXT_TOKENS} tokens")
    
    profile = parse_cv_with_llm(text, urls, client)
    profile = inject_stable_ids(profile)
    
    # Normalize education into personal_info if LLM put it at top level
    if "education" in profile and "education" not in profile.get("personal_info", {}):
        profile["personal_info"]["education"] = profile.pop("education")
    elif "education" not in profile.get("personal_info", {}):
        profile["personal_info"]["education"] = []

    return profile