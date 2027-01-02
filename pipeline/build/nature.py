"""Nature: protected areas, named forests, where wild animals have been seen, and zoos and gardens → nature.json.

Drawn over the hexes and never changing them: a hex's land cover (and the Forest lens) is the world builder's (ESA
WorldCover). Everything here keeps its own outline or position.

* Protected areas and forests: OpenStreetMap outlines (osm_nature), projected and coded like waters.json's lakes, each
  with the state/UT its middle lies in. Largest first, so the browser can stop at the first one too small to see.
* Animals: GBIF sightings (gbif_wildlife). Each protected area lists the animals seen inside its outline, in the order of
  importance of the source's SPECIES; each animal's sightings are pooled into squares of CELL_KM for the map.
* Zoos, safari parks, botanical gardens and city parks: one point each, largest first.
"""

from __future__ import annotations

import csv
import json
from collections import defaultdict
from pathlib import Path

from ..core.paths import MANUAL
from ..core.store import load_interim, load_interim_payload, write_web
from .sites import Sites, district_ok
from .waters import _line_ok, coded, inside, middle

REQUIRES = ["_world", "india_boundaries", "osm_nature", "gbif_wildlife"]
PRODUCES = ["nature.json"]

UNIT_KM = 0.05
RAMSAR = MANUAL / "ramsar" / "sites.csv"  # by hand: data/manual/README.md
RAMSAR_RULE = ("India's wetlands of international importance under the Ramsar Convention that have a published position, as Wikipedia lists them; "
               "16 of the newest have none and are not here. Positions: the Ramsar Sites Information Service, else the place's own outline on this map.")
# By hand: data/manual/README.md. The country's national parks with the states each lies in, and what OpenStreetMap has wrong.
PARKS = MANUAL / "national_parks" / "list.csv"
AREA_FIXES = MANUAL / "nature" / "area_fixes.csv"
CELL_KM = 10.0
AREA_KINDS = ("tiger_reserve", "national_park", "wildlife_sanctuary", "biosphere_reserve", "elephant_reserve",
              "conservation_reserve", "community_reserve")
ZOO_KINDS = ("zoo", "safari", "botanical_garden", "park")
AREA_COLUMNS = ["id", "name", "kind", "area_km2", "state", "x", "y", "district", "wikidata", "animals", "rings"]
FOREST_COLUMNS = ["id", "name", "reserved", "area_km2", "state", "x", "y", "district", "rings"]


def _place(sites: Sites, rings) -> tuple[float, float, str] | None:
    """A point well inside the shape and the state it lies in (else the state of any point of its edge)."""
    x, y = middle(rings)
    k = sites.state_of(x, y)
    if k < 0:
        k = next((s for p in rings[0] if (s := sites.state_of(*p)) >= 0), -1)
    return None if k < 0 else (x, y, sites.abbrs[k])


def ramsar_sites(proj, district_of, abbrs) -> list[dict]:
    """The Ramsar sites, largest first. `district_of(x, y, state)` → index or None."""
    out = []
    with RAMSAR.open(encoding="utf-8", newline="") as f:
        for k, r in enumerate(csv.DictReader(f)):
            if r["state"] not in abbrs:  # a part of India (the tests)
                continue
            x, y = proj(float(r["lon"]), float(r["lat"]))
            out.append({"id": f"ramsar{k + 1}", "name": r["name"], "hi": r["hi"], "state": r["state"], "x": round(x, 1), "y": round(y, 1), "year": int(r["year"]),
                        "area_km2": float(r["area_km2"]) if r["area_km2"] else None, "district": district_of(x, y, r["state"])})
    return sorted(out, key=lambda r: -(r["area_km2"] or 0))


def _rows(path: Path) -> list[dict]:
    with path.open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def national_parks(rows: list[dict], areas: list[list], proj, abbrs) -> list[dict]:
    """The published list of national parks, each with its outline on this map (`area`: an id of `areas`, or None) and a place."""
    at = {a[0]: (a[5], a[6]) for a in areas}
    out = []
    for r in rows:
        states = [s for s in r["states"].split() if s in abbrs]
        if not states:  # a part of India (the tests)
            continue
        xy = at.get(r["map_id"]) or (proj(float(r["lon"]), float(r["lat"])) if r["lon"] else (None, None))
        out.append({"name": r["name"], "hi": r["hi"], "states": states, "area": r["map_id"] if r["map_id"] in at else None,
                    "x": xy[0] and round(xy[0], 1), "y": xy[1] and round(xy[1], 1), "source": r["source"]})
    return out


def build() -> None:
    sites = Sites(load_interim("_world"), cities=[])
    proj = sites.proj
    osm, gbif = load_interim_payload("osm_nature"), load_interim_payload("gbif_wildlife")
    species = gbif["data"]["species"]
    order = {s["id"]: k for k, s in enumerate(species)}

    # Sightings, projected; a bucket grid so each area tests only those near it.
    seen = [(s["species"], *proj(s["lon"], s["lat"]), s["records"]) for s in gbif["data"]["sightings"]]
    near = defaultdict(list)
    for sp, x, y, n in seen:
        near[int(x // CELL_KM), int(y // CELL_KM)].append((sp, x, y, n))

    fixes = {r["id"]: r for r in _rows(AREA_FIXES)}
    park_rows = _rows(PARKS)
    told = {r["map_id"]: r["states"].split() for r in park_rows if r["map_id"]} | {k: r["states"].split() for k, r in fixes.items() if r["states"]}
    areas, in_areas = [], defaultdict(int)
    for a in sorted(osm["data"]["areas"], key=lambda a: (-a["area_km2"], a["id"])):
        rings = [[proj(*p) for p in r] for r in a["rings"]]
        where = _place(sites, rings)
        packed = [c for c in map(coded, rings) if len(c) >= 6]
        if where is None or not packed:
            continue
        xs, ys = [x for r in rings for x, _ in r], [y for r in rings for _, y in r]
        found: dict[str, int] = defaultdict(int)
        for gx in range(int(min(xs) // CELL_KM), int(max(xs) // CELL_KM) + 1):
            for gy in range(int(min(ys) // CELL_KM), int(max(ys) // CELL_KM) + 1):
                for sp, x, y, n in near.get((gx, gy), ()):
                    if inside(rings, x, y):
                        found[sp] += n
        animals = sorted(found, key=lambda sp: order[sp])
        for sp in animals:
            in_areas[sp] += 1
        x, y, abbr = where
        fix = fixes.get(a["id"], {})
        if a["id"] in told and abbr not in told[a["id"]] and told[a["id"]][0] in sites.abbrs:
            abbr = told[a["id"]][0]  # its middle lies just across the border
        areas.append([a["id"], fix.get("name") or a["name"], fix.get("kind") or a["kind"], a["area_km2"], abbr, round(x, 1), round(y, 1),
                      sites.district_of(x, y, abbr), a["wikidata"], animals, packed])

    forests = []
    for f in sorted(osm["data"]["forests"], key=lambda f: (-f["area_km2"], f["id"])):
        rings = [[proj(*p) for p in r] for r in f["rings"]]
        where = _place(sites, rings)
        packed = [c for c in map(coded, rings) if len(c) >= 6]
        if where is None or not packed:
            continue
        x, y, abbr = where
        forests.append([f["id"], f["name"], f["reserved"], f["area_km2"], abbr, round(x, 1), round(y, 1),
                        sites.district_of(x, y, abbr), packed])

    animals = []
    for s in species:
        cells: dict[tuple[int, int], list[float]] = defaultdict(lambda: [0.0, 0.0, 0])
        for sp, x, y, n in seen:
            if sp == s["id"]:
                c = cells[int(x // CELL_KM), int(y // CELL_KM)]
                c[0] += x * n
                c[1] += y * n
                c[2] += n
        if not cells:
            continue
        pooled = sorted(([round(sx / n, 1), round(sy / n, 1), n] for sx, sy, n in cells.values()), key=lambda c: (-c[2], c[0], c[1]))
        animals.append({**s, "records": sum(c[2] for c in pooled), "areas": in_areas[s["id"]], "cells": pooled})

    zoos = []
    for z in osm["data"]["zoos"]:
        x, y = proj(z["lon"], z["lat"])
        k = sites.state_of(x, y)
        if k < 0:
            continue
        zoos.append({"id": z["id"], "name": z["name"], "kind": z["kind"], "zoo": z["zoo"], "area_km2": z["area_km2"],
                     "x": round(x, 2), "y": round(y, 2), "state": sites.abbrs[k], "wikidata": z["wikidata"],
                     "district": sites.district_of(x, y, sites.abbrs[k])})
    zoos.sort(key=lambda z: (z["kind"] == "park", -(z["area_km2"] or 0), z["id"]))  # parks after the rest

    by_kind = defaultdict(int)
    for a in areas:
        by_kind[a[2]] += 1
    print(f"    {len(areas)} protected areas ({', '.join(f'{n} {k}' for k, n in sorted(by_kind.items()))}), {len(forests)} "
          f"forests ({sum(1 for f in forests if f[2])} reserved), {len(animals)} animals, {len(zoos)} zoos, gardens and parks")
    write_web("nature.json", {
        "version": 1, "vintage": {"osm": osm["vintage"], "animals": gbif["vintage"]},
        "sources": ["osm_nature", "gbif_wildlife"], "unit": UNIT_KM,
        "rules": {
            "areas": "Every national park, wildlife sanctuary, tiger, elephant and biosphere reserve and conservation or community "
                     "reserve mapped in OpenStreetMap with a name and at least 1 km² inside India's official boundary, in its "
                     "mapped outline. The kind is read from the area's name and tags. A tiger or biosphere reserve contains "
                     "parks and sanctuaries, which are drawn on top of it.",
            "forests": "Every named forest or wood of at least 2 km² mapped in OpenStreetMap, in its outline. Reserved and "
                       "protected forests are marked so when their name or tags say so. Most of India's forest is not "
                       "mapped with a name: the Tree cover lens shows all of it.",
            "animals": "Sightings since 2000 recorded in GBIF under CC0 or CC BY (not CC BY-NC), observations only, placed to "
                       f"within 10 km; pooled into {CELL_KM:g} km squares. An area lists an animal if at least one sighting "
                       "lies inside its outline. A missing record does not mean that an animal is absent.",
            "zoos": "Zoos and safari parks, botanical gardens and named city parks of 5 hectares or more in OpenStreetMap.",
            "ramsar": RAMSAR_RULE},
        "area_states": {a[0]: told[a[0]] for a in areas if len(told.get(a[0], ())) > 1 and set(told[a[0]]) <= set(sites.abbrs)},
        "parks": national_parks(park_rows, areas, proj, sites.abbrs),
        "area_columns": AREA_COLUMNS, "areas": areas, "forest_columns": FOREST_COLUMNS, "forests": forests,
        "animals": animals, "zoos": zoos, "ramsar": ramsar_sites(proj, sites.district_of, sites.abbrs)})


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "nature.json"
    if not path.exists():
        return [("NOTE", "nature.json missing; nature not checked")]
    d, w = json.loads(path.read_text()), json.loads((Path(web_dir) / "world.json").read_text())
    if d.get("version") != 1 or d.get("area_columns") != AREA_COLUMNS or d.get("forest_columns") != FOREST_COLUMNS \
            or not isinstance(d.get("unit"), float) or d["unit"] <= 0:
        return [("FAIL", "nature.json: version, unit or columns are not the contract's")]
    size, abbrs = (w["width"], w["height"], d["unit"]), {s["abbr"] for s in w["states"]}
    on_map = lambda x, y: 0 <= x <= size[0] and 0 <= y <= size[1]  # noqa: E731
    ids = {a["id"] for a in d.get("animals") or []}
    out = []
    for key, cols, ok_row in (
        ("areas", AREA_COLUMNS, lambda g: g("kind") in AREA_KINDS and all(sp in ids for sp in g("animals"))),
        ("forests", FOREST_COLUMNS, lambda g: type(g("reserved")) is bool),
    ):
        col, rows, bad = {c: k for k, c in enumerate(cols)}, d.get(key) or [], []
        for r in rows:
            g = lambda c: r[col[c]]  # noqa: B023, E731
            if not (len(r) == len(cols) and isinstance(g("name"), str) and g("name").strip() and g("state") in abbrs and district_ok(g("district"), g("state"), w)
                    and g("area_km2") > 0 and on_map(g("x"), g("y")) and g("rings")
                    and all(_line_ok(a, 6, *size) for a in g("rings")) and ok_row(g)):
                bad.append(r[0])
        if len({r[0] for r in rows}) != len(rows):
            bad.append("(ids repeat)")
        areas = [r[col["area_km2"]] for r in rows]
        if areas != sorted(areas, reverse=True):  # the browser stops at the first one too small to see
            bad.append("(not largest first)")
        out.append(("FAIL", f"nature.json: {len(bad)} malformed {key} ({bad[:5]})") if bad
                   else ("PASS", f"nature.json: {len(rows)} {key} well formed"))
    bad = [a.get("id") for a in d.get("animals") or [] if not (a.get("name") and a.get("sign") and a.get("records", 0) > 0
           and a["records"] == sum(c[2] for c in a.get("cells") or []) and all(on_map(c[0], c[1]) for c in a["cells"]))]
    out.append(("FAIL", f"nature.json: malformed animals {bad}") if bad
               else ("PASS", f"nature.json: {len(ids)} animals with sightings"))
    bad = [z.get("id") for z in d.get("zoos") or [] if not (z.get("name") and z.get("kind") in ZOO_KINDS and z.get("state") in abbrs
           and on_map(z["x"], z["y"]) and (z.get("area_km2") is None or z["area_km2"] > 0)
           and district_ok(z.get("district", -1), z["state"], w))]
    out.append(("FAIL", f"nature.json: {len(bad)} malformed zoos ({bad[:5]})") if bad
               else ("PASS", f"nature.json: {len(d.get('zoos') or [])} zoos, gardens and parks well formed"))
    ids = {r[0]: r[2] for r in d.get("areas") or []}
    bad = [p.get("name") for p in d.get("parks") or [] if not (p.get("name") and p.get("hi") and p.get("states") and set(p["states"]) <= abbrs
           and (p["area"] is None or p["area"] in ids) and p["source"].startswith("https://") and ((p["x"] is None) == (p["y"] is None)))]
    bad += [k for k, v in (d.get("area_states") or {}).items() if k not in ids or len(v) < 2 or not set(v) <= abbrs]
    out.append(("FAIL", f"nature.json: malformed national parks {bad[:5]}") if bad
               else ("PASS", f"nature.json: {len(d.get('parks') or [])} national parks of the published list, {sum(1 for p in d.get('parks') or [] if p['area'])} with an outline"))
    bad = [r.get("id") for r in d.get("ramsar") or [] if not (r.get("name") and r.get("hi") and r.get("state") in abbrs and on_map(r["x"], r["y"])
           and (r["area_km2"] is None or r["area_km2"] > 0) and 1971 <= r["year"] <= 2100 and district_ok(r.get("district", -1), r["state"], w))]
    out.append(("FAIL", f"nature.json: malformed Ramsar sites {bad[:5]}") if bad else ("PASS", f"nature.json: {len(d.get('ramsar') or [])} Ramsar sites well formed"))
    kinds = defaultdict(int)
    for r in d.get("areas") or []:
        kinds[r[2]] += 1
    tiger = next((a for a in d.get("animals") or [] if a["id"] == "tiger"), None)
    out.append(("NOTE", f"nature.json: {dict(kinds)}; tiger seen in {tiger and tiger['areas']} areas; "
                        f"{path.stat().st_size / 1e6:.1f} MB"))
    return out

