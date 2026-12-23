"""The map itself: hex grid, land/water, relief, land cover, states/UTs, districts, rivers.

Also saves interim "_world" (grid + projection + per-cell state/district/water/cover)
so the other builders can drop their data onto the same hexes. Districts keep the US-era
key names `county` / `counties` in world.json and _world (see docs/DATA_CONTRACTS.md).

check() enforces the boundary rule (TODO.md Phase 0): the map must show India's official
boundary, so Gilgit, Aksai Chin and Tawang must fall on Indian land hexes.
"""

from __future__ import annotations

import json
import math
from collections import Counter
from pathlib import Path

from ..core.geo import ALBERS_INDIA, MAP_BBOX, MapProjection, Shape, ShapeIndex
from ..core.hexgrid import SQRT3, HexGrid
from ..core.store import load_interim, save_interim, write_web
from . import official_names

REQUIRES = ["india_boundaries", "natural_earth", "etopo", "worldcover"]
PRODUCES = ["_world", "world.json"]

# 16 km hexes give India (~3.29 M km²) about 4,900 land hexes, as dense as the US map was at 25 km.
HEX_RADIUS_KM = 16.0
MARGIN_KM = 0.0  # MAP_BBOX already includes a margin into the neighbours and the sea
# Every state and UT is kept, islands included. A state/UT that wins no hex by majority (Chandigarh, Lakshadweep)
# gets the hex at the centroid of its largest part, and in the island UTs an island of at least MIN_ISLAND_KM2
# whose centre hex is water (Car Nicobar, Great Nicobar…) gets that hex as land, so no island group vanishes.
MIN_ISLAND_KM2 = 100.0
ISLAND_UTS = {"IN-AN", "IN-LD"}
# A coastal lagoon inside a state's outline (Chilika, the Kerala backwaters) is land by majority; it becomes water
# (lake) when at least this share of its WorldCover points is permanent water and it touches the sea. The Rann of
# Kutch, flooded in WorldCover but walled in by land hexes, stays land.
LAGOON_WATER_SHARE = 0.6

# The boundary rule (TODO.md Phase 0 names the first three): these points must fall on Indian land hexes. The others are in
# each part of the land that maps from abroad often cut off, inside both outlines the project may use (geoBoundaries
# IND ADM1 and Natural Earth's India view; compared 2026-12-21). check.py's area rule covers the land between them.
BOUNDARY_POINTS = {
    "Gilgit": (74.31, 35.92), "Aksai Chin": (79.3, 35.2), "Tawang": (91.86, 27.59),
    "Muzaffarabad": (73.47, 34.37), "Mirpur": (73.75, 33.15), "Skardu": (75.63, 35.30), "Hunza": (74.66, 36.32),
    "Shaksgam": (75.9, 36.35), "Siachen": (77.1, 35.42), "north-east Aksai Chin": (79.9, 35.6), "Demchok": (79.45, 32.70),
    "Longju": (93.4, 28.6), "Dibang": (95.9, 29.0), "Walong": (97.0, 28.13),
}

# Cell owner codes (besides state index >= 0)
WATER, FOREIGN = -1, -2

# --- tables (written to world.json so the frontend and Almanac read one definition) ---------

LAND, OCEAN, COAST, LAKE = range(4)
TIDAL_SEA_SHARE = 0.5  # share of ETOPO samples below 0 m that keeps a sea-centred hex as water
COAST_DEPTH_M = -200
WATER_TABLE = [
    {"id": LAND, "name": "Land", "rule": "At least 4 of the hex's 7 sample points (centre + 6) fall on geoBoundaries state/UT or Natural Earth country outlines, unless the centre is sea and the ETOPO1 mean is at or below sea level, or at least half its ETOPO1 samples are (tidal creeks and gulfs such as the Gulf of Khambhat stay water). Islands are kept: see the water note."},
    {"id": OCEAN, "name": "Ocean", "color": "#1b4266", "rule": "Sea deeper than 200 m and not next to land."},
    {"id": COAST, "name": "Coast", "color": "#2d6d97", "rule": "Sea next to a land hex, or shallower than 200 m (ETOPO1 mean)."},
    {"id": LAKE, "name": "Lake", "color": "#3a80b0", "rule": f"Water hex (most of its 7 sample points off land) with Natural Earth 1:50m lake points that outnumber sea points, or above sea level; or a coastal lagoon: a hex on a state's outline that touches the sea and is at least {LAGOON_WATER_SHARE:.0%} permanent water in WorldCover (Chilika)."},
]

WATER_NOTE = (
    "geoBoundaries state/UT outlines and Natural Earth country and lake outlines don't meet exactly. A sea hex whose "
    "ETOPO1 mean is above sea level (and under half of its samples below it) becomes land when at least 4 of its 6 "
    "neighbours are land, or when it touches both Indian and foreign land; it takes the neighbours' majority owner. "
    "Narrow reservoirs that cover less than half a hex are land, and their river is drawn through them. Tidal water "
    "stays water when the hex centre is sea and its ETOPO1 mean is at or below sea level or at least half of its "
    "ETOPO1 samples are. The Rann of Kutch lies inside Gujarat's outline and above sea level, so it is land (its "
    "salt flats show in the land cover), while a coastal lagoon such as Chilika, at least "
    f"{LAGOON_WATER_SHARE:.0%} permanent water in WorldCover and touching the sea, becomes a lake. A state/UT that "
    "wins no hex by majority (Chandigarh, Lakshadweep) gets the hex at the centroid of its largest part, and in "
    f"Andaman and Nicobar and Lakshadweep an island of at least {MIN_ISLAND_KM2:g} km² whose centre hex is water "
    "gets that hex as land, so every state/UT and island group is on the map. A forced hex's elevation is at least "
    "0 m (most of its samples are sea floor), and it takes its state's nearest district if none of its points hits "
    "one. A sea hex's elevation is the "
    "mean of its ETOPO1 samples below sea level (its water depth)."
)

FLAT, HILLS, MOUNTAINS, PEAKS = range(4)
LAND_MIN_ALT_M = -100  # ETOPO samples below this inside a land hex are treated as sea floor
RELIEF_TABLE = [
    {"id": FLAT, "name": "Flat", "rule": "Elevation standard deviation inside the hex under 85 m."},
    {"id": HILLS, "name": "Hills", "rule": "Elevation standard deviation ≥ 85 m."},
    {"id": MOUNTAINS, "name": "Mountains", "rule": "Elevation standard deviation ≥ 260 m, or mean elevation ≥ 2,300 m."},
    {"id": PEAKS, "name": "Peaks", "rule": "Mean elevation ≥ 2,700 m (alpine)."},
]
RELIEF_NOTE = (
    "From ETOPO1 samples (~5.5 km apart, about 23 per hex) with altitude ≥ -100 m, so bays and sea floor don't "
    "count; all samples are used if none qualify. Water hexes are always flat. Most of the Himalaya and Karakoram "
    "reads as peaks or mountains, the Western Ghats as hills or mountains, and the Deccan plateau, high but gentle, "
    "as flat or hills."
)

URBAN_MIN_PCT = 30
CONIFER_MIN_M = 2000  # tree cover in hexes at or above this mean elevation counts as conifer (Himalayan) forest
# id, key, name, colour, WorldCover classes, rule. Ids and keys are fixed by docs/DATA_CONTRACTS.md.
COVER = [
    (1, "forest_deciduous", "Broadleaf forest", "#4f7a35", [10], f"Tree cover (10) is the largest group and the hex's mean elevation is under {CONIFER_MIN_M:,} m: tropical and subtropical forest, evergreen or deciduous (WorldCover can't tell them apart)."),
    (2, "forest_evergreen", "Conifer forest", "#2f5a3a", [10], f"Tree cover (10) is the largest group and the hex's mean elevation is at least {CONIFER_MIN_M:,} m: the Himalayan pine, fir and deodar belt (elevation stands in for the forest type)."),
    (3, "forest_mixed", "Mixed forest", "#43703f", [], "Not used: WorldCover has a single tree-cover class."),
    (4, "scrub", "Scrub & desert", "#c9b07a", [20], "Shrubland (20) is the largest group: thorn scrub, the Thar's fringes and the dry Deccan."),
    (5, "grassland", "Grassland", "#a9b35a", [30, 100], "Grassland (30) plus moss and lichen (100: high-altitude meadows and tundra) is the largest group."),
    (6, "pasture", "Pasture", "#8fb04e", [], "Not used: WorldCover has no pasture class (grazing land is grassland or cropland)."),
    (7, "cropland", "Cropland", "#c2b84e", [40], "Cropland (40) is the largest group."),
    (8, "wetland", "Wetland", "#4f8a6e", [90], "Herbaceous wetland (90) is the largest group."),
    (9, "urban", "Urban", "#8a8378", [50], f"Built-up (50) is ≥ {URBAN_MIN_PCT}% of the hex's land, whatever else is there."),
    (10, "barren", "Barren", "#bfae95", [60], "Bare or sparse vegetation (60: rock, sand, salt flats such as the Rann of Kutch, cold desert) is the largest group."),
    (11, "ice", "Ice & snow", "#e8eef2", [70], "Snow and ice (70) is the largest group."),
    (12, "mangrove", "Mangrove", "#3d6b4f", [95], "Mangroves (95) are the largest group: the Sundarbans, Bhitarkanika, the Andamans."),
]
COVER_NOTE = (
    "From ESA WorldCover 2021 (10 m, read from ESA's ~590 m tile overviews and resampled to a 1 arc-minute grid), "
    "sampled on a 2 km lattice inside each Indian hex ({points} points). Permanent water (80) and no-data points "
    "are ignored; shares are of the remaining land points, rounded to whole percent, and the urban threshold is "
    "applied to the rounded built-up share. WorldCover has one tree-cover class, so forest type comes from "
    f"elevation (conifer at or above {CONIFER_MIN_M:,} m), and no pasture class. Foreign hexes (India's neighbours) "
    "have cover 0 (none)."
)
# Groups competing for the dominant cover (urban is decided by its threshold first). Dict order breaks ties.
GROUPS = {
    "forest": (10,), "scrub": (20,), "grassland": (30, 100), "cropland": (40,), "wetland": (90,),
    "barren": (60,), "ice": (70,), "mangrove": (95,),
}
GROUP_ID = {"scrub": 4, "grassland": 5, "cropland": 7, "wetland": 8, "barren": 10, "ice": 11, "mangrove": 12}
BROADLEAF_ID, CONIFER_ID, URBAN_ID = 1, 2, 9
NO_COVER = (0, 80)  # WorldCover no data and permanent water
# pct keys are fixed by the contract; "pasture" is null (no WorldCover class). Mangroves count as wetland only (as
# NLCD's woody wetlands did), so no point is counted twice (the rounded shares can still add up to 101 or 102).
PCT = {
    "forest": (10,), "crop": (40,), "pasture": (), "grass": (30, 100), "shrub": (20,),
    "wetland": (90, 95), "developed": (50,),
}
COVER_STEP_KM = 2.0


def classify_relief(mean: float, std: float) -> int:
    if mean >= 2700:
        return PEAKS
    if std >= 260 or mean >= 2300:
        return MOUNTAINS
    if std >= 85:
        return HILLS
    return FLAT


def is_valley_floor(samples: list) -> bool:
    """True when the lower 60% of a hex's land samples is flat lowland (within 60 m, under 400 m): the hex is mostly
    valley floor even if a range at its edge makes the whole hex's spread look hilly or mountainous."""
    if len(samples) < 6:
        return False
    v = sorted(samples)
    lo = v[: max(3, int(len(v) * 0.6))]
    return lo[-1] < 400 and lo[-1] - lo[0] < 60


def dominant_cover(counts: Counter, land: int, elev: float = 0.0) -> int:
    """Cover id for a hex from its WorldCover class counts (land = points that are not water or no-data) and its
    mean elevation (which picks the forest type)."""
    if not land:
        return 0
    if round(100 * counts[50] / land) >= URBAN_MIN_PCT:  # same rounding as pct.developed
        return URBAN_ID
    best, best_n = None, 0
    for g, codes in GROUPS.items():  # dict order breaks ties
        n = sum(counts[c] for c in codes)
        if n > best_n:
            best, best_n = g, n
    if best is None:
        return 0  # only built-up land below the urban threshold
    if best == "forest":
        return CONIFER_ID if elev >= CONIFER_MIN_M else BROADLEAF_ID
    return GROUP_ID[best]


def ring_area_km2(ring) -> float:
    """Area of a projected ring (map km), unsigned. Albers is equal-area, so this is the true area."""
    return abs(sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1]))) / 2


def ring_centroid(ring) -> tuple[float, float]:
    """Area centroid of a projected ring (the vertex mean for a degenerate one)."""
    a = cx = cy = 0.0
    for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1]):
        f = x0 * y1 - x1 * y0
        a += f
        cx += (x0 + x1) * f
        cy += (y0 + y1) * f
    if abs(a) < 1e-9:
        return sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)
    return cx / (3 * a), cy / (3 * a)


def mark_lagoons(grid, owner, water, states, wc_counts) -> list[tuple[int, str, int]]:
    """The lagoon rule (LAGOON_WATER_SHARE): an Indian land hex outside the island UTs that touches the sea (OCEAN;
    coast classes are assigned later) and whose WorldCover points are mostly permanent water becomes a lake.
    Changes owner/water in place, after deciding every hex. Returns [(cell, state abbr, % water)]."""
    lagoons = []
    for i in range(grid.size):
        if owner[i] < 0 or states[owner[i]]["code"] in ISLAND_UTS:
            continue
        counts = wc_counts(i)
        n = sum(counts.values())
        if n and counts[80] / n >= LAGOON_WATER_SHARE and any(water[j] == OCEAN for j in grid.neighbours(i)):
            lagoons.append((i, states[owner[i]]["abbr"], round(100 * counts[80] / n)))
    for i, _, _ in lagoons:
        owner[i], water[i] = WATER, LAKE
    return lagoons


def force_small_land(grid, owner, water, states, rings_of) -> list[tuple[int, str, int]]:
    """Keep every state/UT and island group on the map (MIN_ISLAND_KM2). rings_of[k] are state k's projected rings.
    A state with no hex gets the hex at the centroid of its largest part; in ISLAND_UTS each part of at least
    MIN_ISLAND_KM2 whose centre hex is not land gets that hex. Changes owner/water in place.
    Returns [(cell, state abbr, km²)]."""
    forced = []
    for k, st in enumerate(states):
        parts = sorted(((ring_area_km2(r), r) for r in rings_of[k]), key=lambda p: -p[0])
        have = any(o == k for o in owner)
        for area, ring in parts:
            i = grid.cell_at(*ring_centroid(ring))
            if i < 0 or owner[i] == k:
                continue
            if not have or (st["code"] in ISLAND_UTS and area >= MIN_ISLAND_KM2 and water[i] != LAND):
                forced.append((i, st["abbr"], round(area)))
                owner[i], water[i], have = k, LAND, True
    return forced


def simplify(points: list[tuple[float, float]], min_km: float) -> list[tuple[float, float]]:
    out = [points[0]]
    for p in points[1:-1]:
        if math.dist(p, out[-1]) >= min_km:
            out.append(p)
    out.append(points[-1])
    return out


def clip_segment(p, q, w, h):
    """Liang–Barsky: the part of segment p→q inside [0,w]×[0,h], or None."""
    (x0, y0), (x1, y1) = p, q
    dx, dy = x1 - x0, y1 - y0
    t0, t1 = 0.0, 1.0
    for pk, qk in ((-dx, x0), (dx, w - x0), (-dy, y0), (dy, h - y0)):
        if pk == 0:
            if qk < 0:
                return None
            continue
        t = qk / pk
        if pk < 0:
            t0 = max(t0, t)
        else:
            t1 = min(t1, t)
        if t0 > t1:
            return None
    return (x0 + t0 * dx, y0 + t0 * dy), (x0 + t1 * dx, y0 + t1 * dy)


def clip_polyline(pts, w, h) -> list[list[tuple[float, float]]]:
    """Split a polyline into the pieces that lie inside the map rectangle."""
    pieces, cur = [], []
    for p, q in zip(pts, pts[1:]):
        seg = clip_segment(p, q, w, h)
        if seg is None:
            if len(cur) >= 2:
                pieces.append(cur)
            cur = []
            continue
        a, b = seg
        if cur and math.dist(cur[-1], a) < 1e-9:
            cur.append(b)
        else:
            if len(cur) >= 2:
                pieces.append(cur)
            cur = [a, b]
        if b != q:  # left the map inside this segment
            pieces.append(cur)
            cur = []
    if len(cur) >= 2:
        pieces.append(cur)
    return pieces


def land_runs(pts, is_land, step: float = 2.0) -> list[list[tuple[float, float]]]:
    """Split a projected polyline (densified every `step` km) into the runs whose points satisfy is_land."""
    runs, cur = [], []
    for k, (p, q) in enumerate(zip(pts, pts[1:])):
        n = max(1, math.ceil(math.dist(p, q) / step))
        for j in range(0 if k == 0 else 1, n + 1):
            t = j / n
            pt = (p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]))
            if is_land(pt):
                cur.append(pt)
            else:
                if len(cur) >= 2:
                    runs.append(cur)
                cur = []
    if len(cur) >= 2:
        runs.append(cur)
    return runs


def join_lines(lines: list[list[tuple[float, float]]], tol: float = 0.5) -> list[list[tuple[float, float]]]:
    """Greedily join polylines whose ends meet (within `tol` km), reversing pieces as needed."""
    lines = [list(l) for l in lines]
    joined = True
    while joined:
        joined = False
        for a in range(len(lines)):
            for b in range(len(lines)):
                if a == b or not lines[a] or not lines[b]:
                    continue
                la, lb = lines[a], lines[b]
                for la2, lb2 in ((la, lb), (la, lb[::-1]), (la[::-1], lb), (la[::-1], lb[::-1])):
                    if math.dist(la2[-1], lb2[0]) <= tol:
                        lines[a] = la2 + lb2[1:]
                        lines[b] = []
                        joined = True
                        break
        lines = [l for l in lines if l]
    return lines


def hex_lattice(radius: float, step: float) -> list[tuple[float, float]]:
    """Offsets of a square lattice (spacing `step`) that fall inside a pointy-top hex."""
    half_w = SQRT3 / 2 * radius
    n = int(radius // step) + 1
    out = []
    for iy in range(-n, n + 1):
        for ix in range(-n, n + 1):
            x, y = (ix + 0.5) * step, (iy + 0.5) * step
            if abs(x) <= half_w and abs(y) <= radius - abs(x) / SQRT3:
                out.append((x, y))
    return out


def give_districts_a_hex(county: list[int], samples: list[list[int]], owner: list[int], county_state: list[str],
                         state_codes: list[str]) -> tuple[list[tuple[int, int]], list[int]]:
    """Give every district that owns no hex the hex of its own state where it has the most of the seven sample
    points, taken from a district that keeps at least one other hex (the centre-point rule alone leaves small
    districts, like Mumbai's or Delhi's, unclickable). Smallest districts first. Changes `county` in place; returns
    ([(district, hex)], [districts left without a hex])."""
    n_hex = Counter(k for k in county if k >= 0)
    cover: dict[int, Counter] = {}
    for i, smp in enumerate(samples):
        for k in smp:
            if k >= 0 and owner[i] >= 0 and county_state[k] == state_codes[owner[i]]:
                cover.setdefault(k, Counter())[i] += 1
    wanting = sorted((k for k in range(len(county_state)) if not n_hex[k]), key=lambda k: sum(cover.get(k, {}).values()))
    given, homeless = [], []
    for k in wanting:
        options = [(n, i) for i, n in cover.get(k, Counter()).items() if county[i] >= 0 and n_hex[county[i]] > 1]
        if not options:
            homeless.append(k)
            continue
        _, i = max(options, key=lambda t: (t[0], -t[1]))
        n_hex[county[i]] -= 1
        county[i] = k
        n_hex[k] += 1
        given.append((k, i))
    return given, homeless


def majority(values: list, centre) -> object:
    """Most common value; ties go to `centre` if it is among the tied, else to the first seen."""
    counts = Counter(values)
    top = max(counts.values())
    tied = [v for v in counts if counts[v] == top]
    return centre if centre in tied else tied[0]


def build() -> None:
    bounds = load_interim("india_boundaries")
    ne = load_interim("natural_earth")
    etopo = load_interim("etopo")
    wc = load_interim("worldcover")

    states = sorted(bounds["states"], key=lambda s: s["name"])
    counties = sorted(bounds["districts"], key=lambda c: (c["state_code"], c["name"], c["code"]))

    # Projection: the rectangle enclosing the fixed lon/lat window MAP_BBOX.
    proj, width, height = MapProjection.fit(MAP_BBOX, MARGIN_KM)
    grid = HexGrid.covering(width, height, HEX_RADIUS_KM)
    print(f"    grid {grid.cols}×{grid.rows} = {grid.size} hexes of {HEX_RADIUS_KM:g} km")

    def shape(rings):
        return Shape([[proj(lon, lat) for lon, lat in r] for r in rings])

    st_shapes = [shape(s["rings"]) for s in states]
    state_idx = ShapeIndex(st_shapes)
    county_idx = ShapeIndex([shape(c["rings"]) for c in counties], cell_km=60)
    foreign_idx = ShapeIndex([shape(c["rings"]) for c in ne["countries"]], cell_km=200)
    lake_idx = ShapeIndex([shape(l["rings"]) for l in ne["lakes"]])

    # --- elevation statistics per hex (land samples and all samples) -----------------------------
    stats_all = [[0, 0.0, 0.0] for _ in range(grid.size)]
    stats_land = [[0, 0.0, 0.0] for _ in range(grid.size)]
    samples_land = [[] for _ in range(grid.size)]  # land altitudes, for the peak height and the valley-floor test
    below_sea = [0] * grid.size  # ETOPO samples below 0 m ...
    below_sum = [0.0] * grid.size  # ... and their altitude sum
    for lat, lon, alt in zip(etopo["lat"], etopo["lon"], etopo["alt"]):
        i = grid.cell_at(*proj(lon, lat))
        if i < 0:
            continue
        if alt < 0:
            below_sea[i] += 1
            below_sum[i] += alt
        for st in (stats_all[i], stats_land[i]) if alt >= LAND_MIN_ALT_M else (stats_all[i],):
            st[0] += 1
            st[1] += alt
            st[2] += alt * alt
        if alt >= LAND_MIN_ALT_M:
            samples_land[i].append(alt)

    def sea_share(i):
        return below_sea[i] / stats_all[i][0] if stats_all[i][0] else 0.0

    def mean_std(st):
        n, s1, s2 = st
        if not n:
            return None, None
        m = s1 / n
        return m, math.sqrt(max(0.0, s2 / n - m * m))

    # --- ownership: majority of 7 sample points --------------------------------------------------
    # The centre plus six points 60% of the way to each corner. Each point is lake, a state, foreign
    # land or other water; the majority decides (the centre breaks ties). All seven also give an
    # area-weighted county mix for lenses.
    offsets = [(0.0, 0.0)] + [
        (0.6 * HEX_RADIUS_KM * math.cos(math.radians(60 * k - 30)), 0.6 * HEX_RADIUS_KM * math.sin(math.radians(60 * k - 30)))
        for k in range(6)
    ]
    owner = [WATER] * grid.size
    water = [OCEAN] * grid.size
    for i in range(grid.size):
        cx, cy = grid.center(*grid.col_row(i))
        kinds = []
        for dx, dy in offsets:
            x, y = cx + dx, cy + dy
            if lake_idx.locate(x, y) >= 0:
                kinds.append("lake")
            elif (s := state_idx.locate(x, y)) >= 0:
                kinds.append(s)
            elif foreign_idx.locate(x, y) >= 0:
                kinds.append(FOREIGN)
            else:
                kinds.append("sea")
        land = [k for k in kinds if not isinstance(k, str)]
        m_all, _ = mean_std(stats_all[i])
        # Tidal creeks and estuaries (the Sundarbans channels, Mumbai harbour) are narrower than half a hex; keep
        # them water when the centre is sea and the hex is mostly at or below sea level in ETOPO.
        tidal = kinds[0] == "sea" and m_all is not None and (m_all <= 0 or sea_share(i) >= TIDAL_SEA_SHARE)
        if len(land) * 2 > len(kinds) and not tidal:
            us = [k for k in land if k >= 0]
            n_foreign = len(land) - len(us)
            if len(us) > n_foreign or (len(us) == n_foreign and kinds[0] != FOREIGN):
                owner[i] = majority(us, kinds[0])
            else:
                owner[i] = FOREIGN
            water[i] = LAND
        else:
            wet = [k for k in kinds if isinstance(k, str)]
            # Points in neither the lake nor the land outlines are usually sea, but next to a lake they are
            # mostly gaps between the two datasets' shorelines, so a lake hex needs only to be above sea level.
            above_sea = m_all is not None and m_all > 0
            lakeish = "lake" in wet and (above_sea or majority(wet, kinds[0] if kinds[0] in wet else "lake") == "lake")
            water[i] = LAKE if lakeish else OCEAN

    # Sliver fix: geoBoundaries and Natural Earth outlines don't meet exactly, leaving water hexes on land
    # along India's land borders. A non-lake water hex whose ETOPO mean is above sea
    # level becomes land if at least 4 of its neighbours are land, or if it touches both Indian and foreign land.
    # It takes its land neighbours' majority owner.
    slivers = []
    for i in range(grid.size):
        if water[i] != OCEAN:
            continue
        m, _ = mean_std(stats_all[i])
        land_nb = [owner[j] for j in grid.neighbours(i) if water[j] == LAND]
        border = FOREIGN in land_nb and any(o >= 0 for o in land_nb)
        if m is not None and m > 0 and sea_share(i) < TIDAL_SEA_SHARE and (len(land_nb) >= 4 or border):
            slivers.append((i, Counter(land_nb).most_common(1)[0][0]))
    for i, o in slivers:
        owner[i], water[i] = o, LAND
    print(f"    {len(slivers)} sliver water hexes turned into land: {[i for i, _ in slivers]}")

    # --- WorldCover counts per hex (for the lagoon rule here and the land cover below) -------------------
    rows, legend = wc["rows"], {ch: int(code) for ch, code in wc["legend"].items()}
    west, north, res = wc["west"], wc["north"], wc["res"]
    ncols, nrows = wc["cols"], len(rows)
    lattice = hex_lattice(HEX_RADIUS_KM, COVER_STEP_KM)
    wc_cache: dict[int, Counter] = {}

    def wc_counts(i: int) -> Counter:
        if i not in wc_cache:
            cx, cy = grid.center(*grid.col_row(i))
            counts: Counter = Counter()
            for ox, oy in lattice:
                lon, lat = proj.inverse(cx + ox, cy + oy)
                c, r = math.floor((lon - west) * res), math.floor((north - lat) * res)
                if 0 <= c < ncols and 0 <= r < nrows:
                    counts[legend[rows[r][c]]] += 1
            wc_cache[i] = counts
        return wc_cache[i]

    lagoons = mark_lagoons(grid, owner, water, states, wc_counts)
    print(f"    {len(lagoons)} coastal lagoon hexes turned into water (cell, state, % water): {lagoons}")
    forced = force_small_land(grid, owner, water, states, [sh.rings for sh in st_shapes])
    forced_cells = {i for i, _, _ in forced}
    print(f"    {len(forced)} hexes forced to land for small states/UTs and islands (cell, state, km²): {forced}")

    # --- districts for Indian cells (kept as "county" in the data) ---------------------------------
    county = [-1] * grid.size
    county_samples: list[list[int]] = [[] for _ in range(grid.size)]
    # A district split by state (india_boundaries.SPLIT_BY_STATE) has one record per state with the same outline:
    # a point goes to the record of the state whose polygon holds it.
    split_part = {(c["split_of"], c["state_code"]): k for k, c in enumerate(counties) if c.get("split_of")}

    def locate_county(x: float, y: float) -> int:
        k = county_idx.locate(x, y)
        if k >= 0 and counties[k].get("split_of"):
            s = state_idx.locate(x, y)
            k = split_part.get((counties[k]["split_of"], states[s]["code"]), k) if s >= 0 else k
        return k

    for i in range(grid.size):
        if owner[i] >= 0:
            cx, cy = grid.center(*grid.col_row(i))
            county_samples[i] = [locate_county(cx + dx, cy + dy) for dx, dy in offsets]
    # Hexes whose seven points all miss the county polygons (e.g. reclaimed slivers) borrow the most
    # common county of their same-state neighbours for the centre sample.
    borrowed = 0
    for i in range(grid.size):
        smp = county_samples[i]
        if smp and max(smp) < 0:
            nb = [k for j in grid.neighbours(i) if owner[j] == owner[i] for k in county_samples[j] if k >= 0]
            if nb:
                smp[0] = Counter(nb).most_common(1)[0][0]
                borrowed += 1
    # The hex's county must lie in its owner state (majority ownership can differ from the centre point):
    # the centre if it does, else the most common in-state sample, else any sample. county_samples keep
    # every point, so lenses still area-weight across state lines.
    county_state = [c["state_code"] for c in counties]
    off_state = 0
    for i, smp in enumerate(county_samples):
        valid = [k for k in smp if k >= 0]
        if not valid:
            continue
        same = [k for k in valid if county_state[k] == states[owner[i]]["code"]]
        pool = same or valid
        county[i] = smp[0] if smp[0] in pool else Counter(pool).most_common(1)[0][0]
        off_state += not same
    # A hex none of whose points hits a district (a forced island hex, mostly sea) takes the nearest district of its
    # own state, by the centroid of the district's largest part.
    centres = [ring_centroid(max(shape(c["rings"]).rings, key=ring_area_km2)) for c in counties]
    nearest = []
    for i in range(grid.size):
        if owner[i] >= 0 and county[i] < 0:
            cx, cy = grid.center(*grid.col_row(i))
            pool = [k for k in range(len(counties)) if county_state[k] == states[owner[i]]["code"]]
            if pool:
                county[i] = min(pool, key=lambda k: math.dist(centres[k], (cx, cy)))
                county_samples[i][0] = county[i]
                nearest.append((i, counties[county[i]]["name"]))
    print(f"    {borrowed} Indian hexes borrowed a neighbour's county; {off_state} have no county in their own state; "
          f"{len(nearest)} took their state's nearest district: {nearest}")
    given, homeless = give_districts_a_hex(county, county_samples, owner, [c["state_code"] for c in counties],
                                           [s["code"] for s in states])
    print(f"    {len(given)} districts with no hex of their own took the hex they cover most: "
          f"{[(counties[k]['name'], i) for k, i in given]}; {len(homeless)} still have none (enclaves inside "
          f"another state's hexes, or no sample point): {[counties[k]['name'] for k in homeless]}")

    # --- elevation, water depth classes and relief -------------------------------------------------
    elev = [0] * grid.size
    relief = [FLAT] * grid.size
    elev_max = [0] * grid.size  # highest land sample (m): snow on high ranges whose mean is held down by valleys
    valley_floor = 0
    no_elev = 0
    for i in range(grid.size):
        if water[i] == LAND:
            m, sd = mean_std(stats_land[i])
            if m is None:
                m, sd = mean_std(stats_all[i])
                m = None if m is None else max(m, 0.0)
            if m is None:
                no_elev += 1
                elev[i] = elev_max[i] = None
                continue  # height unknown, drawn flat
            elev[i] = max(round(m), 0) if i in forced_cells else round(m)  # a forced island is mostly sea floor
            relief[i] = classify_relief(max(m, 0.0), sd)
            if relief[i] in (HILLS, MOUNTAINS) and is_valley_floor(samples_land[i]):
                relief[i] -= 1  # mostly flat lowland with a range at one edge (the plain at the Himalayan foothills)
                valley_floor += 1
            if samples_land[i]:
                elev_max[i] = max(0, round(max(samples_land[i])))
        else:
            m, _ = mean_std(stats_all[i])
            if m is None:
                no_elev += 1
                elev[i] = None  # outside the elevation window: depth unknown
            elif water[i] != LAKE and below_sea[i]:
                elev[i] = round(below_sum[i] / below_sea[i])  # sea: mean depth of the samples under water
            else:
                elev[i] = min(round(m), 0)
            if water[i] == OCEAN:
                near_land = any(water[j] == LAND for j in grid.neighbours(i))
                water[i] = COAST if near_land or (elev[i] is not None and elev[i] > COAST_DEPTH_M) else OCEAN
    print(f"    {no_elev} hexes without elevation samples; {valley_floor} valley-floor hexes eased one relief class")

    # --- land cover from WorldCover (plain lon/lat grid, so proj.inverse gives the cell directly) ------
    cover = [0] * grid.size
    pct = {k: [0] * grid.size if codes else None for k, codes in PCT.items()}  # no codes: not measured
    no_cover = 0
    for i in range(grid.size):
        if owner[i] < 0:
            continue
        counts = wc_counts(i)
        land = sum(n for code, n in counts.items() if code not in NO_COVER)
        if not land:
            no_cover += 1
            cover[i] = None
            for k, codes in PCT.items():
                if codes:
                    pct[k][i] = None
            continue
        cover[i] = dominant_cover(counts, land, elev[i] or 0)
        for k, codes in PCT.items():
            if not codes:
                continue
            pct[k][i] = round(100 * sum(counts[c] for c in codes) / land)
    print(f"    {len(lattice)} WorldCover points per hex; {no_cover} Indian hexes without land-cover samples")

    # --- rivers ----------------------------------------------------------------------------------
    # Lake centerlines are kept only where they cross land hexes (reservoirs narrower than half a hex,
    # e.g. the Indira Sagar or Nagarjuna Sagar reservoirs), so rivers don't stop in the middle of land; over water hexes they go.
    def on_land(pt):
        c = grid.cell_at(*pt)
        return c >= 0 and water[c] == LAND

    by_river: dict[tuple, list] = {}
    for r in ne["rivers"]:
        if r["rank"] > 8:
            continue
        line = [proj(lon, lat) for lon, lat in r["line"]]
        if (r.get("featurecla") or "").startswith("Lake Centerline"):
            parts = [run for p in clip_polyline(line, width, height) for run in land_runs(p, on_land)]
        else:
            parts = clip_polyline(line, width, height)
        by_river.setdefault((r["name"], r["rank"]), []).extend(parts)
    rivers = []
    for (name, rank), parts in by_river.items():
        for piece in join_lines(parts):
            if sum(math.dist(a, b) for a, b in zip(piece, piece[1:])) < 1.0:
                continue  # a corner clipped down to nothing
            pts = simplify(piece, 4.0)
            if len(pts) >= 2:
                rivers.append({"name": name, "rank": rank, "pts": [round(v, 1) for p in pts for v in p]})

    cover_table = [{"id": 0, "key": "none", "name": "None", "rule": "Water, foreign land, or no WorldCover land points."}] + [
        {"id": cid, "key": key, "name": name, "color": color, "worldcover": codes, "rule": rule}
        for cid, key, name, color, codes, rule in COVER
    ]
    tables = {
        "water": WATER_TABLE,
        "relief": RELIEF_TABLE,
        "cover": cover_table,
        "notes": {"water": WATER_NOTE, "relief": RELIEF_NOTE, "cover": COVER_NOTE.replace("{points}", str(len(lattice)))},
    }
    states_out = [{"code": s["code"], "abbr": s["abbr"], "name": official_names.state_name(s["code"], s["name"]), "type": s["type"]} for s in states]
    write_web(
        "world.json",
        {
            "version": 2,
            "grid": grid.to_dict(),
            "width": round(width, 1),
            "height": round(height, 1),
            "margin": MARGIN_KM,
            "projection": {**proj.to_dict(), "albers": ALBERS_INDIA},
            "owner": owner,
            "county": county,
            "elev": elev,
            "elev_max": elev_max,
            "water": water,
            "relief": relief,
            "cover": cover,
            "pct": pct,
            "tables": tables,
            "states": states_out,
            "counties": [{"code": c["code"], "name": official_names.district_name(c["state_code"], c["name"]), "state": c["state_code"]} for c in counties],
            "rivers": rivers,
        },
    )
    save_interim(
        "_world",
        {
            "grid": grid.to_dict(),
            "projection": proj.to_dict(),
            "owner": owner,
            "county": county,
            "county_samples": county_samples,
            "states": [s["code"] for s in states],
            "counties": [c["code"] for c in counties],
            "water": water,
            "cover": cover,
            "pct": pct,
        },
    )


def check(web_dir: Path) -> list[tuple[str, str]]:
    """The boundary rule (TODO.md Phase 0): India's official boundary must be on the map, so every one of
    BOUNDARY_POINTS (Gilgit, Aksai Chin, Tawang, …) must fall on Indian land hexes (owner >= 0). Also checks every state/UT has at least one hex."""
    path = Path(web_dir) / "world.json"
    if not path.exists():
        return [("NOTE", "world.json missing; boundary rule not checked")]
    w = json.loads(path.read_text())
    pj = w.get("projection")
    if not isinstance(pj, dict) or not isinstance(pj.get("albers"), dict):
        return [("FAIL", "boundary rule: world.json has no projection with albers parameters")]
    if pj["albers"] != ALBERS_INDIA:
        return [("FAIL", f"boundary rule: world.json albers {pj['albers']} is not ALBERS_INDIA {ALBERS_INDIA}")]
    proj = MapProjection(pj["min_x"], pj["max_y"], pj["margin"])
    grid = HexGrid(**w["grid"])
    owner, states = w["owner"], w["states"]
    out, bad = [], []
    for name, (lon, lat) in BOUNDARY_POINTS.items():
        i = grid.cell_at(*proj(lon, lat))
        o = owner[i] if i >= 0 else None
        if o is None or o < 0:
            bad.append(f"{name} ({lon}E, {lat}N) is on {'no hex' if o is None else 'foreign land' if o == FOREIGN else 'water'}")
        else:
            out.append(f"{name} → {states[o]['name']}")
    if bad:
        out = [("FAIL", "boundary rule: " + "; ".join(bad) + ". The map must show India's official boundary.")]
    else:
        out = [("PASS", "boundary rule: " + ", ".join(out))]
    counts = Counter(o for o in owner if o >= 0)
    empty = [s["name"] for k, s in enumerate(states) if not counts[k]]
    if empty:
        out.append(("FAIL", f"states/UTs without a hex: {', '.join(empty)}"))
    else:
        smallest = ", ".join(f"{states[k]['abbr']} {n}" for k, n in sorted(counts.items(), key=lambda kv: kv[1])[:4])
        out.append(("PASS", f"all {len(states)} states/UTs have hexes ({sum(counts.values())} Indian land hexes; "
                    f"smallest: {smallest})"))
    return out
