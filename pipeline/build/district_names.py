"""Find a map district in tables that name districts their own way (a helper of counties.py, not a builder).

NITI Aayog's poverty index and the flood severity index key districts by name, each with its own spelling and
its own year's districts. Within a state/UT a map district (geoBoundaries 2021) takes, in this order:

1. "district": the row with its own name, in any spelling: same letters, else same sound (`sound`), else one of the other
   names in ALSO. "merged": Bhiwani is still one district on the map, so it takes the mean of Bhiwani and Charkhi Dadri.
2. "parent": the row of the district it was carved from (CARVED_FROM, else its largest 2011 parent), ≈.
3. None.

A row name that two map districts could claim by sound is not matched by sound at all.
"""

from __future__ import annotations

import re

from .health import norm

# (state code, map name) → the same district's other names. Old and new official names, English and local spellings.
ALSO: dict[tuple[str, str], list[str]] = {
    ("IN-AN", "Nicobars"): ["Nicobar"],
    ("IN-AN", "South Andaman"): ["South Andamans"],
    ("IN-AP", "Sri Potti Sriramulu Nellore"): ["SPSR Nellore", "S.P.S. Nellore", "Sri Potti Sriramulu Nell*"],
    ("IN-AP", "Anantapur"): ["Ananthapuramu"],
    ("IN-AP", "Kadapa(YSR)"): ["Y.S.R.", "Y.S.R. Kadapa", "Y.S.R. (Kadapa)"],
    ("IN-AR", "Dibang Valley"): ["Upper Dibang Valley"],
    ("IN-AS", "Karimganj"): ["Sribhumi"],  # renamed in 2024
    ("IN-AS", "Karbi Anglong East"): ["Karbi Anglong"],
    ("IN-AS", "Karbi Anglong West"): ["West Karbi Anglong"],
    ("IN-AS", "South Salmara-Mankachar"): ["South Salmara Mancachar"],
    ("IN-AS", "Kamrup Metropolitan"): ["Kamrup Metro"],
    ("IN-BR", "Pashchim Champaran"): ["West Champaran"],
    ("IN-BR", "Purba Champaran"): ["East Champaran", "Purbi Champaran"],
    ("IN-BR", "Kaimur (Bhabua)"): ["Kaimur"],
    ("IN-CG", "Baloda Bazar"): ["Balodabazar-Bhatapara"],
    ("IN-CG", "Balrampur"): ["Balrampur-Ramanujganj"],
    ("IN-CG", "Uttar Bastar Kanker"): ["Uttar Bastar Kanker (Kanker)", "Kanker"],
    ("IN-CG", "Dakshin Bastar Dantewada"): ["Dakshin Bastar Dantewada (Dantewada)", "Dantewada"],
    ("IN-GJ", "Kachchh"): ["Kutch"],
    ("IN-GJ", "The Dangs"): ["Dang"],
    ("IN-GJ", "Chhota Udaipur"): ["Chota Udaipur", "Chhotaudepur"],
    ("IN-GJ", "Aravalli"): ["Arvalli"],
    ("IN-GJ", "Panch Mahals"): ["Panchmahal"],
    ("IN-HR", "Gurgaon"): ["Gurugram"],
    ("IN-HR", "Mewat"): ["Nuh", "Nuh (Mewat)"],
    ("IN-JH", "Pashchimi Singhbhum"): ["West Singhbhum", "Pashchimi Singhbhum (West Singhbhum)"],
    ("IN-JH", "Purbi Singhbhum"): ["East Singhbhum", "Purbi Singhbhum (East Singhbhum)", "East Singhbum"],
    ("IN-JK", "Badgam"): ["Badgam (Budgam)"],
    ("IN-JK", "Punch"): ["Punch (Poonch)"],
    ("IN-KA", "Bangalore"): ["Bengaluru Urban", "Bangalore (Bengaluru Urban)"],
    ("IN-KA", "Bangalore Rural"): ["Bangalore Rural (Bengaluru Rural )"],
    ("IN-KA", "Belgaum"): ["Belagavi"],
    ("IN-KA", "Bellary"): ["Bellary (Ballari)"],
    ("IN-KA", "Bijapur"): ["Vijayapura", "Bijapur (Vijayapura)"],
    ("IN-KA", "Gulbarga"): ["Kalaburagi", "Gulbarga (Kalaburagi)"],
    ("IN-KA", "Shimoga"): ["Shivamogga"],
    ("IN-KA", "Ramanagara"): ["Bengaluru South"],  # renamed in 2025
    ("IN-LA", "Leh(Ladakh)"): ["Leh", "Leh Ladakh"],
    ("IN-MH", "Ahmadnagar"): ["Ahilyanagar"],  # renamed in 2024
    ("IN-MH", "Aurangabad"): ["Chhatrapati Sambhajinagar"],  # renamed in 2023
    ("IN-MH", "Bid"): ["Bid (Beed)"],
    ("IN-MH", "Raigarh"): ["Raigad"],
    ("IN-MH", "Osmanabad"): ["Dharashiv"],  # renamed in 2023
    ("IN-MP", "Agar"): ["Agar Malwa"],
    ("IN-MP", "Hoshangabad"): ["Hoshangabad (Narmadapuram)", "Narmadapuram"],
    ("IN-MP", "Khandwa (East Nimar)"): ["Khandwa", "East Nimar"],
    ("IN-MP", "Khargone (West Nimar)"): ["Khargone", "West Nimar"],
    ("IN-MP", "Narsimhapur"): ["Narsinghpur"],
    ("IN-OD", "Kendujhar"): ["Keonjhar"],
    ("IN-OD", "Baleshwar"): ["Balasore"],
    ("IN-OD", "Baudh"): ["Baudh (Boudh)"],
    ("IN-OD", "Debagarh"): ["Deogarh"],
    ("IN-OD", "Subarnapur"): ["Sonepur"],
    ("IN-PB", "Muktsar"): ["Sri Muktsar Sahib", "Muktsar (Sri Muktsar Sahib)"],
    ("IN-PB", "Sahibzada Ajit Singh Nagar"): ["S.A.S. Nagar", "Sahibzada Ajit Singh Nag*",
                                              "Sahibzada Ajit Singh Nagar (S.A.S Nagar)"],
    ("IN-RJ", "Jhunjhunun"): ["Jhunjhunu"],
    ("IN-SK", "East District"): ["East Sikkim", "Gangtok"],
    ("IN-SK", "North District"): ["North Sikkim", "Mangan"],
    ("IN-SK", "South District"): ["South Sikkim", "Namchi"],
    ("IN-SK", "West District"): ["West Sikkim", "Gyalshing"],
    ("IN-TN", "Thoothukkudi"): ["Thoothukkudi (Tuticorin)", "Tuticorin"],
    ("IN-PY", "Puducherry"): ["Pondicherry"],
    ("IN-TS", "Bhadradri"): ["Bhadradri Kothagudem"],
    ("IN-TS", "Jayashankar"): ["Jayashankar Bhupalapally"],
    ("IN-TS", "Jogulamba"): ["Jogulamba Gadwal"],
    ("IN-TS", "Komaram Bheem"): ["Kumuram Bheem Asifabad", "Komaram Bheem Asifabad"],
    ("IN-TS", "Medchal"): ["Medchal Malkajgiri"],
    ("IN-TS", "Warangal (R)"): ["Warangal Rural", "Warangal"],
    ("IN-TS", "Warangal (U)"): ["Warangal Urban", "Hanumakonda"],
    ("IN-TS", "Yadadri Bhongiri"): ["Yadadri Bhuvanagiri"],
    ("IN-UK", "Garhwal"): ["Pauri Garhwal", "Garhwal (Pauri Garhwal)"],
    ("IN-UP", "Allahabad"): ["Prayagraj", "Allahabad (Prayagraj)"],
    ("IN-UP", "Faizabad"): ["Ayodhya", "Faizabad (Ayodhya)"],
    ("IN-UP", "Jyotiba Phule Nagar"): ["Amroha", "Jyotiba Phule Nagar (Amroha)"],
    ("IN-UP", "Kanshiram Nagar"): ["Kasganj"],
    ("IN-UP", "Kheri"): ["Lakhimpur Kheri"],
    ("IN-UP", "Mahamaya Nagar"): ["Hathras", "Mahamaya Nagar (Hathras)"],
    ("IN-UP", "Sant Ravidas Nagar (Bhadohi)"): ["Bhadohi"],
    ("IN-WB", "Barddhaman"): ["Purba Bardhaman"],  # geoBoundaries has Paschim Barddhaman as its own district
    ("IN-WB", "Dakshin Dinajpur"): ["Dakshin Dinajpur (Dinajpur Dakshin)", "Dinajpur Dakshin"],
    ("IN-WB", "Haora"): ["Howrah"],
    ("IN-WB", "Hugli"): ["Hugli (Hooghly)"],
    ("IN-WB", "Koch Bihar"): ["Cooch Behar", "Koch Bihar (Coochbehar)"],
    ("IN-WB", "Maldah"): ["Malda"],
    ("IN-WB", "North Twenty Four Parganas"): ["North 24 Parganas", "24 Paraganas North", "North Twenty Four Pargan*"],
    ("IN-WB", "Paschim Medinipur"): ["Medinipur West", "Paschim Medinipur (Medinipur West)"],
    ("IN-WB", "Purba Medinipur"): ["Medinipur East", "Purba Medinipur (Medinipur East)"],
    ("IN-WB", "South Twenty Four Parganas"): ["South 24 Parganas", "24 Paraganas South", "South Twenty Four Pargan*"],
    ("IN-WB", "Uttar Dinajpur"): ["Uttar Dinajpur (Dinjapur Uttar)", "Dinajpur Uttar"],
}
MERGED = {("IN-HR", "Bhiwani"): (["Bhiwani"], ["Charkhi Dadri", "Charki Dadri"])}
# Districts made after the tables' lists → the district they were carved from (where the 2011 parent is not enough).
CARVED_FROM = {
    ("IN-CG", "Gaurella Pendra Marwahi"): "Bilaspur",  # 2020
    ("IN-MZ", "Hnahthial"): "Lunglei", ("IN-MZ", "Khawzawl"): "Champhai", ("IN-MZ", "Saitual"): "Aizawl",  # 2019
    ("IN-TN", "Mayiladuthurai"): "Nagapattinam",       # 2020
    ("IN-TS", "Mulugu"): "Jayashankar", ("IN-TS", "Narayanpet"): "Mahabubnagar",  # 2019
    ("IN-WB", "Kalimpong"): "Darjiling",               # 2017
}

_SOUNDS = (("aa", "a"), ("ee", "i"), ("oo", "u"), ("ou", "u"), ("w", "v"), ("sh", "s"), ("ch", "c"), ("th", "t"),
           ("dh", "d"), ("bh", "b"), ("gh", "g"), ("kh", "k"), ("ph", "f"), ("j", "z"), ("y", "i"), ("ck", "k"))


def key(name: str) -> str:
    """norm(), keeping digits and the '*' of a cut-off name."""
    return norm(name) + "".join(re.findall(r"[\d*]", name))


def sound(name: str) -> str:
    """Consonant skeleton: Ahmadabad = Ahmedabad, Baramula = Baramulla, Shupiyan = Shopian."""
    s = norm(name)
    for a, b in _SOUNDS:
        s = s.replace(a, b)
    s = re.sub(r"(.)\1+", r"\1", s)
    return s[:1] + re.sub(r"[aeiou]", "", s[1:])


def match(rows: list[dict], districts: list[dict], parent_name: dict[str, str | None]) -> dict[str, tuple]:
    """Map district code → (the rows used, "district" | "merged" | "parent" | None).

    `rows`: [{state, name, …}]; `districts`: [{code, name, state_code}]; `parent_name`: code → largest 2011 parent."""
    pool: dict[str, dict[str, dict]] = {}
    for r in rows:
        names = pool.setdefault(r["state"], {})
        if key(r["name"]) in names:
            raise ValueError(f"two rows named {r['name']} in {r['state']}")
        names[key(r["name"])] = r

    def by_name(st, name):
        for n in (name, *ALSO.get((st, name), [])):
            if key(n) in pool.get(st, {}):
                return pool[st][key(n)]
        return None

    out, taken = {}, set()
    for d in districts:
        st = d["state_code"]
        if (st, d["name"]) in MERGED:
            recs = [next((pool.get(st, {})[key(n)] for n in names if key(n) in pool.get(st, {})), None)
                    for names in MERGED[(st, d["name"])]]
            recs = [r for r in recs if r]
        else:
            rec = by_name(st, d["name"])
            recs = [rec] if rec else []
        if recs:
            out[d["code"]] = (recs, "merged" if len(recs) > 1 else "district")
            taken.update(id(r) for r in recs)
    left = [d for d in districts if d["code"] not in out]
    for d in left:  # by sound: exactly one unclaimed row, claimed by exactly one map district
        st, s = d["state_code"], sound(d["name"])
        free = [r for r in pool.get(st, {}).values() if id(r) not in taken and sound(r["name"]) == s]
        rivals = [o for o in left if o["state_code"] == st and sound(o["name"]) == s]
        if len(free) == 1 and len(rivals) == 1:
            out[d["code"]] = (free, "district")
    code_of = {(d["state_code"], key(d["name"])): d["code"] for d in districts}
    own = dict(out)
    for d in left:
        if d["code"] in out:
            continue
        st = d["state_code"]
        for parent in (CARVED_FROM.get((st, d["name"])), parent_name.get(d["code"])):
            if not parent:
                continue
            hit = own.get(code_of.get((st, key(parent))))
            rec = hit[0] if hit else ([by_name(st, parent)] if by_name(st, parent) else None)
            if rec:
                out[d["code"]] = (rec, "parent")
                break
        else:
            out[d["code"]] = ([], None)
    return out


def values(matched: dict[str, tuple], field: str) -> dict[str, float | None]:
    """code → the mean of `field` over the rows used (None when there is no row or a value is missing)."""
    out = {}
    for code, (recs, _) in matched.items():
        vals = [r.get(field) for r in recs]
        out[code] = sum(vals) / len(vals) if vals and None not in vals else None
    return out
