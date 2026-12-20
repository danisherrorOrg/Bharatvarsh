"""NFHS-5 district figures on the map's districts (a helper of counties.py, not a builder).

NFHS-5 surveyed the 707 districts of 2017; the map has the 735 of 2021 (geoBoundaries). The fact sheets carry no
Census codes, so districts are matched by name within their state/UT:

1. "district": the map district's own name (spelling normalised, plus ALIASES for names spelled differently).
   "merged": a map district that is two NFHS districts (geoBoundaries 2021 still has Bhiwani with Charkhi Dadri) takes
   the unweighted mean of their figures (≈; the fact sheets give no populations). geoBoundaries' "Barddhaman" is
   Purba Barddhaman (Paschim Barddhaman is its own district on the map).
2. "parent": a district made after 2017 has no fact sheet. It takes the figures of the district it was carved from:
   CARVED_FROM where known, else the NFHS district named like its largest 2011 parent (the crosswalk of
   census_districts.py). An approximation (≈).
3. null: no match (the polygon over Gilgit-Baltistan and PoK, which the survey did not cover).

NFHS figures are rates (% of children, births, households, people), so a part keeps its parent's rate.
"""

from __future__ import annotations

import re
import unicodedata

# (state code, normalised map name) → NFHS-5 district name, where the two spell a district differently. Checked by
# hand against the fact sheet list (rchiips.org/nfhs/districtfactsheet_NFHS-5.shtml) on 2026-12-20.
# A list means the map district is several NFHS districts ("merged"). Keys are norm()'d map (or 2011 parent) names.
ALIASES: dict[tuple[str, str], str | list[str]] = {
    ("IN-AN", "nicobars"): "Nicobar",
    ("IN-AP", "kadapaysr"): "Y.S.R.", ("IN-AP", "ysr"): "Y.S.R.",
    ("IN-AS", "southsalmaramankachar"): "South Salmara Mancachar",
    ("IN-AS", "karbianglongwest"): "West Karbi Anglong",
    ("IN-AS", "karbianglongeast"): "Karbi Anglong",
    ("IN-CG", "bemetra"): "Bemetara", ("IN-CG", "gariaband"): "Gariyaband", ("IN-CG", "kondagaon"): "Kodagaon",
    ("IN-CG", "dakshinbastardantewada"): "Dantewada",
    ("IN-GJ", "ahmadabad"): "Ahmedabad", ("IN-GJ", "batod"): "Botad", ("IN-GJ", "dohad"): "Dahod",
    ("IN-GJ", "panchmahals"): "Panchmahal",
    ("IN-HR", "bhiwani"): ["Bhiwani", "Dadri"],
    ("IN-MH", "ahmadnagar"): "Ahmednagar",
    ("IN-MP", "agar"): "Agar Malwa",
    ("IN-PB", "gurdaspur"): "Gurudaspur",
    ("IN-RJ", "jhunjhunun"): "Jhunjhunu",
    ("IN-TR", "sipahijula"): "Sepahijala", ("IN-TR", "unokoti"): "Unakoti",
    ("IN-TS", "jangaon"): "Jangoan", ("IN-TS", "bhadradri"): "Bhadradri Kothagudem",
    ("IN-TS", "komarambheem"): "Komaram Bheem Asifabad", ("IN-TS", "jagtial"): "Jagitial",
    ("IN-TS", "jayashankar"): "Jayashankar Bhupalapally", ("IN-TS", "warangalr"): "Warangal Rural",
    ("IN-TS", "warangalu"): "Warangal Urban", ("IN-TS", "yadadribhongiri"): "Yadadri Bhuvanagiri",
    ("IN-TS", "medchal"): "MedchalMalkajgiri", ("IN-TS", "jogulamba"): "Jogulamba Gadwal",
    ("IN-TS", "mahbubnagar"): "Mahabubnagar",
    ("IN-UK", "garhwal"): "Pauri Garhwal", ("IN-UK", "hardwar"): "Haridwar",
    ("IN-UP", "samli"): "Shamli", ("IN-UP", "allahabad"): "Prayagraj",
    ("IN-WB", "darjiling"): "Darjeeling", ("IN-WB", "barddhaman"): "Purba Barddhaman",
}

# (state code, norm()'d map name) → the NFHS district a district made after the survey was carved from.
CARVED_FROM: dict[tuple[str, str], str] = {
    ("IN-TS", "mulugu"): "Jayashankar Bhupalapally",   # 2019, from Jayashankar Bhupalpally
    ("IN-TS", "narayanpet"): "Mahabubnagar",           # 2019, from Mahabubnagar
    ("IN-WB", "kalimpong"): "Darjeeling",              # 2017, from Darjeeling
}


def norm(name: str) -> str:
    """Lower-case ASCII letters only, without the words "district" and "the"."""
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"\b(district|the)\b", " ", s.replace("&", " and "))
    return re.sub(r"[^a-z]", "", s)


def _mean(recs: list[dict], keys) -> dict:
    out = {}
    for k in keys:
        vals = [r.get(k) for r in recs]
        out[k] = None if any(v is None for v in vals) else round(sum(vals) / len(vals), 1)
    return out


def match_nfhs(nfhs: list[dict], districts: list[dict], parent_name: dict[str, str | None],
               keys) -> dict[str, dict]:
    """Map district code → {"values": {key: % or None}, "match": "district" | "merged" | "parent" | None,
    "nfhs": the NFHS district name(s) used}.

    `districts`: [{code, name, state_code}] (india_boundaries); `parent_name`: code → name of its largest 2011 parent
    district (Census PCA), or None; `keys`: the indicator keys to carry."""
    by_state: dict[str, dict[str, dict]] = {}
    for r in nfhs:
        by_state.setdefault(r["state"], {})[norm(r["name"])] = r
    none = {"values": {k: None for k in keys}, "match": None, "nfhs": None}

    def lookup(st: str, name: str | None) -> list[dict] | None:
        if not name:
            return None
        pool = by_state.get(st, {})
        alias = ALIASES.get((st, norm(name)))
        names = alias if isinstance(alias, list) else [alias or name]
        recs = [pool.get(norm(n)) for n in names]
        return recs if all(recs) else None

    out = {}
    for d in districts:
        st = d["state_code"]
        recs = lookup(st, d["name"])
        kind = "merged" if recs and len(recs) > 1 else "district"
        if not recs:
            carved = CARVED_FROM.get((st, norm(d["name"])))
            recs = lookup(st, carved) or lookup(st, parent_name.get(d["code"]))
            kind = "parent"
        out[d["code"]] = {"values": _mean(recs, keys), "match": kind,
                          "nfhs": "; ".join(r["name"] for r in recs)} if recs else dict(none)
    return out
