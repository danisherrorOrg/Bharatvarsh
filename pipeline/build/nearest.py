"""How far the nearest hospital, railway station, airport and seaport are, by hex and by district → nearest.json.

Straight lines on the globe (haversine), not ways by road. A hex's figure is measured from its centre. A district's is the mean
over its land, sampled every STEP_KM within its own outline (closer in a small one), and the place it names is the one that is
nearest for most of those points. The browser (web/js/nearest.js) adds the lenses and the districts' columns; without
the file the map simply has none.

Only places in India count: in a border district a foreign airport can be nearer. Gilgit-Baltistan and Pakistan-occupied Kashmir
are null, as in every other lens: the lists do not cover them.
"""

from __future__ import annotations

import json
import math
import re
from collections import Counter, defaultdict
from pathlib import Path

from ..core.geo import R_EARTH_KM, MapProjection, Shape
from ..core.hexgrid import HexGrid
from ..core.paths import WEB_DATA
from ..core.store import load_interim, load_interim_payload, write_web

REQUIRES = ["india_boundaries", "wikidata_all_stations", "flight_airports", "more_seaports", "osm_hospitals", "world.json", "counties.json", "transport.json", "infrastructure.json"]
PRODUCES = ["nearest.json"]

STEP_KM = 6.0
MIN_POINTS = 60  # a district with fewer sample points is sampled closer
GROUP = {"id": "distance", "name": "Distance", "icon": "t-station"}

# Ports of transport.json that are left out: planned or still being built, not for ships, or on a river.
NOT_SEAPORTS = {
    "Tajpur Port": "https://www.indiatvnews.com/west-bengal/news-will-rs-25000-crore-tajpur-port-project-become-reality-bjps-rise-to-power-in-bengal-revives-hopes-2026-05-06-1040103",
    "Dadanpatrabar Port": "https://www.theweek.in/news/maritime/2026/12/03/dadanpatrabhar-deep-sea-port-2030-bengal.html",
    "Ramayapatnam Port": "https://www.deccanchronicle.com/amp/southern-states/andhra-pradesh/ramayapatnam-port-805-complete-to-be-operational-by-year-end-centre-1972824",
    "Machilipatnam Port": "https://www.deccanchronicle.com/amp/southern-states/andhra-pradesh/machilipatnam-port-to-be-operational-with-four-berths-by-march-2027-1978938",
    "Masulipatinam Port": "the same port, by its old name",
    "Nakkapalli Port": "https://indiaseatradenews.com/andhra-pradesh-cabinet-approves-captive-port-for-arcelormittal-nippons-steel-plant-in-anakapalli-district/",
    "Rewas Port": "https://gem.wiki/Rewas_Port",
    "Kirtania port": "https://dredgewire.com/nmdc-dredging-marine-set-to-rescue-tata-steels-stalled-subarnarekha-port-project",
    "Cleveland Bunder": "a jetty", "Port Anson": "a bay", "Pandu Port": "on the Brahmaputra", "Kottayam Port": "on a backwater",
}

LINE = "A straight line; the way by road is longer, in the hills much longer."
NO_LAND = (" Gilgit-Baltistan and Pakistan-occupied Kashmir have no data: the lists do not cover them. Only places in India are counted, "
           "not those across a border.")
HEX = " Each hex shows the distance from its centre."
COLOURS = " Colours run from 0 to the 98th percentile of hexes; longer distances are drawn at the end colour."
LOG = " Most places are close, so each step of the colours stands for a longer and longer stretch."
DISTRICT = " The mean over the district's land, in a straight line; only places in India are counted."
KINDS = [
    {"id": "near_hospital", "noun": "hospital", "name": "Nearest hospital", "icon": "l-births", "emoji": "🏥", "log": True,
     "source": "osm_hospitals", "ramp": ["#fdeee9", "#f5c3b5", "#e58f83", "#c2595f", "#8a3049", "#481a33"],
     "note": LINE + " The list is not complete: most of all in Arunachal Pradesh, Bihar, Tripura and Ladakh the real distance can be shorter.",
     "description": "Distance to the nearest hospital, private or public, of 42,831: those in OpenStreetMap (October 2026), Community Health Centres included, and eight on the islands that it lacks. "
     "Primary health centres, clinics, and hospitals for eyes, teeth or skin only or for another system of medicine are left out. "
     "It does not say which treatments a hospital offers, or whether it is open at night."},
    {"id": "near_station", "noun": "station", "name": "Nearest railway station", "icon": "t-station", "emoji": "🚉", "log": True,
     "source": "wikidata_all_stations", "ramp": ["#eef6e6", "#b9d9b0", "#77b08c", "#3f8275", "#22535a", "#14283a"],
     "note": LINE + " Small halts count too, and not every train stops there.",
     "description": "Distance to the nearest railway station, of the 9,432 in Wikidata with an Indian Railways code, small halts included. "
     "The Andaman and Nicobar Islands and Lakshadweep have no railway: there it is the distance over the sea to the mainland."},
    {"id": "near_airport", "noun": "airport", "name": "Nearest airport", "icon": "t-airport", "emoji": "✈️",
     "source": "flight_airports", "ramp": ["#eef3fb", "#b9cdea", "#7f9fd3", "#5270b3", "#37468a", "#1f2350"],
     "note": LINE + " Small airports count too, though some have only a few flights a week.",
     "description": "Distance to the nearest airport with passenger flights: those with 1,000 passengers or more in the Airports Authority of "
     "India's table for 2024–25 that still have flights, and the seven opened since (up to December 2026)."},
    {"id": "near_port", "noun": "port", "name": "Nearest seaport", "icon": "t-port", "emoji": "⚓",
     "source": "osm_transport", "ramp": ["#e6f5f5", "#a9d8d8", "#62aeb4", "#35808f", "#235265", "#142a3c"],
     "note": LINE + " Small ports count too, and a few may still be planned.",
     "description": "Distance to the nearest seaport: the Major Ports, the smaller ones named as ports in OpenStreetMap, and four it "
     "lacks (Mundra, Kattupalli, Sri Vijaya Puram and Kavaratti). Fishing harbours, river ports and ports known to be still under "
     "construction are left out."},
]


def km(a: tuple[float, float], b: tuple[float, float]) -> float:
    """Great-circle distance between two (lon, lat)."""
    (l1, p1), (l2, p2) = ((math.radians(lon), math.radians(lat)) for lon, lat in (a, b))
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin((l2 - l1) / 2) ** 2
    return 2 * R_EARTH_KM * math.asin(math.sqrt(h))


class Nearest:
    """The nearest of some places ({lon, lat, place}) to a point: looked for on the map in squares, measured on the globe."""

    def __init__(self, places: list[dict], proj: MapProjection):
        if not places:
            raise ValueError("no places to measure to")
        self.proj, self.places = proj, places
        self.at = [proj(p["lon"], p["lat"]) for p in places]
        w = max(x for x, _ in self.at) - min(x for x, _ in self.at)
        h = max(y for _, y in self.at) - min(y for _, y in self.at)
        self.cell = max(10.0, math.sqrt(max(w, 1) * max(h, 1) / len(places)))
        self.squares = defaultdict(list)
        for k, (x, y) in enumerate(self.at):
            self.squares[int(x // self.cell), int(y // self.cell)].append(k)
        keys = list(self.squares)
        self.reach = (min(k[0] for k in keys), max(k[0] for k in keys), min(k[1] for k in keys), max(k[1] for k in keys))

    def __call__(self, x: float, y: float) -> tuple[float, int]:
        """(km, index of the place)."""
        gx, gy = int(x // self.cell), int(y // self.cell)
        best, hit, ring = math.inf, -1, 0
        x0, x1, y0, y1 = self.reach
        last = max(abs(gx - x0), abs(gx - x1), abs(gy - y0), abs(gy - y1))
        while ring <= last and (ring - 1) * self.cell <= best:
            edge = [(gx + i, gy + j) for i in range(-ring, ring + 1) for j in ((-ring, ring) if abs(i) < ring else range(-ring, ring + 1))]
            for sq in edge:
                for k in self.squares.get(sq, ()):
                    d = math.hypot(self.at[k][0] - x, self.at[k][1] - y)
                    if d < best:
                        best, hit = d, k
            ring += 1
        return km(self.proj.inverse(x, y), (self.places[hit]["lon"], self.places[hit]["lat"])), hit


def sample(shape: Shape, step: float = STEP_KM) -> list[tuple[float, float]]:
    """Points on a square lattice inside a shape, closer where it is small; never none."""
    x0, y0, x1, y1 = shape.bbox
    for _ in range(6):
        pts = [(x, y) for i in range(int((x1 - x0) / step) + 1) for j in range(int((y1 - y0) / step) + 1)
               if shape.contains(x := x0 + (i + 0.5) * step, y := y0 + (j + 0.5) * step)]
        if len(pts) >= MIN_POINTS:
            return pts
        step /= 2
    return pts or [((x0 + x1) / 2, (y0 + y1) / 2)]


def rounded(v: float) -> float:
    """One decimal under 10 km, whole km from there; never 0, which a scale of logarithms cannot show."""
    return max(0.1, round(v, 1)) if v < 9.95 else round(v)


TOWN = {"V. O. Chidambaranar Port (Thoothukudi)": "Thoothukudi", "Deendayal Port (Kandla)": "Kandla", "Port Pipavav": "Pipavav",
        "Jawaharlal Nehru Port (Nhava Sheva)": "Nhava Sheva"}


def short(name: str) -> str:
    """The town of a port, for a card: "Kolkata" for "Kolkata Dock System (Syama Prasad Mookerjee Port)"."""
    s = TOWN.get(name) or re.sub(r"\s*\(.*", "", name)
    s = re.sub(r"^Port of |\s+(International Seaport|Seaport|Port Authority|Port|Dock System|Dock Complex)$", "", s, flags=re.I)
    return s.title() if s.isupper() else s


def places(proj: MapProjection) -> dict[str, list[dict]]:
    """{kind: [{lon, lat, place}]}."""
    infra = json.loads((WEB_DATA / "infrastructure.json").read_text())
    harbours = json.loads((WEB_DATA / "transport.json").read_text())["harbours"]
    ports = [*infra["ports"], *(h for h in harbours if h["kind"] == "port" and h["name"] not in NOT_SEAPORTS)]

    def port(p):
        lon, lat = proj.inverse(p["x"], p["y"])
        return {"lon": lon, "lat": lat, "place": short(p["name"])}

    return {"near_hospital": load_interim("osm_hospitals")["hospitals"],
            "near_station": [{**s, "place": s["name"]} for s in load_interim("wikidata_all_stations")["stations"]],
            "near_airport": load_interim("flight_airports")["airports"],
            "near_port": [*(port(p) for p in ports), *load_interim("more_seaports")["ports"]]}


def build() -> None:
    world = json.loads((WEB_DATA / "world.json").read_text())
    counties = json.loads((WEB_DATA / "counties.json").read_text())
    proj = MapProjection(*(world["projection"][k] for k in ("min_x", "max_y", "margin")))
    grid = HexGrid(**world["grid"])
    at = {c: counties["columns"].index(c) for c in ("code", "population")}
    codes, known = [r[at["code"]] for r in counties["rows"]], [r[at["population"]] is not None for r in counties["rows"]]
    if codes != [c["code"] for c in world["counties"]]:
        raise ValueError("counties.json rows are not in world.json county order: rebuild counties")
    shapes = {d["code"]: Shape([[proj(lon, lat) for lon, lat in r] for r in d["rings"]]) for d in load_interim("india_boundaries")["districts"]}
    points = [sample(shapes[c]) if ok else None for c, ok in zip(codes, known)]
    hexes = [i for i, o in enumerate(world["owner"]) if o >= 0 and (world["county"][i] < 0 or known[world["county"][i]])]

    lenses, columns, fields, cols, counts = [], [], [], [], {}
    for kind in KINDS:
        found = places(proj)[kind["id"]]
        near = Nearest(found, proj)
        counts[kind["id"]] = len(found)
        values = [None] * grid.size
        for i in hexes:
            values[i] = rounded(near(*grid.center(*grid.col_row(i)))[0])
        mean, most = [], []
        for pts in points:
            got = [near(x, y) for x, y in pts] if pts else []
            mean.append(rounded(sum(d for d, _ in got) / len(got)) if got else None)
            most.append(found[Counter(k for _, k in got).most_common(1)[0][0]].get("place") if got else None)
        order = sorted(v for v in values if v is not None)
        top = order[int(0.98 * (len(order) - 1))]
        low = rounded(order[int(0.02 * (len(order) - 1))]) if kind.get("log") else 0
        unit = 10 ** math.floor(math.log10(max(top, 1)))
        lenses.append({"id": kind["id"], "group": GROUP["id"], "name": kind["name"], "icon": kind["icon"], "emoji": kind["emoji"], "unit": "km",
                       "format": "float", "scale": "log" if kind.get("log") else "linear", "higher_is": "neutral", "ramp": kind["ramp"], "source": kind["source"], "note": kind["note"],
                       "description": kind["description"] + HEX + NO_LAND + (LOG if kind.get("log") else COLOURS), "domain": [low, math.ceil(top / unit * 2) * unit / 2], "values": values})
        columns.append(kind["id"])
        fields.append({"key": kind["id"], "label": kind["name"], "format": "float", "unit": "km", "higher_is": "neutral", "source": kind["source"],
                       "description": kind["description"] + DISTRICT})
        cols.append(mean)
        if kind["noun"] not in ("hospital", "station"):  # every district has many of them; only the airport and the port have a name worth saying
            columns.append(f"{kind['id']}_name")
            fields.append({"key": f"{kind['id']}_name", "label": f"{kind['name']}: which", "format": "text", "unit": None, "higher_is": "neutral",
                           "source": kind["source"], "description": "The one that is nearest for most of the district's land."})
            cols.append(most)
        print(f"    {kind['noun']}: {len(found)} places; median hex {order[len(order) // 2]} km, furthest {order[-1]} km")
    vintage = {s: load_interim_payload(s)["vintage"] for s in ("osm_hospitals", "wikidata_all_stations", "flight_airports")}
    write_web("nearest.json", {"version": 1, "vintage": vintage, "sources": ["osm_hospitals", "wikidata_all_stations", "flight_airports", "osm_transport", "mopsw_ports", "more_seaports"],
                               "counts": counts, "group": GROUP, "lenses": lenses, "columns": columns, "fields": fields,
                               "rows": [list(r) for r in zip(*cols)]}, ascii=False)


def check(web_dir) -> list[tuple[str, str]]:
    path = Path(web_dir) / "nearest.json"
    if not path.exists():
        return [("NOTE", "nearest.json missing; no distances on the map")]
    d = json.loads(path.read_text(encoding="utf-8"))
    world, counties = (json.loads((Path(web_dir) / f"{n}.json").read_text()) for n in ("world", "counties"))
    bad, ids = [], [k["id"] for k in KINDS]
    if [l["id"] for l in d["lenses"]] != ids or any(l["group"] != d["group"]["id"] or not l["note"] or not l["source"] for l in d["lenses"]):
        bad.append("the lenses")
    pop = counties["columns"].index("population")
    for l in d["lenses"]:
        empty = [o >= 0 and (k < 0 or counties["rows"][k][pop] is not None) for o, k in zip(world["owner"], world["county"])]
        if len(l["values"]) != len(empty) or any((v is not None) != e or v is not None and not 0 <= v < 2500 for v, e in zip(l["values"], empty)):
            bad.append(l["id"])
    if len(d["rows"]) != len(counties["rows"]) or [f["key"] for f in d["fields"]] != d["columns"]:
        bad.append("the districts' columns")
    for r, c in zip(d["rows"], counties["rows"]):
        if len(r) != len(d["columns"]) or len({v is None for v in r} | {c[pop] is None}) > 1:
            bad.append(c[0])
    return [("FAIL", f"nearest.json: wrong {bad[:5]}") if bad else ("PASS", f"nearest.json: {len(d['lenses'])} distances, {sum(r[0] is not None for r in d['rows'])} districts")]
