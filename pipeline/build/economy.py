"""The game-concept → real-data mapping for India, in one place (helper module, no build()).

Each yield is defined once here and exported to the browser (nation.json `yields`), so the UI and the Almanac
describe exactly what was computed. Every number traces to a public table:

* Food       = main cultivators + main agricultural labourers (Census 2011 Primary Census Abstract).
* Production = main workers in mining, manufacturing (household industry and other) and construction (B-04).
* Gold       = Gross State Domestic Product at current prices (RBI Handbook, from MoSPI); below state level it is
               the state's GSDP shared out by population (≈), see `share_gold`.
* Science    = main workers in information & communication and in finance, real estate and professional,
               scientific & technical services (B-04 sections J and K–M).
* Culture    = main workers in arts, entertainment & recreation and other services (B-04 sections R–U; the Census
               publishes them as one group, which also holds domestic workers employed by households).

"Main workers" worked six months or more in the year before the census (1 March 2011). Job counts are from 2011.
"""

from __future__ import annotations

CENSUS_YEAR = 2011

# Industry key → (label, B-04 groups). Household-industry (HHI) and other parts of a section are added up.
INDUSTRIES = {
    "cultivators": ("Cultivators", ["cultivators"]),
    "agri_labourers": ("Agricultural labourers", ["agri_labourers"]),
    "plantation": ("Plantation, livestock, forestry & fishing", ["plantation"]),
    "mining": ("Mining & quarrying", ["mining"]),
    "manufacturing": ("Manufacturing (incl. household industry)", ["manufacturing_hhi", "manufacturing"]),
    "utilities": ("Electricity, gas, water & waste", ["utilities"]),
    "construction": ("Construction", ["construction"]),
    "trade": ("Wholesale & retail trade, repairs", ["trade_hhi", "trade"]),
    "transport": ("Transport & storage", ["transport"]),
    "accommodation": ("Accommodation & food services", ["accommodation"]),
    "information": ("Information & communication", ["information_hhi", "information"]),
    "finance_professional": ("Finance, real estate & professional services", ["finance_professional"]),
    "admin_public": ("Administrative services & public administration", ["admin_public"]),
    "education_health": ("Education, health & social work", ["education_health"]),
    "other_services": ("Arts, entertainment & other services (incl. domestic work)",
                       ["other_services_hhi", "other_services"]),
}

_B04 = "Census 2011 table B-04 (main workers by industrial category, based on estimates)"
YIELDS = [
    {
        "key": "food", "icon": "y-food", "emoji": "🌾", "label": "Food", "color": "#7fbf3f", "unit": "workers",
        "industries": ["cultivators", "agri_labourers"],
        "description": "Main workers who are cultivators or agricultural labourers, counted where they live "
        "(Census 2011 Primary Census Abstract).",
    },
    {
        "key": "production", "icon": "y-production", "emoji": "⚙️", "label": "Production", "color": "#d9823b",
        "unit": "workers", "industries": ["mining", "manufacturing", "construction"],
        "description": f"Main workers in mining, manufacturing (household industry included) and construction ({_B04}).",
    },
    {
        "key": "gold", "icon": "y-gold", "emoji": "💰", "label": "Gold", "color": "#f2c94c", "unit": "inr",
        "industries": [],
        "description": "Gross State Domestic Product at current prices, in rupees (RBI Handbook of Statistics on "
        "Indian States 2025-26, table 21, from MoSPI). States publish no comparable district or city GDP for all "
        "of India, so a district's or city's Gold is its state's GSDP times its share of the state's people in "
        "2011, an estimate (≈) that gives every place its state's GDP per person.",
    },
    {
        "key": "science", "icon": "y-science", "emoji": "🔬", "label": "Science", "color": "#4fa3e0",
        "unit": "workers", "industries": ["information", "finance_professional"],
        "description": "Main workers in information & communication and in finance, real estate and professional, "
        f"scientific & technical services (NIC sections J and K–M, which the Census groups; {_B04}).",
    },
    {
        "key": "culture", "icon": "y-culture", "emoji": "🎭", "label": "Culture", "color": "#b07ce0",
        "unit": "workers", "industries": ["other_services"],
        "description": "Main workers in arts, entertainment & recreation and other services (NIC sections R–U, "
        f"which the Census publishes as one group; it includes domestic workers employed by households; {_B04}).",
    },
]
YIELD_KEYS = [y["key"] for y in YIELDS]


def jobs_from_b04(rec: dict | None) -> dict[str, int | None]:
    """Main workers per industry key from a B-04 record; all None when the record is missing."""
    out = {}
    for key, (_, groups) in INDUSTRIES.items():
        vals = [rec.get(g) for g in groups] if rec else [None]
        out[key] = None if any(v is None for v in vals) else int(sum(vals))
    return out


def _ratio(a, b, scale=1.0, nd=4):
    return round(a / b * scale, nd) if a is not None and b else None


def profile(pca: dict | None, jobs: dict | None, *, urban: dict | None = None, gold: float | None = None,
            gold_year: str | None = None, gold_estimated: bool = False) -> dict:
    """The economic shape shared by cities, states, districts and the nation (docs/DATA_CONTRACTS.md cities.json).

    `pca`: a PCA record (total), `jobs`: {industry: main workers} (may be estimates), `urban`: the urban PCA record
    (for the urban share). US-only fields of the shared shape (incomes, rents, home values, unemployment) are null:
    the Census of India does not publish them."""
    pca = pca or {}
    jobs = jobs or dict.fromkeys(INDUSTRIES)
    pop = pca.get("TOT_P")
    food = None if pca.get("MAIN_CL_P") is None or pca.get("MAIN_AL_P") is None else pca["MAIN_CL_P"] + pca["MAIN_AL_P"]
    yields = {"food": food, "gold": round(gold) if gold is not None else None}
    for y in YIELDS:
        if y["key"] in ("food", "gold"):
            continue
        vals = [jobs.get(k) for k in y["industries"]]
        yields[y["key"]] = None if any(v is None for v in vals) else sum(vals)
    adults = pop - pca["P_06"] if pop is not None and pca.get("P_06") is not None else None
    return {
        "population": pop,
        "households": pca.get("No_HH"),
        "yields": yields,
        "jobs": jobs,
        "employed": pca.get("MAINWORK_P"),
        "workers": pca.get("TOT_WORK_P"),
        "literacy": _ratio(pca.get("P_LIT"), adults),
        "sex_ratio": int(pca["TOT_F"] * 1000 / pca["TOT_M"] + 0.5) if pca.get("TOT_F") is not None and pca.get("TOT_M") else None,
        "urban_share": _ratio((urban or {}).get("TOT_P"), pop) if urban is not None else None,
        "sc_share": _ratio(pca.get("P_SC"), pop),
        "st_share": _ratio(pca.get("P_ST"), pop),
        "census_year": CENSUS_YEAR if pop is not None else None,
        "median_income": None, "median_rent": None, "home_value": None, "unemployment": None, "rent_burden": None,
        "gdp": yields["gold"],
        "gdp_year": gold_year if gold is not None else None,
        "gdp_by_industry": None,
        "gdp_undisclosed": None,
        "gdp_estimated": bool(gold_estimated) if gold is not None else None,
    }


def homes(hl_records: list[dict | None], mpi: float | None) -> dict:
    """The living-standard figures a state and the nation show: tap water and latrines (Houselisting Census 2010, the sum
    of the districts' household counts) and poverty (`mpi`: NITI Aayog's own headcount ratio in %, NFHS-5 2019-21)."""
    recs = [r["total"] for r in hl_records if r]
    hh = sum(r["hh"] for r in recs)
    share = lambda k: _ratio(sum(r[k] for r in recs), hh) if hh and all(r.get(k) is not None for r in recs) else None  # noqa: E731
    return {"tap_water": share("tap"), "latrine": share("latrine"), "mpi_poor": None if mpi is None else round(mpi / 100, 4)}


def latest_gsdp(rbi: dict, code: str) -> tuple[float | None, str | None]:
    """(GSDP in ₹, fiscal year) for state `code`: the latest year up to the newest year most states report."""
    year = newest_common_year(rbi)
    row = rbi["gsdp"].get(code) or {}
    for y in reversed(rbi["years"][: rbi["years"].index(year) + 1]):
        if row.get(y) is not None:
            return row[y], y
    return None, None


def newest_common_year(rbi: dict) -> str:
    """The newest fiscal year that at least 80% of states report (2025-26 is still sparse)."""
    for y in reversed(rbi["years"]):
        if sum(1 for r in rbi["gsdp"].values() if r.get(y) is not None) >= 0.8 * len(rbi["gsdp"]):
            return y
    return rbi["years"][-1]


def census_state_pop(rows: list[dict], state_of: dict[str, str]) -> dict[str, int]:
    """{state code: Census 2011 population on the borders of 2021}: the sum of its districts' rows in the
    _census_districts interim. The denominator for share_gold, so a state's districts add up to its GSDP."""
    out: dict[str, int] = {}
    for r in rows:
        pca = (r.get("pca") or {}).get("total") or {}
        if pca.get("TOT_P") is not None:
            out[state_of[r["code"]]] = out.get(state_of[r["code"]], 0) + pca["TOT_P"]
    return out


def share_gold(state_gold: float | None, pop: int | None, state_pop: int | None) -> float | None:
    """A place's ≈ share of its state's GSDP: by its share of the state's people in 2011."""
    if state_gold is None or not pop or not state_pop:
        return None
    return state_gold * pop / state_pop
