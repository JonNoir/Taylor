# --- START OF FILE config.py ---
import os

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

def get_user_tier(override_tier: str = None) -> str:
    """Single function to determine tier. Swap this for DB/Token lookup later."""
    if override_tier:
        return override_tier
    # For local development, default to pro. In production, extract from API request.
    return os.environ.get("DEFAULT_USER_TIER", "pro")

def can(feature: str, user_tier: str = None) -> bool:
    """Feature gate check. Use this everywhere."""
    tier = get_user_tier(user_tier)
    return ACCESS_TIERS.get(tier, ACCESS_TIERS["free"]).get(feature, False)

def get_limit(feature: str, user_tier: str = None):
    """Returns limit value or None for unlimited."""
    tier = get_user_tier(user_tier)
    return ACCESS_TIERS.get(tier, ACCESS_TIERS["free"]).get(feature)
# --- END OF FILE config.py ---