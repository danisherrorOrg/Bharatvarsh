"""Which figures a plain page shows, how each is written, its year and its source. The same figures as the cards of the app (web/js/ui/facts.js),
from the same files of web/data: a page is never built from anything else, so a corrected figure is corrected here too."""

from __future__ import annotations

from dataclasses import dataclass, field

from .words import shares


def grouped(n: float) -> str:
    """12,34,567: Indian digit grouping."""
    s = str(abs(round(n)))
    head, tail = s[:-3], s[-3:]
    parts = []
    while head:
        parts.insert(0, head[-2:])
        head = head[:-2]
    return ("−" if round(n) < 0 else "") + ",".join([*parts, tail])


def whole(v, lang):
    return grouped(v)


def pct(v, lang):
    return f"{v * 100:.1f}%"


def signed(v, lang):
    return f"{'+' if v > 0 else '−' if v < 0 else ''}{abs(v) * 100:.1f}%"


def points(v, lang):
    return f"{'+' if v > 0 else '−' if v < 0 else ''}{abs(v) * 100:.1f} {'points' if lang == 'en' else 'अंक'}"


def km(v, lang):
    return f"{grouped(v) if v >= 10 else f'{v:g}'} {'km' if lang == 'en' else 'किमी'}"


def km2(v, lang):
    return f"{grouped(v) if v >= 10 else f'{v:.1f}'} {'km²' if lang == 'en' else 'वर्ग किमी'}"


def rupees(v, lang):
    return "₹" + grouped(v)


def money(v, lang):
    """₹46.2 lakh crore, ₹9,850 crore."""
    lakh, crore = ("lakh", "crore") if lang == "en" else ("लाख", "करोड़")
    return f"₹{v / 1e12:.1f} {lakh} {crore}" if v >= 1e12 else f"₹{grouped(v / 1e7)} {crore}"


def years_old(v, lang):
    return f"{v:.1f} {'years' if lang == 'en' else 'साल'}"


def percent(v, lang):
    return f"{round(v)}%"


YEAR = {
    "census2011_pca": "2011", "census2011_c16": "2011", "census2011_cities": "2011", "census2011_b04": "2011", "census2011_hl": "2010", "census2011_houses": "2010", "census2011_a02": "2001–11",
    "nfhs5_districts": "2019–21", "nfhs5_anaemia": "2019–21", "nfhs6_districts": "2023–24", "nfhs6_more": "2023–24", "nfhs6_women_paid": "2023–24", "niti_mpi": "2019–21",
    "worldcover": "2021", "india_boundaries": "2021", "population_projections": "2026", "ghs_pop": "2025", "plfs_2025": "2025", "tourist_visits": "2024", "city_growth": "2001",
    "osm_hospitals": "2026", "wikidata_all_stations": "2027", "flight_airports": "2026", "osm_transport": "2026",
}
PROVISIONAL = ("nfhs6_districts", "nfhs6_more", "nfhs6_women_paid")

# Why a figure has ≈ before it: id → (English, Hindi).
NOTES = {
    "projected": ("The people of 2026 are a projection: the state's official projected growth, applied to the census of 2011.",
                  "2026 की जनसंख्या अनुमान है: 2011 की जनगणना पर राज्य की सरकारी अनुमानित वृद्धि लगाकर।"),
    "modelled": ("The people of 2025 are a modelled estimate, not a count.", "2025 की जनसंख्या मॉडल से निकाला अनुमान है, गिनती नहीं।"),
    "divided": ("This district was made or changed after 2011, and a sub-district was divided for it, so its number of people is an estimate.",
                "यह ज़िला 2011 के बाद बना या बदला, और इसके लिए एक उप-ज़िला बंटा, इसलिए इसके लोगों की संख्या अनुमान है।"),
    "apportioned": ("This district was made or changed after 2011. These census figures are shared out from the districts of 2011 that it came from.",
                    "यह ज़िला 2011 के बाद बना या बदला। जनगणना के ये आंकड़े 2011 के उन ज़िलों से बांटकर निकाले गए हैं जिनसे यह बना।"),
    "parent": ("The source has no figure of its own for this district: this is that of the district it was carved from.",
               "स्रोत में इस ज़िले का अपना आंकड़ा नहीं है: यह उस ज़िले का है जिससे इसे काटकर बनाया गया।"),
    "mean": ("The source has no such figure for the state or for India here: this is the average of the districts.",
             "यहां राज्य या भारत का ऐसा आंकड़ा नहीं है: यह ज़िलों का औसत है।"),
    "share": ("No output is published for a city: this is the state's, shared out by the number of people.",
              "किसी शहर का उत्पादन प्रकाशित नहीं होता: यह राज्य का है, लोगों की संख्या के हिसाब से बांटा गया।"),
    "urban": ("Kinds of work are published for a district's towns together: the city's workers are divided in the same way.",
              "काम के प्रकार ज़िले के सभी शहरों के लिए एक साथ प्रकाशित होते हैं: शहर के कामगार उसी अनुपात में बांटे गए हैं।"),
}


@dataclass
class Row:
    label: str
    value: str
    year: str = ""
    source: str = ""
    state: str | None = None
    india: str | None = None
    rank: tuple[int, int] | None = None
    notes: list[str] = field(default_factory=list)


@dataclass
class Table:
    title: str
    rows: list[Row]
    note: str = ""


# key, English, Hindi, format, compared ("" no, "c" with the state and India, "r" a rank too)
PEOPLE = [
    ("population", "People", "लोग", whole, "r0"), ("population_2025", "People in 2025, estimated", "2025 में लोग, अनुमानित", whole, ""),
    ("population_2026", "People in 2026, projected", "2026 में लोग, अनुमानित", whole, ""), ("decadal_growth", "Growth in ten years", "दस साल में वृद्धि", signed, "r"),
    ("land_km2", "Area, measured on the map", "क्षेत्रफल, नक्शे से नापा", km2, "r0"), ("density", "People per km²", "प्रति वर्ग किमी लोग", whole, "r"),
    ("urban", "Living in towns", "शहरों में रहने वाले", pct, "r"), ("sex_ratio", "Females per 1,000 males", "प्रति 1,000 पुरुषों पर महिलाएं", whole, "r"),
    ("literacy", "Literacy, age 7 and over", "साक्षरता, आयु 7 और अधिक", pct, "r"), ("sc", "Scheduled Castes", "अनुसूचित जाति", pct, "c"), ("st", "Scheduled Tribes", "अनुसूचित जनजाति", pct, "c"),
]
LANGUAGE = [("top_languages", "Biggest languages, as the census groups them", "सबसे बड़ी भाषाएं, जनगणना के समूहों में", shares, ""),
            ("mother_tongue", "Biggest single mother tongue", "सबसे बड़ी अकेली मातृभाषा", shares, "")]
HOMES = [
    ("mpi_poor", "Multidimensionally poor people", "बहुआयामी ग़रीब लोग", pct, "r"), ("tap_water", "Homes with tap water", "नल के पानी वाले घर", pct, "r"),
    ("latrine", "Homes with a latrine", "शौचालय वाले घर", pct, "r"), ("electricity", "Homes lit by electricity", "बिजली की रोशनी वाले घर", pct, "r"),
    ("sanitation", "People with improved sanitation", "बेहतर शौचालय वाले लोग", pct, "r"), ("clean_fuel", "Homes cooking with clean fuel", "स्वच्छ ईंधन पर पकाने वाले घर", pct, "r"),
    ("phone", "Homes with a phone", "फ़ोन वाले घर", pct, "r"), ("two_wheeler", "Homes with a two-wheeler", "दोपहिया वाले घर", pct, "r"),
]
HEALTH = [
    ("stunting", "Children under 5 too short for their age (stunting)", "5 साल से छोटे बच्चे जिनका क़द उम्र के हिसाब से कम है (नाटापन)", pct, "r"),
    ("stunting_change", "Stunting: change since 2019–21", "नाटापन: 2019–21 से बदलाव", points, "c"),
    ("institutional_births", "Births in a hospital or health centre", "अस्पताल या स्वास्थ्य केंद्र में जन्म", pct, "r"),
    ("institutional_births_change", "Births in a hospital: change since 2019–21", "अस्पताल में जन्म: 2019–21 से बदलाव", points, "c"),
]
SURVEY = [
    ("age_under15", "People under 15", "15 साल से छोटे लोग", pct, "r"), ("age_over60", "People of 60 and over", "60 साल और उससे बड़े लोग", pct, "r"),
    ("women_school10", "Women of 15 to 49 with 10 or more years of school", "10 या ज़्यादा साल पढ़ी महिलाएं, आयु 15 से 49", pct, "r"),
    ("women_internet", "Women of 15 to 49 who have used the internet", "इंटरनेट चला चुकीं महिलाएं, आयु 15 से 49", pct, "r"),
    ("vaccinated", "Children of 12 to 23 months fully vaccinated", "पूरे टीके लगे बच्चे, 12 से 23 महीने", pct, "r"),
    ("health_insurance", "Homes with health insurance", "स्वास्थ्य बीमा वाले घर", pct, "r"), ("anaemia_women", "Women of 15 to 49 with anaemia", "एनीमिया वाली महिलाएं, आयु 15 से 49", pct, "r"),
]
WORK = [
    ("employed", "Main workers", "मुख्य कामगार", whole, ""), ("food", "Of them, farmers and farm labourers", "उनमें किसान और खेत मज़दूर", whole, ""),
    ("top_crops", "Biggest crops, by sown area", "सबसे बड़ी फ़सलें, बोए रक़बे से", shares, ""), ("crop", "Land under crops", "खेती की ज़मीन", pct, ""),
    ("forest", "Land under trees, orchards too", "पेड़ों वाली ज़मीन, बाग़ भी", pct, ""),
]
NEAREST = [("near_hospital", "Hospital", "अस्पताल", km, "r"), ("near_station", "Railway station", "रेलवे स्टेशन", km, "r"), ("near_airport", "Airport", "हवाई अड्डा", km, "r"),
           ("near_port", "Seaport", "समुद्री बंदरगाह", km, "r")]
DISTRICT = [
    ("People", "लोग", PEOPLE), ("Languages", "भाषाएं", LANGUAGE), ("Homes", "घर", HOMES), ("Mothers and children", "मां और बच्चे", HEALTH),
    ("Age, school and health", "आयु, पढ़ाई और स्वास्थ्य", SURVEY), ("Work, crops and land", "काम, फ़सलें और ज़मीन", WORK), ("How far to the nearest", "सबसे पास कितनी दूर", NEAREST),
]
NEAREST_NOTE = ("The average over the district's land, in a straight line. By road it is farther, in the hills much farther.",
                "ज़िले की ज़मीन का औसत, सीधी रेखा में। सड़क से दूरी ज़्यादा है, पहाड़ों में बहुत ज़्यादा।")

# key, English, Hindi, format, source, compared with India
STATE = [
    ("People", "लोग", [
        ("population", "People", "लोग", whole, "census2011_pca", False), ("population_2026", "People in 2026, projected", "2026 में लोग, अनुमानित", whole, "population_projections", False),
        ("density", "People per km²", "प्रति वर्ग किमी लोग", whole, "census2011_pca", True),
        ("urban_share", "Living in towns", "शहरों में रहने वाले", pct, "census2011_pca", True), ("sex_ratio", "Females per 1,000 males", "प्रति 1,000 पुरुषों पर महिलाएं", whole, "census2011_pca", True),
        ("literacy", "Literacy, age 7 and over", "साक्षरता, आयु 7 और अधिक", pct, "census2011_pca", True),
        ("graduates", "Graduates, age 15 and over", "स्नातक, आयु 15 और अधिक", pct, "plfs_2025", True), ("sc_share", "Scheduled Castes", "अनुसूचित जाति", pct, "census2011_pca", True),
        ("st_share", "Scheduled Tribes", "अनुसूचित जनजाति", pct, "census2011_pca", True)]),
    ("Work and income", "काम और आय", [
        ("gdp", "Output of the state (GSDP)", "राज्य का उत्पादन (जीएसडीपी)", money, "rbi_gsdp", False), ("pc_nsdp", "Income per person (NSDP)", "प्रति व्यक्ति आय (एनएसडीपी)", rupees, "rbi_gsdp", False),
        ("at_work", "People at work, age 15 and over", "काम करने वाले, आयु 15 और अधिक", pct, "plfs_2025", True), ("women_at_work", "Women at work, age 15 and over", "काम करने वाली महिलाएं, आयु 15 और अधिक", pct, "plfs_2025", True),
        ("unemployment", "Unemployment", "बेरोज़गारी", pct, "plfs_2025", True), ("youth_unemployment", "Unemployment, ages 15 to 29", "बेरोज़गारी, आयु 15 से 29", pct, "plfs_2025", True),
        ("farm_workers", "Workers on farms", "खेतों में काम करने वाले", pct, "plfs_2025", True), ("women_paid", "Women of 15 to 49 in paid work", "पैसे वाला काम करने वाली महिलाएं, आयु 15 से 49", pct, "nfhs6_women_paid", False),
        ("indian_visits", "Visits by Indian tourists", "भारतीय पर्यटकों की यात्राएं", whole, "tourist_visits", False), ("foreign_visits", "Visits by foreign tourists", "विदेशी पर्यटकों की यात्राएं", whole, "tourist_visits", False)]),
    ("Homes", "घर", [
        ("mpi_poor", "Multidimensionally poor people", "बहुआयामी ग़रीब लोग", pct, "niti_mpi", True), ("tap_water", "Homes with tap water", "नल के पानी वाले घर", pct, "census2011_hl", True),
        ("latrine", "Homes with a latrine", "शौचालय वाले घर", pct, "census2011_hl", True), ("sanitation", "People with improved sanitation", "बेहतर शौचालय वाले लोग", pct, "nfhs5_districts", True),
        ("clean_fuel", "Homes cooking with clean fuel", "स्वच्छ ईंधन पर पकाने वाले घर", pct, "nfhs5_districts", True)]),
    ("Health", "स्वास्थ्य", [(k, en, hi, f, "nfhs6_districts", True) for k, en, hi, f, _ in HEALTH] + [
        ("infant_deaths", "Babies who die before the age of one, per 1,000 births", "एक साल से पहले मरने वाले शिशु, प्रति 1,000 जन्म", whole, "rbi_social", False),
        ("life_expectancy", "Life expectancy at birth", "जन्म पर जीवन प्रत्याशा", years_old, "rbi_social", False)]),
    ("Water for farming", "खेती का पानी", [
        ("irrigated", "Farmland that is irrigated", "सिंचित खेत", pct, "rbi_social", False),
        ("groundwater", "Groundwater pumped, of what can safely be taken", "निकाला गया भूजल, सुरक्षित मात्रा में से", percent, "rbi_social", False)]),
]
SOCIAL_YEAR = {"infant_deaths": "2024", "life_expectancy": "2019–23", "irrigated": "2022–23", "groundwater": "2024"}

CITY = [
    ("population", "People", "लोग", whole, "census2011_pca", False), ("people_2001", "People in 2001", "2001 में लोग", whole, "city_growth", False),
    ("population_2026", "People in 2026, projected", "2026 में लोग, अनुमानित", whole, "population_projections", False),
    ("sex_ratio", "Females per 1,000 males", "प्रति 1,000 पुरुषों पर महिलाएं", whole, "census2011_pca", True), ("literacy", "Literacy, age 7 and over", "साक्षरता, आयु 7 और अधिक", pct, "census2011_pca", True),
    ("sc_share", "Scheduled Castes", "अनुसूचित जाति", pct, "census2011_pca", True), ("st_share", "Scheduled Tribes", "अनुसूचित जनजाति", pct, "census2011_pca", True),
    ("employed", "Main workers", "मुख्य कामगार", whole, "census2011_pca", False), ("gdp", "Yearly output", "साल भर का उत्पादन", money, "rbi_gsdp", False),
]

# India's own figures where nation.json has none, in whole per cents as published for NFHS-5: https://pib.gov.in/PressReleasePage.aspx?PRID=1823047
INDIA_NFHS5 = {"clean_fuel": 0.59, "sanitation": 0.70}
SAME = {"urban": "urban_share", "sc": "sc_share", "st": "st_share"}  # a district's column under its name in states.json
BY_HOMES = ("electricity", "phone", "two_wheeler")  # no state's or India's figure in the data: the mean of the districts, by their homes


def year_of(source: str, lang: str, own: str | None = None) -> str:
    return (own or YEAR[source]) + ((", provisional" if lang == "en" else ", अंतरिम") if source in PROVISIONAL else "")


def rank_in(rows, key, v):
    """(place, of how many), 1 = highest; None when there is nothing to compare with."""
    there = [r[key] for r in rows if r[key] is not None]
    return (1 + sum(x > v for x in there), len(there)) if len(there) > 1 else None


def density(rows):
    known = [r for r in rows if r["population"] is not None]
    area = sum(r["land_km2"] for r in known)
    return sum(r["population"] for r in known) / area if area else None


def mean_by_homes(rows, key):
    known = [r for r in rows if r[key] is not None and r["households"] is not None]
    homes = sum(r["households"] for r in known)
    return sum(r[key] * r["households"] for r in known) / homes if homes else None


def why_approx(d: dict, key: str, source: str) -> str | None:
    if key == "population_2025":
        return "modelled"
    if key == "population_2026":
        return "projected"
    if (source.startswith("nfhs5_") and d["nfhs_match"] == "parent" or source.startswith("nfhs6_") and d["nfhs6_match"] == "parent"
            or source == "niti_mpi" and d["mpi_match"] == "parent" or source == "des_apy" and d["crops_match"] == "parent"):
        return "parent"
    if key in ("population", "density"):
        return "divided" if d["people_match"] == "estimate" else None
    return "apportioned" if source.startswith("census2011") and d["method"] == "estimate" else None


def district_tables(d: dict, state: dict, india: dict, peers: list[dict], everyone: list[dict], source_of: dict, place, lang: str) -> list[Table]:
    """The tables of a district (a row of counties.json with the columns of its sister files). place: a name in the language of the page."""
    t = 0 if lang == "en" else 1
    out = []
    for en, hi, rows in DISTRICT:
        made = []
        for key, label_en, label_hi, fmt, how in rows:
            v = d[key]
            if v is None or key == "near_station" and d["state"] in ("AN", "LD"):  # no railway on the islands: the nearest is over the sea
                continue
            if key == "mother_tongue" and d["top_languages"].startswith(v.rsplit(" ", 1)[0] + " "):
                continue
            source = source_of[key]
            why = why_approx(d, key, source)
            row = Row((label_en, label_hi)[t], ("≈ " if why else "") + fmt(v, lang), year_of(source, lang, d["crops_year"]) if source == "des_apy" else year_of(source, lang), source, notes=[why] if why else [])
            if key in ("near_airport", "near_port") and d[f"{key}_name"]:
                row.label += f": {place(d[f'{key}_name'])}"
            if how in ("r", "c"):
                k = SAME.get(key, key)
                beside = [state.get(k), india.get(k)]
                if key == "density":
                    beside = [density(peers), density(everyone)]
                elif key in BY_HOMES:
                    beside = [mean_by_homes(peers, key), mean_by_homes(everyone, key)]
                    row.notes.append("mean")
                elif key in INDIA_NFHS5:
                    beside[1] = INDIA_NFHS5[key]
                mark = "≈ " if key in BY_HOMES else ""
                row.state, row.india = (None if x is None else mark + fmt(x, lang) for x in beside)
            if how[:1] == "r":
                row.rank = rank_in(peers, key, v)
            made.append(row)
        if made:
            out.append(Table((en, hi)[t], made, NEAREST_NOTE[t] if rows is NEAREST else ""))
    return out


def _plain(spec, o: dict, india: dict, lang: str, years: dict, why: dict) -> list[Row]:
    t = 0 if lang == "en" else 1
    rows = []
    for key, en, hi, fmt, source, compared in spec:
        if o.get(key) is None:
            continue
        ours = INDIA_NFHS5.get(key, india.get(key)) if compared else None
        rows.append(Row((en, hi)[t], ("≈ " if key in why else "") + fmt(o[key], lang), year_of(source, lang, years.get(key)), source,
                        india=None if ours is None else fmt(ours, lang), notes=[why[key]] if key in why else []))
    return rows


def state_tables(s: dict, india: dict, lang: str) -> list[Table]:
    years = {**SOCIAL_YEAR, "gdp": s["gdp_year"], "pc_nsdp": s["gdp_year"]}
    made = [(en if lang == "en" else hi, _plain(spec, s, india, lang, years, {"population_2026": "projected"})) for en, hi, spec in STATE]
    return [Table(title, rows) for title, rows in made if rows]


def city_tables(c: dict, india: dict, industries: dict, word, lang: str) -> list[Table]:
    """A city's figures and its ten biggest kinds of work. word: the Hindi of a word of the app."""
    why = {"population_2026": "projected", **({"gdp": "share"} if c["gdp_estimated"] else {})}
    out = [Table("People and work" if lang == "en" else "लोग और काम", _plain(CITY, c, india, lang, {"gdp": c["gdp_year"]}, why))]
    jobs = sorted(((v, k) for k, v in (c["jobs"] or {}).items() if v), reverse=True)[:10]
    if jobs and c["employed"]:
        total = sum(india["jobs"].values())
        rows = [Row(word(industries[k]), ("≈ " if c["jobs_estimated"] else "") + pct(v / c["employed"], lang), year_of("census2011_b04", lang), "census2011_b04",
                    india=pct(india["jobs"][k] / total, lang), notes=["urban"] if c["jobs_estimated"] else []) for v, k in jobs]
        out.append(Table("What people work in (share of main workers)" if lang == "en" else "लोग क्या काम करते हैं (मुख्य कामगारों में हिस्सा)", rows))
    return out
