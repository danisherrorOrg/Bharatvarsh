"""Water bodies: every lake of 10 hectares or more in India, the rivers, the dams, and the names of the seas → waters.json.

Drawn over the hexes and never changing them: whether a hex is land or water is the world builder's decision. Where
OpenStreetMap has no river (abroad, and the parts of Jammu and Kashmir and Ladakh that its India extract leaves out),
the coarse rivers of world.json (Natural Earth) are kept, so no river stops at the edge of the extract.
"""

from __future__ import annotations

import json
import math
from collections import defaultdict
from pathlib import Path

from ..core.paths import WEB_DATA
from ..core.store import load_interim, load_interim_payload, write_web
from .river_lengths import add_full_lengths
from .sites import Sites, district_ok
from .water_facts import believable, lake_figures, river_facts

REQUIRES = ["_world", "india_boundaries", "hydrolakes", "osm_rivers", "dams", "osm_canals_falls", "world.json"]
PRODUCES = ["waters.json"]

UNIT_KM = 0.05  # coordinates are whole steps of 50 m: a third of a pixel at the closest zoom
KINDS = ("reservoir", "lake", "lagoon", "unknown")
# A dam on the line between two districts, which the outline puts in the wrong one: Wikidata id → district code. Mahi Bajaj Sagar is in
# Banswara (https://en.wikipedia.org/wiki/Mahi_Bajaj_Sagar_Dam), whose outline ends some hundred metres short of it. The others are in
# data/manual/water_bodies/dam_fixes.csv, by name.
DAM_DISTRICTS = {"Q15991653": "76128533B96584288929219"}
LAKE_COLUMNS = ["id", "name", "kind", "area_km2", "volume_mcm", "depth_m", "elev_m", "state", "x", "y", "district", "rings"]
# River ranks (as in world.json: 3 the greatest) by mapped length in km. The front end shows more ranks the closer it gets.
RANK_BY_KM = [(1200, 3), (800, 4), (500, 5), (300, 6), (150, 7), (80, 8), (40, 9)]
SMALLEST_RANK = 10
BASE_GAP_KM = 8.0  # a Natural Earth river point farther than this from every OpenStreetMap river is kept
TALLEST_M = 261  # Tehri, 260.5 m (https://en.wikipedia.org/wiki/Tehri_Dam): a greater height is a wrong one
MIN_BASE_KM = 25.0  # shorter leftovers are only places where the two courses differ

# Seas and gulfs of Natural Earth's marine areas (ne_10m_geography_marine_polys v5.1.2) in the map window; the label
# points and sizes (km) are placed by eye in open water, "Gulf of Kachchh" is the Indian spelling of "Gulf of Kutch".
SEAS = [
    ("Arabian Sea", 68.6, 16.5, 150), ("Bay of Bengal", 87.6, 15.0, 150), ("Indian Ocean", 83.5, 6.4, 120),
    ("Andaman Sea", 95.6, 11.2, 85), ("Laccadive Sea", 75.0, 8.0, 65), ("Gulf of Kachchh", 69.55, 22.62, 14),
    ("Gulf of Khambhat", 72.25, 21.0, 16), ("Gulf of Mannar", 78.75, 8.35, 26), ("Palk Strait", 79.75, 9.85, 14),
]


def rank_of(km: float | None, named: bool = True) -> int:
    if not named or km is None:
        return SMALLEST_RANK
    return next((r for least, r in RANK_BY_KM if km >= least), SMALLEST_RANK)


def weight(height_m: float | None, lake_km2: float) -> float:
    """How prominent a dam is: 100 m of height counts as much as 100 km² of water behind it. For drawing order only."""
    return (height_m or 0) / 100 + math.sqrt(lake_km2) / 10


def coded(points, unit: float = UNIT_KM) -> list[int]:
    """[(x, y), …] in km → [x0, y0, dx, dy, …] in whole units, without points that round to the one before."""
    out, px, py = [], 0, 0
    for x, y in points:
        x, y = round(x / unit), round(y / unit)
        if not out or (x, y) != (px, py):
            out += [x - px, y - py]
        px, py = x, y
    return out


def inside(rings, x: float, y: float) -> bool:
    odd = False
    for r in rings:
        for (ax, ay), (bx, by) in zip(r, r[1:] + r[:1]):
            if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
                odd = not odd
    return odd


def middle(rings) -> tuple[float, float]:
    """A point well inside a shape (for its name and for finding its state): the middle of the widest stretch of water
    along seven lines across it. A centroid would often be on land, in the bend of a reservoir."""
    ys = [y for _, y in rings[0]]
    lo, hi, best = min(ys), max(ys), (0.0, *rings[0][0])
    for k in range(1, 8):
        y = lo + (hi - lo) * k / 8 + 1e-7
        xs = sorted((bx - ax) * (y - ay) / (by - ay) + ax for r in rings
                    for (ax, ay), (bx, by) in zip(r, r[1:] + r[:1]) if (ay > y) != (by > y))
        for a, b in zip(xs[::2], xs[1::2]):
            if b - a > best[0]:
                best = (b - a, (a + b) / 2, y)
    return best[1], best[2]


class NearRivers:
    """Is a point within `gap` km of any of these lines? (their points, filled in to at most gap/2 apart, in a grid)"""

    def __init__(self, lines, gap: float):
        self.gap, self.at = gap, defaultdict(list)
        for line in lines:
            for (ax, ay), (bx, by) in zip(line, line[1:]):
                n = max(1, math.ceil(math.dist((ax, ay), (bx, by)) / (gap / 2)))
                for k in range(n + 1):
                    x, y = ax + (bx - ax) * k / n, ay + (by - ay) * k / n
                    self.at[int(x // gap), int(y // gap)].append((x, y))

    def __call__(self, x: float, y: float) -> bool:
        gx, gy = int(x // self.gap), int(y // self.gap)
        return any(math.dist(p, (x, y)) <= self.gap for i in (-1, 0, 1) for j in (-1, 0, 1) for p in self.at.get((gx + i, gy + j), ()))


def leftovers(pts, near, step: float = 2.0) -> list[list[tuple[float, float]]]:
    """The runs of a line that no river of `near` follows, at least MIN_BASE_KM long."""
    runs, cur = [], []
    for k, (p, q) in enumerate(zip(pts, pts[1:])):
        n = max(1, math.ceil(math.dist(p, q) / step))
        for j in range(0 if k == 0 else 1, n + 1):
            pt = (p[0] + (q[0] - p[0]) * j / n, p[1] + (q[1] - p[1]) * j / n)
            if near(*pt):
                runs.append(cur)
                cur = []
            else:
                cur.append(pt)
    runs.append(cur)
    return [r for r in runs if sum(math.dist(a, b) for a, b in zip(r, r[1:])) >= MIN_BASE_KM]


def readable(name: str) -> bool:
    """Whether a name has a Latin letter or one of an Indian script: two falls have only a Russian or a Chinese traveller's name for them."""
    return any(c.isalpha() and (c < "\u0250" or "\u0900" <= c <= "\u0dff") for c in name)


def lake_at(lakes: list[list], name: str, x: float, y: float) -> list | None:
    """The reservoir of a dam that was added by hand: the one that has the dam's name and comes within 5 km of it."""
    first = name.split()[0]
    return next((r for r in lakes if r[1] and r[1].split()[0] == first and r[2] == "reservoir"
                 and min(math.dist((x, y), (a * UNIT_KM, b * UNIT_KM)) for ring in r[11] for a, b in _points(ring)) <= 5), None)


def _points(ring: list[int]):
    x = y = 0
    for dx, dy in zip(ring[::2], ring[1::2]):
        x, y = x + dx, y + dy
        yield x, y


def build() -> None:
    sites = Sites(load_interim("_world"), cities=[])
    proj = sites.proj
    world = json.loads((WEB_DATA / "world.json").read_text())
    width, height = world["width"], world["height"]
    hydro, osm = load_interim_payload("hydrolakes"), load_interim_payload("osm_rivers")

    figures, lakes = lake_figures(), []
    for r in sorted(hydro["data"]["lakes"], key=lambda r: (-r["area_km2"], r["id"])):
        rings = [[proj(*p) for p in ring] for ring in r["rings"]]
        x, y = middle(rings)
        k = sites.state_of(x, y)
        if k < 0:  # a lake across the border (Pangong Tso): the state of any part of its shore
            k = next((s for p in rings[0] if (s := sites.state_of(*p)) >= 0), -1)
        packed = [c for c in map(coded, rings) if len(c) >= 6]  # an island that rounds to a point or a line goes
        if k < 0 or not packed:
            continue
        lakes.append([r["id"], r["name"], r["kind"], r["area_km2"], *believable(r["id"], r["volume_mcm"], r["depth_m"], figures),
                      None if r["elev_m"] is None else round(r["elev_m"]), sites.abbrs[k], round(x, 1), round(y, 1),
                      sites.district_of(x, y, sites.abbrs[k]) if r["name"] else None, packed])

    held = {r[0]: r for r in lakes}
    dams, dam_src = [], load_interim_payload("dams")
    by_name = {(c["name"], c["state"]): k for k, c in enumerate(world["counties"])}
    codes = [s["code"] for s in world["states"]]
    for d in dam_src["data"]["dams"]:
        x, y = proj(d["lon"], d["lat"])
        k = sites.abbrs.index(d["state"]) if d.get("state") in sites.abbrs else sites.state_of(x, y)
        if k < 0:
            continue
        lake = held.get(d["lake"]) or (lake_at(lakes, d["name"], x, y) if d["lake"] is None and d.get("name") else None)
        own = by_name.get((d.get("district"), codes[k]))
        dams.append({"id": d["id"], "name": d["name"], "x": round(x, 2), "y": round(y, 2), "state": sites.abbrs[k], "height_m": d["height_m"],
                     "length_m": d["length_m"], "opened": d["opened"], "river": d["river"], "building": d["building"], "lake": lake and lake[0],
                     "district": own if own is not None else sites.codes.index(DAM_DISTRICTS[d["id"]]) if DAM_DISTRICTS.get(d["id"]) in sites.codes else sites.district_of(x, y, sites.abbrs[k])})
    dams.sort(key=lambda d: (-weight(d["height_m"], held[d["lake"]][3] if d["lake"] else 0), d["id"]))

    rivers, lines = [], []
    for r in osm["data"]["rivers"]:
        parts = [[proj(*p) for p in ln] for ln in r["lines"]]
        parts = [p for p in parts if all(0 <= x <= width and 0 <= y <= height for x, y in p)]
        lines += parts
        packed = [c for c in map(coded, parts) if len(c) >= 4]
        if packed:
            rivers.append({"name": r["name"], "length_km": round(r["length_km"]) if r["name"] else None,
                           "rank": rank_of(r["length_km"], bool(r["name"])), "source": "osm_rivers", "parts": packed})
    near, kept = NearRivers(lines, BASE_GAP_KM), 0
    for r in world["rivers"]:
        runs = leftovers(list(zip(r["pts"][::2], r["pts"][1::2])), near)
        if runs:
            kept += 1
            rivers.append({"name": r["name"], "length_km": None, "rank": r["rank"], "source": "natural_earth", "parts": [coded(p) for p in runs]})
    rivers.sort(key=lambda r: (r["rank"], -(r["length_km"] or 0), r["name"] or "~"))
    add_full_lengths(rivers, UNIT_KM)

    extra = load_interim_payload("osm_canals_falls")
    canals = []
    for c in extra["data"]["canals"]:
        parts = [[proj(*p) for p in ln] for ln in c["lines"]]
        packed = [a for a in (coded(p) for p in parts if all(0 <= x <= width and 0 <= y <= height for x, y in p)) if len(a) >= 4]
        if packed:
            canals.append({"name": c["name"], "length_km": round(c["length_km"]), "parts": packed})
    canals.sort(key=lambda c: (-c["length_km"], c["name"]))
    falls = []
    for f in extra["data"]["falls"]:
        x, y = proj(f["lon"], f["lat"])
        k = sites.state_of(x, y)
        if k >= 0 and readable(f["name"]):
            falls.append({"id": f["id"], "name": f["name"], "x": round(x, 2), "y": round(y, 2), "state": sites.abbrs[k],
                          "height_m": None if f["height_m"] is None else round(f["height_m"]), "wikidata": f["wikidata"],
                          "district": sites.district_of(x, y, sites.abbrs[k])})
    falls.sort(key=lambda f: (f["height_m"] is None, -(f["height_m"] or 0), f["wikidata"] is None, f["name"], f["id"]))

    seas = []
    for name, lon, lat, size in SEAS:
        x, y = proj(lon, lat)
        cell = sites.grid.cell_at(x, y)
        if cell >= 0 and sites.owner[cell] == -1:
            seas.append({"name": name, "x": round(x, 1), "y": round(y, 1), "size": size})
    print(f"    {len(lakes)} lakes ({sum(r[3] for r in lakes):,.0f} km², {sum(1 for r in lakes if r[1])} named), {len(rivers)} rivers "
          f"({sum(1 for r in rivers if r['name'])} named, {kept} from Natural Earth), {len(dams)} dams, {len(canals)} canals, {len(falls)} waterfalls, {len(seas)} seas")
    write_web("waters.json", {
        "version": 1, "vintage": {"lakes": hydro["vintage"], "rivers": osm["vintage"], "dams": dam_src["vintage"],
                                  "canals": extra["vintage"]},
        "sources": ["hydrolakes", "osm_rivers", "dams", "osm_canals_falls", "natural_earth"], "unit": UNIT_KM,
        "rules": {
            "lakes": "Every lake, tank and reservoir of 10 hectares or more in HydroLAKES, and those only OpenStreetMap has (named, or "
                     "tagged a reservoir), with at least half of its shore inside India's official boundary, in its mapped outline. Ponds and tanks under 10 hectares are left out.",
            "rivers": "Every river mapped as a river in OpenStreetMap that has a name, and unnamed ones of 15 km or more. Streams, "
                      "canals and drains are left out. Outside the extract the great rivers are Natural Earth's.",
            "dams": "Dams and barrages in Wikidata, and those only OpenStreetMap has that are named or stand at a lake on this map. Not a "
                    "complete register. The most prominent (by height and the size of the lake) show first.",
            "canals": "Every canal mapped in OpenStreetMap with a name and 20 km or more of mapped course (its pieces joined by "
                      "name). Distributaries and village channels are left out; a length is that of the mapped course.",
            "falls": "Every waterfall with a name in OpenStreetMap, in Latin letters or an Indian script. A height is OpenStreetMap's or Wikidata's; most falls have none. "
                     "The tallest show first, then those with a Wikidata item.",
            "seas": "Names from Natural Earth; the place of each label is chosen by eye."},
        "lake_columns": LAKE_COLUMNS, "lakes": lakes, "rivers": rivers, "dams": dams, "canals": canals, "falls": falls,
        "seas": seas, "lake_figures": {k: f for k, f in figures.items() if int(k) in {lk[0] for lk in lakes}},
        "river_facts": {k: f for k, f in river_facts().items() if k in {r["name"] for r in rivers}}})


def _line_ok(a, least: int, width: float, height: float, unit: float) -> bool:
    if not isinstance(a, list) or len(a) < least or len(a) % 2 or any(type(v) is not int for v in a):
        return False
    x = y = 0
    for dx, dy in zip(a[::2], a[1::2]):
        x, y = x + dx, y + dy
        if not (-1 <= x * unit <= width + 1 and -1 <= y * unit <= height + 1):
            return False
    return True


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "waters.json"
    if not path.exists():
        return [("NOTE", "waters.json missing; water bodies not checked")]
    d, w = json.loads(path.read_text()), json.loads((Path(web_dir) / "world.json").read_text())
    if d.get("version") != 1 or d.get("lake_columns") != LAKE_COLUMNS or not isinstance(d.get("unit"), float) or d["unit"] <= 0:
        return [("FAIL", "waters.json: version, unit or lake_columns are not the contract's")]
    size, abbrs = (w["width"], w["height"], d["unit"]), {s["abbr"] for s in w["states"]}
    out, col = [], {c: k for k, c in enumerate(LAKE_COLUMNS)}
    bad = []
    for r in d["lakes"]:
        get = lambda c: r[col[c]]  # noqa: B023, E731
        ok = (len(r) == len(LAKE_COLUMNS) and get("kind") in KINDS and get("state") in abbrs and (get("name") is None or get("name").strip())
              and get("area_km2") >= 0.1 and district_ok(get("district"), get("state"), w) and all(get(c) is None or get(c) > 0 for c in ("volume_mcm", "depth_m"))
              and get("rings") and all(_line_ok(a, 6, *size) for a in get("rings")))
        if not ok:
            bad.append(r[0])
    out.append(("FAIL", f"waters.json: {len(bad)} malformed lakes ({bad[:5]})") if bad else ("PASS", f"waters.json: {len(d['lakes'])} lakes well formed"))
    if len({r[0] for r in d["lakes"]}) != len(d["lakes"]):
        out.append(("FAIL", "waters.json: two lakes share an id"))
    areas = [r[col["area_km2"]] for r in d["lakes"]]
    if areas != sorted(areas, reverse=True):  # the front end stops at the first lake too small to see
        out.append(("FAIL", "waters.json: lakes are not sorted by area, largest first"))
    bad = [r.get("name") for r in d["rivers"] if not (type(r.get("rank")) is int and 1 <= r["rank"] <= SMALLEST_RANK and r.get("parts")
           and r.get("source") in d["sources"] and (r.get("length_km") is None or r["length_km"] > 0) and ("full_km" not in r or (type(r["full_km"]) is int and r["full_km"] > 0)) and all(_line_ok(a, 4, *size) for a in r["parts"]))]
    out.append(("FAIL", f"waters.json: {len(bad)} malformed rivers ({bad[:5]})") if bad else ("PASS", f"waters.json: {len(d['rivers'])} rivers well formed"))
    ids = {r[0] for r in d["lakes"]}
    bad = [m.get("id") for m in d["dams"] if not (m.get("state") in abbrs and 0 <= m["x"] <= size[0] and 0 <= m["y"] <= size[1]
           and (m["lake"] is None or m["lake"] in ids) and (m["height_m"] is None or 0 < m["height_m"] <= TALLEST_M)
           and (m["length_m"] is None or m["length_m"] > 0) and (m["name"] or m["lake"]) and type(m["building"]) is bool
           and district_ok(m.get("district", -1), m["state"], w))]
    if len({m["id"] for m in d["dams"]}) != len(d["dams"]):
        bad.append("(ids repeat)")
    out.append(("FAIL", f"waters.json: {len(bad)} malformed dams ({bad[:5]})") if bad else ("PASS", f"waters.json: {len(d['dams'])} dams well formed"))
    bad = [c.get("name") for c in d.get("canals", []) if not (c.get("name") and c.get("length_km", 0) >= 20 and c.get("parts")
                                                          and all(_line_ok(a, 4, *size) for a in c["parts"]))]
    out.append(("FAIL", f"waters.json: {len(bad)} malformed canals ({bad[:5]})") if bad
               else ("PASS", f"waters.json: {len(d.get('canals', []))} canals well formed"))
    bad = [f.get("id") for f in d.get("falls", []) if not (f.get("name") and f.get("state") in abbrs and 0 <= f["x"] <= size[0]
           and 0 <= f["y"] <= size[1] and (f["height_m"] is None or 0 < f["height_m"] <= 1000)
           and district_ok(f.get("district", -1), f["state"], w))]
    if len({f["id"] for f in d.get("falls", [])}) != len(d.get("falls", [])):
        bad.append("(ids repeat)")
    out.append(("FAIL", f"waters.json: {len(bad)} malformed waterfalls ({bad[:5]})") if bad
               else ("PASS", f"waters.json: {len(d.get('falls', []))} waterfalls well formed"))
    off = [s["name"] for s in d["seas"] if not (0 <= s["x"] <= size[0] and 0 <= s["y"] <= size[1])]
    if off:
        out.append(("FAIL", f"waters.json: sea names off the map: {off}"))
    ids, rivers = {str(i) for i in ids}, {r["name"] for r in d["rivers"]}
    bad = [k for k, f in (d.get("lake_figures") or {}).items() if k not in ids or not f["area_km2"] > 0 or not f["source"].startswith("https://")]
    bad += [k for k, f in (d.get("river_facts") or {}).items() if k not in rivers or not f["states"] or (len(abbrs) == 36 and set(f["states"]) - abbrs) or not all(f["source"] + f["ends"])
            or not f["url"].startswith("https://")]
    out.append(("FAIL", f"waters.json: malformed lake figures or river facts {bad}") if bad else ("PASS", "waters.json: lake figures and river facts well formed"))
    named = sum(1 for r in d["lakes"] if r[1])
    out.append(("NOTE", f"waters.json: {sum(areas):,.0f} km² of lakes, {named} named; {sum(1 for r in d['rivers'] if r['name'])} named rivers; {path.stat().st_size / 1e6:.1f} MB"))
    return out
