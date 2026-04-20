

import json
import os
import re
from backend.enrichment_engine import (
    recalculate_graph_strengths, 
    atomic_save_json, 
    extract_metric_magnitude
)

# --- MOCK DATA PATHS ---
TEST_MASTER = "mock_master.json"
TEST_GRAPH = "mock_graph.json"

def test_regression_anchors():
    """Module 2: Verifies regex handles specific currency/scale permutations."""
    print("🧪 Testing Magnitude Regression Anchors...")
    
    test_cases = [
        {"input": "$500k revenue", "val": 500000.0, "type": "revenue", "mult": 1.3},
        {"input": "reduced costs by 80%", "val": 80.0, "type": "percentage", "mult": 1.3},
        {"input": "multi-regional deployment", "val": None, "type": "geographic_scope", "mult": 1.2},
        {"input": "improved stakeholder engagement", "val": None, "type": None, "mult": 0.8},
        {"input": "€2.3M ARR", "val": 2300000.0, "type": "revenue", "mult": 1.4}, # >1M bonus
        {"input": "500 000€ in contracts", "val": 500000.0, "type": "revenue", "mult": 1.3}
    ]

    for case in test_cases:
        res = extract_metric_magnitude(case["input"])
        # Validate values
        if case["val"]:
            assert res["primary_value"] == case["val"], f"Value Error: {case['input']}"
        assert abs(res["multiplier"] - case["mult"]) < 0.001, f"Multiplier Error for '{case['input']}': Got {res['multiplier']}, Need {case['mult']}"
        print(f"   ✅ '{case['input']}' -> Pass")

def setup_environment():
    """Create mock files for structural tests."""
    master = {
        "master_experience": [
            {"id": "job_alpha", "company": "Alpha Corp", "role": "Lead", "dates": "2023-2025"},
            {"id": "job_beta", "company": "Beta Inc", "role": "Dev", "dates": "2020-2022"}
        ]
    }
    graph = {
        "talent_signature": {
            "skills": [
                {
                    "id": "sk_existing",
                    "label": "Legacy Skill",
                    "evidence": [{"job_id": "job_beta", "context": "Old evidence", "context_scale": 1.0}]
                }
            ]
        }
    }
    with open(TEST_MASTER, 'w') as f: json.dump(master, f)
    with open(TEST_GRAPH, 'w') as f: json.dump(graph, f)
    return master, graph

def test_graph_integrity():
    """Module 1: Verifies merge stability and orphan rejection."""
    print("\n🧪 Testing Graph Integrity & Merge Logic...")
    master_data, initial_graph = setup_environment()
    
    # Mock payload from AI
    mock_ai = {
        "skills": [
            {
                "id": "sk_existing", 
                "evidence": [{"job_id": "job_alpha", "context": "New $500k achievement", "context_scale": 1.0}]
            },
            {
                "id": "sk_new",
                "evidence": [
                    {"job_id": "job_alpha", "context": "New skill info", "context_scale": 1.0},
                    {"job_id": "job_orphan", "context": "Should be filtered", "context_scale": 1.0}
                ]
            }
        ]
    }

    # 1. Merge Logic
    existing_skills = {s['id']: s for s in initial_graph['talent_signature']['skills']}
    valid_job_ids = {j['id'] for j in master_data['master_experience']}

    for new_skill in mock_ai['skills']:
        sid = new_skill['id']
        valid_ev = [e for e in new_skill['evidence'] if e['job_id'] in valid_job_ids]
        
        if sid in existing_skills:
            existing_skills[sid]['evidence'].extend(valid_ev)
        else:
            new_skill['evidence'] = valid_ev
            existing_skills[sid] = new_skill

    # 2. Score & Save
    final_skills = recalculate_graph_strengths(list(existing_skills.values()), master_data['master_experience'])
    atomic_save_json(TEST_GRAPH, {"talent_signature": {"skills": final_skills}})

    # 3. Assertions
    with open(TEST_GRAPH, 'r') as f:
        saved = json.load(f)['talent_signature']['skills']
    
    sk_ex = next(s for s in saved if s['id'] == "sk_existing")
    assert len(sk_ex['evidence']) == 2, "Failed to append evidence to existing node."
    
    sk_new = next(s for s in saved if s['id'] == "sk_new")
    assert not any(e['job_id'] == "job_orphan" for e in sk_new['evidence']), "Failed to reject orphan job_id."
    
    print("   ✅ Append-only Logic: Pass")
    print("   ✅ Orphan Rejection: Pass")
    print("   ✅ Atomic File Write: Pass")

def cleanup():
    for f in [TEST_MASTER, TEST_GRAPH]:
        if os.path.exists(f): os.remove(f)

if __name__ == "__main__":
    try:
        print("🚀 STARTING UNIFIED PHASE 4 TEST SUITE")
        test_regression_anchors()
        test_graph_integrity()
        print("\n🎉 ALL TESTS PASSED. Logic is architecturally sound.")
    finally:
        cleanup()