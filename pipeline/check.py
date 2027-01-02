"""Validate web/data/*.json against docs/DATA_CONTRACTS.md (v2) and report data quality.

    uv run python -m pipeline check

Part 1 checks each file's shape: required keys, types, per-cell array lengths
and value ranges, cross references (lens sources, resource types, state order).
Part 2 is a data-quality report: population conservation of the density lens,
cities on water or sharing a cell, null yields, rivers outside the map, districts
missing from the hex sampling and per-lens null shares.
Between them, check_india compares the national totals with what all of India must add up to (INDIA below).

Every line is PASS, WARN or FAIL (NOTE for information). The exit code is 1 if
anything FAILed. WARN thresholds are the constants below.

Part 3 runs builder-level checks: any module in pipeline/build/ may define

    def check(web_dir: Path) -> list[tuple[str, str]]   # [(level, message)], level in PASS/NOTE/WARN/FAIL

to validate the files it PRODUCES, so a new builder never has to edit this file. It is discovered
automatically (see run_builder_checks); a missing output should be reported as a NOTE (or WARN), not a FAIL,
unless the file is required. A check that raises is reported as a FAIL with the error.
"""

from __future__ import annotations

import json
import math
import re
from collections import Counter, defaultdict
from pathlib import Path

from .build.states import MOVED_2014
from .core.paths import INTERIM, WEB_DATA

# Density lens total vs the district population total. Tight because lenses.py uses the same
# land-share formula, so this mainly catches dropped or double-counted people.
CONSERVATION_TOLERANCE = 0.005
LENS_NULL_WARN = 0.05  # share of Indian land cells with a null lens value

# What a build of all of India must add up to (docs/DATA_CONTRACTS.md, "What a full India build must contain").
# The boundary rule itself (Gilgit, Aksai Chin, Tawang and more on Indian hexes) is the world builder's check().
INDIA = {
    "states": 28, "uts": 8,
    "district_records": 736,  # 735 districts; Gilgit-Baltistan and PoK share one outline in two records
    "districts_2011": 640,
    "no_data": 2,  # Gilgit-Baltistan and PoK, where the Census could not count
    "population": 1_210_854_977,  # Census 2011, Primary Census Abstract (final)
    "uas": 298, "towns": 170, "city_min": 100_000,
    "gdp": (250e12, 700e12),  # ₹, a sanity range around GSDP 2024-25 (₹341 lakh crore)
    "state_names": [
        "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh",
        "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh",
        "Jammu and Kashmir", "Jharkhand", "Karnataka", "Keralam", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra",
        "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu",
        "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"],
    "no_gsdp": {"DH", "LD"},  # RBI has no GSDP for these two
    "gsdp_states": 30,  # at least this many report the nation's year (32 do for 2024-25)
    "literacy": (0.5, 1.0),  # of every state (Bihar 0.618 is the lowest)
    "summit_m": (4_500, 8_600),  # the highest hex; Kangchenjunga is 8,586 m
    "nsdp_ratio": (0.7, 1.05),
    "hexes_astray": 5,  # two on the Andhra Pradesh-Telangana line
    "cities_astray": {"34-500100000"},  # Puducherry, whose hex is drawn as Tamil Nadu
    "districts_astray": {"Diu", "Mahe", "Puducherry", "Yanam"},  # enclaves with no hex of their own state near
    "column_nulls": 20,  # floods.json has 14, for names two states share
    # crops: 17 districts report no crops (Delhi, Lakshadweep, city districts, PoK, G-B), 7 take their parent's shares
    # and so no hectares of their own
    "column_nulls_by_key": {"crops_area": 30},
    "cities_with_age": 400,
    # (file, key): the least entries (a little under what the sources give, so an update does not trip it)
    "at_least": {("resources.json", "items"): 200, ("infrastructure.json", "roads"): 1200, ("infrastructure.json", "rail"): 1200,
                 ("infrastructure.json", "ports"): 13, ("infrastructure.json", "airports"): 75, ("wonders.json", "wonders"): 75,
                 ("districts.json", "cities"): 460, ("districts.json", "counties"): 730, ("citizens.json", "cities"): 460,
                 ("world.json", "rivers"): 40, ("waters.json", "lakes"): 10_000, ("waters.json", "rivers"): 1_000,
                 ("waters.json", "dams"): 800, ("mountains.json", "peaks"): 300, ("mountains.json", "passes"): 80,
                 ("mountains.json", "ranges"): 10, ("nature.json", "areas"): 450, ("nature.json", "forests"): 250,
                 ("nature.json", "animals"): 18, ("nature.json", "zoos"): 600, ("transport.json", "stations"): 4000,
                 ("transport.json", "metros"): 20, ("transport.json", "harbours"): 80,
                 ("towns.json", "towns"): 2000, ("heritage.json", "sites"): 7000, ("waters.json", "canals"): 250, ("waters.json", "falls"): 350, ("india_world.json", "countries"): 200, ("nearest.json", "lenses"): 4},
    "lenses": ["density", "decadal_growth", "urban", "sex_ratio", "sc", "st", "literacy", "religion", "hindu", "muslim",
               "christian", "sikh", "buddhist", "stunting", "institutional_births", "mpi_poor", "clean_fuel", "sanitation",
               "electricity", "tap_water", "latrine", "banking", "phone", "two_wheeler", "no_assets", "forest", "farmland",
               "developed", "cyclones", "earthquakes", "language", "other_language", "main_crop", "crop_rice",
               "crop_wheat", "crop_millets", "crop_pulses", "crop_oilseeds", "crop_cotton", "crop_sugarcane", "rainfall",
               "monsoon", "temperature", "hottest", "coldest", "rainfall_recent", "rainfall_change", "temperature_recent", "warming"],
    "area_km2": 3_287_263,  # https://www.indexmundi.com/india/geography_profile.html (CIA World Factbook)
}
PEOPLE_TOLERANCE = 1_000  # people: districts are apportioned and rounded (the sums are 25 off at most)
PROJECTION_TOLERANCE = 20_000  # the table is in thousands, rounded per state
AREA_TOLERANCE = 0.005  # Indian land hexes vs the official area (0.07% off); 25 hexes

REQUIRED = ["world.json", "cities.json", "states.json", "nation.json", "lenses.json", "sources.json"]
OPTIONAL = ["resources.json", "counties.json", "floods.json", "nfhs6.json", "more_lenses.json", "newer.json", "landslides.json", "ages.json"]

WATER_IDS = range(0, 4)
RELIEF_IDS = range(0, 4)
COVER_KEYS = [
    "none", "forest_deciduous", "forest_evergreen", "forest_mixed", "scrub", "grassland",
    "pasture", "cropland", "wetland", "urban", "barren", "ice", "mangrove",
]
PCT_KEYS = ["forest", "crop", "pasture", "grass", "shrub", "wetland", "developed"]
YIELD_KEYS = ["food", "production", "gold", "science", "culture"]
LENS_FORMATS = {"int", "inr", "pct", "signed", "points", "years", "float", "category"}  # signed: a change, ≥ −1; points: the change of a share, −1..1
LENS_SCALES = {"log", "linear"}
HIGHER_IS = {"good", "bad", "neutral"}
RESOURCE_CATEGORIES = {"energy", "mineral", "agri", "industry"}
COLOR = re.compile(r"^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?([0-9a-fA-F]{2})?$")
ECON_NUMBERS = ["population", "employed", "median_income", "median_rent", "home_value", "unemployment", "rent_burden", "gdp"]
# The economic shape shared by a city, a state and nation.json "nation" (gdp_by_industry is optional).
ECON_KEYS = ["population", "employed", "yields", "jobs", "median_income", "median_rent", "home_value",
             "unemployment", "rent_burden", "gdp", "gdp_year", "growth", "growth_years"]
GROWTH_MAX = 3.0  # sanity cap on 2011 → 2026 projected growth (Dadra and Nagar Haveli and Daman and Diu: +162%)
CITY_RANK_BASE = ["population", "gdp", "growth"]
PEERS = 5
COUNTY_FORMATS = (LENS_FORMATS - {"category"}) | {"text", "km2"}  # categorical district columns are "text"
COUNTY_TEXT = ["code", "name", "state", "method", "people_match", "census_2011", "lgd", "city"]
CITY_ID = re.compile(r"\d{2}-\d{6,9}")  # Census 2011 state code - UA or town code
NOT_ADDITIVE: set[str] = set()  # resource types whose item values cannot be summed (summary value null); India has none


# ---------------------------------------------------------------- reporting


class Report:
    """Collects PASS/WARN/FAIL/NOTE lines and prints them as they come."""

    def __init__(self, quiet: bool = False):
        self.lines: list[tuple[str, str]] = []
        self.quiet = quiet

    def _add(self, level: str, msg: str) -> None:
        self.lines.append((level, msg))
        if not self.quiet:
            print(f"  {level:4}  {msg}")

    def ok(self, msg):
        self._add("PASS", msg)

    def warn(self, msg):
        self._add("WARN", msg)

    def fail(self, msg):
        self._add("FAIL", msg)

    def note(self, msg):
        self._add("NOTE", msg)

    def section(self, title):
        if not self.quiet:
            print(f"\n[{title}]")

    def count(self, level: str) -> int:
        return sum(1 for lv, _ in self.lines if lv == level)

    @property
    def failed(self) -> bool:
        return self.count("FAIL") > 0


def is_int(v) -> bool:
    return isinstance(v, int) and not isinstance(v, bool)


def is_num(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def _sample(items, n=5) -> str:
    items = list(items)
    more = f" … (+{len(items) - n})" if len(items) > n else ""
    return ", ".join(str(x) for x in items[:n]) + more


def need_keys(r: Report, what: str, obj, keys) -> bool:
    """FAIL (once per object kind) if `obj` is not a dict or lacks keys. Returns True if all present."""
    if not isinstance(obj, dict):
        r.fail(f"{what}: expected an object, got {type(obj).__name__}")
        return False
    missing = [k for k in keys if k not in obj]
    if missing:
        r.fail(f"{what}: missing {', '.join(missing)}")
        return False
    return True


def check_cells(r: Report, name: str, arr, n: int, lo=None, hi=None, *, kind="int", nullable=False) -> bool:
    """A per-cell array: length n, every value an int (or number) within [lo, hi], or null (unknown) if `nullable`."""
    if not isinstance(arr, list) or len(arr) != n:
        got = len(arr) if isinstance(arr, list) else type(arr).__name__
        r.fail(f"{name}: expected {n} values, got {got}")
        return False
    test = is_int if kind == "int" else is_num
    bad = [i for i, v in enumerate(arr) if not (nullable and v is None) and (not test(v) or (lo is not None and v < lo) or (hi is not None and v > hi))]
    if bad:
        r.fail(f"{name}: {len(bad)} values not {kind} in [{lo}, {hi}] (cells {_sample(bad)}; e.g. {arr[bad[0]]!r})")
        return False
    return True


# ---------------------------------------------------------------- validators


def check_world(r: Report, w) -> dict | None:
    """Validate world.json. Returns a small context (n, owner, states, …) for the other checks, or None."""
    if not isinstance(w, dict):
        r.fail("world.json: not an object")
        return None
    fails_before = r.count("FAIL")
    if w.get("version") != 2:
        r.fail(f"world.json: version is {w.get('version')!r}, expected 2 (still v1?)")
    if not need_keys(r, "world.json grid", w.get("grid"), ["radius", "cols", "rows"]):
        return None
    g = w["grid"]
    if not (is_num(g["radius"]) and g["radius"] > 0 and is_int(g["cols"]) and is_int(g["rows"]) and g["cols"] > 0 and g["rows"] > 0):
        r.fail(f"world.json grid: bad values {g}")
        return None
    n = g["cols"] * g["rows"]
    need_keys(r, "world.json", w, ["width", "height", "margin", "projection", "owner", "county", "elev", "water", "relief", "cover", "pct", "tables", "states", "counties", "rivers"])
    for k in ("width", "height", "margin"):
        if k in w and not is_num(w[k]):
            r.fail(f"world.json {k}: not a number ({w[k]!r})")
    pj = w.get("projection")
    if "projection" in w and need_keys(r, "world.json projection", pj, ["min_x", "max_y", "margin", "albers"]):
        if not all(is_num(pj[k]) for k in ("min_x", "max_y", "margin")):
            r.fail(f"world.json projection: min_x, max_y, margin must be numbers ({pj})")
        if need_keys(r, "world.json projection.albers", pj["albers"], ["lat1", "lat2", "lat0", "lon0"]):
            if not all(is_num(pj["albers"][k]) for k in ("lat1", "lat2", "lat0", "lon0")):
                r.fail(f"world.json projection.albers: lat1, lat2, lat0, lon0 must be numbers ({pj['albers']})")

    states, counties = w.get("states") or [], w.get("counties") or []
    if not all(isinstance(s, dict) and {"code", "abbr", "name", "type"} <= s.keys() and s["type"] in ("state", "ut") for s in states):
        r.fail("world.json states: every entry needs code, abbr, name and type (state or ut)")
    if not all(isinstance(c, dict) and {"code", "name", "state"} <= c.keys() for c in counties):
        r.fail("world.json counties: every district needs code, name, state")

    ok = True
    owner = w.get("owner")
    ok &= check_cells(r, "world.json owner", owner, n, -2, len(states) - 1)
    ok &= check_cells(r, "world.json county", w.get("county"), n, -1, len(counties) - 1)
    ok &= check_cells(r, "world.json elev", w.get("elev"), n, nullable=True)
    if "elev_max" in w:
        ok &= check_cells(r, "world.json elev_max", w["elev_max"], n, 0, 9000, nullable=True)
    water = w.get("water")
    if "water" in w:
        ok &= check_cells(r, "world.json water", water, n, 0, 3)
    if "relief" in w:
        ok &= check_cells(r, "world.json relief", w["relief"], n, 0, 3)
    if "cover" in w:
        ok &= check_cells(r, "world.json cover", w["cover"], n, 0, len(COVER_KEYS) - 1, nullable=True)
    owner_ok = isinstance(owner, list) and len(owner) == n and all(is_int(v) for v in owner)

    if owner_ok and isinstance(water, list) and len(water) == n:
        wet_land = sum(1 for o, wt in zip(owner, water) if o != -1 and wt != 0)
        dry_water = sum(1 for o, wt in zip(owner, water) if o == -1 and wt == 0)
        if wet_land or dry_water:
            r.warn(f"world.json: owner/water disagree on {wet_land} land cells with water>0 and {dry_water} water cells with water=0")
        if isinstance(w.get("relief"), list) and len(w["relief"]) == n:
            bad = sum(1 for wt, rl in zip(water, w["relief"]) if is_int(wt) and wt != 0 and rl != 0)
            if bad:
                r.fail(f"world.json relief: {bad} water cells have relief != 0")
        elev = w.get("elev")
        if isinstance(elev, list) and len(elev) == n:
            high = [i for i, (wt, e) in enumerate(zip(water, elev)) if is_int(wt) and wt != 0 and is_num(e) and e > 0]
            if high:
                r.fail(f"world.json elev: {len(high)} water cells have elev > 0 (water elev is mean depth, <= 0; cells {_sample(high)})")

    pct = w.get("pct")
    if "pct" in w:
        if need_keys(r, "world.json pct", pct, PCT_KEYS):
            keys = [k for k in PCT_KEYS if pct[k] is not None]  # null: a class the source does not measure
            for k in keys:
                ok &= check_cells(r, f"world.json pct.{k}", pct[k], n, 0, 100, nullable=True)
            if owner_ok and all(isinstance(pct[k], list) and len(pct[k]) == n for k in keys):
                over = [i for i in range(n) if sum(pct[k][i] for k in keys if is_num(pct[k][i])) > 100 + len(PCT_KEYS)]
                outside = [i for i in range(n) if owner[i] < 0 and any(pct[k][i] != 0 for k in keys)]
                cover = w.get("cover")
                if isinstance(cover, list) and len(cover) == n:
                    odd = [i for i in range(n) if owner[i] >= 0 and (cover[i] in (0, None)) != all(pct[k][i] is None for k in keys)]
                    zero = [i for i in range(n) if owner[i] >= 0 and cover[i] == 0]
                    if odd or zero:
                        r.fail(f"world.json cover/pct: unknown land cover must be null in both (cells {_sample(odd or zero)})")
                if over:
                    r.fail(f"world.json pct: {len(over)} cells sum above 100% (cells {_sample(over)})")
                if outside:
                    r.fail(f"world.json pct: {len(outside)} non-Indian cells have non-zero land-cover shares (must be 0)")

    tables = w.get("tables")
    if "tables" in w and need_keys(r, "world.json tables", tables, ["water", "relief", "cover"]):
        for t, ids in (("water", WATER_IDS), ("relief", RELIEF_IDS)):
            got = sorted(e.get("id") for e in tables[t] if isinstance(e, dict))
            if got != list(ids) or not all("name" in e for e in tables[t]):
                r.fail(f"world.json tables.{t}: expected ids {list(ids)} with names, got {got}")
        bad = [e for e in tables["cover"] if not isinstance(e, dict) or not is_int(e.get("id")) or not 0 <= e["id"] < len(COVER_KEYS)
               or e.get("key") != COVER_KEYS[e["id"]] or "name" not in e or (e["id"] and not COLOR.match(str(e.get("color", ""))))]
        if bad:
            r.fail(f"world.json tables.cover: {len(bad)} entries don't match the fixed cover ids/keys or lack name/color: {_sample(bad, 2)}")

    rivers = w.get("rivers") or []
    bad = [i for i, rv in enumerate(rivers) if not isinstance(rv, dict) or not {"name", "rank", "pts"} <= rv.keys()
           or not is_int(rv["rank"]) or not isinstance(rv["pts"], list) or len(rv["pts"]) < 4 or len(rv["pts"]) % 2 or not all(is_num(v) for v in rv["pts"])]
    if bad:
        r.fail(f"world.json rivers: {len(bad)} malformed (need name, int rank, pts=[x0,y0,x1,y1,…])")

    if ok and r.count("FAIL") == fails_before:
        r.ok(f"world.json: {g['cols']}×{g['rows']} grid, {len(states)} states/UTs, {len(counties)} districts, {len(rivers)} rivers")
    cmap = w.get("county")
    if isinstance(cmap, list) and counties:
        held = {k for k in cmap if is_int(k) and k >= 0}
        none = [c.get("name") for k, c in enumerate(counties) if k not in held and isinstance(c, dict)]
        r.note(f"districts that own no hex (smaller than their neighbours' share of a 16 km hex; listed in "
               f"the district panel of their `cell`): {len(none)}" + (f": {', '.join(map(str, none))}" if none else ""))
    return {
        "n": n, "grid": g, "owner": owner if owner_ok else None, "county": w.get("county"), "elev": w.get("elev"), "states": states, "counties": counties,
        "width": w.get("width"), "height": w.get("height"), "rivers": rivers,
    }


def _check_econ(r: Report, what: str, obj: dict, yield_keys) -> None:
    """The economic fields shared by cities, states and the nation."""
    bad = [k for k in ECON_NUMBERS if k in obj and obj[k] is not None and not is_num(obj[k])]
    if bad:
        r.fail(f"{what}: non-numeric {', '.join(bad)}")
    y = obj.get("yields")
    if not isinstance(y, dict) or set(y) != set(yield_keys) or not all(v is None or is_num(v) for v in y.values()):
        r.fail(f"{what}: yields must have exactly {list(yield_keys)} with number|null values, got {y!r}"[:240])
    if not isinstance(obj.get("jobs"), dict) or not all(v is None or is_num(v) for v in obj["jobs"].values()):
        r.fail(f"{what}: jobs must be {{industry: number|null}}")
    for k in ("unemployment", "rent_burden", "literacy", "urban_share", "sc_share", "st_share"):
        v = obj.get(k)
        if is_num(v) and not 0 <= v <= 1:
            r.fail(f"{what}: {k}={v} is not a 0..1 fraction")
    g, gy = obj.get("growth"), obj.get("growth_years")
    if g is not None and not (is_num(g) and abs(g) <= GROWTH_MAX):
        r.fail(f"{what}: growth={g!r} must be null or a fraction within ±{GROWTH_MAX:.0%}")
    if gy is not None and not (isinstance(gy, list) and len(gy) == 2 and all(is_int(v) for v in gy) and gy[0] < gy[1]):
        r.fail(f"{what}: growth_years must be null or [earlier, later] ints, got {gy!r}")
    elif g is not None and gy is None:
        r.fail(f"{what}: growth without growth_years")


def check_growth(r: Report, docs: dict) -> None:
    """Growth invariants across files: one growth window everywhere, starting at nation.json's year (the census
    year the panels show; growth runs to the projection year), and every state and the nation have a rate whenever
    the window is set."""
    nat = docs.get("nation.json") if isinstance(docs.get("nation.json"), dict) else None
    nation = nat.get("nation") if nat and isinstance(nat.get("nation"), dict) else None
    states = [s for s in docs.get("states.json") or [] if isinstance(s, dict)]
    cities = [c for c in docs.get("cities.json") or [] if isinstance(c, dict)]
    fixed = [("nation.json nation", nation)] if nation else []  # fixed borders: always a rate
    fixed += [(f"states.json {s.get('abbr') or s.get('code')}", s) for s in states]
    rows = fixed + [(f"cities.json {c.get('id')}", c) for c in cities]
    windows = {tuple(o["growth_years"]) for _, o in rows if isinstance(o.get("growth_years"), list)}
    bad = 0
    if len(windows) > 1:
        r.fail(f"growth_years differ between rows: {sorted(windows)}")
        bad += 1
    year = nat.get("year") if nat else None
    for w in windows:
        if is_int(year) and len(w) == 2 and w[0] != year:
            r.fail(f"growth_years start in {w[0]} but nation.json year is {year} (growth must start at the census year)")
            bad += 1
    for what, o in fixed:
        if o.get("growth_years") is not None and o.get("growth") is None:
            r.fail(f"{what}: growth is null although growth_years is set (states and the nation always have one)")
            bad += 1
    if not bad and windows:
        (w,) = windows
        r.ok(f"growth: one window {w[0]}→{w[1]} from nation.json year; every state and the nation have a rate")


def check_cities(r: Report, cities, ctx: dict | None, yield_keys=YIELD_KEYS) -> None:
    if not isinstance(cities, list) or not cities:
        r.fail("cities.json: expected a non-empty list")
        return
    keys = ["id", "name", "full", "states", "metro", "capital", "x", "y", "cell"] + ECON_KEYS
    fails_before = r.count("FAIL")
    missing = Counter(k for c in cities for k in keys if not isinstance(c, dict) or k not in c)
    if missing:
        r.fail(f"cities.json: missing keys {dict(missing)} (counts of cities)")
    ids = Counter(c.get("id") for c in cities)
    dup = [i for i, k in ids.items() if k > 1]
    if dup:
        r.fail(f"cities.json: duplicate ids {_sample(dup)}")
    bad_id = [c.get("id") for c in cities if not (isinstance(c.get("id"), str) and CITY_ID.fullmatch(c["id"]))]
    if bad_id:
        r.fail(f"cities.json: ids must be 'ss-code' Census strings: {_sample(bad_id)}")
    pops = [c.get("population") for c in cities]
    if any(not is_num(p) or p <= 0 for p in pops):
        r.fail("cities.json: every city needs a positive population")
    elif pops != sorted(pops, reverse=True):
        r.fail("cities.json: not sorted by population, descending")
    capitals = [c.get("name") for c in cities if c.get("capital") is True]
    if len(capitals) != 1:
        r.warn(f"cities.json: expected exactly one capital (Delhi), found {capitals}")
    n = ctx["n"] if ctx else None
    abbrs = {s.get("abbr") for s in ctx["states"] if isinstance(s, dict)} if ctx and ctx["states"] else None
    for c in cities:
        what = f"cities.json {c.get('id')} {c.get('name')}"
        if not (is_num(c.get("x")) and is_num(c.get("y"))):
            r.fail(f"{what}: x/y must be numbers")
        if not is_int(c.get("cell")) or (n is not None and not 0 <= c["cell"] < n):
            r.fail(f"{what}: cell {c.get('cell')!r} out of range")
        if not isinstance(c.get("states"), list) or not c.get("states"):
            r.fail(f"{what}: states must be a non-empty list")
        elif abbrs is not None and not set(c["states"]) <= abbrs:
            r.fail(f"{what}: states {sorted(set(map(str, c['states'])) - abbrs)} are not world.json state abbrs")
        if not (isinstance(c.get("metro"), bool) and isinstance(c.get("capital"), bool)):
            r.fail(f"{what}: metro and capital must be true/false")
        _check_econ(r, what, c, yield_keys)
        _check_city_view(r, what, c, ctx, set(ids))
        if r.count("FAIL") - fails_before > 20:
            r.fail("cities.json: too many errors, stopping")
            return
    _check_city_ranks(r, cities, CITY_RANK_BASE + list(yield_keys))
    if r.count("FAIL") == fails_before:
        r.ok(f"cities.json: {len(cities)} cities, footprints {sum(len(c.get('footprint') or []) for c in cities)} hexes, "
             f"ranks are 1..N permutations")


def _check_city_view(r: Report, what: str, c: dict, ctx: dict | None, ids: set) -> None:
    """counties, footprint, pop_series, peers of one city (ranks are checked across cities)."""
    fp = c.get("footprint")
    if not (isinstance(fp, list) and fp and all(is_int(v) for v in fp) and fp == sorted(set(fp))):
        r.fail(f"{what}: footprint must be a non-empty sorted list of distinct cell ints")
    else:
        if c.get("cell") not in fp:
            r.fail(f"{what}: footprint does not include the city's own cell {c.get('cell')}")
        owner = ctx["owner"] if ctx else None
        if owner and any(not 0 <= v < ctx["n"] or owner[v] < 0 for v in fp):
            r.fail(f"{what}: footprint has cells that are not Indian land")
    cs = c.get("counties")
    known = {d.get("code") for d in ctx["counties"] if isinstance(d, dict)} if ctx and ctx.get("counties") else None
    if not (isinstance(cs, list) and all(isinstance(g, str) for g in cs)) or (known and not set(cs) <= known):
        r.fail(f"{what}: counties must be a list of world.json district codes")
    ps = c.get("pop_series")
    if ps is not None and not (isinstance(ps, dict) and ps and all(re.fullmatch(r"\d{4}", str(y)) for y in ps)
                               and all(v is None or (is_num(v) and v > 0) for v in ps.values())):
        r.fail(f"{what}: pop_series must be null or {{year: positive number|null}}")
    peers, n_peers = c.get("peers"), min(PEERS, len(ids) - 1)
    if not (isinstance(peers, list) and len(peers) == n_peers and len(set(peers)) == len(peers)
            and c.get("id") not in peers and set(peers) <= ids):
        r.fail(f"{what}: peers must be {n_peers} distinct other city ids, got {peers!r}"[:200])


def _check_city_ranks(r: Report, cities: list, keys: list) -> None:
    """ranks: exactly `keys`; per key the non-null ranks are a permutation of 1..N, null exactly where the value is."""
    def value(c, k):
        return c.get(k) if k in CITY_RANK_BASE else (c.get("yields") or {}).get(k)

    rows = [c for c in cities if isinstance(c, dict)]
    bad = [c.get("id") for c in rows if not isinstance(c.get("ranks"), dict) or set(c["ranks"]) != set(keys)]
    if bad:
        r.fail(f"cities.json ranks: must have exactly {keys} ({_sample(bad)})")
        return
    for k in keys:
        ranked = [(c["ranks"][k], value(c, k), c.get("id")) for c in rows]
        mismatch = [i for rk, v, i in ranked if (rk is None) != (v is None)]
        have = sorted((rk, v) for rk, v, _ in ranked if is_int(rk) and is_num(v))
        if mismatch:
            r.fail(f"cities.json ranks.{k}: rank and value disagree on null for {_sample(mismatch)}")
        if [rk for rk, _ in have] != list(range(1, len(have) + 1)):
            r.fail(f"cities.json ranks.{k}: not a permutation of 1..{len(have)}")
        elif any(have[i][1] < have[i + 1][1] - 1e-9 * abs(have[i + 1][1]) for i in range(len(have) - 1)):
            r.fail(f"cities.json ranks.{k}: rank order does not follow the value (1 = highest)")


def check_states(r: Report, states, ctx: dict | None, yield_keys=YIELD_KEYS) -> None:
    if not isinstance(states, list) or not states:
        r.fail("states.json: expected a non-empty list")
        return
    fails_before = r.count("FAIL")
    if ctx and [s.get("abbr") for s in states] != [s.get("abbr") for s in ctx["states"]]:
        r.fail("states.json: not in the same order (abbr) as world.json states")
    for s in states:
        what = f"states.json {s.get('abbr') if isinstance(s, dict) else s!r}"
        if not need_keys(r, what, s, ["code", "abbr", "name", "type", "ranks"] + ECON_KEYS):
            continue
        _check_econ(r, what, s, yield_keys)
        ranks = s["ranks"]
        if not isinstance(ranks, dict) or set(ranks) != set(yield_keys) or not all(v is None or (is_int(v) and 1 <= v <= len(states)) for v in ranks.values()):
            r.fail(f"{what}: ranks must be {{yieldKey: 1..{len(states)}}} for exactly {list(yield_keys)}, got {ranks!r}"[:240])
        lab = s.get("label")
        if lab is not None and not (isinstance(lab, dict) and all(is_num(lab.get(k)) for k in ("x", "y", "angle", "size"))):
            r.fail(f"{what}: label must be {{x, y, angle, size}} numbers")
        land = s.get("land", "missing")
        if land is not None and not (isinstance(land, dict) and set(land) == set(PCT_KEYS)
                                     and all(v is None or (is_num(v) and 0 <= v <= 1) for v in land.values())
                                     and sum(v or 0 for v in land.values()) <= 1 + 0.01 * len(PCT_KEYS)):
            r.fail(f"{what}: land must be null or {{{', '.join(PCT_KEYS)}}} 0..1 fractions or null, got {land!r}"[:240])
        _check_energy(r, what, s.get("energy", "missing"))
        _check_capitals(r, what, s.get("capitals", "missing"), ctx)
        if r.count("FAIL") - fails_before > 20:
            r.fail("states.json: too many errors, stopping")
            return
    _check_ranks(r, states, yield_keys)
    if r.count("FAIL") == fails_before:
        r.ok(f"states.json: {len(states)} states/UTs, ranks are 1..N permutations ordered by yield")


CAPITAL_ROLES = {"capital", "summer", "winter", "joint", "legislature"}


def _check_capitals(r: Report, what: str, caps, ctx: dict | None) -> None:
    """At least one capital, each {name, role, note, x, y, cell, city} with a known role and a hex on the map."""
    if not isinstance(caps, list) or not caps:
        r.fail(f"{what}: capitals must be a non-empty list, got {caps!r}"[:240])
        return
    cells = len(ctx["owner"]) if ctx and isinstance(ctx.get("owner"), list) else None
    for c in caps:
        ok = (isinstance(c, dict) and isinstance(c.get("name"), str) and c.get("role") in CAPITAL_ROLES
              and is_num(c.get("x")) and is_num(c.get("y")) and is_int(c.get("cell"))
              and (cells is None or 0 <= c["cell"] < cells) and (c.get("city") is None or isinstance(c["city"], str))
              and (c.get("note") is None or isinstance(c["note"], str)))
        if not ok:
            r.fail(f"{what}: bad capital {c!r}"[:240])


def _check_energy(r: Report, what: str, e) -> None:
    if e is None:
        return
    if not need_keys(r, f"{what} energy", e, ["unit", "total", "by_type", "sites", "note"]):
        return
    bt, st = e["by_type"], e["sites"]
    if e["unit"] != "MW" or not isinstance(e["note"], str) or not e["note"]:
        r.fail(f"{what} energy: unit must be 'MW' and note a non-empty string")
    if not (isinstance(bt, dict) and isinstance(st, dict) and set(bt) == set(st)
            and all(is_num(v) and v >= 0 for v in bt.values()) and all(is_int(v) and v >= 0 for v in st.values())):
        r.fail(f"{what} energy: by_type/sites must be {{type: MW >= 0}} / {{type: count}} with the same keys")
    elif not is_num(e["total"]) or abs(e["total"] - sum(bt.values())) > 1:
        r.fail(f"{what} energy: total {e['total']!r} != sum of by_type {sum(bt.values())}")
    elif any((bt[k] > 0) != (st[k] > 0) for k in bt):
        r.fail(f"{what} energy: MW and site counts disagree on which types are present")


def _check_ranks(r: Report, states: list, yield_keys) -> None:
    """Per yield key: ranks of states with a yield are a permutation of 1..N, null where the yield is null, 1 = largest."""
    rows = [s for s in states if isinstance(s, dict) and isinstance(s.get("ranks"), dict) and isinstance(s.get("yields"), dict)]
    for k in yield_keys:
        ranked = [(s["ranks"].get(k), s["yields"].get(k), s.get("abbr")) for s in rows]
        mismatch = [a for rk, y, a in ranked if (rk is None) != (y is None)]
        have = sorted((rk, y, a) for rk, y, a in ranked if is_int(rk) and is_num(y))
        if mismatch:
            r.fail(f"states.json ranks.{k}: rank and yield disagree on null for {_sample(mismatch)}")
        if [rk for rk, _, _ in have] != list(range(1, len(have) + 1)):
            r.fail(f"states.json ranks.{k}: not a permutation of 1..{len(have)}")
        elif any(have[i][1] < have[i + 1][1] for i in range(len(have) - 1)):
            r.fail(f"states.json ranks.{k}: rank order does not follow the yield (1 = largest)")


def check_nation(r: Report, nat) -> list[str]:
    """Validate nation.json; returns the yield keys it defines (for the city/state checks)."""
    if not need_keys(r, "nation.json", nat, ["vintage", "year", "gdp_vintage", "nation", "yields", "industries"]):
        return [y.get("key") for y in nat.get("yields", []) if isinstance(y, dict)] if isinstance(nat, dict) else YIELD_KEYS
    fails_before = r.count("FAIL")
    if not isinstance(nat["vintage"], str) or not is_int(nat["year"]):
        r.fail("nation.json: vintage must be a string and year an int")
    if nat["gdp_vintage"] is not None and not isinstance(nat["gdp_vintage"], str):
        r.fail("nation.json: gdp_vintage must be a string or null")
    keys = []
    for y in nat["yields"]:
        if not need_keys(r, f"nation.json yield {y.get('key') if isinstance(y, dict) else y!r}", y,
                         ["key", "icon", "emoji", "label", "color", "unit", "description"]):
            continue
        keys.append(y["key"])
        if y["unit"] not in ("workers", "inr") or not COLOR.match(str(y["color"])):
            r.fail(f"nation.json yield {y['key']}: unit must be workers|inr and color #hex")
    if not isinstance(nat["industries"], dict) or not all(isinstance(v, str) for v in nat["industries"].values()):
        r.fail("nation.json: industries must be {key: label}")
    if need_keys(r, "nation.json nation", nat["nation"], ECON_KEYS):
        _check_econ(r, "nation.json nation", nat["nation"], keys)
    if r.count("FAIL") == fails_before:
        r.ok(f"nation.json: {nat['vintage']}, yields {keys}")
    return keys


def check_lenses(r: Report, doc, ctx: dict | None, source_ids: set | None) -> None:
    if not need_keys(r, "lenses.json", doc, ["vintage", "groups", "lenses"]):
        return
    fails_before = r.count("FAIL")
    groups = {g.get("id") for g in doc["groups"] if isinstance(g, dict) and "name" in g}
    if len(groups) != len(doc["groups"]):
        r.fail("lenses.json groups: every group needs id and name")
    ids = Counter(l.get("id") for l in doc["lenses"] if isinstance(l, dict))
    if any(k > 1 for k in ids.values()):
        r.fail(f"lenses.json: duplicate lens ids {[i for i, k in ids.items() if k > 1]}")
    keys = ["id", "group", "name", "icon", "emoji", "unit", "format", "scale", "domain", "ramp", "higher_is", "source", "description", "values"]
    for lens in doc["lenses"]:
        what = f"lenses.json {lens.get('id') if isinstance(lens, dict) else lens!r}"
        if not need_keys(r, what, lens, keys):
            continue
        if lens["group"] not in groups:
            r.fail(f"{what}: unknown group {lens['group']!r}")
        if lens["format"] not in LENS_FORMATS or lens["scale"] not in LENS_SCALES or lens["higher_is"] not in HIGHER_IS:
            r.fail(f"{what}: format/scale/higher_is must be one of {sorted(LENS_FORMATS)}/{sorted(LENS_SCALES)}/{sorted(HIGHER_IS)}")
        d = lens["domain"]
        if not (isinstance(d, list) and len(d) == 2 and all(is_num(v) for v in d) and d[0] < d[1]) or (lens["scale"] == "log" and d[0] <= 0):
            r.fail(f"{what}: domain must be [lo, hi] with lo < hi (lo > 0 for log): {d!r}")
        if not (isinstance(lens["ramp"], list) and len(lens["ramp"]) >= 2 and all(COLOR.match(str(c)) for c in lens["ramp"])):
            r.fail(f"{what}: ramp must be ≥2 #hex colours")
        if source_ids is not None and lens["source"] not in source_ids:
            r.warn(f"{what}: source {lens['source']!r} is not in sources.json")
        if "note" in lens and not (lens["note"] is None or isinstance(lens["note"], str)):
            r.fail(f"{what}: note must be a string or null")
        if lens["format"] == "category":
            _check_categories(r, what, lens)
        elif "categories" in lens:
            r.fail(f"{what}: categories is only for format 'category'")
        vals = lens["values"]
        if ctx is None:
            continue
        if not isinstance(vals, list) or len(vals) != ctx["n"]:
            r.fail(f"{what}: values must have {ctx['n']} entries, got {len(vals) if isinstance(vals, list) else type(vals).__name__}")
            continue
        bad = [i for i, v in enumerate(vals) if v is not None and not is_num(v)]
        if bad:
            r.fail(f"{what}: {len(bad)} values are neither number nor null (cells {_sample(bad)})")
        if ctx["owner"]:
            off = [i for i, v in enumerate(vals) if v is not None and ctx["owner"][i] < 0]
            if off:
                r.fail(f"{what}: {len(off)} values on cells off India's land (must be null)")
        if lens["format"] == "pct" and any(is_num(v) and not -1e-9 <= v <= 1 + 1e-9 for v in vals):
            r.fail(f"{what}: format pct but some values are outside 0..1 (pct lenses are fractions)")
        if lens["format"] == "signed" and any(is_num(v) and v < -1 - 1e-9 for v in vals):
            r.fail(f"{what}: format signed but some values are below −1 (a fall of more than 100%)")
        if lens["format"] == "category":
            n = len(lens["categories"]) if isinstance(lens.get("categories"), list) else 0
            if any(is_num(v) and not (is_int(v) and 0 <= v < n) for v in vals):
                r.fail(f"{what}: category values must be integer indices into categories (0..{n - 1}) or null")
    if r.count("FAIL") == fails_before:
        r.ok(f"lenses.json: {len(doc['lenses'])} lenses in {len(groups)} groups ({doc['vintage']})")


def _check_categories(r: Report, what: str, lens: dict) -> None:
    """A categorical lens: categories [{id, name, color}], ramp = their colours, linear domain [0, n-1]."""
    cats = lens.get("categories")
    if not (isinstance(cats, list) and len(cats) >= 2
            and all(isinstance(c, dict) and {"id", "name", "color"} <= c.keys() and COLOR.match(str(c["color"])) for c in cats)):
        r.fail(f"{what}: format category needs categories: [{{id, name, color}}] (≥2, #hex colours)")
        return
    n = len(cats)
    if [str(c).lower() for c in lens["ramp"]] != [str(c["color"]).lower() for c in cats]:
        r.fail(f"{what}: ramp must list the categories' colours in order")
    if lens["scale"] != "linear" or lens["domain"] != [0, n - 1]:
        r.fail(f"{what}: a categorical lens needs scale 'linear' and domain [0, {n - 1}]")
    if len({c["id"] for c in cats}) != n:
        r.fail(f"{what}: duplicate category ids")


def check_resources(r: Report, doc, ctx: dict | None, source_ids: set | None, city_ids: set | None = None) -> None:
    if not need_keys(r, "resources.json", doc, ["types", "items"]):
        return
    fails_before = r.count("FAIL")
    types = {}
    for t in doc["types"]:
        what = f"resources.json type {t.get('id') if isinstance(t, dict) else t!r}"
        if not need_keys(r, what, t, ["id", "name", "category", "emoji", "icon", "color", "unit", "description", "source"]):
            continue
        types[t["id"]] = t
        if t["category"] not in RESOURCE_CATEGORIES or not COLOR.match(str(t["color"])):
            r.fail(f"{what}: category must be {sorted(RESOURCE_CATEGORIES)} and color #hex")
        if source_ids is not None and t["source"] not in source_ids:
            r.warn(f"{what}: source {t['source']!r} is not in sources.json")
    abbrs = {s.get("abbr") for s in ctx["states"] if isinstance(s, dict)} if ctx and ctx["states"] else None
    codes = {c.get("code") for c in ctx["counties"] if isinstance(c, dict)} if ctx and ctx["counties"] else None
    bad_type, bad_shape, outside, bad_place = Counter(), 0, 0, 0
    for it in doc["items"]:
        if not isinstance(it, dict) or not {"type", "name", "x", "y", "cell", "value", "detail", "state", "county", "cbsa"} <= it.keys():
            bad_shape += 1
            continue
        if it["type"] not in types:
            bad_type[it["type"]] += 1
        if (it["state"] is not None and abbrs is not None and it["state"] not in abbrs) or not (
                it["cbsa"] is None or (city_ids is None and isinstance(it["cbsa"], str)) or (city_ids and it["cbsa"] in city_ids)):
            bad_place += 1
        elif it["county"] is not None and codes is not None and it["county"] not in codes:
            bad_place += 1
        if not (is_num(it["x"]) and is_num(it["y"]) and is_int(it["cell"])) or (it["value"] is not None and not is_num(it["value"])):
            bad_shape += 1
        elif ctx and (not 0 <= it["cell"] < ctx["n"] or not (0 <= it["x"] <= (ctx["width"] or math.inf) and 0 <= it["y"] <= (ctx["height"] or math.inf))):
            outside += 1
    if bad_shape:
        r.fail(f"resources.json: {bad_shape} items malformed (need type, name, x, y, cell, value number|null, detail, state, county, cbsa)")
    if bad_place:
        r.fail(f"resources.json: {bad_place} items with a state that is not a world.json abbr, a county that is not a world.json "
               f"district code or a cbsa that is not a cities.json id")
    _check_resource_summary(r, doc.get("summary"), types, [it for it in doc["items"] if isinstance(it, dict)])
    if bad_type:
        r.fail(f"resources.json: items with unknown types {dict(bad_type)}")
    if outside:
        r.warn(f"resources.json: {outside} items outside the map")
    if r.count("FAIL") == fails_before:
        per = Counter(it.get("type") for it in doc["items"] if isinstance(it, dict))
        r.ok(f"resources.json: {len(types)} types, {len(doc['items'])} items ({_sample(f'{k} {v}' for k, v in per.most_common())})")


def _check_resource_summary(r: Report, summary, types: dict, items: list) -> None:
    """summary.national/states recomputed from the items: counts and value sums must match."""
    if not need_keys(r, "resources.json summary", summary, ["note", "national", "states"]):
        return
    expect_n: dict = defaultdict(lambda: [0, 0])
    expect_s: dict = defaultdict(lambda: defaultdict(lambda: [0, 0]))
    for it in items:
        v = it.get("value") if is_num(it.get("value")) else 0
        for row in [expect_n[it.get("type")]] + ([expect_s[it["state"]][it.get("type")]] if it.get("state") else []):
            row[0] += 1
            row[1] += v

    def same(what, got, want, t):
        if not (isinstance(got, dict) and {"count", "value", "unit"} <= got.keys()):
            return f"{what}: needs count, value, unit"
        if got["count"] != want[0] or (types.get(t) and got["unit"] != types[t]["unit"]):
            return f"{what}: count/unit {got['count']}/{got['unit']!r} do not match the items ({want[0]})"
        if t in NOT_ADDITIVE or (types.get(t) and types[t]["unit"] is None):
            return None if got["value"] is None else f"{what}: value must be null (nothing to add up)"
        if not is_num(got["value"]) or abs(got["value"] - want[1]) > 1:
            return f"{what}: value {got['value']!r} != sum of item values {round(want[1])}"
        return None

    errs = []
    nat = summary["national"]
    if not isinstance(nat, dict) or set(nat) != set(types):
        errs.append(f"national must have exactly the types {sorted(types)}")
    else:
        errs += [e for t in types if (e := same(f"national.{t}", nat[t], expect_n[t], t))]
    st = summary["states"]
    if not isinstance(st, dict) or set(st) != set(expect_s):
        errs.append(f"states must have exactly the states with items {sorted(expect_s)}")
    else:
        for a, rows in expect_s.items():
            if not isinstance(st[a], dict) or set(st[a]) != set(rows):
                errs.append(f"states.{a}: types {sorted(st[a]) if isinstance(st[a], dict) else st[a]!r} != {sorted(rows)}")
                continue
            errs += [e for t in rows if (e := same(f"states.{a}.{t}", st[a][t], rows[t], t))]
    for e in errs[:5]:
        r.fail(f"resources.json summary {e}")


def check_counties(r: Report, doc, ctx: dict | None, city_ids: set | None) -> None:
    if not need_keys(r, "counties.json", doc, ["vintage", "fields", "columns", "rows"]):
        return
    fails_before = r.count("FAIL")
    fields, cols, rows = doc["fields"], doc["columns"], doc["rows"]
    fkeys = ["key", "label", "format", "unit", "higher_is", "source", "description"]
    if not (isinstance(fields, list) and all(isinstance(f, dict) and set(fkeys) <= f.keys() for f in fields)):
        r.fail(f"counties.json fields: each needs {', '.join(fkeys)}")
        return
    if [f["key"] for f in fields] != cols:
        r.fail("counties.json: fields[].key must equal columns, in order")
        return
    bad = [f["key"] for f in fields if f["format"] not in COUNTY_FORMATS or f["higher_is"] not in HIGHER_IS]
    if bad:
        r.fail(f"counties.json fields: bad format/higher_is for {_sample(bad)} (formats {sorted(COUNTY_FORMATS)})")
    missing = [k for k in ["code", "name", "state", "population", "land_km2", "density", "method", "city"] if k not in cols]
    if missing:
        r.fail(f"counties.json: missing columns {missing}")
        return
    if not isinstance(rows, list) or any(not isinstance(row, list) or len(row) != len(cols) for row in rows):
        r.fail(f"counties.json: rows must be lists of {len(cols)} values")
        return
    if "census_2011" in cols:
        at, names = cols.index("census_2011"), doc.get("census_2011_names") or {}
        unnamed = sorted({c for row in rows for c in (row[at] or "").split(";") if c and not names.get(c)})
        if unnamed:
            r.fail(f"counties.json census_2011_names: no name for 2011 district(s) {_sample(unnamed)}")
    if "lgd" in cols:
        codes = Counter(c for row in rows for c in (row[cols.index("lgd")] or "").split(";") if c)
        twice = sorted(c for c, n in codes.items() if n > 1)
        if twice:
            r.fail(f"counties.json lgd: code(s) given to two districts {_sample(twice)}")
    fmt = {f["key"]: f["format"] for f in fields}
    errs = Counter()
    for row in rows:
        rec = dict(zip(cols, row))
        for k, v in rec.items():
            if v is None:
                continue
            if fmt[k] == "text":
                if not isinstance(v, str):
                    errs[f"{k} not text"] += 1
            elif not is_num(v) or (fmt[k] == "pct" and not 0 <= v <= 1) or (fmt[k] == "signed" and v < -1) \
                    or (k in ("population", "land_km2", "density") and v < 0):
                errs[f"{k} out of range"] += 1
        if rec["method"] not in ("exact", "estimate", None):
            errs["method not exact|estimate|null"] += 1
        elif rec["method"] is None and rec["population"] is not None:
            errs["population without a census method"] += 1
        elif rec["method"] is not None and rec["population"] is None:
            errs["census method but no population"] += 1
        if "people_match" in rec and rec["people_match"] not in ({"exact": ("census",), "estimate": ("counted", "estimate")}.get(rec["method"], (None,))):
            errs["people_match does not fit method"] += 1
        if city_ids is not None and rec["city"] is not None and rec["city"] not in city_ids:
            errs["city not a cities.json id"] += 1
    if errs:
        r.fail(f"counties.json: {dict(errs)}")
    if ctx and ctx["counties"]:
        want = [c.get("code") for c in ctx["counties"] if isinstance(c, dict)]
        if [row[cols.index("code")] for row in rows] != want:
            r.fail("counties.json: rows must be world.json counties, in the same order")
    if r.count("FAIL") == fails_before:
        r.ok(f"counties.json: {len(rows)} districts × {len(cols)} columns ({doc['vintage']})")


MPI_GAP = 0.03  # a state's own poverty figure against its districts' mean (2011 people as weights): Manipur is 1.7 points apart


def quality_state_poverty(r: Report, states: list, counties) -> None:
    """NITI Aayog publishes both: a state far from the mean of its districts was transcribed or matched wrongly."""
    at = {k: i for i, k in enumerate(counties["columns"])}
    if "mpi_poor" not in at or not any("mpi_poor" in s for s in states):
        return
    off = []
    for s in states:
        rows = [(x[at["population"]], x[at["mpi_poor"]]) for x in counties["rows"] if x[at["state"]] == s["abbr"]]
        rows = [(p, m) for p, m in rows if p and m is not None]
        if rows and s.get("mpi_poor") is not None:
            mean = sum(p * m for p, m in rows) / sum(p for p, _ in rows)
            if abs(mean - s["mpi_poor"]) > MPI_GAP:
                off.append(f"{s['abbr']} {s['mpi_poor']:.3f} against {mean:.3f}")
    if off:
        r.fail(f"states.json mpi_poor: more than {MPI_GAP * 100:.0f} points from the mean of its districts: {_sample(off)}")
    else:
        r.ok("states.json mpi_poor: every state is close to the mean of its districts")


def quality_district_people(r: Report, counties, pca: dict | None, published: list | None) -> None:
    """Each district against the census's own table: one that is a whole 2011 district has its count, and those made since
    have the published one, or are marked as estimates. 445 of 736 districts once missed this without anyone noticing."""
    at = {k: i for i, k in enumerate(counties["columns"])}
    if "people_match" not in at:
        return
    rows = counties["rows"]
    how = Counter(x[at["people_match"]] for x in rows)
    if pca is None or published is None:
        r.note(f"counties.json population: not compared with the census (no data/interim here): {dict(how)}")
        return
    wrong = [f"{x[at['name']]} {x[at['population']]} for {n}" for x in rows if x[at["people_match"]] == "census"
             for n in [pca[x[at["census_2011"]]]["total"]["TOT_P"]] if n != x[at["population"]]]
    by_name = {(f"IN-{x[at['state']]}", x[at["name"]]): x for x in rows}
    gaps = []
    for p in published:
        x = by_name.get((p["state"], official_names.district_name(p["state"], p["district"])))
        if x is None:
            wrong.append(f"no district {p['district']}")
        elif p["people"]:
            gap = abs(x[at["population"]] - p["people"]) / p["people"]
            gaps.append((gap, p["district"]))
            if gap > 0.001 and x[at["people_match"]] != "estimate":
                wrong.append(f"{p['district']} {x[at['population']]} for {p['people']}, not marked ≈")
    if wrong:
        r.fail(f"counties.json population against the census: {len(wrong)} wrong: {_sample(wrong)}")
    else:
        worst = max(gaps, default=(0, "none"))
        r.ok(f"counties.json population: {how['census']} districts have the census's own count, {how['counted']} the sum of its "
             f"sub-districts, {how['estimate']} an estimate (largest known gap {worst[0]:.0%}, {worst[1]})")


def check_sources(r: Report, doc) -> set | None:
    if not isinstance(doc, list):
        r.fail("sources.json: expected a list")
        return None
    fails_before = r.count("FAIL")
    keys = ["id", "title", "publisher", "homepage", "license", "description", "used_for", "vintage", "files"]
    ids = set()
    for s in doc:
        what = f"sources.json {s.get('id') if isinstance(s, dict) else s!r}"
        if not need_keys(r, what, s, keys):
            continue
        if s["id"] in ids:
            r.fail(f"{what}: duplicate id")
        ids.add(s["id"])
        bad = [f for f in s["files"] if not isinstance(f, dict) or not {"file", "url", "retrieved", "sha256", "bytes"} <= f.keys()]
        if bad:
            r.fail(f"{what}: {len(bad)} file entries lack file/url/retrieved/sha256/bytes")
        if not s["files"]:
            r.warn(f"{what}: no files cited (not fetched yet?)")
    if r.count("FAIL") == fails_before:
        r.ok(f"sources.json: {len(doc)} sources, {sum(len(s['files']) for s in doc if isinstance(s, dict))} files")
    return ids


# ---------------------------------------------------------------- all of India


def web_outputs(pending: dict) -> list[str]:
    """The web/data files the (non-pending) builders produce."""
    from .build import BUILDERS

    return sorted({out for m in BUILDERS.values() for out in m.PRODUCES if out.endswith(".json")} - set(pending))


def check_india(r: Report, docs: dict, ctx: dict | None, want: dict) -> None:
    """The national totals (INDIA) and the sums that must agree between files: a well-formed file that lacks a state, a
    district or some of the people, or holds swapped or mis-scaled columns, is a FAIL.

    docs: every web file by name (None when missing or unreadable, which _load has already reported)."""
    fails_before = r.count("FAIL")

    def equal(what: str, got, target) -> None:
        if got != target:
            r.fail(f"India: {what}: {got}, expected {target}")

    def near(what: str, got, target, tol: float) -> None:
        """|got − target| ≤ tol, in the figure's own unit."""
        if not is_num(got) or not is_num(target) or abs(got - target) > tol:
            r.fail(f"India: {what} is {got!r}, expected {target!r} ±{tol:g}")

    def rows(name: str) -> list[dict]:
        doc = docs.get(name)
        return [x for x in doc if isinstance(x, dict)] if isinstance(doc, list) else []

    def total(xs: list, k: str):
        return sum(x[k] for x in xs if is_num(x.get(k)))

    states, cities = rows("states.json"), rows("cities.json")
    nation = (docs.get("nation.json") or {}).get("nation") or {}
    co = docs.get("counties.json") or {}
    districts = [dict(zip(co.get("columns") or [], row)) for row in co.get("rows") or []]
    counted = [x for x in districts if x.get("method") is not None]

    # Names and borders
    if ctx:
        kinds = Counter(s.get("type") for s in ctx["states"])
        equal("states and union territories", (kinds["state"], kinds["ut"]), (want["states"], want["uts"]))
        equal("state and UT names", sorted(set(want["state_names"]) ^ {str(s.get("name")) for s in ctx["states"]}), [])
        equal("district records", len(ctx["counties"]), want["district_records"])
        heights = [e for o, e in zip(ctx["owner"], ctx["elev"]) if o >= 0]
        lo, hi = want["summit_m"]
        if sum(e is None for e in heights) > 0.01 * len(heights):
            r.fail(f"India: {sum(e is None for e in heights)} land hexes have no elevation")
        elif not lo <= max(e for e in heights if e is not None) <= hi:
            r.fail(f"India: the highest hex is {max(e for e in heights if e is not None)} m, expected {lo}–{hi}")
        owner, county = ctx["owner"], ctx["county"]
        hex_area = 1.5 * math.sqrt(3) * ctx["grid"]["radius"] ** 2
        near("area of the land hexes (km²)", round(sum(1 for o in owner if o >= 0) * hex_area), want["area_km2"],
             want["area_km2"] * AREA_TOLERANCE)
        bare = sum(1 for o, k in zip(owner, county) if o >= 0 and k < 0)
        if bare:
            r.fail(f"India: {bare} land hexes have no district")
        code = [s.get("code") for s in ctx["states"]]
        astray = sum(1 for o, k in zip(owner, county) if o >= 0 and k >= 0 and ctx["counties"][k].get("state") != code[o])
        if astray > want["hexes_astray"]:
            r.fail(f"India: {astray} hexes hold a district of another state (at most {want['hexes_astray']} do)")
        abbr = [s.get("abbr") for s in ctx["states"]]
        away = [c.get("name") for c in cities if abbr[owner[c["cell"]]] not in c["states"] and c.get("id") not in want["cities_astray"]]
        if away:
            r.fail(f"India: cities on a hex of another state: {_sample(away)}")
        away = [x.get("name") for x in districts if is_int(x.get("cell")) and abbr[owner[x["cell"]]] != x.get("state")
                and x.get("name") not in want["districts_astray"]]
        if away:
            r.fail(f"India: districts whose cell is in another state: {_sample(away)}")

    # People and money: the nation = Σ states = Σ districts
    near("nation.json population", nation.get("population"), want["population"], 0)
    for what, xs in (("states", states), ("districts", counted)):
        blank = [x.get("abbr") or x.get("name") for x in xs if any(not is_num(x.get(k)) for k in ("population", "population_2026"))]
        if blank:
            r.fail(f"India: {what} without a population or a 2026 projection: {_sample(blank)}")
        near(f"Σ {what} population", total(xs, "population"), want["population"], PEOPLE_TOLERANCE)
        near(f"Σ {what} population_2026", total(xs, "population_2026"), nation.get("population_2026"), PROJECTION_TOLERANCE)
        for k in ("food", "production", "science", "culture"):
            got = sum((x.get("yields") or x).get(k) or 0 for x in xs)
            near(f"Σ {what} {k}", got, (nation.get("yields") or {}).get(k), PEOPLE_TOLERANCE)
    for k in ("employed", "workers", "households"):
        near(f"Σ states {k}", total(states, k), nation.get(k), PEOPLE_TOLERANCE)
    jobs = nation.get("jobs") or {}
    for k in sorted({*jobs, *(j for s in states for j in s.get("jobs") or {})}):
        near(f"Σ states jobs {k}", sum((s.get("jobs") or {}).get(k) or 0 for s in states), jobs.get(k), PEOPLE_TOLERANCE)
    lo, hi = want["literacy"]
    odd = [s.get("abbr") for s in states if not is_num(s.get("literacy")) or not lo <= s["literacy"] <= hi]
    if odd:
        r.fail(f"India: literacy outside {lo:g}–{hi:g} for {_sample(odd)}")
    by_state = Counter()
    for x in counted:
        by_state[x.get("state")] += x["population"] if is_num(x.get("population")) else 0
    # The map's outline of Telangana still has the mandals that went to Andhra Pradesh in 2014 (build/states.py, PEOPLE_2011).
    moved = {"TS": MOVED_2014, "AP": -MOVED_2014}
    off = [s.get("abbr") for s in states if is_num(s.get("population"))
           and by_state[s.get("abbr")] - s["population"] not in (0, moved.get(s.get("abbr"), 0))]
    if off:
        r.fail(f"India: a state's population is not the sum of its districts' for {_sample(off)}")
    people = total(counted, "population") or 1
    for col, k in (("urban", "urban_share"), ("sc", "sc_share"), ("st", "st_share")):  # shares weighted by people
        mean = sum((x.get(col) or 0) * (x.get("population") or 0) for x in counted) / people
        near(f"the districts' mean {col}", round(mean, 4), nation.get(k), 0.001)
    dense = [x.get("name") for x in counted if is_num(x.get("density")) and is_num(x.get("population")) and is_num(x.get("land_km2"))
             and abs(x["density"] * x["land_km2"] - x["population"]) > 0.05 * x["population"]]
    if dense:
        r.fail(f"India: density is not population ÷ land_km2 for {_sample(dense)}")

    lo, hi = want["gdp"]
    if not is_num(nation.get("gdp")) or not lo <= nation["gdp"] <= hi:
        r.fail(f"India: nation.json gdp {nation.get('gdp')!r} is outside ₹{lo:.3g}–{hi:.3g}")
    same_year = [s for s in states if s.get("gdp_year") == nation.get("gdp_year") and is_num(s.get("gdp"))]
    equal("states with GSDP for the nation's year", len(same_year), nation.get("gdp_states"))
    if len(same_year) < want["gsdp_states"]:
        r.fail(f"India: only {len(same_year)} states report GSDP for {nation.get('gdp_year')}")
    equal("states and UTs without GSDP", {s.get("abbr") for s in states if s.get("gdp") is None}, want["no_gsdp"])
    equal("currency", (docs.get("nation.json") or {}).get("currency"), "INR")
    near("Σ states gdp", total(same_year, "gdp"), nation.get("gdp"), 1e7)
    split = [x.get("name") or "nation" for x in [nation, *states, *cities] if x.get("gdp") != (x.get("yields") or {}).get("gold")]
    if split:
        r.fail(f"India: gdp and yields.gold differ for {_sample(split)}")
    # Income per person (another RBI table) × people ÷ GSDP: 0.82–0.95 for every state, so a swapped or mis-scaled row shows.
    lo, hi = want["nsdp_ratio"]
    odd = [s.get("abbr") for s in states if is_num(s.get("gdp")) and s["gdp"] and is_num(s.get("pc_nsdp"))
           and not lo <= s["pc_nsdp"] * (s.get("population_2026") or 0) / s["gdp"] <= hi]
    if odd:
        r.fail(f"India: gdp and pc_nsdp do not fit together for {_sample(odd)}")

    # Cities
    kinds = Counter(c.get("kind") for c in cities)
    equal("urban agglomerations and towns", (kinds["ua"], kinds["town"]), (want["uas"], want["towns"]))
    unlike = [c.get("name") for c in cities if c.get("metro") is not (c.get("kind") == "ua")]
    if unlike:
        r.fail(f"India: metro must be true for urban agglomerations only: {_sample(unlike)}")
    equal("capital", [c.get("name") for c in cities if c.get("capital") is True], ["Delhi"])
    small = [c.get("name") for c in cities if is_num(c.get("population")) and c["population"] < want["city_min"]]
    if small:
        r.fail(f"India: cities under {want['city_min']:,} people: {_sample(small)}")

    # District columns: 2011 districts all used, no figures where the Census could not count, no emptied column
    equal("2011 districts carried onto today's", len({c for x in districts for c in (x.get("census_2011") or "").split(";") if c}),
          want["districts_2011"])
    equal("district records without census data", len(districts) - len(counted), want["no_data"])
    from .build.counties import fields
    lost = [f["key"] for f in fields() if f["key"] not in (co.get("columns") or [])]
    if lost:
        r.fail(f"India: district columns missing: {', '.join(lost)}")
    if any(not x.get(k) for x in districts for k in ("code", "name", "state")):
        r.fail("India: a district row has no code, name or state")
    known = {"code", "name", "state", "land_km2", "method", "cell", "forest", "crop", "grass", "developed"}
    leaked = sorted({k for x in districts if x.get("method") is None for k, v in x.items() if v is not None and k not in known})
    if leaked:
        r.fail(f"India: figures for districts the Census could not count: {_sample(leaked)}")
    for k in co.get("columns") or []:
        vals = [x.get(k) for x in counted]
        gaps = sum(v is None for v in vals)
        most = want.get("column_nulls_by_key", {}).get(k, want["column_nulls"])
        if k != "city" and gaps > most:
            r.fail(f"India: district column {k} is null for {gaps} districts (at most {most} expected)")
        if vals and all(v in (0, None) for v in vals):
            r.fail(f"India: district column {k} is 0 or null everywhere")

    # The other layers are there, and not hollow
    lens_ids = {l.get("id") for l in (docs.get("lenses.json") or {}).get("lenses") or []}
    lost = [i for i in want["lenses"] if i not in lens_ids]
    if lost:
        r.fail(f"India: lenses not built: {', '.join(lost)}")
    if ctx:
        for l in (docs.get("lenses.json") or {}).get("lenses") or []:
            vals = [v for o, v in zip(ctx["owner"], l.get("values") or []) if o >= 0]
            if sum(v is None for v in vals) > 0.1 * len(vals):
                r.fail(f"India: lens {l.get('id')} has no value on {sum(v is None for v in vals)} of {len(vals)} land hexes")
    for (name, key), least in want["at_least"].items():
        part = (docs.get(name) or {}).get(key) or []
        n = sum(1 for v in part.values() if v) if isinstance(part, dict) else len(part)
        if n < least:
            r.fail(f"India: {name} {key} has {n} entries, expected at least {least}")
    aged = sum(1 for v in ((docs.get("citizens.json") or {}).get("cities") or {}).values() if v and v.get("age"))
    if aged < want["cities_with_age"]:
        r.fail(f"India: citizens.json has age rows for {aged} cities, expected at least {want['cities_with_age']}")

    if r.count("FAIL") == fails_before:
        r.ok(f"India: {want['states']} states + {want['uts']} UTs, {want['district_records']} district records, "
             f"{total(states, 'population') / 1e6:,.1f}M people (Census 2011) in nation, states and districts, {len(cities)} "
             f"cities, ₹{nation['gdp'] / 1e12:.0f} lakh crore GSDP, land area and all {len(docs)} files as expected")


# ---------------------------------------------------------------- data quality


def _interim(interim_dir: Path, name: str):
    p = interim_dir / f"{name}.json"
    return json.loads(p.read_text()) if p.exists() else None


def district_population(doc) -> dict[str, float]:
    """{district code: 2011 population} from counties.json (Census 2011 on today's districts), where known."""
    if not isinstance(doc, dict) or "code" not in (doc.get("columns") or []):
        return {}
    ci, pi = doc["columns"].index("code"), doc["columns"].index("population")
    return {row[ci]: row[pi] for row in doc.get("rows") or [] if is_num(row[pi])}


def district_cells(doc, ctx: dict) -> set:
    """Indices of the districts whose counties.json `cell` is an Indian land cell."""
    if not isinstance(doc, dict) or "cell" not in (doc.get("columns") or []) or not ctx.get("owner"):
        return set()
    ci = doc["columns"].index("cell")
    return {k for k, row in enumerate(doc.get("rows") or [])
            if is_int(row[ci]) and 0 <= row[ci] < ctx["n"] and ctx["owner"][row[ci]] >= 0}


def published_state_food(pca: dict | None) -> dict:
    """{state code: Food} from the census2011_pca interim, for 2011 states whose borders did not change (Lakshadweep,
    with no farm workers at all, publishes a real 0)."""
    from .build.census_districts import STATES_2011

    if not pca:
        return {}
    out = {}
    for old, rec in (pca.get("data", {}).get("states") or {}).items():
        new = STATES_2011.get(old)
        if isinstance(new, (list, tuple)) and len(new) == 1:
            new = new[0]
        if isinstance(new, str):
            t = rec.get("total", rec)
            out[new] = {"food": (t.get("MAIN_CL_P") or 0) + (t.get("MAIN_AL_P") or 0)}
    return out


def density_tolerance(samples) -> float:
    """A fresh clone (CI) has no data/interim, so no land share of the coast's hexes: they count as all land, 1.7% too much."""
    return CONSERVATION_TOLERANCE if samples else 0.03


def quality_density(r: Report, ctx: dict, lenses: dict, samples, county_pop: dict[str, float]) -> float | None:
    """Σ density × land area over land cells vs the population total of the map's districts. Returns the ratio."""
    dens = next((l for l in lenses.get("lenses", []) if isinstance(l, dict) and l.get("id") == "density"), None)
    if not dens or not isinstance(dens.get("values"), list) or len(dens["values"]) != ctx["n"] or not ctx["owner"]:
        r.note("density conservation: no usable density lens")
        return None
    if not county_pop:
        r.note("density conservation: no district populations (counties.json missing)")
        return None
    hex_area = 1.5 * math.sqrt(3) * ctx["grid"]["radius"] ** 2
    total = 0.0
    for i, v in enumerate(dens["values"]):
        if v is None or ctx["owner"][i] < 0:
            continue
        s = samples[i] if samples and i < len(samples) else None
        land = sum(1 for k in s if k >= 0) / len(s) if s else 1.0
        total += v * hex_area * land
    census_total = sum(county_pop.values())
    ratio = total / census_total
    tolerance = density_tolerance(samples)
    msg = (f"density conservation: Σ density × land area = {total / 1e6:.1f}M vs district census total {census_total / 1e6:.1f}M "
           f"({ratio:.2%}; tolerance ±{tolerance:.1%}; land share {'from _world samples' if samples else 'assumed 1'})")
    (r.ok if abs(ratio - 1) <= tolerance else r.warn)(msg)
    return ratio


def quality_cities(r: Report, ctx: dict, cities: list) -> None:
    owner = ctx["owner"]
    if owner:
        wet = [(c["name"], c.get("population")) for c in cities if is_int(c.get("cell")) and 0 <= c["cell"] < ctx["n"] and owner[c["cell"]] < 0]
        (r.warn if wet else r.ok)(f"cities on non-land cells: {len(wet)}" + (f" ({_sample([n for n, _ in wet], 8)})" if wet else ""))
    by_cell = defaultdict(list)
    for c in cities:
        by_cell[c.get("cell")].append(c.get("name"))
    shared = {cell: names for cell, names in by_cell.items() if len(names) > 1}
    (r.warn if shared else r.ok)(
        f"cells holding more than one city: {len(shared)}" + (f" ({_sample(['+'.join(v) for v in shared.values()], 6)})" if shared else ""))


def quality_null_yields(r: Report, name: str, rows: list, published: dict | None = None, checked: bool = True) -> None:
    """Null and zero yields. A zero is a WARN (a stand-in for unknown?) unless `published`
    ({row id: {yield key: value}}, recomputed from the census interim) shows the source said 0 too."""
    nulls, zeros, confirmed = Counter(), Counter(), Counter()
    for row in rows:
        src = (published or {}).get(row.get("id") or row.get("code")) or {}
        for k, v in (row.get("yields") or {}).items():
            if v is None:
                nulls[k] += 1
            elif v == 0:
                (confirmed if src.get(k) == 0 else zeros)[k] += 1
    r.note(f"{name} null yields: {dict(nulls) or 'none'}")
    if confirmed:
        r.note(f"{name} yields of 0 published as 0 by the source: {dict(confirmed)}")
    if zeros and checked:
        r.warn(f"{name} yields exactly 0 (a stand-in for unknown?): {dict(zeros)}")
    elif zeros:
        r.note(f"{name} yields exactly 0, not compared with the census (no data/interim here): {dict(zeros)}")


def published_city_yields(pca: dict | None) -> dict:
    """{city id: Food} as the census2011_pca interim publishes it, to tell a real 0 (a city with no farm workers)
    from a stand-in for unknown."""
    if not pca:
        return {}
    return {u["id"]: {"food": (u.get("MAIN_CL_P") or 0) + (u.get("MAIN_AL_P") or 0)}
            for u in (pca.get("data", {}).get("uas") or [])}


def quality_growth(r: Report, name: str, rows: list) -> None:
    """How many rows have a growth rate (cities have none: there are no city projections)."""
    have = [row["growth"] for row in rows if is_num(row.get("growth"))]
    if not rows:
        return
    years = next((row.get("growth_years") for row in rows if row.get("growth_years")), None)
    span = f" {years[0]}→{years[1]}" if isinstance(years, list) and len(years) == 2 else ""
    rng = f", range {min(have):+.1%} … {max(have):+.1%}" if have else ""
    r.note(f"{name} growth{span}: {len(have)} of {len(rows)} have a rate{rng}")


def quality_rivers(r: Report, ctx: dict) -> None:
    W, H = ctx["width"], ctx["height"]
    if not (is_num(W) and is_num(H)):
        return
    outside_all, stray = [], 0
    for rv in ctx["rivers"]:
        pts = rv.get("pts") if isinstance(rv, dict) else None
        if not isinstance(pts, list):
            continue
        inside = [0 <= pts[j] <= W and 0 <= pts[j + 1] <= H for j in range(0, len(pts) - 1, 2)]
        if not any(inside):
            outside_all.append(rv.get("name"))
        stray += inside.count(False)
    if outside_all:
        r.warn(f"rivers entirely outside the map: {len(outside_all)} ({_sample(outside_all)})")
    elif stray:
        r.warn(f"rivers: {stray} vertices outside the map (contract says clipped)")
    else:
        r.ok(f"rivers: all {len(ctx['rivers'])} inside the map")


def quality_counties(r: Report, ctx: dict, world_interim: dict | None, county_pop: dict[str, float],
                     ratio: float | None = None, placed: set | None = None) -> None:
    """Districts with census population that no hex sample hits and that counties.json does not anchor on land.

    A group of such districts is a WARN unless the density lens conserves population to
    within the smaller of the tolerance and half that group's share. Dropping the group
    would move the ratio by its whole share, so only then is the ratio evidence that
    (at least most of) them are placed.
    """
    if not world_interim or "county_samples" not in world_interim:
        r.note("district coverage: _world interim missing")
        return
    codes = world_interim.get("counties") or [c.get("code") for c in ctx["counties"]]
    hit = {k for s in world_interim["county_samples"] for k in s if k >= 0}
    hit |= {k for k in (world_interim.get("county") or []) if is_int(k) and k >= 0}
    if placed:  # districts that counties.json anchors on an Indian land cell (by their centre)
        hit |= placed
    unsampled = [(codes[k], county_pop[codes[k]]) for k in range(len(codes)) if k not in hit and codes[k] in county_pop]
    if not unsampled:
        r.ok("district coverage: every district with census population is hit by a hex sample or anchored on a land cell")
        return
    total_pop = sum(county_pop.values())

    def consistent(pop: float) -> bool:
        return ratio is not None and abs(ratio - 1) < min(CONSERVATION_TOLERANCE, pop / total_pop / 2)

    un_pop = sum(p for _, p in unsampled)
    (r.note if consistent(un_pop) else r.warn)(
        f"district coverage: {len(unsampled)} districts ({un_pop / 1e6:.2f}M people, {un_pop / total_pop:.2%}) are hit by no sample; "
        + ("the density ratio is consistent with them being placed by their centre" if consistent(un_pop)
           else "the density ratio cannot confirm they are placed (builders must place them by their centre)"))


def check_floods(r: Report, doc, ctx: dict | None, source_ids: set | None, counties, india: dict | None) -> None:
    """floods.json: one lens (checked like those of lenses.json) and one district column, in counties.json's row order."""
    if not need_keys(r, "floods.json", doc, ["vintage", "license", "field", "values", "lens"]):
        return
    before = r.count("FAIL")
    lens, field, values = doc["lens"], doc["field"], doc["values"]
    group = {"id": lens.get("group"), "name": "-"}
    inner = Report(quiet=True)
    check_lenses(inner, {"vintage": doc["vintage"], "groups": [group], "lenses": [lens]}, ctx, source_ids)
    for level, msg in inner.lines:
        if level in ("WARN", "FAIL"):
            (r.warn if level == "WARN" else r.fail)(msg.replace("lenses.json", "floods.json"))
    if "CC BY-NC" not in doc["license"] or not lens.get("note") or lens.get("id") != "floods":
        r.fail("floods.json: needs its CC BY-NC licence, and a lens 'floods' with a note")
    if not isinstance(field, dict) or not {"key", "label", "format", "unit", "higher_is", "source", "description"} <= field.keys():
        r.fail("floods.json: field needs the keys of a counties.json field")
    if not isinstance(values, list) or any(v is not None and not is_num(v) for v in values):
        r.fail("floods.json: values must be numbers or null")
    elif isinstance(counties, dict) and len(values) != len(counties.get("rows") or []):
        r.fail("floods.json: needs one value for each counties.json row")
    elif india and (sum(v is None for v in values) > india["column_nulls"] or not any(values)):
        r.fail(f"India: floods.json has no value for {sum(v is None for v in values)} districts")
    if r.count("FAIL") == before:
        r.ok(f"floods.json: {sum(v is not None for v in values)} of {len(values)} districts, and the floods lens ({doc['license']})")


def check_ages(r: Report, doc, counties) -> None:
    """ages.json: every list is men and then women of the same groups, and the districts of 2011 and the states of today both add up to India."""
    name = "ages.json"
    if not need_keys(r, name, doc, ["vintage", "license", "groups", "unknown", "states", "districts"]):
        return
    before, size = r.count("FAIL"), 2 * len(doc["groups"])
    lists = {**doc["states"], **doc["districts"]}
    if bad := [k for k, v in lists.items() if len(v) != size or not all(isinstance(x, int) and x >= 0 for x in v)]:
        r.fail(f"{name}: needs {size} whole numbers for {bad[:5]}")
        return
    india = doc["states"].get("IN")
    for what in ("states", "districts"):
        if [sum(v[i] for k, v in doc[what].items() if k != "IN") for i in range(size)] != india:
            r.fail(f"{name}: the {what} do not add up to India")
    if isinstance(counties, dict):
        at = counties["columns"].index("census_2011")
        if lost := {p for row in counties["rows"] for p in (row[at] or "").split(";") if p} - set(doc["districts"]):
            r.fail(f"{name}: no figures for the 2011 districts {sorted(lost)[:5]}")
    if r.count("FAIL") == before:
        r.ok(f"{name}: {len(doc['states']) - 1} states and {len(doc['districts'])} districts of 2011, both add up to India")


def check_landslides(r: Report, doc, ctx: dict | None, source_ids: set | None, counties) -> None:
    """landslides.json: like floods.json, with the 147 ranks of the atlas."""
    name = "landslides.json"
    if not need_keys(r, name, doc, ["vintage", "license", "field", "values", "lens"]):
        return
    before, values = r.count("FAIL"), doc["values"]
    inner = Report(quiet=True)
    check_lenses(inner, {"vintage": doc["vintage"], "groups": [{"id": "hazards", "name": "-"}], "lenses": [doc["lens"]]}, ctx, source_ids)
    for level, msg in inner.lines:
        if level in ("WARN", "FAIL"):
            (r.warn if level == "WARN" else r.fail)(msg.replace("lenses.json", name))
    if "no commercial use" not in doc["license"] or not doc["lens"].get("note") or doc["lens"].get("id") != "landslides":
        r.fail(f"{name}: needs its terms, and a lens 'landslides' with a note")
    if isinstance(counties, dict) and len(values) != len(counties.get("rows") or []):
        r.fail(f"{name}: needs one value for each counties.json row")
    if any(v is not None and not (isinstance(v, int) and 1 <= v <= 147) for v in values + doc["lens"]["values"]):
        r.fail(f"{name}: ranks must be whole numbers from 1 to 147, or null")
    if r.count("FAIL") == before:
        r.ok(f"{name}: {sum(v is not None for v in values)} of {len(values)} districts ranked ({doc['license']})")


def check_survey6(r: Report, doc, ctx: dict | None, source_ids: set | None, counties) -> None:
    """nfhs6.json: four lenses (checked like those of lenses.json), and the same four figures for the districts, the states and India."""
    if not need_keys(r, "nfhs6.json", doc, ["vintage", "years", "terms", "columns", "fields", "rows", "states", "nation", "lenses"]):
        return
    before = r.count("FAIL")
    inner = Report(quiet=True)
    check_lenses(inner, {"vintage": doc["vintage"], "groups": [{"id": "health", "name": "-"}], "lenses": doc["lenses"]}, ctx, source_ids)
    for level, msg in inner.lines:
        if level in ("WARN", "FAIL"):
            (r.warn if level == "WARN" else r.fail)(msg.replace("lenses.json", "nfhs6.json"))
    figures = [lens.get("id") for lens in doc["lenses"]]
    if doc["columns"] != [*figures, "nfhs6_match"] or [f.get("key") for f in doc["fields"]] != doc["columns"]:
        r.fail("nfhs6.json: columns and fields must be the lenses' ids, then nfhs6_match")
    elif "provisional" not in doc["terms"] or "Copyright-Policy" not in doc["terms"] or not all(lens.get("note") for lens in doc["lenses"]):
        r.fail("nfhs6.json: needs IIPS's terms, the word provisional, and a note on every lens")
    elif any(len(row) != len(doc["columns"]) or not _shares(dict(zip(doc["columns"], row))) for row in doc["rows"]):
        r.fail("nfhs6.json rows: shares must be 0..1, changes −1..1, or null")
    elif isinstance(counties, dict) and len(doc["rows"]) != len(counties.get("rows") or []):
        r.fail("nfhs6.json: needs one row for each counties.json row")
    if not all(set(s) == set(figures) and _shares(s) for s in (*doc["states"].values(), doc["nation"])):
        r.fail("nfhs6.json: each state and the nation needs the four figures")
    if r.count("FAIL") == before:
        r.ok(f"nfhs6.json: {sum(row[0] is not None for row in doc['rows'])} of {len(doc['rows'])} districts, {len(doc['states'])} states ({doc['vintage']})")


def check_more_lenses(r: Report, doc, ctx: dict | None, source_ids: set | None, counties, name: str = "more_lenses.json",
                      extra: tuple = (), most: float = 100, terms: tuple = ("provisional", "Copyright-Policy")) -> None:
    """more_lenses.json and newer.json: the lenses written out for every hex are checked like those of lenses.json; then the districts' figures.
    extra: the columns that no lens shows; most: the largest figure that is not a share; terms: what the terms must say."""
    if not need_keys(r, name, doc, ["vintage", "terms", "groups", "columns", "fields", "rows", "lenses"]):
        return
    before, owner = r.count("FAIL"), (ctx or {}).get("owner") or []
    land, abbrs = sum(o >= 0 for o in owner), [s["abbr"] for s in (ctx or {}).get("states") or []]
    lenses = []
    for lens in doc["lenses"]:
        if ("land" in lens) == ("states" in lens) or not lens.get("note"):
            r.fail(f"{name} {lens.get('id')}: needs a note, and either land or states")
        elif ctx is None or not owner:
            lenses.append({**lens, "values": []})
        elif "land" in lens and len(lens["land"]) != land:
            r.fail(f"{name} {lens['id']}: land needs {land} values, got {len(lens['land'])}")
        elif "states" in lens and set(lens["states"]) != set(abbrs):
            r.fail(f"{name} {lens['id']}: states needs every state and union territory once")
        else:
            hexes = iter(lens.get("land", []))
            lenses.append({**lens, "values": [None if o < 0 else next(hexes) if "land" in lens else lens["states"][abbrs[o]] for o in owner]})
    inner = Report(quiet=True)
    groups = {g["id"]: {"id": g["id"], "name": g["name"]} for g in doc["groups"]} | {
        g: {"id": g, "name": "-"} for g in ("people", "knowledge", "health", "homes", "farming", "land")}
    check_lenses(inner, {"vintage": doc["vintage"], "groups": list(groups.values()), "lenses": lenses}, ctx, source_ids)
    for level, msg in inner.lines:
        if level in ("WARN", "FAIL"):
            (r.warn if level == "WARN" else r.fail)(msg.replace("lenses.json", name))
    if doc["columns"] != [lens["id"] for lens in doc["lenses"] if "land" in lens] + list(extra) or [f.get("key") for f in doc["fields"]] != doc["columns"]:
        r.fail(f"{name}: columns and fields must be the ids of the lenses with land, in their order, then {list(extra)}")
    else:
        limits = [1 if f["format"] == "pct" else {"household_size": 20}.get(f["key"], most) for f in doc["fields"]]
        if any(len(row) != len(limits) or any(v is not None and not (is_num(v) and 0 <= v <= m) for v, m in zip(row, limits)) for row in doc["rows"]):
            r.fail(f"{name} rows: shares must be 0..1, people per home up to 20, other figures up to {most}, or null")
    if isinstance(counties, dict) and len(doc["rows"]) != len(counties.get("rows") or []):
        r.fail(f"{name}: needs one row for each counties.json row")
    if not all(t in doc["terms"] for t in terms):
        r.fail(f"{name}: the terms must say {' and '.join(terms)}")
    if r.count("FAIL") == before:
        r.ok(f"{name}: {len(doc['columns'])} lenses with a figure per district, {len(doc['lenses']) - len(doc['columns'])} per state")


def _shares(rec: dict) -> bool:
    return all(v is None or k == "nfhs6_match" or (is_num(v) and (-1 if k.endswith("_change") else 0) <= v <= 1) for k, v in rec.items())


def quality_lens_nulls(r: Report, ctx: dict, lenses: dict) -> None:
    if not ctx["owner"]:
        return
    land = [i for i, o in enumerate(ctx["owner"]) if o >= 0]
    for lens in lenses.get("lenses", []):
        vals = lens.get("values") if isinstance(lens, dict) else None
        if not isinstance(vals, list) or len(vals) != ctx["n"] or not land:
            continue
        share = sum(1 for i in land if vals[i] is None) / len(land)
        (r.warn if share > LENS_NULL_WARN else r.ok)(f"lens {lens.get('id')}: {share:.1%} of {len(land)} Indian land cells are null (warn above {LENS_NULL_WARN:.0%})")


# ---------------------------------------------------------------- entry point


def _load(r: Report, web_dir: Path, name: str, required: bool):
    p = web_dir / name
    if not p.exists():
        (r.fail if required else r.note)(f"{name}: missing" + ("" if required else " (optional, skipped)"))
        return None
    try:
        doc = json.loads(p.read_text())
    except ValueError as exc:
        r.fail(f"{name}: invalid JSON ({exc})")
        return None
    if not isinstance(doc, (dict, list)) or not doc:
        r.fail(f"{name}: holds no data ({str(doc)[:20]})")
        return None
    return doc


def _guard(r: Report, what: str, fn, *args):
    """fn(r, *args); input too malformed for it to read is one FAIL line, so the rest of the report still prints."""
    try:
        return fn(r, *args)
    except Exception as exc:
        r.fail(f"{what}: too malformed to check ({type(exc).__name__}: {exc})")
        return None


LEVELS = ("PASS", "NOTE", "WARN", "FAIL")


def builder_checks() -> list[tuple[str, object]]:
    """(builder module name, check function) for every pipeline/build module that defines check(web_dir).

    Helpers without build() count too, so a module can check a file another builder writes.
    """
    import importlib
    import pkgutil

    from . import build as build_pkg

    out = []
    for m in sorted(pkgutil.iter_modules(build_pkg.__path__), key=lambda m: m.name):
        mod = importlib.import_module(f"{build_pkg.__name__}.{m.name}")
        fn = getattr(mod, "check", None)
        if callable(fn):
            out.append((m.name, fn))
    return out


def run_builder_checks(r: Report, web_dir: Path, checks=None) -> None:
    """Run each builder's check(web_dir) and add its lines to the report (prefixed with the builder name)."""
    checks = builder_checks() if checks is None else checks
    if not checks:
        return
    r.section("builder checks")
    for name, fn in checks:
        try:
            lines = fn(web_dir) or []
        except Exception as exc:  # a broken check must not hide the rest of the report
            r.fail(f"{name}: check() raised {type(exc).__name__}: {exc}")
            continue
        for item in lines:
            try:
                level, msg = item
            except (TypeError, ValueError):
                r.fail(f"{name}: check() returned {item!r}, expected (level, message)")
                continue
            level = str(level).upper()
            if level not in LEVELS:
                r.fail(f"{name}: unknown level {level!r} for: {msg}")
                continue
            r._add(level, f"{name}: {msg}")


def run(web_dir: Path = WEB_DATA, interim_dir: Path = INTERIM, quiet: bool = False, builder_checks_=None,
        pending: dict[str, str] | None = None, india: dict | None = INDIA) -> Report:
    """Run every check and return the report.

    builder_checks_: None = discover the builder check() functions (part 3); a list of (name, fn) to run those
    instead; [] to skip part 3.
    pending: {file name: TODO.md phase} of outputs whose builder is pending (build.PENDING): a missing one is a NOTE.
    india: the national totals to expect; None for a dataset that is not all of India (the tests' fixtures).
    """
    r = Report(quiet)
    pending = pending or {}
    r.section("contracts (docs/DATA_CONTRACTS.md v2)")
    for name in REQUIRED:
        if name in pending and not (web_dir / name).exists():
            r.note(f"{name}: not built yet (its builder is pending until {pending[name]} of TODO.md)")
    docs = {name: _load(r, web_dir, name, True) if not (name in pending and not (web_dir / name).exists()) else None
            for name in REQUIRED}
    # Optional for the browser and for a partial dataset; a build of all of India must have every file.
    docs.update({name: _load(r, web_dir, name, bool(india) and name not in pending) for name in OPTIONAL})
    if india:
        docs.update({name: _load(r, web_dir, name, True) for name in web_outputs(pending) if name not in docs})
    ctx = _guard(r, "world.json", check_world, docs["world.json"]) if docs["world.json"] is not None else None
    source_ids = _guard(r, "sources.json", check_sources, docs["sources.json"]) if docs["sources.json"] is not None else None
    yield_keys = (_guard(r, "nation.json", check_nation, docs["nation.json"]) if docs["nation.json"] is not None else None) or YIELD_KEYS
    city_ids = None
    if docs["cities.json"] is not None:
        _guard(r, "cities.json", check_cities, docs["cities.json"], ctx, yield_keys)
        if isinstance(docs["cities.json"], list):
            city_ids = {c["id"] for c in docs["cities.json"] if isinstance(c, dict) and isinstance(c.get("id"), str)}
    if docs["states.json"] is not None:
        _guard(r, "states.json", check_states, docs["states.json"], ctx, yield_keys)
    if docs["lenses.json"] is not None:
        _guard(r, "lenses.json", check_lenses, docs["lenses.json"], ctx, source_ids)
    if docs["resources.json"] is not None:
        _guard(r, "resources.json", check_resources, docs["resources.json"], ctx, source_ids, city_ids)
    if docs["counties.json"] is not None:
        _guard(r, "counties.json", check_counties, docs["counties.json"], ctx, city_ids)
    if docs["nfhs6.json"] is not None:
        _guard(r, "nfhs6.json", check_survey6, docs["nfhs6.json"], ctx, source_ids, docs["counties.json"])
    if docs["more_lenses.json"] is not None:
        _guard(r, "more_lenses.json", check_more_lenses, docs["more_lenses.json"], ctx, source_ids, docs["counties.json"])
    if docs["newer.json"] is not None:
        _guard(r, "newer.json", check_more_lenses, docs["newer.json"], ctx, source_ids, docs["counties.json"], "newer.json",
               ("population_2025",), 2e7, ("CC BY 4.0", "National Statistics"))
    if docs["landslides.json"] is not None:
        _guard(r, "landslides.json", check_landslides, docs["landslides.json"], ctx, source_ids, docs["counties.json"])
    if docs["ages.json"] is not None:
        _guard(r, "ages.json", check_ages, docs["ages.json"], docs["counties.json"])
    if docs["floods.json"] is not None:
        _guard(r, "floods.json", check_floods, docs["floods.json"], ctx, source_ids, docs["counties.json"], india)
    _guard(r, "growth", check_growth, docs)
    if india:
        _guard(r, "India", check_india, docs, ctx, india)

    r.section("data quality")
    if ctx is None:
        r.note("world.json unusable; skipping the data-quality report")
        run_builder_checks(r, web_dir, builder_checks_)
        return r
    wi, pca = _interim(interim_dir, "_world"), _interim(interim_dir, "census2011_pca")
    world_interim = wi.get("data") if wi else None
    county_pop = _guard(r, "district populations", lambda _, doc: district_population(doc), docs.get("counties.json")) or {}
    samples = world_interim.get("county_samples") if world_interim else None
    ratio = None
    if isinstance(docs["lenses.json"], dict):
        ratio = _guard(r, "density conservation", quality_density, ctx, docs["lenses.json"], samples, county_pop)
        if india and (ratio is None or abs(ratio - 1) > density_tolerance(samples)):
            r.fail("India: the density lens does not hold the census population")
        _guard(r, "quality lens nulls", quality_lens_nulls, ctx, docs["lenses.json"])
    if isinstance(docs["floods.json"], dict):
        _guard(r, "quality lens nulls", quality_lens_nulls, ctx, {"lenses": [docs["floods.json"].get("lens")]})
    _guard(r, "quality counties", quality_counties, ctx, world_interim, county_pop, ratio,
           _guard(r, "district cells", lambda _, doc: district_cells(doc, ctx), docs.get("counties.json")))
    if isinstance(docs["cities.json"], list):
        cities = [c for c in docs["cities.json"] if isinstance(c, dict)]
        _guard(r, "quality cities", quality_cities, ctx, cities)
        _guard(r, "quality null yields", quality_null_yields, "cities", cities, published_city_yields(pca), pca is not None or wi is not None)
        _guard(r, "quality growth", quality_growth, "cities", cities)
    if isinstance(docs["states.json"], list):
        states = [s for s in docs["states.json"] if isinstance(s, dict)]
        _guard(r, "quality null yields", quality_null_yields, "states", states, published_state_food(pca), pca is not None or wi is not None)
        _guard(r, "quality growth", quality_growth, "states/UTs", states)
        if isinstance(docs.get("counties.json"), dict):
            _guard(r, "quality state poverty", quality_state_poverty, states, docs["counties.json"])
            pca, sub = _interim(interim_dir, "census2011_pca"), _interim(interim_dir, "census2011_subdistricts")
            _guard(r, "quality district people", quality_district_people, docs["counties.json"], ((pca or {}).get("data") or {}).get("districts"),
                   ((sub or {}).get("data") or {}).get("published"))
    _guard(r, "quality rivers", quality_rivers, ctx)
    run_builder_checks(r, web_dir, builder_checks_)
    return r


def main(web_dir: Path = WEB_DATA, interim_dir: Path = INTERIM) -> int:
    from .build import BUILDERS, PENDING, pending_outputs
    from .core import stamps

    r = run(web_dir, interim_dir, pending=pending_outputs())
    if web_dir == WEB_DATA:
        old = stamps.outdated({n: m for n, m in BUILDERS.items() if n not in PENDING})
        if old:
            r.fail(f"web/data: made by older code than today's: run `pipeline build {' '.join(old)}`")
        else:
            r.ok("web/data: every file was made by today's code (pipeline/build/stamps.json)")
    print(f"\ncheck: {r.count('PASS')} pass, {r.count('WARN')} warn, {r.count('FAIL')} fail")
    return 1 if r.failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
