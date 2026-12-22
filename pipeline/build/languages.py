"""Languages and mother tongues of each district (a helper of counties.py and lenses.py, not a builder).

From Census 2011 table C-16, carried onto today's districts by census_districts.py (`c16`: people by C-16 code; codes
ending in 000 are the Census's languages, the others the mother tongues grouped under them). "Language" here is the
Census's grouping: Hindi holds Bhojpuri, Rajasthani, Chhattisgarhi and some fifty other mother tongues, so the main
language of a district can be Hindi while its main mother tongue is Bhojpuri.
"""

from __future__ import annotations

import re

# Colours of the languages most often the largest; any other language that is the largest somewhere takes the next of
# SPARE, in order of how many hexes it holds.
COLORS = {
    "hindi": "#e3a23c", "bengali": "#3f9e6e", "telugu": "#c8643b", "marathi": "#d95f8e", "tamil": "#b5473a",
    "gujarati": "#6aa84f", "kannada": "#e6c84f", "odia": "#4f9ec0", "malayalam": "#2f7f5f", "punjabi": "#8a5bb5",
    "assamese": "#5a7fd0", "urdu": "#2f9e9e", "maithili": "#c9a26b", "santali": "#8f4a2a", "kashmiri": "#6f8fbf",
    "nepali": "#b07fd0", "konkani": "#e08a5a", "manipuri": "#9fbf5a", "bodo": "#5fbfa0", "dogri": "#cf7f7f",
    "bhili": "#a3773a", "gondi": "#7a9a3a", "ladakhi": "#9ab8d8", "mizo": "#d0b0e0", "khasi": "#e0a0a0",
    "garo": "#a0c0a0", "tripuri": "#c08060", "tulu": "#60a0c0", "other_languages": "#8a8a96",
}
SPARE = ["#7f6fbf", "#bf9f5f", "#5f9fbf", "#bf5f7f", "#9fbf7f", "#df9f7f", "#7fbfbf", "#bf7fbf", "#afaf6f", "#6f8f6f",
         "#cf8faf", "#8fafcf", "#cfaf8f", "#6f6faf", "#af6f6f", "#8fcf8f", "#cfcf8f", "#8f8fcf", "#cf8f6f", "#6fafaf"]
TOP = 3  # languages named in top_languages


def slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")


def percent(f: float) -> str:
    return f"{round(100 * f)}%" if f >= 0.005 else "<1%"


def language_people(c16: dict | None) -> dict[str, int]:
    """C-16 code → people, languages only (codes ending in 000)."""
    return {c: n for c, n in (c16 or {}).items() if c.endswith("000")}


def district_languages(c16: dict | None, names: dict[str, str]) -> dict:
    """counties.json columns of one district: language (slug of the largest language), language_share, top_languages,
    mother_tongue ("Bhojpuri 62%"), other_language (share whose language is not the largest). All None without C-16."""
    langs = language_people(c16)
    total = sum(langs.values())
    if not total:
        return {"language": None, "language_share": None, "other_language": None, "top_languages": None,
                "mother_tongue": None}
    ranked = sorted(langs.items(), key=lambda kv: (-kv[1], kv[0]))
    top_code, top_n = ranked[0]
    tongues = sorted(((n, c) for c, n in c16.items() if not c.endswith("000")), key=lambda t: (-t[0], t[1]))
    mt = f"{names[tongues[0][1]]} {percent(tongues[0][0] / total)}" if tongues else None
    return {
        "language": slug(names[top_code]),
        "language_share": top_n / total,
        "other_language": 1 - top_n / total,
        "top_languages": "; ".join(f"{names[c]} {percent(n / total)}" for c, n in ranked[:TOP]),
        "mother_tongue": mt,
    }
