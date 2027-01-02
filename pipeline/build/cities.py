"""Cities = Census 2011 urban agglomerations (UAs) and towns of 1 lakh (100,000) people or more, at their main town.

The Census list has 298 UAs (a city and its contiguous suburbs, e.g. Greater Mumbai UA) and 170 towns outside any UA;
the UA's member towns play the part that a US metro's member counties played. Every number is the Census's own for
the UA (Primary Census Abstract), except:

* the industries other than farming (Production, Science, Culture and the jobs list) are not tabulated for UAs: the
  UA's main workers who are not cultivators or agricultural labourers are split in the proportions of the **urban**
  B-04 counts of the 2011 district(s) the UA lies in, weighted by the UA's people in each (≈, `jobs_estimated`);
* Gold is the state's GSDP times the UA's share of the state's people in 2011 (≈, `gdp_estimated`), see economy.py.

Position: GeoNames (no coordinates in the Census). The UA's name and its first member town are matched against
GeoNames names and their other spellings, among places in the UA's 2011 state(s) (a hex's state, by the map); the
biggest match wins. Places GeoNames misses are listed in POSITION (Wikipedia
coordinates); a GeoNames point counts as in a state if a hex within STATE_REACH rings belongs to it (coasts, borders). Each city keeps its true position (x, y) and gets
one land cell for its banner, as before: the cell under its point, snapped to the nearest Indian land cell when that is
water or foreign, and nudged up to 2 rings away when a bigger city already holds it.
"""

from __future__ import annotations

import json
import math
import re
import unicodedata

from ..core.geo import MapProjection
from ..core.hexgrid import HexGrid
from ..core.paths import WEB_DATA
from ..core.store import load_interim, load_interim_payload, write_web
from .census_districts import STATES_2011
from .economy import INDUSTRIES, YIELDS, census_state_pop, homes, jobs_from_b04, latest_gsdp, newest_common_year, profile, share_gold
from .sites import Sites
from .states import add_records, projected

REQUIRES = ["_world", "_census_districts", "census2011_pca", "census2011_b04", "geonames_cities", "rbi_gsdp",
            "population_projections", "niti_mpi"]
PRODUCES = ["cities.json", "nation.json"]

CAPITAL = "07-500100000"  # Delhi UA
# Census 2011 names → names in use today (official renamings since 2011) or the usual short form.
DISPLAY_NAME = {
    "Greater Mumbai": "Mumbai", "Bruhat Bangalore": "Bengaluru", "Ahmadabad": "Ahmedabad", "Gurgaon": "Gurugram",
    "Allahabad": "Prayagraj", "Mysore": "Mysuru", "Mangalore": "Mangaluru", "Belgaum": "Belagavi",
    "Gulbarga": "Kalaburagi", "Hubli-Dharwad": "Hubballi-Dharwad", "Bellary": "Ballari", "Shimoga": "Shivamogga",
    "Tumkur": "Tumakuru", "Ahmadnagar": "Ahilyanagar", "GVMC": "Visakhapatnam", "Nanded Waghala": "Nanded",
    "Raurkela": "Rourkela", "Medninagar": "Medininagar", "S.A.S. Nagar": "Mohali", "Bulandshahar": "Bulandshahr",
}
# Official renames after 2011 that a name shared with another city rules out of DISPLAY_NAME, keyed by city id;
# also told-apart names. Display only: the GeoNames lookup still uses the Census name. Source: each city's
# English Wikipedia article (read 2026-12-21).
DISPLAY_NAME_BY_ID = {
    "27-500200000": "Chhatrapati Sambhajinagar",  # Aurangabad, Maharashtra (2023); Aurangabad, Bihar keeps its name
    "27-802848": "Dharashiv",                     # Osmanabad (2023)
    "29-803051": "Vijayapura",                    # Bijapur (2014)
    "29-803109": "Hosapete",                      # Hospet (2014)
    "09-504900000": "Ayodhya",                    # Faizabad (2018; Faizabad and Ayodhya are one municipal corporation)
    "23-802346": "Narmadapuram",                  # Hoshangabad (2021)
    "09-506100000": "Pt. Deen Dayal Upadhyaya Nagar",  # Mughalsarai (2018)
    "28-502700000": "Rajamahendravaram",          # Rajahmundry (2015)
    "05-501100000": "Haridwar",                   # census spelling: Hardwar
    "29-803149": "Chikkamagaluru",                # Chikmagalur (2014)
    "35-804041": "Sri Vijaya Puram",              # Port Blair (2024), https://pib.gov.in/PressReleasePage.aspx?PRID=2054647
    "06-500300000": "Ambala Cantonment",          # Ambala UA: Ambala Cantt. and Ambala Sadar
    "06-800365": "Ambala City",                   # Ambala (M Cl), a separate town
}
# Census names that GeoNames spells otherwise (and that DISPLAY_NAME does not already cover).
ALIAS = {"Chilakaluripet": "Chilakalurupet", "Ahmadnagar": "Ahilyanagar"}
# Towns GeoNames cities15000 lacks: (lon, lat) from the English Wikipedia article's coordinates, read through
# https://en.wikipedia.org/w/api.php?action=query&prop=coordinates&titles=<article> on 2026-12-20.
POSITION: dict[str, tuple[float, float]] = {
    "08-500800000": (76.71594, 26.47171),  # Gangapur City
    "19-502400000": (88.52, 23.08),        # Chakdaha
    "19-503000000": (88.297085, 22.681041),  # Dankuni
    "32-501000000": (76.33, 10.3),         # Chalakudy
    "32-501200000": (76.59542, 10.0683),   # Kothamangalam, Kerala
    "34-500100000": (79.82902833, 11.93401361),  # Puducherry ("Pondicherry"; its hex is drawn as Tamil Nadu)
    # Ballia, Uttar Pradesh: GeoNames has only a Ballia in Bihar; Wikidata Q7180187 coordinate (P625),
    # https://www.wikidata.org/wiki/Special:EntityData/Q7180187.json
    "09-505900000": (84.151944444444, 25.7625),
}
# Cities whose point falls on a hex of the wrong half of the old Andhra Pradesh (2011 state code 28).
STATE_OF = {"28-505100000": "IN-AP"}  # Kurnool, on the Telangana border: its 2011 district (552) is all in Andhra Pradesh
STATE_REACH = 2  # a GeoNames point counts as in a state if a hex of it lies within this many rings (borders, coasts)
FOOTPRINT_RINGS = [(5_000_000, 2), (1_000_000, 1)]  # cities of at least this many people take this many rings
FOOTPRINT_DEVELOPED = 30  # % built-up (world pct.developed) for a neighbouring hex to join a footprint
PEERS = 5
RANK_KEYS = ["population", "gdp", "growth"] + [y["key"] for y in YIELDS]
STATUS = re.compile(r"\s*\((?:[^()]*)\)\s*$")  # "(M Corp.)", "(M Cl + OG)", "(CT)" …


def clean_name(name: str) -> str:
    """'Greater Mumbai UA' → 'Greater Mumbai'; 'Ludhiana (M Corp.)' → 'Ludhiana'; '(a) Srinagar (M Corp.+OG)' →
    'Srinagar'."""
    name = re.sub(r"^\([a-z]+\)\s*", "", " ".join(name.split()))
    name = re.sub(r"\s+U\.?\s*A\.?$", "", name)
    while STATUS.search(name):
        name = STATUS.sub("", name)
    return name.strip()


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z]", "", s)


def ring_search(grid: HexGrid, start: int, max_rings: int):
    """Yield (ring, cell) for every cell within `max_rings` steps of `start`, nearest rings first."""
    seen = {start}
    frontier = [start]
    yield 0, start
    for ring in range(1, max_rings + 1):
        nxt = []
        for c in frontier:
            for n in grid.neighbours(c):
                if n not in seen:
                    seen.add(n)
                    nxt.append(n)
                    yield ring, n
        frontier = nxt


def nearest_land(grid: HexGrid, owner: list[int], cell: int, x: float, y: float, state: int, max_rings=8):
    """Nearest Indian land cell to (x, y), preferring `state`: the first ring with land, plus one more."""
    found_ring = None
    best = None
    for ring, c in ring_search(grid, cell, max_rings):
        if found_ring is not None and ring > found_ring + 1:
            break
        if owner[c] < 0:
            continue
        found_ring = ring if found_ring is None else found_ring
        cx, cy = grid.center(*grid.col_row(c))
        score = (owner[c] != state, math.hypot(cx - x, cy - y))
        if best is None or score < best[0]:
            best = (score, c)
    return best[1] if best else -1


def free_cell(grid: HexGrid, owner, taken: set, cell: int, x: float, y: float, state: int, max_rings=2):
    """Nearest untaken land cell within `max_rings`, preferring `state`; None if there is none."""
    best = None
    for ring, c in ring_search(grid, cell, max_rings):
        if owner[c] < 0 or c in taken:
            continue
        cx, cy = grid.center(*grid.col_row(c))
        score = (owner[c] != state, math.hypot(cx - x, cy - y))
        if best is None or score < best[0]:
            best = (score, c)
    return best[1] if best else None


def add_ranks(cities: list[dict]) -> None:
    """ranks: 1 = highest among all cities, null where the value is null (cities are sorted by population,
    so ties keep population order). peers: the PEERS cities closest in population (by ratio)."""
    def value(c, key):
        if key in ("population", "gdp", "growth"):
            return c.get(key)
        return c["yields"].get(key)

    for c in cities:
        c["ranks"] = {}
    for key in RANK_KEYS:
        have = [c for c in cities if value(c, key) is not None]
        have.sort(key=lambda c: -value(c, key))  # stable: ties stay in population order
        for r, c in enumerate(have, 1):
            c["ranks"][key] = r
        for c in cities:
            c["ranks"].setdefault(key, None)
    for i, c in enumerate(cities):
        lp = math.log(c["population"])
        near = sorted((abs(math.log(o["population"]) - lp), j) for j, o in enumerate(cities) if j != i)
        c["peers"] = [cities[j]["id"] for _, j in near[:PEERS]]


def city_jobs(ua: dict, b04: dict) -> dict[str, int | None]:
    """≈ main workers per industry for a UA: its own cultivators and agricultural labourers (PCA), and its other
    main workers split like the urban B-04 workers of its 2011 districts (weighted by the UA's people in each)."""
    farm = {"cultivators": ua["MAIN_CL_P"], "agri_labourers": ua["MAIN_AL_P"]}
    rest = (ua["MAINWORK_P"] or 0) - sum(v or 0 for v in farm.values())
    total_pop = sum(ua["district_pop"].values()) or 1
    mix = dict.fromkeys(INDUSTRIES, 0.0)
    for dt, pop in ua["district_pop"].items():
        urban = b04.get(dt, {}).get("urban")
        if not urban:
            continue
        jobs = jobs_from_b04(urban)
        other = {k: v for k, v in jobs.items() if k not in farm}
        n = sum(other.values())
        for k, v in other.items():
            mix[k] += (pop / total_pop) * (v / n if n else 0)
    weight = sum(v for k, v in mix.items() if k not in farm)
    out = dict(farm)
    for k in INDUSTRIES:
        if k not in farm:
            out[k] = round(rest * mix[k] / weight) if weight else None
    return out


def locate(ua: dict, by_name: dict[str, list[dict]], allowed_states: set[str], states_near) -> tuple[dict | None, str]:
    """The GeoNames place for a UA: its name, then its first member town, in its own state(s); biggest wins."""
    names = [clean_name(ua["name"])] + [clean_name(t) for t in ua["towns"][:1]]
    names = [ALIAS.get(n) or DISPLAY_NAME[n] for n in names if n in DISPLAY_NAME or n in ALIAS] + names
    for n in names:
        for part in [n] + re.split(r"[-/]", n)[:1]:
            hits = [p for p in by_name.get(norm(part), []) if states_near(p["lon"], p["lat"]) & allowed_states]
            if hits:
                return max(hits, key=lambda p: p["population"]), part
    return None, ""


def add_districts(cities: list[dict], sites, counties: list[dict]) -> None:
    """Give every city `district`: the code of today's district its main town stands in, by the town's own position. Its hex
    (`counties`) is 16 km wide and can belong to the district across the river (Tezpur's is Nagaon's)."""
    for c in cities:
        here = next((k for a in c["states"] if (k := sites.district_of(c["x"], c["y"], a)) is not None), None)
        c["district"] = counties[here]["code"] if here is not None else None


def build() -> None:
    world = load_interim("_world")
    pca_payload = load_interim_payload("census2011_pca")
    pca = pca_payload["data"]
    b04 = load_interim("census2011_b04")["districts"]
    geo = load_interim("geonames_cities")["places"]
    rbi_payload = load_interim_payload("rbi_gsdp")
    rbi = rbi_payload["data"]
    proj_payload = load_interim_payload("population_projections")
    projections = proj_payload["data"]
    census = load_interim("_census_districts")
    proj = MapProjection(**world["projection"])
    grid = HexGrid(**world["grid"])
    owner = world["owner"]
    state_codes = world["states"]
    abbr = {code: code.removeprefix("IN-") for code in state_codes}

    by_name: dict[str, list[dict]] = {}
    for p in geo:
        for n in {p["name"], p["ascii"], *p["alt"]}:
            by_name.setdefault(norm(n), []).append(p)

    def states_near(lon, lat) -> set[str]:
        """States/UTs with a hex within STATE_REACH rings of the point (tolerates borders and coasts)."""
        c = grid.cell_at(*proj(lon, lat))
        if c < 0:
            return set()
        return {state_codes[owner[n]] for _, n in ring_search(grid, c, STATE_REACH) if owner[n] >= 0}

    # A state's Census 2011 population on the borders of 2021 (the sum of its districts, as counties.json and
    # states.json have it), so the Gold shares use one denominator everywhere.
    meta = json.loads((WEB_DATA / "world.json").read_text())
    state_pop = census_state_pop(census["districts"], {c["code"]: c["state"] for c in meta["counties"]})
    gold_of = {code: latest_gsdp(rbi, code) for code in state_codes}

    cities, unplaced, fallback = [], [], []
    for ua in pca["uas"]:
        allowed = set(STATES_2011.get(ua["state"], []))
        name = clean_name(ua["name"])
        if ua["id"] in POSITION:
            lon, lat = POSITION[ua["id"]]
        else:
            place, matched = locate(ua, by_name, allowed, states_near)
            if place is None:
                unplaced.append(ua["name"])
                continue
            if norm(matched) != norm(name):
                fallback.append(f"{name}→{place['name']}")
            lon, lat = place["lon"], place["lat"]
        x, y = proj(lon, lat)
        cell = grid.cell_at(x, y)
        st = state_codes[owner[cell]] if cell >= 0 and owner[cell] >= 0 else None
        st = STATE_OF.get(ua["id"], st)
        if st not in allowed:  # on the coast or just across a state line: the nearest hex of its own state(s)
            near = [(r, state_codes[owner[n]]) for r, n in ring_search(grid, max(cell, 0), 4)
                    if owner[n] >= 0 and state_codes[owner[n]] in allowed]
            st = near[0][1] if near else sorted(allowed)[0]
        gold, year = gold_of[st]
        pop26, growth, years = projected(projections["states"].get(st))
        jobs = city_jobs(ua, b04)
        econ = profile(ua, jobs, gold=share_gold(gold, ua["TOT_P"], state_pop[st]), gold_year=year,
                       gold_estimated=True)
        cities.append({
            "id": ua["id"],
            "name": DISPLAY_NAME_BY_ID.get(ua["id"]) or DISPLAY_NAME.get(name, name),
            "full": ua["name"] if ua["kind"] == "ua" else f"{ua['name']} (town)",
            "kind": ua["kind"],
            "states": [abbr[st]],
            "metro": ua["kind"] == "ua",
            "capital": ua["id"] == CAPITAL,
            "x": round(x, 1),
            "y": round(y, 1),
            "cell": cell,
            **econ,
            "jobs_estimated": True,
            "population_2026": round(ua["TOT_P"] * (1 + growth)) if growth is not None else None,
            "growth": None,
            "growth_years": years,
            "towns": [clean_name(t) for t in ua["towns"]],
            "districts_2011": sorted(ua["district_pop"]),
            "pop_series": None,
        })
    cities.sort(key=lambda c: -c["population"])

    # Banner cells: on Indian land, one city per cell where possible (bigger cities choose first).
    state_index = {code: i for i, code in enumerate(state_codes)}
    taken: set[int] = set()
    snapped, pulled, moved, shared = [], [], [], []
    for c in cities:
        state = state_index["IN-" + c["states"][0]]
        cell = c["cell"]
        if cell < 0 or owner[cell] < 0:
            cell = nearest_land(grid, owner, max(cell, 0), c["x"], c["y"], state)
            snapped.append(c["name"])
        elif owner[cell] != state:
            # A border town whose point falls just across the line (Panchkula, Mohali by Chandigarh): pull it back
            # into its own state if that state has a free cell within 2 rings.
            alt = free_cell(grid, owner, taken, cell, c["x"], c["y"], state)
            if alt is not None and owner[alt] == state:
                cell = alt
                pulled.append(c["name"])
        if cell in taken:
            alt = free_cell(grid, owner, taken, cell, c["x"], c["y"], state)
            if alt is None:
                shared.append(c["name"])
            else:
                cell = alt
                moved.append(c["name"])
        taken.add(cell)
        c["cell"] = cell

    # Footprint: the banner cell plus, for big cities, neighbouring Indian hexes that are mostly built up.
    developed = world["pct"]["developed"]
    county_code = world["counties"]
    for c in cities:
        rings = next((r for p, r in FOOTPRINT_RINGS if c["population"] >= p), 0)
        cells = {c["cell"]}
        for _, n in ring_search(grid, c["cell"], rings):
            if owner[n] >= 0 and developed[n] >= FOOTPRINT_DEVELOPED:
                cells.add(n)
        c["footprint"] = sorted(cells)
        c["counties"] = sorted({county_code[world["county"][k]] for k in cells if world["county"][k] >= 0})
    add_districts(cities, Sites(load_interim("_world"), cities=[]), meta["counties"])
    add_ranks(cities)

    print(f"    {len(cities)} cities ({sum(c['kind'] == 'ua' for c in cities)} UAs, "
          f"{sum(c['kind'] == 'town' for c in cities)} towns)")
    for label, items in (
        ("not placed (no GeoNames match; add to POSITION)", unplaced),
        ("placed by their member town or another spelling", fallback),
        ("snapped off water/foreign cells", snapped),
        ("pulled back across a state line into their own state", pulled),
        ("moved to a free neighbouring cell", moved),
        ("still sharing a cell", shared),
    ):
        if items:
            print(f"    {len(items)} {label}: {', '.join(items[:10])}{' …' if len(items) > 10 else ''}")

    # The nation: Census 2011 totals; Gold = the sum of the states' GSDP for the newest common year.
    n_rec = pca["nation"]
    year = newest_common_year(rbi)
    gsdp = [r.get(year) for r in rbi["gsdp"].values() if r.get(year) is not None]
    nat_jobs = jobs_from_b04(add_records([r["b04"]["total"] for r in census["districts"] if r["b04"]]))
    nation = profile(n_rec["total"], nat_jobs, urban=n_rec["urban"], gold=sum(gsdp), gold_year=year)
    pop26, growth, years = projected(projections["nation"])
    nation.update({"population_2026": pop26, "growth": growth, "growth_years": years,
                   "gdp_states": len(gsdp),
                   **homes([r["hl"] for r in census["districts"]], load_interim("niti_mpi")["nation"])})
    write_web("cities.json", cities)
    write_web("nation.json", {
        "vintage": pca_payload["vintage"],
        "year": 2011,
        "gdp_vintage": f"{rbi_payload['vintage']}; GSDP {year}",
        "projection_vintage": proj_payload["vintage"],
        "currency": "INR",
        "nation": nation,
        "yields": [{k: v for k, v in y.items() if k != "industries"} | {"industries": y["industries"]} for y in YIELDS],
        "industries": {k: label for k, (label, _) in INDUSTRIES.items()},
        "gdp_industries": {},
    })
