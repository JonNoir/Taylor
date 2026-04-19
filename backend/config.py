# --- START OF FILE config.py ---
import streamlit as st

ACCESS_TIERS = {
    "free": {
        "manual_edit": True,
        "surgical_regen": True,
        "surgical_regen_limit": 3,
        "byok": True,
        "template_count": 3,        
        "talent_graph": False,
        "narrative_architecture": False,
        "cover_letter": False,
        "pdf_history": False,
        "archetype_mapping": False,
    },
    "pro": {
        "manual_edit": True,
        "surgical_regen": True,
        "surgical_regen_limit": None,   # None = unlimited
        "byok": True,
        "template_count": None,          
        "talent_graph": True,
        "narrative_architecture": True,
        "cover_letter": True,
        "pdf_history": True,
        "archetype_mapping": False,      
    }
}

def get_user_tier() -> str:
    """Single function to determine tier. Swap this for DB lookup later."""
    return st.session_state.get("user_tier", "free")

def can(feature: str) -> bool:
    """Feature gate check. Use this everywhere."""
    tier = get_user_tier()
    return ACCESS_TIERS.get(tier, ACCESS_TIERS["free"]).get(feature, False)

def get_limit(feature: str):
    """Returns limit value or None for unlimited."""
    tier = get_user_tier()
    return ACCESS_TIERS.get(tier, ACCESS_TIERS["free"]).get(feature)
# --- END OF FILE config.py ---