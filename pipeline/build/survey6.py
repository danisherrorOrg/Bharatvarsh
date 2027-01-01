"""The newest health survey's figures, NFHS-6 (2023-24), in a file of their own: nfhs6.json.

counties.json, states.json and lenses.json hold the NFHS-5 figures. The browser (web/js/survey6.js) puts these in their place and
adds the change between the two surveys; without the file the map shows NFHS-5, with its years. They are kept apart because IIPS calls them
provisional, and because they come on IIPS's own terms, not the government's open licence (pipeline/sources/nfhs6.py).

A change is the difference of the two figures printed on the same NFHS-6 fact sheet, so it is IIPS's own comparison. It is null
where the sheet prints no older figure because the district's borders changed. For eight districts (six in Delhi; Mahoba and
Mahrajganj) the older figure on the sheet is the one that our NFHS-5 table has under a neighbour's name.
"""

from __future__ import annotations

import json
from collections import Counter

from ..core.paths import WEB_DATA
from ..core.store import load_interim, load_interim_payload, write_web
from . import district_names
from .lenses import DOMAIN_NOTE, SPREAD, percentile_domain, spread_mean, spread_population

REQUIRES = ["_world", "india_boundaries", "nfhs6_districts", "counties.json"]
PRODUCES = ["nfhs6.json"]

SOURCE = "nfhs6_districts"
KEYS = ("stunting", "institutional_births")
SHEET = " NFHS-6 fact sheets, 2023–24, provisional. Manipur was not surveyed."
CHANGE = (" The difference in percentage points between NFHS-5 (2019–21) and NFHS-6 (2023–24), as the NFHS-6 fact sheet "
          "prints both. Empty where the district's borders changed in between.")
CARVED = " A district made after the survey has the figure of the district it was carved from, ≈."


def _field(key, label, fmt, unit, higher_is, description):
    return {"key": key, "label": label, "format": fmt, "unit": unit, "higher_is": higher_is, "source": SOURCE,
            "description": description}


FIELDS = [
    _field("stunting", "Stunting", "pct", "of children under 5", "bad",
           "Children under 5 too short for their age, a sign of too little food or repeated illness over years (height for age "
           "below −2 SD of the WHO standard)." + SHEET + CARVED),
    _field("stunting_change", "Stunting: change", "points", "since 2019–21", "bad",
           "Change in the share of children under 5 who are too short for their age." + CHANGE + CARVED),
    _field("institutional_births", "Institutional births", "pct", "of births", "good",
           "Births in the 5 years before the survey that took place in a health facility." + SHEET + CARVED),
    _field("institutional_births_change", "Institutional births: change", "points", "since 2019–21", "good",
           "Change in the share of births that took place in a health facility." + CHANGE + CARVED),
    _field("nfhs6_match", "NFHS-6 district", "text", None, "neutral",
           "How the NFHS-6 figures were found: \"district\" (the fact sheet of this district), \"merged\" (the mean of the sheets "
           "of the districts it covers: Bhiwani), \"parent\" (the sheet of the district it was carved from, ≈) or null (none)."),
]
NOTE = ("NFHS-6 survey of 2023–24: provisional, and a sample estimate with sampling error. Manipur was not surveyed, and the "
        "district of Puducherry is missing in the table used.")
CHANGE_NOTE = ("Both surveys are samples, so a change of a few points can be chance. Empty where borders changed between the "
               "surveys, and in Manipur, which was not surveyed in 2023–24.")
SPREAD_NFHS = SPREAD.replace("the Census and NFHS could not count there", "the survey could not go there")
FALL_GOOD = ["#0f5e57", "#2e9c8a", "#8fcbb8", "#efe6d2", "#e8a07a", "#c2463d", "#7a1f2b"]
LENSES = [
    {"id": "stunting", "name": "Stunting", "icon": "l-stunting", "emoji": "📏", "unit": "of children under 5", "format": "pct",
     "higher_is": "bad", "note": NOTE, "ramp": ["#fbe6c5", "#f5ba98", "#ee8a82", "#dc7176", "#a8577e", "#5e3c63"],
     "description": "Children too short for their age, a sign of too little food or repeated illness over years. Measured in "
     "children under 5: height for age more than 2 standard deviations below the WHO reference median (NFHS-6 district fact "
     "sheets, 2023–24)."},
    {"id": "stunting_change", "name": "Stunting: change", "icon": "l-stunting", "emoji": "📏", "unit": "since 2019–21",
     "format": "points", "higher_is": "bad", "note": CHANGE_NOTE, "ramp": FALL_GOOD,
     "description": "How much the share of children too short for their age rose or fell between the surveys of 2019–21 (NFHS-5) "
     "and 2023–24 (NFHS-6), in percentage points. Green: fewer such children than before."},
    {"id": "institutional_births", "name": "Institutional births", "icon": "l-births", "emoji": "🏥", "unit": "of births",
     "format": "pct", "higher_is": "good", "note": NOTE,
     "ramp": ["#3b0a1e", "#7a1f3d", "#b9534f", "#e3a35c", "#c9d97a", "#7ecf8e"],
     "description": "Births in the 5 years before the survey that took place in a health facility, public or private (NFHS-6 "
     "district fact sheets, 2023–24)."},
    {"id": "institutional_births_change", "name": "Institutional births: change", "icon": "l-births", "emoji": "🏥",
     "unit": "since 2019–21", "format": "points", "higher_is": "good", "note": CHANGE_NOTE, "ramp": FALL_GOOD[::-1],
     "description": "How much the share of births in a health facility rose or fell between the surveys of 2019–21 (NFHS-5) and "
     "2023–24 (NFHS-6), in percentage points. Green: more births in a health facility than before."},
]


def figures(rec: dict) -> dict:
    """{indicator: share, indicator_change: difference of shares} from a fact sheet's {indicator: %, indicator_before: %}."""
    out = {}
    for k in KEYS:
        now, before = rec.get(k), rec.get(f"{k}_before")
        out[k] = None if now is None else round(now / 100, 4)
        out[f"{k}_change"] = None if now is None or before is None else round((now - before) / 100, 4)
    return out


def symmetric(values: list) -> list[float]:
    """[−d, d], d the 98th percentile of the changes' size in whole points, so that no change is the ramp's middle."""
    lo, hi = percentile_domain([abs(v) for v in values if v is not None], False)
    d = max(0.01, round(max(abs(lo), abs(hi)), 2))
    return [-d, d]


def build() -> None:
    world = load_interim("_world")
    doc = json.loads((WEB_DATA / "counties.json").read_text())
    rows = [dict(zip(doc["columns"], r)) for r in doc["rows"]]
    if [r["code"] for r in rows] != world["counties"]:
        raise ValueError("counties.json rows are not in world.json county order: rebuild counties")
    bounds = {d["code"]: d for d in load_interim("india_boundaries")["districts"]}
    names = doc["census_2011_names"]
    parent_name = {r["code"]: names[r["census_2011"].split(";")[0]] if r["census_2011"] else None for r in rows}
    payload = load_interim_payload(SOURCE)
    data = payload["data"]
    m = district_names.match(data["districts"], [bounds[r["code"]] for r in rows], parent_name)
    print(f"    nfhs6 match: {dict(Counter(kind for _, kind in m.values()))}")
    mean = {f: district_names.values(m, f) for k in KEYS for f in (k, f"{k}_before")}
    table = []
    for r in rows:
        code = r["code"]
        v = figures({f: mean[f][code] for f in mean}) | {"nfhs6_match": m[code][1]}
        table.append([v[f["key"]] for f in FIELDS])
    _, weights = spread_population(world, [r["population"] for r in rows], [r["cell"] for r in rows])
    at = {f["key"]: i for i, f in enumerate(FIELDS)}
    lenses = []
    for lens in LENSES:
        hexes = spread_mean(weights, [t[at[lens["id"]]] for t in table], 3)
        change = lens["format"] == "points"
        lenses.append({**lens, "group": "health", "scale": "linear", "source": SOURCE,
                       "description": lens["description"] + SPREAD_NFHS + ("" if change else DOMAIN_NOTE),
                       "domain": symmetric(hexes) if change else percentile_domain(hexes, False), "values": hexes})
    write_web("nfhs6.json", {
        "vintage": payload.get("vintage"), "years": "2023–24",
        "terms": "International Institute for Population Sciences (IIPS), NFHS-6, 2023–24, provisional results. Reproduced under "
                 "IIPS's copyright policy, with the source acknowledged: https://www.iipsdata.ac.in/Copyright-Policy",
        "columns": [f["key"] for f in FIELDS], "fields": FIELDS, "rows": table,
        "states": {code.removeprefix("IN-"): figures(s) for code, s in sorted(data["states"].items())},
        "nation": figures(data["nation"]), "lenses": lenses,
    })
