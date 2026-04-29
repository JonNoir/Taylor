from dotenv import load_dotenv
load_dotenv()  # Must be before any other import that uses the key

import os
import json
import re
import time
import random
from concurrent.futures import ThreadPoolExecutor
from groq import Groq
from ai_guardrail import sanitize_llm_output
import datetime
from datetime import datetime

GRAPH_FILE = 'talent_graph.json'
PIVOT_THRESHOLD = 0.4

# ==========================================
# 🛠️ UTILITIES & RESILIENCE
# ==========================================

def get_client():
    """Returns Groq client using BYOK key if available, otherwise platform key."""
    key = os.environ.get("GROQ_API_KEY", "")
    
    if not key:
        print("❌ ERROR: GROQ_API_KEY not found in environment variables.")
    return Groq(api_key=key)

def load_talent_graph():
    if os.path.exists(GRAPH_FILE):
        with open(GRAPH_FILE, 'r', encoding='utf-8') as f:
            return json.load(f).get("talent_signature", {"skills": []})
    return {"skills":[]}


def extract_year_priority(date_str: str) -> int:
    d_str = str(date_str).lower()
    if "present" in d_str or "current" in d_str: return 9999
    years = re.findall(r'20\d{2}', d_str)
    return int(max(years)) if years else 0

def calculate_bullet_count(job_node: dict, relevance_score: float) -> int:
    dates = job_node.get("dates", "")
    is_present = "present" in dates.lower() or "current" in dates.lower()
    years =[int(y) for y in re.findall(r'20\d{2}', dates)]
    
    # FIX: Calculate proper tenure for BOTH past and present roles
    current_year = 2026 
    if len(years) >= 2:
        start, end = min(years), (current_year if is_present else max(years))
        tenure = end - start
    elif len(years) == 1:
        tenure = (current_year - years[0]) if is_present else 1
    else:
        tenure = 1 # Safe fallback
    
     # NEW LOGIC: Floor is 3. Max is 5.
    base = 4 if tenure > 2 else 3
    if relevance_score > 0.6: 
        return min(base + 1, 5)
    return base

HOBBY_TRAIT_MAP = {
    "martial arts": {
        "traits":["disciplines under pressure", "pattern recognition in adversarial environments", "strategic patience"],
        "domains":["Sales", "Consulting", "Executive", "Operations"]
    },
    "bjj": {
        "traits":["leverages positioning over force", "thrives in high-stakes unscripted situations", "adapts strategy in real time"],
        "domains": ["Sales", "Consulting", "Executive", "Negotiation"]
    },
    "3d printing": {
        "traits":["translates abstract concepts into tangible solutions", "iterative problem solver", "comfortable with technical ambiguity"],
        "domains": ["Design", "Engineering", "Product", "Operations"]
    },
    "homelabbing": {
        "traits":["systems thinker", "self-directed technical learner", "builds infrastructure from first principles"],
        "domains":["Engineering", "DevOps", "Product", "Operations"]
    },
    "behavioral economics": {
        "traits":["applies decision architecture to commercial problems", "understands cognitive bias in buyer behavior", "frames choices to drive action"],
        "domains":["Sales", "Marketing", "Growth", "Consulting", "UX Design"]
    },
    "game theory": {
        "traits":["models adversarial scenarios before entering them", "identifies dominant strategies in complex negotiations", "thinks in systems and incentives"],
        "domains":["Sales", "Consulting", "Executive", "Strategy"]
    },
    "improv comedy": {
        "traits":["adaptive communicator", "reads rooms and adjusts in real time", "thrives in unscripted high-stakes situations"],
        "domains":["Sales", "Leadership", "Consulting", "Design"]
    },
    "ski": {
        "traits": ["calculated risk taker", "high performance under dynamic conditions", "decisive under uncertainty"],
        "domains": ["Executive", "Sales", "Consulting", "Finance"]
    },
    "travel": {
        "traits": ["culturally adaptive", "builds rapport across contexts", "comfortable in ambiguous unfamiliar environments"],
        "domains": ["Sales", "Consulting", "Executive", "International"]
    }
}

def select_halo_trait(hobbies: list, domain: str) -> str:
    """
    Selects the single most domain-relevant hobby trait signal.
    Returns a trait string, never the hobby name itself.
    """
    domain_lower = domain.lower()
    scored =[]
    
    for hobby in hobbies:
        hobby_lower = hobby.lower()
        for key, data in HOBBY_TRAIT_MAP.items():
            if key in hobby_lower:
                domain_match = any(d.lower() in domain_lower or domain_lower in d.lower() for d in data["domains"])
                score = 2 if domain_match else 1
                scored.append((score, data["traits"][0]))
    
    if not scored:
        return ""
    
    scored.sort(key=lambda x: x[0], reverse=True)
    return scored[0][1]

def call_groq_with_resilience(model, messages, response_format, temperature, max_retries=3):
    client = get_client() # <-- Dynamic client init
    for attempt in range(max_retries):
        try:
            return client.chat.completions.create(
                model=model,
                messages=messages,
                response_format=response_format,
                temperature=temperature
            )
        except Exception as e:
            if "429" in str(e) and attempt < max_retries - 1:
                wait_time = (2 ** attempt * 5) + random.uniform(0, 1)
                print(f"⏳ Rate limited (429). Retrying in {wait_time:.1f}s...")
                time.sleep(wait_time)
                continue
            raise e

# ==========================================
# 🔗 GRAPH TRAVERSAL
# ==========================================

def extract_anchors_for_job(job_id, graph_data, jd_keywords):
    anchors =[]
    jd_vocab = set(k.lower() for k in jd_keywords)
    
    for skill in graph_data.get("skills", []):
        evidence =[e for e in skill.get("evidence", []) if e.get("job_id") == job_id]
        if evidence:
            match_score = len(set(skill["label"].lower().split()) & jd_vocab)
            strength = skill.get("strength_score", 0.5)
            has_metric = 1.5 if evidence[0].get("magnitude", {}).get("has_metric") else 1.0
            
            anchors.append({
                "label": skill["label"],
                "transferability_vector": skill.get("transferability_vector", []),
                "context": evidence[0]["context"],
                "score": (match_score + strength) * has_metric
            })
            
    anchors.sort(key=lambda x: x["score"], reverse=True)
    return anchors[:4]

def get_top_global_anchors(graph_data, jd_keywords):
    """Extracts top 3 skills across the entire graph for the Summary Generator."""
    anchors =[]
    jd_vocab = set(k.lower() for k in jd_keywords)
    for skill in graph_data.get("skills",[]):
        match_score = len(set(skill["label"].lower().split()) & jd_vocab)
        strength = skill.get("strength_score", 0.5)
        anchors.append({"label": skill["label"], "score": match_score + strength})
    anchors.sort(key=lambda x: x["score"], reverse=True)
    return [a["label"] for a in anchors[:3]]

# ==========================================
# 🧠 MODULE A: INTENT STACK & REGISTER (JD Analysis)
# ==========================================

def analyze_job_description(jd_text: str) -> dict:
    print("🧠 Analyzing JD (Module A: Intent & Register)...")
    prompt = f"""
    Analyze this Job Description and extract requirements into a JSON object.
    JD: {jd_text}

    Also output the Narrative Architecture fields:
    - "intent_stack": array of 3-5 intents from this list:[scope, method, leadership, adaptability, craft, collaboration, velocity, commercial, systems]
      Select based on role level and domain. Order matters — first intent is highest priority.
      CRITICAL RULE: Never include 'scope' for junior roles. Never include 'velocity' for executive roles.
    - "register":
        "voice": "one word descriptor (e.g., strategic, active, considered)",
        "vocabulary": "one word descriptor (e.g., architectural, commercial, functional)", 
        "focus": "hard_skills OR soft_skills OR balanced",
        "avoid":["list of 3-5 cliché terms common in this domain to avoid (e.g., 'team player')"]

    Return ONLY this JSON:
    {{
      "language": "en or fr",
      "aspirational_title": "e.g. Senior Growth Systems Architect",
      "keywords":["list of required skills and tools"],
      "domain": "Short label e.g. Sales, Operations",
      "intent_stack": ["...", "..."],
      "register": {{"voice": "...", "vocabulary": "...", "focus": "...", "avoid": ["..."]}}
    }}
    """
    try:
        response = call_groq_with_resilience(
            model="llama-3.3-70b-versatile",
            messages=[{"role": "user", "content": prompt}],
            response_format={"type": "json_object"},
            temperature=0.1
        )
        result = json.loads(response.choices[0].message.content)
        result['keywords'] =[k.lower().strip() for k in result.get('keywords', [])]
        return result
    except Exception as e:
        print(f"❌ JD Analysis Error: {e}")
        return {"language": "en", "aspirational_title": "Professional Specialist", "keywords": [], "domain": "General", "intent_stack":["method", "commercial", "adaptability"], "register": {"voice": "active", "vocabulary": "functional", "focus": "balanced", "avoid": ["synergy"]}}

# ==========================================
# 🛡️ MODULE B, C, & D: INTENT-AWARE FIREWALL
# ==========================================

def process_single_job(job_node: dict, jd_analysis: dict, graph_data: dict) -> dict:
    job_id = job_node.get("id")
    company = job_node.get("company", "Unknown Company")
    role = job_node.get("role", "")
    dates = job_node.get("dates", "")
    
    jd_keywords = jd_analysis.get('keywords',[])
    intent_stack = jd_analysis.get('intent_stack', ["method", "commercial"])
    register = jd_analysis.get('register', {"voice": "active", "vocabulary": "functional", "focus": "balanced", "avoid":[]})

    anchors = extract_anchors_for_job(job_id, graph_data, jd_keywords)
    anchor_labels = [a['label'] for a in anchors]

    # Metrics for logic
    job_text = " ".join(job_node.get('tags',[]) + job_node.get('bullet_points_raw',[])).lower()
    matches = sum(1 for kw in jd_keywords if kw.lower() in job_text)
    relevance_score = matches / len(jd_keywords) if jd_keywords else 1.0
    mode = "pivot" if relevance_score < PIVOT_THRESHOLD else "direct"
    
    bullet_count = calculate_bullet_count(job_node, relevance_score)
    raw_count = len(job_node.get('bullet_points_raw',[]))
    # Provide a wider candidate pool (min 6, max 10) so the 70B has options for every Intent Slot
    max_generate = min(10, max(6, bullet_count * 3, raw_count * 2))

    # =========================================================================
    # FIX APPLIED HERE: Converted fallback_raw to a list of dicts for UI/Typst safety
    # =========================================================================
    fallback_raw =[
        {"text": b, "intent": "raw"} 
        for b in job_node.get('bullet_points_raw', [])[:bullet_count]
    ]
    
    if not fallback_raw:
        return {"company": company, "role": role, "dates": dates, "tailored_bullets":[]}

    # ==========================================
    # 🧠 MODULE B & D: DRAFTING (Pass 1 - 8B)
    # ==========================================
    drafting_prompt = f"""[INST]
    Draft {max_generate} distinct CV bullets for the role of {role} at {company}.
    TARGET DOMAIN: {jd_analysis.get('domain', 'General')}
    MODE: {mode.upper()}
    GRAPH ANCHORS: {json.dumps(anchor_labels)}
    SOURCE RAW DATA: {json.dumps(job_node.get('bullet_points_raw',[]), ensure_ascii=False)}
    
    WRITING REGISTER (Enforce strictly):
    - Voice: {register.get('voice')}
    - Vocabulary domain: {register.get('vocabulary')}  
    - Skill focus: {register.get('focus')}
    - Forbidden phrases: {", ".join(register.get('avoid',[]))}
    
    RULES: Output exactly {max_generate} candidates. Each candidate must naturally fill a communication intent. 
    Do NOT rank them. Return ONLY this JSON schema:
    {{"candidates":[ {{"bullet": "...", "natural_intent": "commercial|scope|method|systems|etc", "has_metric": true}} ]}}
    [/INST]"""

    try:
        res1 = call_groq_with_resilience("llama-3.1-8b-instant",[{"role": "user", "content": drafting_prompt}], {"type": "json_object"}, 0.6)
        candidates = json.loads(res1.choices[0].message.content).get("candidates",[])
        if not candidates: raise ValueError("Empty candidates.")
    except Exception as e:
        print(f"❌ Call 1 Error for {company}: {e}")
        # SAFELY RETURNS DICTS NOW
        return {"company": company, "role": role, "dates": dates, "tailored_bullets": fallback_raw}

    time.sleep(0.5)

    # ==========================================
    # 🛡️ MODULE C & D: RANKING & SLOTTING (Pass 2 - 70B)
    # ==========================================
    ranking_prompt = f"""[INST]
    You are a strict technical CV editor. The target role requires this Intent Stack: {json.dumps(intent_stack)}
    
    For each intent slot in the stack (up to {bullet_count} slots), select the BEST candidate from the list below that fulfills that intent.
    
    CANDIDATES:
    {json.dumps(candidates, ensure_ascii=False)}
    
    SLOTTING RULES:
    - Prefer candidates with hard metrics for: scope, commercial.
    - PREFER bullets that contain named entities, specific tools, or brand references as they signal real-world scope over generic claims.
    - Prefer candidates with process description for: method, systems, craft.
    - Prefer candidates with people references for: leadership, collaboration.
    - Prefer candidates with growth language for: adaptability, velocity.
    - One bullet per intent slot maximum.
    - If no candidate fulfills an intent, leave that slot empty rather than forcing a poor fit.
    - Never select two bullets that make the same point.
    
    REGISTER ENFORCEMENT:
    Prefer candidates that naturally use a {register.get('voice')} voice.
    Deprioritize any bullet that uses forbidden phrases: {", ".join(register.get('avoid',[]))}.
    If two candidates are equal on intent match, the one with stronger {register.get('vocabulary')} vocabulary wins.
    
    Return ONLY JSON mapping the selected bullets:
    {{ "ranked":[ {{"bullet": "...", "intent": "selected_intent", "drift_risk": "low", "has_metric": true, "has_named_entity": true}} ] }}[/INST]"""

    try:
        res2 = call_groq_with_resilience("llama-3.3-70b-versatile",[{"role": "user", "content": ranking_prompt}], {"type": "json_object"}, 0.1)
        ranked_data = json.loads(res2.choices[0].message.content).get("ranked",[])
        
        # Trim & Extract logic (Preserving intent data for UI)
        approved_bullets = [
            {"text": item["bullet"], "intent": item.get("intent", "general")} 
            for item in ranked_data if str(item.get("drift_risk", "")).lower() != "high"
        ]
        final_bullets = approved_bullets[:bullet_count]
        
        # Backfill
        if len(final_bullets) < bullet_count:
            existing_texts = [b["text"] for b in final_bullets]
            raw_pool =[{"text": b, "intent": "raw"} for b in job_node.get('bullet_points_raw', []) if b not in existing_texts]
            final_bullets.extend(raw_pool[:(bullet_count - len(final_bullets))])

    except Exception as e:
        print(f"⚠️ Firewall Error for {company}: {e}")
        final_bullets =[{"text": c.get("bullet", ""), "intent": "draft"} for c in candidates][:bullet_count]

    return {"company": company, "role": role, "dates": dates, "tailored_bullets": final_bullets}

# ==========================================
# ✍️ MODULE E: SUMMARY GENERATOR
# ==========================================

def generate_professional_summary(jd_analysis: dict, graph_data: dict, master_profile: dict) -> str:
    print("✍️ Generating Halo-Effect Summary...")
    
    # Extract hobbies natively from master_profile
    hobbies =[]
    for cat in master_profile.get("master_skills",[]):
        if "hobby" in cat.get("category", "").lower() or "interests" in cat.get("category", "").lower():
            hobbies = cat.get("skills",[])
            break
            
    domain = jd_analysis.get("domain", "General")
    halo_trait = select_halo_trait(hobbies, domain)
    top_anchors = get_top_global_anchors(graph_data, jd_analysis.get("keywords",[]))
    title = jd_analysis.get("aspirational_title", "Professional")
    intent_stack = jd_analysis.get("intent_stack", [])[:2]
    register = jd_analysis.get("register", {})

    halo_clause = f"""
    Sentence 3 (OPTIONAL, only if it flows naturally): 
    Weave in this character trait WITHOUT naming the hobby it comes from: "{halo_trait}"
    This sentence should feel like a natural personal statement, not a non-sequitur.
    If it doesn't fit naturally, omit it entirely — 2 sentences is fine.
    """ if halo_trait else ""

    prompt = f"""[INST]
    Write a professional summary for a {title} application.
    
    STRUCTURE:
    Sentence 1: Establish domain credibility and scope using {register.get("voice", "professional")} voice.
    Incorporate: {top_anchors[0] if top_anchors else "strategic expertise"}.
    
    Sentence 2: Signal specific value using top intents: {intent_stack}.
    Mention: {", ".join(top_anchors[1:3]) if len(top_anchors) > 1 else "cross-functional impact"}.
    
    {halo_clause}
    
    HARD CONSTRAINTS:
    - Never mention the company name.
    - Never name any hobby, sport, or personal activity directly (No "BJJ", "Improv", etc.).
    - Never use these clichés: {", ".join(register.get("avoid",[]))}.
    - Never use: "passionate", "team player", "results-driven", "dynamic", "leverage my".
    - Vocabulary register: {register.get("vocabulary", "professional")}.
    - Maximum 3 sentences. Minimum 2.
    - Write in first person but do not start with "I".
    
    Return ONLY a JSON object: {{"summary": "..."}}
    [/INST]"""
    
    try:
        res = call_groq_with_resilience("llama-3.1-8b-instant",[{"role": "user", "content": prompt}], {"type": "json_object"}, 0.4)
        return json.loads(res.choices[0].message.content).get("summary", "")
    except:
        return ""

# ==========================================
# 🚀 ORCHESTRATOR
# ==========================================

from datetime import datetime

def generate_tailored_cv(master_profile, jd_analysis):
    talent_signature = master_profile.get('talent_signature', {})
    experiences = master_profile.get('master_experience',[])
    
    print(f"🎯 STARTING TAILORING FOR {len(experiences)} JOBS...")

    with ThreadPoolExecutor(max_workers=len(experiences)) as executor:
        results = list(executor.map(
            lambda x: process_single_job(x, jd_analysis, talent_signature), 
            experiences
        ))

    # Strict Chronological Sort
    results.sort(key=lambda x: extract_year_priority(x.get('dates', '')), reverse=True)

    # 🚨 FIX 1: Actually generate the Dynamic AI Summary!
    dynamic_summary = generate_professional_summary(jd_analysis, talent_signature, master_profile)

    personal_info = master_profile.get('personal_info', {})
    
    # 🚨 FIX 2: Properly split Skills and Hobbies/Interests
    mapped_skills = []
    interests =[]
    
    for cat in master_profile.get('master_skills',[]):
        cat_name = cat.get("category", "")
        # If the category is hobbies, route it to the interests array for the frontend
        if cat_name.lower() in["hobbies", "hobby & interests", "interests"]:
            interests.extend(cat.get("skills",[]))
        else:
            mapped_skills.append({
                "category": cat_name,
                "skills": cat.get("skills",[])
            })

    return {
        "meta": {
            "aspirational_title": jd_analysis.get('aspirational_title', 'Professional'),
            "domain": jd_analysis.get('domain', 'General'),
            "generated_at": datetime.now().isoformat()
        },
        "profile": {
            "name": personal_info.get('name', ''),
            # Use AI summary if successful, otherwise fallback to Master Profile
            "summary": dynamic_summary if dynamic_summary else personal_info.get('summary', ''),
            "contact": personal_info.get('contact', {}),
            "languages": personal_info.get('languages',[]),
            "education": personal_info.get('education',[])
        },
        "skills": mapped_skills,
        "interests": interests, 
        "experiences": results
    }