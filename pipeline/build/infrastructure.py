"""Tile improvements: highways and railways rasterised onto hex links, plus ports and airports.

Lines are never shipped as polylines. Each Natural Earth 1:10m line is sampled every SAMPLE_KM along its length,
each sample is mapped to its hex, repeats in a row are dropped, a cell whose neighbours on the line already touch is
dropped (the line only clipped its corner; this keeps a road along a row boundary from zigzagging), and every step
between two cells becomes a link between neighbouring cells (a step that skips cells is filled with a hex line walk).
The browser draws a link as a road or rail segment from hex centre to hex centre.

Natural Earth's South Asian roads carry no name, route number or country, so the classes come from its road type and
scale rank: class 0 = "Major Highway" or expressway, class 1 = other roads at scale rank <= ROAD_MAX_SCALERANK. Rail
at scale rank <= RAIL_MAX_SCALERANK (tier 0 "main line" at <= RAIL_MAIN_SCALERANK). A link must touch Indian land and
neither end may be foreign land, and samples inside a neighbouring country are dropped, so lines stop at the border.

Ports: the twelve Major Ports (MoPSW cargo, Kolkata's two dock systems apart). Airports: every airport AAI reports
with at least AIRPORT_MIN passengers a year. A site's `cell` is the Indian land cell at its point, or the nearest one
up to SITE_RINGS hexes away (harbours on bays and estuaries), moved to an adjacent hex of the state whose official
outline holds the point if its own hex is another state's (pipeline/build/sites.py); x/y stay the true position.
"""

from __future__ import annotations

import json
import math
from collections import Counter, defaultdict
from pathlib import Path

from ..core.geo import MapProjection, Shape, ShapeIndex
from ..core.hexgrid import HexGrid
from ..core.store import load_interim, load_interim_payload, write_web
from .sites import Sites

REQUIRES = ["_world", "india_boundaries", "natural_earth_roads", "osm_highways", "natural_earth", "mopsw_ports", "aai_airports",
            "cities.json"]
PRODUCES = ["infrastructure.json"]

SAMPLE_KM = 4.0
MAJOR_TYPES = {"Major Highway"}
ROAD_MAX_SCALERANK = 7
RAIL_MAX_SCALERANK = 9
RAIL_MAIN_SCALERANK = 7
SITE_RINGS = 2
# A port or airport serves the city whose footprint is within this many hexes (~55 km), as most city footprints are
# one 16 km hex and airports like Bengaluru's and Hyderabad's lie 25-35 km out of town.
CITY_RINGS = 2
AIRPORT_MIN = 100_000
RIVER_PORTS = {"KDS"}  # Kolkata's docks are 200 km up the Hooghly
ROAD_CLASSES = [{"id": "major", "name": "Major highway"}, {"id": "highway", "name": "Highway"}]
RAIL_TIERS = [{"id": "main", "name": "Main line"}, {"id": "secondary", "name": "Secondary line"}]
HUBS = {"L": "10 million+ passengers", "M": "1–10 million passengers", "S": "100,000–1 million passengers"}

RULES = {
    "roads": "Natural Earth 1:10m roads on Indian land, sampled every 4 km and snapped to hex-centre links. Class 0: "
             "every road Natural Earth types as a major highway or expressway. Class 1: its other roads at scale rank "
             f"{ROAD_MAX_SCALERANK} or less, where no class-0 road already joins the same two hexes. Natural Earth gives "
             "South Asian roads no route numbers: a link's National Highways are those OpenStreetMap (© OpenStreetMap "
             "contributors, ODbL) has in both of its hexes.",
    "rail": f"Natural Earth 1:10m railways at scale rank {RAIL_MAX_SCALERANK} or less on Indian land, sampled every 4 km "
            f"and snapped to hex-centre links; tier 0 (main line) is scale rank {RAIL_MAIN_SCALERANK} or less. Natural "
            "Earth holds only the main lines of Indian Railways and carries no traffic data.",
    "ports": "The twelve Major Ports by cargo handled in 2024-25 (tonnes, MoPSW), with Syama Prasad Mookerjee Port's "
             "Kolkata and Haldia docks shown apart. Private and state ports (Mundra and others) are not in the table.",
    "airports": f"Every airport with at least {AIRPORT_MIN:,} passengers (domestic + international, arriving and "
                "departing) in 2024-25 in the Airports Authority of India's traffic tables, placed with OurAirports.",
}


# ------------------------------------------------------------------ hex helpers


def _axial(grid: HexGrid, cell: int) -> tuple[int, int]:
    col, row = grid.col_row(cell)
    return col - (row - (row & 1)) // 2, row


def _from_axial(grid: HexGrid, q: int, r: int) -> int:
    col = q + (r - (r & 1)) // 2
    if 0 <= col < grid.cols and 0 <= r < grid.rows:
        return grid.index(col, r)
    return -1


def hex_distance(grid: HexGrid, a: int, b: int) -> int:
    (q1, r1), (q2, r2) = _axial(grid, a), _axial(grid, b)
    return (abs(q1 - q2) + abs(r1 - r2) + abs((q1 + r1) - (q2 + r2))) // 2


def hex_walk(grid: HexGrid, a: int, b: int) -> list[int]:
    """Cells on the hex line from a to b, both included (cube lerp with a tiny nudge to break ties)."""
    n = hex_distance(grid, a, b)
    if n <= 1:
        return [a, b] if a != b else [a]
    (q1, r1), (q2, r2) = _axial(grid, a), _axial(grid, b)
    out = []
    for i in range(n + 1):
        t = i / n
        x = q1 + (q2 - q1) * t + 1e-6
        z = r1 + (r2 - r1) * t + 1e-6
        y = -x - z
        rx, ry, rz = round(x), round(y), round(z)
        dx, dy, dz = abs(rx - x), abs(ry - y), abs(rz - z)
        if dx > dy and dx > dz:
            rx = -ry - rz
        elif dy <= dz:
            rz = -rx - ry
        c = _from_axial(grid, rx, rz)
        if c >= 0 and (not out or out[-1] != c):
            out.append(c)
    return out


def sample_cells(grid: HexGrid, pts: list[tuple[float, float]], keep=None) -> list[list[int]]:
    """Runs of distinct consecutive cells along a projected line, sampled every SAMPLE_KM. `keep(x, y)` False
    breaks the run (the sample is dropped)."""
    runs, run = [], []

    def add(x, y):
        nonlocal run
        if keep is not None and not keep(x, y):
            if len(run) > 1:
                runs.append(run)
            run = []
            return
        c = grid.cell_at(x, y)
        if c < 0:
            return
        if not run or run[-1] != c:
            run.append(c)

    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        steps = max(1, math.ceil(math.hypot(x1 - x0, y1 - y0) / SAMPLE_KM))
        for i in range(steps):
            t = i / steps
            add(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)
    if pts:
        add(*pts[-1])
    if len(run) > 1:
        runs.append(run)
    return runs


def straighten(grid: HexGrid, run: list[int]) -> list[int]:
    """Drop detour cells: where the cells before and after a cell are neighbours themselves, the line only clipped
    that cell's corner. Without this, a road running along a row boundary zigzags between two rows."""
    out = []
    for c in run:
        while len(out) >= 2 and c in grid.neighbours(out[-2]):
            out.pop()
        if not out or out[-1] != c:
            out.append(c)
    return out


def links_of(grid: HexGrid, run: list[int]) -> list[tuple[int, int]]:
    out = []
    run = straighten(grid, [c for path in ([run[0]], *(hex_walk(grid, a, b)[1:] for a, b in zip(run, run[1:])))
                            for c in path])
    for a, b in zip(run, run[1:]):
        path = hex_walk(grid, a, b)
        for u, v in zip(path, path[1:]):
            if u != v:
                out.append((u, v) if u < v else (v, u))
    return out


# ------------------------------------------------------------------ roads and rail


def highways_by_cell(grid, proj, points) -> dict[int, Counter]:
    """cell → {NH number: how many of OpenStreetMap's points lie in the hex}."""
    out = defaultdict(Counter)
    for ref, lat, lon in points:
        cell = grid.cell_at(*proj(lon, lat))
        if cell >= 0:
            out[cell][ref] += 1
    return out


def link_highways(nh, a, b) -> str | None:
    """The National Highways found in both hexes of a link, most points first ("NH44, NH48"); None if there are none."""
    both = nh.get(a, Counter()) & nh.get(b, Counter())
    return ", ".join(sorted(both, key=lambda r: (-both[r], r))) or None


def build_roads(grid, proj, owner, ne, foreign_idx, nh=None):
    cls_of = {}

    def keep(x, y):
        return foreign_idx.locate(x, y) < 0

    for f in ne["roads"]:
        sr = f["scalerank"] if f["scalerank"] is not None else 99
        major = f["type"] in MAJOR_TYPES or f["expressway"]
        if not (major or sr <= ROAD_MAX_SCALERANK):
            continue
        cls = 0 if major else 1
        for line in f["lines"]:
            pts = [proj(lon, lat) for lon, lat in line]
            for run in sample_cells(grid, pts, keep):
                for a, b in links_of(grid, run):
                    if owner[a] == -2 or owner[b] == -2 or (owner[a] < 0 and owner[b] < 0):
                        continue
                    cls_of[(a, b)] = min(cls, cls_of.get((a, b), 9))
    return [[a, b, c, link_highways(nh or {}, a, b)] for (a, b), c in sorted(cls_of.items())]


def build_rail(grid, proj, owner, ne, foreign_idx):
    tier_of = {}

    def keep(x, y):
        return foreign_idx.locate(x, y) < 0

    for f in ne["rail"]:
        sr = f["scalerank"] if f["scalerank"] is not None else 99
        if sr > RAIL_MAX_SCALERANK:
            continue
        tier = 0 if sr <= RAIL_MAIN_SCALERANK else 1
        for line in f["lines"]:
            pts = [proj(lon, lat) for lon, lat in line]
            for run in sample_cells(grid, pts, keep):
                for a, b in links_of(grid, run):
                    if owner[a] == -2 or owner[b] == -2 or (owner[a] < 0 and owner[b] < 0):
                        continue
                    tier_of[(a, b)] = min(tier, tier_of.get((a, b), 9))
    return [[a, b, t] for (a, b), t in sorted(tier_of.items())]


# ------------------------------------------------------------------ sites


def _at(sites: Sites, lon, lat, state: str | None = None) -> dict | None:
    x, y = sites.proj(lon, lat)
    cell = sites.locate(x, y, SITE_RINGS, state)
    if cell < 0:
        return None
    at = {"x": round(x, 1), "y": round(y, 1), "cell": cell, **sites.where(cell, x, y, CITY_RINGS)}
    return {**at, "district": sites.district_of(x, y, state or at["state"])}


def build_ports(sites: Sites, src: dict) -> list[dict]:
    out = []
    for p in src["ports"]:
        at = _at(sites, p["lon"], p["lat"], p["state"])
        if at is None:
            raise ValueError(f"port {p['name']} is not near Indian land")
        out.append({"id": p["id"], "name": p["name"], "type": "inland" if p["id"] in RIVER_PORTS else "coastal",
                    "rank": p["rank"], "tons": p["tons"], "overseas": p["overseas"], "coastal": p["coastal"],
                    "tons_prev": p["tons_prev"], "year": src["year"], **at, "state": p["state"]})
    return out


def _hub(n: int) -> str:
    return "L" if n >= 10_000_000 else "M" if n >= 1_000_000 else "S"


# Cities whose name has changed since the airport list; as cities.json has them (pipeline/build/cities.py has the source).
CITY_NOW = {"IXZ": "Sri Vijaya Puram"}


def build_airports(sites: Sites, src: dict) -> tuple[list[dict], list[str]]:
    """(airports, AAI names left out because no Indian land hex is within SITE_RINGS: tiny islands)."""
    out, off_map = [], []
    for a in src["airports"]:
        if a["passengers"] < AIRPORT_MIN:
            continue
        at = _at(sites, a["lon"], a["lat"])
        if at is None:
            off_map.append(f"{a['name']} ({a['passengers']:,})")
            continue
        out.append({"id": a["id"], "name": a["name"], "city": CITY_NOW.get(a["id"], a["city"]), "aai_name": a["aai_name"],
                    "hub": _hub(a["passengers"]), "passengers": a["passengers"],
                    "passengers_prev": a["passengers_prev"] or None, "year": src["year"], **at})
    out.sort(key=lambda a: -a["passengers"])
    return out, off_map


# ------------------------------------------------------------------ build


def build() -> None:
    world = load_interim("_world")
    grid, proj, owner = HexGrid(**world["grid"]), MapProjection(**world["projection"]), world["owner"]
    ne = load_interim("natural_earth_roads")
    foreign = load_interim("natural_earth")["countries"]
    foreign_idx = ShapeIndex([Shape([[proj(lon, lat) for lon, lat in r] for r in c["rings"]]) for c in foreign],
                             cell_km=100)
    nh_p = load_interim_payload("osm_highways")
    roads = build_roads(grid, proj, owner, ne, foreign_idx, highways_by_cell(grid, proj, nh_p["data"]["points"]))
    rail = build_rail(grid, proj, owner, ne, foreign_idx)

    sites = Sites(world)
    ports_p, air_p = load_interim_payload("mopsw_ports"), load_interim_payload("aai_airports")
    ports = build_ports(sites, ports_p["data"])
    airports, off_map = build_airports(sites, air_p["data"])
    rules = dict(RULES)
    if off_map:
        rules["airports"] += (f" Not shown, as no hex of their island is land at this map's scale: {', '.join(off_map)}.")

    ne_vintage = load_interim_payload("natural_earth_roads")["vintage"]
    doc = {
        "version": 1,
        "vintage": {"roads": ne_vintage, "highways": nh_p["vintage"], "rail": ne_vintage, "ports": ports_p["vintage"], "airports": air_p["vintage"]},
        "sources": ["natural_earth_roads", "osm_highways", "mopsw_ports", "aai_airports"],
        "rules": rules,
        "road_classes": ROAD_CLASSES,
        "rail_tiers": RAIL_TIERS,
        "hubs": HUBS,
        "roads": roads,
        "rail": rail,
        "ports": ports,
        "airports": airports,
    }
    write_web("infrastructure.json", doc)
    road_cells = {c for a, b, *_ in roads for c in (a, b) if owner[c] >= 0}
    rail_cells = {c for a, b, _ in rail for c in (a, b) if owner[c] >= 0}
    land = sum(1 for o in owner if o >= 0)
    n0 = sum(1 for r in roads if r[2] == 0)
    print(f"    roads: {n0} major + {len(roads) - n0} other links on {len(road_cells)} of {land} land hexes; "
          f"{sum(1 for r in roads if r[3])} links carry a National Highway; "
          f"rail: {len(rail)} links on {len(rail_cells)} hexes; {len(ports)} ports, {len(airports)} airports")


# ------------------------------------------------------------------ check


def _neighbours(grid_doc):
    return HexGrid(grid_doc["radius"], grid_doc["cols"], grid_doc["rows"])


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "infrastructure.json"
    if not path.exists():
        return [("NOTE", "infrastructure.json not built (optional; run: build infrastructure --deps)")]
    out = []
    doc = json.loads(path.read_text())
    for k in ("version", "vintage", "sources", "road_classes", "roads", "rail", "ports", "airports"):
        if k not in doc:
            out.append(("FAIL", f"infrastructure.json lacks '{k}'"))
    if any(lv == "FAIL" for lv, _ in out):
        return out
    if doc["version"] != 1:
        out.append(("FAIL", f"infrastructure.json version {doc['version']!r} (expected 1)"))
    wpath = Path(web_dir) / "world.json"
    world = json.loads(wpath.read_text()) if wpath.exists() else None
    if not world or "grid" not in world:
        return out + [("NOTE", "infrastructure.json: world.json unavailable, cell checks skipped")]
    grid = _neighbours(world["grid"])
    owner = world.get("owner") or []
    n = grid.size
    county_ids = {c.get("code") for c in world.get("counties", [])}
    state_abbrs = {st.get("abbr") for st in world.get("states", [])}
    cpath = Path(web_dir) / "cities.json"
    city_ids = {c["id"] for c in json.loads(cpath.read_text())} if cpath.exists() else None
    spath = Path(web_dir) / "sources.json"
    if spath.exists():
        src = json.loads(spath.read_text())
        ids = {s["id"] for s in (src.get("sources", src) if isinstance(src, dict) else src) if isinstance(s, dict)}
        miss = [s for s in doc["sources"] if s not in ids]
        if ids and miss:
            out.append(("WARN", f"infrastructure.json cites sources missing from sources.json: {miss}"))

    def bad_link(link, ncls):
        if not isinstance(link, list) or len(link) < 3:
            return "shape"
        a, b, c = link[:3]
        if not all(isinstance(v, int) for v in (a, b, c)):
            return "types"
        if not (0 <= a < b < n):
            return "order/range"
        if b not in grid.neighbours(a):
            return "not neighbours"
        if len(owner) == n and owner[a] < 0 and owner[b] < 0:
            return "no Indian land end"
        if not 0 <= c < ncls:
            return "class"
        return None

    for key, ncls in (("roads", len(doc["road_classes"])), ("rail", len(doc.get("rail_tiers") or [0, 1]))):
        links = doc[key]
        bad = [(l, why) for l in links if (why := bad_link(l, ncls))]
        pairs = [tuple(l[:2]) for l in links if isinstance(l, list)]
        dup = len(pairs) - len(set(pairs))
        if bad or dup:
            out.append(("FAIL", f"infrastructure.json {key}: {len(bad)} bad links (e.g. {bad[:2]}), {dup} duplicates"))
        else:
            cells = {c for l in links for c in l[:2]}
            out.append(("PASS", f"infrastructure.json {key}: {len(links)} neighbour links on {len(cells)} hexes"))
    if any(not (r[3] is None or isinstance(r[3], str)) for r in doc["roads"] if len(r) > 3):
        out.append(("FAIL", "infrastructure.json roads: route name must be a string or null"))

    def check_sites(key, num_keys):
        probs = []
        for s in doc[key]:
            c = s.get("cell")
            if not isinstance(c, int) or not 0 <= c < n or (len(owner) == n and owner[c] < 0):
                probs.append(f"{s.get('id')}: cell {c!r} is not Indian land")
                continue
            if any(s.get(k) is not None and not isinstance(s.get(k), (int, float)) for k in num_keys):
                probs.append(f"{s.get('id')}: non-numeric value")
            cx, cy = grid.center(*grid.col_row(c))
            if not all(isinstance(s.get(k), (int, float)) for k in ("x", "y")) or \
                    math.dist((cx, cy), (s["x"], s["y"])) > (SITE_RINGS + 1) * world["grid"]["radius"] * 2:
                probs.append(f"{s.get('id')}: x/y far from its cell")
            if s.get("county") is not None and county_ids and s["county"] not in county_ids:
                probs.append(f"{s.get('id')}: unknown county {s['county']}")
            if s.get("cbsa") is not None and city_ids is not None and s["cbsa"] not in city_ids:
                probs.append(f"{s.get('id')}: unknown cbsa {s['cbsa']}")
            if state_abbrs and s.get("state") not in state_abbrs:
                probs.append(f"{s.get('id')}: unknown state {s.get('state')!r}")
        ids = [s.get("id") for s in doc[key]]
        if len(ids) != len(set(ids)):
            probs.append("duplicate ids")
        return probs

    for key, nums in (("ports", ("tons", "overseas", "coastal", "tons_prev", "rank")),
                      ("airports", ("passengers", "passengers_prev"))):
        probs = check_sites(key, nums)
        if probs:
            out.append(("FAIL", f"infrastructure.json {key}: {len(probs)} problems, e.g. {probs[:3]}"))
        else:
            metro = sum(1 for s in doc[key] if s.get("cbsa"))
            out.append(("PASS", f"infrastructure.json {key}: {len(doc[key])} sites, {metro} in a mapped city"))
    hubs = Counter(a.get("hub") for a in doc["airports"])
    out.append(("NOTE", "infrastructure.json airports by hub: " + ", ".join(f"{k} {v}" for k, v in
                                                                         sorted(hubs.items(), key=lambda kv: str(kv[0])))))
    size = path.stat().st_size
    if size > 300_000:
        out.append(("WARN", f"infrastructure.json is {size / 1e3:.0f} kB (eager files should stay under ~300 kB)"))
    return out
