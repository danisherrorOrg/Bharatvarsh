"""One-off: the ground of the illustrated city maps → <city>.json. Not part of the pipeline (needs pyarrow and shapely).

  uv run --no-project --with pyarrow --with shapely python make_city_maps.py fetch <empty folder> [city ...]
  uv run --no-project --with pyarrow --with shapely python make_city_maps.py make <folder> [city ...]
  python make_city_maps.py bundle <folder>

The first sixteen cities are framed below and have a file each here. The others have their frames and places in
more_places.json (choose_places.py); `make` leaves their files in <folder>/made/, and `bundle` puts them together by state,
as more_<state>.json.gz.

`fetch` reads, from the public Overture Maps release (https://docs.overturemaps.org/getting-data/), only the parts of its
files that touch our cities: buildings, roads, railways, water, parks and city walls. They are OpenStreetMap's, with
building outlines of Google and Microsoft where OpenStreetMap has none (ODbL 1.0, https://docs.overturemaps.org/attribution/).
Heights are the Terrain Tiles on AWS (https://registry.opendata.aws/terrain-tiles/).

`make` lays them on the frame of each map. Units are metres; x runs to the right and y down the picture, from the far
edge to the near one, with `up` (a compass bearing) pointing away from the reader. A house of the picture stands where a
real building stands and is turned as it is, but it is drawn larger, so only some of them have room.
"""

import concurrent.futures as cf
import gzip
import io
import json
import math
import pickle
import re
import struct
import sys
import time
import urllib.request
import zlib
from pathlib import Path

HERE = Path(__file__).parent
BUCKET = "https://overturemaps-us-west-2.s3.amazonaws.com/"
RELEASE = "release/2026-12-16.0/"
HEIGHTS = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{}/{}/{}.png"

# lat, lon: the middle of the picture. up: the bearing that points away from the reader. w, h: metres of ground.
# house: side of a drawn house in the old town; core: the old town (lon, lat), whose houses are close and coloured.
CITIES = {
    "jodhpur": dict(lat=26.2915, lon=73.0262, up=0, w=5000, h=4300, house=31, core=[
        (73.0112, 26.2990), (73.0145, 26.3015), (73.0165, 26.3000), (73.0190, 26.3005), (73.0220, 26.3010), (73.0262, 26.3012), (73.0300, 26.3035),
        (73.0335, 26.3030), (73.0350, 26.2997), (73.0325, 26.2978), (73.0300, 26.2965), (73.0293, 26.2945), (73.0290, 26.2895), (73.0250, 26.2880),
        (73.0220, 26.2850), (73.0165, 26.2845), (73.0110, 26.2862), (73.0095, 26.2890), (73.0105, 26.2925), (73.0100, 26.2960)]),
    "jaipur": dict(lat=26.9345, lon=75.8285, up=0, w=6200, h=5700, house=40, core=[
        (75.8085, 26.9265), (75.8110, 26.9335), (75.8180, 26.9350), (75.8300, 26.9370), (75.8420, 26.9350), (75.8440, 26.9250),
        (75.8430, 26.9130), (75.8350, 26.9145), (75.8200, 26.9168), (75.8100, 26.9180)]),
    "udaipur": dict(lat=24.5775, lon=73.6845, up=90, w=4300, h=3500, house=27, core=[
        (73.6815, 24.5870), (73.6870, 24.5880), (73.6945, 24.5862), (73.6962, 24.5800), (73.6960, 24.5750), (73.6890, 24.5735),
        (73.6845, 24.5740), (73.6822, 24.5780), (73.6800, 24.5800), (73.6765, 24.5790), (73.6765, 24.5825)]),
    "varanasi": dict(lat=25.3083, lon=83.0142, up=302, w=6100, h=3900, house=30, core=[
        (83.0065, 25.2880), (83.0030, 25.2890), (83.0040, 25.3000), (83.0050, 25.3100), (83.0070, 25.3180), (83.0150, 25.3215),
        (83.0280, 25.3260), (83.0330, 25.3240), (83.0220, 25.3185), (83.0150, 25.3110), (83.0100, 25.3060), (83.0080, 25.2980)]),
    "amritsar": dict(lat=31.6235, lon=74.8745, up=0, w=3900, h=3400, house=27, core=[
        (74.8700, 31.6285), (74.8742, 31.6310), (74.8800, 31.6302), (74.8830, 31.6275), (74.8850, 31.6240), (74.8858, 31.6205),
        (74.8845, 31.6180), (74.8815, 31.6130), (74.8760, 31.6108), (74.8700, 31.6112), (74.8625, 31.6130), (74.8625, 31.6170), (74.8690, 31.6245)]),
    "hyderabad": dict(lat=17.3700, lon=78.4765, up=0, w=4300, h=3900, house=29, core=[
        (78.4640, 17.3680), (78.4720, 17.3710), (78.4800, 17.3730), (78.4860, 17.3760), (78.4890, 17.3700), (78.4905, 17.3600),
        (78.4860, 17.3530), (78.4720, 17.3530), (78.4650, 17.3560), (78.4620, 17.3620)]),
    "madurai": dict(lat=9.9200, lon=78.1255, up=0, w=5400, h=4300, house=31, core=[
        (78.1120, 9.9240), (78.1250, 9.9250), (78.1265, 9.9180), (78.1255, 9.9120), (78.1120, 9.9120)]),
    "kochi": dict(lat=9.9600, lon=76.2535, up=0, w=4700, h=3700, house=31, core=[
        (76.2370, 9.9690), (76.2520, 9.9700), (76.2620, 9.9620), (76.2625, 9.9530), (76.2400, 9.9530), (76.2370, 9.9620)]),
    "delhi": dict(lat=28.6385, lon=77.2350, up=0, w=5600, h=6400, house=33, core=[
        (77.2185, 28.6572), (77.2225, 28.6640), (77.2300, 28.6672), (77.2350, 28.6660), (77.2365, 28.6590), (77.2385, 28.6500),
        (77.2400, 28.6412), (77.2330, 28.6412), (77.2215, 28.6460)]),
    "agra": dict(lat=27.1870, lon=78.0270, up=0, w=5200, h=5200, house=31, core=[
        (78.0040, 27.1950), (78.0200, 27.1960), (78.0255, 27.1900), (78.0190, 27.1820), (78.0130, 27.1760), (78.0030, 27.1780)]),
    "mumbai": dict(lat=18.9330, lon=72.8285, up=0, w=5200, h=5200, house=32, core=[
        (72.8290, 18.9250), (72.8370, 18.9230), (72.8400, 18.9330), (72.8390, 18.9560), (72.8200, 18.9560), (72.8245, 18.9430), (72.8280, 18.9350)]),
    "kolkata": dict(lat=22.5645, lon=88.3465, up=0, w=5200, h=5600, house=32, core=[
        (88.3460, 22.5660), (88.3560, 22.5640), (88.3700, 22.5650), (88.3710, 22.5895), (88.3530, 22.5895), (88.3475, 22.5800)]),
    "lucknow": dict(lat=26.8545, lon=80.9230, up=0, w=5800, h=5400, house=33, core=[
        (80.8980, 26.8760), (80.9100, 26.8700), (80.9160, 26.8640), (80.9290, 26.8560), (80.9330, 26.8480), (80.9250, 26.8420),
        (80.9100, 26.8480), (80.8980, 26.8600)]),
    "mysuru": dict(lat=12.2960, lon=76.6640, up=180, w=6600, h=6400, house=36, core=[
        (76.6480, 12.3150), (76.6600, 12.3180), (76.6620, 12.3090), (76.6600, 12.3000), (76.6480, 12.3000), (76.6455, 12.3080)]),
    "jaisalmer": dict(lat=26.9135, lon=70.9140, up=0, w=2600, h=2100, house=17, core=[
        (70.9065, 26.9175), (70.9120, 26.9195), (70.9180, 26.9180), (70.9190, 26.9130), (70.9160, 26.9105), (70.9110, 26.9105), (70.9070, 26.9130)]),
    "puducherry": dict(lat=11.9325, lon=79.8290, up=270, w=3200, h=2800, house=21, core=[
        (79.8335, 11.9250), (79.8270, 11.9280), (79.8255, 11.9340), (79.8290, 11.9420), (79.8365, 11.9430), (79.8360, 11.9330)]),
}
MORE = HERE / "more_places.json"
OWN = set(CITIES)  # the cities with a file and landmarks of their own
if MORE.exists():
    CITIES.update({k: v["frame"] for k, v in json.loads(MORE.read_text(encoding="utf-8")).items()})
TYPES = {"building": ("buildings", ["geometry", "names", "height", "class"]), "segment": ("transportation", ["geometry", "subtype", "class", "names"]),
         **{t: ("base", ["geometry", "subtype", "class", "names"]) for t in ("infrastructure", "water", "land_use", "land")},
         "place": ("places", ["geometry", "names", "basic_category", "confidence", "operating_status"])}  # only for choose_places.py


# ------------------------------------------------------------------ fetch


def get(url, span=None):
    for n in range(6):
        try:
            head = {"User-Agent": "open-data-pipeline/0.1", **({"Range": f"bytes={span[0]}-{span[1] - 1}"} if span else {})}
            data = urllib.request.urlopen(urllib.request.Request(url, headers=head), timeout=60).read()
            if span and len(data) != span[1] - span[0]:
                raise OSError("short read")
            return data
        except OSError:
            if n == 5:
                raise
            time.sleep(2**n / 2)


class Remote(io.RawIOBase):
    """A file on the server, read in ranges; `tail` is its end, already here."""

    def __init__(self, url, size, tail=b""):
        self.url, self.size, self.at, self.tail = url, size, 0, tail

    def seekable(self):
        return True

    readable = seekable

    def tell(self):
        return self.at

    def seek(self, off, whence=0):
        self.at = off + (0, self.at, self.size)[whence]
        return self.at

    def read(self, n=-1):
        a, b = self.at, self.size if n < 0 else min(self.size, self.at + n)
        self.at, t = b, self.size - len(self.tail)
        return b"" if a >= b else self.tail[a - t : b - t] if a >= t else get(self.url, (a, b))


def bounds(c):
    """w, s, e, n of the frame, a little larger."""
    r = math.hypot(c["w"], c["h"]) / 2 + 300 if c["up"] % 90 else max(c["w"], c["h"]) / 2 + 300
    dy, dx = r / 110700, r / (111320 * math.cos(math.radians(c["lat"])))
    return c["lon"] - dx, c["lat"] - dy, c["lon"] + dx, c["lat"] + dy


def fetch(folder: Path, names=()):
    import pyarrow as pa
    import pyarrow.parquet as pq

    boxes = {k: bounds(c) for k, c in CITIES.items() if not names or k in names}
    folder.mkdir(parents=True, exist_ok=True)

    def files(t):
        xml = get(f"{BUCKET}?list-type=2&prefix={RELEASE}theme={TYPES[t][0]}/type={t}/").decode()
        return [(t, k, int(n)) for k, n in re.findall(r"<Key>([^<]*)</Key>.*?<Size>(\d+)", xml)]

    def groups(f):
        t, key, size = f
        tail = get(BUCKET + key, (size - (1 << 18), size))
        need = int.from_bytes(tail[-8:-4], "little") + 8
        if need > len(tail):
            tail = get(BUCKET + key, (size - need, size))
        md = pq.read_metadata(Remote(BUCKET + key, size, tail))
        col = {md.row_group(0).column(i).path_in_schema: i for i in range(md.row_group(0).num_columns)}
        for g in range(md.num_row_groups):
            s = {k: md.row_group(g).column(col["bbox." + k]).statistics for k in ("xmin", "xmax", "ymin", "ymax")}
            hit = [k for k, (w, so, e, n) in boxes.items() if s["xmin"].min <= e and s["xmax"].max >= w and s["ymin"].min <= n and s["ymax"].max >= so]
            if hit:
                yield t, key, size, g, hit

    def rows(job):
        t, key, size, g, hit = job
        tab = pq.ParquetFile(Remote(BUCKET + key, size)).read_row_group(g, columns=[*TYPES[t][1], "bbox"])
        box = tab["bbox"].combine_chunks()
        at = {k: box.field(k).to_numpy(zero_copy_only=False) for k in ("xmin", "xmax", "ymin", "ymax")}
        for c in hit:
            w, s, e, n = boxes[c]
            mask = (at["xmin"] <= e) & (at["xmax"] >= w) & (at["ymin"] <= n) & (at["ymax"] >= s)
            if mask.any():
                out = folder / f"{c}.{t}.{zlib.crc32(key.encode())}.{g}.pkl"
                out.write_bytes(pickle.dumps(tab.filter(pa.array(mask)).drop(["bbox"]).to_pylist()))

    with cf.ThreadPoolExecutor(24) as ex:
        jobs = [j for r in ex.map(lambda f: list(groups(f)), [f for t in TYPES for f in files(t)]) for j in r]
    print(len(jobs), "parts of the files touch our cities")
    with cf.ThreadPoolExecutor(12) as ex:
        list(ex.map(rows, jobs))


# ------------------------------------------------------------------ heights


def png_rgb(data):
    """Pixels of an 8-bit RGB PNG as rows of bytes (the only kind the height tiles use)."""
    at, idat = 8, b""
    while at < len(data):
        n, kind = struct.unpack(">I4s", data[at : at + 8])
        body = data[at + 8 : at + 8 + n]
        if kind == b"IHDR":
            w, h, depth, colour = struct.unpack(">IIBB", body[:10])
            assert (depth, colour) == (8, 2)
        elif kind == b"IDAT":
            idat += body
        at += n + 12
    raw, out, prev = zlib.decompress(idat), [], bytes(w * 3)
    for y in range(h):
        f, line = raw[y * (w * 3 + 1)], bytearray(raw[y * (w * 3 + 1) + 1 : (y + 1) * (w * 3 + 1)])
        for i in range(w * 3):
            a, b, c = line[i - 3] if i > 2 else 0, prev[i], prev[i - 3] if i > 2 else 0
            if f == 4:
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                add = a if pa <= pb and pa <= pc else b if pb <= pc else c
            else:
                add = (0, a, b, (a + b) // 2)[f]
            line[i] = (line[i] + add) & 255
        out.append(bytes(line))
        prev = out[-1]
    return out


class Heights:
    Z = 14

    def __init__(self, folder):
        self.folder, self.tiles = folder, {}

    def pixel(self, px, py):
        t = (px // 256, py // 256)
        if t not in self.tiles:
            f = self.folder / f"height_{self.Z}_{t[0]}_{t[1]}.png"
            if not f.exists():
                f.write_bytes(get(HEIGHTS.format(self.Z, *t)))
            self.tiles[t] = png_rgb(f.read_bytes())
        r, g, b = self.tiles[t][py % 256][(px % 256) * 3 :][:3]
        return r * 256 + g + b / 256 - 32768

    def at(self, lat, lon):
        n = 256 * 2**self.Z
        x, y = (lon + 180) / 360 * n - 0.5, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n - 0.5
        i, j = math.floor(x), math.floor(y)
        u, v = x - i, y - j
        p = self.pixel
        return (p(i, j) * (1 - u) + p(i + 1, j) * u) * (1 - v) + (p(i, j + 1) * (1 - u) + p(i + 1, j + 1) * u) * v


# ------------------------------------------------------------------ make


class Frame:
    def __init__(self, c):
        self.c, a = c, math.radians(c["up"])
        self.kx, self.ky = 111320 * math.cos(math.radians(c["lat"])), 110700
        self.cos, self.sin = math.cos(a), math.sin(a)

    def xy(self, lon, lat):
        e, n = (lon - self.c["lon"]) * self.kx, (lat - self.c["lat"]) * self.ky
        return e * self.cos - n * self.sin + self.c["w"] / 2, self.c["h"] / 2 - (e * self.sin + n * self.cos)

    def lonlat(self, x, y):
        r, f = x - self.c["w"] / 2, self.c["h"] / 2 - y
        return self.c["lon"] + (r * self.cos + f * self.sin) / self.kx, self.c["lat"] + (f * self.cos - r * self.sin) / self.ky


STEP = 100  # metres between the heights of the grid


def make(folder: Path, name: str):
    import shapely
    from shapely import wkb
    from shapely.geometry import LineString, MultiLineString, Point, Polygon, box
    from shapely.ops import linemerge, unary_union
    from shapely.prepared import prep
    from shapely.strtree import STRtree

    c = CITIES[name]
    fr, W, H = Frame(c), c["w"], c["h"]
    edge, rnd = box(-60, -60, W + 60, H + 60), lambda v: int(round(v))
    around = bounds(c)  # an ocean is one shape: only the part near the city
    named = lambda r: (r.get("names") or {}).get("primary") or ""

    def rows(t):
        for f in sorted(folder.glob(f"{name}.{t}.*.pkl")):
            for r in pickle.loads(f.read_bytes()):
                try:
                    r["g"] = shapely.transform(shapely.clip_by_rect(shapely.force_2d(wkb.loads(r["geometry"])), *around), lambda x, y: fr.xy(x, y), interleaved=False)
                    if not r["g"].is_valid:
                        r["g"] = r["g"].buffer(0)
                    if r["g"].intersects(edge):
                        yield r
                except Exception as e:  # a broken shape of the source
                    print("  left out:", named(r), e)

    parts = lambda g: list(getattr(g, "geoms", [g]))
    flat = lambda pts: [rnd(v) for p in pts for v in p[:2]]

    def lines(gs, tol, least=0):
        gs = [p for g in gs for p in parts(g.intersection(edge)) if p.geom_type == "LineString" and p.length > 0]
        if not gs:
            return []
        got = linemerge(MultiLineString(gs)) if len(gs) > 1 else gs[0]
        return [flat(p.simplify(tol).coords) for p in parts(got) if p.length >= least]

    def areas(gs, tol, least):
        if not gs:
            return []
        got = [p for p in parts(unary_union(gs).intersection(edge)) if p.geom_type == "Polygon" and p.area >= least]
        return [[flat(r.simplify(tol).coords) for r in (p.exterior, *(i for i in p.interiors if Polygon(i).area > least))] for p in got]

    core = Polygon([fr.xy(*p) for p in c["core"]])
    # roads: 0 main, 1 through, 2 lane. Of the lanes only the longer ones, or the old town would be nothing but lanes.
    kind = {"motorway": 0, "trunk": 0, "primary": 0, "secondary": 0, "tertiary": 1, "unclassified": 1, "pedestrian": 1, "residential": 2, "living_street": 2}
    ways, rail = [[], [], []], []
    for r in rows("segment"):
        if r["subtype"] == "rail" and r["class"] in ("standard_gauge", "broad_gauge", "narrow_gauge"):  # not the metro, nor "unknown", which are planned lines
            rail.append(r["g"])
        elif r["class"] in kind:
            ways[kind[r["class"]]].append(r["g"])
    main, through = lines(ways[0], 4), lines(ways[1], 4, 60)
    lane = [l for l in lines(ways[2], 5, 130)]
    pairs = lambda l: LineString(list(zip(l[::2], l[1::2])))
    road = [(pairs(l), w) for ls, w in ((main, 13), (through, 9), (lane, 5)) for l in ls if len(l) >= 4]

    # railway yards have a dozen tracks side by side: a track close to one already kept is left out
    tracks, kept = [], None
    for l in sorted((pairs(l) for l in lines(rail, 5, 250)), key=lambda g: -g.length):
        rest = l if kept is None else l.difference(kept)
        for p in parts(rest):
            if p.geom_type == "LineString" and p.length > 250:
                tracks.append(flat(p.simplify(5).coords))
                kept = p.buffer(38) if kept is None else kept.union(p.buffer(38))

    water, streams = [], []
    for r in rows("water"):
        if r["g"].geom_type in ("Polygon", "MultiPolygon") and r["class"] not in ("swimming_pool", "fountain", "drain", "wastewater"):
            if not re.search(r"\bWLS\b|Sanctuary|Forest", named(r) or ""):  # OpenStreetMap has the whole Girnar wildlife sanctuary by Junagadh as a pond
                water.append(r["g"])
        elif r["class"] in ("river", "canal", "stream") and "Line" in r["g"].geom_type:
            streams.append(r["g"])
    sea = unary_union(water) if water else Polygon()
    streams = lines([s.difference(sea.buffer(5)) for s in streams], 6, 250)
    greens = [r["g"] for r in rows("land_use") if r["class"] in ("park", "garden", "golf_course", "recreation_ground", "pitch", "stadium", "zoo", "cemetery", "track", "nature_reserve")
              and "Polygon" in r["g"].geom_type and 1500 < r["g"].area < 3e6]
    woods = [r["g"] for r in rows("land") if r["class"] in ("wood", "forest", "scrub") and "Polygon" in r["g"].geom_type and r["g"].area < 2e7]
    walls = []
    for r in rows("infrastructure"):
        if r["class"] == "city_wall":
            walls += [LineString(p.exterior) if p.geom_type == "Polygon" else p for p in parts(r["g"]) if p.geom_type in ("Polygon", "LineString")]

    # houses: real buildings, the largest first, each kept if its drawn size has room beside those already kept
    marks = json.loads((HERE / "landmarks.json" if name in OWN else MORE).read_text(encoding="utf-8"))[name]["places"]
    clear = [(*fr.xy(p["lon"], p["lat"]), p["size"]) for p in marks if p["size"]]
    tree, near_core = STRtree([g for g, _ in road]), prep(core)
    wet = prep(sea.buffer(7)) if not sea.is_empty else None
    railway = prep(unary_union([pairs(t) for t in tracks]).buffer(24)) if tracks else None
    houses, grid, cell = [], {}, 60
    real = []
    for r in rows("building"):
        g = r["g"]
        if "Polygon" not in g.geom_type or g.area < 25:
            continue
        p = g.centroid
        if not (0 < p.x < W and 0 < p.y < H):
            continue
        q = list(g.minimum_rotated_rectangle.exterior.coords)
        a, b = math.dist(q[0], q[1]), math.dist(q[1], q[2])
        turn = math.degrees(math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0]))
        real.append((g.area, p.x, p.y, a, b, turn, r.get("height")))
    real.sort(key=lambda t: (-min(t[0], 160) // 40, zlib.crc32(b"%d,%d" % (rnd(t[1]), rnd(t[2])))))
    for area, x, y, a, b, turn, height in real:
        old = near_core.contains(Point(x, y))
        side = c["house"] * (1 if old else 1.25)
        k = side / max(8, math.sqrt(a * b))
        a, b = (max(side * 0.72, min(side * 1.5, v * k)) if area < side * side else min(v, 130) for v in (a, b))
        turn %= 180
        if turn >= 90:
            turn -= 90
            a, b = b, a
        half = (a + b) / 4
        if wet and wet.contains(Point(x, y)) or railway and railway.contains(Point(x, y)):
            continue
        # the drawn picture is squeezed from far to near, and a tall landmark hides what is behind it; its lawn or steps lie in front
        if any(abs(x - mx) < s * 0.5 + half * 0.8 and -s * 0.42 - half < y - my < s * 0.3 + half for mx, my, s in clear):
            continue
        if any(road[i][0].distance(Point(x, y)) < road[i][1] + half * (0.62 if old else 0.8) for i in tree.query(Point(x, y).buffer(half + 14))):
            continue
        gap = 0.86 if old else 1.55
        i, j = int(x // cell), int(y // cell)
        if any(math.hypot(x - o[0], y - o[1]) < gap * (half + o[5]) for di in (-2, -1, 0, 1, 2) for dj in (-2, -1, 0, 1, 2) for o in grid.get((i + di, j + dj), ())):
            continue
        floors = rnd(height / 3.2) if height else 0
        grid.setdefault((i, j), []).append((x, y, a, b, turn, half))
        houses.append((rnd(x), rnd(y), rnd(a), rnd(b), rnd(turn), min(floors, 30), int(old)))
    houses.sort(key=lambda h: (h[1], h[0]))

    ground = Heights(folder)
    nx, ny = W // STEP + 1, H // STEP + 1
    high = [[ground.at(*reversed(fr.lonlat(i * STEP, j * STEP))) for i in range(nx)] for j in range(ny)]
    blur = lambda v: [[sum(v[min(ny - 1, max(0, j + b))][min(nx - 1, max(0, i + a))] * w for a, b, w in ((0, 0, 4), (1, 0, 2), (-1, 0, 2), (0, 1, 2), (0, -1, 2), (1, 1, 1), (-1, 1, 1), (1, -1, 1), (-1, -1, 1))) / 16
                       for i in range(nx)] for j in range(ny)]
    high = blur(high)
    out = {
        "id": name, "lat": c["lat"], "lon": c["lon"], "up": c["up"], "w": W, "h": H, "step": STEP,
        "heights": [[rnd(v) for v in row] for row in high],
        "core": flat(core.exterior.coords), "main": main, "through": through, "lanes": lane, "rail": tracks,
        "water": areas(water, 5, 500), "streams": streams, "greens": areas(greens, 6, 1500), "woods": areas(woods, 12, 5000),
        "walls": lines(walls, 5, 40), "houses": [v for h in houses for v in h],
    }
    text = json.dumps(out, separators=(",", ":"))
    file = (HERE if name in OWN else folder / "made") / f"{name}.json"
    file.parent.mkdir(exist_ok=True)
    file.write_text(text + "\n", encoding="utf-8")
    print(name, len(text) // 1024, "KB;", len(real), "buildings,", len(houses), "drawn;", {k: len(out[k]) for k in ("main", "through", "lanes", "rail", "water", "walls")},
          "heights", rnd(min(map(min, high))), rnd(max(map(max, high))))


def bundle(folder: Path):
    """The made cities by state, packed: a third of the size, and few files."""
    by = {}
    for slug, c in json.loads(MORE.read_text(encoding="utf-8")).items():
        by.setdefault(c["state"], []).append(f'"{slug}":' + (folder / "made" / f"{slug}.json").read_text(encoding="utf-8").strip())
    for old in HERE.glob("more_*.json.gz"):
        old.unlink()
    for state, cities in sorted(by.items()):
        (HERE / f"more_{state}.json.gz").write_bytes(gzip.compress(("{" + ",\n".join(cities) + "}").encode(), 9, mtime=0))
    print(sum(map(len, by.values())), "cities of", len(by), "states,", sum(f.stat().st_size for f in HERE.glob("more_*.json.gz")) // 1024, "KB")


if __name__ == "__main__":
    what, where, *names = sys.argv[1:]
    if what == "fetch":
        fetch(Path(where), names)
    elif what == "bundle":
        bundle(Path(where))
    else:
        with cf.ProcessPoolExecutor(3) as ex:
            list(ex.map(make, [Path(where)] * len(names or CITIES), names or CITIES))
