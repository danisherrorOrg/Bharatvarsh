"""One-off: India's forests, protected areas, zoos and gardens (OpenStreetMap) and where its best-known wild animals have been
seen (GBIF) → forests.csv, protected_areas.csv, zoos.csv, wildlife.csv and datasets.csv. Not part of the pipeline.

  uv run --with osmium python data/manual/nature/make_nature.py osm <india-YYMMDD.osm.pbf>
  uv run python data/manual/nature/make_nature.py gbif <cache folder>

Both need data/interim/india_boundaries.json, because "in India" means inside India's official outline (all of Jammu and
Kashmir, Ladakh with Gilgit-Baltistan and Aksai Chin, and Arunachal Pradesh), never a country tag or code.

osm: reads a Geofabrik India snapshot (https://download.geofabrik.de/asia/india/, ODbL, © OpenStreetMap contributors) with
pyosmium, a one-off tool outside the pipeline. Coordinates are whole 1/10,000 degrees (~11 m), simplified to about
SIMPLIFY_M: each ring starts with a position, then steps; rings are joined with "|" (even-odd: inner rings are holes).
* protected_areas.csv: areas tagged boundary=protected_area, boundary=national_park or leisure=nature_reserve that have
  a name and at least MIN_PA_KM2, sorted into a `kind` by DESIGNATIONS (the name, protection_title or designation tags).
  Areas whose kind is "other" (a city's nature reserve, a heritage zone) are left out.
* forests.csv: areas tagged landuse=forest or natural=wood that have a name and at least MIN_FOREST_KM2, unless the same
  outline is already a protected area. `reserved` is 1 for a Reserved, Reserve or Protected Forest (by name or tags).
* zoos.csv: tourism=zoo (with its zoo= kind: safari park, wildlife park, aviary …), botanical gardens (leisure=garden with
  garden:type=botanical, or a name saying so) and named city parks (leisure=park) of at least MIN_PARK_KM2, at a point
  inside each (an area's middle), with its area where it is mapped as one.

gbif: for each animal of SPECIES, every GBIF occurrence (https://www.gbif.org/developer/occurrence) since FROM_YEAR inside
India's official outline that is an observation (not a museum specimen, a fossil or a zoo animal), placed to within
MAX_UNCERTAINTY_M where the record says, and licensed CC0 1.0 or CC BY 4.0 (records under CC BY-NC are left out, so
the file can be handed on). wildlife.csv: one row per species, place (rounded to 0.01°) and dataset, with the number of
records and the newest year. datasets.csv: the GBIF datasets they come from, for the credit CC BY asks for.
The answers are saved in the cache folder and read from there when present.
"""

from __future__ import annotations

import collections
import csv
import gzip
import json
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

AGENT = {"User-Agent": "open-data-pipeline/0.1"}
WINDOW = (66.0, 5.0, 99.0, 38.0)  # lon0, lat0, lon1, lat1: India's official outline lies inside

# ------------------------------------------------------------------ GBIF

GBIF = "https://api.gbif.org/v1"
FROM_YEAR = 2000
MAX_UNCERTAINTY_M = 10_000
LICENCES = ("CC0_1_0", "CC_BY_4_0")
BASIS = ("HUMAN_OBSERVATION", "MACHINE_OBSERVATION", "OBSERVATION", "OCCURRENCE")
# id → (English name, scientific name as GBIF's backbone has it, a sign to draw it with). The order is the order of
# importance on the map: a protected area shows the first animals of this list that have been seen in it.
SPECIES = {
    "tiger": ("Tiger", "Panthera tigris", "🐅"),
    "lion": ("Asiatic lion", "Panthera leo", "🦁"),
    "rhino": ("Indian rhinoceros", "Rhinoceros unicornis", "🦏"),
    "elephant": ("Asian elephant", "Elephas maximus", "🐘"),
    "snow_leopard": ("Snow leopard", "Panthera uncia", "🐆"),
    "red_panda": ("Red panda", "Ailurus fulgens", "🐾"),
    "wild_ass": ("Indian wild ass", "Equus hemionus", "🫏"),
    "hangul": ("Kashmir stag (hangul)", "Cervus hanglu", "🦌"),
    "nilgiri_tahr": ("Nilgiri tahr", "Nilgiritragus hylocrius", "🐐"),
    "lion_tailed_macaque": ("Lion-tailed macaque", "Macaca silenus", "🐒"),
    "hoolock": ("Western hoolock gibbon", "Hoolock hoolock", "🐒"),
    "clouded_leopard": ("Clouded leopard", "Neofelis nebulosa", "🐆"),
    "wild_buffalo": ("Wild water buffalo", "Bubalus arnee", "🐃"),
    "barasingha": ("Swamp deer (barasingha)", "Rucervus duvaucelii", "🦌"),
    "gharial": ("Gharial", "Gavialis gangeticus", "🐊"),
    "dolphin": ("Ganges river dolphin", "Platanista gangetica", "🐬"),
    "bustard": ("Great Indian bustard", "Ardeotis nigriceps", "🐦"),
    "leopard": ("Leopard", "Panthera pardus", "🐆"),
    "sloth_bear": ("Sloth bear", "Melursus ursinus", "🐻"),
    "dhole": ("Dhole (Indian wild dog)", "Cuon alpinus", "🐺"),
    "gaur": ("Gaur (Indian bison)", "Bos gaurus", "🐃"),
    "blackbuck": ("Blackbuck", "Antilope cervicapra", "🦌"),
    "king_cobra": ("King cobra", "Ophiophagus hannah", "🐍"),
}


def get_json(url: str, cache: Path | None = None):
    if cache and cache.exists():
        return json.loads(cache.read_text(encoding="utf-8"))
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers={**AGENT, "Accept-Encoding": "gzip"})
            with urllib.request.urlopen(req, timeout=120) as f:
                body = f.read()
                if f.headers.get("Content-Encoding") == "gzip":
                    body = gzip.decompress(body)
            data = json.loads(body.decode("utf-8"))
            if cache:
                cache.write_text(json.dumps(data), encoding="utf-8")
            time.sleep(0.3)
            return data
        except OSError:
            if attempt == 4:
                raise
            time.sleep(5 * (attempt + 1))


def taxon_key(scientific: str, cache: Path) -> int:
    m = get_json(f"{GBIF}/species/match?" + urllib.parse.urlencode({"name": scientific, "strict": "true"}),
                 cache / f"match-{scientific.replace(' ', '_')}.json")
    if m.get("matchType") != "EXACT" or m.get("rank") != "SPECIES":
        raise ValueError(f"GBIF does not know {scientific!r} as a species: {m.get('matchType')} {m.get('rank')}")
    return m["usageKey"]


def occurrences(key: int, cache: Path) -> list[dict]:
    query = [("taxonKey", key), ("decimalLongitude", f"{WINDOW[0]},{WINDOW[2]}"), ("decimalLatitude", f"{WINDOW[1]},{WINDOW[3]}"),
             ("hasCoordinate", "true"), ("hasGeospatialIssue", "false"), ("occurrenceStatus", "PRESENT"),
             ("year", f"{FROM_YEAR},2100"), *[("license", x) for x in LICENCES], *[("basisOfRecord", b) for b in BASIS]]
    out, offset = [], 0
    while True:
        page = get_json(f"{GBIF}/occurrence/search?" + urllib.parse.urlencode(query + [("limit", 300), ("offset", offset)]),
                        cache / f"occ-{key}-{offset:06d}.json")
        for r in page["results"]:
            out.append({k: r.get(k) for k in ("decimalLongitude", "decimalLatitude", "year", "datasetKey", "license",
                                              "coordinateUncertaintyInMeters", "establishmentMeans", "degreeOfEstablishment")})
        offset += 300
        if page["endOfRecords"] or offset >= 100_000:
            return out


def licence_name(url: str) -> str:
    """GBIF's licence URL → "CC0 1.0", "CC BY 4.0" or "CC BY-NC 4.0"."""
    if "publicdomain/zero" in url:
        return "CC0 1.0"
    m = re.search(r"licenses/([a-z-]+)/(\d\.\d)", url)
    return f"CC {m[1].upper()} {m[2]}" if m else url


def gbif(cache: Path) -> None:
    cache.mkdir(parents=True, exist_ok=True)
    shapes = [Shape(s["rings"]) for s in load_interim("india_boundaries")["states"]]
    rows: dict[tuple, list] = {}
    used: collections.Counter = collections.Counter()
    licences: dict[str, set] = collections.defaultdict(set)  # of the records used (a dataset's own may be stricter)
    for sid, (name, scientific, _) in SPECIES.items():
        recs = occurrences(taxon_key(scientific, cache), cache)
        kept = 0
        for r in recs:
            lon, lat, unc = r["decimalLongitude"], r["decimalLatitude"], r["coordinateUncertaintyInMeters"]
            if unc is not None and unc > MAX_UNCERTAINTY_M:
                continue
            if (r["establishmentMeans"] or "").lower() in ("managed", "introduced") or \
                    (r["degreeOfEstablishment"] or "").lower() in ("captive", "cultivated", "released"):
                continue  # a zoo or a park's breeding centre
            if not any(s.contains(lon, lat) for s in shapes):
                continue
            k = (sid, round(lon, 2), round(lat, 2), r["datasetKey"])
            row = rows.setdefault(k, [0, 0])
            row[0] += 1
            row[1] = max(row[1], r["year"] or 0)
            used[r["datasetKey"]] += 1
            licences[r["datasetKey"]].add(licence_name(r["license"] or ""))
            kept += 1
        print(f"{name}: {len(recs)} records, {kept} kept", flush=True)
    with open(HERE / "wildlife.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["species", "lon", "lat", "dataset", "records", "last_year"])
        for (sid, lon, lat, ds), (n, year) in sorted(rows.items(), key=lambda kv: (list(SPECIES).index(kv[0][0]), kv[0][1:])):
            w.writerow([sid, f"{lon:.2f}", f"{lat:.2f}", ds, n, year])
    with open(HERE / "datasets.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["dataset", "title", "publisher", "license", "records"])  # license: of the records used
        for ds, n in used.most_common():
            d = get_json(f"{GBIF}/dataset/{ds}", cache / f"dataset-{ds}.json")
            org = get_json(f"{GBIF}/organization/{d['publishingOrganizationKey']}",
                           cache / f"org-{d['publishingOrganizationKey']}.json")
            w.writerow([ds, " ".join(d.get("title", "").split()), " ".join(org.get("title", "").split()),
                        " and ".join(sorted(licences[ds])), n])
    print(f"→ wildlife.csv: {len(rows)} rows; datasets.csv: {len(used)} datasets")


# ------------------------------------------------------------------ OpenStreetMap

SIMPLIFY_M = 60
MIN_PA_KM2 = 1.0
MIN_FOREST_KM2 = 2.0
MIN_PARK_KM2 = 0.05  # 5 hectares
MIN_PLACE_KM2 = 0.005  # a zoo or garden mapped as an area smaller than half a hectare is an enclosure or a bed
PA_TAGS = [("boundary", "protected_area"), ("boundary", "national_park"), ("leisure", "nature_reserve")]
FOREST_TAGS = [("landuse", "forest"), ("natural", "wood")]
PLACE_TAGS = [("tourism", "zoo"), ("leisure", "garden"), ("leisure", "park")]
# The first that matches the name, protection_title or designation gives the kind (case does not matter).
DESIGNATIONS = [
    ("tiger_reserve", r"tiger reserve"),
    ("biosphere_reserve", r"biosphere"),
    ("elephant_reserve", r"elephant reserve"),
    ("national_park", r"national ?park|\bn\.? ?p\b"),
    ("wildlife_sanctuary", r"sanctuary|\bw\.? ?l\.? ?s\b|wild ?life reserve|game reserve"),
    ("conservation_reserve", r"conservation reserve"),
    ("community_reserve", r"community reserve"),
    ("reserved_forest", r"reserved? forest|protected forest|\br\.? ?f\b|\bp\.? ?f\b|forest block"),
]
# protect_class, where the name says nothing: 2 is used for national parks and 4 for sanctuaries in India
# (https://wiki.openstreetmap.org/wiki/Key:protect_class).
PROTECT_CLASS = {"2": "national_park", "4": "wildlife_sanctuary"}
# Not a protected area itself: an eco-sensitive zone around one, a buffer or core zone (the reserve is mapped on its
# own), or one only proposed.
NOT_AN_AREA = re.compile(r"\besz\b|eco[- ]?sensitive|proposed|buffer|\bcore (zone|area)\b", re.I)
RESERVED = re.compile(r"reserved? forest|protected forest|\br\.? ?f\.?$|\bp\.? ?f\.?$|forest block", re.I)


def english(tags) -> str | None:
    """The name to show: OpenStreetMap's name if it is in Latin letters, else its English name."""
    name, en = (tags.get("name") or "").strip(), (tags.get("name:en") or "").strip()
    if name and all(ord(c) < 0x250 for c in name):
        return re.sub(r"Nationalpark\b", "National Park", " ".join(name.split()))  # "Kanha Nationalpark"
    return " ".join(en.split()) or None


def kind_of(tags) -> str:
    text = " ".join(tags.get(k) or "" for k in ("name", "name:en", "protection_title", "designation")).lower()
    if NOT_AN_AREA.search(text):
        return "none"
    kind = next((k for k, rx in DESIGNATIONS if re.search(rx, text)), "other")
    return PROTECT_CLASS.get(tags.get("protect_class") or "", kind) if kind == "other" else kind


def bbox(rings) -> tuple[float, float, float, float]:
    xs, ys = [x for r in rings for x, _ in r], [y for r in rings for _, y in r]
    return min(xs), min(ys), max(xs), max(ys)


def merged(items: list[dict], key) -> list[dict]:
    """One row per place: items of one name (and kind) within 0.3° of each other are its parts, and their rings are
    joined; one whose box mostly covers a kept one's is the same outline mapped twice (a way and a relation), and goes."""
    out: list[dict] = []
    for it in sorted(items, key=lambda it: -it["km2"]):  # largest first: it keeps its id
        b = bbox(it["rings"])
        for o in out:
            if key(o) != key(it):
                continue
            ob = o["box"]
            if b[0] > ob[2] + 0.3 or ob[0] > b[2] + 0.3 or b[1] > ob[3] + 0.3 or ob[1] > b[3] + 0.3:
                continue
            ix = max(0.0, min(b[2], ob[2]) - max(b[0], ob[0])) * max(0.0, min(b[3], ob[3]) - max(b[1], ob[1]))
            if ix >= 0.5 * (b[2] - b[0]) * (b[3] - b[1]):
                break  # the same outline again
            o["rings"] += it["rings"]
            o["km2"] += it["km2"]
            o["box"] = (min(b[0], ob[0]), min(b[1], ob[1]), max(b[2], ob[2]), max(b[3], ob[3]))
            break
        else:
            out.append({**it, "box": b})
    return out


def simplify(pts: list[tuple[float, float]], tol: float) -> list[tuple[float, float]]:
    """Douglas-Peucker on (lon, lat) with lon scaled by cos(lat); tol in degrees of latitude."""
    if len(pts) < 4:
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


def ring_km2(ring) -> float:
    c = 111.32 * math.cos(math.radians(ring[0][1]))
    s = sum((ax * c) * (by * 110.57) - (bx * c) * (ay * 110.57) for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]))
    return abs(s) / 2


def coded(ring) -> str:
    out, px, py = [], 0, 0
    for lon, lat in ring:
        x, y = round(lon * 1e4), round(lat * 1e4)
        if out and (x, y) == (px, py):
            continue
        out += [x - px, y - py]
        px, py = x, y
    return " ".join(map(str, out))


def osm(pbf: Path) -> None:
    import osmium  # one-off tool: uv run --with osmium

    from osmium.filter import IdFilter, TagFilter

    work = pbf.parent / "nature-work"
    work.mkdir(exist_ok=True)
    small = work / "small.osm.pbf"
    tags = PA_TAGS + FOREST_TAGS + PLACE_TAGS
    if not small.exists():
        # 1. Relations with the tags, and the ways they are made of.
        rels, members = work / "rels.osm.pbf", set()
        with osmium.SimpleWriter(str(rels), overwrite=True) as w:
            for r in osmium.FileProcessor(str(pbf), osmium.osm.RELATION).with_filter(TagFilter(*tags)):
                if r.tags.get("type") in ("multipolygon", "boundary") and english(r.tags):
                    w.add_relation(r)
                    members |= {m.ref for m in r.members if m.type == "w"}
        print(f"relations done; {len(members)} member ways", flush=True)
        # 2. Ways with the tags (closed, named) and the member ways; the nodes they need.
        ways, nodes, seen = work / "ways.osm.pbf", set(), set()
        with osmium.SimpleWriter(str(ways), overwrite=True) as w:
            for f in (TagFilter(*tags), IdFilter(members)):
                for way in osmium.FileProcessor(str(pbf), osmium.osm.WAY).with_filter(f):
                    if way.id in seen or (way.id not in members and not (way.is_closed() and english(way.tags))):
                        continue
                    seen.add(way.id)
                    w.add_way(way)
                    nodes.update(n.ref for n in way.nodes)
        print(f"ways done: {len(seen)} ways, {len(nodes)} nodes", flush=True)
        # 3. Those nodes and the tagged points, then the ways and relations, into one small file, each in id order (as the
        # area builder needs).
        from osmium.osm.mutable import Node, Relation, Way

        keep = {}
        for f in (IdFilter(nodes), TagFilter(*PLACE_TAGS)):
            for n in osmium.FileProcessor(str(pbf), osmium.osm.NODE).with_filter(f):
                keep[n.id] = Node(id=n.id, location=(n.location.lon, n.location.lat), tags=dict(n.tags))
        way_list = sorted(((w.id, Way(id=w.id, nodes=[n.ref for n in w.nodes], tags=dict(w.tags)))
                           for w in osmium.FileProcessor(str(ways), osmium.osm.WAY)), key=lambda p: p[0])
        rel_list = sorted(((r.id, Relation(id=r.id, members=[(m.type, m.ref, m.role) for m in r.members], tags=dict(r.tags)))
                           for r in osmium.FileProcessor(str(rels), osmium.osm.RELATION)), key=lambda p: p[0])
        with osmium.SimpleWriter(str(small), overwrite=True) as w:
            for k in sorted(keep):
                w.add_node(keep[k])
            for _, way in way_list:
                w.add_way(way)
            for _, r in rel_list:
                w.add_relation(r)
        print("small file done", flush=True)

    states = [Shape(s["rings"]) for s in load_interim("india_boundaries")["states"]]
    memo: dict[tuple, bool] = {}

    def in_india(lon: float, lat: float) -> bool:
        k = (round(lon, 2), round(lat, 2))
        if k not in memo:
            memo[k] = any(s.contains(lon, lat) for s in states)
        return memo[k]

    def mostly_in_india(rings) -> bool:
        pts = [p for r in rings for p in r[:: max(1, len(r) // 40)]]
        return sum(in_india(*p) for p in pts) * 2 >= len(pts)

    tol = SIMPLIFY_M / 110_570
    pas, forests, places = [], [], []
    for o in osmium.FileProcessor(str(small)).with_areas():
        t = o.tags
        if o.is_node():
            if t.get("tourism") == "zoo" or t.get("leisure") == "garden":
                lon, lat = o.location.lon, o.location.lat
                places.append({"t": dict(t), "id": f"n{o.id}", "lon": lon, "lat": lat, "km2": None})
            continue
        if not o.is_area():
            continue
        name = english(t)
        if not name:
            continue
        open_ring = lambda ring: [(n.lon, n.lat) for n in ring][:-1]  # noqa: E731  (OSM rings repeat the first node)
        outers, inners = [], []
        for outer in o.outer_rings():
            outers.append(open_ring(outer))
            inners += [open_ring(inner) for inner in o.inner_rings(outer)]
        rings = [r for r in outers + inners if len(r) >= 3]
        if not rings:
            continue
        km2 = sum(ring_km2(r) for r in outers if len(r) >= 3) - sum(ring_km2(r) for r in inners if len(r) >= 3)
        oid = f"{'w' if o.from_way() else 'r'}{o.orig_id()}"
        is_pa = any(t.get(k) == v for k, v in PA_TAGS)
        is_forest = any(t.get(k) == v for k, v in FOREST_TAGS)
        kind = kind_of(t)
        item = {"id": oid, "name": name, "wikidata": t.get("wikidata") or "", "km2": km2, "rings": rings, "t": dict(t)}
        if kind == "none":
            continue
        if is_pa and kind not in ("other", "reserved_forest") and km2 >= MIN_PA_KM2:
            pas.append({**item, "kind": kind})
        elif kind in ("other", "reserved_forest") and (is_forest or (is_pa and kind == "reserved_forest")) and km2 >= MIN_FOREST_KM2:
            forests.append({**item, "reserved": 1 if (kind == "reserved_forest" or RESERVED.search(name)) else 0})
        elif t.get("tourism") == "zoo" or (t.get("leisure") == "garden") or (t.get("leisure") == "park" and km2 >= MIN_PARK_KM2):
            places.append({**item, "lon": None, "lat": None})
    print(f"{len(pas)} protected areas, {len(forests)} forests, {len(places)} zoos, gardens and parks before the outline", flush=True)

    def write(name: str, cols: list[str], items: list[dict], row) -> None:
        with open(HERE / name, "w", encoding="utf-8", newline="") as f:
            w = csv.writer(f, lineterminator="\n")
            w.writerow(cols)
            for it in items:
                w.writerow(row(it))
        print(f"→ {name}: {len(items)}", flush=True)

    def shape(it) -> str:
        rings = [simplify(r + r[:1], tol)[:-1] for r in it["rings"]]
        return "|".join(coded(r) for r in rings if len(r) >= 3)

    pas = merged([p for p in pas if mostly_in_india(p["rings"])], lambda p: (p["name"].lower(), p["kind"]))
    pas.sort(key=lambda p: (-p["km2"], p["id"]))
    write("protected_areas.csv", ["id", "name", "kind", "designation", "wikidata", "area_km2", "rings"], pas,
          lambda p: [p["id"], p["name"], p["kind"], p["t"].get("protection_title") or p["t"].get("designation") or "",
                     p["wikidata"], round(p["km2"], 2), shape(p)])
    forests = merged([f for f in forests if mostly_in_india(f["rings"])], lambda f: f["name"].lower())
    forests.sort(key=lambda f: (-f["km2"], f["id"]))
    write("forests.csv", ["id", "name", "reserved", "wikidata", "area_km2", "rings"], forests,
          lambda f: [f["id"], f["name"], f["reserved"], f["wikidata"], round(f["km2"], 2), shape(f)])

    out = []
    for p in places:
        t = p["t"]
        name = english(t)
        if not name:
            continue
        if t.get("zoo") == "enclosure" or (p["km2"] is not None and p["km2"] < MIN_PLACE_KM2):
            continue
        if t.get("tourism") == "zoo":
            kind = "safari" if t.get("zoo") == "safari_park" or "safari" in name.lower() else "zoo"
        elif t.get("leisure") == "garden":
            if t.get("garden:type") != "botanical" and "botanic" not in name.lower():
                continue
            kind = "botanical_garden"
        else:
            kind = "park"
        if p["lon"] is None:
            rings = p["rings"]
            outer = max(rings, key=len)
            lon, lat = sum(x for x, _ in outer) / len(outer), sum(y for _, y in outer) / len(outer)
        else:
            lon, lat = p["lon"], p["lat"]
        if not in_india(lon, lat):
            continue
        out.append({"id": p["id"], "name": name, "kind": kind, "zoo": t.get("zoo") or "", "wikidata": t.get("wikidata") or "",
                    "km2": p["km2"], "lon": lon, "lat": lat})
    # A point inside, or close to, an area of the same kind and name is the same place.
    kept = []
    for p in sorted(out, key=lambda p: (p["km2"] is None, -(p["km2"] or 0), p["id"])):
        if any(q["kind"] == p["kind"] and q["name"].lower() == p["name"].lower()
               and abs(q["lon"] - p["lon"]) < 0.02 and abs(q["lat"] - p["lat"]) < 0.02 for q in kept):
            continue
        kept.append(p)
    write("zoos.csv", ["id", "name", "kind", "zoo", "wikidata", "area_km2", "lon", "lat"], kept,
          lambda p: [p["id"], p["name"], p["kind"], p["zoo"], p["wikidata"], "" if p["km2"] is None else round(p["km2"], 3),
                     f"{p['lon']:.5f}", f"{p['lat']:.5f}"])


if __name__ == "__main__":
    what, arg = sys.argv[1], Path(sys.argv[2])
    if what == "gbif":
        gbif(arg)
    elif what == "osm":
        osm(arg)
    else:
        raise SystemExit(__doc__)
