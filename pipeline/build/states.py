"""States and union territories: the same economic profile as a city (Census 2011 + RBI GSDP), ranks, a label anchor.

Census figures are the sums of the state's current districts (census_districts.py), i.e. Census 2011 on today's
borders: for a state whose borders have not changed they equal the census's own state totals; Andhra Pradesh and
Telangana, Jammu and Kashmir and Ladakh, and the merged Dadra and Nagar Haveli and Daman and Diu are re-assembled
from their districts. `population_2026` and `growth` (2011 → 2026) are the NCP/MoHFW projections (≈). Gold is the
state's GSDP (RBI), null for the two UTs RBI does not cover (Dadra and Nagar Haveli and Daman and Diu, Lakshadweep).
Also land-cover shares over the state's hexes and the MW of the power plants mapped in resources.json
(only the sites above each type's threshold, so not the state's total capacity).

`capitals` lists each state's capitals (source `capitals`): the main one first, then any summer, winter, joint or
legislature seat, each placed on the hex map like any site (sites.py) and tied to the census city on its hex, if any.

Telangana and Andhra Pradesh: the map's outlines (geoBoundaries) still have in Telangana the mandals of old Khammam that went
to Andhra Pradesh in 2014. Their `population` is the published count on today's borders (PEOPLE_2011); every other census figure,
and the districts, are on the map's outlines, so there the districts add up to MOVED_2014 more (or fewer) people than the state.

Ranks are among the 36 states and UTs (1 = largest). The label anchor is the state's
"pole of inaccessibility" on the hex map (the hex farthest from the border, by hex
steps, or one nearly as deep that fits a bigger name), turned along the state's long axis
when that helps, and sized to fit the run of the state's own hexes through the anchor.
`size` assumes ~0.6 em per character; for very small UTs (Chandigarh, Puducherry) the 14 km minimum
can exceed the state, so the frontend should still clamp or hide those labels.
"""

from __future__ import annotations

import json
import math
from collections import deque

from ..core.hexgrid import HexGrid
from ..core.paths import WEB_DATA
from ..core.store import load_interim, write_web
from . import official_names
from .economy import YIELDS, homes, jobs_from_b04, latest_gsdp, newest_common_year, profile
from .sites import Sites

REQUIRES = ["_world", "_census_districts", "rbi_gsdp", "population_projections", "resources.json", "capitals",
            "india_boundaries", "cities.json", "niti_mpi", "nfhs5_districts"]
PRODUCES = ["states.json"]

MIN_LABEL_KM, MAX_LABEL_KM = 14.0, 110.0  # suggested font height range, map km


def label_anchor(grid: HexGrid, owner: list[int], s: int, name: str) -> dict | None:
    """{x, y, angle, size} for state index `s`, or None if it owns no hex.

    angle: degrees, clockwise on screen (y down), in (-90, 90]. size: suggested font height in map km.
    """
    cells = [i for i, o in enumerate(owner) if o == s]
    if not cells:
        return None
    # Multi-source BFS from the border hexes inward.
    dist = {}
    queue = deque()
    for c in cells:
        nb = grid.neighbours(c)
        if len(nb) < 6 or any(owner[n] != s for n in nb):
            dist[c] = 0
            queue.append(c)
    while queue:
        c = queue.popleft()
        for n in grid.neighbours(c):
            if owner[n] == s and n not in dist:
                dist[n] = dist[c] + 1
                queue.append(n)
    pts = {c: grid.center(*grid.col_row(c)) for c in cells}
    mx = sum(p[0] for p in pts.values()) / len(cells)
    my = sum(p[1] for p in pts.values()) / len(cells)

    # Principal axis of the hex centres. Labels stay horizontal unless tilting them
    # along a clearly elongated state (at most 45°) allows a much bigger name.
    sxx = sum((p[0] - mx) ** 2 for p in pts.values())
    syy = sum((p[1] - my) ** 2 for p in pts.values())
    sxy = sum((p[0] - mx) * (p[1] - my) for p in pts.values())
    theta = 0.5 * math.atan2(2 * sxy, sxx - syy)  # (-90°, 90°], clockwise on screen
    angles = [0.0] + ([theta] if 1 <= abs(math.degrees(theta)) <= 45 else [])
    step = grid.radius / 4

    def reach(x: float, y: float, ux: float, uy: float) -> float:
        """Distance (km) from (x, y) along (ux, uy) before leaving the state's hexes."""
        t = 0.0
        while True:
            c = grid.cell_at(x + (t + step) * ux, y + (t + step) * uy)
            if c < 0 or owner[c] != s:
                return t + step / 2
            t += step

    def fit(c: int, t: float) -> float:
        """Font height (km) for a label centred on hex c at angle t: ~0.6 em per character
        over 90% of the local run through c, and no taller than 80% of the local breadth.
        The run is then re-measured along the label's top and bottom edges (twice), so the
        whole box, not just its centre line, stays inside the state."""
        (x, y), ux, uy = pts[c], math.cos(t), math.sin(t)
        across = 2 * min(reach(x, y, -uy, ux), reach(x, y, uy, -ux))
        h, offsets = 0.8 * across, [0.0]
        for _ in range(3):
            along = min(
                2 * min(reach(x - o * uy, y + o * ux, ux, uy), reach(x - o * uy, y + o * ux, -ux, -uy))
                for o in offsets
            )
            h = min(h, 0.9 * along / (0.6 * max(len(name), 4)))
            offsets = [0.0, h / 2, -h / 2]
        return h

    # Candidates: the pole of inaccessibility and hexes nearly as deep; pick the one (and angle)
    # that fits the biggest label, a tilted label only if it is 25% bigger than a flat one.
    far = max(dist.values())
    best = None
    for c in cells:
        if dist[c] < far - 1:
            continue
        for t in angles:
            size = fit(c, t) / (1.25 if t else 1.0)
            score = (round(size), -math.hypot(pts[c][0] - mx, pts[c][1] - my))
            if best is None or score > best[0]:
                best = (score, c, t, size * (1.25 if t else 1.0))
    _, pole, angle, size = best
    px, py = pts[pole]
    return {
        "x": round(px, 1),
        "y": round(py, 1),
        "angle": round(math.degrees(angle), 1),
        "size": round(max(MIN_LABEL_KM, min(MAX_LABEL_KM, size)), 1),
    }


PCT_KEYS = ["forest", "crop", "pasture", "grass", "shrub", "wetland", "developed"]
ENERGY_NOTE = ("Only the power plants and wind and solar clusters mapped as resources, each above its type's "
               "size threshold (e.g. coal plants of 1,000 MW or more), are counted: this is not the state's total "
               "generating capacity.")


def land_shares(world: dict, s: int) -> dict | None:
    """Mean world `pct` (0..100) over the state's cells with land-cover samples, as 0..1 fractions; None if none.
    A class the source does not measure (pasture) is None."""
    pct, cover, owner = world.get("pct"), world.get("cover"), world["owner"]
    if not pct or not cover:
        return None
    cells = [i for i, o in enumerate(owner) if o == s and cover[i]]
    if not cells:
        return None
    return {k: round(sum(pct[k][i] for i in cells) / len(cells) / 100, 3) if pct[k] else None for k in PCT_KEYS}


def energy_by_state() -> dict[str, dict] | None:
    """abbr → {unit, total, by_type, sites, note} summed from resources.json items of every MW type
    (states without a mapped site get zeros under "", the default row); None if resources.json is not built."""
    path = WEB_DATA / "resources.json"
    if not path.exists():
        return None
    res = json.loads(path.read_text())
    mw_types = [t["id"] for t in res["types"] if t["unit"] == "MW"]
    mw: dict[str, dict] = {}
    sites: dict[str, dict] = {}
    for it in res["items"]:
        if it["type"] in mw_types and it.get("state"):
            mw.setdefault(it["state"], dict.fromkeys(mw_types, 0))[it["type"]] += it["value"] or 0
            sites.setdefault(it["state"], dict.fromkeys(mw_types, 0))[it["type"]] += 1
    out = {}
    for abbr in ["", *mw]:
        by_type = {k: round(v) for k, v in mw.get(abbr, dict.fromkeys(mw_types, 0)).items()}
        out[abbr] = {"unit": "MW", "total": sum(by_type.values()), "by_type": by_type,
                     "sites": sites.get(abbr, dict.fromkeys(mw_types, 0)), "note": ENERGY_NOTE}
    return out


def capitals_by_state(world: dict) -> dict[str, list[dict]]:
    """abbr → [{name, role, note, x, y, cell, city, district}] in the table's order (the main capital first). x/y is the true
    position; `cell` its hex, or for an island with no hex nearby the state's nearest hex. `city` is the
    cities.json id whose hexes hold the capital, or null. A capital outside its own state's outline is an error,
    except the shared one (Chandigarh, capital of Punjab and Haryana, is a UT of its own)."""
    sites = Sites(world)
    out: dict[str, list[dict]] = {}
    for c in load_interim("capitals")["capitals"]:
        x, y = sites.proj(c["lon"], c["lat"])
        k = sites.state_of(x, y)
        inside = sites.abbrs[k] if k >= 0 else None
        shared = c["name"] == "Chandigarh" and inside == "CH"
        if inside != c["state"] and not shared:
            raise ValueError(f"capital {c['name']} of {c['state']} lies in {inside}: check its position")
        cell = sites.locate(x, y, rings=2, state=inside if shared else c["state"])
        if cell < 0:  # an island with no hex of its own (Kavaratti): the nearest hex of its state
            own = sites.abbrs.index(c["state"])
            mine = [i for i, o in enumerate(sites.owner) if o == own]
            cell = min(mine, key=lambda i: math.dist(sites.grid.center(*sites.grid.col_row(i)), (x, y)), default=-1)
        if cell < 0:
            raise ValueError(f"capital {c['name']} ({c['state']}) is not on the map")
        out.setdefault(c["state"], []).append({
            "name": c["name"], "role": c["role"], "note": c["note"], "x": round(x, 1), "y": round(y, 1),
            "cell": cell, "city": sites.city_near(cell), "district": sites.district_of(x, y, inside),
        })
    return out


# Telangana's 2011 people without the mandals that went to Andhra Pradesh in 2014: 3,50,03,674, the state's own Directorate of
# Economics and Statistics (https://ecostat.telangana.gov.in/telangana_glance.html). Andhra Pradesh has the rest of the 8,45,80,777
# people of the undivided state (Census 2011 PCA). It is also the base of the official projections, 35,004 thousand.
PEOPLE_2011 = {"IN-TS": 35_003_674, "IN-AP": 84_580_777 - 35_003_674}
MOVED_2014 = 190_304  # people of those mandals: the map's ten old districts of Telangana have 3,51,93,978

GROWTH_FROM, GROWTH_TO = "2011", "2026"


def add_records(recs: list[dict | None]) -> dict | None:
    """Key-wise sum of count records (PCA or B-04); None if there are none or one is missing."""
    recs = [r for r in recs]
    if not recs or any(r is None for r in recs):
        return None
    out = {}
    for k in recs[0]:
        vals = [r.get(k) for r in recs]
        out[k] = None if any(v is None for v in vals) else sum(vals)
    return out


def projected(proj: dict | None) -> tuple[int | None, float | None, list[int] | None]:
    """(population 2026, growth 2011 → 2026, [2011, 2026]) from a projections row (≈)."""
    if not proj or not proj.get(GROWTH_FROM) or not proj.get(GROWTH_TO):
        return None, None, None
    return proj[GROWTH_TO], round(proj[GROWTH_TO] / proj[GROWTH_FROM] - 1, 4), [int(GROWTH_FROM), int(GROWTH_TO)]


def state_census(state_codes: list[str], state_of: dict[str, str], census: dict) -> list[dict]:
    """Per state: {"pca": total, "urban": urban PCA, "b04": B-04 total} summed over its current districts."""
    rows = census["districts"]
    out = []
    for code in state_codes:
        mine = [r for r in rows if state_of[r["code"]] == code and r["pca"] is not None]
        out.append({
            "pca": add_records([r["pca"]["total"] for r in mine]),
            "urban": add_records([r["pca"]["urban"] for r in mine]),
            "b04": add_records([r["b04"]["total"] for r in mine]),
        })
    return out


def build() -> None:
    world = load_interim("_world")
    census = load_interim("_census_districts")
    rbi = load_interim("rbi_gsdp")
    proj = load_interim("population_projections")
    mpi = load_interim("niti_mpi")["states"]
    nfhs = load_interim("nfhs5_districts").get("states") or {}
    grid = HexGrid(**world["grid"])
    owner = world["owner"]
    meta = json.loads((WEB_DATA / "world.json").read_text())
    state_of = {c["code"]: c["state"] for c in meta["counties"]}
    names = {s["code"]: s for s in meta["states"]}

    capitals = capitals_by_state(world)
    energy = energy_by_state()
    if energy is None:
        print("    resources.json not built yet: energy left null")
    states = []
    counted = state_census(world["states"], state_of, census)
    # Only when the two states' districts add up to the undivided state: then the difference is the border of 2014.
    undivided = sum(c["pca"]["TOT_P"] for code, c in zip(world["states"], counted)
                    if code in PEOPLE_2011 and c["pca"]) == sum(PEOPLE_2011.values())
    for i, (code, cen) in enumerate(zip(world["states"], counted)):
        m = names[code]
        gold, year = latest_gsdp(rbi, code)
        pop26, growth, years = projected(proj["states"].get(code))
        pc = rbi["pc_nsdp"].get(code, {}).get(year) if year else None
        states.append({
            "code": code,
            "abbr": m["abbr"],
            "name": official_names.state_name(code, m["name"]),
            "type": m["type"],
            **profile(cen["pca"], jobs_from_b04(cen["b04"]), urban=cen["urban"], gold=gold, gold_year=year),
            **({"population": PEOPLE_2011[code]} if undivided and code in PEOPLE_2011 else {}),
            **homes([r["hl"] for r in census["districts"] if state_of[r["code"]] == code], mpi.get(code)),
            **{k: None if (v := nfhs.get(code, {}).get(k)) is None else round(v / 100, 4)
               for k in ("stunting", "institutional_births", "clean_fuel", "sanitation")},
            "pc_nsdp": round(pc) if pc is not None else None,
            "population_2026": pop26,
            "growth": growth,
            "growth_years": years,
            "ranks": {},
            "capitals": capitals.get(m["abbr"], []),
            "label": label_anchor(grid, owner, i, m["name"]),
            "land": land_shares(world, i),
            "energy": dict(energy.get(m["abbr"]) or energy[""]) if energy is not None else None,
        })
    for y in YIELDS:
        key = y["key"]
        ranked = sorted((s for s in states if s["yields"][key] is not None), key=lambda s: -s["yields"][key])
        for r, s in enumerate(ranked, 1):
            s["ranks"][key] = r
        for s in states:
            s["ranks"].setdefault(key, None)
    write_web("states.json", states)
    no_gold = [s["abbr"] for s in states if s["yields"]["gold"] is None]
    older = [f"{s['abbr']} {s['gdp_year']}" for s in states if s["gdp_year"] and s["gdp_year"] != newest_common_year(rbi)]
    print(f"    {len(states)} states/UTs; Gold (GSDP) {newest_common_year(rbi)}"
          + (f", older year for {', '.join(older)}" if older else "") + (f"; no GSDP: {', '.join(no_gold)}" if no_gold else ""))
