"""States/UTs and districts of India from geoBoundaries (gbOpen IND ADM1 and ADM2, simplified GeoJSON).

Both layers follow India's official outline (all of Jammu and Kashmir, Ladakh, Aksai Chin and Arunachal Pradesh).
The geoBoundaries API (https://www.geoboundaries.org/api/current/gbOpen/IND/ADM1/) names the current snapshot's
files; under --offline the cached API answer is used.

IDs: a state/UT is keyed by its ISO 3166-2:IN code (`IN-UP`), a district by its geoBoundaries shapeID.
geoBoundaries ADM2 carries no LGD (Local Government Directory) codes and no parent state; the state comes from the
ADM1 polygon that holds the district (four exceptions in STATE_OVERRIDE). LGD codes come with the 2011 → current district crosswalk (TODO Phase 4.3).
"""

from __future__ import annotations

import json

from ..core.geo import geojson_rings, load_geojson, ring_contains
from ..core.source import Source, SourceInfo

API = "https://www.geoboundaries.org/api/current/gbOpen/IND/{level}/"
LEVELS = ["ADM1", "ADM2"]

# geoBoundaries ADM1 (DataMeet) shapeISO values that differ from the current ISO 3166-2:IN list
# (https://en.wikipedia.org/wiki/ISO_3166-2:IN, changes of 11 Nov 2020 and 23 Nov 2023).
ISO_FIX = {"IN-MA": "IN-MZ", "IN-DD": "IN-DH", "IN-TG": "IN-TS"}
# Union territories (the other 28 are states), by ISO 3166-2:IN code.
UTS = {"IN-AN", "IN-CH", "IN-DH", "IN-DL", "IN-JK", "IN-LA", "IN-LD", "IN-PY"}
# Official names where geoBoundaries abbreviates.
NAME_FIX = {"Andaman & Nicobar": "Andaman and Nicobar Islands", "Jammu & Kashmir": "Jammu and Kashmir"}
# Districts whose centroid falls in the wrong state's polygon, because ADM1 (DataMeet, 2011 outlines) and ADM2
# (2021) don't line up after simplification. Keyed by geoBoundaries ADM2 shapeID.
STATE_OVERRIDE = {
    "76128533B43252171579976": "IN-DH",  # Dadra & Nagar Haveli (centroid lands in Gujarat)
    "76128533B83105693975079": "IN-PY",  # Yanam, an enclave of Puducherry (centroid lands in Andhra Pradesh)
    "76128533B13733639953372": "IN-NL",  # Phek, Nagaland (centroid lands in Manipur)
    "76128533B38230828972906": "IN-AS",  # Kamrup Metropolitan (Guwahati), Assam (centroid lands in Meghalaya)
}
# District names fixed or filled in (keyed by shapeID).
DISTRICT_NAME_FIX = {
    "76128533B84676164211579": "Hyderabad",  # "Hydrabad" in the source
}
# ADM2 polygons that cross a state/UT line and are emitted once per state. The source has one unnamed polygon
# ("DATA NOT AVAILABLE") over Gilgit-Baltistan and Pakistan-occupied Kashmir; India puts
# Gilgit-Baltistan in Ladakh and PoK (Muzaffarabad, Mirpur) in Jammu and Kashmir; geoBoundaries' ADM1 outlines
# do the same (official map: https://surveyofindia.gov.in/pages/political-map-of-india). Each part keeps the whole outline; the builders give
# a point of the outline to the part whose state's ADM1 polygon holds it (`split_of`, the shared shapeID).
SPLIT_BY_STATE = {
    "76128533B2782141712775": {
        "IN-LA": ("76128533B2782141712775", "Gilgit-Baltistan (no district data)"),
        "IN-JK": ("76128533B2782141712775-JK", "Pakistan-occupied Kashmir (no district data)"),
    },
}


def clean(name: str) -> str:
    """Collapse runs of whitespace and trim ("North  & Middle Andaman", "North ")."""
    return " ".join(name.split())


def ring_area(ring) -> float:
    """Signed shoelace area in degrees² (only compared, never reported)."""
    return sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1])) / 2


def ring_centroid(ring) -> tuple[float, float]:
    a = ring_area(ring)
    if abs(a) < 1e-12:
        return sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)
    cx = cy = 0.0
    for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1]):
        f = x0 * y1 - x1 * y0
        cx += (x0 + x1) * f
        cy += (y0 + y1) * f
    return cx / (6 * a), cy / (6 * a)


def rings_contain(rings, x, y) -> bool:
    inside = False
    for r in rings:
        if ring_contains(r, x, y):
            inside = not inside
    return inside


def parent_state(rings, states) -> int:
    """Index of the state holding the district: the one containing the largest ring's centroid, else the one
    containing most of the district's vertices (a crescent-shaped district's centroid can fall outside it), else
    the state with the nearest vertex (tiny islands, e.g. Lakshadweep, whose simplified ADM1 and ADM2 rings miss
    each other)."""
    big = max(rings, key=lambda r: abs(ring_area(r)))
    cx, cy = ring_centroid(big)
    for k, s in enumerate(states):
        if rings_contain(s["rings"], cx, cy):
            return k
    votes = [0] * len(states)
    for x, y in big[:: max(1, len(big) // 50)]:
        for k, s in enumerate(states):
            if rings_contain(s["rings"], x, y):
                votes[k] += 1
                break
    best = max(range(len(states)), key=votes.__getitem__)
    if votes[best]:
        return best
    return min(range(len(states)), key=lambda k: min((x - cx) ** 2 + (y - cy) ** 2 for r in states[k]["rings"] for x, y in r))


class IndiaBoundaries(Source):
    info = SourceInfo(
        id="india_boundaries",
        title="geoBoundaries India: states/UTs (ADM1) and districts (ADM2)",
        publisher="geoBoundaries (William & Mary geoLab); ADM1 from DataMeet India, ADM2 from Pathways Data / lgdirectory.gov.in",
        homepage="https://www.geoboundaries.org/countryDownloads.html",
        license="ADM1: CC BY 2.5 India (DataMeet). ADM2: Open Data Commons Open Database License (ODbL) 1.0; "
        "derived boundary data is shared alike. Runfola et al. (2020), geoBoundaries, PLoS ONE 15(4): e0231866.",
        description="Simplified outlines of India's 36 states and union territories and 735 districts (2021; 736 records, as one is split between two UTs), drawn to "
        "India's official boundary. They decide which state/UT and district each hex belongs to. State codes are "
        "ISO 3166-2:IN (three geoBoundaries codes corrected to the current list); a district's state is the "
        "state/UT polygon that contains it, corrected by hand for four districts whose simplified outlines miss it "
        "(Dadra and Nagar Haveli, Yanam, Phek, Kamrup Metropolitan). The source's unnamed district over Gilgit-Baltistan and PoK is "
        "split in two by state, Gilgit-Baltistan (Ladakh) and Pakistan-occupied Kashmir (Jammu and Kashmir), each "
        "labelled as having no district data.",
        used_for=["Map: land vs. water", "State/UT borders", "District lookup for lenses"],
    )

    def _meta(self, level: str, force: bool) -> dict:
        path = self.download(API.format(level=level), f"{level}_meta.json", force=force)
        return json.loads(path.read_text())

    def fetch(self, force=False):
        for level in LEVELS:
            meta = self._meta(level, force)
            self.download(meta["simplifiedGeometryGeoJSON"], f"{level}_simplified.geojson", force=force)

    def process(self):
        states = []
        for f in load_geojson(self.raw_dir / "ADM1_simplified.geojson"):
            p = f["properties"]
            code = ISO_FIX.get(p["shapeISO"], p["shapeISO"])
            states.append({
                "code": code,
                "abbr": code.removeprefix("IN-"),
                "name": NAME_FIX.get(p["shapeName"], clean(p["shapeName"])),
                "type": "ut" if code in UTS else "state",
                "rings": geojson_rings(f["geometry"]),
            })
        if len({s["code"] for s in states}) != len(states):
            raise ValueError("duplicate state codes in geoBoundaries ADM1")
        districts = []
        for f in load_geojson(self.raw_dir / "ADM2_simplified.geojson"):
            p = f["properties"]
            rings = geojson_rings(f["geometry"])
            code = p["shapeID"]
            if code in SPLIT_BY_STATE:
                for state, (part, name) in SPLIT_BY_STATE[code].items():
                    districts.append({"code": part, "name": name, "state_code": state, "rings": rings,
                                      "split_of": code})
                continue
            state = STATE_OVERRIDE.get(code) or states[parent_state(rings, states)]["code"]
            name = DISTRICT_NAME_FIX.get(code) or clean(p["shapeName"])
            districts.append({"code": code, "name": name, "state_code": state, "rings": rings})
        print(f"    {len(states)} states/UTs ({sum(s['type'] == 'ut' for s in states)} UTs), {len(districts)} districts")
        meta = {lv: json.loads((self.raw_dir / f"{lv}_meta.json").read_text()) for lv in LEVELS}
        return {
            "vintage": f"geoBoundaries gbOpen IND: ADM1 {meta['ADM1'].get('boundaryYearRepresented')}, "
            f"ADM2 {meta['ADM2'].get('boundaryYearRepresented')} (build {meta['ADM2'].get('buildDate')})",
            "_files": [f"{lv}_{kind}" for lv in LEVELS for kind in ("meta.json", "simplified.geojson")],
            "states": states,
            "districts": districts,
        }
