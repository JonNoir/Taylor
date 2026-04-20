

from dotenv import load_dotenv
load_dotenv()
import json
import os
import hashlib
import re
import tempfile
from datetime import datetime
from groq import Groq


# --- CONFIG ---
GROQ_API_KEY = os.environ.get("GROQ_API_KEY", "")
MASTER_FILE = 'Master_Profile.json'
GRAPH_FILE = 'talent_graph.json'  # Decoupled Graph File

client = Groq(api_key=GROQ_API_KEY)

# ==========================================
# 🛠️ UTILITIES
# ==========================================

def generate_stable_id(company, role, dates):
    raw_string = f"{str(company).strip()}_{str(role).strip()}_{str(dates).strip()}".lower()
    clean_string = re.sub(r'[^a-z0-9]', '', raw_string)
    short_hash = hashlib.md5(clean_string.encode('utf-8')).hexdigest()[:6]
    company_slug = re.sub(r'[^a-z0-9]', '', str(company).lower())[:6]
    return f"exp_{company_slug}_{short_hash}"

def generate_skill_id(label):
    """Deterministic skill ID generation for initial graph setup."""
    clean_label = re.sub(r'[^a-z0-9]', '', str(label).lower())
    short_hash = hashlib.md5(clean_label.encode('utf-8')).hexdigest()[:6]
    return f"sk_{short_hash}"

def parse_dates_to_metrics(dates_str):
    current_year = datetime.now().year
    d_str = str(dates_str).lower()
    years =[int(y) for y in re.findall(r'20\d{2}', d_str)]
    end_year = current_year if ("present" in d_str or "current" in d_str) else (max(years) if years else current_year)
    years_ago = current_year - end_year
    recency_score = max(0.1, 1.0 - (years_ago * 0.15))
    if len(years) >= 2:
        tenure_months = (max(years) - min(years)) * 12
    else:
        tenure_months = 12
    return max(1, tenure_months), recency_score


def extract_metric_magnitude(text: str) -> dict:
    """
    Regex pass over evidence context to extract scale/scope signals.
    Resolves $500k = $50M equivalence problem via pure math multipliers.
    """
    text_lower = text.lower()
    
    magnitude = {
        "has_metric": False,
        "primary_value": None,
        "type": None,
        "multiplier": 0.8  # Base penalty for entries with no metric
    }
    
    # Geographic scope modifiers
    geo_keywords =["multi-regional", "international", "global", "europe", "us", "apac", "emea", "worldwide", "national"]
    has_geo = any(kw in text_lower for kw in geo_keywords)
    geo_bonus = 0.1 if has_geo else 0.0

    # Pattern 1: Strict Financial (Matches $500k, 500 000€, 1.5M USD)
    strict_money = re.search(r'(?:[\$€£]|usd|eur|gbp)\s*(\d+(?:[,\s]\d{3})*(?:\.\d+)?)\s*([kmb]?)\b|\b(\d+(?:[,\s]\d{3})*(?:\.\d+)?)\s*([kmb]?)\s*(?:[\$€£]|usd|eur|gbp)', text_lower)
    
    # Pattern 2: Loose Financial (Matches "80k revenue", "1.2m sales" without symbols)
    loose_money = re.search(r'\b(\d+(?:[,\s]\d{3})*(?:\.\d+)?)\s*([kmb])\b(?=.*(?:revenue|sales|arr|mrr|budget|profit|savings|cost))', text_lower)
    
    # Pattern 3: Percentage
    pct_match = re.search(r'\b(\d+(?:\.\d+)?)\s*%', text_lower)
    
    # Pattern 4: Headcount
    team_match = re.search(r'\b(?:team of|managed|managing|leading|lead|placed)\s+(\d+)\b', text_lower)

    if strict_money or loose_money:
        if strict_money:
            num_str = strict_money.group(1) or strict_money.group(3)
            suffix = (strict_money.group(2) or strict_money.group(4) or "").lower()
        else:
            num_str = loose_money.group(1)
            suffix = loose_money.group(2).lower()
            
        num_clean = re.sub(r'[,\s]', '', num_str)
        try:
            val = float(num_clean)
            if suffix == 'k': val *= 1_000
            elif suffix == 'm': val *= 1_000_000
            elif suffix == 'b': val *= 1_000_000_000
            
            magnitude["has_metric"] = True
            magnitude["primary_value"] = val
            magnitude["type"] = "revenue"
            
            # Base 1.3, +0.1 for geo, +0.1 for high value (>1M)
            mult = 1.3 + geo_bonus + (0.1 if val >= 1_000_000 else 0.0)
            magnitude["multiplier"] = round(min(mult, 1.5), 2)  # Cap at 1.5x
        except ValueError:
            pass

    elif pct_match:
        magnitude["has_metric"] = True
        magnitude["primary_value"] = float(pct_match.group(1))
        magnitude["type"] = "percentage"
        magnitude["multiplier"] = round(min(1.3 + geo_bonus, 1.5), 2)
        
    elif team_match:
        magnitude["has_metric"] = True
        magnitude["primary_value"] = float(team_match.group(1))
        magnitude["type"] = "headcount"
        magnitude["multiplier"] = round(min(1.3 + geo_bonus, 1.5), 2)
        
    elif has_geo:
        # Give a minor bump if it only has geographic scale but no hard numbers
        magnitude["has_metric"] = True
        magnitude["type"] = "geographic_scope"
        magnitude["multiplier"] = 1.2

    return magnitude

def extract_named_entities(text: str) -> dict:
    """
    Regex pass to identify 'Proof of Work' via brand names, 
    specific tools, or client names.
    """
    entity_data = {
        "has_named_entity": False,
        "multiplier": 1.0
    }
    
    # 1. Words in parentheses e.g., (VCCP), (AWS)
    in_parens = re.search(r'\([A-Z][a-zA-Z0-9\s\&\-]+\)', text)
    
    # 2. Acronyms (2+ uppercase letters) e.g., CRM, B2B, AI
    acronyms = re.search(r'\b[A-Z]{2,}\b', text)
    
    # 3. Mid-sentence Proper Nouns (Capitalized words following a lowercase word)
    mid_sentence_proper = re.search(r'(?<=[a-z]\s)[A-Z][a-z]+', text)
    
    if in_parens or acronyms or mid_sentence_proper:
        entity_data["has_named_entity"] = True
        entity_data["multiplier"] = 1.2
        
    return entity_data


def recalculate_graph_strengths(skills, experiences_list):
    print("⚖️ Calculating Strength Scores & Injecting Signals...")
    exp_dict = {j["id"]: j for j in experiences_list}
    for skill in skills:
        evidence = skill.get("evidence",[])
        if not evidence: continue
        for ev in evidence:
            jid = ev.get("job_id", ev.get("exp_id"))
            job = exp_dict.get(jid, {})
            tenure_months, recency_score = parse_dates_to_metrics(job.get("dates", ""))
            
            # Extract Signals
            context_text = ev.get("context", "")
            magnitude_data = extract_metric_magnitude(context_text)
            entity_data = extract_named_entities(context_text) # <-- NEW
            
            ev["magnitude"] = magnitude_data
            ev["has_named_entity"] = entity_data["has_named_entity"] # <-- NEW
            
            # Apply dual multipliers (Math + Entity Proof)
            base_score = min(tenure_months / 36.0, 1.0) * float(ev.get("context_scale", 1.0)) * recency_score
            ev["score"] = base_score * magnitude_data["multiplier"] * entity_data["multiplier"] # <-- NEW
        
        # Sort and finalize...
        evidence.sort(key=lambda e: (e.get("score", 0), float(e.get("context_scale", 1.0))), reverse=True)
        anchor_score = evidence[0].get("score", 0)
        bonus = sum(ev.get("score", 0) * (0.15 / (i + 1)) for i, ev in enumerate(evidence[1:]))
        skill["strength_score"] = min(round((anchor_score + bonus) * 0.85, 3), 1.0)
    return skills


def atomic_save_json(filepath, data):
    """Writes JSON safely via a temporary file + atomic cross-platform replace."""
    dir_name = os.path.dirname(os.path.abspath(filepath)) or '.'
    fd, temp_path = tempfile.mkstemp(dir=dir_name, prefix="graph_tmp_", suffix=".json")
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
        os.replace(temp_path, filepath)
    except Exception as e:
        os.unlink(temp_path)
        raise e

# ==========================================
# 🧠 THE RECON ENGINE
# ==========================================

def run_recon_engine():
    print("🚀 STEP 1: Loading Profiles...")
    if not os.path.exists(MASTER_FILE):
        print("❌ ERROR: Master Profile not found.")
        return

    with open(MASTER_FILE, 'r', encoding='utf-8') as f:
        master_data = json.load(f)

    print("🚀 STEP 2: Job ID Validation & Migration...")
    experiences = master_data.get('master_experience',[])
    master_changed = False
    
    for job in experiences:
        if 'id' not in job:
            job['id'] = generate_stable_id(job['company'], job['role'], job['dates'])
            print(f"   Created ID: {job['id']} for {job['company']}")
            master_changed = True

    if master_changed:
        with open(MASTER_FILE, 'w', encoding='utf-8') as f:
            json.dump(master_data, f, indent=2, ensure_ascii=False)
        print("   ✅ Master Profile updated with missing IDs.")

    print("🚀 STEP 3: Loading Existing Talent Graph...")
    existing_graph = {"skills":[]}
    if os.path.exists(GRAPH_FILE):
        with open(GRAPH_FILE, 'r', encoding='utf-8') as f:
            existing_graph = json.load(f).get("talent_signature", {"skills":[]})
    elif "talent_signature" in master_data:
        existing_graph = master_data["talent_signature"]

    existing_skills_by_label = {s['label'].lower().strip(): s['id'] for s in existing_graph.get('skills',[]) if 'label' in s and 'id' in s}
    existing_skills_by_id = {s['id']: s for s in existing_graph.get('skills',[]) if 'id' in s}

    print("🚀 STEP 4: Preparing AI Payload...")
    explicit_skill_labels =[]
    for cat in master_data.get('master_skills',[]):
        explicit_skill_labels.extend(cat.get('skills', []))
    
    skills_to_map =[]
    for label in explicit_skill_labels:
        label_key = label.lower().strip()
        skill_id = existing_skills_by_label.get(label_key, generate_skill_id(label))
        skills_to_map.append({"id": skill_id, "label": label})
    
    history_for_ai = [{'job_id': j['id'], 'company': j['company'], 'role': j['role'], 'bullets': j['bullet_points_raw']} for j in experiences]

    prompt = f"""
    Return a JSON 'talent_signature' graph mapping skills to these job_ids: {[j['job_id'] for j in history_for_ai]}
    Skills to map (USE THESE EXACT IDs): {json.dumps(skills_to_map)}
    History: {json.dumps(history_for_ai)}
    
    TASK & CONSTRAINTS:
    For EACH skill, generate a 'transferability_vector'.
    - This is an array of MAX 4 specific functional domains where this skill applies.
    - STRICT RULE: Do NOT use generic soft skills (e.g., exclude "Leadership", "Communication", "Management"). 
    - Use specific functional/operational domains (e.g.,["Revenue Operations", "B2B Sales", "Change Management", "Product Marketing"]).
    - The vector must be logically derivable from the real evidence context provided, not just the label name.
    
    Format:
    {{ 
      "talent_signature": {{ 
        "skills":[ 
          {{ 
            "id": "sk_1...", 
            "label": "...", 
            "transferability_vector": ["Domain A", "Domain B"],
            "type": "inferred", 
            "evidence":[ {{ "job_id": "...", "context": "...", "context_scale": 1.2 }} ] 
          }} 
        ] 
      }} 
    }}
    """

    print("🚀 STEP 5: Calling Groq 70B (Wait for it)...")
    try:
        response = client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[{"role": "user", "content": prompt}],
            response_format={"type": "json_object"},
            temperature=0.1
        )
        
        raw_res = response.choices[0].message.content
        print("✅ AI RESPONDED. Merging graph strictly by skill.id...")
        
        res_json = json.loads(raw_res)
        new_graph = res_json.get('talent_signature', {"skills":[]})
        valid_job_ids = {j['id'] for j in experiences}

        # STEP 6: Merge Logic
        for new_skill in new_graph.get('skills',[]):
            skill_id = new_skill.get('id')
            if not skill_id:
                continue

            valid_evidence =[]
            for ev in new_skill.get('evidence',[]):
                jid = ev.get('job_id', ev.get('exp_id'))
                if jid in valid_job_ids:
                    ev['job_id'] = jid
                    valid_evidence.append(ev)

            if skill_id in existing_skills_by_id:
                existing_skill = existing_skills_by_id[skill_id]
                existing_ev_keys = {f"{e.get('job_id')}_{e.get('context', '')[:20]}" for e in existing_skill.get('evidence',[])}
                
                for ev in valid_evidence:
                    ev_key = f"{ev.get('job_id')}_{ev.get('context', '')[:20]}"
                    if ev_key not in existing_ev_keys:
                        existing_skill.setdefault('evidence',[]).append(ev)
                        existing_ev_keys.add(ev_key)
                
                existing_skill['label'] = new_skill.get('label', existing_skill['label'])

                if 'transferability_vector' in new_skill:
                    existing_skill['transferability_vector'] = new_skill['transferability_vector']
            else:
                new_skill['evidence'] = valid_evidence
                existing_skills_by_id[skill_id] = new_skill

        # STEP 7: MATH & MAGNITUDE
        merged_skills = list(existing_skills_by_id.values())
        merged_skills = recalculate_graph_strengths(merged_skills, experiences)

        # STEP 8: FINAL ATOMIC SAVE TO DECOUPLED GRAPH
        final_graph_payload = {"talent_signature": {"skills": merged_skills}}
        atomic_save_json(GRAPH_FILE, final_graph_payload)
            
        print(f"🎉 SUCCESS! {GRAPH_FILE} appended and updated securely.")

    except Exception as e:
        print(f"❌ FATAL ERROR: {str(e)}")

if __name__ == "__main__":
    run_recon_engine()
