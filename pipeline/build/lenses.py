"""Lenses = per-hex map overlays, built from the district columns of counties.json, land cover and hazard events.

Each Indian hex is sampled at 7 points (see world.py). A district's 2011 population is spread over the hexes in
proportion to how many of all its sample points fall in each hex, so every district's people are counted exactly once.
A small district that no sample point hits (Mahe, Yanam, parts of Delhi …) is added in full to its representative
hex (counties.json `cell`). Density = people ÷ the hex's land area; every other district lens is the mean of the
districts in the hex, weighted by those people. The religion lens (largest religion) sums each religion's people
over the hex's district parts. Land lenses come straight from the hex's land-cover shares (ESA WorldCover). Hazard
lenses count events near the hex centre (cyclone tracks from IBTrACS, earthquakes from USGS). The floods lens is in a
file of its own (floods.py), for its licence.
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
from .farming import KIND_IDS, KINDS, SHARE_COLUMNS
from .languages import COLORS as LANGUAGE_COLORS, SPARE as SPARE_COLORS, language_people, slug

REQUIRES = ["_world", "_census_districts", "census2011_c16", "counties.json", "cru_cl2", "cru_ts_rain", "ibtracs_ni",
            "usgs_earthquakes"]  # des_apy: through counties.json
PRODUCES = ["lenses.json"]

GROUPS = [
    {"id": "people", "name": "People"},
    {"id": "knowledge", "name": "Knowledge"},
    {"id": "faith", "name": "Religion"},
    {"id": "language", "name": "Language"},
    {"id": "health", "name": "Health"},
    {"id": "homes", "name": "Homes"},
    {"id": "farming", "name": "Farming"},
    {"id": "climate", "name": "Climate"},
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
COUNTED = (" A district made or changed since 2011 has the census's own count of the sub-districts that went into it; for 32 districts, "
           "where a sub-district was divided, it is an estimate (≈; the Almanac names them).")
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
        "understanding in any language (Census PCA)." + SPREAD + APPROX}),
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
        "description": "Children too short for their age, a sign of too little food or repeated illness over years. Measured in "
        "children under 5: height for age more than 2 standard deviations below the "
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
        "ramp": ["#fbe3a0", "#ea8b52", "#bd4a55", "#7a2a5e", "#3b1a4f", "#0d0a1f"],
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
        "ramp": ["#faebdd", "#f69c73", "#e83f3f", "#a11a5b", "#4c1d4b", "#03051a"],
        "description": "Households with none of the listed assets (radio, television, computer, telephone, bicycle, "
        "two-wheeler, car), 2010 (Census houselisting table HL-12). See 'Poverty (MPI)' for a newer "
        "and broader measure." + SPREAD + APPROX}),
}

CROP_NOTE = ("DES district crop statistics, newest full year 2017-18 to 2022-23 (mostly 2022-23): the area of the "
             "crops the district reports, not its sown area. Tea, coffee and rubber are not in them.")
CROP_SPREAD = (" A hex covering several districts shows the mean of their shares, weighted by how much of each "
               "district's land the hex covers. Delhi, Lakshadweep and a few city districts report no crops; a "
               "district the statistics do not list (made since) shows the district it was carved from.")
CROP_LENSES = {col: (kid, {
    "name": KINDS[kid][0], "emoji": emoji,
    "description": f"Share of the district's reported crop area sown to {KINDS[kid][0].lower()}{what}, summed over "
    "the kharif, rabi and other seasons of the year (land sown twice counts twice). Source: Directorate of Economics "
    "& Statistics, Ministry of Agriculture, district-wise crop statistics, as republished by India Data Portal."
    + CROP_SPREAD}) for col, (kid, emoji, what) in {
        SHARE_COLUMNS["rice"]: ("rice", "🌾", ""),
        SHARE_COLUMNS["wheat"]: ("wheat", "🌾", ""),
        SHARE_COLUMNS["millets"]: ("millets", "🌾", " (pearl millet, sorghum, finger millet and the small millets)"),
        SHARE_COLUMNS["pulses"]: ("pulses", "🫘", " (chickpea, pigeon pea, lentil, green and black gram and others)"),
        SHARE_COLUMNS["oilseeds"]: ("oilseeds", "🌻", " (groundnut, soybean, mustard, sesame, sunflower, castor and "
                                    "others; not coconut)"),
        SHARE_COLUMNS["cotton"]: ("cotton", "☁️", ""),
        SHARE_COLUMNS["sugarcane"]: ("sugarcane", "🎋", ""),
    }.items()}

# A hue for each crop, so that two crop maps side by side are not read on one scale.
CROP_RAMPS = {
    "rice": ["#0c1a10", "#17402a", "#24704a", "#4fa06d", "#9acb9c", "#e4f3dc"],
    "wheat": ["#1c1405", "#4a3408", "#80600f", "#b8912a", "#e3c566", "#fbf2c6"],
    "millets": ["#1c0d08", "#4d2413", "#874322", "#bd6e3c", "#e2aa7c", "#f8e4d0"],
    "pulses": ["#170f24", "#38234f", "#61407f", "#9068ac", "#c3a2d3", "#f0e2f5"],
    "oilseeds": ["#17180a", "#3a3d10", "#666a17", "#969a26", "#c8c95c", "#f5f4bd"],
    "cotton": ["#0c1420", "#1d3450", "#375c82", "#6489ad", "#a3bdd3", "#edf4f9"],
    "sugarcane": ["#061a1b", "#0c3d3f", "#17696a", "#3c9792", "#8cc8bf", "#def3ee"],
}

RELIGION_COLORS = {"hindu": "#e3a23c", "muslim": "#3f9e6e", "christian": "#4f7cc0", "sikh": "#c8643b",
                   "buddhist": "#8a5bb5", "jain": "#d6c35b", "other_religions": "#9a9aa8"}

# Land lenses from the world builder's per-hex land-cover shares (ESA WorldCover), 0..100 → 0..1.
LAND_LENSES = {
    "forest": (["forest"], {
        "name": "Tree cover", "icon": "l-forest", "emoji": "🌲",
        "ramp": ["#0b1f0f", "#14401c", "#1f6b2b", "#3a9443", "#7fc07a", "#d5efcd"],
        "description": "Share of the hex's land under tree cover (ESA WorldCover 2021 class 10), seen by satellite: "
        "forest and also tree plantations, orchards and gardens (rubber, coconut and tea shade trees in Kerala), not "
        "legally recorded forest. Mangroves (class 95) "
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


MIN_LANGUAGE_HEXES = 15  # a language not of the Eighth Schedule that is the largest in fewer hexes is "Other languages"
LANG_NOTE = ("Mother tongue stated to the census enumerator on 1 March 2011 (C-16), grouped into the Census's "
             "languages: Hindi holds Bhojpuri, Rajasthani, Chhattisgarhi and some fifty more.")


def largest_language(weights, people: list[dict], names: dict) -> tuple[list, list[dict]]:
    """(values, categories) of the main-language lens: per hex, the language with the most speakers summed over its
    district parts (each part's people × the district's language shares). Languages that win fewer than
    MIN_LANGUAGE_HEXES hexes are shown as "other_languages", which is always the last category."""
    win = []
    for parts in weights:
        tot = Counter()
        for k, p in parts:
            langs = people[k]
            n = sum(langs.values())
            for c, v in langs.items():
                tot[c] += p * v / n
        win.append(max(tot, key=lambda c: (tot[c], c)) if tot else None)
    hexes = Counter(slug(names[c]) for c in win if c)
    scheduled = {slug(names[c]) for c in win if c and int(c[:3]) <= 22}  # the Eighth Schedule's 22: codes 001-022
    own = [lid for lid, n in hexes.most_common()
           if (n >= MIN_LANGUAGE_HEXES or lid in scheduled) and lid != "other_languages"]
    spare = iter(SPARE_COLORS)
    cats = [{"id": lid, "name": next(names[c] for c in names if c.endswith("000") and slug(names[c]) == lid),
             "color": LANGUAGE_COLORS.get(lid) or next(spare)} for lid in own]
    rest = sorted({lid for lid in hexes if lid not in own and lid != "other_languages"})
    cats.append({"id": "other_languages", "name": "Other languages", "color": LANGUAGE_COLORS["other_languages"],
                 "description": "The Census's 'other languages', and these languages outside the Eighth Schedule, "
                 f"each the largest in fewer than {MIN_LANGUAGE_HEXES} hexes: " + ", ".join(next(names[c] for c in names if c.endswith("000")
                                                                   and slug(names[c]) == lid) for lid in rest) + "."})
    index = {c["id"]: i for i, c in enumerate(cats)}
    return [None if c is None else index.get(slug(names[c]), len(cats) - 1) for c in win], cats


def land_weights(world: dict) -> list[list[tuple[int, int]]]:
    """[(district index, sample points of the hex in it)] per hex: how much of each district's land the hex covers."""
    return [sorted(Counter(k for k in s if k >= 0).items()) for s in world["county_samples"]]


def area_mean(weights, vals: list, digits: int = 4) -> list:
    """Mean of the district values over each hex's district parts, weighted by land (None where none has a value)."""
    out = [None] * len(weights)
    for i, parts in enumerate(weights):
        have = [(vals[k], n) for k, n in parts if vals[k] is not None]
        n = sum(w for _, w in have)
        if n:
            out[i] = round(sum(v * w for v, w in have) / n, digits)
    return out


def main_kind(weights, kinds: list) -> list:
    """Index into KIND_IDS of the main crop of the district(s) covering most of the hex's land; None if none has one.
    A tie goes to the kind first in KIND_IDS."""
    out = []
    for parts in weights:
        tot = Counter()
        for k, n in parts:
            if kinds[k] is not None:
                tot[kinds[k]] += n
        out.append(min((KIND_IDS.index(c) for c in tot if tot[c] == max(tot.values())), default=None))
    return out


CLIMATE_NOTE = ("Averages of 1961–1990 (CRU CL 2.0), not today's weather or any one year's; the decades of warming "
                "since are not in them.")
CLIMATE_SPREAD = (" Each hex is the mean of the 10-arc-minute (about 18 km) grid cells under its centre and six points "
                  "around it. Source: CRU CL 2.0 (New et al. 2002), interpolated from weather-station means; least "
                  "certain in the Himalaya and the far north-east, where stations are few.")
MONSOON_MONTHS = range(5, 9)  # June to September (0 = January)


def climate_values(grid: HexGrid, proj: MapProjection, owner: list, cru: dict) -> dict[str, list]:
    """Per land hex: rainfall (mm a year), monsoon (share of it in June–September), temperature (mean of the year),
    hottest (mean daily maximum of the hottest month), coldest (mean daily minimum of the coldest month); None where
    no grid cell is under the hex's 7 points (small islands the 10' land grid leaves out)."""
    res = cru["res"]
    cells = {(math.floor(lon / res), math.floor(lat / res)): (pre, tmp, dtr) for lon, lat, pre, tmp, dtr in cru["cells"]}
    ring = [(0.0, 0.0)] + [(0.5 * grid.radius * math.cos(math.pi / 3 * k), 0.5 * grid.radius * math.sin(math.pi / 3 * k))
                           for k in range(6)]
    out = {k: [None] * grid.size for k in ("rainfall", "monsoon", "temperature", "hottest", "coldest")}
    for i, o in enumerate(owner):
        if o < 0:
            continue
        cx, cy = grid.center(*grid.col_row(i))
        hits = []
        for dx, dy in ring:
            lon, lat = proj.inverse(cx + dx, cy + dy)
            c = cells.get((math.floor(lon / res), math.floor(lat / res)))
            if c:
                hits.append(c)
        if not hits:
            continue
        n = len(hits)
        rain = sum(sum(pre) for pre, _, _ in hits) / n
        out["rainfall"][i] = round(rain)
        out["monsoon"][i] = round(sum(sum(pre[m] for m in MONSOON_MONTHS) for pre, _, _ in hits) / n / rain, 4) if rain else None
        out["temperature"][i] = round(sum(sum(tmp) / 12 for _, tmp, _ in hits) / n, 1)
        out["hottest"][i] = round(sum(max(t + d / 2 for t, d in zip(tmp, dtr)) for _, tmp, dtr in hits) / n, 1)
        out["coldest"][i] = round(sum(min(t - d / 2 for t, d in zip(tmp, dtr)) for _, tmp, dtr in hits) / n, 1)
    return out


# Nine colours over the range most of India lies in, so that the plains are not one orange; the high Himalaya, colder than
# the range, has the first colour.
HEAT_RAMP = ["#1f2f7a", "#3f6fc0", "#74b2dc", "#b4dfe0", "#e4efc0", "#f8dd84", "#f3a045", "#d4502b", "#7d1420"]
COLD_NOTE = " Places colder than the scale (the high Himalaya) are drawn at its first colour."

CLIMATE_LENSES = {
    "rainfall": {
        "name": "Rainfall", "icon": "l-rain", "emoji": "🌧️", "unit": "mm a year", "format": "int", "scale": "log",
        "higher_is": "neutral", "ramp": ["#4a2a10", "#8a5a24", "#c9a35a", "#8fc2a0", "#3f8fbf", "#1a3f8f"],
        "description": "Mean yearly rainfall (and snow, as water), 1961–1990: under 200 mm in the cold desert of "
        "Ladakh and the far west of the Thar, 3,000–5,000 mm on the crest of the Western Ghats, and over 7,000 mm in the "
        "Khasi Hills of Meghalaya. Years vary a lot around it."},
    "monsoon": {
        "name": "Monsoon share", "icon": "l-rain", "emoji": "☔", "unit": "of the year's rain in June–September",
        "format": "pct", "scale": "linear", "higher_is": "neutral",
        "ramp": ["#2a1a3a", "#4f3c86", "#5f7fbf", "#5fb0bf", "#9fdfaf", "#efffd0"],
        "description": "Share of the year's rainfall that falls from June to September, the south-west monsoon, "
        "1961–1990. Lowest where the rain comes in other seasons: Tamil Nadu (the north-east monsoon of October to "
        "December) and Kashmir and the western Himalaya (winter storms)."},
    "temperature": {
        "name": "Mean temperature", "icon": "l-temperature", "emoji": "🌡️", "unit": "°C", "format": "float",
        "scale": "linear", "higher_is": "neutral",
        "ramp": HEAT_RAMP, "domain": [14, 29],
        "description": "Mean air temperature of the year, day and night, 1961–1990."},
    "hottest": {
        "name": "Hot season", "icon": "l-temperature", "emoji": "🥵", "unit": "°C", "format": "float",
        "scale": "linear", "higher_is": "neutral",
        "ramp": HEAT_RAMP, "domain": [22, 43],
        "description": "Mean daily maximum temperature of the hottest month (mostly May, or June in the north-west), "
        "1961–1990: the usual afternoon heat of the hot season, not its record. Heat waves go some degrees higher."},
    "coldest": {
        "name": "Cold season", "icon": "l-temperature", "emoji": "🥶", "unit": "°C", "format": "float",
        "scale": "linear", "higher_is": "neutral",
        "ramp": HEAT_RAMP, "domain": [-5, 22],
        "description": "Mean daily minimum temperature of the coldest month (mostly January), 1961–1990: the usual "
        "night cold of the cold season. Below 0 °C there is frost most nights."},
}


def _seg_dist(px, py, ax, ay, bx, by) -> float:
    dx, dy = bx - ax, by - ay
    L = dx * dx + dy * dy
    t = 0.0 if L == 0 else max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / L))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


NORMAL_YEARS = (1971, 2020)  # IMD's current long-period average
DROUGHT_YEARS = (1976, 2025)  # the last fifty years
DROUGHT_DEFICIT = 0.25  # rain 25% or more below normal: IMD's "moderate" meteorological drought (26-50%) and worse


# Lenses worked out but not shown, and why. Droughts: against the India Meteorological Department's own 1-degree gridded rainfall
# (https://www.imdpune.gov.in/cmpg/Griddata/Rainfall_1_NetCDF.html, 1971-2025, compared 2026-12-23) the CRU grid finds about a third
# of the dry years (a mean of 3.6 against 10.6 in 352 cells, correlation 0.45): 1 against 9 at Latur, 1 against 10 at Nanded. IMD's
# page gives no open licence, so its figures are not used here.
HIDDEN = {"droughts"}


THEN, NOW = (1961, 1990), (1991, 2020)  # the World Meteorological Organization's normals: the older one is CRU CL 2.0's
CHANGE_LENSES = {
    "rainfall_recent": {
        "name": "Rainfall 1991–2020", "icon": "l-rain", "emoji": "🌧️", "unit": "mm a year", "format": "int", "scale": "log",
        "higher_is": "neutral", "ramp": ["#4a2a10", "#8a5a24", "#c9a35a", "#8fc2a0", "#3f8fbf", "#1a3f8f"],
        "description": "Mean yearly rainfall of 1991–2020, the newest thirty-year normal."},
    "rainfall_change": {
        "name": "Rain change", "icon": "l-rain", "emoji": "🌦️", "unit": "1991–2020 against 1961–1990", "format": "signed", "scale": "linear",
        "higher_is": "neutral", "ramp": ["#7a4a14", "#c79a52", "#f1e7cf", "#8cc7c0", "#1f7f86"], "domain": [-0.2, 0.2],
        "description": "How much more (+) or less (−) rain fell in an average year of 1991–2020 than in one of 1961–1990. "
        "A few per cent either way is within the chance of thirty years."},
    "temperature_recent": {
        "name": "Temperature 1991–2020", "icon": "l-temperature", "emoji": "🌡️", "unit": "°C", "format": "float", "scale": "linear",
        "higher_is": "neutral", "ramp": HEAT_RAMP, "domain": [14, 29],
        "description": "Mean air temperature of the year, day and night, 1991–2020, the newest thirty-year normal." + COLD_NOTE},
    "warming": {
        "name": "Warming", "icon": "l-temperature", "emoji": "♨️", "unit": "°C, 1991–2020 against 1961–1990", "format": "float", "scale": "linear",
        "higher_is": "bad", "ramp": ["#fdf3d8", "#f6c877", "#e58a3c", "#b8412a", "#5e1226"],
        "description": "How many degrees warmer an average year of 1991–2020 was than one of 1961–1990."},
}
CHANGE_NOTE = ("From a coarse grid (about 55 km) interpolated between weather stations. Where stations are few (the Himalaya, the "
               "north-east) it leans on the long-term average and shows too little change; mountains and valleys are blurred.")
# lens → (the years of its twin, the lens that shows the difference rightly)
APART = {"rainfall": ("1991–2020", "Rain change"), "rainfall_recent": ("1961–1990", "Rain change"),
         "temperature": ("1991–2020", "Warming"), "temperature_recent": ("1961–1990", "Warming")}


def apart_note(lid: str) -> str:
    """The two normals are two datasets on different grids: their difference is mostly that, not the climate's change."""
    if lid not in APART:
        return ""
    other, change = APART[lid]
    return f" Do not subtract the {other} lens from this one, or this one from it: they are two datasets on different grids. {change} compares like with like."


CHANGE_SOURCE = " Worked out from CRU TS 4.10 (University of East Anglia); each hex is the mean of the grid cells under it."


def period_means(grid: HexGrid, proj: MapProjection, owner: list, table: list, res: float, first: int) -> dict[tuple, list]:
    """{period: the mean of the yearly values over it, per land hex} for THEN and NOW; the mean over the cells under the
    hex's 7 points, None where there is none or a year is missing."""
    means = {}
    for lon, lat, vals in table:
        spans = {p: vals[p[0] - first:p[1] - first + 1] for p in (THEN, NOW)}
        if all(None not in v for v in spans.values()):
            means[(math.floor(lon / res), math.floor(lat / res))] = {p: sum(v) / len(v) for p, v in spans.items()}
    ring = [(0.0, 0.0)] + [(0.5 * grid.radius * math.cos(math.pi / 3 * k), 0.5 * grid.radius * math.sin(math.pi / 3 * k))
                           for k in range(6)]
    out = {p: [None] * grid.size for p in (THEN, NOW)}
    for i, o in enumerate(owner):
        if o < 0:
            continue
        cx, cy = grid.center(*grid.col_row(i))
        hits = [c for dx, dy in ring
                if (c := means.get(tuple(math.floor(v / res) for v in proj.inverse(cx + dx, cy + dy)))) is not None]
        for p in out:
            if hits:
                out[p][i] = sum(c[p] for c in hits) / len(hits)
    return out


def change_values(grid: HexGrid, proj: MapProjection, owner: list, cru: dict) -> dict[str, list]:
    """The values of CHANGE_LENSES."""
    rain = period_means(grid, proj, owner, cru["cells"], cru["res"], cru["first"])
    warm = period_means(grid, proj, owner, cru["temperature"], cru["res"], cru["first"])
    pairs = lambda t: zip(t[THEN], t[NOW])  # noqa: E731
    return {
        "rainfall_recent": [None if b is None else round(b) for b in rain[NOW]],
        "rainfall_change": [None if not a else round(b / a - 1, 4) for a, b in pairs(rain)],
        "temperature_recent": [None if b is None else round(b, 1) for b in warm[NOW]],
        "warming": [None if a is None else round(b - a, 2) for a, b in pairs(warm)],
    }


def drought_counts(grid: HexGrid, proj: MapProjection, owner: list, rain: dict) -> list:
    """Per land hex: the years of DROUGHT_YEARS whose rainfall was DROUGHT_DEFICIT or more below the mean of NORMAL_YEARS,
    for the mean series of the 0.5-degree cells under the hex's 7 points; None where no cell is under them."""
    res, first = rain["res"], rain["first"]
    cells = {(math.floor(lon / res), math.floor(lat / res)): vals for lon, lat, vals in rain["cells"]}
    ring = [(0.0, 0.0)] + [(0.5 * grid.radius * math.cos(math.pi / 3 * k), 0.5 * grid.radius * math.sin(math.pi / 3 * k))
                           for k in range(6)]
    normal = range(NORMAL_YEARS[0] - first, NORMAL_YEARS[1] - first + 1)
    counted = range(DROUGHT_YEARS[0] - first, DROUGHT_YEARS[1] - first + 1)
    out = [None] * grid.size
    for i, o in enumerate(owner):
        if o < 0:
            continue
        cx, cy = grid.center(*grid.col_row(i))
        hits = [c for dx, dy in ring
                if (c := cells.get(tuple(math.floor(v / res) for v in proj.inverse(cx + dx, cy + dy)))) is not None]
        if not hits:
            continue
        series = [None if any(c[k] is None for c in hits) else sum(c[k] for c in hits) / len(hits) for k in range(len(hits[0]))]
        base = [series[k] for k in normal if series[k] is not None]
        if len(base) < 40 or not sum(base):
            continue
        mean = sum(base) / len(base)
        out[i] = sum(1 for k in counted if series[k] is not None and series[k] <= (1 - DROUGHT_DEFICIT) * mean)
    return out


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
        "in proportion to how much of the district each hex covers." + COUNTED,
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

    census = {r["code"]: r for r in load_interim("_census_districts")["districts"]}
    names16 = load_interim("census2011_c16")["names"]
    speakers = [language_people(census[r["code"]].get("c16")) for r in rows]
    values, cats = largest_language(weights, speakers, names16)
    at = next(i for i, l in enumerate(lenses) if l["group"] == "health")  # after the religion lenses
    lenses[at:at] = [{
        "id": "language", "group": "language", "name": "Main language", "icon": "l-language", "emoji": "🗣️",
        "unit": "language with the most speakers", "format": "category", "scale": "linear", "higher_is": "neutral",
        "source": "census2011_c16", "note": LANG_NOTE, "categories": cats, "ramp": [c["color"] for c in cats],
        "domain": [0, len(cats) - 1],
        "description": "The language most people of the hex speak as their mother tongue, 2011 (Census table C-16), "
        "summing each language's speakers over the districts in the hex in proportion to how much of each district "
        "the hex covers. 'Language' is the Census's grouping of mother tongues: the 22 languages of the Eighth "
        "Schedule and 99 others. The district panel names the main single mother tongue too (Bhojpuri, Marwari, "
        "Chhattisgarhi …). 'Largest' can be a plurality, not a majority." + APPROX,
        "values": values,
    }, {
        "id": "other_language", "group": "language", "name": "Language mix", "icon": "l-language", "emoji": "💬",
        "unit": "of people speak another language", **_PCT, "higher_is": "neutral", "source": "census2011_c16",
        "note": LANG_NOTE, "ramp": ["#10142a", "#23315c", "#3d5a8f", "#6a8fbf", "#a8c4e0", "#eef4fb"],
        "description": "Share of people whose mother tongue is in another language than their district's main one, "
        "2011 (Census table C-16): low where nearly everyone shares a language, high in cities, on language borders "
        "and where many tribal languages are spoken." + SPREAD + APPROX,
        "values": spread_mean(weights, [r["other_language"] for r in rows], 4),
    }]

    land = land_weights(world)
    cats = [{"id": k, "name": KINDS[k][0], "color": KINDS[k][1]} for k in KIND_IDS]
    lenses.append({
        "id": "main_crop", "group": "farming", "name": "Main crop", "icon": "l-crop", "emoji": "🌾",
        "unit": "kind of crop with the most hectares", "format": "category", "scale": "linear", "higher_is": "neutral",
        "source": "des_apy", "note": CROP_NOTE, "categories": cats, "ramp": [c["color"] for c in cats],
        "domain": [0, len(cats) - 1],
        "description": "The kind of crop sown on the most hectares in the district, summed over the year's seasons: "
        "rice, wheat and maize on their own, the rest in groups (millets, pulses, oilseeds, fibres, plantation crops, "
        "spices, fruit and vegetables). The district panel names its three biggest single crops. Tea, coffee and rubber "
        "are not in the statistics, so the tea districts of Assam and Darjeeling show rice and Kodagu black pepper. "
        "Source: Directorate of Economics & Statistics, Ministry of Agriculture, district-wise crop statistics, as "
        "republished by India Data Portal. A hex covering several districts shows the main crop of the district(s) "
        "covering most of its land.",
        "values": main_kind(land, [r["main_crop"] for r in rows]),
    })
    for col, (kid, meta) in CROP_LENSES.items():
        lenses.append({"id": col, "group": "farming", **meta, "icon": "l-crop", "unit": "of reported crop area",
                       **_PCT, "higher_is": "neutral", "source": "des_apy", "note": CROP_NOTE,
                       "ramp": CROP_RAMPS[kid],
                       "values": area_mean(land, [r[col] for r in rows])})

    climate = climate_values(grid, proj, owner, load_interim("cru_cl2"))
    for lid, meta in CLIMATE_LENSES.items():
        lenses.append({"id": lid, "group": "climate", **meta, "source": "cru_cl2", "note": CLIMATE_NOTE + apart_note(lid),
                       "description": meta["description"] + CLIMATE_SPREAD + (COLD_NOTE if "domain" in meta else ""), "values": climate[lid]})

    change = change_values(grid, proj, owner, load_interim("cru_ts_rain"))
    for lid, meta in CHANGE_LENSES.items():
        lenses.append({"id": lid, "group": "climate", **meta, "source": "cru_ts_rain", "note": CHANGE_NOTE + apart_note(lid),
                       "description": meta["description"] + CHANGE_SOURCE, "values": change[lid]})

    pct, cover = world.get("pct"), world.get("cover") or [1] * grid.size
    for lid, (keys, meta) in LAND_LENSES.items():
        values = [round(sum(pct[k][i] for k in keys if k in pct) / 100, 2) if owner[i] >= 0 and cover[i] else None
                  for i in range(grid.size)]
        lenses.append({"id": lid, "group": "land", **meta, "unit": "share of land", "format": "pct",
                       "scale": "linear", "higher_is": "neutral", "source": "worldcover", "note": LAND_NOTE,
                       "values": values})

    ib = load_interim("ibtracs_ni")
    span = f"{ib['first_season']}–{ib['last_season']}"
    lenses.append({
        "id": "cyclones", "group": "hazards", "name": "Cyclones", "icon": "l-cyclones", "emoji": "🌀",
        "unit": f"storms within {HAZARD_KM} km, {span}", "format": "int", "scale": "linear", "higher_is": "bad",
        "ramp": ["#e4f5fb", "#93c8dd", "#4f93b8", "#2c5d84", "#1f3350", "#14161f"],
        "source": "ibtracs_ni",
        "note": "Counts storm tracks passing near, not damage: a storm can do harm far from its track (rain, surge).",
        "description": f"Tropical cyclones of the Bay of Bengal and Arabian Sea, {span}, whose centre passed within "
        f"{HAZARD_KM} km of the hex centre while IMD rated its winds at least a cyclonic storm ({ib['cyclonic_kt']} knots, "
        "3-minute mean). Each storm counts once per hex. Source: IBTrACS v04r01 (NOAA NCEI) with the India "
        "Meteorological Department's best tracks.",
        "values": cyclone_counts(grid, proj, owner, ib["storms"], ib["cyclonic_kt"]),
    })
    rain = load_interim("cru_ts_rain")
    lenses.append({
        "id": "droughts", "group": "hazards", "name": "Droughts", "icon": "l-rain", "emoji": "🏜️",
        "unit": f"dry years, {DROUGHT_YEARS[0]}–{DROUGHT_YEARS[1]}", "format": "int", "scale": "linear", "higher_is": "bad",
        "ramp": ["#f6e2a8", "#d9a54f", "#a8722a", "#6e4a1c", "#3a2a14", "#14161f"],
        "source": "cru_ts_rain",
        "note": "A shortfall of rain in the year, not crop loss or water scarcity; an irrigated district can come through "
                "a dry year well, and a dry spell inside a normal year does not count. On the steep west coast (Goa) the grid's "
                "yearly swings are wider than the rain gauges', so it counts more dry years there than there were.",
        "description": f"Years of {DROUGHT_YEARS[0]}–{DROUGHT_YEARS[1]} in which the year's rainfall was "
        f"{DROUGHT_DEFICIT:.0%} or more below the hex's {NORMAL_YEARS[0]}–{NORMAL_YEARS[1]} average, the India "
        "Meteorological Department's line for a moderate drought. Rainfall from CRU TS 4.10 (University of East Anglia), "
        "a grid of about 55 km interpolated from weather stations: where stations are few, as in the Himalaya and the "
        "north-east, it shows fewer dry years than there were.",
        "values": drought_counts(grid, proj, owner, rain),
    })
    us = load_interim("usgs_earthquakes")
    lenses.append({
        "id": "earthquakes", "group": "hazards", "name": "Earthquakes", "icon": "l-earthquakes", "emoji": "🌋",
        "unit": f"M{us['min_mag']:g}+ quakes within {HAZARD_KM} km, {us['start'][:4]}–{us['end'][:4]}",
        "format": "int", "scale": "linear", "higher_is": "bad",
        "ramp": ["#f6dcb0", "#d9a05a", "#a8692a", "#6e451c", "#3d2a12", "#1a1208"],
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

    lenses = [lens for lens in lenses if lens["id"] not in HIDDEN]
    groups = [g for g in GROUPS if any(l["group"] == g["id"] for l in lenses)]
    write_web("lenses.json", {"vintage": "Census of India 2011 (houselisting 2010, C-16 mother tongues); NFHS-5 and MPI 2019–21; DES crop "
                                         f"statistics 2017-18…2022-23; CRU CL 2.0 1961–1990; ESA WorldCover 2021; IBTrACS {span}; USGS ComCat", "groups": groups, "lenses": lenses})


EXPECTED = ["density", *DISTRICT_LENSES, "religion", "language", "other_language", "main_crop", *CROP_LENSES, *CLIMATE_LENSES, *CHANGE_LENSES, *LAND_LENSES, "cyclones", "earthquakes"]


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
    lang = by_id.get("language")
    if lang:
        cats = lang.get("categories") or []
        if not cats or cats[-1].get("id") != "other_languages":
            out.append(("FAIL", "lens language: the last category must be other_languages"))
        counts = Counter(v for v in lang.get("values") or [] if v is not None)
        out.append(("PASS", "lens language: " + ", ".join(f"{cats[i]['id']} {c}" for i, c in counts.most_common()
                                                          if i < len(cats))))
    crop = by_id.get("main_crop")
    if crop:
        cats = crop.get("categories") or []
        if [c.get("id") for c in cats] != KIND_IDS:
            out.append(("FAIL", f"lens main_crop: categories must be {KIND_IDS}"))
        counts = Counter(v for v in crop.get("values") or [] if v is not None)
        out.append(("PASS", "lens main_crop: " + ", ".join(f"{cats[i]['id']} {c}" for i, c in counts.most_common()
                                                           if i < len(cats))))
    for lid in ("literacy", "decadal_growth", "stunting", "mpi_poor", "crop_rice", *CLIMATE_LENSES, "cyclones",
                "earthquakes"):
        nums = sorted(v for v in (by_id.get(lid) or {}).get("values") or [] if v is not None)
        if nums:
            out.append(("PASS", f"lens {lid}: {len(nums)} hexes, median {nums[len(nums) // 2]}, "
                                f"range {nums[0]}…{nums[-1]}"))
    return out
