"""Railway stations, metro systems, and smaller ports and fishing harbours → transport.json.

Drawn over the hexes, like the mountains and the nature layers; infrastructure.json's rail links, major ports and airports
are not changed.

* Stations (wikidata_stations): every station with an Indian Railways code and an English Wikipedia article, most
  Wikipedias first, so the browser can show the best-known stations first and add the rest as it zooms in.
* Metro systems (osm_transport): one entry per network (Delhi Metro, Namma Metro …), with its lines (coded like waters.json's
  rivers) and its stations. A line that repeats another of its network (the same colour and length, mapped twice) is
  dropped. A station is kept only within STATION_KM of one of the lines, and takes that line's network, so stations of
  lines still being built are not shown. Systems are listed by the length of their lines.
* Harbours (osm_transport): ports, harbours and fishing harbours inside India's official boundary (on the coast, a few
  hundred metres out at sea is allowed), except those within MAJOR_KM of one of infrastructure.json's Major Ports, which are
  that port.
"""

from __future__ import annotations

import json
import math
from collections import defaultdict
from pathlib import Path

from ..core.paths import WEB_DATA
from ..core.store import load_interim, load_interim_payload, write_web
from .sites import Sites, district_ok
from .waters import _line_ok, coded

REQUIRES = ["_world", "india_boundaries", "wikidata_stations", "osm_transport", "infrastructure.json"]
PRODUCES = ["transport.json"]

UNIT_KM = 0.05
STATION_KM = 1.0
MAJOR_KM = 8.0
HARBOUR_KINDS = ("port", "harbour", "fishing")
METRO_KINDS = ("subway", "light_rail", "monorail")
STATION_COLUMNS = ["id", "name", "code", "sitelinks", "state", "x", "y", "district"]


def _seg_dist(px, py, ax, ay, bx, by) -> float:
    dx, dy = bx - ax, by - ay
    q = dx * dx + dy * dy
    t = 0.0 if q == 0 else max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / q))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def build() -> None:
    sites = Sites(load_interim("_world"), cities=[])
    proj = sites.proj

    def state_at(x: float, y: float, rings: int = 0) -> str | None:
        k = sites.state_of(x, y)
        if k < 0 and rings:
            cell = sites.land_cell(x, y, rings)
            k = sites.owner[cell] if cell >= 0 else -1
        return sites.abbrs[k] if k >= 0 else None

    # Stations.
    stations = []
    for s in sorted(load_interim("wikidata_stations")["stations"], key=lambda s: (-s["sitelinks"], s["name"], s["id"])):
        x, y = proj(s["lon"], s["lat"])
        abbr = state_at(x, y)
        if abbr:
            stations.append([s["id"], s["name"], s["code"], s["sitelinks"], abbr, round(x, 2), round(y, 2), sites.district_of(x, y, abbr)])

    # Metro systems.
    osm = load_interim_payload("osm_transport")
    data = osm["data"]
    by_network: dict[str, list] = defaultdict(list)
    for line in sorted(data["lines"], key=lambda l: -l["length_km"]):
        parts = [[proj(lon, lat) for lon, lat in p] for p in line["parts"]]
        same = [o for o in by_network[line["network"]] if (o["colour"] or "").lower() == (line["colour"] or "").lower()
                and abs(o["length_km"] - line["length_km"]) <= 0.01 * line["length_km"]]
        if same:
            continue
        by_network[line["network"]].append({**line, "xy": parts})
    segs = [(net, a, b) for net, lines in by_network.items() for l in lines for p in l["xy"] for a, b in zip(p, p[1:])]
    grid = defaultdict(list)
    for k, (net, (ax, ay), (bx, by)) in enumerate(segs):
        for gx in range(int(min(ax, bx) // 2), int(max(ax, bx) // 2) + 1):
            for gy in range(int(min(ay, by) // 2), int(max(ay, by) // 2) + 1):
                grid[gx, gy].append(k)
    on_line: dict[str, list] = defaultdict(list)
    seen_names: dict[str, set] = defaultdict(set)
    for s in data["stations"]:
        x, y = proj(s["lon"], s["lat"])
        best, net = STATION_KM, None
        for gx in (int(x // 2) - 1, int(x // 2), int(x // 2) + 1):
            for gy in (int(y // 2) - 1, int(y // 2), int(y // 2) + 1):
                for k in grid.get((gx, gy), ()):
                    n, (ax, ay), (bx, by) = segs[k]
                    d = _seg_dist(x, y, ax, ay, bx, by)
                    if d < best:
                        best, net = d, n
        if net is None or s["name"].lower() in seen_names[net]:
            continue
        seen_names[net].add(s["name"].lower())
        on_line[net].append([s["name"], round(x, 2), round(y, 2)])
    metros = []
    for net, lines in by_network.items():
        pts = [p for l in lines for part in l["xy"] for p in part]
        mx, my = sum(x for x, _ in pts) / len(pts), sum(y for _, y in pts) / len(pts)
        abbr = state_at(mx, my, 3)
        packed = [{"name": l["name"], "ref": l["ref"], "kind": l["kind"], "colour": l["colour"], "length_km": l["length_km"],
                   "parts": [c for c in (coded(p, UNIT_KM) for p in l["xy"]) if len(c) >= 4]} for l in lines]
        metros.append({"name": net, "state": abbr, "x": round(mx, 1), "y": round(my, 1),
                       "length_km": round(sum(l["length_km"] for l in lines), 1), "lines": packed,
                       "stations": sorted(on_line[net])})
    metros.sort(key=lambda m: (-m["length_km"], m["name"]))

    # Harbours.
    major = [(p["x"], p["y"], p["name"]) for p in json.loads((WEB_DATA / "infrastructure.json").read_text())["ports"]]
    harbours, dropped = [], []
    for h in data["harbours"]:
        x, y = proj(h["lon"], h["lat"])
        abbr = state_at(x, y, 1)
        if abbr is None:
            continue
        near = next((n for px, py, n in major if math.hypot(px - x, py - y) <= MAJOR_KM), None)
        if near:
            dropped.append(f"{h['name']} ({near})")
            continue
        harbours.append({"id": h["id"], "name": h["name"], "kind": h["kind"], "x": round(x, 2), "y": round(y, 2), "state": abbr,
                         "wikidata": h["wikidata"], "district": sites.district_of(x, y, abbr)})
    harbours.sort(key=lambda h: (HARBOUR_KINDS.index(h["kind"]), h["name"]))

    print(f"    {len(stations)} stations; {len(metros)} metro systems ({sum(len(m['lines']) for m in metros)} lines, "
          f"{sum(len(m['stations']) for m in metros)} stations); {len(harbours)} ports and harbours "
          f"({sum(h['kind'] == 'fishing' for h in harbours)} fishing), {len(dropped)} part of a Major Port")
    write_web("transport.json", {
        "version": 1, "vintage": {"stations": load_interim_payload("wikidata_stations")["vintage"], "osm": osm["vintage"]},
        "sources": ["wikidata_stations", "osm_transport"], "unit": UNIT_KM,
        "rules": {
            "stations": "Every railway station with an Indian Railways station code, a position and an article in the English "
                        "Wikipedia (Wikidata). The map names first the stations that the most Wikipedias have an article on, "
                        "a stand-in for how important a station is; Indian Railways' own categories are not published as one list.",
            "metro": "Every metro, monorail and regional rapid transit line mapped as a route in OpenStreetMap, and the stations "
                     f"within {STATION_KM:g} km of one. Lines being built are not drawn. Suburban railways (Mumbai's locals, "
                     "Chennai's MRTS) are Indian Railways lines, among the rail links.",
            "harbours": "Ports, harbours and fishing harbours mapped in OpenStreetMap with a name that says so, or tagged so, and "
                        "ports in Wikidata that OpenStreetMap lacks. The twelve Major Ports are shown apart (with their cargo); "
                        f"a harbour within {MAJOR_KM:g} km of one is part of it. Fishing harbours are told apart by name only, so "
                        "many a 'harbour' is a fishing harbour too."},
        "station_columns": STATION_COLUMNS, "stations": stations, "metros": metros, "harbours": harbours})


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "transport.json"
    if not path.exists():
        return [("NOTE", "transport.json missing; stations, metros and harbours not checked")]
    d, w = json.loads(path.read_text()), json.loads((Path(web_dir) / "world.json").read_text())
    if d.get("version") != 1 or d.get("station_columns") != STATION_COLUMNS or not isinstance(d.get("unit"), float):
        return [("FAIL", "transport.json: version, unit or columns are not the contract's")]
    size, abbrs = (w["width"], w["height"], d["unit"]), {s["abbr"] for s in w["states"]}
    on_map = lambda x, y: 0 <= x <= size[0] and 0 <= y <= size[1]  # noqa: E731
    out = []
    rows = d.get("stations") or []
    bad = [r[0] for r in rows if not (len(r) == len(STATION_COLUMNS) and r[1] and r[2] and isinstance(r[3], int) and r[3] > 0
                                      and r[4] in abbrs and on_map(r[5], r[6]) and district_ok(r[7], r[4], w))]
    if [r[3] for r in rows] != sorted((r[3] for r in rows), reverse=True):
        bad.append("(not most Wikipedias first)")
    if len({r[0] for r in rows}) != len(rows):
        bad.append("(ids repeat)")
    out.append(("FAIL", f"transport.json: {len(bad)} malformed stations ({bad[:5]})") if bad
               else ("PASS", f"transport.json: {len(rows)} stations well formed"))
    bad = []
    for m in d.get("metros") or []:
        ok = m.get("name") and m.get("state") in abbrs and m.get("lines") and all(
            l.get("name") and l.get("kind") in METRO_KINDS and l.get("length_km", 0) > 0 and l.get("parts")
            and all(_line_ok(p, 4, *size) for p in l["parts"]) for l in m["lines"])
        ok = ok and all(len(s) == 3 and s[0] and on_map(s[1], s[2]) for s in m.get("stations") or [])
        if not ok:
            bad.append(m.get("name"))
    metros = d.get("metros") or []
    out.append(("FAIL", f"transport.json: malformed metros {bad}") if bad
               else ("PASS", f"transport.json: {len(metros)} metro systems, {sum(len(m['lines']) for m in metros)} lines, "
                             f"{sum(len(m['stations']) for m in metros)} stations"))
    hs = d.get("harbours") or []
    bad = [h.get("id") for h in hs if not (h.get("name") and h.get("kind") in HARBOUR_KINDS and h.get("state") in abbrs
                                         and on_map(h["x"], h["y"]) and district_ok(h.get("district", -1), h["state"], w))]
    out.append(("FAIL", f"transport.json: {len(bad)} malformed harbours ({bad[:5]})") if bad
               else ("PASS", f"transport.json: {len(hs)} ports and harbours ({sum(h['kind'] == 'fishing' for h in hs)} fishing)"))
    out.append(("NOTE", f"transport.json: {path.stat().st_size / 1e6:.2f} MB"))
    return out
