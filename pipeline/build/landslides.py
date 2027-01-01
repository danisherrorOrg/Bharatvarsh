"""Rank of the hill districts by exposure to landslides, in a file of its own: landslides.json.

Like floods.json it is apart for its terms (no commercial use): web/js/floods.js adds its lens and column as it does those of the floods, when the file is there, and
deleting the file removes all of it. A district the atlas does not rank is null: it says nothing about landslides there.
"""

from __future__ import annotations

import json
from collections import Counter

from ..core.paths import WEB_DATA
from ..core.store import load_interim, load_interim_payload, write_web
from . import district_names
from .lenses import SPREAD, spread_mean, spread_population

REQUIRES = ["_world", "india_boundaries", "landslide_atlas", "counties.json"]
PRODUCES = ["landslides.json"]

# The atlas's names that no other rule finds.
NAMES = {("IN-AS", "North Cachar Hills"): "Dima Hasao"}
# Districts made between 2001 and 2011 wholly or mostly out of one that the atlas ranks (the 2011 ones have it as their 2011 parent).
MADE_2001_11 = {
    ("IN-AS", "Kamrup Metropolitan"): "Kamrup", ("IN-JK", "Bandipore"): "Baramulla", ("IN-JK", "Ganderbal"): "Srinagar",
    ("IN-JK", "Kishtwar"): "Doda", ("IN-JK", "Kulgam"): "Anantanag", ("IN-JK", "Ramban"): "Doda", ("IN-JK", "Reasi"): "Udhampur",
    ("IN-JK", "Samba"): "Jammu", ("IN-JK", "Shupiyan"): "Pulwama", ("IN-NL", "Kiphire"): "Tuensang", ("IN-NL", "Longleng"): "Tuensang",
    ("IN-NL", "Peren"): "Kohima",
}
ABOUT = ("147 hill districts in the order of what landslides can hit there, 1 being the most exposed. ISRO worked it out from the landslides it "
         "mapped from satellite pictures and from the people, workers and houses of each district (Landslide Atlas of India, 2023).")
NOT_RANKED = " A district without a rank was not ranked, which does not mean that landslides never happen there."
CARVED = " A district made since 2001 has the rank of the district it was part of."
NOTE = "An order, not a forecast: rank 2 is not half as exposed as rank 1. Only hill districts are ranked. Data for educational and non-profit use only (NRSC/ISRO)."

FIELD = {"key": "landslide_rank", "label": "Landslide exposure rank", "format": "int", "unit": "of 147 (1 is worst)", "higher_is": "neutral",
         "source": "landslide_atlas", "group": "Hazards", "description": ABOUT + NOT_RANKED + CARVED}
LENS = {"id": "landslides", "group": "hazards", "name": "Landslide exposure", "icon": "g-land", "emoji": "⛰️", "unit": "of 147 (1 is worst)",
        "format": "int", "scale": "linear", "higher_is": "neutral", "source": "landslide_atlas", "note": NOTE,
        "ramp": ["#4a1410", "#8c2f1b", "#c9602c", "#e6a04f", "#f2d08c", "#fbf0cf"], "domain": [1, 147],
        "description": ABOUT + NOT_RANKED + CARVED + SPREAD.split(" Gilgit")[0].replace("their values", "their ranks")}


def ranks(rows: list[dict], bounds: list[dict], parent_name: dict[str, str | None]) -> dict[str, int | None]:
    """District code → its rank. Every row of the atlas must find a district."""
    rows = [{**r, "name": NAMES.get((r["state"], r["name"]), r["name"])} for r in rows]
    found = district_names.match(rows, bounds, parent_name)
    by_name = {(r["state"], r["name"]): r for r in rows}
    for b in bounds:
        before = MADE_2001_11.get((b["state_code"], b["name"]))
        if before and not found[b["code"]][0]:
            found[b["code"]] = ([by_name[b["state_code"], before]], "parent")
    lost = [r["name"] for r in rows if not any(u is r for used, _ in found.values() for u in used)]
    if lost:
        raise ValueError(f"landslide atlas: no district for {lost}")
    print(f"    landslide_atlas match: {dict(Counter(kind for _, kind in found.values()))}")
    return {code: used[0]["rank"] if used else None for code, (used, _) in found.items()}


def build() -> None:
    world = load_interim("_world")
    doc = json.loads((WEB_DATA / "counties.json").read_text())
    rows = [dict(zip(doc["columns"], r)) for r in doc["rows"]]
    if [r["code"] for r in rows] != world["counties"]:
        raise ValueError("counties.json rows are not in world.json county order: rebuild counties")
    bounds = {d["code"]: d for d in load_interim("india_boundaries")["districts"]}
    names = doc["census_2011_names"]
    parent_name = {r["code"]: names[r["census_2011"].split(";")[0]] if r["census_2011"] else None for r in rows}
    payload = load_interim_payload("landslide_atlas")
    by_code = ranks(payload["data"]["districts"], [bounds[r["code"]] for r in rows], parent_name)
    values = [by_code[r["code"]] for r in rows]
    _, weights = spread_population(world, [r["population"] for r in rows], [r["cell"] for r in rows])
    write_web("landslides.json", {
        "vintage": payload["vintage"],
        "license": "© 2023 NRSC/ISRO: educational or non-profit use with the citation, no commercial use",
        "field": FIELD, "values": values, "lens": {**LENS, "values": [None if v is None else round(v) for v in spread_mean(weights, values, 1)]},
    })
