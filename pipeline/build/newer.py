"""Figures newer than the census of 2011 (issue 17), in a file of their own: newer.json.

* People of 2025 in each district and hex, from the cells of GHS-POP (about 900 m). Each cell is cut by the districts' outlines: three lines of
  latitude through it, each with the exact part of the cell's width that lies in a district. People of cells on the coast that lie partly outside the
  outlines are lost (the build prints how many it finds in all). The people of a hex are those of the cells whose middle it holds.
* Work, unemployment and graduates of each state, from the labour force survey of 2025.

The file is shaped like more_lenses.json, and web/js/newer.js puts it among the other data; without it the map has what it had.
"""

from __future__ import annotations

import base64
import json
import math
import zlib
from array import array

from ..core.geo import MapProjection
from ..core.hexgrid import HexGrid
from ..core.paths import WEB_DATA
from ..core.store import load_interim, load_interim_payload, write_web
from .lenses import percentile_domain
from .more_lenses import GOLDS, GREENS, GROUPS, PURPLES, REDS, STATE, _lens

REQUIRES = ["_world", "india_boundaries", "ghs_pop", "plfs_2025", "counties.json", "states.json"]
PRODUCES = ["newer.json"]

LINES = 3  # lines of latitude through each cell
KM_PER_DEGREE = 111.195  # of latitude, on a sphere of 6371 km

PEOPLE_NOTE = ("A modelled estimate for 2025, not a count: India's last census was in 2011. It carries that census forward and shares people out over the "
               "buildings that satellites see. The official projection for 2026 is made another way and is often lower: do not compare the two.")
WORK_NOTE = ("Labour force survey of January to December 2025: an estimate from a sample, uncertain in the small states and territories. Not to be compared "
             "with the surveys before 2025, whose design was different.")
TABLE = " (PLFS annual report 2025, National Statistics Office, table {})."

DENSITY = _lens("density_2025", "people", "Population 2025", "l-people", "👥", "people / km²", "int", "neutral", "ghs_pop", PEOPLE_NOTE,
                ["#1b1035", "#4b2377", "#9a3b8a", "#e0645e", "#f9b24a", "#fff3a8"],
                "People per km² of land in 2025, estimated in cells of about 900 m and added up for each hex (GHS-POP R2023A, European Commission, "
                "Joint Research Centre). Unlike the census lenses it also has figures for Gilgit-Baltistan and Pakistan-occupied Kashmir. Colours "
                "span the 2nd–98th percentile of hexes; values beyond are drawn at the end colours.") | {"scale": "log"}
STATE_LENSES = [
    (_lens("unemployment", "work", "Unemployment", "unemployment", "🔎", "of people who work or look for work", "pct", "bad", "plfs_2025", WORK_NOTE, REDS,
           "People of 15 and over who looked for work or were ready for it but had none, as a share of the labour force" + TABLE.format(18) + STATE),
     "unemployment"),
    (_lens("youth_unemployment", "work", "Unemployment, ages 15–29", "unemployment", "🧑‍🎓", "of the young who work or look for work", "pct", "bad", "plfs_2025",
           WORK_NOTE, REDS, "Unemployed people of 15 to 29, as a share of those of that age who work or look for work"
           + TABLE.format(18) + " Students who do not look for work are not counted." + STATE), "youth_unemployment"),
    (_lens("at_work", "work", "People at work", "i-construction", "🛠️", "of people aged 15 and over", "pct", "neutral", "plfs_2025", WORK_NOTE, GOLDS,
           "People of 15 and over who worked for most of the year before, or for 30 days or more beside something else, paid or on the family's farm "
           "or in its shop" + TABLE.format(17) + STATE), "wpr"),
    (_lens("women_at_work", "work", "Women at work", "i-construction", "👩‍🌾", "of women aged 15 and over", "pct", "neutral", "plfs_2025",
           WORK_NOTE, PURPLES, "Women of 15 and over who worked, paid or on the family's farm or in its shop" + TABLE.format(17)
           + " Cooking, cleaning and care at home do not count as work here. 'Women in paid work' has those who were paid in cash." + STATE), "wpr_female"),
    (_lens("farm_workers", "work", "Workers on farms", "y-food", "🌾", "of people at work", "pct", "neutral", "plfs_2025", WORK_NOTE, GREENS,
           "People at work in farming, forestry and fishing, as a share of all people at work" + TABLE.format(27) + STATE), "farm_share"),
    (_lens("graduates", "knowledge", "Graduates", "l-degrees", "🎓", "of people aged 15 and over", "pct", "good", "plfs_2025", WORK_NOTE, PURPLES,
           "People of 15 and over who have finished a degree, a bachelor's or higher" + TABLE.format(8) + " Diplomas below a degree are not counted. Those of 15 to 20, "
           "who are too young for a degree, are in the total." + STATE), "graduate"),
]
FIELDS = [
    {"key": "density_2025", "label": "Density 2025 ≈", "format": "int", "unit": "people / km²", "higher_is": "neutral", "source": "ghs_pop", "group": "People",
     "description": "≈ People per km² of land in 2025, estimated in cells of about 900 m (GHS-POP R2023A, European Commission, Joint Research Centre)."},
    {"key": "population_2025", "label": "Population 2025 ≈", "format": "int", "unit": "people", "higher_is": "neutral", "source": "ghs_pop", "group": "People",
     "description": "≈ People in 2025, estimated in cells of about 900 m and added up within the district's outline (GHS-POP R2023A, European "
     "Commission, Joint Research Centre). Not a count."},
]


def spans(edges: list[tuple], y: float) -> list[tuple[float, float]]:
    """Where the line of latitude y lies inside an outline: [(west, east), …]. edges: (south, north, lon at south, lon per degree)."""
    xs = sorted(x + (y - south) * slope for south, north, x, slope in edges if south <= y < north)
    return list(zip(xs[::2], xs[1::2]))


def edges_of(rings: list) -> list[tuple]:
    out = []
    for ring in rings:
        for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
            if y1 != y2:
                (x1, y1), (x2, y2) = ((x1, y1), (x2, y2)) if y1 < y2 else ((x2, y2), (x1, y1))
                out.append((y1, y2, x1, (x2 - x1) / (y2 - y1)))
    return sorted(out)


def overlap(a: list[tuple], b: list[tuple]) -> list[tuple]:
    return [(max(w, v), min(e, f)) for w, e in a for v, f in b if max(w, v) < min(e, f)]


def cells_in(edges: list[tuple], grid: dict, within: list[tuple] | None = None):
    """(row, column, share of the cell) of each cell that an outline touches, `within` another one if given."""
    west, north, step, cols, n = grid["west"], grid["north"], grid["step"], grid["cols"], len(grid["rows"])
    top = max(0, int((north - max(e[1] for e in edges)) / step))
    bottom = min(n - 1, int((north - edges[0][0]) / step))
    for r in range(top, bottom + 1):
        share: dict[int, float] = {}
        near = [e for e in edges if e[0] <= north - r * step and e[1] > north - (r + 1) * step]
        for k in range(LINES):
            y = north - (r + (k + 0.5) / LINES) * step
            lines = spans(near, y)
            if within is not None and lines:
                lines = overlap(lines, spans(within, y))
            for w, e in lines:
                a, b = max(0.0, (w - west) / step), min(float(cols), (e - west) / step)
                for c in range(int(a), min(cols, math.ceil(b))):
                    share[c] = share.get(c, 0.0) + (min(b, c + 1) - max(a, c)) / LINES
        for c, s in share.items():
            if s > 1e-9:
                yield r, c, s


def people_of(grid: dict, districts: list[dict], states: dict[str, list], cell_at) -> tuple[list, list, dict, dict]:
    """(people, km²) of each district and {hex: people}, {hex: km²} of land."""
    west, north, step = grid["west"], grid["north"], grid["step"]
    people, area, hex_people, hex_area = [0.0] * len(districts), [0.0] * len(districts), {}, {}
    rows: dict[int, array] = {}
    hexes: dict[tuple[int, int], int] = {}
    for k, d in enumerate(districts):
        within = edges_of(states[d["state_code"]]) if d.get("split_of") else None
        for r, c, share in cells_in(edges_of(d["rings"]), grid, within):
            if r not in rows:
                rows[r] = array("I", zlib.decompress(base64.b64decode(grid["rows"][r])))
            lat = north - (r + 0.5) * step
            n, km2 = rows[r][c] / grid["scale"] * share, share * (step * KM_PER_DEGREE) ** 2 * math.cos(math.radians(lat))
            if (r, c) not in hexes:
                hexes[r, c] = cell_at(west + (c + 0.5) * step, lat)
            h = hexes[r, c]
            people[k] += n
            area[k] += km2
            hex_people[h] = hex_people.get(h, 0.0) + n
            hex_area[h] = hex_area.get(h, 0.0) + km2
    return people, area, hex_people, hex_area


def build() -> None:
    world = load_interim("_world")
    doc = json.loads((WEB_DATA / "counties.json").read_text())
    codes = [r[doc["columns"].index("code")] for r in doc["rows"]]
    if codes != world["counties"]:
        raise ValueError("counties.json rows are not in world.json county order: rebuild counties")
    bounds = load_interim("india_boundaries")
    by_code = {d["code"]: d for d in bounds["districts"]}
    pop = load_interim_payload("ghs_pop")
    proj, grid = MapProjection(**{k: world["projection"][k] for k in ("min_x", "max_y", "margin")}), HexGrid(**world["grid"])
    people, area, hex_people, hex_area = people_of(
        pop["data"], [by_code[c] for c in codes], {s["code"]: s["rings"] for s in bounds["states"]}, lambda lon, lat: grid.cell_at(*proj(lon, lat)))
    total = sum(people)
    print(f"    {total / 1e6:.1f} million people in {sum(area):,.0f} km²")
    land = [i for i, o in enumerate(world["owner"]) if o >= 0]
    density = [round(hex_people[i] / hex_area[i], 1) if hex_area.get(i, 0) > 1 else None for i in land]
    print(f"    {sum(v is None for v in density)} hexes of land hold no cell; {sum(v == 0 for v in density)} have nobody")
    states = json.loads((WEB_DATA / "states.json").read_text())
    work = load_interim("plfs_2025")
    lenses = [{**DENSITY, "domain": percentile_domain(density, True), "land": density}]
    for lens, key in STATE_LENSES:
        vals = {s["abbr"]: work["states"].get(s["code"], {}).get(key) for s in states}
        lenses.append({**lens, "domain": percentile_domain(list(vals.values()), False), "states": vals})
    write_web("newer.json", {
        "vintage": "GHS-POP R2023A (epoch 2025), PLFS annual report 2025",
        "terms": "GHS-POP: European Commission, Joint Research Centre, CC BY 4.0, https://creativecommons.org/licenses/by/4.0/. PLFS 2025: National Statistics "
                 "Office, Government of India.",
        "groups": GROUPS, "columns": [f["key"] for f in FIELDS], "fields": FIELDS,
        "rows": [[round(n / a) if a else None, round(n, -2) if a else None] for n, a in zip(people, area)],
        "nation": {lens["id"]: work["nation"][key] for lens, key in STATE_LENSES} | {"population_2025": round(total, -5)}, "lenses": lenses,
    })
