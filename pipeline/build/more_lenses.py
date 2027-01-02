"""Twenty more lenses (issue 25) in a file of their own: more_lenses.json.

Twelve have a figure for each district: age, schooling, internet, insurance, vaccination (NFHS-6), anaemia (NFHS-5), and household size,
one-room homes, rented homes and internet at home (Census 2011), and night lights (satellite, 2024). Eight have one figure for a whole state: income per person, women in paid
work, infant deaths, life expectancy, irrigated farmland, groundwater, and visits by tourists from India and from abroad. web/js/moreLenses.js puts them among the other lenses and
the district figures among those of counties.json; without the file the map has the lenses it had.

To stay small the file holds the hex values of India's land only (`land`, in the order of the hexes of world.json with an owner), and for a
state lens only the states' figures (`states`).

Census figures of a district made since 2011: its 2011 district's rural and urban rates, in the proportion of its own people in towns. Where
it was made from two districts, the share of each is the one that best gives back its electricity, latrine, banking, asset and two-wheeler figures
in counties.json; from three, each counts the same. Of an unchanged district the figure is the census's own. Night lights have no rural and urban figure: such a district has the
figure of its 2011 district, or the mean of them.
"""

from __future__ import annotations

import json
from collections import Counter

from ..core.paths import WEB_DATA
from ..core.store import load_interim, load_interim_payload, write_web
from . import district_names
from .health import match_nfhs
from .lenses import APPROX, CENSUS_NOTE, DOMAIN_NOTE, HL_NOTE, NFHS_NOTE, SPREAD, percentile_domain, spread_mean, spread_population

REQUIRES = ["_world", "india_boundaries", "nfhs6_more", "nfhs5_anaemia", "census2011_houses", "night_lights", "rbi_social", "nfhs6_women_paid", "tourist_visits",
            "counties.json", "states.json"]
PRODUCES = ["more_lenses.json"]

CHECKED = ("electricity", "latrine", "banking", "no_assets", "two_wheeler")  # figures the houses file shares with counties.json
SAME = 0.0011  # the houses file has one decimal of a per cent
CLOSE = 0.03   # how far the estimate for a new district may be from the one of census_districts.py

GROUPS = [{"id": "work", "name": "Work and income", "icon": "y-gold", "after": "knowledge"}]
NFHS6_NOTE = "NFHS-6 survey of 2023–24: provisional, and a sample estimate with sampling error. Manipur was not surveyed."
STATE = " One figure for the whole state or union territory: every district of it has the same colour, though its districts differ."
SURVEY_SPREAD = SPREAD.replace("the Census and NFHS could not count there", "the survey could not go there")
NFHS6 = SURVEY_SPREAD + DOMAIN_NOTE
CENSUS = SPREAD + APPROX + DOMAIN_NOTE

BLUES = ["#08203e", "#0f4c81", "#2a7fc1", "#5fa8e0", "#a6d1f2", "#eaf5ff"]
PURPLES = ["#1a0a2e", "#3f1d6b", "#6a3fa0", "#9a72c9", "#c9a9e6", "#f3e8ff"]
GREENS = ["#0b2a2e", "#165a5c", "#2f8f83", "#7cc29a", "#d4ecb0", "#ffffe0"]
GOLDS = ["#3a1c0b", "#7a4413", "#b8781f", "#e3b23c", "#f6e27f", "#fffbe0"]
REDS = ["#fbe6c5", "#f5ba98", "#ee8a82", "#dc7176", "#a8577e", "#5e3c63"]  # the dark end is the bad one
GREYS = ["#121218", "#2c2c3c", "#4b4b66", "#727294", "#a3a3c2", "#e2e2f0"]

LIGHTS = ["#05070f", "#14203f", "#3b3f6b", "#a0703a", "#f2b73c", "#fff6c8"]  # a dark land with its lamps
LOG_STEP = " Each step of the colours is a multiple of the last."
LOG_NOTE = LOG_STEP + DOMAIN_NOTE


TOURISTS = "2024, as each state counted them in its own way, so compare with care. A person who goes to three states counts three times. Delhi and Maharashtra are estimates."


def _lens(id, group, name, icon, emoji, unit, fmt, higher_is, source, note, ramp, description):
    return {"id": id, "group": group, "name": name, "icon": icon, "emoji": emoji, "unit": unit, "format": fmt, "scale": "linear",
            "higher_is": higher_is, "source": source, "note": note, "ramp": ramp, "description": description}


DISTRICT_LENSES = [
    _lens("age_under15", "people", "Children under 15", "l-age", "🧒", "of people", "pct", "neutral", "nfhs6_more", NFHS6_NOTE, GREENS,
          "People under 15 years old, as a share of all people (NFHS-6 district fact sheets, 2023–24)." + NFHS6),
    _lens("age_over60", "people", "People over 60", "l-age", "🧓", "of people", "pct", "neutral", "nfhs6_more", NFHS6_NOTE, PURPLES,
          "People of 60 years and more, as a share of all people (NFHS-6 district fact sheets, 2023–24)." + NFHS6),
    _lens("household_size", "people", "Household size", "l-people-group", "👨‍👩‍👧‍👦", "people per home", "float", "neutral", "census2011_pca",
          CENSUS_NOTE, GREYS, "People divided by households, 2011 (Census PCA)." + CENSUS),
    _lens("women_school10", "knowledge", "Women with 10+ years of school", "l-degrees", "🎓", "of women aged 15–49", "pct", "good",
          "nfhs6_more", NFHS6_NOTE, BLUES,
          "Women of 15 to 49 who have had 10 or more years of school (NFHS-6 district fact sheets, 2023–24)." + NFHS6),
    _lens("women_internet", "knowledge", "Women who have used the internet", "l-broadband", "📶", "of women aged 15–49", "pct", "good",
          "nfhs6_more", NFHS6_NOTE, PURPLES,
          "Women of 15 to 49 who have ever used the internet, on any device (NFHS-6 district fact sheets, 2023–24)." + NFHS6),
    _lens("vaccinated", "health", "Children fully vaccinated", "l-births", "💉", "of children aged 1", "pct", "good", "nfhs6_more",
          "NFHS-6 survey of 2023–24: provisional, and from few children per district, so differences of several points can be chance. Empty "
          "where too few children were asked about, and in Manipur, which was not surveyed. Puducherry district's figure is missing in the table used.", GREENS,
          "Children of 12 to 23 months with all basic vaccinations: BCG, three doses each against polio and with the pentavalent vaccine, and a "
          "first dose against measles, by the vaccination card or the mother's memory (NFHS-6 district fact sheets, 2023–24)." + NFHS6),
    _lens("health_insurance", "health", "Health insurance", "l-uninsured", "🛡️", "of homes", "pct", "good", "nfhs6_more", NFHS6_NOTE, BLUES,
          "Homes where at least one person is covered by a health insurance or a state health scheme (NFHS-6 district fact sheets, "
          "2023–24)." + NFHS6),
    _lens("anaemia_women", "health", "Anaemia in women", "l-uninsured", "🩸", "of women aged 15–49", "pct", "bad", "nfhs5_anaemia",
          NFHS_NOTE + " The survey of 2023–24 prints no figure for anaemia.", REDS,
          "Women of 15 to 49 with too little haemoglobin in the blood, often for want of iron in the food: under 12 g/dl, or 11 g/dl when "
          "pregnant (NFHS-5 district fact sheets, 2019–21)." + SPREAD + DOMAIN_NOTE),
    _lens("one_room", "homes", "One-room homes", "l-home", "🛖", "of homes", "pct", "bad", "census2011_houses", HL_NOTE, REDS,
          "Households that live in one room, or have no room of their own, 2010 (Census houselisting)." + CENSUS),
    _lens("rented", "homes", "Rented homes", "l-homeownership", "🔑", "of homes", "pct", "neutral", "census2011_houses", HL_NOTE, GREYS,
          "Households that live in a rented house, 2010 (Census houselisting)." + CENSUS),
    _lens("internet_home", "homes", "Internet at home", "l-broadband", "🌐", "of homes", "pct", "good", "census2011_houses",
          HL_NOTE + " Phones with internet, which came later, are not in it: see 'Women who have used the internet'.", BLUES,
          "Homes with a computer or laptop that is connected to the internet, 2010 (Census houselisting)." + CENSUS),
    {**_lens("night_lights", "homes", "Night lights", "l-electricity", "🌃", "units of light", "float", "neutral", "night_lights",
             "Seen by satellite, 2024. Bright means many lamps close together, not a better life. Even dark land shows about 0.3, the faint glow of the sky.", LIGHTS,
             "Light going up at night, averaged over the whole district: the middle one of the 12 monthly pictures of 2024 (VIIRS satellite camera). "
             "The unit is a nanowatt per square centimetre and steradian. Fires and gas flares count too. A district made since 2011 has the figure of the district it was carved from, or the mean of them, ≈." + SPREAD.replace("the Census and NFHS could not count there", "the districts are the Census's, which could not count there") + LOG_NOTE),
     "scale": "log"},
]
STATE_LENSES = [
    _lens("income_per_person", "work", "Income per person", "l-income", "💰", "a year, in rupees", "inr", "good", "rbi_gsdp",
          "The state's income divided by its people: an average, not what most people earn. 2024–25, in the prices of that year; 2023–24 for Ladakh and Nagaland.",
          GOLDS, "Net State Domestic Product per person at current prices (RBI Handbook of Statistics on Indian States 2025-26, table 19, "
          "from MoSPI). None is published for Dadra and Nagar Haveli and Daman and Diu, or for Lakshadweep." + STATE),
    _lens("women_paid", "work", "Women in paid work", "l-commute", "👩‍🏭", "of women aged 15–49", "pct", "neutral", "nfhs6_women_paid",
          "NFHS-6 survey of 2023–24: provisional, and a sample estimate with sampling error. Manipur was not surveyed.", PURPLES,
          "Women of 15 to 49 who worked in the 12 months before the survey and were paid in cash (NFHS-6 state fact sheets, 2023–24). Unpaid "
          "work at home, on the family's farm or in its shop is not counted, so this is less than the share of women who work." + STATE),
    _lens("infant_deaths", "health", "Infant deaths", "l-births", "👶", "per 1,000 births", "int", "bad", "rbi_social",
          "Sample Registration System, 2024. In the smaller states and union territories births are few: their figures are a mean of 2022–24 and uncertain.", REDS,
          "Children who died before their first birthday, per 1,000 born alive, 2024 (Sample Registration System, in the RBI Handbook of "
          "Statistics on Indian States 2025-26, table 4)." + STATE),
    _lens("life_expectancy", "health", "Life expectancy", "l-age", "🕰️", "years at birth", "years", "good", "rbi_social",
          "Sample Registration System, 2019–23, which holds the years of Covid-19. Published for 22 larger states only; the others are empty. The table for 2020–24 "
          "is not in yet.", GREENS,
          "Years that a child born now would live if the death rates of 2019–23 stayed as they are (Sample Registration System, in the RBI "
          "Handbook of Statistics on Indian States 2024-25, table 7). Ladakh has the figure of Jammu and Kashmir, which was published for both "
          "together." + STATE),
    _lens("irrigated", "farming", "Irrigated farmland", "l-tap-water", "🚿", "of the sown land", "pct", "neutral", "rbi_social",
          "Land use statistics of 2022–23. The provisional ones of 2023–24 are left out: in them Maharashtra's irrigated land doubles in one year.", BLUES,
          "Net irrigated area as a share of the net sown area: the fields that get water from canals, wells or tanks at least once a year (Ministry "
          "of Agriculture, in the RBI Handbook of Statistics on Indian States 2024-25, tables 56 and 54)." + STATE),
    _lens("groundwater", "land", "Groundwater used up", "l-tap-water", "🪣", "% of a year's supply", "int", "bad", "rbi_social",
          "Assessment of 2024. A state's mean hides districts that are far better or worse off.", REDS,
          "Groundwater pumped out in a year, as a share of what can be taken out without the store shrinking. Over 100, more is pumped than "
          "rain gives back (Central Ground Water Board, in the RBI Handbook of Statistics on Indian States 2024-25, table 107)." + STATE),
    _lens("indian_visits", "work", "Visits by Indian tourists", "y-culture", "🧳", "visits in 2024", "int", "neutral", "tourist_visits", TOURISTS, BLUES,
          "Visits by people who live in India, pilgrims included (Ministry of Tourism, in the RBI Handbook of Statistics on Indian States 2025-26, table 13)." + STATE
          + LOG_STEP) | {"scale": "log"},
    _lens("foreign_visits", "work", "Visits by foreign tourists", "y-culture", "🛬", "visits in 2024", "int", "neutral", "tourist_visits", TOURISTS, PURPLES,
          "Visits by people who live abroad (Ministry of Tourism, in the RBI Handbook of Statistics on Indian States 2025-26, table 178)." + STATE
          + LOG_STEP) | {"scale": "log"},
]
CARVED = " A district made after the survey has the figure of the district it was carved from, ≈."
GROUP_NAMES = {"people": "People", "knowledge": "Knowledge", "health": "Health", "homes": "Homes"}


def rate_of_part(census: dict, urban: float, key: str) -> float:
    """A 2011 district's rural and urban rate in the proportion of a part's people in towns."""
    town, land = census.get("urban"), census.get("rural")
    if town is None or land is None:
        return census["total"][key]
    return urban * town[key] + (1 - urban) * land[key]


def parent_shares(parents: list[dict], row: dict) -> list[float]:
    """How much of a new district's homes came from each of its 2011 districts (see the head of this file)."""
    if len(parents) != 2:
        return [1 / len(parents)] * len(parents)
    top = low = 0.0
    for k in CHECKED:
        a, b = (rate_of_part(p, row["urban"], k) for p in parents)
        top += (a - b) * (row[k] - b)
        low += (a - b) ** 2
    share = min(1.0, max(0.0, top / low)) if low else 0.5
    return [share, 1 - share]


def houses_of(row: dict, census: dict[str, dict], keys: tuple[str, ...]) -> dict[str, float | None]:
    """Census house figures of one of today's districts."""
    if row["method"] is None:
        return dict.fromkeys(keys)
    parents = [census[c] for c in row["census_2011"].split(";")]
    if row["method"] == "exact":
        return {k: parents[0]["total"][k] for k in keys}
    shares = parent_shares(parents, row)
    return {k: round(sum(s * rate_of_part(p, row["urban"], k) for s, p in zip(shares, parents)), 4) for k in keys}


def lights_of(row: dict, light: dict[str, dict]) -> list[float]:
    """Night light of each 2011 district that one of today's districts was made from."""
    return [light[c]["light"] for c in row["census_2011"].split(";") if c in light] if row["method"] else []


def _survey(rows: list[dict], bounds: dict, parent_name: dict, table: list[dict], keys) -> dict[str, list]:
    """{figure: a value per district} from a fact sheet table."""
    m = district_names.match(table, [bounds[r["code"]] for r in rows], parent_name)
    out = {}
    for k in keys:
        by_code = district_names.values(m, k)
        out[k] = [None if by_code[r["code"]] is None else round(by_code[r["code"]] / 100, 4) for r in rows]
    return out


def build() -> None:
    world = load_interim("_world")
    doc = json.loads((WEB_DATA / "counties.json").read_text())
    rows = [dict(zip(doc["columns"], r)) for r in doc["rows"]]
    if [r["code"] for r in rows] != world["counties"]:
        raise ValueError("counties.json rows are not in world.json county order: rebuild counties")
    bounds = {d["code"]: d for d in load_interim("india_boundaries")["districts"]}
    names = doc["census_2011_names"]
    parent_name = {r["code"]: names[r["census_2011"].split(";")[0]] if r["census_2011"] else None for r in rows}

    nfhs6 = load_interim("nfhs6_more")["districts"]
    figures = _survey(rows, bounds, parent_name, nfhs6, ("age_under15", "age_over60", "women_school10", "women_internet",
                                                          "vaccinated", "health_insurance"))
    m5 = match_nfhs(load_interim("nfhs5_anaemia")["districts"], [bounds[r["code"]] for r in rows], parent_name, ("anaemia_women",))
    figures["anaemia_women"] = [None if (v := m5[r["code"]]["values"]["anaemia_women"]) is None else round(v / 100, 4) for r in rows]
    odd = [r["name"] for r in rows if m5[r["code"]]["match"] != r["nfhs_match"]]
    if odd:  # nfhs_match marks the estimates of this lens too (web/js/ext/advisors/core/provenance.js)
        raise ValueError(f"NFHS-5 districts matched otherwise than in counties.json: {odd}")

    census = load_interim("census2011_houses")["districts"]
    keys = ("one_room", "rented", "internet_home")
    houses = [houses_of(r, census, keys + CHECKED) for r in rows]
    worst = Counter()
    for r, h in zip(rows, houses):
        for k in CHECKED:
            if h[k] is not None:
                worst[r["method"]] = max(worst[r["method"]], abs(h[k] - r[k]))
    print(f"    houses against counties.json, largest difference: {dict(worst)}")
    if worst["exact"] > SAME or worst["estimate"] > CLOSE:
        raise ValueError(f"the copy of the houses table does not agree with the Census's own: {dict(worst)}")
    figures |= {k: [h[k] for h in houses] for k in keys}
    light = load_interim("night_lights")["districts"]
    figures["night_lights"] = [round(sum(v) / len(v), 2) if (v := lights_of(r, light)) else None for r in rows]
    figures["household_size"] = [round(r["population"] / r["households"], 2) if r["population"] and r["households"] else None for r in rows]

    owner = world["owner"]
    land = [i for i, o in enumerate(owner) if o >= 0]
    _, weights = spread_population(world, [r["population"] for r in rows], [r["cell"] for r in rows])
    lenses, fields = [], []
    for lens in DISTRICT_LENSES:
        hexes = spread_mean(weights, figures[lens["id"]], 2 if lens["format"] == "float" else 3)
        lenses.append({**lens, "domain": percentile_domain(hexes, lens["scale"] == "log"), "land": [hexes[i] for i in land]})
        about = lens["description"].split(" A hex covering")[0]
        fields.append({"key": lens["id"], "label": lens["name"], "format": lens["format"], "unit": lens["unit"],
                       "higher_is": lens["higher_is"], "source": lens["source"], "group": GROUP_NAMES[lens["group"]],
                       "description": about + (CARVED if lens["source"].startswith("nfhs") else "")})

    states = json.loads((WEB_DATA / "states.json").read_text())
    social = load_interim("rbi_social")
    by_state = {k: {c.removeprefix("IN-"): v for c, v in social[k].items()} for k in ("infant_deaths", "life_expectancy", "irrigated", "groundwater")}
    by_state["life_expectancy"]["LA"] = by_state["life_expectancy"]["JK"]
    by_state["women_paid"] = {c.removeprefix("IN-"): v for c, v in load_interim("nfhs6_women_paid")["women_paid"].items()}
    visits = load_interim("tourist_visits")
    by_state |= {k: {c.removeprefix("IN-"): v for c, v in visits[k].items()} for k in ("indian_visits", "foreign_visits")}
    by_state["income_per_person"] = {s["abbr"]: s["pc_nsdp"] for s in states}
    for lens in STATE_LENSES:
        have = by_state[lens["id"]]
        vals = [have.get(s["abbr"]) for s in states]
        if all(v is None for v in vals):
            continue  # nothing to draw
        lenses.append({**lens, "domain": percentile_domain(vals, lens["scale"] == "log"), "states": {s["abbr"]: v for s, v in zip(states, vals)}})
    write_web("more_lenses.json", {
        "vintage": "NFHS-6 (2023–24, provisional), NFHS-5 (2019–21), Census of India 2011, VIIRS night lights (2024), RBI Handbook of Statistics on Indian States",
        "terms": "NFHS-6: International Institute for Population Sciences (IIPS), 2023–24, provisional results, reproduced under IIPS's "
                 "copyright policy, with the source acknowledged: https://www.iipsdata.ac.in/Copyright-Policy. State tables: Reserve Bank of "
                 "India, https://www.rbi.org.in/Scripts/Disclaimer.aspx",
        "groups": GROUPS, "columns": [f["key"] for f in fields], "fields": fields,
        "rows": [[figures[f["key"]][k] for f in fields] for k in range(len(rows))], "lenses": lenses,
    })
    for lens in lenses:
        have = lens.get("states", {}).values() if "states" in lens else figures[lens["id"]]
        print(f"    {lens['id']}: {sum(v is not None for v in have)} of {len(have)}, colours {lens['domain']}")
