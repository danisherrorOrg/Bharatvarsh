"""One-off: India's railway stations (Wikidata), metro lines and stations, and ports and fishing harbours (OpenStreetMap,
Wikidata) → stations.csv, metro_lines.csv, metro_stations.csv and harbours.csv. Not part of the pipeline.

  uv run --with osmium python data/manual/transport/make_transport.py osm <india-YYMMDD.osm.pbf>
  uv run python data/manual/transport/make_transport.py wikidata <cache folder>

Both need data/interim/india_boundaries.json, because "in India" means inside India's official outline (all of Jammu and
Kashmir, Ladakh with Gilgit-Baltistan and Aksai Chin, and Arunachal Pradesh), never a country tag or code.

osm (Geofabrik's India snapshot, https://download.geofabrik.de/asia/india/, ODbL, © OpenStreetMap contributors; read with
pyosmium, a one-off tool outside the pipeline):
* metro_lines.csv: every route relation tagged route=subway, light_rail or monorail, one row per line of a network: the two
  directions of a line (and its branches) share a `ref`, or else a name up to its first ":" / "(" / "→". `length_km` is the
  longest one route of the line (one direction), as the ways of both directions would count a double track twice. The member ways are
  joined end to end into parts (ways tagged as being built or planned are left out, so is a route that has only such
  ways), simplified to about SIMPLIFY_M, and coded like waters.json's rivers (whole 1/10,000 degrees:
  a position, then steps; parts joined with "|"). `colour` is the route's colour tag, if any.
* metro_stations.csv: every station tagged station=subway, light_rail or monorail (a node, or a way at the middle of its
  nodes), with its network; the same name within 400 m of one already kept (a station mapped as a node and an area) is one.
* harbours.csv: every named object tagged as a port or harbour (landuse=port, industrial=port, harbour=*, seamark:type=harbour)
  or whose name says it is one (a fishing harbour, fisheries harbour, fish landing centre, fishing jetty or a "port"), at a
  point (a way at the middle of its nodes), if the name ends in "Port", "Harbour", "Bunder" or "Bandar" (after a company
  suffix) or the object is tagged so; `kind` is "fishing" for a fishing harbour or fish landing centre, "harbour" for another
  name ending in "Harbour", else "port". Marinas, naval yards, ship-breaking yards, dry ports, offices, shops and the like
  are left out by name and tags, and DROP by hand. The same name within 3 km of one already kept is one.

wikidata (https://query.wikidata.org/, CC0):
* stations.csv: every item with an Indian Railways station code (P5696), a coordinate and an article in the English
  Wikipedia, with the number of Wikipedia language editions that have an article on it (`sitelinks`), which the map uses
  to show the best-known stations first. Station codes are Wikidata's (CSMT, NDLS, HWH).
* ports in Wikidata (port, seaport, inland port, fishing port and their subclasses, not naval bases or gas terminals) are
  added to harbours.csv where no OpenStreetMap harbour of the same name lies within 5 km.
"""

from __future__ import annotations

import csv
import math
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2]))
from pipeline.core.geo import Shape  # noqa: E402
from pipeline.core.store import load_interim  # noqa: E402

SIMPLIFY_M = 40
METRO = ("subway", "light_rail", "monorail")
FISHING = re.compile(r"\bfish(ing|eries)?\s+(harbou?r|port|landing|jetty)|\bfish landing", re.I)
PORTISH = re.compile(r"\b(port|harbou?r|bunder|bandar)\b", re.I)
# A name that ends in one of these words (after a company suffix) is a port or harbour; anything else that merely contains
# "port" or "harbour" (an office, a guest house, the Harbour Line) is not.
KIND_END = re.compile(r"\b(sea ?port|port|harbou?r|bunder|bandar|fish(ing|eries)? (harbou?r|port|jetty)|fish landing cent(re|er)|"
                      r"landing cent(re|er))$", re.I)
SUFFIX = re.compile(r"\s*(\(.*\)|,.*|\b(private |pvt\.? )?(limited|ltd\.?)|\btrust|\bauthority|\bcomplex)\s*$", re.I)
NOT_PORT = re.compile(r"marina|naval|\bins\b|navy|ship ?break|shipyard|air ?port|pass ?port|dry port|land port|bus ?port|\bicd\b|"
                      r"concor|seaplane|office|hospital|guest|house|hall|stadium|garden|memorial|\bline\b|mall|hotel|colony|"
                      r"town|estate|gate|station|school|beach|warehouse|yard|toll|administrat|police|berth|terminal|\bwall|"
                      r"\bview|ground|depot|\bold\b|metals|road|nagar|bazaar|market|temple|church|masjid", re.I)
GENERIC = re.compile(r"^(the )?(new |old |minor |major |sea ?)?(fish(ing|eries)? )?(sea ?port|port|harbou?r|jetty|bunder|bandar|"
                     r"landing cent(re|er)|container port)$", re.I)


# Objects the rules let through that are not a working port or harbour (looked at 2026-12-22): OSM id → why.
DROP = {
    "w92000602": "Global Port: a business in Pune, 100 km inland",
    "w1152875561": "Good luck book port: a shop near Pune, inland",
    "w1138299886": "Diamond Harbour: the town's outline (Wikidata Q1264213), not a harbour",
    "n5349329282": "Lothal Port: the Harappan dock, an archaeological site",
    "n7448295528": "city harbour: no place name",
}


def harbour_kind(name: str, tagged: bool) -> str | None:
    """"fishing", "port" or None (not a harbour, or a name that says no more than "Fishing Harbour")."""
    base = SUFFIX.sub("", name).strip()
    if NOT_PORT.search(name) or GENERIC.match(base) or not (KIND_END.search(base) or (tagged and PORTISH.search(base))):
        return None
    if FISHING.search(base) or re.search(r"landing cent", base, re.I):
        return "fishing"
    return "harbour" if re.search(r"harbou?r$", base, re.I) else "port"


WIKIDATA = "https://query.wikidata.org/sparql"
AGENT = {"User-Agent": "open-data-pipeline/0.1", "Accept": "text/csv"}


def india():
    states = [Shape(s["rings"]) for s in load_interim("india_boundaries")["states"]]
    memo: dict[tuple, bool] = {}

    def inside(lon: float, lat: float) -> bool:
        k = (round(lon, 3), round(lat, 3))
        if k not in memo:
            memo[k] = any(s.contains(lon, lat) for s in states)
        return memo[k]
    return inside


def near_coast(inside):
    """A harbour may stand on a pier or a breakwater just off the outline."""
    def ok(lon: float, lat: float) -> bool:
        return inside(lon, lat) or any(inside(lon + dx, lat + dy) for dx in (-0.02, 0, 0.02) for dy in (-0.02, 0, 0.02))
    return ok


def km(a, b) -> float:
    c = math.cos(math.radians((a[1] + b[1]) / 2))
    return math.hypot((a[0] - b[0]) * 111.32 * c, (a[1] - b[1]) * 110.57)


def simplify(pts, tol):
    """Douglas-Peucker on (lon, lat) with lon scaled by cos(lat); tol in degrees of latitude."""
    if len(pts) < 3:
        return pts
    c = math.cos(math.radians(pts[0][1]))
    keep, stack = [False] * len(pts), [(0, len(pts) - 1)]
    keep[0] = keep[-1] = True
    while stack:
        a, b = stack.pop()
        ax, ay, bx, by = pts[a][0] * c, pts[a][1], pts[b][0] * c, pts[b][1]
        dx, dy = bx - ax, by - ay
        q = dx * dx + dy * dy
        best, at = -1.0, -1
        for i in range(a + 1, b):
            px, py = pts[i][0] * c - ax, pts[i][1] - ay
            t = 0.0 if q == 0 else max(0.0, min(1.0, (px * dx + py * dy) / q))
            d = (px - t * dx) ** 2 + (py - t * dy) ** 2
            if d > best:
                best, at = d, i
        if at > 0 and best > tol * tol:
            keep[at] = True
            stack += [(a, at), (at, b)]
    return [p for p, k in zip(pts, keep) if k]


def coded(line) -> str:
    out, px, py = [], 0, 0
    for lon, lat in line:
        x, y = round(lon * 1e4), round(lat * 1e4)
        if out and (x, y) == (px, py):
            continue
        out += [x - px, y - py]
        px, py = x, y
    return " ".join(map(str, out))


def chain(ways: list[list[int]]) -> list[list[int]]:
    """Join node lists that share an end into as few lines as possible (a line may run either way)."""
    ways = [w for w in ways if len(w) >= 2]
    out = []
    while ways:
        line = ways.pop()
        grew = True
        while grew:
            grew = False
            for k, w in enumerate(ways):
                if w[0] == line[-1]:
                    line += w[1:]
                elif w[-1] == line[-1]:
                    line += w[-2::-1]
                elif w[-1] == line[0]:
                    line = w[:-1] + line
                elif w[0] == line[0]:
                    line = w[:0:-1] + line
                else:
                    continue
                ways.pop(k)
                grew = True
                break
        out.append(line)
    return out


def line_key(t: dict) -> tuple[str, str]:
    network = t.get("network") or t.get("operator") or ""
    ref = t.get("ref") or ""
    name = t.get("name:en") or t.get("name") or ""
    base = re.split(r"\s*[:(→]|\s+-+>|\s+to\s+", name)[0].strip()
    return network, ref or base


def osm(pbf: Path) -> None:
    import osmium  # one-off tool: uv run --with osmium
    from osmium.filter import IdFilter, KeyFilter, TagFilter

    inside = india()
    coast = near_coast(inside)
    # 1. Metro routes and their ways.
    routes = []
    for r in osmium.FileProcessor(str(pbf), osmium.osm.RELATION).with_filter(TagFilter(*(("route", m) for m in METRO))):
        routes.append((dict(r.tags), [m.ref for m in r.members if m.type == "w" and m.role in ("", "forward", "backward")]))
    want_ways = {w for _, ws in routes for w in ws}
    way_nodes, station_ways, port_ways = {}, [], []
    station_tags = [("station", m) for m in METRO]
    port_tags = [("landuse", "port"), ("industrial", "port"), ("seamark:type", "harbour")]
    for f in (IdFilter(want_ways), TagFilter(*station_tags), TagFilter(*port_tags), KeyFilter("harbour")):
        for w in osmium.FileProcessor(str(pbf), osmium.osm.WAY).with_filter(f):
            refs = [n.ref for n in w.nodes]
            t = dict(w.tags)
            if w.id in want_ways and t.get("railway") not in ("construction", "proposed", "abandoned", "disused") \
                    and t.get("construction") is None:
                way_nodes[w.id] = refs  # a line being built is not drawn
            if t.get("station") in METRO and t.get("name"):
                station_ways.append((f"w{w.id}", t, refs))
            if t.get("name") and (any(t.get(k) == v for k, v in port_tags) or "harbour" in t):
                port_ways.append((f"w{w.id}", t, refs))
    print(f"{len(routes)} metro routes, {len(way_nodes)} of their ways, {len(station_ways)} station areas, "
          f"{len(port_ways)} harbour areas", flush=True)
    # 2. Named ways whose name says harbour (a fishing harbour mapped as an area with no harbour tag).
    for w in osmium.FileProcessor(str(pbf), osmium.osm.WAY).with_filter(KeyFilter("name")):
        n = w.tags.get("name", "")
        if KIND_END.search(SUFFIX.sub("", n).strip()) and w.is_closed() \
                and f"w{w.id}" not in {p[0] for p in port_ways}:
            t = dict(w.tags)
            if t.get("highway") or t.get("building") in ("house", "apartments") or t.get("amenity") in ("school", "place_of_worship"):
                continue
            port_ways.append((f"w{w.id}", t, [nd.ref for nd in w.nodes]))
    need = {n for ns in way_nodes.values() for n in ns} | {n for _, _, ns in station_ways + port_ways for n in ns}
    # 3. Node positions, station nodes and harbour nodes.
    pos, station_nodes, port_nodes = {}, [], []
    for f in (IdFilter(need), KeyFilter("name")):
        for nd in osmium.FileProcessor(str(pbf), osmium.osm.NODE).with_filter(f):
            ll = (nd.location.lon, nd.location.lat)
            if nd.id in need:
                pos[nd.id] = ll
            t = nd.tags
            if "name" not in t:
                continue
            name = t.get("name")
            if t.get("station") in METRO:
                station_nodes.append((f"n{nd.id}", dict(t), ll))
            elif (any(t.get(k) == v for k, v in port_tags) or "harbour" in t or KIND_END.search(SUFFIX.sub("", name).strip())) \
                    and not t.get("highway") and t.get("place") is None and t.get("railway") is None and t.get("public_transport") is None:
                port_nodes.append((f"n{nd.id}", dict(t), ll))
    print(f"{len(pos)} node positions, {len(station_nodes)} station nodes, {len(port_nodes)} harbour nodes", flush=True)

    def middle(refs):
        pts = [pos[r] for r in refs if r in pos]
        return (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)) if pts else None

    # Lines.
    tol = SIMPLIFY_M / 110_570
    lines: dict[tuple, dict] = {}
    for t, ws in routes:
        key = line_key(t)
        L = lines.setdefault(key, {"network": key[0], "ref": t.get("ref") or "", "name": key[1], "kind": t["route"],
                                   "colour": t.get("colour") or "", "ways": set(), "names": set()})
        L["ways"].update(ws)
        # one direction's length: the line's length (its ways for both directions together would count the track twice)
        one = sum(km(pos[a], pos[b]) for w in ws if w in way_nodes for a, b in zip(way_nodes[w], way_nodes[w][1:])
                  if a in pos and b in pos)
        L["route_km"] = max(L.get("route_km", 0.0), one)
        L["names"].add(t.get("name:en") or t.get("name") or "")
        if not L["colour"] and t.get("colour"):
            L["colour"] = t["colour"]
    out_lines = []
    for L in lines.values():
        node_lists = [way_nodes[w] for w in L["ways"] if w in way_nodes]
        parts = []
        for refs in chain([list(n) for n in node_lists]):
            pts = [pos[r] for r in refs if r in pos]
            if len(pts) >= 2:
                parts.append(simplify(pts, tol))
        pts = [p for part in parts for p in part]
        if not pts or sum(inside(*p) for p in pts[:: max(1, len(pts) // 30)]) == 0:
            continue
        length = L["route_km"]
        name = L["name"] if not L["ref"] else min(L["names"], key=len) if L["names"] else L["ref"]
        out_lines.append({"network": L["network"], "ref": L["ref"], "name": re.split(r"\s*[:(→]", name)[0].strip() or L["ref"],
                          "kind": L["kind"], "colour": L["colour"], "length_km": round(length, 1),
                          "parts": "|".join(coded(p) for p in parts)})
    out_lines.sort(key=lambda l: (l["network"], -l["length_km"]))
    named = set()
    for l in out_lines:  # a second line of the same name in a network is its branch (Delhi's Blue Line to Vaishali)
        if (l["network"], l["name"]) in named:
            l["name"] += " (branch)"
        named.add((l["network"], l["name"]))
    write("metro_lines.csv", ["network", "ref", "name", "kind", "colour", "length_km", "parts"], out_lines)

    # Stations.
    stations = []
    for sid, t, ll in station_nodes + [(i, t, middle(refs)) for i, t, refs in station_ways]:
        if ll is None or not inside(*ll):
            continue
        name = t.get("name:en") or t.get("name")
        if any(s["name"].lower() == name.lower() and km(ll, (s["lon"], s["lat"])) < 0.4 for s in stations):
            continue
        stations.append({"id": sid, "name": name, "network": t.get("network") or t.get("operator") or "", "kind": t["station"],
                         "wikidata": t.get("wikidata") or "", "lon": round(ll[0], 5), "lat": round(ll[1], 5)})
    write("metro_stations.csv", ["id", "name", "network", "kind", "wikidata", "lon", "lat"], stations)

    # Harbours.
    harbours = []
    for hid, t, ll in [(i, t, middle(refs)) for i, t, refs in port_ways] + port_nodes:
        if ll is None or not coast(*ll) or hid in DROP:
            continue
        name = (t.get("name:en") or t.get("name")).strip()
        tagged = any(t.get(k) == v for k, v in port_tags) or "harbour" in t
        if not tagged and (any(k in t for k in ("shop", "craft", "office", "tourism", "healthcare", "cuisine", "brand"))
                           or t.get("amenity") not in (None, "ferry_terminal") or re.search(r"band[ae]r$", name, re.I)):
            continue  # a shop or office called "... Port" or "... Bandar" (bandar is also a shop), not a harbour
        kind = harbour_kind(name, tagged)
        if kind is None or t.get("leisure") == "marina" or t.get("military"):
            continue
        if "fishing" in (t.get("harbour:category", "") + t.get("seamark:harbour:category", "")):
            kind = "fishing"
        if any(SUFFIX.sub("", h["name"]).lower() == SUFFIX.sub("", name).lower() and km(ll, (h["lon"], h["lat"])) < 3 for h in harbours):
            continue
        harbours.append({"id": hid, "name": name, "kind": kind, "wikidata": t.get("wikidata") or "",
                         "lon": round(ll[0], 5), "lat": round(ll[1], 5), "source": "osm"})
    write("harbours_osm.csv", ["id", "name", "kind", "wikidata", "lon", "lat", "source"], harbours)


def write(name: str, cols: list[str], rows: list[dict]) -> None:
    with open(HERE / name, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)
    print(f"→ {name}: {len(rows)}", flush=True)


def query(name: str, sparql: str, cache: Path) -> list[dict]:
    saved = cache / f"{name}.csv"
    if not saved.exists():
        url = WIKIDATA + "?" + urllib.parse.urlencode({"query": sparql})
        for attempt in range(4):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=180) as r:
                    saved.write_bytes(r.read())
                break
            except Exception:  # noqa: BLE001 - the query service sometimes refuses; wait and try again
                if attempt == 3:
                    raise
                time.sleep(60)
    return list(csv.DictReader(saved.read_text(encoding="utf-8").splitlines()))


def point(wkt: str):
    m = re.match(r"Point\(([-\d.eE]+) ([-\d.eE]+)\)", wkt or "")
    return (float(m.group(1)), float(m.group(2))) if m else None


def wikidata(cache: Path) -> None:
    cache.mkdir(parents=True, exist_ok=True)
    inside = india()
    rows = query("stations", """SELECT ?i ?iLabel ?code ?c ?links ?w WHERE {
  ?i wdt:P5696 ?code ; wikibase:sitelinks ?links ; wdt:P625 ?c .
  ?w schema:about ?i; schema:isPartOf <https://en.wikipedia.org/> .
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }""", cache)
    seen, stations = set(), []
    for r in sorted(rows, key=lambda r: (-int(r["links"]), r["i"])):
        qid = r["i"].rsplit("/", 1)[1]
        ll = point(r["c"])
        if qid in seen or ll is None or not inside(*ll):
            continue
        seen.add(qid)
        name = re.sub(r"\s+(railway|train)\s+station$|\s+station$", "", r["iLabel"], flags=re.I)
        stations.append({"id": qid, "name": name, "code": r["code"], "sitelinks": int(r["links"]), "lon": round(ll[0], 5),
                         "lat": round(ll[1], 5)})
    write("stations.csv", ["id", "name", "code", "sitelinks", "lon", "lat"], stations)

    ports = query("ports", """SELECT ?i ?iLabel ?c ?t WHERE {
  VALUES ?t { wd:Q44782 wd:Q1420027 wd:Q15310171 wd:Q2087181 wd:Q283202 wd:Q1068842 }
  ?i wdt:P31 ?t ; wdt:P17 wd:Q668 ; wdt:P625 ?c .
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }""", cache)
    with open(HERE / "harbours_osm.csv", encoding="utf-8", newline="") as f:
        harbours = list(csv.DictReader(f))
    added = 0
    for r in ports:
        ll = point(r["c"])
        qid = r["i"].rsplit("/", 1)[1]
        name = r["iLabel"]
        kind = harbour_kind(name, True)
        if ll is None or not near_coast(inside)(*ll) or kind is None or re.match(r"Q\d+$", name):
            continue
        if any(h["wikidata"] == qid or (km(ll, (float(h["lon"]), float(h["lat"]))) < 5 and
               (h["name"].lower() in name.lower() or name.lower() in h["name"].lower())) for h in harbours):
            continue
        if r["t"].endswith("Q1420027"):
            kind = "fishing"
        harbours.append({"id": qid, "name": name, "kind": kind, "wikidata": qid,
                         "lon": round(ll[0], 5), "lat": round(ll[1], 5), "source": "wikidata"})
        added += 1
    print(f"{added} ports from Wikidata", flush=True)
    write("harbours.csv", ["id", "name", "kind", "wikidata", "lon", "lat", "source"], harbours)


if __name__ == "__main__":
    what, arg = sys.argv[1], Path(sys.argv[2])
    if what == "osm":
        osm(arg)
    elif what == "wikidata":
        wikidata(arg)
    else:
        raise SystemExit(__doc__)
