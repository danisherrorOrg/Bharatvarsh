"""Towns of 15,000 people or more that are not one of the census cities → towns.json.

cities.json has the 468 urban agglomerations of 100,000 people or more (Census 2011), each with its member towns. The
towns here are GeoNames' places of 15,000 or more (geonames_cities) inside India's official outline, except:

* a city itself or one of its member towns (by name), or a place on one of a city's hexes (a part of it, or a town the
  city's banner stands over);
* a place GeoNames marks as a section of another (PPLX), abandoned (PPLQ) or historical (PPLH);
* the smaller of two places within SAME_KM of each other (one town under two names).

SMALL adds a few places below 15,000 people that everybody has heard of.

GeoNames' population is mostly the Census 2011 figure of the town. Every town of 100,000 or more is in one of the census
cities, so a larger figure here is not a town's (GeoNames gives some places their district's or their city's): it is
null, and the town is ranked as if it had MIN_POP. Such a place within SUBURB_KM of a city's banner is left out: it is a part
of that city (Pimpri of Pune, Gajuwaka of Visakhapatnam).
"""

from __future__ import annotations

import json
import math
from pathlib import Path

from ..core.paths import WEB_DATA
from ..core.store import load_interim, load_interim_payload, write_web
from .cities import clean_name, norm
from .sites import Sites, district_ok

REQUIRES = ["_world", "india_boundaries", "geonames_cities", "cities.json"]
PRODUCES = ["towns.json"]

MIN_POP = 15_000
TOWN_MAX = 100_000
SUBURB_KM = 30.0
SAME_KM = 2.0
SKIP_CODES = {"PPLX", "PPLQ", "PPLH"}
# GeoNames id, name, lon, lat, people in 2011 (None: not in the source). From Wikidata (CC0): https://www.wikidata.org/wiki/Q211030
# (Cherrapunji, also called Sohra) and https://www.wikidata.org/wiki/Q463273, read 2026-12-23.
SMALL = [(1264491, "Mahabaleshwar", 73.6575, 17.925, None), (1274406, "Cherrapunji", 91.72417, 25.27917, 14816)]
# GeoNames id → the town's own name, where GeoNames has a monument's or a quarter's for it (both are among its `alt` names).
TOWN_NAMES = {1267154: "Khajuraho", 7302859: "Lumding"}
COLUMNS = ["id", "name", "population", "state", "x", "y", "district"]


def build() -> None:
    sites = Sites(load_interim("_world"), cities=[])
    cities = json.loads((WEB_DATA / "cities.json").read_text())
    cities = cities["cities"] if isinstance(cities, dict) else cities
    city_names = {norm(n) for c in cities for n in [c["name"], *(clean_name(t) for t in c.get("towns") or [])]}
    city_xy = [(c["x"], c["y"]) for c in cities]
    city_cells = {cell for c in cities for cell in c.get("footprint") or [c["cell"]]}
    payload = load_interim_payload("geonames_cities")

    kept, why, nulled = [], {"city": 0, "near": 0, "code": 0, "outside": 0, "same": 0}, []
    rank = lambda p: p["population"] if p["population"] < TOWN_MAX else MIN_POP  # noqa: E731
    for p in sorted(payload["data"]["places"], key=lambda p: (-rank(p), p["id"])):
        if p["population"] < MIN_POP:
            continue
        if p["fcode"] in SKIP_CODES:
            why["code"] += 1
            continue
        if {norm(p["name"]), norm(p["ascii"])} & city_names:
            why["city"] += 1
            continue
        x, y = sites.proj(p["lon"], p["lat"])
        k = sites.state_of(x, y)
        if k < 0:
            why["outside"] += 1
            continue
        if sites.grid.cell_at(x, y) in city_cells:
            why["near"] += 1
            continue
        if any(math.hypot(t[4] - x, t[5] - y) <= SAME_KM for t in kept):
            why["same"] += 1
            continue
        pop = p["population"] if p["population"] < TOWN_MAX else None
        if pop is None and any(math.hypot(cx - x, cy - y) <= SUBURB_KM for cx, cy in city_xy):
            why["near"] += 1
            continue
        if pop is None:
            nulled.append(f"{p['name']} {p['population']:,}")
        kept.append([p["id"], TOWN_NAMES.get(p["id"], p["name"]), pop, sites.abbrs[k], round(x, 2), round(y, 2), sites.district_of(x, y, sites.abbrs[k])])

    have = {t[0] for t in kept}
    for id_, name, lon, lat, pop in SMALL:
        x, y = sites.proj(lon, lat)
        k = sites.state_of(x, y)
        if k >= 0 and id_ not in have:
            kept.append([id_, name, pop, sites.abbrs[k], round(x, 2), round(y, 2), sites.district_of(x, y, sites.abbrs[k])])
    kept.sort(key=lambda t: -(t[2] or MIN_POP))

    print(f"    {len(kept)} towns; left out: {why['city']} cities or their towns, {why['near']} on a city's hexes or a suburb, {why['code']} sections, {why['same']} duplicates, {why['outside']} outside India")
    write_web("towns.json", {
        "version": 1, "vintage": payload["vintage"], "sources": ["geonames_cities"], "columns": COLUMNS,
        "rule": f"Places of {MIN_POP:,} people or more in GeoNames that are not one of the census cities or a part of one "
                f"(a member town, a place on its hexes, or a suburb). Population as GeoNames gives it, for most towns the Census 2011 "
                f"figure; null where GeoNames gives {TOWN_MAX:,} or more, which is not a town's (every town that big is one "
                "of the cities). Mahabaleshwar and Cherrapunji, smaller but well known, are added from Wikidata.",
        "towns": kept})


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "towns.json"
    if not path.exists():
        return [("NOTE", "towns.json missing; towns not checked")]
    d, w = json.loads(path.read_text()), json.loads((Path(web_dir) / "world.json").read_text())
    if d.get("version") != 1 or d.get("columns") != COLUMNS:
        return [("FAIL", "towns.json: version or columns are not the contract's")]
    abbrs = {s["abbr"] for s in w["states"]}
    rows = d.get("towns") or []
    bad = [r[0] for r in rows if not (len(r) == len(COLUMNS) and r[1] and (r[2] is None or isinstance(r[2], int)
                                      and (MIN_POP <= r[2] < TOWN_MAX or r[0] in {s[0] for s in SMALL})) and r[3] in abbrs and 0 <= r[4] <= w["width"] and 0 <= r[5] <= w["height"] and district_ok(r[6], r[3], w))]
    ranks = [r[2] or MIN_POP for r in rows]
    if ranks != sorted(ranks, reverse=True):
        bad.append("(not biggest first)")
    return [("FAIL", f"towns.json: {len(bad)} malformed towns ({bad[:5]})") if bad
            else ("PASS", f"towns.json: {len(rows)} towns of {MIN_POP:,} or more, biggest first")]
