"""One-off: India's lakes, rivers and dams → lakes.csv, rivers.csv and dams.csv. Not part of the pipeline (the downloads are ~1 GB).

  uv run python data/manual/water_bodies/make_water_bodies.py fetch <empty folder>
  uv run python data/manual/water_bodies/make_water_bodies.py make <folder>

fetch: HydroLAKES polygons (820 MB); only the four water files inside Geofabrik's India snapshot of 1 January 2021 (a
1.9 GB zip, read by byte range, ~190 MB); and the names and positions of India's lakes, reservoirs and dams in Wikidata.
make: needs data/interim (india_boundaries, _world), because "in India" means inside the official outline, never the
country column of HydroLAKES or the edge of the snapshot.

lakes.csv: every HydroLAKES polygon (10 hectares or more) with at least half of its shore points in India, and the lakes of
OpenStreetMap that HydroLAKES lacks (Indira Sagar, filled in 2005; Vembanad, Sambhar, Pulicat): water areas of 10 hectares or
more that have a name or are tagged a reservoir; their id is minus the OpenStreetMap id. A HydroLAKES polygon's name is
the first of: NAMES below; OpenStreetMap's, for a named water area that covers the same water; Wikidata's lake or
reservoir inside it; Wikidata's dam at its shore ("X Dam reservoir"); HydroLAKES' own.
rivers.csv: OpenStreetMap ways of class "river", joined end to end by name. Unnamed ones are kept from MIN_UNNAMED_KM.
dams.csv: Wikidata's dams and barrages in India, and OpenStreetMap's that are not one of them: with a name, or at the shore
of a lake of lakes.csv. Needs lakes.csv and rivers.csv, which give each dam the lake it holds back and the river it is on.
Coordinates of lakes and rivers are whole 1/10,000 degrees (~11 m): each line starts with a position, then steps.
"""

from __future__ import annotations

import collections
import concurrent.futures
import csv
import heapq
import math
import re
import struct
import sys
import unicodedata
import urllib.parse
import urllib.request
import zipfile
import zlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2]))
from pipeline.core.geo import MapProjection, Shape, ShapeIndex  # noqa: E402
from pipeline.core.store import load_interim  # noqa: E402

HYDROLAKES = "https://data.hydrosheds.org/file/hydrolakes/HydroLAKES_polys_v10_shp.zip"
OSM = "https://download.geofabrik.de/asia/india/india-210101-free.shp.zip"
WIKIDATA = "https://query.wikidata.org/sparql"
CLASSES = {"lake": "Q23397", "lagoon": "Q187223", "reservoir": "Q131681", "dam": "Q12323"}
# Dams and barrages with height and length in metres, year of opening, river crossed, state of use.
DAMS_QUERY = """SELECT ?i ?iLabel ?c ?h ?len ?y ?riverLabel ?st ?end WHERE {
{ ?i wdt:P31/wdt:P279* wd:Q12323. } UNION { ?i wdt:P31 ?k. ?k rdfs:label "barrage"@en. }
?i wdt:P17 wd:Q668; wdt:P625 ?c.
OPTIONAL{?i p:P2048/psn:P2048/wikibase:quantityAmount ?h.} OPTIONAL{?i p:P2043/psn:P2043/wikibase:quantityAmount ?len.}
OPTIONAL{?i wdt:P1619 ?y.} OPTIONAL{?i wdt:P177 ?river.} OPTIONAL{?i wdt:P5817 ?st.} OPTIONAL{?i wdt:P576 ?end.}
SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }"""
OSM_FILES = ("gis_osm_waterways_free_1", "gis_osm_water_a_free_1", "gis_osm_traffic_free_1", "gis_osm_traffic_a_free_1")
WINDOW = (66.0, 5.0, 99.0, 38.0)
AGENT = {"User-Agent": "open-data-pipeline/0.1"}
LAKE_TOLERANCE_KM, RIVER_TOLERANCE_KM = 0.06, 0.2  # the closest zoom is 6 px per km
MIN_UNNAMED_KM = 15.0
JOIN_KM = 2.0  # ways of one name whose ends are this close are one river (a gap at a reservoir or a bridge)

# Names checked by hand, by HydroLAKES id: where the sources give none, an old one, or that of a pond nearby.
NAMES: dict[int, str] = {
    1373: "Aksai Chin Lake", 1408: "Mangla Reservoir", 1488: "Bansagar Reservoir", 1500: "Sardar Sarovar", 1524: "Srisailam Reservoir",
    15029: "Spanggur Tso", 15304: "Tehri Reservoir", 15392: "Nanak Sagar", 15403: "Sharda Sagar", 15480: "Parichha Reservoir",
    15541: "Getalsud Reservoir", 15596: "Bhadar Reservoir", 15597: "Karjan Reservoir", 15630: "Madhuban Reservoir",
    15634: "Gangapur Reservoir", 15637: "Darna Reservoir", 15662: "Kolab Reservoir", 15689: "Kinnerasani Reservoir",
    15692: "Koyna Reservoir", 15697: "Yeleru Reservoir", 15712: "Radhanagari Reservoir", 15714: "Jurala Reservoir",
}


# ------------------------------------------------------------------ downloads

def ranged(url: str, a: int, b: int) -> bytes:
    with urllib.request.urlopen(urllib.request.Request(url, headers={**AGENT, "Range": f"bytes={a}-{b}"}), timeout=120) as f:
        return f.read()


def size_of(url: str) -> int:
    with urllib.request.urlopen(urllib.request.Request(url, headers={**AGENT, "Range": "bytes=0-0"}), timeout=60) as f:
        return int(f.headers["Content-Range"].split("/")[1])


def pieces(url: str, start: int, end: int, step: int = 16 << 20):
    """The bytes start..end-1 in order, six requests at a time."""
    with concurrent.futures.ThreadPoolExecutor(6) as pool:
        yield from pool.map(lambda a: ranged(url, a, min(a + step, end) - 1), range(start, end, step))


def fetch(folder: Path) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    for name, qid in CLASSES.items():
        query = (f"SELECT DISTINCT ?i ?iLabel ?c WHERE {{ ?i wdt:P17 wd:Q668; wdt:P31/wdt:P279* wd:{qid}; wdt:P625 ?c. "
                 'SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }')
        req = urllib.request.Request(f"{WIKIDATA}?{urllib.parse.urlencode({'query': query})}", headers={**AGENT, "Accept": "text/csv"})
        with urllib.request.urlopen(req, timeout=65) as f:
            (folder / f"{name}.csv").write_bytes(f.read())
    req = urllib.request.Request(f"{WIKIDATA}?{urllib.parse.urlencode({'query': DAMS_QUERY})}", headers={**AGENT, "Accept": "text/csv"})
    with urllib.request.urlopen(req, timeout=65) as f:
        (folder / "dams.csv").write_bytes(f.read())
    n = size_of(OSM)
    tail = ranged(OSM, n - 70_000, n - 1)
    size, off = struct.unpack("<II", tail[(i := tail.rfind(b"PK\5\6")) + 12:i + 20])
    toc, p = ranged(OSM, off, off + size - 1), 0
    while toc[p:p + 4] == b"PK\1\2":
        packed, _, nl, el, cl = struct.unpack("<IIHHH", toc[p + 20:p + 34])
        at, name = struct.unpack("<I", toc[p + 42:p + 46])[0], toc[p + 46:p + 46 + nl].decode()
        p += 46 + nl + el + cl
        if name.rsplit(".", 1)[0] in OSM_FILES and name.endswith((".shp", ".dbf")):
            a, b = struct.unpack("<HH", ranged(OSM, at, at + 29)[26:30])
            z = zlib.decompressobj(-15)
            with open(folder / name, "wb") as f:
                for chunk in pieces(OSM, at + 30 + a + b, at + 30 + a + b + packed):
                    f.write(z.decompress(chunk))
            print(name, flush=True)
    with open(folder / "polys.zip", "wb") as f:
        for chunk in pieces(HYDROLAKES, 0, size_of(HYDROLAKES)):
            f.write(chunk)
    print("polys.zip")


# ------------------------------------------------------------------ shapefiles

def records(dbf, shp, window=None):
    """(attributes, parts) of each shape of a shapefile, read once from start to end."""
    n, head, width = struct.unpack("<IHH", dbf.read(32)[4:12])
    raw, fields, p = dbf.read(head - 32), [], 1
    for i in range(0, len(raw) - 31, 32):
        if raw[i] == 13:
            break
        fields.append((raw[i:i + 11].split(b"\0")[0].decode(), p, p + raw[i + 16]))
        p += raw[i + 16]
    shp.read(100)
    for _ in range(n):
        row, body = dbf.read(width), shp.read(struct.unpack(">II", shp.read(8))[1] * 2)
        if len(body) < 44:
            continue
        x0, y0, x1, y1 = struct.unpack("<4d", body[4:36])
        if window and (x1 < window[0] or x0 > window[2] or y1 < window[1] or y0 > window[3]):
            continue
        np, m = struct.unpack("<2I", body[36:44])
        cut = [*struct.unpack(f"<{np}I", body[44:44 + 4 * np]), m]
        xy = struct.unpack(f"<{2 * m}d", body[44 + 4 * np:44 + 4 * np + 16 * m])
        yield ({k: row[i:j].decode("utf-8", "replace").strip() for k, i, j in fields},
               [list(zip(xy[2 * a:2 * b:2], xy[2 * a + 1:2 * b:2])) for a, b in zip(cut, cut[1:])])


def osm(folder: Path, name: str):
    with open(folder / f"{name}.dbf", "rb") as d, open(folder / f"{name}.shp", "rb") as s:
        yield from records(d, s)


# ------------------------------------------------------------------ geometry and text

def thin(line, tol: float):
    """Douglas-Peucker on [(x, y, …)] in km: the indices to keep."""
    keep, todo = {0, len(line) - 1}, [(0, len(line) - 1)]
    while todo:
        a, b = todo.pop()
        (ax, ay), (bx, by) = line[a][:2], line[b][:2]
        dx, dy = bx - ax, by - ay
        q, best, at = dx * dx + dy * dy, tol, -1
        for i in range(a + 1, b):
            x, y = line[i][0] - ax, line[i][1] - ay
            t = max(0.0, min(1.0, (x * dx + y * dy) / q)) if q else 0.0
            if (d := math.hypot(x - t * dx, y - t * dy)) > best:
                best, at = d, i
        if at >= 0:
            keep |= {at}
            todo += [(a, at), (at, b)]
    return sorted(keep)


def coded(points) -> str:
    out, x0, y0 = [], 0, 0
    for lon, lat in points:
        x, y = round(lon * 1e4), round(lat * 1e4)
        if not out or (x, y) != (x0, y0):
            out += [x - x0, y - y0]
        x0, y0 = x, y
    return " ".join(map(str, out))


def tidy(name: str) -> str:
    """One plain spelling: no diacritics (Gāndhi Sāgar), first of several names, Latin script only (else '')."""
    name = re.split(r"[;/(]", unicodedata.normalize("NFKC", name))[0]
    name = "".join(c for c in unicodedata.normalize("NFD", name) if not unicodedata.combining(c))
    name = re.sub(r"\s+", " ", name.replace("’", "'")).strip(" ,.-")
    name = re.sub(r"\s+\d+$", "", name)  # "Kula 2" is a second piece of the Kula
    if "?" in name or re.search(r"\d$", name):  # "V?gu", and mappers' placeholders such as "Str32"
        return ""
    if not name.isascii() or not re.search(r"[A-Za-z]{3}", name) or re.fullmatch(r"Q\d+", name):
        return ""
    return name.title().replace("'S", "'s") if name.isupper() or name.islower() else name


def neat(name: str) -> str:
    """ "Idukki reservoir" → "Idukki Reservoir"; water named after its dam ("Konar Dam") → "Konar Dam Reservoir"."""
    name = re.sub(r"\b(reservoir|dam|lake|sagar|tank)\b", lambda m: m[0].capitalize(), name)
    return f"{name} Reservoir" if re.search(r"\b(Dam|Barrage|Weir|Anicut)$", name) else name


def write(path: Path, header, rows) -> None:
    with open(path, "w", encoding="utf-8", newline="") as f:
        csv.writer(f, lineterminator="\n").writerows([header, *rows])
    print(path.name, len(rows), "rows", path.stat().st_size // 1000, "kB")


# ------------------------------------------------------------------ lakes

class Outlines:
    """Shapes in km with "which of them is at, or within `tol` km of, this point"."""

    def __init__(self, shapes: list[Shape], cell: float = 10.0):
        self.shapes, self.cell, self.at = shapes, cell, collections.defaultdict(list)
        for k, s in enumerate(shapes):
            x0, y0, x1, y1 = s.bbox
            for i in range(int((x0 - 2) // cell), int((x1 + 2) // cell) + 1):
                for j in range(int((y0 - 2) // cell), int((y1 + 2) // cell) + 1):
                    self.at[i, j].append(k)

    def near(self, x: float, y: float, tol: float = 0.0) -> list[tuple[float, int]]:
        out = []
        for k in self.at.get((int(x // self.cell), int(y // self.cell)), ()):
            s = self.shapes[k]
            x0, y0, x1, y1 = s.bbox
            if x0 - tol <= x <= x1 + tol and y0 - tol <= y <= y1 + tol:
                d = 0.0 if s.contains(x, y) else min(_to_segment(x, y, a, b) for r in s.rings for a, b in zip(r, r[1:])) if tol else 1.0
                if d <= tol:
                    out.append((d, k))
        return sorted(out)


def _to_segment(x, y, a, b) -> float:
    dx, dy = b[0] - a[0], b[1] - a[1]
    q = dx * dx + dy * dy
    t = max(0.0, min(1.0, ((x - a[0]) * dx + (y - a[1]) * dy) / q)) if q else 0.0
    return math.hypot(a[0] + t * dx - x, a[1] + t * dy - y)


def ring_area(r) -> float:
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:]))) / 2


def wikidata(folder: Path, name: str):
    with open(folder / f"{name}.csv", encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            if (m := re.match(r"Point\((\S+) (\S+)\)", r["c"])) and (label := tidy(r["iLabel"])):
                yield label, float(m[1]), float(m[2])


def make_lakes(folder: Path, proj, india: ShapeIndex) -> None:
    z = zipfile.ZipFile(folder / "polys.zip")
    base = next(n for n in z.namelist() if n.endswith(".shp"))[:-4]
    found = []
    for a, rings in records(z.open(base + ".dbf"), z.open(base + ".shp"), WINDOW):
        km = [[proj(*p) for p in r] for r in rings]
        shore = km[0][:: max(1, len(km[0]) // 12)]
        if 2 * sum(india.locate(*p) >= 0 for p in shore) >= len(shore):
            found.append((a, rings, km))
    print(len(found), "lakes in India", flush=True)
    area = [float(a["Lake_area"]) for a, _, _ in found]
    index = Outlines([Shape(km) for _, _, km in found])

    # name candidates: (order of trust, tie-break, name, source, kind or "")
    names: dict[int, list] = collections.defaultdict(list)
    # OpenStreetMap: a named water area that shares its water with the lake (its points in the lake, or the reverse),
    # and is not much smaller than it (a named pond inside a reservoir's outline is not the reservoir).
    with open(folder / "gis_osm_waterways_free_1.dbf", "rb") as d:
        rivers = river_names(d)
    others = []
    for a, rings in osm(folder, "gis_osm_water_a_free_1"):
        name = tidy(a["name"])
        if a["fclass"] in ("river", "riverbank", "glacier", "dock") or re.search(r"\b(river|nadi|canal|swimming|pool|nala|nallah|creek|drain|sewage)\b", name, re.I):
            continue
        if a["fclass"] == "wetland" and not re.search(r"\b(lake|sarovar|jheel|jhil|beel)\b", name, re.I):  # a lake tagged by its reeds
            continue
        if a["fclass"] != "reservoir" and (not name or name in rivers):  # an unnamed water area is often a stretch of river
            continue
        km = [[proj(*p) for p in r] for r in rings]
        size, shore = ring_area(km[0]), km[0][:: max(1, len(km[0]) // 16)]
        if size >= 0.1:
            others.append((size, a, name, rings, km))
        if not name:
            continue
        hits = collections.Counter(k for p in shore for _, k in index.near(*p, 0.15))
        for k, n in hits.items():
            if size >= 0.25 * area[k] and size <= 6 * area[k] and n * 3 >= len(shore):
                kind = "reservoir" if a["fclass"] == "reservoir" else ""
                names[k].append((1, -min(size, area[k]) / max(size, area[k]), name, "osm", kind))
    # The lakes HydroLAKES lacks: under a fifth of their shore and inside points are on water it has (or on a larger one
    # already taken: OpenStreetMap can hold a lake twice). Its own polygons inside such a lake are parts of it, and go.
    def mostly_in(shape, ring):
        some = ring[:: max(1, len(ring) // 16)]
        return 5 * sum(shape.contains(*p) for p in some) >= 2 * len(some)  # 40%: the two shores never match exactly

    taken: list[Shape] = []
    extra, parts_of = [], set()
    grid = collections.defaultdict(list)
    for size, a, name, rings, km in sorted(others, key=lambda o: (-o[0], o[1]["osm_id"])):
        shape = Shape(km)
        x0, y0, x1, y1 = shape.bbox
        spots = km[0][:: max(1, len(km[0]) // 24)]
        spots = spots + [p for i in range(1, 8) for j in range(1, 8) if shape.contains(*(p := (x0 + (x1 - x0) * i / 8, y0 + (y1 - y0) * j / 8)))]
        shut = sum(1 for p in spots if index.near(*p, 0.05) or any(taken[t].contains(*p) for t in grid[int(p[0] // 10), int(p[1] // 10)]))
        if shut * 5 >= len(spots) or 2 * sum(india.locate(*p) >= 0 for p in km[0][:: max(1, len(km[0]) // 12)]) < len(km[0][:: max(1, len(km[0]) // 12)]):
            continue
        for i in range(int(x0 // 10), int(x1 // 10) + 1):
            for j in range(int(y0 // 10), int(y1 // 10) + 1):
                grid[i, j].append(len(taken))
                parts_of |= {k for k in index.at.get((i, j), ()) if k not in parts_of and area[k] < size and mostly_in(shape, found[k][2][0])}
        taken.append(shape)
        if (water := size - sum(map(ring_area, km[1:]))) < 0.1:  # mostly islands
            continue
        extra.append((water, a, name, rings, km))
    print(len(extra), "lakes only in OpenStreetMap,", len(parts_of), "HydroLAKES polygons inside them", flush=True)
    for order, source in ((2, "lagoon"), (2, "lake"), (2, "reservoir"), (3, "dam")):
        for name, lon, lat in wikidata(folder, source):
            hits = index.near(*proj(lon, lat), 1.5 if source == "dam" else 0.3)
            if source == "dam":  # the water a dam holds back is the biggest at its foot, not the nearest pond
                hits = sorted((-area[k], k) for _, k in hits if area[k] >= 1)
                if re.search(r"\b(dam|barrage|weir|anicut)\b", name, re.I):
                    name += " reservoir"
                elif not re.search(r"\b(sagar|reservoir|lake)\b", name, re.I):
                    name += " Dam reservoir"
            for d, k in hits[:1]:
                names[k].append((order, d, name, "wikidata", {"dam": "reservoir", "lake": "", "lagoon": ""}.get(source, source)))
    rows = []

    def outline(rings, km):
        kept = [(r, thin(q, LAKE_TOLERANCE_KM)) for r, q in zip(rings, km)]
        return "|".join([coded([r[i] for i in keep[:-1]]) for r, keep in kept if len(keep) >= 4] or [coded(rings[0][:-1])])

    def kind_of(name, dammed):
        if dammed or re.search(r"\b(reservoir|dam|sagar|tank|talab|cheruvu|kere|eri|bandh)\b", name, re.I):
            return "reservoir"
        return "lagoon" if name in LAGOONS or re.search(r"\b(lagoon|kayal|backwaters?)\b", name, re.I) else "lake" if name else "unknown"

    for size, a, name, rings, km in extra:
        name = neat(name)
        rows.append([-int(a["osm_id"]), name, "osm" if name else "", kind_of(name, a["fclass"] == "reservoir"), round(size, 2), "", "", "", outline(rings, km)])
    for k, (a, rings, km) in enumerate(found):
        if k in parts_of:
            continue
        best = sorted(names.get(k, []))
        own = tidy(a["Lake_name"])
        name, source = (best[0][2], best[0][3]) if best else (own, "hydrolakes") if own else ("", "")
        if (hid := int(a["Hylak_id"])) in NAMES:
            name, source = NAMES[hid], "hand"
        name = neat(name)
        kind = kind_of(name, a["Lake_type"] != "1" or any(b[4] == "reservoir" for b in best))
        num = lambda key, v=a: v[key] if float(v[key] or -1) > 0 else ""  # noqa: E731
        rows.append([hid, name, source, kind, a["Lake_area"], num("Vol_total"), num("Depth_avg"),
                     a["Elevation"] if a["Elevation"] not in ("", "-9999") else "", outline(rings, km)])
    rows.sort(key=lambda r: r[0])
    write(HERE / "lakes.csv", ["id", "name", "name_source", "kind", "area_km2", "volume_mcm", "depth_m", "elev_m", "rings"], rows)


LAGOONS = {"Chilika Lake", "Pulicat Lake", "Vembanad Lake", "Ashtamudi Lake"}


# ------------------------------------------------------------------ rivers

def course_km(lines, links=()) -> float:
    """End-to-end length of a river from its joined ways: the longest shortest path between two of its ends, so side
    channels and braids are not added on. Ends within JOIN_KM of each other count as joined, and so do the pairs `links`."""
    node, nodes, graph = {}, [], collections.defaultdict(list)
    grid = collections.defaultdict(list)

    def at(p):
        if p not in node:
            node[p] = len(nodes)
            gx, gy = int(p[0] // JOIN_KM), int(p[1] // JOIN_KM)
            for i in (-1, 0, 1):
                for j in (-1, 0, 1):
                    for o in grid[gx + i, gy + j]:
                        if (d := math.dist(nodes[o], p)) <= JOIN_KM:
                            graph[o].append((d, node[p]))
                            graph[node[p]].append((d, o))
            grid[gx, gy].append(len(nodes))
            nodes.append(p)
        return node[p]

    for ln in lines:
        a, b, km = at(ln[0]), at(ln[-1]), sum(math.dist(p, q) for p, q in zip(ln, ln[1:]))
        graph[a].append((km, b))
        graph[b].append((km, a))

    for p, q in links:
        a, b, d = at(p), at(q), math.dist(p, q)
        graph[a].append((d, b))
        graph[b].append((d, a))

    def farthest(s):
        best, todo = {s: 0.0}, [(0.0, s)]
        while todo:
            d, u = heapq.heappop(todo)
            if d > best[u]:
                continue
            for w, v in graph[u]:
                if d + w < best.get(v, math.inf):
                    best[v] = d + w
                    heapq.heappush(todo, (d + w, v))
        end = max(best, key=best.get)
        return end, best[end]

    return farthest(farthest(0)[0])[1]


def groups(lines) -> list[list[int]]:
    """Lines whose ends lie within JOIN_KM of each other's, as lists of indices."""
    parent = list(range(len(lines)))

    def root(i):
        while parent[i] != i:
            parent[i] = i = parent[parent[i]]
        return i

    grid = collections.defaultdict(list)
    for k, ln in enumerate(lines):
        for p in (ln[0], ln[-1]):
            gx, gy = int(p[0] // JOIN_KM), int(p[1] // JOIN_KM)
            for i in (-1, 0, 1):
                for j in (-1, 0, 1):
                    for o, q in grid[gx + i, gy + j]:
                        if math.dist(p, q) <= JOIN_KM:
                            parent[root(o)] = root(k)
            grid[gx, gy].append((k, p))
    out = collections.defaultdict(list)
    for k in range(len(lines)):
        out[root(k)].append(k)
    return list(out.values())


def chain(lines) -> list[list]:
    """Join lines where one ends exactly where exactly one other starts."""
    starts, ends = collections.defaultdict(list), collections.Counter(ln[-1] for ln in lines)
    for k, ln in enumerate(lines):
        starts[ln[0]].append(k)
    nxt = {k: starts[ln[-1]][0] for k, ln in enumerate(lines) if len(starts[ln[-1]]) == 1 and ends[ln[-1]] == 1 and starts[ln[-1]][0] != k}
    out, used = [], set()
    for k in [k for k in range(len(lines)) if k not in set(nxt.values())] + list(range(len(lines))):
        if k in used:
            continue
        line = list(lines[k])
        used.add(k)
        while k in nxt and nxt[k] not in used:
            k = nxt[k]
            used.add(k)
            line += lines[k][1:]
        out.append(line)
    return out


# One river under several names or spellings in OpenStreetMap.
RIVER_NAMES: dict[str, str] = {"Ganges": "Ganga", "Cauvery": "Kaveri", "Hoogly": "Hooghly", "Hugli": "Hooghly", "River": "", "Nadi": ""}
# Names that OpenStreetMap gives in another script only (Hindi, Bengali, Assamese, Tamil, Kannada, Urdu, Chinese).
OTHER_SCRIPTS = {
    "यमुना": "Yamuna", "गंगा": "Ganga", "গঙ্গা": "Ganga", "পদ্মা": "Padma", "যমুনা": "Jamuna", "খোয়াই": "Khowai", "মাথাভাঙ্গা": "Mathabhanga",
    "ভৈরব": "Bhairab", "সুরমা": "Surma", "আত্রাই": "Atrai", "দুধকুমার": "Dudhkumar", "ভৰলী": "Kameng", "ফেনী": "Feni", "ফেনী": "Feni",
    "கூவம்": "Cooum", "குண்டாறு": "Gundar", "ಡೋಣಿ": "Doni", "سندھ": "Indus", "شیوک": "Shyok", "شگر": "Shigar", "نیلم": "Kishanganga",
    "گلگت": "Gilgit", "雅鲁藏布江": "Yarlung Tsangpo", "森格藏布": "Indus", "象泉河": "Sutlej", "克勒青河": "Shaksgam", "加勒万河": "Galwan",
    "奇普恰普河": "Chip Chap", "西巴霞曲": "Subansiri",
}
GAP_KM = 45.0  # two pieces of one name, each at least GAP_LEAST_KM: one ends this near where the other starts (a reservoir)
GAP_LEAST_KM = 40.0


def river_names(dbf) -> set[str]:
    """The names of OpenStreetMap's rivers, from the attribute table alone."""
    n, head, width = struct.unpack("<IHH", dbf.read(32)[4:12])
    raw, at, p = dbf.read(head - 32), {}, 1
    for i in range(0, len(raw) - 31, 32):
        if raw[i] == 13:
            break
        at[raw[i:i + 11].split(b"\0")[0].decode()] = slice(p, p + raw[i + 16])
        p += raw[i + 16]
    rows = (dbf.read(width) for _ in range(n))
    return {river_name(r[at["name"]].decode("utf-8", "replace").strip()) for r in rows if r[at["fclass"]].strip() == b"river"} - {""}


def river_name(raw: str) -> str:
    name = next((n for part in re.split(r"[;/()]", raw) if (n := tidy(part))), "")
    if not name:
        return next((v for k, v in OTHER_SCRIPTS.items() if k in raw), "")
    if re.search(r"line of control|border|boundary", raw, re.I):
        return ""
    short = re.sub(r"\s*\b(river|nadi|nadhi|R\.)\s*$", "", re.sub(r"^river\s+", "", name, flags=re.I), flags=re.I).strip()
    name = short or name
    return RIVER_NAMES.get(name, name)


def bridge(found, km):
    """Join the long pieces of one river across gaps (GAP_KM): [(line indices, end-to-end km)]."""
    found = list(found)
    while True:
        best = None
        for i, (g, a) in enumerate(found):
            for j, (h, b) in enumerate(found):
                if i != j and min(a, b) >= GAP_LEAST_KM:
                    d, p, q = min((math.dist(km[x][-1], km[y][0]), km[x][-1], km[y][0]) for x in g for y in h)
                    if d <= GAP_KM and (best is None or d < best[0]):
                        best = (d, i, j, p, q)
        if best is None:
            return found
        d, i, j, p, q = best
        g, h = found[i][0], found[j][0]
        LINKS.append((p, q))
        joined = g + h
        ends = {km[x][e] for x in joined for e in (0, -1)}
        merged = (joined, course_km([km[x] for x in joined], [k for k in LINKS if k[0] in ends and k[1] in ends]))
        found = [f for k, f in enumerate(found) if k not in (i, j)] + [merged]


LINKS: list = []  # the gaps bridged so far (map km points)


def make_rivers(folder: Path, proj) -> None:
    by_name = collections.defaultdict(list)
    for a, parts in osm(folder, "gis_osm_waterways_free_1"):
        if a["fclass"] == "river":
            by_name[river_name(a["name"])] += [p for p in parts if len(p) >= 2]
    rows = []
    for name, ways in by_name.items():
        lines = chain(ways)
        km = [[proj(*p) for p in ln] for ln in lines]
        found = [(g, course_km([km[i] for i in g])) for g in groups(km)]
        for g, length in bridge(found, km) if name else found:
            if length < (1.0 if name else MIN_UNNAMED_KM):
                continue
            rows.append([name, round(length, 1), "|".join(coded([lines[i][j] for j in thin(km[i], RIVER_TOLERANCE_KM)]) for i in g)])
    rows.sort(key=lambda r: (-r[1], r[0], r[2]))
    write(HERE / "rivers.csv", ["name", "length_km", "lines"], rows)


# ------------------------------------------------------------------ dams

MAX_HEIGHT_M = 261.0  # Tehri, India's tallest, is 260.5 m; a greater "height" in Wikidata is the altitude of the place
# Heights that Wikidata lacks: (metres, from).
HEIGHTS: dict[str, tuple[float, str]] = {"Tehri Dam": (260.5, "https://en.wikipedia.org/wiki/Tehri_Dam")}
UNDER_CONSTRUCTION = "Q12377751"
NOT_BUILT = {"Q17065743", "Q105320356"}  # Kishau Dam and Tummidihetti Barrage: plans that Wikidata does not mark as such
SAME_KM, TWIN_KM = 0.4, 15.0  # two dams this close are one; so are two of the same name this close


def read_lines(text: str):
    n = [int(v) for v in text.split()]
    out, x, y = [], 0, 0
    for dx, dy in zip(n[::2], n[1::2]):
        x, y = x + dx, y + dy
        out.append((x / 1e4, y / 1e4))
    return out


def make_dams(folder: Path, proj, india: ShapeIndex) -> None:
    csv.field_size_limit(sys.maxsize)
    with open(HERE / "lakes.csv", encoding="utf-8", newline="") as f:
        lakes = [(int(r["id"]), float(r["area_km2"]), Shape([(q := [proj(*p) for p in read_lines(t)]) + q[:1] for t in r["rings"].split("|")])) for r in csv.DictReader(f)]
    index = Outlines([s for _, _, s in lakes])
    segments = collections.defaultdict(list)
    with open(HERE / "rivers.csv", encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            for t in r["lines"].split("|") if r["name"] else ():
                line = [proj(*p) for p in read_lines(t)]
                for a, b in zip(line, line[1:]):
                    for i in range(int(min(a[0], b[0]) // 5), int(max(a[0], b[0]) // 5) + 1):
                        for j in range(int(min(a[1], b[1]) // 5), int(max(a[1], b[1]) // 5) + 1):
                            segments[i, j].append((a, b, r["name"], float(r["length_km"])))

    def lake_at(x, y):
        """The largest water at the dam's foot."""
        near = [(lakes[k][1], lakes[k][0]) for _, k in index.near(x, y, 1.0)]
        return max(near)[1] if near else ""

    def river_at(x, y):
        """The longest named river within 500 m."""
        near = [(km, name) for i in (-1, 0, 1) for j in (-1, 0, 1) for a, b, name, km in segments.get((int(x // 5) + i, int(y // 5) + j), ())
                if _to_segment(x, y, a, b) <= 0.5]
        return max(near)[1] if near else ""

    number = lambda v: float(v) if v else None  # noqa: E731
    dams: dict[str, dict] = {}
    with open(folder / "dams.csv", encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            m = re.match(r"Point\((\S+) (\S+)\)", r["c"])
            name = neat_dam(tidy(r["iLabel"]))
            if not m or not name or r["end"]:
                continue
            qid = r["i"].rsplit("/", 1)[1]
            if qid in dams or qid in NOT_BUILT:  # one row per combination of values: the first of each is kept
                continue
            h = number(r["h"])
            h = h if h and h <= MAX_HEIGHT_M else HEIGHTS.get(name, (None,))[0]
            dams[qid] = {"id": qid, "name": name, "lon": float(m[1]), "lat": float(m[2]), "height_m": h, "length_m": number(r["len"]),
                         "opened": r["y"][:4], "river": river_name(r["riverLabel"]), "building": int(r["st"].endswith(UNDER_CONSTRUCTION)), "source": "wikidata"}
    for file in OSM_FILES[2:]:
        for a, parts in osm(folder, file):
            if a["fclass"] == "dam":
                p = parts[0]
                name = neat_dam(tidy(a["name"]))
                dams["osm" + a["osm_id"]] = {
                    "id": "osm" + a["osm_id"], "name": name, "lon": sum(q[0] for q in p) / len(p), "lat": sum(q[1] for q in p) / len(p),
                    "height_m": None, "length_m": None, "opened": "", "river": "", "building": 0, "source": "osm"}
    key = lambda n: re.sub(r"(.)\1+", r"\1", re.sub(r"dam$|[^a-z]|h", "", n.lower()))  # noqa: E731  Kaddam = Kadam
    kept, grid, out = [], collections.defaultdict(list), []
    # the best described first, so a duplicate loses to it
    for d in sorted(dams.values(), key=lambda d: (d["source"] != "wikidata", not d["name"], -sum(d[c] not in (None, "") for c in ("height_m", "length_m", "opened", "river")), d["id"])):
        x, y = proj(d["lon"], d["lat"])
        if india.locate(x, y) < 0:
            continue
        gx, gy = int(x // TWIN_KM), int(y // TWIN_KM)
        near = [(math.dist((x, y), kept[k][:2]), kept[k][2]) for i in (-1, 0, 1) for j in (-1, 0, 1) for k in grid[gx + i, gy + j]]
        least = SAME_KM if d["source"] == "wikidata" else 1.0
        if any(n <= least or (n <= TWIN_KM and d["name"] and key(d["name"]) == key(o["name"])) for n, o in near):
            continue
        lake = lake_at(x, y)
        if re.search(r"bridge|embankment|causeway|dyke", d["name"], re.I):
            continue
        if not d["name"] and not lake:
            continue
        grid[gx, gy].append(len(kept))
        kept.append((x, y, d))
        whole = lambda v: "" if v is None else f"{v:g}"  # noqa: E731
        out.append([d["id"], d["name"], round(d["lon"], 5), round(d["lat"], 5), whole(d["height_m"] and round(d["height_m"], 1)),
                    whole(d["length_m"] and round(d["length_m"])), d["opened"], d["river"] or river_at(x, y), d["building"], lake, d["source"]])
    write(HERE / "dams.csv", ["id", "name", "lon", "lat", "height_m", "length_m", "opened", "river", "building", "lake", "source"], sorted(out, key=lambda r: r[0]))


def neat_dam(name: str) -> str:
    return re.sub(r"\b(dam|barrage|weir|anicut|bandh)\b", lambda m: m[0].capitalize(), name)


def make(folder: Path) -> None:
    proj = MapProjection(**load_interim("_world")["projection"])
    india = ShapeIndex([Shape([[proj(*p) for p in r] for r in s["rings"]]) for s in load_interim("india_boundaries")["states"]])
    if "lakes" in sys.argv[3:] or not sys.argv[3:]:
        make_lakes(folder, proj, india)
    if "rivers" in sys.argv[3:] or not sys.argv[3:]:
        make_rivers(folder, proj)
    if "dams" in sys.argv[3:] or not sys.argv[3:]:
        make_dams(folder, proj, india)


if __name__ == "__main__":
    {"fetch": fetch, "make": make}[sys.argv[1]](Path(sys.argv[2]))
