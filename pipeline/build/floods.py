"""Flood severity by district and hex, in a file of its own: floods.json.

The District Flood Severity Index is licensed CC BY-NC 4.0 (no commercial use), unlike everything else on the map, and the
district data it would sit beside is ODbL (share alike). So it is kept out of counties.json and lenses.json: the browser
(web/js/floods.js) adds the column and the lens back when the file is there, and deleting the file removes all of it.
"""

from __future__ import annotations

import json
from collections import Counter

from ..core.paths import WEB_DATA
from ..core.store import load_interim, load_interim_payload, write_web
from . import district_names
from .counties import BY_NAME
from .lenses import DOMAIN_NOTE, SPREAD, percentile_domain, spread_mean, spread_population

REQUIRES = ["_world", "_census_districts", "india_boundaries", "census2011_pca", "flood_severity", "counties.json"]
PRODUCES = ["floods.json"]

FIELD = {
    "key": "flood_severity", "label": "Flood severity index", "format": "float", "unit": "index", "higher_is": "bad",
    "source": "flood_severity",
    "description": "District Flood Severity Index of the India Flood Inventory: floods recorded by IMD 1967–2023, by deaths, "
    "injuries, area flooded, duration and people. A relative score. Null for 12 districts whose name another "
    "state also has (the source gives them two conflicting values)." + BY_NAME,
}
LENS = {
    "id": "floods", "group": "hazards", "name": "Flood severity", "icon": "l-floods", "emoji": "🌊", "unit": "index",
    "format": "float", "scale": "linear", "higher_is": "bad", "source": "flood_severity",
    "note": "A relative index of recorded floods, not a forecast; records depend on reporting. Data licensed for "
    "non-commercial use only (CC BY-NC 4.0).",
    "ramp": ["#e8f1f2", "#b7d5de", "#7fb0c8", "#4a83ad", "#27568a", "#122c5a"],
    "description": "District Flood Severity Index: floods recorded by the India Meteorological Department, "
    "1967–2023, combining deaths, injuries, area flooded, duration and people (Saharia et al. 2025, India Flood "
    "Inventory). Twelve districts whose name another state also has (Aurangabad, Balrampur, Bilaspur, Hamirpur, "
    "Pratapgarh, Raigarh) have no value: the source gives two conflicting ones."
    + SPREAD.replace("the Census and NFHS could not count there", "the sources do not cover them") + DOMAIN_NOTE,
}


def build() -> None:
    world = load_interim("_world")
    doc = json.loads((WEB_DATA / "counties.json").read_text())
    rows = [dict(zip(doc["columns"], r)) for r in doc["rows"]]
    if [r["code"] for r in rows] != world["counties"]:
        raise ValueError("counties.json rows are not in world.json county order: rebuild counties")
    census = {r["code"]: r for r in load_interim_payload("_census_districts")["data"]["districts"]}
    bounds = {d["code"]: d for d in load_interim("india_boundaries")["districts"]}
    pca11 = load_interim("census2011_pca")["districts"]
    parent_name = {c: (pca11[r["parents"][0][0]]["name"] if r["parents"] else None) for c, r in census.items()}
    payload = load_interim_payload("flood_severity")
    m = district_names.match(payload["data"]["districts"], [bounds[c] for c in world["counties"]], parent_name)
    print(f"    flood_severity match: {dict(Counter(kind for _, kind in m.values()))}")
    by_code = district_names.values(m, "dfsi")
    values = [None if by_code[c] is None else round(by_code[c], 1) for c in world["counties"]]
    _, weights = spread_population(world, [r["population"] for r in rows], [r["cell"] for r in rows])
    hexes = spread_mean(weights, values, 1)
    write_web("floods.json", {
        "vintage": payload.get("vintage"),
        "license": "CC BY-NC 4.0 (non-commercial use only)",
        "field": FIELD, "values": values,
        "lens": {**LENS, "domain": percentile_domain(hexes, False), "values": hexes},
    })
