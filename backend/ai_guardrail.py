"""
AI Guardrail - Context Filtering & Output Sanitization
All experiences are scored and ranked by relevance, nothing is excluded.
Scores are attached to each experience so the prompt layer can switch
between 'reframe' mode (high relevance) and 'pivot' mode (low relevance).
"""

import re

# Score below which an experience is treated as a career-pivot entry.
PIVOT_THRESHOLD = 4.0


def filter_context(master_data: dict, jd_analysis: dict) -> dict:
    """
    Scores each experience against the JD keywords/tags and returns
    a relevance-sorted copy of master_data for the AI to rewrite.

    Scoring weights:
    - Tag exact match:      +5  (high signal — manually curated)
    - Role title match:     +3  (strong signal)
    - Bullet keyword match: +1  (supporting signal)
    - Recency bonus:        +2  for dates containing 2023/2024/2025/2026
                            +1  for dates containing 2020/2021/2022

    Each experience gets a '_relevance_score' key injected so process_single_job
    can switch between direct-reframe and pivot-reframe prompt modes.
    """
    experiences = master_data.get('master_experience', [])

    # Build a flat set of keywords from the JD analysis
    jd_keywords = set()
    for key in ('required_skills', 'keywords', 'tags', 'skills'):
        value = jd_analysis.get(key, [])
        if isinstance(value, list):
            jd_keywords.update(k.lower().strip() for k in value)
        elif isinstance(value, str):
            jd_keywords.update(k.lower().strip() for k in value.split(','))

    # Also tokenize the raw JD text if present (words 4+ chars to avoid noise)
    raw_jd = jd_analysis.get('raw_text', '') or jd_analysis.get('jd_text', '')
    if raw_jd:
        jd_keywords.update(w.lower() for w in re.findall(r'\b\w{4,}\b', raw_jd))

    # Remove very generic words that would score everything equally
    noise_words = {'with', 'that', 'this', 'from', 'have', 'will', 'team',
                   'work', 'able', 'good', 'high', 'into', 'your', 'more',
                   'role', 'must', 'well', 'they', 'them', 'year', 'time'}
    jd_keywords -= noise_words

    def score_experience(exp: dict) -> float:
        score = 0.0

        # Tags (high signal: manually curated by user)
        for tag in exp.get('tags', []):
            tag_lower = tag.lower()
            if any(kw in tag_lower for kw in jd_keywords):
                score += 5

        # Role title (strong signal)
        role = exp.get('role', '').lower()
        score += sum(3 for kw in jd_keywords if kw in role)

        # Raw bullet points (supporting signal)
        for bullet in exp.get('bullet_points_raw', []):
            score += sum(1 for kw in jd_keywords if kw in bullet.lower())

        # Recency bonus
        dates_str = exp.get('dates', '')
        if re.search(r'202[3-6]', dates_str):
            score += 2
        elif re.search(r'202[0-2]', dates_str):
            score += 1

        return score

    # Score, sort, and inject score into each experience dict
    scored = [(score_experience(exp), exp) for exp in experiences]
    scored.sort(key=lambda x: x[0], reverse=True)

    print("\n📊 Experience Relevance Ranking:")
    for s, exp in scored:
        mode = "direct" if s >= PIVOT_THRESHOLD else "PIVOT"
        print(f"   [{mode:6}] Score {s:5.1f} | {exp.get('company', '?')} — {exp.get('role', '?')} ({exp.get('dates', '?')})")

    selected = []
    for s, exp in scored:
        exp_copy = dict(exp)
        exp_copy['_relevance_score'] = s   # consumed by process_single_job, stripped before PDF
        selected.append(exp_copy)

    filtered = dict(master_data)
    filtered['master_experience'] = selected
    return filtered


def sanitize_llm_output(experiences: list) -> list:
    """
    Clean up LLM-generated experience entries and INJECT STABLE IDs.
    """
    if not isinstance(experiences, list): return []

    sanitized =[]
    for e_idx, exp in enumerate(experiences):
        if not isinstance(exp, dict): continue
        exp.pop('_relevance_score', None)

        bullets = exp.get('tailored_bullets',[])
        clean_bullets =[]
        
        for b_idx, b in enumerate(bullets):
            # Handle both string (fallback) and dict (new Intent format)
            if isinstance(b, str):
                text, intent = b, "general"
            else:
                text, intent = b.get("text", b.get("bullet", "")), b.get("intent", "general")

            # Strip markdown artifacts
            text = re.sub(r'\*{1,2}(.*?)\*{1,2}', r'\1', text)
            text = re.sub(r'`(.*?)`', r'\1', text)
            text = text.strip('- •').strip()

            if text:
                clean_bullets.append({
                    "id": f"b_{e_idx:02d}_{b_idx:02d}",
                    "text": text,
                    "intent": intent
                })

        exp['tailored_bullets'] = clean_bullets
        sanitized.append(exp)

    return sanitized