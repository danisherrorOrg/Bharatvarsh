"""Tile resources: India's large power plants, coalfields and oil and gas fields, placed on the hex map.

Like strategic resources on a Civ tile, but only meaningful sites: each type has a size threshold (stated in its
description). Power plants come from the WRI Global Power Plant Database (capacities as of 2019): coal, gas, hydro
and nuclear plants are single sites; solar and wind are filed as many small projects, so they are summed per hex
first. Coalfields are the Geological Survey of India's fields (Coal Directory of India, Table 2.3) with the largest
resources. Oil and gas are PPAC's producing areas (each onshore state, coal-bed methane state and offshore area),
shown at their main field; offshore areas sit on the nearest coast hex. Metal mines are a hand-placed list of major
mining centres, without figures. Factories: every oil refinery (PPAC, with its capacity) and a hand-placed list of the major
steel plants, car plants and cement and textile centres, without figures.

Each item is tagged with its state, district and (if any) the cities.json city whose footprint holds its hex, and
`summary` totals the mapped sites per type, nationally and per state.

`types` is listed in rank order (rarest/most significant first); the frontend can use that order when only one icon
fits a cell.
"""

from __future__ import annotations

import math
import re
from collections import defaultdict

from ..core.store import load_interim, load_interim_payload, write_web
from .sites import Sites

REQUIRES = ["_world", "india_boundaries", "wri_gppd", "coal_directory", "ppac_oil_gas", "metal_mines", "ppac_refineries",
            "industry_centres", "cities.json"]
PRODUCES = ["resources.json"]

# --- thresholds ------------------------------------------------------------------
PLANT_MIN = {"nuclear": 0, "hydro": 500, "coal": 1000, "gas": 500}  # MW, single plants by primary fuel
PARK_KM = 60  # a named solar park's hexes this close to its biggest one are the same site
CLUSTER_MIN = {"solar": 200, "wind": 100}  # MW summed per hex
COALFIELD_MIN = 2000  # Mt of geological resources (proved + indicated + inferred)
OIL_MIN = 100  # thousand tonnes of crude oil and condensate in the latest year
GAS_MIN = 100  # million standard cubic metres of gas (gross) in the latest year
OFFSHORE_RINGS = 12  # offshore fields snap to Indian land up to this many hexes away (Mumbai High is ~160 km out)

GPPD = "wri_gppd"
AS_OF = ("Capacity as WRI's Global Power Plant Database v1.3 lists it (the Central Electricity Authority's figures "
         "for 2019); plants built or enlarged since are not counted, so this understates today's capacity.")
CLUSTER = ("Projects are summed per hex (a solar park or wind zone is filed as many separate projects); a named solar "
           "park that spreads over neighbouring hexes is one site.")

MINES = ("One of the major {} centres on a hand-placed list (positions from Wikipedia or the USGS Mineral Resources Data "
         "System); not a complete list. No figure is shown: output is published by state, not by mine.")


CENTRES = ("One of the major {} on a hand-placed list: each is placed at its Wikipedia coordinate (the plant's own, or "
           "else its town's) and kept only where a Wikipedia article says what is made there. Not a complete list, and no "
           "figures: no open source gives them per plant.")


def _t(id, name, category, emoji, color, unit, description, source):
    return {"id": id, "name": name, "category": category, "emoji": emoji, "icon": f"r-{id}", "color": color,
            "unit": unit, "description": description, "source": source}


TYPES = [
    _t("nuclear", "Nuclear plant", "energy", "☢️", "#c77dff", "MW",
       f"Every nuclear power station in the database. Value is the station's capacity. {AS_OF}", GPPD),
    _t("uranium", "Uranium mine", "mineral", "☢️", "#7fae4a", None, MINES.format("uranium-mining"), "metal_mines"),
    _t("gold", "Gold mine", "mineral", "🥇", "#d9a92e", None, MINES.format("gold-mining"), "metal_mines"),
    _t("copper", "Copper mine", "mineral", "🟠", "#b8683a", None, MINES.format("copper-mining"), "metal_mines"),
    _t("lead_zinc", "Lead and zinc mine", "mineral", "⛏️", "#7d8a99", None, MINES.format("lead- and zinc-mining")
       + " Missing: Rampura Agucha in Rajasthan, the largest, for want of a reliable position.", "metal_mines"),
    _t("chromite", "Chromite mine", "mineral", "⛏️", "#4d6b5a", None, MINES.format("chromite-mining"), "metal_mines"),
    _t("bauxite", "Bauxite mine", "mineral", "⛏️", "#a8553a", None, MINES.format("bauxite-mining"), "metal_mines"),
    _t("manganese", "Manganese mine", "mineral", "⛏️", "#6a4f6e", None, MINES.format("manganese-mining"), "metal_mines"),
    _t("iron", "Iron ore mine", "mineral", "⛏️", "#7a3b28", None, MINES.format("iron-ore-mining"), "metal_mines"),
    _t("hydro", "Hydroelectric dam", "energy", "💧", "#3fa7d6", "MW",
       f"Hydro stations of at least {PLANT_MIN['hydro']:,} MW, pumped storage included. {AS_OF}", GPPD),
    _t("coal_mine", "Coalfield", "mineral", "⛏️", "#4a4038", "Mt coal resources",
       f"Coalfields holding at least {COALFIELD_MIN:,} million tonnes of coal (proved, indicated and inferred "
       "resources to 1,200 m, Geological Survey of India, as on 1 April 2025). A field that spans states (Raniganj, "
       "Rajmahal, Singrauli, Sohagpur, Godavari Valley) is one site, filed under the state with most of it. Shown at "
       "one point per field (Wikidata or Wikipedia); resources are not production.",
       "coal_directory"),
    _t("coal_plant", "Coal power plant", "energy", "🏭", "#d3cabd", "MW",
       f"Coal-fired stations of at least {PLANT_MIN['coal']:,} MW. {AS_OF}", GPPD),
    _t("gas_plant", "Gas power plant", "energy", "⚡", "#f08a24", "MW",
       f"Gas-fired stations of at least {PLANT_MIN['gas']:,} MW. Many run far below capacity for want of gas. "
       f"{AS_OF}", GPPD),
    _t("oil", "Oil field", "energy", "🛢️", "#3a2f2a", "thousand t/yr",
       f"Producing areas with at least {OIL_MIN} thousand tonnes of crude oil and condensate in the latest year "
       "(PPAC, by onshore state or offshore area). Each area is shown at its main field; offshore areas sit on the "
       "nearest coast hex. Value is the whole area's production.", "ppac_oil_gas"),
    _t("gas", "Natural gas field", "energy", "🔥", "#8fb3c9", "MMSCM/yr",
       f"Producing areas with at least {GAS_MIN} million standard cubic metres of gas (gross) in the latest year "
       "(PPAC, by onshore state, coal-bed methane state or offshore area). Each area is shown at its main field; "
       "offshore areas sit on the nearest coast hex. Value is the whole area's production.", "ppac_oil_gas"),
    _t("refinery", "Oil refinery", "industry", "🛢️", "#5e4a8a", "million t/yr",
       "Every refinery in PPAC's Ready Reckoner (Table 4.1). Value is its installed capacity on 1 April 2026 "
       "(provisional), million tonnes of crude oil a year; Reliance's two Jamnagar refineries, side by side, are one "
       "site. Positions from Wikipedia.", "ppac_refineries"),
    _t("steel", "Steel plant", "industry", "🏗️", "#6f7f8f", None,
       CENTRES.format("integrated steel plants (SAIL, RINL, NMDC, Tata Steel, JSW, Jindal Steel, AM/NS India)"),
       "industry_centres"),
    _t("car", "Car plant", "industry", "🚗", "#b0473a", None, CENTRES.format("car assembly plants"), "industry_centres"),
    _t("cement", "Cement works", "industry", "🧱", "#9a9384", None,
       CENTRES.format("cement-making towns (several works may stand around one town)"), "industry_centres"),
    _t("textile", "Textile centre", "industry", "🧵", "#b5547f", None,
       CENTRES.format("textile, knitwear and silk-weaving centres (thousands of mills and looms, not one factory)"),
       "industry_centres"),
    _t("wind", "Wind farms", "energy", "🌬️", "#9fd8cb", "MW",
       f"Wind capacity, shown where a hex totals at least {CLUSTER_MIN['wind']} MW. {CLUSTER} The database holds only "
       "the 108 wind farms registered under the UN's Clean Development Mechanism, a small part of India's wind fleet.",
       GPPD),
    _t("solar", "Solar farms", "energy", "☀️", "#ffc93c", "MW",
       f"Utility-scale solar capacity, shown where a hex totals at least {CLUSTER_MIN['solar']} MW (Wiki-Solar and "
       f"developer filings; rooftop solar is not included). {CLUSTER} The list stops around 2019, before most of "
       "India's large solar parks were finished.", GPPD),
]
RANK = {t["id"]: i for i, t in enumerate(TYPES)}
PLANT_TYPE = {"nuclear": "nuclear", "hydro": "hydro", "coal": "coal_plant", "gas": "gas_plant"}

# Central Electricity Authority short names → names a reader knows. Other names are tidied by _tidy().
NAMES = {
    "VINDH_CHAL STPS": "Vindhyachal STPS", "R_GUNDEM STPS": "Ramagundam STPS", "CHANDRAPUR_Coal": "Chandrapur",
    "S.SAROVAR RBPH": "Sardar Sarovar (river bed)", "S.SAROVAR CBPH": "Sardar Sarovar (canal head)",
    "R.A.P.S.": "Rajasthan Atomic Power Station", "M.A.P.P.": "Madras Atomic Power Station",
    "N.A.P.S": "Narora Atomic Power Station", "KUNDANKULAM": "Kudankulam", "TARAPUR": "Tarapur", "KAIGA": "Kaiga",
    "KAKRAPARA": "Kakrapar",
}
# The same station listed twice: drop the second row, but take its position when CEA's point is wrong
# (CEA's Kudankulam point is 60 km inland, in the Western Ghats; IAEA's is on the coast).
DUPLICATE = {"Kudankulam": ("KUNDANKULAM", "use_position")}
ACRONYMS = {"STPS", "TPS", "TPP", "UMPP", "CCPP", "CCCP", "CCGT", "GT", "GTPS", "HEP", "HE", "PSS", "LBPH", "RBPH",
            "CBPH", "NTPC", "NLC", "ST", "SPP", "CPP", "IPP", "SSK", "PH"}
ROMAN = {"I", "II", "III", "IV", "V", "VI", "VII", "VIII"}
# Same station, two rows: merged into the first (RAPS-1, 100 MW, is filed apart from units 2-6 under DAE).
MERGE = {"DAE RAJASTHAN": "R.A.P.S."}
# Wiki-Solar files a solar park's phases under a short code ('BhSP3', 'KUMSP} Greenko'): code → the park's name.
SOLAR_PARKS = {"BhSP": "Bhadla Solar Park", "KUMSP": "Kurnool Ultra Mega Solar Park", "NPKSP": "NP Kunta Solar Park",
               "PaSP": "Pavagada Solar Park", "ChSP": "Charanka Solar Park", "RUMS": "Rewa Ultra Mega Solar"}
_PARK = re.compile(r"^(" + "|".join(SOLAR_PARKS) + r")(?=[\d}\s]|$)")


def _word(w: str) -> str:
    parts = w.split("-")
    return "-".join(p if p in ACRONYMS or p in ROMAN or "." in p or p.isdigit() else p.title() for p in parts)


def _tidy(name: str) -> str:
    """Display form of a CEA/WRI name: 'MUNDRA TPP' → 'Mundra TPP', 'PRAGATI CCCP -III' → 'Pragati CCCP-III'."""
    if name in NAMES:
        return NAMES[name]
    name = re.sub(r"\s+-\s*", "-", name.replace("_", " ")).strip()
    if m := _PARK.match(name):
        return SOLAR_PARKS[m.group(1)] + name[m.end():].replace("}", "").rstrip()
    return " ".join(_word(w) for w in name.split()) if name.isupper() else name


def _park(name: str) -> str | None:
    m = _PARK.match(name)
    return SOLAR_PARKS[m.group(1)] if m else None


def _fmt(n: float) -> str:
    return f"{n:,.0f}"


def _wmean(group, weight) -> tuple[float, float]:
    total = sum(weight(g) for g in group) or 1
    return (sum(g["_x"] * weight(g) for g in group) / total, sum(g["_y"] * weight(g) for g in group) / total)


def _item(type_id, name, x, y, cell, value, detail, state=None):
    """`state`: the state the source files the site under (an abbr), else the official outline's at x/y (see build)."""
    return {"type": type_id, "name": name, "x": x, "y": y, "cell": cell, "value": value, "detail": detail,
            "_state": state}


def _plants() -> list[dict]:
    plants = load_interim("wri_gppd")["plants"]
    by_name = {p["name"]: p for p in plants}
    out = []
    for p in plants:
        if p["name"] in DUPLICATE:
            keep, how = DUPLICATE[p["name"]]
            if how == "use_position" and keep in by_name:
                by_name[keep]["lat"], by_name[keep]["lon"] = p["lat"], p["lon"]
            continue
        out.append(p)
    return out


def merge_parks(sites: Sites, clusters: dict) -> None:
    """Move a named solar park's projects into its biggest hex, from hexes within PARK_KM of it (in place), so a park
    such as NP Kunta is one site and not one per hex it touches. Other projects stay in their own hex."""
    held: dict[str, dict[int, float]] = {}
    for (fuel, cell), group in clusters.items():
        for p in group:
            if fuel == "solar" and (park := _park(p["name"])):
                held.setdefault(park, defaultdict(float))[cell] += p["mw"]
    centre = lambda c: sites.grid.center(*sites.grid.col_row(c))  # noqa: E731
    for park, by_cell in held.items():
        main = max(by_cell, key=by_cell.get)
        for cell in by_cell:
            if cell != main and math.dist(centre(cell), centre(main)) <= PARK_KM:
                group = clusters[("solar", cell)]
                clusters[("solar", main)] += [p for p in group if _park(p["name"]) == park]
                clusters[("solar", cell)] = [p for p in group if _park(p["name"]) != park]


def metal_mines(sites: Sites) -> list[dict]:
    names = {t["id"]: t["name"] for t in TYPES}
    items = []
    for m in load_interim("metal_mines")["mines"]:
        abbr = STATE_ABBR[m["state"]]
        x, y, cell = sites.place(m["lon"], m["lat"], state=abbr)
        at = sites.where(cell, x, y)["state"] if cell >= 0 else None
        if at != abbr:
            raise ValueError(f"mine {m['name']}: position is in {at}, not {abbr}")
        items.append(_item(m["type"], f"{m['name']} {names[m['type']].lower().removesuffix(' mine')} mines", x, y, cell, None,
                           f"{m['state']}. A major mining centre; no figure is published per mine", abbr))
    return items


def power_plants(sites: Sites) -> list[dict]:
    singles = defaultdict(list)  # (type, cell, station name) → plants (one, or a MERGE pair)
    clusters = defaultdict(list)  # (fuel, cell) → plants
    for p in _plants():
        if p["mw"] is None or p["lat"] is None:
            continue
        p["_x"], p["_y"], cell = sites.place(p["lon"], p["lat"])
        if cell < 0:
            continue
        if p["fuel"] in PLANT_MIN and p["mw"] >= PLANT_MIN[p["fuel"]]:
            singles[(PLANT_TYPE[p["fuel"]], cell, MERGE.get(p["name"], p["name"]))].append(p)
        elif p["fuel"] in CLUSTER_MIN:
            clusters[(p["fuel"], cell)].append(p)
    merge_parks(sites, clusters)

    items = []
    for (t, cell, _), group in singles.items():
        group.sort(key=lambda p: -p["mw"])
        lead = group[0]
        mw = sum(p["mw"] for p in group)
        x, y = _wmean(group, lambda p: p["mw"])
        # One year stands for a plant of many units, so it reads as an average of theirs: Vindhyachal's
        # 13 units started between 1987 and 2015 (https://en.wikipedia.org/wiki/Vindhyachal_Thermal_Power_Station) and it says 2002.
        bits = [f"started {lead['year']} (average year of its units)" if lead["year"] else None, lead["owner"]]
        if len(group) > 1:
            bits.append("with " + ", ".join(f"{_tidy(p['name'])} ({_fmt(p['mw'])} MW)" for p in group[1:]))
        if lead["other_fuels"]:
            bits.append("also burns " + ", ".join(lead["other_fuels"]))
        if lead["generation_gwh"]:
            bits.append(f"generated {_fmt(lead['generation_gwh'])} GWh in {lead['generation_year']}")
        items.append(_item(t, _tidy(lead["name"]), x, y, cell, round(mw), "; ".join(b for b in bits if b)))

    for (fuel, cell), group in clusters.items():
        mw = sum(p["mw"] for p in group)
        if mw < CLUSTER_MIN[fuel]:
            continue
        group.sort(key=lambda p: -p["mw"])
        lead = group[0]
        x, y = _wmean(group, lambda p: p["mw"])
        owners = list(dict.fromkeys(p["owner"] for p in group if p["owner"]))
        park_mw = defaultdict(float)
        for p in group:
            if park := _park(p["name"]):
                park_mw[park] += p["mw"]
        park = max(park_mw, key=park_mw.get) if park_mw else None
        if len(group) == 1:
            name = _tidy(lead["name"])
            detail = "; ".join(b for b in (lead["owner"], f"listed by {lead['source']}") if b)
        else:
            name = park if park and park_mw[park] >= 0.5 * mw else f"{_tidy(lead['name'])} (+{len(group) - 1})"
            ops = ", ".join(owners[:2]) + (f" and {len(owners) - 2} more" if len(owners) > 2 else "")
            detail = f"{len(group)} projects incl. {_tidy(lead['name'])} ({_fmt(lead['mw'])} MW)" + (f"; {ops}" if ops else "")
        items.append(_item(fuel, name, x, y, cell, round(mw), detail))
    return items


def coalfields(sites: Sites) -> tuple[list[dict], list[str]]:
    """(items, names of qualifying fields left out because no position for them is published)."""
    src = load_interim("coal_directory")
    fields = defaultdict(list)
    for r in src["fields"]:
        fields[r["field"]].append(r)
    items, unplaced = [], []
    for name, rows in fields.items():
        total = sum(r["total_mt"] for r in rows)
        if total < COALFIELD_MIN:
            continue
        pos = src["positions"].get(name)
        if pos is None:  # neither Wikidata nor Wikipedia gives the field (or a town named for it) a coordinate
            unplaced.append(f"{name} ({_fmt(total)} Mt)")
            continue
        rows.sort(key=lambda r: -r["total_mt"])
        x, y, cell = sites.place(pos["lon"], pos["lat"], state=STATE_ABBR.get(rows[0]["state"]))
        if cell < 0:
            continue
        proved = sum(r["proved_mt"] for r in rows)
        split = (" (" + ", ".join(f"{r['state']} {_fmt(r['total_mt'])}" for r in rows) + " Mt)") if len(rows) > 1 else ""
        detail = (f"{rows[0]['state'] if len(rows) == 1 else 'Across ' + ' and '.join(r['state'] for r in rows)}{split}; "
                  f"{_fmt(proved)} Mt proved, as on {src['as_of']}")
        items.append(_item("coal_mine", f"{name.replace('-River', ' Valley').replace('-Valley', ' Valley')} coalfield",
                           x, y, cell, round(total), detail, STATE_ABBR.get(rows[0]["state"])))
    return items, unplaced


STATE_ABBR = {"West Bengal": "WB", "Jharkhand": "JH", "Bihar": "BR", "Madhya Pradesh": "MP", "Chhattisgarh": "CG",
              "Uttar Pradesh": "UP", "Maharashtra": "MH", "Odisha": "OD", "Andhra Pradesh": "AP", "Telangana": "TS",
              "Sikkim": "SK", "Assam": "AS", "Arunachal Pradesh": "AR", "Meghalaya": "ML", "Nagaland": "NL",
              "Karnataka": "KA", "Rajasthan": "RJ"}


def oil_gas(sites: Sites) -> list[dict]:
    src = load_interim_payload("ppac_oil_gas")["data"]
    year = src["years"][-1]
    items = []
    for kind, table, floor, unit in (("oil", src["crude_tmt"], OIL_MIN, "thousand t"),
                                     ("gas", src["gas_mmscm"], GAS_MIN, "MMSCM")):
        for area, row in table.items():
            value = row[year]
            if value < floor:
                continue
            pos = src["positions"].get(area)
            if pos is None:
                raise ValueError(f"oil/gas area {area} ({value} {unit}) has no position in field_positions.csv")
            x, y, cell = sites.place(pos["lon"], pos["lat"], OFFSHORE_RINGS if pos["offshore"] else 1, pos["state"])
            if cell < 0:
                continue
            first = src["years"][0]
            trend = f"{_fmt(row[first])} in {first}"
            what = "coal-bed methane" if row.get("kind") == "cbm" else ("offshore" if pos["offshore"] else "onshore")
            detail = (f"{_fmt(value)} {unit} in {year} ({trend}); {what}"
                      + (f"; {pos['note']}" if pos["note"] else "")
                      + ("; shown on the nearest coast hex" if pos["offshore"] else ""))
            items.append(_item(kind, pos["name"], x, y, cell, round(value), detail, pos["state"]))
    return items


def factories(sites: Sites) -> list[dict]:
    """Refineries (one item per site, Jamnagar's two summed) and the hand-placed steel, car, cement and textile sites."""
    items, refineries = [], defaultdict(list)
    abbr_of = {st["name"]: st["abbr"] for st in load_interim("india_boundaries")["states"]}
    for r in load_interim("ppac_refineries")["refineries"]:
        refineries[r["site"]].append(r)
    for site, rows in refineries.items():
        r0 = rows[0]
        abbr = abbr_of[r0["state"]]
        x, y, cell = sites.place(r0["lon"], r0["lat"], 2, abbr)
        cap = round(sum(r["capacity"] for r in rows), 2)
        parts = " + ".join(f"{r['refinery'].split('(')[-1].rstrip(')')} {r['capacity']:g}" for r in rows) if len(rows) > 1 else ""
        crude = sum(r["crude_2025_26"] for r in rows)
        name = {"Koyali": "Gujarat Refinery (Koyali)", "Visakh": "Visakh Refinery"}.get(site, f"{site} Refinery")
        detail = (f"{r0['company']}; {cap:g} million t/yr capacity{f' ({parts})' if parts else ''}; "
                  f"processed {crude:g} million t of crude oil in 2025-26")
        items.append(_item("refinery", name, x, y, cell, cap, detail, abbr))
    what = {"steel": "Integrated steel plant", "car": "Car assembly plant", "cement": "Cement works around the town",
            "textile": "Textile centre"}
    for s in load_interim("industry_centres")["sites"]:
        abbr = abbr_of[s["state"]]
        x, y, cell = sites.place(s["lon"], s["lat"], 2, abbr)
        at = sites.where(cell, x, y)["state"] if cell >= 0 else None
        if at != abbr:
            raise ValueError(f"{s['type']} {s['name']}: position is in {at}, not {abbr}")
        items.append(_item(s["type"], s["name"], x, y, cell, None, f"{s['state']}. {what[s['type']]}; no figure is published", abbr))
    return items


NOT_ADDITIVE = {t["id"] for t in TYPES if t["source"] in ("metal_mines", "industry_centres")}  # no figures
SUMMARY_NOTE = ("Totals of the mapped sites only: each type has a size threshold (see its description), and power "
                "plants are as of 2019, so these are not a state's or India's full capacity or output.")


def summarize(items: list[dict], types: list[dict]) -> dict:
    """National and per-state {type: {count, value, unit}} over the mapped items."""
    def blank(t):
        return {"count": 0, "value": None if t["id"] in NOT_ADDITIVE else 0, "unit": t["unit"]}

    by_id = {t["id"]: t for t in types}
    national = {t["id"]: blank(t) for t in types}
    states: dict[str, dict] = {}
    for it in items:
        t = by_id[it["type"]]
        rows = [national[t["id"]]]
        if it["state"]:
            rows.append(states.setdefault(it["state"], {}).setdefault(t["id"], blank(t)))
        for row in rows:
            row["count"] += 1
            if row["value"] is not None and it["value"] is not None:
                row["value"] += it["value"]
    for row in [*national.values(), *(r for st in states.values() for r in st.values())]:
        if row["value"] is not None:
            row["value"] = round(row["value"])
    return {"note": SUMMARY_NOTE, "national": national, "states": dict(sorted(states.items()))}


def build() -> None:
    world = load_interim("_world")
    sites = Sites(world)
    fields, unplaced = coalfields(sites)
    items = power_plants(sites) + fields + oil_gas(sites) + metal_mines(sites) + factories(sites)
    items.sort(key=lambda it: (RANK[it["type"]], -(it["value"] or 0)))
    for it in items:  # before settle: the official state is the one at the site's true (or mean) point
        where = sites.where(it["cell"], it["x"], it["y"])
        filed = it.pop("_state")
        it["state"] = filed if filed in sites.abbrs else where["state"]
        it["county"], it["cbsa"] = where["county"], where["cbsa"]
        it["district"] = sites.district_of(it["x"], it["y"], it["state"])  # the place's own; `county` is its hex's
    true = [[round(it["x"], 1), round(it["y"], 1)] for it in items]
    moved = sites.settle(items)
    for it, at in zip(items, true, strict=True):
        if [it["x"], it["y"]] != at:  # drawn on the nearest hex of land: its card and its pin keep the true position
            it["at"] = at
    present = {it["type"] for it in items}
    types = [dict(t) for t in TYPES if t["id"] in present]
    for t in types:
        if t["id"] == "coal_mine" and unplaced:
            t["description"] += (f" Left out for want of a published position: {', '.join(unplaced)}.")
    write_web("resources.json", {"types": types, "items": items, "summary": summarize(items, types)})
    counts = defaultdict(int)
    for it in items:
        counts[it["type"]] += 1
    print("    " + ", ".join(f"{t['id']} {counts[t['id']]}" for t in TYPES))
    print(f"    {len(items)} items; {moved} sat off their land hex and were moved to its centre")
