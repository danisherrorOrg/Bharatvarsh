"""Districts (the file keeps its US-era name counties.json): one row per district on the map, column-oriented.

The 735 districts of world.json (geoBoundaries 2021), each with its Census 2011 figures carried onto today's borders
by census_districts.py (`method` says whether they are the census's own or apportioned, ≈), the five yields (Gold
≈: the state's GSDP shared out by population), land-cover shares averaged over the district's hex samples
(world.py `pct`), a representative hex, and the biggest city whose footprint reaches it.
"""

from __future__ import annotations

import json
from collections import Counter

from ..core.geo import MapProjection
from ..core.hexgrid import HexGrid
from ..core.paths import WEB_DATA
from ..core.store import load_interim, load_interim_payload, write_web
from .cities import nearest_land
from .economy import census_state_pop, jobs_from_b04, latest_gsdp, profile, share_gold
from .states import projected

REQUIRES = ["_world", "_census_districts", "india_boundaries", "rbi_gsdp", "population_projections", "cities.json"]
PRODUCES = ["counties.json"]

CENSUS = "census2011_pca"
B04 = "census2011_b04"
LAND = {  # output key → (world pct key, label, description)
    "forest": ("forest", "Forest", "Share of the district's land under tree cover or mangroves (ESA WorldCover 10, 95)"),
    "crop": ("crop", "Cropland", "Share of the district's land in cropland (ESA WorldCover 40)"),
    "grass": ("grass", "Grassland", "Share of the district's land in grassland, moss or lichen (ESA WorldCover 30, 100)"),
    "developed": ("developed", "Built-up", "Share of the district's land that is built up (ESA WorldCover 50)"),
}
LAND_NOTE = (", averaged over the hex samples that fall in the district (each hex's share counted once per sample). "
             "Null for small districts that no sample hits.")
APPROX = (" For a district whose borders changed since 2011 (method \"estimate\") this is the census count of its "
          "2011 district(s) apportioned to today's borders (≈).")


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
               "People counted on 1 March 2011 (Census 2011 Primary Census Abstract)." + APPROX),
        _field("population_2026", "Population 2026 ≈", "int", "people", "neutral", "population_projections",
               "≈ 2011 population × the state's projected growth to 1 March 2026 (NCP/MoHFW projections); the "
               "projections are for states, so this assumes the district grew like its state."),
        _field("households", "Households", "int", "households", "neutral", CENSUS, "Households, 2011." + APPROX),
        _field("land_km2", "Area", "km2", "km²", "neutral", "india_boundaries",
               "Area of the district's simplified geoBoundaries outline (equal-area map projection)."),
        _field("density", "Density", "float", "people / km²", "neutral", CENSUS,
               "People per km²: 2011 population ÷ area."),
        _field("literacy", "Literacy", "pct", "of people 7+", "good", CENSUS,
               "Literates among people aged 7 and over (Census 2011: P_LIT ÷ (TOT_P − P_06))."),
        _field("sex_ratio", "Sex ratio", "int", "females per 1,000 males", "neutral", CENSUS,
               "Females per 1,000 males, 2011."),
        _field("urban", "Urban share", "pct", "of people", "neutral", CENSUS,
               "Share of people living in towns (statutory and census towns), 2011."),
        _field("sc", "Scheduled Castes", "pct", "of people", "neutral", CENSUS, "Scheduled Castes share of people, 2011."),
        _field("st", "Scheduled Tribes", "pct", "of people", "neutral", CENSUS, "Scheduled Tribes share of people, 2011."),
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
        _field("method", "Census figures", "text", None, "neutral", "census_districts",
               "\"exact\": the district is one 2011 district, the numbers are the census's own. \"estimate\": its "
               "borders changed since 2011; counts are apportioned from the 2011 districts (rural people by area, "
               "urban people by built-up land, ESA WorldCover). Null: no census data (the polygon over "
               "Gilgit-Baltistan and PoK)."),
        _field("census_2011", "2011 districts", "text", None, "neutral", "census_districts",
               "Census 2011 codes of the 2011 district(s) the figures come from, ';'-separated, biggest share first."),
        _field("city", "City", "text", None, "neutral", "cities.json",
               "cities.json id of the biggest city whose footprint reaches the district, or null."),
        _field("cell", "Map hex", "int", None, "neutral", "india_boundaries",
               "A representative Indian land hex: the one nearest the district's largest part's centre (in its own "
               "state where possible). Lets a district smaller than a hex still be found on the map."),
    ]


def _round(v, fmt):
    if v is None:
        return None
    if fmt == "pct":
        return round(v, 4)
    if fmt in ("int", "inr"):
        return round(v)
    return round(v, 1) if abs(v) < 1000 else round(v)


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

    city_of: dict[str, str] = {}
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
        row = {
            "code": code, "name": b["name"], "state": st.removeprefix("IN-"),
            "population": pop,
            "population_2026": pop * (1 + growth) if pop is not None and growth is not None else None,
            "households": econ["households"],
            "land_km2": area or None,
            "density": pop / area if pop is not None and area else None,
            "literacy": econ["literacy"], "sex_ratio": econ["sex_ratio"], "urban": econ["urban_share"],
            "sc": econ["sc_share"], "st": econ["st_share"], "employed": econ["employed"],
            **{y: econ["yields"][y] for y in ("food", "production", "science", "culture", "gold")},
            **{key: (land_sum[k][key] / land_n[k] / 100 if land_n[k] else None) for key in LAND},
            "method": cen["method"],
            "census_2011": ";".join(p[0] for p in cen["parents"]) or None,
            "city": city_of.get(code),
            "cell": cell,
        }
        rows.append([row[c] if fmt[c] == "text" else _round(row[c], fmt[c]) for c in columns])

    write_web("counties.json", {
        "vintage": "Census of India 2011 on 2021 district borders (geoBoundaries); GSDP: RBI Handbook 2025-26",
        "method": census_payload["data"]["method"],
        "fields": fs, "columns": columns, "rows": rows,
    })
    print(f"    {len(rows)} districts: {methods['exact']} with the census's own figures, {methods['estimate']} "
          f"apportioned (≈), {methods[None]} without census data; {sum(1 for r in rows if r[columns.index('city')])} "
          f"reached by a city")
