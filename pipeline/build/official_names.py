"""Today's official names of the states and districts that were renamed after their boundary file (a helper, not a builder).

geoBoundaries (2021) still writes "Allahabad" and "Kerala". The builders match every table by those names (district_names.py);
only what goes into web/data is renamed here, so a card says Prayagraj like the city in it. The old names stay findable in the
search box (web/js/app/aliases.js).

Sources: https://en.wikipedia.org/wiki/List_of_renamed_places_in_India and the districts' own articles there. Keralam: the
Kerala (Alteration of Name) Act, 2026, in force since 25 August 2026
(https://en.wikipedia.org/wiki/Kerala_(Alteration_of_Name)_Act,_2026).
"""

from __future__ import annotations

# state code → (name, Hindi)
STATES = {"IN-KL": ("Keralam", "केरलम")}
# (state code, name in the boundary file) → (name, Hindi)
DISTRICTS = {
    ("IN-AS", "Karimganj"): ("Sribhumi", "श्रीभूमि"),  # 2024
    ("IN-HR", "Gurgaon"): ("Gurugram", "गुरुग्राम"),  # 2016
    ("IN-HR", "Mewat"): ("Nuh", "नूंह"),  # 2016
    ("IN-KA", "Bangalore"): ("Bengaluru Urban", "बेंगलुरु शहरी"),  # Karnataka's: 2014
    ("IN-KA", "Bangalore Rural"): ("Bengaluru Rural", "बेंगलुरु ग्रामीण"),
    ("IN-KA", "Belgaum"): ("Belagavi", "बेलगावी"),
    ("IN-KA", "Bellary"): ("Ballari", "बल्लारी"),
    ("IN-KA", "Bijapur"): ("Vijayapura", "विजयपुरा"),
    ("IN-KA", "Chikmagalur"): ("Chikkamagaluru", "चिक्कमगलुरु"),
    ("IN-KA", "Gulbarga"): ("Kalaburagi", "कलबुर्गी"),
    ("IN-KA", "Mysore"): ("Mysuru", "मैसूरु"),
    ("IN-KA", "Shimoga"): ("Shivamogga", "शिवमोग्गा"),
    ("IN-KA", "Tumkur"): ("Tumakuru", "तुमकूरु"),
    ("IN-KA", "Ramanagara"): ("Bengaluru South", "बेंगलुरु दक्षिण"),  # 2025
    ("IN-MH", "Ahmadnagar"): ("Ahilyanagar", "अहिल्यानगर"),  # 2024
    ("IN-MH", "Aurangabad"): ("Chhatrapati Sambhajinagar", "छत्रपति संभाजीनगर"),  # 2023
    ("IN-MH", "Osmanabad"): ("Dharashiv", "धाराशिव"),  # 2023
    ("IN-MP", "Hoshangabad"): ("Narmadapuram", "नर्मदापुरम"),  # 2022
    ("IN-TS", "Warangal (R)"): ("Warangal", "वारंगल"),  # 2021
    ("IN-TS", "Warangal (U)"): ("Hanumakonda", "हनुमकोंडा"),  # 2021
    ("IN-UP", "Allahabad"): ("Prayagraj", "प्रयागराज"),  # 2018
    ("IN-UP", "Faizabad"): ("Ayodhya", "अयोध्या"),  # 2018
    ("IN-UP", "Jyotiba Phule Nagar"): ("Amroha", "अमरोहा"),  # 2012
    ("IN-UP", "Kanshiram Nagar"): ("Kasganj", "कासगंज"),  # 2012
    ("IN-UP", "Mahamaya Nagar"): ("Hathras", "हाथरस"),  # 2012
    ("IN-UP", "Sant Ravidas Nagar (Bhadohi)"): ("Bhadohi", "भदोही"),  # 2014
}


def _state(code: str) -> str:
    return code if code.startswith("IN-") else f"IN-{code}"


def state_name(code: str, name: str) -> str:
    """The state's name today. `code`: "IN-KL" or "KL"."""
    return STATES.get(_state(code), (name,))[0]


def district_name(state: str, name: str) -> str:
    """The district's name today. `state`: "IN-UP" or "UP"."""
    return DISTRICTS.get((_state(state), name), (name,))[0]


def district_hindi(state: str, name: str) -> str | None:
    """The Hindi of a renamed district, or None when it was not renamed."""
    hit = DISTRICTS.get((_state(state), name))
    return hit[1] if hit else None
