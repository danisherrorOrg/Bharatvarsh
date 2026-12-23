"""Districts (the file keeps its US-era name counties.json): one row per district on the map, column-oriented.

The 735 districts of world.json (geoBoundaries 2021), each with its Census 2011 figures carried onto the borders of 2021
by census_districts.py (`method` says whether they are the census's own or apportioned, ≈; `people_match` the same for the number of people), the five yields (Gold
≈: the state's GSDP shared out by population), decadal growth 2001–2011 (A-02), religion (C-01), household amenities
(houselisting 2010, HL-06/07/08/12), four NFHS-5 (2019–21) health figures matched by name (health.py), poverty (NITI Aayog's MPI),
matched by name (district_names.py), land-cover
shares averaged over the district's hex samples (world.py `pct`), a representative hex, and the biggest city whose
footprint reaches it. lenses.py maps these columns.
"""

from __future__ import annotations

import json
from collections import Counter

from ..core.geo import MapProjection
from ..core.hexgrid import HexGrid
from ..core.paths import WEB_DATA
from ..core.store import load_interim, load_interim_payload, write_web
from .cities import nearest_land
from . import district_names, official_names
from .farming import KINDS, SHARE_COLUMNS, district_crops
from .health import match_nfhs
from .languages import district_languages
from .economy import census_state_pop, jobs_from_b04, latest_gsdp, profile, share_gold
from .states import projected

REQUIRES = ["_world", "_census_districts", "india_boundaries", "rbi_gsdp", "population_projections", "cities.json",
            "census2011_pca", "nfhs5_districts", "niti_mpi", "lgd", "des_apy", "census2011_c16"]
PRODUCES = ["counties.json"]

CENSUS = "census2011_pca"
B04 = "census2011_b04"
LAND = {  # output key → (world pct key, label, description)
    "forest": ("forest", "Tree cover", "Share of the district's land under trees seen by satellite, plantations and orchards included (ESA "
               "WorldCover 10; mangroves are not counted)"),
    "crop": ("crop", "Cropland", "Share of the district's land in cropland (ESA WorldCover 40)"),
    "grass": ("grass", "Grassland", "Share of the district's land in grassland, moss or lichen (ESA WorldCover 30, 100)"),
    "developed": ("developed", "Built-up", "Share of the district's land that is built up (ESA WorldCover 50)"),
}
LAND_NOTE = (", averaged over the hex samples that fall in the district (each hex's share counted once per sample). "
             "Null for small districts that no sample hits.")
C01 = "census2011_c01"
HL = "census2011_hl"
NFHS = "nfhs5_districts"
# Religion columns: key → (C-01 key, label). "religion" (the largest) is one of RELIGION_IDS, never "not stated".
RELIGIONS = {
    "hindu": ("hindu", "Hindu"), "muslim": ("muslim", "Muslim"), "christian": ("christian", "Christian"),
    "sikh": ("sikh", "Sikh"), "buddhist": ("buddhist", "Buddhist"), "jain": ("jain", "Jain"),
    "other_religions": ("other", "Other religions"), "religion_not_stated": ("not_stated", "Religion not stated"),
}
RELIGION_IDS = ["hindu", "muslim", "christian", "sikh", "buddhist", "jain", "other_religions"]
SELF_REPORTED = (" Self-reported to the census enumerator on 1 March 2011 (C-01); not a measure of practice or "
                 "belief.")
# Household amenities: key → (houselisting key, label, description).
AMENITIES = {
    "electricity": ("electricity", "Electricity", "Households whose main source of lighting is electricity (HL-07)"),
    "tap_water": ("tap", "Tap water", "Households whose main source of drinking water is tap water, treated or "
                  "untreated (HL-06)"),
    "latrine": ("latrine", "Latrine at home", "Households with a latrine within the premises (HL-08)"),
    "banking": ("banking", "Banking", "Households availing banking services (HL-12)"),
    "tv": ("tv", "Television", "Households with a television (HL-12)"),
    "phone": ("phone", "Phone", "Households with a telephone or mobile phone, landline or mobile or both (HL-12)"),
    "computer": ("computer", "Computer", "Households with a computer or laptop, with or without internet (HL-12)"),
    "two_wheeler": ("two_wheeler", "Two-wheeler", "Households with a scooter, motorcycle or moped (HL-12)"),
    "car": ("car", "Car", "Households with a car, jeep or van (HL-12)"),
    "no_assets": ("no_assets", "None of the assets", "Households with none of radio, TV, computer, phone, bicycle, "
                  "two-wheeler or car (HL-12)"),
}
HOUSELISTING = (", share of households (institutional households excluded) in the Houselisting and Housing Census, "
                "April–September 2010.")
# NFHS-5 figures: key → (label, unit, higher_is, description).
HEALTH = {
    "stunting": ("Stunting", "of children under 5", "bad",
                 "Children under 5 too short for their age, a sign of too little food or repeated illness over years (height for age "
                 "below −2 SD of the WHO standard)"),
    "institutional_births": ("Institutional births", "of births", "good",
                             "Births in the 5 years before the survey that took place in a health facility"),
    "clean_fuel": ("Clean cooking fuel", "of households", "good",
                   "Households using clean fuel for cooking (electricity, LPG/natural gas, biogas)"),
    "sanitation": ("Improved sanitation", "of people", "good",
                   "People living in households that use an improved sanitation facility (flush or pour-flush to a "
                   "sewer, septic tank or pit latrine; ventilated improved pit; pit latrine with slab; twin pit or "
                   "composting toilet)"),
}
NFHS_NOTE = (", NFHS-5 district fact sheet (survey of 2019–21; sample estimate). A district made after 2017 has its "
             "parent's figure, ≈ (nfhs_match).")

BY_NAME = " A district the source does not list has the figure of the district it was carved from, ≈."
C16 = "census2011_c16"
LANG_NOTE = (" Mother tongue as stated to the census enumerator on 1 March 2011 (C-16), grouped into the Census's "
             "languages: Hindi holds Bhojpuri, Rajasthani, Chhattisgarhi and some fifty more.")
CROPS = "des_apy"
CROP_NOTE = (" Of the area the district reports for the crops in DES's district crop statistics, summed over the year's "
             "seasons, in its newest full year from 2017-18 to 2022-23 (crops_year). Tea, coffee and rubber are not in "
             "those statistics, and most fruit and vegetables only for some states. A district the statistics do not "
             "list has the shares of the district it was carved from, ≈ (crops_match).")
PEOPLE = (" For a district made or changed since 2011 it is the sum of the census's sub-districts that went into it; ≈ where "
          "one of those was divided (people_match \"estimate\").")
APPROX = (" For a district whose borders changed since 2011 (method \"estimate\") this is the census count of its "
          "2011 district(s) apportioned to the borders of 2021 (≈).")


def _field(key, label, fmt, unit, higher_is, source, description):
    return {"key": key, "label": label, "format": fmt, "unit": unit, "higher_is": higher_is,
            "source": source, "description": description}


def fields() -> list[dict]:
    return [
        _field("code", "Code", "text", None, "neutral", "india_boundaries",
               "geoBoundaries shapeID of the district (world.json counties code)."),
        _field("name", "District", "text", None, "neutral", "india_boundaries", "District name (geoBoundaries, 2021)."),
        _field("state", "State", "text", None, "neutral", "india_boundaries",
               "State/UT abbreviation (the ISO 3166-2:IN code without IN-)."),
        _field("population", "Population", "int", "people", "neutral", CENSUS,
               "People counted on 1 March 2011 (Census 2011 Primary Census Abstract)." + PEOPLE),
        _field("population_2026", "Population 2026 ≈", "int", "people", "neutral", "population_projections",
               "≈ 2011 population × the state's projected growth to 1 March 2026 (NCP/MoHFW projections); the "
               "projections are for states, so this assumes the district grew like its state."),
        _field("households", "Households", "int", "households", "neutral", CENSUS, "Households, 2011." + APPROX),
        _field("land_km2", "Area", "km2", "km²", "neutral", "india_boundaries",
               "Area of the district's simplified geoBoundaries outline (equal-area map projection)."),
        _field("density", "Density", "float", "people / km²", "neutral", CENSUS,
               "People per km²: 2011 population ÷ area."),
        _field("literacy", "Literacy", "pct", "of people 7+", "good", CENSUS,
               "People aged 7 and over who can read and write with understanding in any language, 2011."),
        _field("sex_ratio", "Sex ratio", "int", "females per 1,000 males", "neutral", CENSUS,
               "Females per 1,000 males, 2011."),
        _field("urban", "Urban share", "pct", "of people", "neutral", CENSUS,
               "Share of people living in towns (statutory and census towns), 2011."),
        _field("sc", "Scheduled Castes", "pct", "of people", "neutral", CENSUS, "Scheduled Castes share of people, 2011."),
        _field("st", "Scheduled Tribes", "pct", "of people", "neutral", CENSUS, "Scheduled Tribes share of people, 2011."),
        _field("decadal_growth", "Growth 2001–11", "signed", "population change", "neutral", "census2011_a02",
               "Population change from 1 March 2001 to 1 March 2011, both counted on the 2011 district's borders "
               "(Census A-02)." + APPROX.replace("this is the census count", "the 2001 and 2011 counts are those")),
        *[_field(key, label, "pct", "of people", "neutral", C01,
                 f"{label} share of people, 2011." + SELF_REPORTED + APPROX.replace("this is the census count",
                                                                                   "the shares are of the counts"))
          for key, (_, label) in RELIGIONS.items()],
        _field("religion", "Largest religion", "text", None, "neutral", C01,
               "The religion with the most people in the district in 2011 (one of " + ", ".join(RELIGION_IDS)
               + "; religion not stated is never the largest)." + SELF_REPORTED),
        _field("language", "Main language", "text", None, "neutral", C16,
               "Id of the language with the most speakers in 2011 (the language's name in lower case, e.g. hindi, "
               "bengali, other_languages)." + LANG_NOTE),
        _field("language_share", "Main language share", "pct", "of people", "neutral", C16,
               "Share of people whose mother tongue is in the main language, 2011." + LANG_NOTE
               + APPROX.replace("this is the census count", "the shares are of the counts")),
        _field("other_language", "Other languages", "pct", "of people", "neutral", C16,
               "Share of people whose mother tongue is in another language than the district's main one, 2011."
               + LANG_NOTE + APPROX.replace("this is the census count", "the shares are of the counts")),
        _field("top_languages", "Biggest languages", "text", None, "neutral", C16,
               "The three languages with the most speakers and their share of people, ';'-separated." + LANG_NOTE),
        _field("mother_tongue", "Main mother tongue", "text", None, "neutral", C16,
               "The single mother tongue with the most speakers and its share of people (\"Other Hindi\": the "
               "Census's rest of Hindi, mother tongues too small to list)." + LANG_NOTE),
        *[_field(key, label, "pct", "of households", "good" if key != "no_assets" else "bad", HL,
                 desc + HOUSELISTING + APPROX.replace("this is the census count", "the shares are of the counts"))
          for key, (_, label, desc) in AMENITIES.items()],
        *[_field(key, label, "pct", unit, hi, NFHS, desc + NFHS_NOTE) for key, (label, unit, hi, desc) in HEALTH.items()],
        _field("nfhs_match", "NFHS-5 district", "text", None, "neutral", NFHS,
               "How the NFHS-5 figures were found: \"district\" (the fact sheet of this district), \"merged\" "
               "(the mean of the fact sheets of the NFHS districts it covers: Bhiwani), \"parent\" (the fact sheet of the "
               "district it was carved from, ≈) or null (none)."),
        _field("nfhs_district", "NFHS-5 fact sheet", "text", None, "neutral", NFHS,
               "Name(s) of the NFHS-5 district fact sheet(s) used, ';'-separated."),
        _field("mpi_poor", "Multidimensionally poor", "pct", "of people", "bad", "niti_mpi",
               "People who are multidimensionally poor: their household is deprived in at least a third of 12 weighted "
               "indicators of health, education and living standards. NITI Aayog's MPI Progress Review 2023, from NFHS-5 "
               "(2019–21; sample estimate). Not an income measure." + BY_NAME),
        _field("mpi_match", "Poverty figure", "text", None, "neutral", "niti_mpi",
               "How the poverty figure was found: \"district\" (its own), \"merged\" (Bhiwani with Charkhi Dadri), \"parent\" "
               "(the district it was carved from, ≈) or null (none)."),
        _field("employed", "Main workers", "int", "people", "neutral", CENSUS,
               "Main workers: worked six months or more in the year before the 2011 census." + APPROX),
        _field("food", "Food", "int", "workers", "neutral", CENSUS,
               "Main cultivators + main agricultural labourers, 2011 (Food yield)." + APPROX),
        _field("production", "Production", "int", "workers", "neutral", B04,
               "Main workers in mining, manufacturing and construction, 2011 (Production yield; B-04)." + APPROX),
        _field("science", "Science", "int", "workers", "neutral", B04,
               "Main workers in information & communication, finance, real estate and professional services, 2011 "
               "(Science yield; B-04 sections J, K–M)." + APPROX),
        _field("culture", "Culture", "int", "workers", "neutral", B04,
               "Main workers in arts, entertainment and other services incl. domestic work, 2011 (Culture yield; "
               "B-04 sections R–U)." + APPROX),
        _field("gold", "Gold ≈", "inr", "₹ per year", "neutral", "rbi_gsdp",
               "≈ The state's GSDP (current prices, newest year) × the district's share of the state's people in 2011. "
               "No comparable district GDP is published for all of India, so this gives every district its state's "
               "GDP per person; null where RBI publishes no GSDP (Dadra and Nagar Haveli and Daman and Diu, "
               "Lakshadweep)."),
        *[_field(key, label, "pct", "share of land", "neutral", "worldcover", desc + LAND_NOTE)
          for key, (_, label, desc) in LAND.items()],
        _field("main_crop", "Main crop", "text", None, "neutral", CROPS,
               "The kind of crop with the most hectares (one of " + ", ".join(KINDS) + ")." + CROP_NOTE),
        _field("top_crops", "Biggest crops", "text", None, "neutral", CROPS,
               "The three single crops with the most hectares and their share of the reported area, ';'-separated."
               + CROP_NOTE),
        *[_field(col, KINDS[k][0], "pct", "of reported crop area", "neutral", CROPS,
                 f"Share of the reported crop area sown to {KINDS[k][0].lower()}"
                 + {"millets": " (pearl millet, sorghum, finger millet and the small millets)",
                    "pulses": " (chickpea, pigeon pea, lentil, the grams and other pulses)",
                    "oilseeds": " (groundnut, soybean, rapeseed and mustard, sesame, sunflower, castor and others; "
                                "coconut is counted with the plantation crops)"}.get(k, "") + "." + CROP_NOTE)
          for k, col in SHARE_COLUMNS.items()],
        _field("crops_area", "Reported crop area", "int", "hectares", "neutral", CROPS,
               "Hectares sown to the crops in the statistics, summed over seasons and crops (land sown twice counts "
               "twice). Null for a district with its parent's shares." + CROP_NOTE),
        _field("crops_year", "Crop year", "text", None, "neutral", CROPS,
               "The agricultural year (July to June) of the crop figures."),
        _field("crops_match", "Crop figures", "text", None, "neutral", CROPS,
               "How the crop row was found: \"district\" (its own), \"merged\" (Bhiwani with Charkhi Dadri), "
               "\"parent\" (the district it was carved from, ≈) or null (none: Delhi, Lakshadweep, Gilgit-Baltistan "
               "and PoK, and districts the statistics leave out)."),
        _field("method", "Census figures", "text", None, "neutral", "census_districts",
               "\"exact\": the district is one 2011 district, the numbers are the census's own. \"estimate\": its "
               "borders changed since 2011; workers, households and the rest are apportioned from the 2011 districts, the rural "
               "ones by rural people and the urban ones by urban people. Null: no census data (Gilgit-Baltistan and "
               "Pakistan-occupied Kashmir, where the Census could not count)."),
        _field("people_match", "2011 people", "text", None, "neutral", "census2011_subdistricts",
               "How the number of people was found: \"census\" (the district is one 2011 district), \"counted\" (the census's "
               "sub-districts add up to it) or \"estimate\" (a sub-district was divided and the published count is another, or "
               "there is none; ≈). Null: no census data."),
        _field("census_2011", "2011 districts", "text", None, "neutral", "census_districts",
               "Census 2011 codes of the 2011 district(s) the figures come from, ';'-separated, biggest share first."),
        _field("lgd", "LGD code", "text", None, "neutral", "lgd",
               "The district's code in the government's Local Government Directory, for joining other datasets. Two codes, "
               "';'-separated, where the map has as one a district since split (Bhiwani and Charkhi Dadri). Null: not matched."),
        _field("city", "City", "text", None, "neutral", "cities.json",
               "cities.json id of the city holding most of the people of the district's main 2011 parent district, else "
               "of the biggest city whose footprint reaches the district, or null."),
        _field("cell", "Map hex", "int", None, "neutral", "india_boundaries",
               "A representative Indian land hex: the one nearest the district's largest part's centre (in its own "
               "state where possible). Lets a district smaller than a hex still be found on the map."),
    ]


def _round(v, fmt):
    if v is None:
        return None
    if fmt in ("pct", "signed"):
        return round(v, 4)
    if fmt in ("int", "inr"):
        return round(v)
    return round(v, 1) if abs(v) < 1000 else round(v)


def _share(n, d) -> float | None:
    return n / d if n is not None and d else None


def centre(rings) -> tuple[float, float] | None:
    """Mean vertex of the district's largest ring (lon, lat): a stand-in for its centre."""
    if not rings:
        return None
    big = max(rings, key=len)
    return sum(p[0] for p in big) / len(big), sum(p[1] for p in big) / len(big)


def build() -> None:
    world = load_interim("_world")
    census_payload = load_interim_payload("_census_districts")
    census = {r["code"]: r for r in census_payload["data"]["districts"]}
    bounds = {d["code"]: d for d in load_interim("india_boundaries")["districts"]}
    rbi = load_interim("rbi_gsdp")
    projections = load_interim("population_projections")["states"]
    cities = json.loads((WEB_DATA / "cities.json").read_text())
    proj, grid, owner = MapProjection(**world["projection"]), HexGrid(**world["grid"]), world["owner"]
    state_idx = {code: k for k, code in enumerate(world["states"])}
    pct, cover = world.get("pct"), world.get("cover")
    pca11 = load_interim("census2011_pca")["districts"]
    nfhs = load_interim("nfhs5_districts")
    parent_name = {c: (pca11[r["parents"][0][0]]["name"] if r["parents"] else None) for c, r in census.items()}
    health = match_nfhs(nfhs["districts"], [bounds[c] for c in world["counties"]], parent_name, list(HEALTH))

    by_name = {}  # column → {district code: value}
    for col, src, field in (("mpi_poor", "niti_mpi", "headcount"),):
        m = district_names.match(load_interim(src)["districts"], [bounds[c] for c in world["counties"]], parent_name)
        by_name[col] = district_names.values(m, field)
        by_name[col.replace("_poor", "_match")] = {code: kind for code, (_, kind) in m.items()}
        print(f"    {src} match: {dict(Counter(kind for _, kind in m.values()))}")

    # No parent names and no CARVED_FROM: a code belongs to the district itself, never to the one it was carved from.
    lgd = district_names.match(load_interim("lgd")["districts"], [bounds[c] for c in world["counties"]], {})
    if any(kind == "parent" for _, kind in lgd.values()):
        raise ValueError("a district took its parent's LGD code")

    names16 = load_interim(C16)["names"]
    crops = district_crops(load_interim(CROPS), [bounds[c] for c in world["counties"]], parent_name)

    city_of: dict[str, str] = {}
    # A district most of whose people (in its main 2011 parent district) live in one city belongs to that city, even
    # when the city's footprint hex lies in a neighbour (Mumbai, Puducherry).
    city_ids = {c["id"] for c in cities}
    held: dict[str, tuple[int, str]] = {}
    for u in load_interim("census2011_pca")["uas"]:
        if u["id"] in city_ids:
            for oc, n in u["district_pop"].items():
                if n > held.get(oc, (0, ""))[0]:
                    held[oc] = (n, u["id"])
    for code, r in census.items():
        if r["parents"]:
            oc = r["parents"][0][0]
            n, uid = held.get(oc, (0, None))
            if uid and n * 2 > ((pca11.get(oc) or {}).get("total") or {}).get("TOT_P", 0):
                city_of[code] = uid
    for c in cities:  # sorted by population: the biggest city claims a district first
        for d in c.get("counties") or []:
            city_of.setdefault(d, c["id"])

    land_sum = [Counter() for _ in world["counties"]]
    land_n = Counter()
    for cell, s in enumerate(world["county_samples"]):
        if not s or not cover[cell] or owner[cell] < 0:
            continue
        for k in s:
            if k < 0:
                continue
            land_n[k] += 1
            for key, (pk, _, _) in LAND.items():
                land_sum[k][key] += pct[pk][cell]

    state_pop = census_state_pop(census_payload["data"]["districts"], {c: bounds[c]["state_code"] for c in census})
    fs = fields()
    columns = [f["key"] for f in fs]
    fmt = {f["key"]: f["format"] for f in fs}
    rows, methods = [], Counter()
    for k, code in enumerate(world["counties"]):
        b, cen = bounds[code], census[code]
        st = b["state_code"]
        pca = cen["pca"]["total"] if cen["pca"] else None
        gold, year = latest_gsdp(rbi, st)
        econ = profile(pca, jobs_from_b04(cen["b04"]["total"] if cen["b04"] else None),
                       urban=cen["pca"]["urban"] if cen["pca"] else None,
                       gold=share_gold(gold, (pca or {}).get("TOT_P"), state_pop[st]), gold_year=year)
        _, growth, _ = projected(projections.get(st))
        pop, area = econ["population"], cen["area_km2"]
        ctr = centre(b["rings"])
        cell = None
        if ctr:
            x, y = proj(*ctr)
            c = nearest_land(grid, owner, max(grid.cell_at(x, y), 0), x, y, state_idx.get(st, -9))
            cell = c if c >= 0 else None
        methods[cen["method"]] += 1
        c01 = (cen.get("c01") or {}).get("total")
        hl = (cen.get("hl") or {}).get("total")
        a02 = cen.get("a02")
        rel = {key: _share((c01 or {}).get(k), (c01 or {}).get("TOT_P")) for key, (k, _) in RELIGIONS.items()}
        biggest = max(RELIGION_IDS, key=lambda k: rel[k] or 0) if c01 else None
        hm = health[code]
        row = {
            "code": code, "name": official_names.district_name(st, b["name"]), "state": st.removeprefix("IN-"),
            "population": pop,
            "population_2026": pop * (1 + growth) if pop is not None and growth is not None else None,
            "households": econ["households"],
            "land_km2": area or None,
            "density": pop / area if pop is not None and area else None,
            "literacy": econ["literacy"], "sex_ratio": econ["sex_ratio"], "urban": econ["urban_share"],
            "sc": econ["sc_share"], "st": econ["st_share"],
            "decadal_growth": a02["p2011"] / a02["p2001"] - 1 if a02 and a02.get("p2001") else None,
            **rel, "religion": biggest if biggest and rel[biggest] else None,
            **district_languages(cen.get("c16"), names16),
            **{key: _share((hl or {}).get(k), (hl or {}).get("hh")) for key, (k, _, _) in AMENITIES.items()},
            **{key: (v / 100 if v is not None else None) for key, v in hm["values"].items()},
            "nfhs_match": hm["match"], "nfhs_district": hm["nfhs"],
            "mpi_match": by_name["mpi_match"][code],
            "mpi_poor": None if by_name["mpi_poor"][code] is None else by_name["mpi_poor"][code] / 100,
            "employed": econ["employed"],
            **{y: econ["yields"][y] for y in ("food", "production", "science", "culture", "gold")},
            **{key: (land_sum[k][key] / land_n[k] / 100 if land_n[k] else None) for key in LAND},
            **crops[code],
            "method": cen["method"], "people_match": cen["people_match"],
            "census_2011": ";".join(p[0] for p in cen["parents"]) or None,
            "lgd": ";".join(str(r["lgd"]) for r in lgd[code][0]) or None,
            "city": city_of.get(code),
            "cell": cell,
        }
        rows.append([row[c] if fmt[c] == "text" else _round(row[c], fmt[c]) for c in columns])

    write_web("counties.json", {
        "vintage": "Census of India 2011 on 2021 district borders (geoBoundaries); GSDP: RBI Handbook 2025-26",
        "method": census_payload["data"]["method"],
        "census_2011_names": {oc: pca11[oc]["name"] for oc in sorted(
            {p[0] for cen in census.values() for p in cen["parents"]}, key=int) if oc in pca11},
        "fields": fs, "columns": columns, "rows": rows,
    })
    print(f"    NFHS-5 match: {dict(Counter(h['match'] for h in health.values()))}")
    print(f"    {len(rows)} districts: {methods['exact']} with the census's own figures, {methods['estimate']} "
          f"apportioned (≈), {methods[None]} without census data; {sum(1 for r in rows if r[columns.index('city')])} "
          f"reached by a city")
