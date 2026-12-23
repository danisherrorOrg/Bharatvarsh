"""Wonders: India's World Heritage Sites and its top-ranked universities, as named sites on the map.

Three published rules, both quotable in the UI (`rules[].text`):

* `world_heritage`: every UNESCO World Heritage Site in India (cultural sites → kind "landmark", natural and mixed
  → "natural"), at its first listed component inside India (WHC_POSITION corrects one); a transboundary site keeps
  only its Indian component.
  Ranked by year of inscription (oldest first), as the list itself carries no measure of importance.
* `national_parks`: the PARKS_TOP national parks with the largest notified area (Wildlife Institute of India), without
  those already on the map as World Heritage Sites; at a hand position with a URL.
* `nirf`: the NIRF_TOP highest-ranked institutions of NIRF's Overall ranking, placed at their campus (CAMPUS) or
  else their city (GeoNames cities15000, the most populous place of that name), checked against NIRF's state.

A site's `cell` is the Indian land cell at its point, else the nearest within SITE_RINGS hexes; `state`, `county`
and `cbsa` come from that cell (pipeline/build/sites.py). A 16 km hex near a state border can belong to the
neighbouring state (Humayun's Tomb, Delhi, falls in a hex of Uttar Pradesh), so when the point's own state (from
the official state outlines) differs from the hex's, the site moves to the nearest adjacent hex of its own state.
"""

from __future__ import annotations

import json
import math
import re
from pathlib import Path
from typing import Callable

from ..core.paths import WEB_DATA
from ..core.store import load_interim, load_interim_payload, write_web
from .sites import Sites

StateOf = Callable[[float, float], int]  # Sites.state_of: x/y → owner index of the official state, or -1

REQUIRES = ["_world", "india_boundaries", "unesco_whc", "national_parks", "nirf", "geonames_cities", "cities.json"]
PRODUCES = ["wonders.json"]

NIRF_TOP = 20
PARKS_TOP = 20
# National parks that are World Heritage Sites: the WII table's name → the WHC id already on the map.
PARK_IS_WHS = {"Khangchendzonga": "1513", "Sunderban": "452", "Kaziranga": "337", "Great Himalayan": "1406",
               "Manas": "338", "Nanda Devi": "335", "Valley of Flowers": "335", "Keoladeo Ghana": "340"}
SITE_RINGS = 2
KIND = {"Cultural": "landmark", "Natural": "natural", "Mixed": "natural"}
KINDS = ["natural", "university", "landmark"]
# Where a site's first UNESCO component misplaces it (keyed by WHC id): (lon, lat, source).
WHC_POSITION: dict[str, tuple[float, float, str]] = {
    # Mountain Railways of India: UNESCO lists the Kalka–Shimla line's Kalka end (Haryana) first, but the site was
    # inscribed in 1999 as the Darjeeling Himalayan Railway (West Bengal); placed at its New Jalpaiguri end.
    "944": (88.44388889, 26.68388889, "https://en.wikipedia.org/wiki/Darjeeling_Himalayan_Railway"),
}
# Campus positions for NIRF institutions whose city point is far from the campus or shared with others (five Delhi
# institutions would stack on one point). From each English Wikipedia article's coordinates, read through
# https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&coprimary=all&redirects=1&titles=<article>
# on 2026-12-21; JNU from Wikidata Q1147063 (P625).
CAMPUS: dict[str, tuple[float, float]] = {
    "IR-O-I-1074": (77.19222222, 28.545),       # IIT Delhi
    "IR-O-N-15": (77.21, 28.565),               # AIIMS Delhi
    "IR-O-U-0109": (77.17034389, 28.54580306),  # Jawaharlal Nehru University
    "IR-O-U-0108": (77.2833, 28.5625),          # Jamia Millia Islamia
    "IR-O-U-0120": (77.21, 28.69),              # University of Delhi (North Campus)
    "IR-O-U-0013": (78.125242, 17.596188),      # IIT Hyderabad, Kandi (Sangareddy), ~40 km from Hyderabad
    "IR-O-U-0456": (80.23362, 12.99151),        # IIT Madras
    "IR-O-U-0306": (72.91535833, 19.13363611),  # IIT Bombay, Powai
    "IR-O-I-1075": (80.23493, 26.511383),       # IIT Kanpur
    "IR-O-U-0573": (87.30996389, 22.31971389),  # IIT Kharagpur
    "IR-O-U-0560": (77.89638889, 29.86444444),  # IIT Roorkee
    "IR-O-U-0391": (75.58701667, 28.36387778),  # BITS Pilani
    "IR-O-U-0436": (76.9003, 10.9038),          # Amrita Vishwa Vidyapeetham, Ettimadai
    "IR-O-U-0500": (82.9891, 25.2677),          # Banaras Hindu University
    "IR-O-U-0496": (78.0788, 27.915),           # Aligarh Muslim University
    "IR-O-U-0304": (72.926, 19.034),            # Homi Bhabha National Institute, Anushaktinagar
}
# NIRF city names GeoNames spells differently (none needed for the 2025 top 20; add here when one is).
CITY_ALIAS: dict[str, str] = {}
SHORT = [("Indian Institute of Technology ", "IIT "), ("Indian Institute of Science", "IISc Bengaluru"),
         ("All India Institute of Medical Sciences, ", "AIIMS "), ("Birla Institute of Technology  & Science -", "BITS "),
         ("Birla Institute of Technology & Science -", "BITS ")]


def _short_whs(name: str) -> str:
    """'Group of Monuments at Hampi' stays; long names lose their qualifier after a colon, dash or comma."""
    s = re.split(r"\s+[–:]\s+|:\s+|,\s+", name)[0].strip()
    return s if len(s) >= 6 else name


def _short_inst(name: str) -> str:
    for long, short in SHORT:
        if name.startswith(long):
            return short + name[len(long):]
    return name


def _norm(s: str) -> str:
    return re.sub(r"[^a-z]", "", s.lower())


def _at(sites: Sites, state_of: StateOf, lon: float, lat: float) -> dict | None:
    x, y = sites.proj(lon, lat)
    cell = sites.locate(x, y, SITE_RINGS)
    if cell < 0:
        return None
    own = sites.where(cell)
    district = sites.district_of(x, y, own["state"])  # of the true point, before it moves to a hex's centre
    if cell != sites.land_cell(x, y, SITE_RINGS):  # moved to its own state's hex: x/y must fall in the cell it names
        x, y = sites.grid.center(*sites.grid.col_row(cell))
    return {"x": round(x, 1), "y": round(y, 1), "cell": cell, **own, "district": district}


def heritage(sites: Sites, state_of: StateOf, whc: dict) -> tuple[list[dict], list[str]]:
    out, off_map = [], []
    for rank, s in enumerate(whc["sites"], 1):
        lon, lat = WHC_POSITION[str(s["id"])][:2] if str(s["id"]) in WHC_POSITION else s["points"][0]
        at = _at(sites, state_of, lon, lat)
        if at is None:
            off_map.append(s["name"])
            continue
        out.append({
            "id": f"whc-{s['id']}", "name": s["name"], "short": _short_whs(s["name"]), "kind": KIND[s["category"]],
            "rule": "world_heritage", "rank": rank,
            "metrics": {"inscribed": s["inscribed"], "category": s["category"], "area_ha": s["area_ha"],
                        "components": len(s["points"]), "in_danger": s["danger"],
                        "transboundary": s["countries"] if s["transboundary"] else None},
            **at, "cells": None, "curated": False,
        })
    return out, off_map


def national_parks(sites: Sites, state_of: StateOf, src: dict, state_names: dict[str, str]) -> list[dict]:
    """The PARKS_TOP largest parks by notified area; one that is a World Heritage Site keeps its rank but isn't repeated."""
    out = []
    for rank, p in enumerate(sorted(src["parks"], key=lambda p: -p["area_km2"])[:PARKS_TOP], 1):
        if p["name"] in PARK_IS_WHS:
            continue
        pos = src["positions"].get(p["name"])
        if pos is None:
            raise ValueError(f"national park {p['name']} has no position in data/manual/national_parks/positions.csv")
        at = _at(sites, state_of, pos["lon"], pos["lat"])
        if at is None or state_names.get(at["state"], "").replace(" and ", " & ") != p["state"].replace(" and ", " & "):
            raise ValueError(f"{pos['name']}: position is not in {p['state']} (got {at and at['state']})")
        out.append({
            "id": f"np-{re.sub(r'[^a-z]+', '-', pos['name'].lower().removesuffix(' national park'))}", "name": pos["name"],
            "short": pos["name"].removesuffix(" National Park"), "kind": "natural", "rule": "national_parks", "rank": rank,
            "metrics": {"area_km2": round(p["area_km2"], 1), "notified": p["year"]},
            **at, "cells": None, "curated": False,
        })
    return out


def universities(sites: Sites, state_of: StateOf, nirf: dict, places: list[dict], state_names: dict[str, str]) -> list[dict]:
    by_name: dict[str, list[dict]] = {}
    for p in places:
        for n in {p["name"], p["ascii"], *p.get("alt", [])}:
            by_name.setdefault(_norm(n), []).append(p)
    out = []
    for inst in sorted((i for i in nirf["institutions"] if i["rank"]), key=lambda i: i["rank"])[:NIRF_TOP]:
        city = CITY_ALIAS.get(inst["city"], inst["city"])
        cands = sorted(by_name.get(_norm(city), []), key=lambda p: -(p["population"] or 0))
        placed = None
        for p in cands:  # the most populous place of that name that lies in NIRF's state
            at = _at(sites, state_of, p["lon"], p["lat"])
            if at and state_names.get(at["state"]) == inst["state"]:
                placed = at
                break
        if placed is None:
            raise ValueError(f"NIRF #{inst['rank']} {inst['name']}: no GeoNames place {city!r} in {inst['state']}")
        if inst["id"] in CAMPUS:
            campus = _at(sites, state_of, *CAMPUS[inst["id"]])
            if campus is None or state_names.get(campus["state"]) != inst["state"]:
                raise ValueError(f"NIRF {inst['name']}: CAMPUS position is not in {inst['state']}")
            placed = campus
        out.append({
            "id": f"nirf-{inst['id']}", "name": inst["name"], "short": _short_inst(inst["name"]), "kind": "university",
            "rule": "nirf", "rank": inst["rank"],
            "metrics": {"nirf_rank": inst["rank"], "score": inst["score"], "year": nirf["year"], "city": inst["city"]},
            **placed, "cells": None, "curated": False,
        })
    return out


def build() -> None:
    world = load_interim("_world")
    sites = Sites(world)
    whc_p, nirf_p = load_interim_payload("unesco_whc"), load_interim_payload("nirf")
    whc, nirf = whc_p["data"], nirf_p["data"]
    parks_p = load_interim_payload("national_parks")
    wjson = json.loads((WEB_DATA / "world.json").read_text())
    state_names = {s["abbr"]: s["name"] for s in wjson["states"]}

    state_of = sites.state_of
    heritage_items, off_map = heritage(sites, state_of, whc)
    unis = universities(sites, state_of, nirf, load_interim("geonames_cities")["places"], state_names)
    parks = national_parks(sites, state_of, parks_p["data"], state_names)
    latest = max(s["inscribed"] or 0 for s in whc["sites"])
    whs_text = (f"Every UNESCO World Heritage Site in India ({len(whc['sites'])} as of {latest}), shown at its first "
                "listed component in India (the Mountain Railways at the Darjeeling Himalayan Railway, the site "
                "inscribed in 1999). Ranked by year of inscription, oldest first: the list has no measure of "
                "importance. Cultural sites are landmarks; natural and mixed sites are natural wonders.")
    if off_map:
        whs_text += f" Not shown, as no hex of it is land at this map's scale: {', '.join(off_map)}."
    doc = {
        "version": 1,
        "vintage": {"heritage": whc_p["vintage"], "national_parks": parks_p["vintage"], "universities": nirf_p["vintage"]},
        "sources": ["unesco_whc", "national_parks", "nirf", "geonames_cities"],
        "rules": [
            {"id": "world_heritage", "kind": "landmark", "kinds": ["natural", "landmark"], "year": latest,
             "text": whs_text},
            {"id": "national_parks", "kind": "natural", "kinds": ["natural"], "year": 2025,
             "text": f"The {PARKS_TOP} largest national parks by notified area (Wildlife Institute of India, February "
                     f"2025). The {PARKS_TOP - len(parks)} of them that are World Heritage Sites are shown once, under that "
                     "rule. The area is the park's own, not the tiger reserve around it."},
            {"id": "nirf", "kind": "university", "kinds": ["university"], "year": nirf["year"],
             "text": f"The {NIRF_TOP} highest-ranked institutions in NIRF {nirf['year']}'s Overall ranking (Ministry of "
                     "Education), placed at their campus. Institutions apply to be ranked, so a few well-known ones are "
                     "not in it."},
        ],
        "national": {"world_heritage_sites": len(whc["sites"]), "world_heritage_year": latest,
                     "nirf_year": nirf["year"], "nirf_ranked": len(nirf["institutions"])},
        "wonders": heritage_items + parks + unis,
    }
    write_web("wonders.json", doc)
    n = {k: sum(1 for w in doc["wonders"] if w["kind"] == k) for k in KINDS}
    print(f"    {len(doc['wonders'])} wonders: {n}; off the map: {off_map or 'none'}")


# ------------------------------------------------------------------ check


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "wonders.json"
    if not path.exists():
        return [("NOTE", "wonders.json not built (optional; run: build wonders --deps)")]
    doc = json.loads(path.read_text())
    out = []
    for k in ("version", "vintage", "sources", "rules", "wonders"):
        if k not in doc:
            out.append(("FAIL", f"wonders.json lacks '{k}'"))
    if out:
        return out
    rules = {r.get("id"): r for r in doc["rules"]}
    wpath = Path(web_dir) / "world.json"
    world = json.loads(wpath.read_text()) if wpath.exists() else {}
    owner = world.get("owner") or []
    abbrs = {s.get("abbr") for s in world.get("states", [])}
    codes = {c.get("code") for c in world.get("counties", [])}
    cpath = Path(web_dir) / "cities.json"
    city_ids = {c["id"] for c in json.loads(cpath.read_text())} if cpath.exists() else None
    radius = (world.get("grid") or {}).get("radius")
    probs, ids, ranks = [], set(), {}
    for w in doc["wonders"]:
        wid = w.get("id")
        if wid in ids:
            probs.append(f"{wid}: duplicate id")
        ids.add(wid)
        rule = rules.get(w.get("rule"))
        if rule is None:
            probs.append(f"{wid}: unknown rule {w.get('rule')!r}")
        elif w.get("kind") not in rule.get("kinds", [rule.get("kind")]):
            probs.append(f"{wid}: kind {w.get('kind')!r} not allowed by rule {rule['id']}")
        ranks.setdefault(w.get("rule"), []).append(w.get("rank"))
        c = w.get("cell")
        if not isinstance(c, int) or (owner and not (0 <= c < len(owner) and owner[c] >= 0)):
            probs.append(f"{wid}: cell {c!r} is not Indian land")
        elif radius and world.get("grid"):
            from ..core.hexgrid import HexGrid
            g = HexGrid(**world["grid"])
            if math.dist(g.center(*g.col_row(c)), (w.get("x", 1e9), w.get("y", 1e9))) > (SITE_RINGS + 1) * 2 * radius:
                probs.append(f"{wid}: x/y far from its cell")
        if abbrs and w.get("state") not in abbrs:
            probs.append(f"{wid}: unknown state {w.get('state')!r}")
        if w.get("county") is not None and codes and w["county"] not in codes:
            probs.append(f"{wid}: unknown district {w['county']}")
        if w.get("cbsa") is not None and city_ids is not None and w["cbsa"] not in city_ids:
            probs.append(f"{wid}: unknown city {w['cbsa']}")
        if not isinstance(w.get("metrics"), dict):
            probs.append(f"{wid}: metrics must be an object")
    for rid, rs in ranks.items():
        if sorted(r for r in rs if isinstance(r, int)) != sorted(rs) or len(set(rs)) != len(rs):
            probs.append(f"rule {rid}: ranks must be distinct integers")
    if probs:
        return [("FAIL", f"wonders.json: {len(probs)} problems, e.g. {probs[:3]}")]
    by = {r: sum(1 for w in doc["wonders"] if w["rule"] == r) for r in rules}
    out.append(("PASS", f"wonders.json: {len(doc['wonders'])} wonders ({', '.join(f'{k} {v}' for k, v in by.items())})"))
    size = path.stat().st_size
    if size > 300_000:
        out.append(("WARN", f"wonders.json is {size / 1e3:.0f} kB (eager files should stay under ~300 kB)"))
    return out
