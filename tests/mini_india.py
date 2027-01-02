"""A small, hand-made India: every source interim the builders read, for 2 states and 3 districts.

NOT real data: the outlines are rectangles and the figures are round numbers. Only names, codes and city positions are
real, because the builders look some of them up (2011 state codes, NFHS spellings).

    lat 18.3 ┌─────────┬───────────┬──────────────────┐
             │ Khammam │ Bhadradri │  Visakhapatnam   │ sea
             │  (TS)   │   (TS)    │      (AP)        │
    lat 16.9 └─────────┴───────────┴──────────────────┘
        lon 79.9     80.5        81.4               83.4      + Sri Lanka, a foreign country, far to the south

In 2011 both states were Andhra Pradesh (28), with two districts: Khammam (541) covered today's Khammam and Bhadradri,
and Visakhapatnam (544) is unchanged. So the fixture has an apportioned pair ("estimate") and an "exact" district.
"""

from __future__ import annotations

import base64
import struct
import zlib
from array import array

SOUTH, NORTH = 16.9, 18.3
LON = {"TS1": (79.9, 80.5), "TS2": (80.5, 81.4), "AP1": (81.4, 83.4)}
KHAMMAM, BHADRADRI, VIZAG = "TS1", "TS2", "AP1"  # district codes

# People: 2011 district → (rural, urban). India is these two districts.
PEOPLE = {"541": (2_000_000, 600_000), "544": (2_200_000, 2_000_000)}
INDIA_POP = 6_800_000
GROUPS = ["plantation", "mining", "manufacturing_hhi", "manufacturing", "utilities", "construction", "trade_hhi", "trade",
          "transport", "accommodation", "information_hhi", "information", "finance_professional", "admin_public",
          "education_health", "other_services_hhi", "other_services"]


# A climate year (mm of rain and °C, January to December): 880 mm, 800 of it in June–September.
CRU_RAIN = [10, 10, 10, 10, 10, 200, 200, 200, 200, 10, 10, 10]
CRU_TEMP = [20.0, 22.0, 26.0, 30.0, 32.0, 30.0, 28.0, 28.0, 28.0, 26.0, 22.0, 20.0]


def rect(west, east, south=SOUTH, north=NORTH):
    return [[[west, south], [east, south], [east, north], [west, north], [west, south]]]


def pca(people, farm=0.2):
    """A Primary Census Abstract record in fixed proportions."""
    n = lambda share: round(people * share)  # noqa: E731
    return {"No_HH": n(0.25), "TOT_P": people, "TOT_M": n(0.52), "TOT_F": n(0.48), "P_06": n(0.1), "P_LIT": n(0.63),
            "P_SC": n(0.15), "P_ST": n(0.05), "TOT_WORK_P": n(0.45), "MAINWORK_P": n(0.4), "MAIN_CL_P": n(farm / 2),
            "MAIN_AL_P": n(farm / 2)}


def b04(people, farm=0.2, **groups):
    """Main workers (40% of the people) by group: farm workers, then the rest evenly but for `groups` (shares of people)."""
    even = (0.4 - farm - sum(groups.values())) / (len(GROUPS) - len(groups))
    out = {"cultivators": round(people * farm / 2), "agri_labourers": round(people * farm / 2)}
    out |= {g: round(people * groups.get(g, even)) for g in GROUPS}
    return {"main": sum(out.values()), **out}


def add(*recs):
    return {k: sum(r[k] for r in recs) for k in recs[0]}


def parts(make):
    """{2011 district: {rural, urban, total}} from make(district, people, "rural"|"urban")."""
    out = {}
    for d, (r, u) in PEOPLE.items():
        rural, urban = make(d, r, "rural"), make(d, u, "urban")
        out[d] = {"rural": rural, "urban": urban, "total": add(rural, urban)}
    return out


def _relief(step=40.0):
    """The relief_tiles interim on squares of 40 km."""
    import math

    from pipeline.core.geo import MAP_BBOX, MapProjection

    _, width, height = MapProjection.fit(MAP_BBOX)
    cols, rows = math.ceil(width / step), math.ceil(height / step)
    return {"step_km": step, "cols": cols, "rows": rows, "h": [[None if i == rows - 1 else 100 * j for j in range(cols)] for i in range(rows)],
            "low_km": step / 2, "low": [[-5 if i >= 2 * rows - 2 else 50 * j for j in range(2 * cols)] for i in range(2 * rows)]}


CITY_IDS = ("28-802947", "28-502300000", "28-802900", "28-802901", "28-802902", "28-802903")


def tiny_picture() -> str:
    """A grey picture of 4 bits, as data/manual/built_up/make_extract.py writes them."""
    chunk = lambda kind, body: struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body))  # noqa: E731
    return base64.b64encode(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 2, 1, 4, 0, 0, 0, 0))
                            + chunk(b"IDAT", zlib.compress(b"\0\x1a")) + chunk(b"IEND", b"")).decode()


def interims() -> dict[str, dict]:
    """{interim name: {"vintage", "data"}}, fresh on every call."""
    census = parts(lambda d, n, kind: pca(n, 0.3 if kind == "rural" else 0.02))
    # Khammam's towns are full of schools and hospitals: over a third of the urban main workers.
    work = parts(lambda d, n, kind: b04(n, 0.3) if kind == "rural" else b04(n, 0.02, **({"education_health": 0.14} if d == "541" else {})))
    faith = parts(lambda d, n, kind: {
        "TOT_P": n, "hindu": round(n * (0.8 if d == "541" else 0.3)), "muslim": round(n * 0.1),
        "christian": round(n * (0.02 if d == "541" else 0.52)), "sikh": round(n * 0.005),
        "buddhist": round(n * 0.01), "jain": round(n * 0.015), "other": round(n * 0.02), "not_stated": round(n * 0.03)})
    homes = parts(lambda d, n, kind: {
        k: round(n * 0.25 * s) for k, s in {"hh": 1, "tap": 0.5, "electricity": 0.9, "latrine": 0.4, "banking": 0.6,
                                            "tv": 0.5, "computer": 0.05, "phone": 0.7, "two_wheeler": 0.2, "car": 0.02,
                                            "no_assets": 0.15}.items()})
    # Mother tongues: Telugu, with Koya (a language outside the Eighth Schedule) spoken by a third of rural Khammam.
    def mother_tongues(d, n, kind):
        koya = round(n * 0.34) if d == "541" and kind == "rural" else 0
        urdu = round(n * 0.05)
        out = {"021000": n - koya - urdu, "021046": n - koya - urdu, "022000": urdu, "022001": urdu}
        return {**out, "069000": koya, "069001": koya} if koya else out
    tongues = {}
    for d, (r, u) in PEOPLE.items():  # not parts(): urban Khammam has no Koya speakers
        rural, urban = mother_tongues(d, r, "rural"), mother_tongues(d, u, "urban")
        tongues[d] = {"rural": rural, "urban": urban, "total": {c: rural.get(c, 0) + urban.get(c, 0) for c in {*rural, *urban}}}
    names = {"541": "Khammam", "544": "Visakhapatnam"}
    meta = lambda recs: {d: {"state": "28", "name": names[d], **r} for d, r in recs.items()}  # noqa: E731
    total = lambda recs, kind="total": add(*(r[kind] for r in recs.values()))  # noqa: E731

    def city(id_, name, kind, people, district, towns):
        return {"id": id_, "kind": kind, "name": name, "state": "28", **pca(people, 0.02),
                "district_pop": {district: people}, "towns": towns}

    # Elevation: a 0.05° lattice, land at 100 m with a high ridge in the north of Bhadradri, sea at -60 m to the east and south.
    lattice = [(79.9 + 0.05 * i, 16.4 + 0.05 * j) for i in range(83) for j in range(39)]
    alt = [(-60 if lon > 83.4 or lat < SOUTH else 1500 + 700 * ((i // 39 + i) % 2) if 80.6 < lon < 81.3 and lat > 17.9 else 100)
           for i, (lon, lat) in enumerate(lattice)]

    # Land cover at 0.1°, one character per cell from 79.0E, 19.0N: crops, trees in Bhadradri, two built-up spots, sea.
    rows = []
    for r in range(30):
        lat = 19.0 - 0.1 * r - 0.05
        row = ""
        for c in range(50):
            lon = 79.0 + 0.1 * c + 0.05
            row += ("b" if (80.0 < lon < 80.3 and 17.1 < lat < 17.4) or (83.0 < lon < 83.4 and 17.5 < lat < 17.9)
                    else "w" if lon > 83.4 or lat < SOUTH else "t" if 80.5 < lon < 81.4 else "c")
        rows.append(row)

    year = {y: None for y in ("2023-24", "2024-25", "2025-26")}
    ages = ["0-4", "5-9", "10-14", "15-19", "20-24", "25-29", "30-34", "35-39", "40-44", "45-49", "50-54", "55-59", "60-64",
            "65-69", "70-74", "75-79", "80+"]
    levels = ["illiterate", "literate_no_level", "below_primary", "primary", "middle", "matric", "higher_secondary",
              "diploma_non_technical", "diploma_technical", "graduate"]
    place = lambda name, lon, lat, pop: {"id": sum(map(ord, name)), "name": name, "ascii": name, "alt": [], "lon": lon,  # noqa: E731
                                         "lat": lat, "fcode": "PPL", "admin1": "", "population": pop}
    plant = lambda name, mw, lon, lat, fuel: {  # noqa: E731
        "name": name, "mw": mw, "lon": lon, "lat": lat, "fuel": fuel, "other_fuels": [], "year": 2002, "owner": "NTPC",
        "source": "CEA", "generation_gwh": None, "generation_year": None}
    road = lambda type_, rank, *pts: {"type": type_, "expressway": 0, "scalerank": rank, "lines": [list(map(list, pts))]}  # noqa: E731

    data = {
        "india_boundaries": {
            "states": [{"code": "IN-TS", "abbr": "TS", "name": "Telangana", "type": "state", "rings": rect(79.9, 81.4)},
                       {"code": "IN-AP", "abbr": "AP", "name": "Andhra Pradesh", "type": "state", "rings": rect(81.4, 83.4)}],
            "districts": [{"code": c, "name": n, "state_code": s, "rings": rect(*LON[c])} for c, n, s in
                          [(KHAMMAM, "Khammam", "IN-TS"), (BHADRADRI, "Bhadradri", "IN-TS"), (VIZAG, "Visakhapatnam", "IN-AP")]]},
        "country_outlines": {"countries": [{"id": "LKA", "name": "Sri Lanka", "hi": "श्रीलंका", "polygons": [[r] for r in rect(80.0, 81.5, 6.0, 9.5)]}]},
        "plate_model": {"ages": [0, 5], "turns": {"501": [[1, 0, 0, 0], [0.999, 0.0447, 0, 0]]}, "pieces": [{"plate": 501, "from": None, "rings": rect(79.0, 84.0)}]},
        "natural_earth": {"countries": [{"name": "Sri Lanka", "rings": rect(80.0, 81.5, 6.0, 9.5)}], "lakes": [],
                          "rivers": [{"name": "Godavari", "rank": 3, "featurecla": "River",
                                      "line": [[80.0, 18.0], [81.0, 17.6], [82.0, 17.0]]}]},
        # A lake with an island in Khammam and a named river; world.json's Godavari has no OpenStreetMap river near it.
        "hydrolakes": {"lakes": [
            {"id": 7, "name": None, "name_source": None, "kind": "unknown", "area_km2": 0.4, "volume_mcm": None, "depth_m": None,
             "elev_m": 90.0, "rings": rect(82.0, 82.006, 17.5, 17.506)},
            {"id": 5, "name": "Palair Lake", "name_source": "osm", "kind": "reservoir", "area_km2": 110.0, "volume_mcm": 60.0, "depth_m": 4.0,
             "elev_m": 100.0, "rings": rect(80.1, 80.2, 17.1, 17.2) + rect(80.14, 80.15, 17.14, 17.15)}]},
        "osm_rivers": {"rivers": [{"name": "Munneru", "length_km": 95.0, "lines": [[[80.0, 17.9], [80.1, 17.5], [80.2, 17.0]]]},
                                  {"name": None, "length_km": 20.0, "lines": [[[82.6, 17.6], [82.8, 17.6]]]}]},
        "dams": {"dams": [
            {"id": "osm1", "name": None, "lon": 82.0, "lat": 17.5, "height_m": None, "length_m": None, "opened": None, "river": None, "building": False, "lake": 7},
            {"id": "Q1", "name": "Palair Dam", "lon": 80.2, "lat": 17.15, "height_m": 30.0, "length_m": 900.0, "opened": 1928, "river": "Munneru",
             "building": False, "lake": 5}]},
        "etopo": {"lon": [p[0] for p in lattice], "lat": [p[1] for p in lattice], "alt": alt},
        "worldcover": {"west": 79.0, "north": 19.0, "res": 10, "cols": 50, "rows": rows,
                       "legend": {".": 0, "t": 10, "c": 40, "b": 50, "w": 80}},
        "datameet_districts_2011": {"districts": [
            {"code": "541", "state": "28", "name": "Khammam", "rings": rect(79.9, 81.4)},
            {"code": "544", "state": "28", "name": "Visakhapatnam", "rings": rect(81.4, 83.4)}]},
        # Khammam's sub-districts: the directory puts one in Khammam, one by hand in Bhadradri, and its towns are under none.
        "census2011_subdistricts": {
            "areas": [{"district": "541", "code": "05001", "name": "Khammam", "rural": 800_000, "urban": 0, "lgd": 697},
                      {"district": "541", "code": "05002", "name": "Kothagudem", "rural": 1_200_000, "urban": 0, "lgd": None},
                      {"district": "541", "code": "99999", "name": "Area not under any Sub-district", "rural": 0, "urban": 600_000, "lgd": None},
                      {"district": "544", "code": "05003", "name": "Vizag", "rural": 2_200_000, "urban": 2_000_000, "lgd": None}],
            "placed": [{"district_2011": "541", "subdistrict_2011": "05002", "name": "Kothagudem", "state": "IN-TS", "district": "Bhadradri", "why": ""}],
            "published": []},
        "census2011_pca": {
            "nation": {k: total(census, k) for k in ("total", "rural", "urban")}, "districts": meta(census),
            "uas": [city("28-802947", "Visakhapatnam (M Corp.)", "town", 1_700_000, "544", ["Visakhapatnam (M Corp.)"]),
                    city("28-502300000", "Khammam UA", "ua", 260_000, "541", ["Khammam (M)"]),
                    city("28-802900", "Kothagudem (M)", "town", 120_000, "541", ["Kothagudem (M)"])]},
        "census2011_b04": {"groups": ["cultivators", "agri_labourers", *GROUPS], "districts": meta(work),
                           "states": {"28": {k: total(work, k) for k in ("total", "rural", "urban")}}},
        "census2011_c01": {"districts": meta(faith)},
        "census2011_hl": {"districts": meta(homes)},
        "census2011_c16": {"names": {"021000": "Telugu", "021046": "Telugu", "022000": "Urdu", "022001": "Urdu",
                                     "069000": "Koya", "069001": "Koya"},
                           "districts": {d: {"state": "28", **r} for d, r in tongues.items()}},
        # Crops: Khammam (its 2011 name) grows rice, cotton and chillies; Bhadradri, carved out of it in 2016, has no
        # row and takes Khammam's shares; Visakhapatnam's district is missing from the table.
        "des_apy": {"crops": {"rice": {"name": "Rice", "group": "cereal"}, "cotton": {"name": "Cotton", "group": "fibre"},
                              "chillies": {"name": "Chillies", "group": "spice"}},
                    "districts": [{"state": "IN-TS", "name": "Khammam", "lgd": 1, "year": "2022-2023",
                                   "area_ha": {"cotton": 90_000, "rice": 80_000, "chillies": 30_000}}]},
        "census2011_a02": {"districts": {"541": {"p2001": 2_500_000, "p2011": 2_600_000},
                                         "544": {"p2001": 3_500_000, "p2011": 4_200_000}}},
        # Class I city tables: the UA of Khammam has none, so its age and education rows must be null.
        "census2011_cities": {"cities": {"28-802947": {
            "name": "Visakhapatnam (M Corp.)", "age": {a: 100_000 for a in ages}, "education": {e: 90_000 for e in levels}}}},
        "geonames_cities": {"places": [place("Visakhapatnam", 83.20161, 17.68009, 1_700_000),
                                       place("Khammam", 80.15143, 17.24767, 260_000),
                                       place("Kothagudem", 80.61889, 17.55107, 120_000),
                                       # towns: one kept; one GeoNames gives its district's figure (null); one in a city's hex
                                       place("Narsipatnam", 82.61, 17.67, 33_000), place("Paderu", 82.66, 18.07, 400_000),
                                       place("Madhurawada", 83.21, 17.69, 40_000)]},
        # 2025-26 is reported by one of two states, so 2024-25 is the year to use.
        "rbi_gsdp": {"years": list(year),
                     "gsdp": {"IN-TS": {**year, "2023-24": 14e12, "2024-25": 16e12},
                              "IN-AP": {**year, "2023-24": 14e12, "2024-25": 15e12, "2025-26": 17e12}},
                     "pc_nsdp": {"IN-TS": {**year, "2023-24": 350_000.0, "2024-25": 380_000.0}, "IN-AP": {**year, "2024-25": 266_000.0}}},
        # Made-up capitals inside each rectangle: Khammam a census city, a second one in AP that is not.
        "capitals": {"capitals": [
            {"state": "TS", "name": "Khammam", "role": "capital", "note": None, "lat": 17.24767, "lon": 80.15143, "source": "x"},
            {"state": "AP", "name": "Visakhapatnam", "role": "capital", "note": None, "lat": 17.68009, "lon": 83.20161, "source": "x"},
            {"state": "AP", "name": "Paderu", "role": "winter", "note": "Made up", "lat": 18.07, "lon": 82.66, "source": "x"}]},
        "population_projections": {"nation": {"2011": 6_800_000, "2026": 7_730_000},
                                   "states": {"IN-TS": {"2011": 2_600_000, "2026": 2_900_000},
                                              "IN-AP": {"2011": 4_200_000, "2026": 4_830_000}}},
        # The survey, the MPI and the flood index each miss a district: Visakhapatnam has no survey or MPI row (null);
        # Bhadradri has no MPI or flood row (its 2011 parent's figure).
        "nfhs5_districts": {"districts": [
            {"state": "IN-TS", "name": "Khammam", "stunting": 25.0, "institutional_births": 99.0, "clean_fuel": 80.0, "sanitation": 75.0},
            {"state": "IN-TS", "name": "Bhadradri Kothagudem", "stunting": 35.0, "institutional_births": 90.0, "clean_fuel": 60.0,
             "sanitation": 65.0}]},
        # The newest survey: Khammam with both figures, Bhadradri only with the new one (its borders changed), Visakhapatnam with none.
        "nfhs6_districts": {"districts": [
            {"state": "IN-TS", "name": "Khammam", "stunting": 20.0, "stunting_before": 25.0, "institutional_births": 99.5,
             "institutional_births_before": 99.0},
            {"state": "IN-TS", "name": "Bhadradri Kothagudem", "stunting": 30.0, "institutional_births": 92.0}],
            "states": {"IN-TS": {"stunting": 28.0, "stunting_before": 33.0, "institutional_births": 97.0, "institutional_births_before": 97.0}},
            "nation": {"stunting": 29.3, "stunting_before": 35.5, "institutional_births": 90.6, "institutional_births_before": 88.6}},
        # More lenses (issue 25): the same surveys, houses whose known shares are those of `homes`, and states with and without a figure.
        "nfhs6_more": {"districts": [
            {"state": "IN-TS", "name": "Khammam", "age_under15": 20.0, "age_over60": 12.0, "women_school10": 50.0, "women_internet": 60.0,
             "vaccinated": 80.0, "health_insurance": 70.0},
            {"state": "IN-TS", "name": "Bhadradri Kothagudem", "age_under15": 22.0, "age_over60": 11.0, "women_school10": 40.0,
             "women_internet": 50.0, "vaccinated": None, "health_insurance": 75.0}]},
        "nfhs5_anaemia": {"districts": [{"state": "IN-TS", "name": "Khammam", "anaemia_women": 55.0},
                                        {"state": "IN-TS", "name": "Bhadradri Kothagudem", "anaemia_women": 60.0}]},
        "census2011_houses": {"districts": {d: {kind: {"electricity": 0.9, "latrine": 0.4, "banking": 0.6, "no_assets": 0.15, "two_wheeler": 0.2,
                                                       "one_room": 0.3, "rented": 0.1, "internet_home": 0.02}
                                                for kind in ("rural", "urban", "total")} for d in ("541", "544")}},
        "night_lights": {"districts": {"541": {"name": "Khammam", "light": 1.2}, "544": {"name": "Visakhapatnam", "light": 3.0}}},
        "rbi_social": {"infant_deaths": {"IN": 24.0, "IN-TS": 17.0, "IN-AP": 18.0}, "life_expectancy": {"IN-TS": 70.8, "IN-JK": 74.4},
                       "irrigated": {"IN-TS": 0.66, "IN-AP": 0.5}, "groundwater": {"IN-TS": 45.9, "IN-AP": 29.8}},
        # Issue 17: cells of 0.1° with 100 people each, and a survey without a figure for Andhra Pradesh.
        "ghs_pop": {"west": 79.0, "north": 19.0, "step": 0.1, "cols": 60, "scale": 100,
                    "rows": [base64.b64encode(zlib.compress(array("I", [10_000] * 60).tobytes())).decode()] * 40},
        "plfs_2025": {"states": {"IN-TS": {"unemployment": 0.04, "youth_unemployment": 0.13, "wpr": 0.6, "wpr_female": 0.45, "farm_share": 0.4, "graduate": 0.17}},
                      "nation": {"unemployment": 0.031, "youth_unemployment": 0.099, "wpr": 0.574, "wpr_female": 0.388, "farm_share": 0.4303, "graduate": 0.141}},
        "tourist_visits": {"indian_visits": {"IN-TS": 88240000, "IN-AP": 290270000}, "foreign_visits": {"IN-TS": 155000, "IN-AP": 176900}},
        "nfhs6_women_paid": {"women_paid": {"IN": 0.308, "IN-TS": 0.532}},
        "lgd": {"districts": [{"state": "IN-TS", "name": "Khammam", "lgd": 697}]},
        "niti_mpi": {"districts": [{"state": "IN-TS", "name": "Khammam", "headcount": 4.0}],
                     "states": {"IN-TS": 5.88, "IN-AP": 6.06}, "nation": 14.96},
        "census_ages": {"districts": {"541": {"male": [5] * 17, "female": [4] * 17, "unknown": 1}, "544": {"male": [120_000] * 17, "female": [120_000] * 17, "unknown": 120_000}}},
        "landslide_atlas": {"districts": [{"state": "IN-TS", "name": "Khammam", "rank": 4}]},
        "flood_severity": {"districts": [{"state": "IN-TS", "name": "Khammam", "dfsi": 9.0},
                                         {"state": "IN-AP", "name": "Visakhapatnam", "dfsi": 14.5}]},
        # Projections: 1 °C more around 2050 than now, 20 more hot days, and the measured rain.
        "climate_2050": {"cells": (squares := [[i, j] for i in range(64, 77) for j in range(316, 337)]), "fields": {
            f"{v}.{when}.{p}": [[n + k * step + (10 if "2040" in when else 0) * step] * len(squares) for n in row]
            for v, row, step in (("hd35", [100], 2), ("tr26", [50], 2), ("prpercnt", [10], 1), ("tas", [250], 1), ("tasmax", [250, 350, 330, 300], 1),
                                 ("tasmin", [150, 250, 250, 200], 1), ("pr", [40, 40, 700, 100], 0))
            for when in ("historical.1995-2014", "ssp126.2020-2039", "ssp126.2040-2059", "ssp370.2020-2039", "ssp370.2040-2059")
            for k, p in enumerate(("p10", "median", "p90"))}},
        "ibtracs_ni": {"first_season": 1990, "last_season": 2025, "cyclonic_kt": 34, "storms": [
            {"sid": "2014279N11096", "season": 2014, "name": "HUDHUD", "points": [[85.0, 16.5, 95], [83.3, 17.7, 100], [82.5, 18.7, 50]],
             "times": ["2014-10-12 00:00:00", "2014-10-12 06:00:00", "2014-10-12 12:00:00"]}]},
        "usgs_earthquakes": {"start": "1976-01-01", "end": "2025-12-31", "min_mag": 5.0,
                             "quakes": [{"id": "q1", "lon": 80.7, "lat": 17.9, "mag": 5.3}]},
        # Over the size threshold: Simhadri, the coalfield, and the two wind farms of one hex together. Under it: the small coal plant.
        "wri_gppd": {"plants": [plant("SIMHADRI", 2000, 83.09, 17.59, "coal"), plant("SMALL COAL", 90, 80.7, 17.6, "coal"),
                                plant("WIND A", 70, 82.0, 17.5, "wind"), plant("WIND B", 60, 82.01, 17.5, "wind")]},
        "coal_directory": {"as_of": "2025-04-01", "positions": {"Godavari Valley": {"lon": 80.62, "lat": 17.55}},
                           "fields": [{"field": "Godavari Valley", "state": "Telangana", "proved_mt": 11000.0, "total_mt": 23000.0},
                                      {"field": "Godavari Valley", "state": "Andhra Pradesh", "proved_mt": 1000.0, "total_mt": 4000.0}]},
        "ppac_oil_gas": {"years": ["2024-25", "2025-26"], "crude_tmt": {}, "positions": {"KG offshore": {
            "name": "Krishna–Godavari offshore", "state": "AP", "lon": 82.4, "lat": 16.6, "offshore": True, "note": None}},
                         "gas_mmscm": {"KG offshore": {"kind": "offshore", "2024-25": 11000.0, "2025-26": 10500.0}}},
        "city_growth": {"cities": {}},
        # A picture of 2 by 1 spots: one built over by 1975, one by 2020.
        "built_up": {"years": list(range(1975, 2021, 5)), "share": 0.1, "pictures": dict.fromkeys(CITY_IDS, tiny_picture()), "hexes": {},
                     "cities": {i: {"km": 0, "built_km2": [1.0 + k for k in range(10)]} for i in CITY_IDS}},
        # Khammam has no count of its own in 1901, Visakhapatnam none at all.
        "people_1901": {"years": list(range(1901, 2012, 10)), "districts": {
            "541": {"state": "TS", "name": "Khammam", "people": [None] + [1_000_000] * 9 + [2_500_000, 2_600_000]},
            "544": {"state": "AP", "name": "Visakhapatnam", "people": [None] + [2_000_000] * 9 + [3_500_000, 4_200_000]}},
            "states": {"IN": [3_000_000] * 10 + [6_000_000, 6_800_000], "TS": [900_000] + [1_000_000] * 9 + [2_500_000, 2_600_000],
                       "AP": [None] + [2_000_000] * 9 + [3_500_000, 4_200_000]}},
        "world_bank": {"countries": {"IND": {"code": "IN", "name": "India"}, "LKA": {"code": "LK", "name": "Sri Lanka"}},
                       "indicators": {k: {"2024": {"IND": 60.0, "LKA": 40.0, "WLD": 50.0 if k in ("life", "gdp_person", "internet") else 100.0}} for k in
                                      ("population", "life", "gdp", "gdp_person", "exports", "imports", "articles", "internet", "area", "cereals")}},
        "metal_mines": {"mines": [{"type": "bauxite", "name": "Araku", "state": "Andhra Pradesh", "lon": 82.9, "lat": 18.2}]},
        # The last road is in Sri Lanka and must not be drawn.
        "natural_earth_roads": {"roads": [road("Major Highway", 3, (80.0, 17.3), (81.5, 17.5), (83.2, 17.7)),
                                          road("Major Highway", 3, (80.2, 7.0), (81.2, 9.0))],
                                "rail": [{"scalerank": 6, "lines": [[[80.1, 17.2], [83.2, 17.7]]]}]},
        "osm_highways": {"points": [["NH16", 17.3 + 0.4 * k / 200, 80.0 + 3.2 * k / 200] for k in range(201)]},
        "mopsw_ports": {"year": "2024-25", "ports": [{
            "id": "Visakhapatnam", "name": "Visakhapatnam Port", "state": "AP", "lon": 83.29, "lat": 17.69, "tons": 82_000_000,
            "overseas": 60_000_000, "coastal": 22_000_000, "tons_prev": 81_000_000, "rank": 1}]},
        "aai_airports": {"year": "2024-25", "airports": [
            {"id": "VTZ", "aai_name": "VISAKHAPATNAM", "name": "Visakhapatnam Airport", "city": "Visakhapatnam", "lon": 83.2245,
             "lat": 17.7211, "passengers": 2_900_000, "passengers_prev": 2_800_000},
            {"id": "XXX", "aai_name": "TINY", "name": "Tiny", "city": "Tiny", "lon": 81.0, "lat": 17.5, "passengers": 5_000,
             "passengers_prev": 0}]},
        "unesco_whc": {"sites": [{"id": 1570, "name": "Kakatiya Rudreshwara (Ramappa) Temple, Telangana", "category": "Cultural",
                                  "inscribed": 2021, "area_ha": None, "danger": False, "transboundary": False,
                                  "countries": ["India"], "points": [[79.96, 18.24]]}]},
        "national_parks": {"parks": [{"name": "Papikonda", "state": "Andhra Pradesh", "year": 2008, "area_km2": 1012.9}],
                           "positions": {"Papikonda": {"name": "Papikonda National Park", "lon": 81.6, "lat": 17.483}}},
        # Climate: the same year everywhere, twice as wet east of 81.4° (Visakhapatnam) as west of it.
        "cru_cl2": {"res": 1 / 6, "window": [79, 16, 84, 19], "months": 12, "cells": [
            [round(79.5 + (i + 0.5) / 6, 4), round(16.5 + (j + 0.5) / 6, 4), [p * (2 if 79.5 + (i + 0.5) / 6 > 81.4 else 1) for p in CRU_RAIN],
             CRU_TEMP, [10.0] * 12] for i in range(27) for j in range(12)]},
        # Yearly rainfall, 1901-2025, on 0.5-degree cells: west of 81.4 E, every fifth year of 1976-2025 is 40% short
        # (ten dry years); east of it rain is steady (none).
        "cru_ts_rain": {"res": 0.5, "first": 1901, "last": 2025, "cells": [
            [lon + 0.25, lat + 0.25, [600 if lon < 81.4 and y >= 1976 and y % 5 == 0 else 1000 for y in range(1901, 2026)]]
            for lon in [79.5 + 0.5 * i for i in range(10)] for lat in [16.5 + 0.5 * j for j in range(5)]],
            # 25 °C until 1990, 25.6 °C after
            "temperature": [[lon + 0.25, lat + 0.25, [25.0 if y <= 1990 else 25.6 for y in range(1901, 2026)]]
                            for lon in [79.5 + 0.5 * i for i in range(10)] for lat in [16.5 + 0.5 * j for j in range(5)]]},
        # Hindi names: one district by another spelling, a temple, and one with no label (left out).
        "wikidata_hindi_names": {"districts": [{"state": "IN-AP", "name": "Vishakhapatnam", "hi": "विशाखापत्तनम"}],
                                 "places": {"Q30": "खम्मम मंदिर"}, "rivers": {"Nowhere": "कहीं नहीं"}},
        # Mountains: a hill in Khammam, a summit a little off Visakhapatnam's coast (the nearest land hex's state), a
        # pass with no height; a range in India and one in Sri Lanka, which is not named.
        "wikidata_mountains": {"peaks": [{"id": "Q10", "name": "Papikonda Peak", "lon": 81.5, "lat": 17.5, "elev_m": 1000},
                                         {"id": "Q11", "name": "Khammam Hill", "lon": 80.2, "lat": 17.3, "elev_m": 400},
                                         {"id": "Q12", "name": "Off the Coast", "lon": 83.42, "lat": 17.6, "elev_m": 300}],
                               "passes": [{"id": "Q20", "name": "Araku Ghat", "lon": 82.9, "lat": 18.1, "elev_m": None}]},
        # The ground around each peak for its 3D view: a 3 x 3 grid, 1 km apart, highest in the middle (one dip below sea).
        "terrain_tiles": {"zoom": 9, "grid": 3, "step_km": 1.0, "half_km": 1.0, "peaks": {
            q: {"summit_m": top, "h": [top - 300, top - 200, top - 300, top - 100, top, top - 100, -20, top - 200, top - 300]}
            for q, top in (("Q10", 990), ("Q11", 395), ("Q12", 280))}},
        # The ground of the whole map for the 3D model, on a coarse grid: 100 m by the column, the last row sea.
        "relief_tiles": _relief(),
        # An illustrated city map whose top is east: a drawn fort north of the middle, and a lake without a drawing or a fact.
        "city_maps": {"cities": [{"slug": "vizag", "city": "28-802947", "en": "Vizag", "hi": "विज़ाग", "state": "AP", "own": True, "about_en": "A port.", "about_hi": "एक बंदरगाह।",
                                  "places": [{"id": "fort", "art": "gate", "lat": 17.71, "lon": 83.2, "size": 100, "en": "Fort", "hi": "किला",
                                              "fact_en": "A fort.", "fact_hi": "एक किला।", "source": "https://en.wikipedia.org/wiki/Fort"},
                                             {"id": "lake", "art": None, "lat": 17.7, "lon": 83.2, "size": 0, "en": "Lake", "hi": "झील",
                                              "fact_en": None, "fact_hi": None, "source": None}],
                                  "ground": {"id": "vizag", "lat": 17.7, "lon": 83.2, "up": 90, "w": 4000, "h": 3000, "houses": [1, 2, 9, 9, 0, 1, 1]}}]},
        # Recordings are files, which this India has none of.
        "language_voices": {"words": []},
        # Heritage: a temple on a circuit in Khammam, a fort a little off Visakhapatnam's coast (the nearest land hex's
        # state), a better-known mosque, and a stupa in Sri Lanka, with no Indian land near (left out).
        "wikidata_heritage": {"circuits": [{"id": "jyotirlinga", "name": "The twelve Jyotirlingas", "faith": "Hindu",
                                            "source": "https://en.wikipedia.org/wiki/Jyotirlinga",
                                            "unmapped": [{"name": "Lost Shrine", "why": "no published position"}]}],
                              "unmapped": [],
                              "sites": [{"id": "Q30", "name": "Khammam Temple", "kind": "temple", "lon": 80.15, "lat": 17.25,
                                         "sitelinks": 3, "en": True, "asi": None, "whs": False, "circuits": ["jyotirlinga"],
                                         "listed": True, "built": ["c13", ["Dravidian architecture"], []]},
                                        {"id": "Q31", "name": "Sea Fort", "kind": "fort", "lon": 83.42, "lat": 17.6,
                                         "sitelinks": 1, "en": False, "asi": "N-AP-1", "whs": False, "circuits": [], "listed": False},
                                        {"id": "Q32", "name": "Vizag Mosque", "kind": "mosque", "lon": 83.2, "lat": 17.7,
                                         "sitelinks": 9, "en": True, "asi": None, "whs": True, "circuits": [], "listed": False},
                                        {"id": "Q33", "name": "Lanka Stupa", "kind": "buddhist", "lon": 80.7, "lat": 7.3,
                                         "sitelinks": 20, "en": True, "asi": None, "whs": False, "circuits": [], "listed": False}]},
        "natural_earth_regions": {"regions": [
            {"name": "Papi Hills", "kind": "range", "wikidata": None, "scalerank": 4, "rings": rect(80.6, 82.0, 17.4, 17.6)},
            {"name": "Lanka Hills", "kind": "range", "wikidata": None, "scalerank": 4, "rings": rect(80.4, 81.2, 6.8, 8.0)}]},
        # Nature: a tiger reserve in Visakhapatnam with a national park inside it, a sanctuary in Sri Lanka (left out), a
        # reserved forest in Khammam, a zoo and a city park; tigers seen in the park and in Khammam, an elephant nowhere near.
        "osm_nature": {
            "areas": [{"id": "r1", "name": "Papi Tiger Reserve", "kind": "tiger_reserve", "designation": None, "wikidata": None,
                       "area_km2": 2400.0, "rings": [r[:-1] for r in rect(81.6, 82.4, 17.2, 17.8)]},
                      {"id": "w2", "name": "Papikonda National Park", "kind": "national_park", "designation": "National Park",
                       "wikidata": "Q7132626", "area_km2": 400.0, "rings": [r[:-1] for r in rect(81.8, 82.0, 17.4, 17.6)]},
                      {"id": "w3", "name": "Lanka Sanctuary", "kind": "wildlife_sanctuary", "designation": None, "wikidata": None,
                       "area_km2": 50.0, "rings": [r[:-1] for r in rect(80.6, 80.8, 7.2, 7.4)]}],
            "forests": [{"id": "w4", "name": "Khammam Reserved Forest", "reserved": True, "wikidata": None, "area_km2": 120.0,
                         "rings": [r[:-1] for r in rect(80.0, 80.2, 17.0, 17.2)]}],
            "zoos": [{"id": "w5", "name": "Indira Gandhi Zoological Park", "kind": "zoo", "zoo": None, "wikidata": None,
                      "area_km2": 2.5, "lon": 83.34, "lat": 17.76},
                     {"id": "n6", "name": "Town Park", "kind": "park", "zoo": None, "wikidata": None, "area_km2": None,
                      "lon": 80.15, "lat": 17.25}]},
        "gbif_wildlife": {
            "species": [{"id": "tiger", "name": "Tiger", "scientific": "Panthera tigris", "sign": "🐅"},
                        {"id": "elephant", "name": "Asian elephant", "scientific": "Elephas maximus", "sign": "🐘"},
                        {"id": "lion", "name": "Asiatic lion", "scientific": "Panthera leo", "sign": "🦁"}],
            "sightings": [{"species": "tiger", "lon": 81.9, "lat": 17.5, "dataset": "d1", "records": 3, "last_year": 2024},
                          {"species": "tiger", "lon": 80.1, "lat": 17.1, "dataset": "d1", "records": 1, "last_year": 2020},
                          {"species": "elephant", "lon": 80.3, "lat": 18.2, "dataset": "d2", "records": 2, "last_year": 2023}],
            "datasets": [{"key": "d1", "title": "One", "publisher": "P", "license": "CC0 1.0", "records": 4},
                         {"key": "d2", "title": "Two", "publisher": "P", "license": "CC BY 4.0", "records": 2}]},
        # Factories: a refinery at Visakhapatnam (two rows, one site, as Jamnagar's), a steel plant there and a textile centre in
        # Khammam.
        "ppac_refineries": {"not_drawn": ["Shut"], "refineries": [
            {"refinery": "Visakh (A)", "company": "HPCL", "capacity": 10.0, "crude_2024_25": 9.0, "crude_2025_26": 9.5,
             "site": "Visakh", "state": "Andhra Pradesh", "lat": 17.69, "lon": 83.25, "position_source": "x"},
            {"refinery": "Visakh (B)", "company": "HPCL", "capacity": 5.0, "crude_2024_25": 4.0, "crude_2025_26": 4.5,
             "site": "Visakh", "state": "Andhra Pradesh", "lat": 17.69, "lon": 83.25, "position_source": "x"}]},
        "industry_centres": {"sites": [
            {"type": "steel", "name": "Vizag Steel Plant", "state": "Andhra Pradesh", "lat": 17.62, "lon": 83.15,
             "position_source": "x", "evidence": "x"},
            {"type": "textile", "name": "Khammam", "state": "Telangana", "lat": 17.25, "lon": 80.15, "position_source": "x",
             "evidence": "x"}]},
        # A canal in Andhra Pradesh; a waterfall in Telangana and one in Sri Lanka (left out).
        "osm_canals_falls": {
            "canals": [{"name": "Eluru Canal", "length_km": 60.0, "lines": [[[81.5, 16.7], [81.0, 16.9]]]}],
            "falls": [{"id": "n1", "name": "Bogatha Falls", "height_m": 15.0, "height_from": "osm", "wikidata": None, "lon": 80.3, "lat": 17.4},
                      {"id": "n2", "name": "Dunhinda Falls", "height_m": 64.0, "height_from": "osm", "wikidata": None, "lon": 81.0, "lat": 7.0}]},
        # Transport: three stations (one in Sri Lanka, left out); a metro in Visakhapatnam whose line is mapped twice and
        # a station of a line still being built 5 km off it; a harbour at the Major Port (part of it), a fishing harbour.
        "wikidata_stations": {"stations": [
            {"id": "Q1", "name": "Visakhapatnam Junction", "code": "VSKP", "sitelinks": 9, "lon": 83.29, "lat": 17.72},
            {"id": "Q2", "name": "Khammam", "code": "KMT", "sitelinks": 3, "lon": 80.15, "lat": 17.25},
            {"id": "Q3", "name": "Colombo Fort", "code": "CMB", "sitelinks": 12, "lon": 79.85, "lat": 6.93}]},
        # The timetable: a train with a station it only passes, one whose second station has no place, and a special.
        "train_timetable": {"stations": {"VSKP": {"name": "VISAKHAPATNAM JN", "at": [83.29, 17.72]}, "AKP": {"name": "ANAKAPALLE", "at": [83.0, 17.69]},
                                         "KMT": {"name": "KHAMMAM", "at": None}, "CMB": {"name": "COLOMBO FORT", "at": [79.85, 6.93]}},
                            "trains": [{"number": "12001", "name": "VISAKHAPATNAM - KHAMMAM Exp", "type": "SF", "km": 360,
                                        "calls": [["VSKP", 1, 1380.0, 1380.0], ["AKP", 1, 1410.0, 1410.0], ["KMT", 2, 300.0, 300.0]]},
                                       {"number": "57001", "name": "Khammam Colombo Pass", "type": "Pass", "km": 900, "calls": [["KMT", 1, 60.0, 60.0], ["CMB", 2, 60.0, 60.0]]},
                                       {"number": "02001", "name": "Special", "type": "Exp", "km": 360, "calls": [["VSKP", 1, 60.0, 60.0], ["KMT", 1, 400.0, 400.0]]}]},
        "wikidata_all_stations": {"stations": [{"id": "Q2", "name": "Khammam", "code": "KMT", "lon": 80.15, "lat": 17.25},
                                               {"id": "Q4", "name": "Araku", "code": "ARK", "lon": 82.9, "lat": 18.2}]},
        "osm_hospitals": {"hospitals": [{"lon": 80.15, "lat": 17.25}, {"lon": 83.3, "lat": 17.7}]},
        "flight_airports": {"airports": [{"iata": "VTZ", "id": "Q5", "place": "Visakhapatnam", "name": "Visakhapatnam Airport", "lon": 83.22, "lat": 17.72}]},
        "more_seaports": {"ports": [{"id": "Q6", "place": "Far Port", "lon": 93.0, "lat": 11.0}]},
        "osm_transport": {
            "lines": [{"network": "Vizag Metro", "ref": "1", "name": "Blue Line", "kind": "subway", "colour": "blue",
                       "length_km": 15.0, "parts": [[[83.15, 17.75], [83.25, 17.75], [83.3, 17.75]]]},
                      {"network": "Vizag Metro", "ref": "1", "name": "Blue Line", "kind": "subway", "colour": "blue",
                       "length_km": 15.0, "parts": [[[83.15, 17.75], [83.3, 17.75]]]}],
            "stations": [{"id": "n1", "name": "Beach Road", "network": None, "lon": 83.2, "lat": 17.7505},
                         {"id": "n2", "name": "Future Stop", "network": "Vizag Metro", "lon": 83.2, "lat": 17.8}],
            "harbours": [{"id": "w1", "name": "Vizag Outer Harbour", "kind": "harbour", "wikidata": None, "lon": 83.3,
                          "lat": 17.68, "from": "osm"},
                         {"id": "w2", "name": "Bheemili Fishing Harbour", "kind": "fishing", "wikidata": None, "lon": 83.39,
                          "lat": 17.89, "from": "osm"}]},
        "nirf": {"year": 2025, "institutions": [{"id": "IR-1", "name": "Andhra University", "city": "Visakhapatnam",
                                                 "state": "Andhra Pradesh", "score": 60.0, "rank": 1}]},
    }
    return {name: {"name": name, "vintage": "hand-made", "files": ["x.csv"], "data": d} for name, d in data.items()}
