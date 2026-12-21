"""Lenses = per-hex map overlays, built from the district columns of counties.json, land cover and hazard events.

Each Indian hex is sampled at 7 points (see world.py). A district's 2011 population is spread over the hexes in
proportion to how many of all its sample points fall in each hex, so every district's people are counted exactly once.
A small district that no sample point hits (Mahe, Yanam, parts of Delhi …) is added in full to its representative
hex (counties.json `cell`). Density = people ÷ the hex's land area; every other district lens is the mean of the
districts in the hex, weighted by those people. The religion lens (largest religion) sums each religion's people
over the hex's district parts. Land lenses come straight from the hex's land-cover shares (ESA WorldCover). Hazard
lenses count events near the hex centre (cyclone tracks from IBTrACS, earthquakes from USGS) or, for floods,
carry a district index.
"""

from __future__ import annotations

import json
import math
from collections import Counter

from ..core.geo import MapProjection
from ..core.hexgrid import HexGrid
from ..core.paths import WEB_DATA
from ..core.store import load_interim, write_web
from .counties import RELIGION_IDS, RELIGIONS

REQUIRES = ["_world", "counties.json", "ibtracs_ni", "usgs_earthquakes"]
PRODUCES = ["lenses.json"]

GROUPS = [
    {"id": "people", "name": "People"},
    {"id": "knowledge", "name": "Knowledge"},
    {"id": "faith", "name": "Religion"},
    {"id": "health", "name": "Health"},
    {"id": "homes", "name": "Homes"},
    {"id": "land", "name": "Land"},
    {"id": "hazards", "name": "Hazards"},
]

HAZARD_KM = 100  # an event counts for a hex when it passes within this distance of the hex centre


def nice(v: float, up: bool) -> float:
    """v rounded outward (up or down) to 2 significant digits."""
    if v == 0:
        return 0
    mag = 10 ** (math.floor(math.log10(abs(v))) - 1)
    return round((math.ceil if up else math.floor)(v / mag) * mag, 10)


def percentile_domain(values: list, log: bool) -> list[float] | None:
    """[2nd, 98th] percentile of the non-null hex values, rounded outward; positive values only on a log scale.
    Never of zero width: a lens with one value v everywhere gets [v, v + |v|] (or [0, 1])."""
    vals = sorted(v for v in values if v is not None and (v > 0 or not log))
    if not vals:
        return None
    lo, hi = vals[int(0.02 * (len(vals) - 1))], vals[int(0.98 * (len(vals) - 1))]
    lo, hi = nice(lo, False), nice(hi, True)
    if hi <= lo:
        hi = nice(vals[-1], True)
    return [lo, hi if hi > lo else lo + (abs(lo) or 1)]


DOMAIN_NOTE = " Colours span the 2nd–98th percentile of hexes; values beyond are drawn at the end colours."
HAZARD_DOMAIN_NOTE = (" Colours run from 0 to the 98th percentile of hexes; higher counts are drawn at the end "
                      "colour.")
SPREAD = (" A hex covering several districts shows the mean of their values, weighted by their 2011 population in "
          "the hex."
          " Gilgit-Baltistan and Pakistan-occupied Kashmir have no data: the Census and NFHS could not count there.")
APPROX = (" Districts whose borders changed since 2011 carry figures apportioned from their 2011 district(s) (≈, "
          "see the district panel).")
CENSUS_NOTE = "Census 2011, the newest census: these are 2011 figures."
HL_NOTE = "Houselisting Census of 2010 (part of Census 2011): 2010 figures, not today's."
NFHS_NOTE = ("NFHS-5 survey of 2019–21: a sample estimate with sampling error; districts made after 2017 show their "
             "parent district's figure.")
FAITH_NOTE = ("Religion stated to the census enumerator on 1 March 2011: self-reported census data, not a measure of "
              "practice or belief.")

# Hex lenses from district columns of counties.json: id → (column, metadata). Order = the picker's order.
_PCT = {"format": "pct", "scale": "linear"}
DISTRICT_LENSES: dict[str, tuple[str, dict]] = {
    "decadal_growth": ("decadal_growth", {
        "group": "people", "name": "Growth 2001–11", "icon": "l-growth", "emoji": "📈", "unit": "population change",
        "format": "signed", "scale": "linear", "higher_is": "neutral", "source": "census2011_a02", "note": CENSUS_NOTE,
        "ramp": ["#0b1f24", "#12403f", "#1d6b5e", "#3a9483", "#7cc2a8", "#d8f0e1"],
        "description": "Population change between the 2001 and 2011 censuses, both counted on the 2011 district's "
        "borders (Census table A-02). A few districts shrank (Nagaland, where the 2001 count was later judged "
        "inflated; the Nicobars after the 2004 tsunami): they are drawn at the darkest colour." + SPREAD + APPROX}),
    "urban": ("urban", {
        "group": "people", "name": "Urban share", "icon": "l-developed", "emoji": "🏙️", "unit": "of people in towns",
        **_PCT, "higher_is": "neutral", "source": "census2011_pca", "note": CENSUS_NOTE,
        "ramp": ["#121218", "#2c2c3c", "#4b4b66", "#727294", "#a3a3c2", "#e2e2f0"],
        "description": "Share of people living in statutory and census towns, 2011 (Census PCA)." + SPREAD + APPROX}),
    "sex_ratio": ("sex_ratio", {
        "group": "people", "name": "Sex ratio", "icon": "l-sex-ratio", "emoji": "⚖️",
        "unit": "females per 1,000 males", "format": "int", "scale": "linear", "higher_is": "neutral",
        "source": "census2011_pca", "note": CENSUS_NOTE,
        "ramp": ["#2a1a4a", "#4f3c86", "#7d6bb5", "#b3a4d6", "#e2d7ee", "#fdf3e7"],
        "description": "Females per 1,000 males, all ages, 2011 (Census PCA). NFHS-5 (2019–21) measures it again by "
        "survey; the district panel's source line names the census figure used here." + SPREAD + APPROX}),
    "sc": ("sc", {
        "group": "people", "name": "Scheduled Castes", "icon": "l-sc", "emoji": "👥", "unit": "of people",
        **_PCT, "higher_is": "neutral", "source": "census2011_pca", "note": CENSUS_NOTE,
        "ramp": ["#0b0405", "#382a54", "#395d9c", "#3497a9", "#60ceac", "#def5e5"],
        "description": "Scheduled Castes share of people, 2011 (Census PCA). Scheduled status is defined by "
        "presidential orders, state by state." + SPREAD + APPROX}),
    "st": ("st", {
        "group": "people", "name": "Scheduled Tribes", "icon": "l-st", "emoji": "👥", "unit": "of people",
        **_PCT, "higher_is": "neutral", "source": "census2011_pca", "note": CENSUS_NOTE,
        "ramp": ["#0d1a12", "#1f3d2a", "#3b6340", "#6b8a4e", "#a9b46a", "#ece2a6"],
        "description": "Scheduled Tribes share of people, 2011 (Census PCA). Scheduled status is defined by "
        "presidential orders, state by state." + SPREAD + APPROX}),
    "literacy": ("literacy", {
        "group": "knowledge", "name": "Literacy", "icon": "l-literacy", "emoji": "📖", "unit": "of people aged 7+",
        **_PCT, "higher_is": "good", "source": "census2011_pca", "note": CENSUS_NOTE,
        "ramp": ["#08203e", "#0f4c81", "#2a7fc1", "#5fa8e0", "#a6d1f2", "#eaf5ff"],
        "description": "Literates among people aged 7 and over, 2011: people who can both read and write with "
        "understanding in any language (Census PCA: P_LIT ÷ (TOT_P − P_06))." + SPREAD + APPROX}),
    **{key: (key, {
        "group": "faith", "name": RELIGIONS[key][1], "icon": "l-faith", "emoji": emoji, "unit": "of people", **_PCT,
        "higher_is": "neutral", "source": "census2011_c01", "note": FAITH_NOTE,
        "ramp": ["#1a1033", "#3d2466", "#6b3d8f", "#a5649c", "#d99a8f", "#f7dca0"],
        "description": f"Share of people who gave their religion as {RELIGIONS[key][1]}, 2011 (Census table C-01)."
        + SPREAD + APPROX}) for key, emoji in (("hindu", "🕉️"), ("muslim", "☪️"), ("christian", "✝️"),
                                              ("sikh", "🪯"), ("buddhist", "☸️"))},
    "stunting": ("stunting", {
        "group": "health", "name": "Stunting", "icon": "l-stunting", "emoji": "📏", "unit": "of children under 5",
        **_PCT, "higher_is": "bad", "source": "nfhs5_districts", "note": NFHS_NOTE,
        "ramp": ["#fbe6c5", "#f5ba98", "#ee8a82", "#dc7176", "#a8577e", "#5e3c63"],
        "description": "Children under 5 who are stunted: height for age more than 2 standard deviations below the "
        "WHO reference median (NFHS-5 district fact sheets, 2019–21)." + SPREAD}),
    "institutional_births": ("institutional_births", {
        "group": "health", "name": "Institutional births", "icon": "l-births", "emoji": "🏥", "unit": "of births",
        **_PCT, "higher_is": "good", "source": "nfhs5_districts", "note": NFHS_NOTE,
        "ramp": ["#3b0a1e", "#7a1f3d", "#b9534f", "#e3a35c", "#c9d97a", "#7ecf8e"],
        "description": "Births in the 5 years before the survey that took place in a health facility, public or "
        "private (NFHS-5 district fact sheets, 2019–21)." + SPREAD}),
    "mpi_poor": ("mpi_poor", {
        "group": "homes", "name": "Poverty (MPI)", "icon": "l-poverty", "emoji": "🥣", "unit": "of people",
        **_PCT, "higher_is": "bad", "source": "niti_mpi",
        "note": "NITI Aayog's index from the NFHS-5 survey of 2019–21: a sample estimate, and not an income measure. "
        "Districts made after the survey show their parent district's figure.",
        "ramp": ["#0d0a1f", "#3b1a4f", "#7a2a5e", "#bd4a55", "#ea8b52", "#fbe3a0"],
        "description": "People who are multidimensionally poor: their household is deprived in at least a third of 12 "
        "weighted indicators of health, education and living standards (NITI Aayog, National Multidimensional Poverty "
        "Index: A Progress Review 2023)." + SPREAD}),
    "clean_fuel": ("clean_fuel", {
        "group": "homes", "name": "Clean cooking fuel", "icon": "l-clean-fuel", "emoji": "🔥", "unit": "of households",
        **_PCT, "higher_is": "good", "source": "nfhs5_districts", "note": NFHS_NOTE,
        "ramp": ["#2b0b1e", "#5e1742", "#93275f", "#c84f7c", "#ea8fa8", "#fbd9e1"],
        "description": "Households cooking mainly with electricity, LPG/natural gas or biogas (NFHS-5 district fact "
        "sheets, 2019–21)." + SPREAD}),
    "sanitation": ("sanitation", {
        "group": "homes", "name": "Improved sanitation", "icon": "l-sanitation", "emoji": "🚽", "unit": "of people",
        **_PCT, "higher_is": "good", "source": "nfhs5_districts", "note": NFHS_NOTE,
        "ramp": ["#0b2a2e", "#165a5c", "#2f8f83", "#7cc29a", "#d4ecb0", "#ffffe0"],
        "description": "People in households using an improved sanitation facility, own or shared (NFHS-5 district "
        "fact sheets, 2019–21). Compare 'Latrine at home', the 2011 census measure." + SPREAD}),
    "electricity": ("electricity", {
        "group": "homes", "name": "Electricity", "icon": "l-electricity", "emoji": "💡", "unit": "of households",
        **_PCT, "higher_is": "good", "source": "census2011_hl", "note": HL_NOTE,
        "ramp": ["#14161f", "#2e2a4a", "#5b3466", "#93405f", "#cf6a4a", "#f4b860"],
        "description": "Households whose main source of lighting is electricity, 2010 (Census houselisting table "
        "HL-07). Nearly every village has been connected since; NFHS-5 (2019–21) puts it at 97% of people."
        + SPREAD + APPROX}),
    "tap_water": ("tap_water", {
        "group": "homes", "name": "Tap water", "icon": "l-tap-water", "emoji": "🚰", "unit": "of households",
        **_PCT, "higher_is": "good", "source": "census2011_hl", "note": HL_NOTE,
        "ramp": ["#08203e", "#0f4c81", "#2a7fc1", "#5fa8e0", "#a6d1f2", "#eaf5ff"],
        "description": "Households whose main source of drinking water is tap water, from a treated source or not, "
        "2010 (Census houselisting table HL-06)." + SPREAD + APPROX}),
    "latrine": ("latrine", {
        "group": "homes", "name": "Latrine at home", "icon": "l-latrine", "emoji": "🚻", "unit": "of households",
        **_PCT, "higher_is": "good", "source": "census2011_hl", "note": HL_NOTE,
        "ramp": ["#1c1a05", "#45410f", "#76701d", "#a8a033", "#d4ce62", "#f8f6c4"],
        "description": "Households with a latrine within the premises, 2010 (Census houselisting table HL-08)."
        + SPREAD + APPROX}),
    "banking": ("banking", {
        "group": "homes", "name": "Banking", "icon": "l-banking", "emoji": "🏦", "unit": "of households",
        **_PCT, "higher_is": "good", "source": "census2011_hl", "note": HL_NOTE,
        "ramp": ["#3a1c0b", "#7a4413", "#b8781f", "#e3b23c", "#f6e27f", "#fffbe0"],
        "description": "Households availing banking services, 2010 (Census houselisting table HL-12)."
        + SPREAD + APPROX}),
    "phone": ("phone", {
        "group": "homes", "name": "Phone", "icon": "l-phone", "emoji": "📱", "unit": "of households",
        **_PCT, "higher_is": "good", "source": "census2011_hl", "note": HL_NOTE,
        "ramp": ["#1a0a2e", "#3f1d6b", "#6a3fa0", "#9a72c9", "#c9a9e6", "#f3e8ff"],
        "description": "Households with a telephone or mobile phone, 2010 (Census houselisting table HL-12)."
        + SPREAD + APPROX}),
    "two_wheeler": ("two_wheeler", {
        "group": "homes", "name": "Two-wheeler", "icon": "l-two-wheeler", "emoji": "🛵", "unit": "of households",
        **_PCT, "higher_is": "neutral", "source": "census2011_hl", "note": HL_NOTE,
        "ramp": ["#00224e", "#35456c", "#666970", "#948e77", "#c8b866", "#fee838"],
        "description": "Households with a scooter, motorcycle or moped, 2010 (Census houselisting table HL-12)."
        + SPREAD + APPROX}),
    "no_assets": ("no_assets", {
        "group": "homes", "name": "No assets", "icon": "l-no-assets", "emoji": "🥣", "unit": "of households",
        **_PCT, "higher_is": "bad", "source": "census2011_hl", "note": HL_NOTE,
        "ramp": ["#03051a", "#4c1d4b", "#a11a5b", "#e83f3f", "#f69c73", "#faebdd"],
        "description": "Households with none of the listed assets (radio, television, computer, telephone, bicycle, "
        "two-wheeler, car), 2010 (Census houselisting table HL-12). See 'Poverty (MPI)' for a newer "
        "and broader measure." + SPREAD + APPROX}),
}

# Hazards measured per district (the other hazard lenses count events around each hex). Drawn after the land lenses.
HAZARD_SPREAD = SPREAD.replace("the Census and NFHS could not count there", "the sources do not cover them")
DISTRICT_HAZARDS: dict[str, tuple[str, dict]] = {
    "floods": ("flood_severity", {
        "group": "hazards", "name": "Flood severity", "icon": "l-floods", "emoji": "🌊", "unit": "index",
        "format": "float", "scale": "linear", "higher_is": "bad", "source": "flood_severity",
        "note": "A relative index of recorded floods, not a forecast; records depend on reporting. Data licensed for "
        "non-commercial use only (CC BY-NC 4.0).",
        "ramp": ["#e8f1f2", "#b7d5de", "#7fb0c8", "#4a83ad", "#27568a", "#122c5a"],
        "description": "District Flood Severity Index: floods recorded by the India Meteorological Department, "
        "1967–2023, combining deaths, injuries, area flooded, duration and people (Saharia et al. 2025, India Flood "
        "Inventory). Twelve districts whose name another state also has (Aurangabad, Balrampur, Bilaspur, Hamirpur, "
        "Pratapgarh, Raigarh) have no value: the source gives two conflicting ones." + HAZARD_SPREAD}),
}

RELIGION_COLORS = {"hindu": "#e3a23c", "muslim": "#3f9e6e", "christian": "#4f7cc0", "sikh": "#c8643b",
                   "buddhist": "#8a5bb5", "jain": "#d6c35b", "other_religions": "#9a9aa8"}

# Land lenses from the world builder's per-hex land-cover shares (ESA WorldCover), 0..100 → 0..1.
LAND_LENSES = {
    "forest": (["forest"], {
        "name": "Forest", "icon": "l-forest", "emoji": "🌲",
        "ramp": ["#0b1f0f", "#14401c", "#1f6b2b", "#3a9443", "#7fc07a", "#d5efcd"],
        "description": "Share of the hex's land under tree cover (ESA WorldCover 2021 class 10). Mangroves (class 95) "
        "are not counted: the Sundarbans count as wetland."}),
    "farmland": (["crop"], {  # WorldCover has no pasture class: `pasture` is null
        "name": "Farmland", "icon": "l-farmland", "emoji": "🚜",
        "ramp": ["#141d05", "#2f4510", "#557019", "#84a02a", "#b8cf55", "#eef7b8"],
        "description": "Share of the hex's land in cropland (ESA WorldCover 2021 class 40)."}),
    "developed": (["developed"], {
        "name": "Built-up", "icon": "l-developed", "emoji": "🏙️",
        "ramp": ["#121218", "#2c2c3c", "#4b4b66", "#727294", "#a3a3c2", "#e2e2f0"],
        "description": "Share of the hex's land that is built up: buildings, roads and other man-made surfaces "
        "(ESA WorldCover 2021 class 50)."}),
}
LAND_NOTE = "Satellite land cover of 2021 at 10 m, summarised per hex: a 10 m pixel can mix several covers."


def spread_population(world: dict, pops: list, cells: list) -> tuple[list, list]:
    """(people per hex, [(district index, people) parts] per hex) from the 7-point hex samples.

    `pops`: district population (or None), `cells`: the district's representative hex (counties.json `cell`), where
    a district that no sample hits is placed whole."""
    samples = world["county_samples"]
    total_hits = Counter(k for s in samples for k in s if k >= 0)
    extra: dict[int, list[int]] = {}
    for k, p in enumerate(pops):
        if p is not None and not total_hits[k] and cells[k] is not None:
            extra.setdefault(cells[k], []).append(k)
    people = [None] * len(samples)
    weights: list[list[tuple[int, float]]] = [[] for _ in samples]
    for i, s in enumerate(samples):
        parts = [(k, pops[k] * hits / total_hits[k]) for k, hits in Counter(x for x in s if x >= 0).items()
                 if pops[k] is not None]
        parts += [(k, pops[k]) for k in extra.get(i, [])]
        weights[i] = parts
        if parts:
            people[i] = sum(p for _, p in parts)
    return people, weights


def spread_mean(weights, vals: list, digits: int) -> list:
    """Population-weighted mean of the district values over each hex's parts (None where no part has a value)."""
    out = [None] * len(weights)
    for i, parts in enumerate(weights):
        have = [(vals[k], p) for k, p in parts if vals[k] is not None]
        wsum = sum(p for _, p in have)
        if wsum:
            out[i] = round(sum(v * p for v, p in have) / wsum, digits)
    return out


def largest_religion(weights, shares: dict[str, list], pops: list) -> list:
    """Index into RELIGION_IDS of the religion with most people over each hex's district parts; None if no data."""
    out = []
    for parts in weights:
        tot = Counter()
        for k, p in parts:
            for rid in RELIGION_IDS:
                s = shares[rid][k]
                if s is not None:
                    tot[rid] += s * p
        best = max(RELIGION_IDS, key=lambda r: tot[r]) if tot else None
        out.append(RELIGION_IDS.index(best) if best and tot[best] > 0 else None)
    return out


def _seg_dist(px, py, ax, ay, bx, by) -> float:
    dx, dy = bx - ax, by - ay
    L = dx * dx + dy * dy
    t = 0.0 if L == 0 else max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / L))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def cyclone_counts(grid: HexGrid, proj: MapProjection, owner: list, storms: list[dict], min_kt: float,
                   radius_km: float = HAZARD_KM) -> list:
    """Per land hex: the number of storms whose track, while at least `min_kt`, passed within radius_km of its
    centre. Track points are 3-hourly; the track between two points is a straight line on the map."""
    centres = {i: grid.center(*grid.col_row(i)) for i, o in enumerate(owner) if o >= 0}
    counts = Counter()
    for s in storms:
        pts = [(proj(lon, lat), w) for lon, lat, w in s["points"]]
        segs = [(a, b) for (a, wa), (b, wb) in zip(pts, pts[1:]) if wa >= min_kt and wb >= min_kt]
        segs += [(a, a) for (a, wa) in pts if wa >= min_kt]  # a single strong point counts too
        hit = set()
        for (ax, ay), (bx, by) in segs:
            x0, x1 = min(ax, bx) - radius_km, max(ax, bx) + radius_km
            y0, y1 = min(ay, by) - radius_km, max(ay, by) + radius_km
            for i, (cx, cy) in centres.items():
                if i in hit or not (x0 <= cx <= x1 and y0 <= cy <= y1):
                    continue
                if _seg_dist(cx, cy, ax, ay, bx, by) <= radius_km:
                    hit.add(i)
        counts.update(hit)
    return [counts[i] if o >= 0 else None for i, o in enumerate(owner)]


def quake_counts(grid: HexGrid, proj: MapProjection, owner: list, quakes: list[dict],
                 radius_km: float = HAZARD_KM) -> list:
    """Per land hex: the number of earthquakes whose epicentre lies within radius_km of its centre."""
    centres = [(i, grid.center(*grid.col_row(i))) for i, o in enumerate(owner) if o >= 0]
    counts = Counter()
    for q in quakes:
        qx, qy = proj(q["lon"], q["lat"])
        for i, (cx, cy) in centres:
            if abs(cx - qx) <= radius_km and abs(cy - qy) <= radius_km and math.hypot(cx - qx, cy - qy) <= radius_km:
                counts[i] += 1
    return [counts[i] if o >= 0 else None for i, o in enumerate(owner)]


def build() -> None:
    world = load_interim("_world")
    doc = json.loads((WEB_DATA / "counties.json").read_text())
    cols = doc["columns"]
    rows = [dict(zip(cols, r)) for r in doc["rows"]]
    if [r["code"] for r in rows] != world["counties"]:
        raise ValueError("counties.json rows are not in world.json county order: rebuild counties")
    proj = MapProjection(**world["projection"])
    grid = HexGrid(**world["grid"])
    owner = world["owner"]
    samples = world["county_samples"]
    hex_area = 1.5 * math.sqrt(3) * grid.radius ** 2

    pops = [r["population"] for r in rows]
    people, weights = spread_population(world, pops, [r["cell"] for r in rows])
    density = [None] * grid.size
    for i, s in enumerate(samples):
        if people[i] is not None:
            land = sum(1 for x in s if x >= 0) or 1  # a hex whose samples all miss districts still counts its centre
            density[i] = round(people[i] / (hex_area * land / len(s)), 2)
    total = sum(p for p in pops if p is not None)
    on_hexes = sum(p for p in people if p)
    print(f"    population on hexes {on_hexes:,.0f} of {total:,.0f} ({on_hexes / total:.4%})")

    lenses = [{
        "id": "density", "group": "people", "name": "Population", "icon": "l-people", "emoji": "👥",
        "unit": "people / km²", "format": "int", "scale": "log", "higher_is": "neutral",
        "ramp": ["#1b1035", "#4b2377", "#9a3b8a", "#e0645e", "#f9b24a", "#fff3a8"],
        "source": "census2011_pca", "note": CENSUS_NOTE,
        "description": "People per km² of land, 2011. Each district's Census 2011 population is spread over its hexes "
        "in proportion to how much of the district each hex covers." + APPROX,
        "values": density,
    }]
    for lid, (col, meta) in DISTRICT_LENSES.items():
        vals = [r[col] for r in rows]
        values = spread_mean(weights, vals, 4 if meta["format"] in ("pct", "signed") else 0)
        if meta["format"] == "int":
            values = [None if v is None else int(v) for v in values]
        lenses.append({"id": lid, **meta, "values": values})
        if lid == "buddhist":  # the categorical lens sits right after the shares
            shares = {rid: [r[rid] for r in rows] for rid in RELIGION_IDS}
            cats = [{"id": rid, "name": RELIGIONS[rid][1], "color": RELIGION_COLORS[rid]} for rid in RELIGION_IDS]
            lenses.insert(len(lenses) - 5, {
                "id": "religion", "group": "faith", "name": "Largest religion", "icon": "l-faith-tradition",
                "emoji": "🛕", "unit": "religion with the most people", "format": "category", "scale": "linear",
                "higher_is": "neutral", "source": "census2011_c01", "note": FAITH_NOTE,
                "categories": cats, "ramp": [c["color"] for c in cats], "domain": [0, len(cats) - 1],
                "description": "The religion stated by the most people in 2011 (Census table C-01: Hindu, Muslim, "
                "Christian, Sikh, Buddhist, Jain, other religions and persuasions), summing each religion's people "
                "over the districts in the hex in proportion to how much of each district the hex covers. 'Largest' "
                "can be a plurality, not a majority; 'religion not stated' is never counted as the largest." + APPROX,
                "values": largest_religion(weights, shares, pops),
            })

    pct, cover = world.get("pct"), world.get("cover") or [1] * grid.size
    for lid, (keys, meta) in LAND_LENSES.items():
        values = [round(sum(pct[k][i] for k in keys if k in pct) / 100, 2) if owner[i] >= 0 and cover[i] else None
                  for i in range(grid.size)]
        lenses.append({"id": lid, "group": "land", **meta, "unit": "share of land", "format": "pct",
                       "scale": "linear", "higher_is": "neutral", "source": "worldcover", "note": LAND_NOTE,
                       "values": values})

    for lid, (col, meta) in DISTRICT_HAZARDS.items():
        lenses.append({"id": lid, **meta, "values": spread_mean(weights, [r[col] for r in rows], 1)})

    ib = load_interim("ibtracs_ni")
    span = f"{ib['first_season']}–{ib['last_season']}"
    lenses.append({
        "id": "cyclones", "group": "hazards", "name": "Cyclones", "icon": "l-cyclones", "emoji": "🌀",
        "unit": f"storms within {HAZARD_KM} km, {span}", "format": "int", "scale": "linear", "higher_is": "bad",
        "ramp": ["#14161f", "#1f3350", "#2c5d84", "#4f93b8", "#93c8dd", "#e4f5fb"],
        "source": "ibtracs_ni",
        "note": "Counts storm tracks passing near, not damage: a storm can do harm far from its track (rain, surge).",
        "description": f"Tropical cyclones of the Bay of Bengal and Arabian Sea, {span}, whose centre passed within "
        f"{HAZARD_KM} km of the hex centre while IMD rated its winds at least a cyclonic storm ({ib['cyclonic_kt']} knots, "
        "3-minute mean). Each storm counts once per hex. Source: IBTrACS v04r01 (NOAA NCEI) with the India "
        "Meteorological Department's best tracks.",
        "values": cyclone_counts(grid, proj, owner, ib["storms"], ib["cyclonic_kt"]),
    })
    us = load_interim("usgs_earthquakes")
    lenses.append({
        "id": "earthquakes", "group": "hazards", "name": "Earthquakes", "icon": "l-earthquakes", "emoji": "🌋",
        "unit": f"M{us['min_mag']:g}+ quakes within {HAZARD_KM} km, {us['start'][:4]}–{us['end'][:4]}",
        "format": "int", "scale": "linear", "higher_is": "bad",
        "ramp": ["#1a1208", "#3d2a12", "#6e451c", "#a8692a", "#d9a05a", "#f6dcb0"],
        "source": "usgs_earthquakes",
        "note": "Past earthquakes, not the official seismic zone map (BIS IS 1893), which is not open data.",
        "description": f"Earthquakes of magnitude {us['min_mag']:g} or more, {us['start'][:4]}–{us['end'][:4]}, with "
        f"the epicentre within {HAZARD_KM} km of the hex centre (USGS ComCat). Deep earthquakes (the Hindu Kush, "
        "Myanmar) are counted like shallow ones.",
        "values": quake_counts(grid, proj, owner, us["quakes"]),
    })

    for lens in lenses:
        if "domain" in lens:  # fixed by the lens itself (categorical)
            continue
        lens["domain"] = percentile_domain(lens["values"], lens["scale"] == "log")
        if lens["format"] == "int" and lens["group"] == "hazards":
            # Counts start at a real zero and are whole numbers.
            lens["domain"] = [0, max(math.ceil(lens["domain"][1]), 1)]
            lens["description"] += HAZARD_DOMAIN_NOTE
        else:
            lens["description"] += DOMAIN_NOTE

    groups = [g for g in GROUPS if any(l["group"] == g["id"] for l in lenses)]
    write_web("lenses.json", {"vintage": "Census of India 2011 (houselisting 2010); NFHS-5 and MPI 2019–21; ESA WorldCover "
                                         f"2021; IBTrACS {span}; USGS ComCat", "groups": groups, "lenses": lenses})


EXPECTED = ["density", *DISTRICT_LENSES, "religion", *LAND_LENSES, *DISTRICT_HAZARDS, "cyclones", "earthquakes"]


def check(web_dir) -> list[tuple[str, str]]:
    """Every lens built, with a source and a caveat (note); the religion lens's categories; a coverage summary
    (pipeline.check validates the general shape)."""
    from pathlib import Path

    path = Path(web_dir) / "lenses.json"
    if not path.exists():
        return [("NOTE", "lenses.json missing (pipeline.check reports it)")]
    doc = json.loads(path.read_text())
    by_id = {l.get("id"): l for l in doc.get("lenses", []) if isinstance(l, dict)}
    out = []
    missing = [lid for lid in EXPECTED if lid not in by_id]
    if missing:  # a partial file (an old build, a test fixture): pipeline.check's contract checks still apply
        out.append(("NOTE", f"lenses not built: {missing}"))
    for lid, lens in by_id.items():
        if not lens.get("note"):
            out.append(("FAIL", f"lens {lid}: the legend caveat (note) is required"))
        if not lens.get("source"):
            out.append(("FAIL", f"lens {lid}: a source is required"))
    rel = by_id.get("religion")
    if rel:
        cats = rel.get("categories") or []
        if [c.get("id") for c in cats] != RELIGION_IDS:
            out.append(("FAIL", f"lens religion: categories must be {RELIGION_IDS}"))
        counts = Counter(v for v in rel.get("values") or [] if v is not None)
        out.append(("PASS", "lens religion: " + ", ".join(f"{cats[i]['id']} {c}" for i, c in counts.most_common()
                                                          if i < len(cats))))
    for lid in ("literacy", "decadal_growth", "stunting", "mpi_poor", "floods", "cyclones", "earthquakes"):
        nums = sorted(v for v in (by_id.get(lid) or {}).get("values") or [] if v is not None)
        if nums:
            out.append(("PASS", f"lens {lid}: {len(nums)} hexes, median {nums[len(nums) // 2]}, "
                                f"range {nums[0]}…{nums[-1]}"))
    return out
