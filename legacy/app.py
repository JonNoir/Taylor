from dotenv import load_dotenv
load_dotenv()  # Line 1, before any other import

import streamlit as st
import json
import os
import pdfplumber
import ollama
import subprocess
from backend.ai_prompt import analyze_job_description, generate_tailored_cv
from backend.ai_guardrail import filter_context, sanitize_llm_output
from Job_scraper import fetch_jobs
from datetime import datetime
import re
from backend.config import can, get_limit
from datetime import date
from backend.ai_prompt import get_client, call_groq_with_resilience

# --- 1. CONFIGURATION & STATE ---
st.set_page_config(page_title="CV Master Manager", layout="wide")
MASTER_FILE = 'Master_Profile.json'

def load_data():
    if os.path.exists(MASTER_FILE):
        with open(MASTER_FILE, 'r', encoding='utf-8') as f:
            return json.load(f)
    return {"personal_info": {}, "master_skills": {}, "master_experience": []}

def save_data(data):
    with open(MASTER_FILE, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
    st.toast("✅ Master Profile Saved Successfully!")

# Initialize session state so data persists while clicking around
if 'cv_data' not in st.session_state:
    st.session_state.cv_data = load_data()

# --- 2. AI PDF INGESTION ---
def extract_cv_from_pdf(pdf_file):
    with st.spinner("Reading PDF..."):
        text = ""
        with pdfplumber.open(pdf_file) as pdf:
            for page in pdf.pages:
                page_text = page.extract_text()
                if page_text:
                    text += page_text + "\n"

    with st.spinner("AI is restructuring your profile..."):
        # FIX: Added "phone" field to the schema so it's captured from PDF
        prompt = f"""
        Extract the following resume text into a SINGLE strict JSON object.
        Ensure all quotes inside the text are properly escaped.
        Return ONLY the JSON. No conversational text.
        
      SCHEMA:
        {{
          "personal_info": {{
            "name": "",
            "contact": {{"email": "", "phone": "", "linkedin": "", "github": ""}},
            "languages": []
          }},
          "master_skills":[
            {{"category": "Example Category", "skills": ["Skill 1", "Skill 2"]}}
          ],
          "master_experience":[
            {{
              "company": "",
              "role": "",
              "dates": "",
              "tags": [],
              "bullet_points_raw":[]
            }}
          ]
        }}
        
        RESUME TEXT:
        {text}
        """

        try:
            response = ollama.generate(model='gemma4:e4b', prompt=prompt)
            raw_output = response['response']

            json_match = re.search(r'(\{.*\})', raw_output, re.DOTALL)
            if json_match:
                clean_json = json_match.group(1)
                clean_json = clean_json.replace("```json", "").replace("```", "").strip()
                return json.loads(clean_json)
            else:
                st.error("AI did not return a valid JSON structure. Try again.")
                return None

        except json.JSONDecodeError:
            st.error("AI Output was malformed. This usually happens with very long CVs. Try uploading page by page or using a shorter version.")
            st.code(raw_output)
            return None
        except Exception as e:
            st.error(f"Extraction Error: {e}")
            return None

# --- 3. UI LAYOUT ---
tab1, tab2, tab3, tab4, tab5 = st.tabs(["📥 Ingest PDF CV", "💼 Manage Experience", "🛠️ Manage Skills", "🚀 Tailor & Generate", "Global Job Search"])

# --- TAB 1: INGESTION ---
with tab1:
    st.header("Upload Existing CV")
    st.write("Upload a PDF to automatically extract experiences and skills using AI.")
    uploaded_file = st.file_uploader("Choose a PDF file", type="pdf")

    if uploaded_file is not None:
        if st.button("Extract with AI"):
            extracted_json = extract_cv_from_pdf(uploaded_file)
            if extracted_json:
                st.session_state.cv_data = extracted_json
                save_data(st.session_state.cv_data)
                st.success("CV Extracted and Loaded! Check the other tabs to review.")

# --- TAB 2: MANAGE EXPERIENCE ---
with tab2:
    st.header("Master Experience List")

    experiences = st.session_state.cv_data.get('master_experience', [])

    for i, job in enumerate(experiences):
        col_header, col_del = st.columns([0.9, 0.1])
        with col_header:
            expander_label = f"🏢 {job.get('company', 'New Company')} - {job.get('role', 'New Role')}"
            with st.expander(expander_label):
                c1, c2, c3 = st.columns(3)
                job['company'] = c1.text_input("Company", job.get('company', ''), key=f"comp_{i}")
                job['role'] = c2.text_input("Role", job.get('role', ''), key=f"role_{i}")
                job['dates'] = c3.text_input("Dates", job.get('dates', ''), key=f"dates_{i}")

                tags_str = ", ".join(job.get('tags', []))
                updated_tags = st.text_input("Focus Tags (e.g. Sales, Automation, Strategy)", tags_str, key=f"tags_{i}")
                job['tags'] = [t.strip() for t in updated_tags.split(",") if t.strip()]

                bullets_str = "\n".join(job.get('bullet_points_raw', []))
                updated_bullets = st.text_area("Raw Bullet Points", bullets_str, height=150, key=f"bull_{i}")
                job['bullet_points_raw'] = [b.strip() for b in updated_bullets.split('\n') if b.strip()]

        with col_del:
            if st.button("🗑️", key=f"delete_job_{i}", help="Delete this experience"):
                st.session_state.cv_data['master_experience'].pop(i)
                save_data(st.session_state.cv_data)
                st.rerun()

    if st.button("➕ Add New Job Experience"):
        new_job = {"company": "New Company", "role": "", "dates": "", "tags": [], "bullet_points_raw": []}
        st.session_state.cv_data['master_experience'].append(new_job)
        st.rerun()

# --- EDUCATION UI BLOCK ---
    st.divider()
    st.header("🎓 Education")
    
    # Safely initialize the education list if it doesn't exist
    if 'personal_info' not in st.session_state.cv_data:
        st.session_state.cv_data['personal_info'] = {}
    if 'education' not in st.session_state.cv_data['personal_info']:
        st.session_state.cv_data['personal_info']['education'] =[]

    education_list = st.session_state.cv_data['personal_info']['education']

    for i, edu in enumerate(education_list):
        col_header, col_del = st.columns([0.9, 0.1])
        with col_header:
            expander_label = f"🎓 {edu.get('School', 'New School')} - {edu.get('Major', 'Major')}"
            with st.expander(expander_label):
                c1, c2, c3 = st.columns(3)
                edu['School'] = c1.text_input("School", edu.get('School', ''), key=f"edu_school_{i}")
                edu['Major'] = c2.text_input("Major / Degree", edu.get('Major', ''), key=f"edu_major_{i}")
                edu['dates'] = c3.text_input("Dates", edu.get('dates', ''), key=f"edu_dates_{i}")

        with col_del:
            if st.button("🗑️", key=f"delete_edu_{i}", help="Delete this education"):
                st.session_state.cv_data['personal_info']['education'].pop(i)
                save_data(st.session_state.cv_data)
                st.rerun()

    if st.button("➕ Add New Education"):
        new_edu = {"School": "New School", "Major": "", "dates": ""}
        st.session_state.cv_data['personal_info']['education'].append(new_edu)
        st.rerun()

    if st.button("💾 Save All Changes", key="save_jobs"):
        save_data(st.session_state.cv_data)

# --- TAB 3: MANAGE SKILLS (Stable ID Fix) ---
with tab3:
    import uuid
    st.header("Master Skills & Expertise")
    st.info("Manage your expertise as independent modules. Move categories or individual skills up/down to prioritize them for the AI.")

    # 1. DATA MIGRATION & STABLE ID INJECTION
    skills_list = st.session_state.cv_data.get('master_skills',[])
    
    # Inject stable IDs for UI tracking if they don't exist
    for cat in skills_list:
        if '_cat_id' not in cat:
            cat['_cat_id'] = str(uuid.uuid4())
        # Convert string skills to dicts internally for stable UI keys
        clean_skills =[]
        for s in cat.get('skills',[]):
            if isinstance(s, str):
                clean_skills.append({"label": s, "_id": str(uuid.uuid4())})
            else:
                clean_skills.append(s)
        cat['skills'] = clean_skills
        
    st.session_state.cv_data['master_skills'] = skills_list

    # 2. ADD NEW CATEGORY
    with st.expander("➕ Add New Skill Category", expanded=False):
        col_add_c1, col_add_c2 = st.columns([0.8, 0.2])
        new_cat_name = col_add_c1.text_input("Category Name", key="new_cat_input")
        if col_add_c2.button("Add Category", use_container_width=True):
            if new_cat_name:
                st.session_state.cv_data['master_skills'].append({
                    "category": new_cat_name, 
                    "skills":[], 
                    "_cat_id": str(uuid.uuid4())
                })
                st.rerun()

    st.divider()

    # 3. THE MODULAR UI LOOP (Using Stable IDs)
    for c_idx, cat_group in enumerate(skills_list):
        c_id = cat_group['_cat_id']
        with st.container():
            h_col1, h_col2, h_col3, h_col4, h_col5 = st.columns([0.05, 0.05, 0.75, 0.05, 0.05])

            if h_col1.button("▲", key=f"up_{c_id}") and c_idx > 0:
                skills_list[c_idx - 1], skills_list[c_idx] = skills_list[c_idx], skills_list[c_idx - 1]
                st.rerun()
            if h_col2.button("▼", key=f"dn_{c_id}") and c_idx < len(skills_list) - 1:
                skills_list[c_idx + 1], skills_list[c_idx] = skills_list[c_idx], skills_list[c_idx + 1]
                st.rerun()

            cat_group['category'] = h_col3.text_input("Cat", cat_group['category'], key=f"name_{c_id}", label_visibility="collapsed")

            if h_col5.button("🗑️", key=f"del_{c_id}"):
                skills_list.pop(c_idx)
                st.rerun()

            # Individual Skills Loop
            skill_list = cat_group['skills']
            for s_idx, skill_obj in enumerate(skill_list):
                s_id = skill_obj['_id']
                s_col1, s_col2, s_col3, s_col4, s_col5 = st.columns([0.1, 0.05, 0.05, 0.7, 0.1])

                if s_col2.button("↑", key=f"sup_{s_id}") and s_idx > 0:
                    skill_list[s_idx - 1], skill_list[s_idx] = skill_list[s_idx], skill_list[s_idx - 1]
                    st.rerun()
                if s_col3.button("↓", key=f"sdn_{s_id}") and s_idx < len(skill_list) - 1:
                    skill_list[s_idx + 1], skill_list[s_idx] = skill_list[s_idx], skill_list[s_idx + 1]
                    st.rerun()

                skill_obj['label'] = s_col4.text_input("Skill", skill_obj['label'], key=f"stxt_{s_id}", label_visibility="collapsed")

                if s_col5.button("✖", key=f"sdel_{s_id}"):
                    skill_list.pop(s_idx)
                    st.rerun()

            a_col1, a_col2 = st.columns([0.8, 0.2])
            new_skill = a_col1.text_input("New Skill", key=f"add_{c_id}", placeholder="Add skill...", label_visibility="collapsed")
            if a_col2.button("➕ Add", key=f"btn_{c_id}", use_container_width=True) and new_skill:
                skill_list.append({"label": new_skill, "_id": str(uuid.uuid4())})
                st.rerun()
        st.divider()

    # 4. GLOBAL SAVE (Strip IDs before saving to JSON)
    if st.button("💾 Save All Skills & Ordering", type="primary", use_container_width=True):
        clean_save_data = dict(st.session_state.cv_data)
        clean_save_data['master_skills'] = [
            {"category": c["category"], "skills": [s["label"] for s in c["skills"]]}
            for c in skills_list
        ]
        save_data(clean_save_data)
        st.success("Master Skills Saved!")

# --- TAB 4: GLOBAL JOB SEARCH ---
with tab4:
    st.header("🔍 Global Job Sourcing")
    col1, col2, col3 = st.columns([2, 1, 1])

    search_query = col1.text_input("Job Title", value="Growth Systems Architect")
    search_loc = col2.text_input("Location", value="Europe")
    is_remote = col3.checkbox("Remote Only", value=True)

    if st.button("Search Jobs on LinkedIn/Indeed"):
        with st.spinner("Scraping high-value opportunities..."):
            jobs = fetch_jobs(search_query, search_loc, is_remote)
            st.session_state.found_jobs = jobs

    if 'found_jobs' in st.session_state:
        for i, job in enumerate(st.session_state.found_jobs):
            if "France" in job.get('job_city', '') or "France" in job.get('job_country', ''):
                continue

            with st.container(border=True):
                c1, c2 = st.columns([0.8, 0.2])
                c1.subheader(f"{job['job_title']}")
                c1.write(f"🏢 {job['employer_name']} | 📍 {job.get('job_city', 'Remote')}, {job.get('job_country', '')}")
                c1.markdown(f"[View Job Posting]({job.get('job_google_link', '#')})")

                if c2.button("✨ Tailor CV", key=f"tailor_btn_{i}"):
                    st.session_state.active_jd = job.get('job_description', '')
                    st.toast(f"JD for {job['employer_name']} loaded into Tab 5!")
                    st.info("Now go to the 'Tailor & Generate' tab!")

# --- USAGE TRACKING ---
def load_usage() -> dict:
    if os.path.exists("usage.json"):
        with open("usage.json") as f:
            return json.load(f)
    return {"regens_used": 0, "regens_reset_date": str(date.today())}

def increment_regen_counter():
    usage = load_usage()
    if usage["regens_reset_date"] != str(date.today().replace(day=1)):
        usage["regens_used"] = 0
        usage["regens_reset_date"] = str(date.today().replace(day=1))
    usage["regens_used"] += 1
    with open("usage.json", "w") as f: json.dump(usage, f)

def check_regen_quota() -> bool:
    limit = get_limit("surgical_regen_limit")
    if limit is None: return True 
    usage = load_usage()
    return usage["regens_used"] < limit

# --- SURGICAL REGEN LOGIC ---
def run_surgical_regen(target_id, current_text, instruction, context, jd_analysis) -> str:
    register = jd_analysis.get("register", {})
    prompt = f"""
    Rewrite this single CV component based on user feedback.
    Current text: {current_text}
    User instruction: {instruction}
    Context: {context}
    Voice register: {register.get('voice', 'professional')}
    Forbidden phrases: {", ".join(register.get('avoid',[]))}
    
    Rules:
    - Preserve hard metrics ($, %, numbers) unless explicitly asked to remove.
    - Stay concise. No markdown formatting.
    Return ONLY JSON: {{"text": "..."}}
    """
    res = call_groq_with_resilience("llama-3.1-8b-instant",[{"role": "user", "content": prompt}], {"type": "json_object"}, 0.4)
    return json.loads(res.choices[0].message.content).get("text", current_text)

def apply_regen_to_draft(target_id: str, new_text: str):
    draft = st.session_state.draft_cv
    if target_id == "summary":
        draft["profile"]["summary"] = new_text
        return
    for exp in draft["experiences"]:
        for bullet in exp["tailored_bullets"]:
            if bullet["id"] == target_id:
                bullet["text"] = new_text
                return

def render_regen_button(target_id: str, current_text: str, context: str):
    usage = load_usage()
    limit = get_limit("surgical_regen_limit")
    remaining = None if limit is None else limit - usage["regens_used"]

    if limit is not None: st.caption(f"↻ {remaining} regens left")

    if not check_regen_quota():
        st.warning("You've used your free regenerations.")
        return

    with st.popover(f"↻ Refine", use_container_width=False):
        instruction = st.text_input("What should this emphasize?", key=f"inst_{target_id}")
        if st.button("Generate", key=f"btn_{target_id}") and instruction:
            with st.spinner("Refining..."):
                new_text = run_surgical_regen(target_id, current_text, instruction, context, st.session_state.jd_analysis)
                apply_regen_to_draft(target_id, new_text)
                increment_regen_counter()
                st.rerun()

# --- BYOK SETTINGS SIDEBAR ---
with st.sidebar.expander("⚙️ Settings (BYOK)", expanded=False):
    byok_key = st.text_input("Your Groq API Key (optional)", type="password", help="Use your own key for unlimited generations.")
    if st.button("Apply Key") and byok_key:
        st.session_state.user_api_key = byok_key
        st.success("✅ Using your API key this session.")
    if st.session_state.get("user_api_key") and st.button("Clear Key"):
        del st.session_state.user_api_key
        st.rerun()

# --- TAB 5: HITL PIPELINE ---
with tab5:
    st.header("Tailor & Review CV")

    if 'review_mode' not in st.session_state:
        st.session_state.review_mode = False

    # STATE 1: GENERATION
    if not st.session_state.review_mode:
        jd_input = st.text_area("Paste the Job Description here:", height=200)
        if st.button("✨ Step 1: Generate Draft", type="primary", use_container_width=True):
            if jd_input:
                with st.status("🚀 Running Narrative Architecture...", expanded=True) as status:
                    st.session_state.cv_data = load_data()
                    jd_analysis = analyze_job_description(jd_input)
                    st.session_state.jd_analysis = jd_analysis
                    
                    draft = generate_tailored_cv(st.session_state.cv_data, jd_analysis)
                    
                    # Init ephemeral selected skills
                    # Init ephemeral selected skills (safely handling dicts or strings)
                    draft["skills_selected"] = []
                    for cat in draft["skills"]:
                        if cat["category"] not in ("Hobby & Interests", "Languages"):
                            for s in cat["skills"]:
                                s_name = s["label"] if isinstance(s, dict) else s
                                draft["skills_selected"].append(s_name)

                    st.session_state.draft_cv = draft
                    st.session_state.review_mode = True
                    status.update(label="✅ Draft Ready for Review!", state="complete")
                    st.rerun()
            else:
                st.warning("Please paste a Job Description first.")

    # STATE 2: REVIEW UI
    if st.session_state.review_mode:
        st.success("Draft Generated successfully. Please review and refine below.")
        if st.button("← Back to JD Input (Discard Draft)"):
            st.session_state.review_mode = False
            st.rerun()

        draft = st.session_state.draft_cv

        # PANEL 1: HEADER
        with st.expander("📋 Header & Summary", expanded=True):
            draft["meta"]["aspirational_title"] = st.text_input("Job Title", value=draft["meta"]["aspirational_title"])
            draft["profile"]["summary"] = st.text_area("About Me", value=draft["profile"]["summary"], height=120)
            if can("surgical_regen"):
                render_regen_button("summary", draft["profile"]["summary"], "professional summary")

        # PANEL 2: EXPERIENCE
        with st.expander("💼 Experience", expanded=True):
            for exp in draft["experiences"]:
                st.markdown(f"**{exp['company']}** — *{exp['role']}*")
                for bullet in exp["tailored_bullets"]:
                    c1, c2 = st.columns([0.85, 0.15])
                    with c1:
                        bullet["text"] = st.text_area(f"_{bullet['intent']}_", value=bullet["text"], height=80, key=f"ta_{bullet['id']}")
                    with c2:
                        if can("surgical_regen"):
                            render_regen_button(bullet["id"], bullet["text"], f"{exp['role']} at {exp['company']}")
                st.divider()

        # PANEL 3: SKILLS FILTER
        with st.expander("🛠️ Skills Filter", expanded=False):
            st.caption("Deselect skills irrelevant to this application.")
            selected = []
            for cat in draft["skills"]:
                if cat["category"] in ("Hobby & Interests", "Languages"): continue
                st.markdown(f"**{cat['category']}**")
                for skill in cat["skills"]:
                    # Safely extract the string label for the checkbox
                    s_name = skill["label"] if isinstance(skill, dict) else skill
                    
                    if st.checkbox(s_name, value=(s_name in draft["skills_selected"]), key=f"chk_{s_name}"):
                        selected.append(s_name)
            draft["skills_selected"] = selected

        # APPROVAL & COMPILE
        st.divider()
        available_templates = {"Modern Sidebar": "template.typ", "Executive Centered": "template_executive.typ"}
        selected_style = st.selectbox("🎨 Output Template", list(available_templates.keys()))
        
        if st.button("✅ Approve & Generate PDF", type="primary", use_container_width=True):
            # Apply skills filter & clean dictionaries into pure strings for the final SSOT JSON
            final_draft = dict(draft)
            for cat in final_draft["skills"]:
                if cat["category"] not in ("Hobby & Interests", "Languages"):
                    cat["skills"] = [
                        (s["label"] if isinstance(s, dict) else s) 
                        for s in cat["skills"] 
                        if (s["label"] if isinstance(s, dict) else s) in draft["skills_selected"]
                    ]
                else:
                    # Clean up hobbies/languages just in case
                    cat["skills"] = [(s["label"] if isinstance(s, dict) else s) for s in cat["skills"]]

            # Save SSOT
            with open("tailored_cv.json", "w", encoding="utf-8") as f:
                json.dump(final_draft, f, indent=2, ensure_ascii=False)

            # Typst Compile
            clean_name = re.sub(r'[^a-zA-Z0-9]', '_', draft["profile"]["name"])
            date_str = date.today().strftime("%Y%m%d")
            output_file = f"{clean_name}_Tailored_{date_str}.pdf"

            try:
                import subprocess
                subprocess.run(["typst", "compile", available_templates[selected_style], output_file], check=True)
                st.success("✅ PDF Generated successfully!")
                with open(output_file, "rb") as f:
                    st.download_button("📥 Download PDF", data=f, file_name=output_file, mime="application/pdf", use_container_width=True)
            except Exception as e:
                st.error(f"Typst Error: {e}")