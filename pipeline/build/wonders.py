"""Wonders: India's World Heritage Sites and its top-ranked universities, as named sites on the map.

Two published rules, both quotable in the UI (`rules[].text`):

* `world_heritage`: every UNESCO World Heritage Site in India (cultural sites → kind "landmark", natural and mixed
  → "natural"), at its first listed component inside India; a transboundary site keeps only its Indian component.
  Ranked by year of inscription (oldest first), as the list itself carries no measure of importance.
* `nirf`: the NIRF_TOP highest-ranked institutions of NIRF's Overall ranking, placed at their city (GeoNames
  cities15000, the most populous place of that name, checked against NIRF's state).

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

from ..core.geo import Shape, ShapeIndex
from ..core.paths import WEB_DATA
from ..core.store import load_interim, load_interim_payload, write_web
from .sites import Sites

REQUIRES = ["_world", "india_boundaries", "unesco_whc", "nirf", "geonames_cities", "cities.json"]
PRODUCES = ["wonders.json"]

NIRF_TOP = 20
SITE_RINGS = 2
KIND = {"Cultural": "landmark", "Natural": "natural", "Mixed": "natural"}
KINDS = ["natural", "university", "landmark"]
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


class StateOf:
    """The state/UT (owner index) whose official outline holds a map point, or -1."""

    def __init__(self, sites: Sites, boundaries: dict):
        order = {code: i for i, code in enumerate(load_interim("_world")["states"])}
        st = [s for s in boundaries["states"] if s["code"] in order]
        self.owner = [order[s["code"]] for s in st]
        self.index = ShapeIndex([Shape([[sites.proj(lon, lat) for lon, lat in r] for r in s["rings"]]) for s in st])

    def __call__(self, x: float, y: float) -> int:
        k = self.index.locate(x, y)
        return self.owner[k] if k >= 0 else -1


def _at(sites: Sites, state_of: StateOf, lon: float, lat: float) -> dict | None:
    x, y = sites.proj(lon, lat)
    cell = sites.land_cell(x, y, SITE_RINGS)
    if cell < 0:
        return None
    own = state_of(x, y)
    if own >= 0 and sites.owner[cell] != own:
        near = [n for n in sites.grid.neighbours(cell) if sites.owner[n] == own]
        if near:
            cell = min(near, key=lambda n: math.dist(sites.grid.center(*sites.grid.col_row(n)), (x, y)))
            x, y = sites.grid.center(*sites.grid.col_row(cell))  # x/y must fall in the cell it names
    return {"x": round(x, 1), "y": round(y, 1), "cell": cell, **sites.where(cell)}


def heritage(sites: Sites, state_of: StateOf, whc: dict) -> tuple[list[dict], list[str]]:
    out, off_map = [], []
    for rank, s in enumerate(whc["sites"], 1):
        lon, lat = s["points"][0]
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
    wjson = json.loads((WEB_DATA / "world.json").read_text())
    state_names = {s["abbr"]: s["name"] for s in wjson["states"]}

    state_of = StateOf(sites, load_interim("india_boundaries"))
    heritage_items, off_map = heritage(sites, state_of, whc)
    unis = universities(sites, state_of, nirf, load_interim("geonames_cities")["places"], state_names)
    latest = max(s["inscribed"] or 0 for s in whc["sites"])
    whs_text = (f"Every UNESCO World Heritage Site in India ({len(whc['sites'])} as of {latest}), shown at its first "
                "listed component in India. Ranked by year of inscription, oldest first: the list has no measure of "
                "importance. Cultural sites are landmarks; natural and mixed sites are natural wonders.")
    if off_map:
        whs_text += f" Not shown, as no hex of it is land at this map's scale: {', '.join(off_map)}."
    doc = {
        "version": 1,
        "vintage": {"heritage": whc_p["vintage"], "universities": nirf_p["vintage"]},
        "sources": ["unesco_whc", "nirf", "geonames_cities"],
        "rules": [
            {"id": "world_heritage", "kind": "landmark", "kinds": ["natural", "landmark"], "year": latest,
             "text": whs_text},
            {"id": "nirf", "kind": "university", "kinds": ["university"], "year": nirf["year"],
             "text": f"The {NIRF_TOP} highest-ranked institutions in NIRF {nirf['year']}'s Overall ranking (Ministry of "
                     "Education), placed at their city. Institutions apply to be ranked, so a few well-known ones are "
                     "not in it."},
        ],
        "national": {"world_heritage_sites": len(whc["sites"]), "world_heritage_year": latest,
                     "nirf_year": nirf["year"], "nirf_ranked": len(nirf["institutions"])},
        "wonders": heritage_items + unis,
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
