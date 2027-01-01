"""true_size.json: the outlines of India, its states and the countries of the world, each drawn equal-area around its own middle, so that
one can be laid over another at its true size (web/js/ext/trueSize/).

India and its states are the lines of outlines.json, India's official boundary. The countries are Natural Earth's India-view file,
whose neighbours hold no land of India. Every shape has a Lambert azimuthal equal-area projection of its own (north is up at its middle),
so a square centimetre is the same number of km² on all of them.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

from ..core.geo import MapProjection, R_EARTH_KM, Shape
from ..core.paths import WEB_DATA
from ..core.store import load_interim_payload, write_web
from .outlines import INDIA_KM2, chain, points, ring_area, ring_edges, rings_from, simplify
from .world import BOUNDARY_POINTS

REQUIRES = ["country_outlines", "outlines.json", "world.json"]
PRODUCES = ["true_size.json"]

STEPS = 700  # a line may be off by this part of the shape's longer side
MIN_KM2 = 2000  # smaller countries are left out, but for these, which are the size of a city or a district
SMALL = {"SGP", "HKG", "BHR"}
FAR_KM = 900  # a part of a country farther than this from the rest is left out: French Guiana, Hawaii
LOST = 0.002  # islets too small to see are left out, up to this share of the area
# As they are called in everyday use; else the source's own name. Morocco's outline in the India-view file holds Western Sahara.
NAMES = {
    "USA": ("United States", "अमेरिका"), "CHN": ("China", "चीन"), "TZA": ("Tanzania", "तंज़ानिया"), "SRB": ("Serbia", "सर्बिया"),
    "MAR": ("Morocco, with Western Sahara", "मोरक्को, पश्चिमी सहारा सहित"), "PSX": ("Palestine", "फ़िलिस्तीन"), "TWN": ("Taiwan", "ताइवान"),
    "HKG": ("Hong Kong", "हांगकांग"), "SWZ": ("Eswatini", "एस्वातीनी"), "TLS": ("Timor-Leste", "पूर्वी तिमोर"), "BHS": ("Bahamas", "बहामास"),
    "COG": ("Congo (Brazzaville)", "कांगो (ब्राज़ाविल)"), "COD": ("Congo (Kinshasa)", "कांगो (किंशासा)"), "SAU": ("Saudi Arabia", "सऊदी अरब"),
    "FRA": ("France", "फ़्रांस"), "PHL": ("Philippines", "फ़िलीपींस"), "ARG": ("Argentina", "अर्जेंटीना"), "TUR": ("Turkey", "तुर्किये"),
    "UKR": ("Ukraine", "यूक्रेन"), "KEN": ("Kenya", "केन्या"), "EST": ("Estonia", "एस्टोनिया"), "FJI": ("Fiji", "फ़िजी"),
    "CIV": ("Ivory Coast", "आइवरी कोस्ट"), "ECU": ("Ecuador", "इक्वाडोर"), "NGA": ("Nigeria", "नाइजीरिया"), "MMR": ("Myanmar", "म्यांमार"),
    "BRN": ("Brunei", "ब्रूनेई"), "CMR": ("Cameroon", "कैमरून"),
}
HI_SPELLING = [("ण्ड", "ंड"), ("ण्ट", "ंट"), ("म्ब", "ंब")]


def to_xyz(lon, lat):
    a, b = math.radians(lon), math.radians(lat)
    return math.cos(b) * math.cos(a), math.cos(b) * math.sin(a), math.sin(b)


class EqualArea:
    """Lambert azimuthal equal-area around (lon, lat), on the sphere: lon/lat → km, y down."""

    def __init__(self, lon, lat):
        self.lon, self.lat = lon, lat
        self.s, self.c = math.sin(math.radians(lat)), math.cos(math.radians(lat))

    def __call__(self, lon, lat):
        l, p = math.radians(lon - self.lon), math.radians(lat)
        k = R_EARTH_KM * math.sqrt(2 / (1 + self.s * math.sin(p) + self.c * math.cos(p) * math.cos(l)))
        return k * math.cos(p) * math.sin(l), -k * (self.c * math.sin(p) - self.s * math.cos(p) * math.cos(l))

    def inverse(self, x, y):
        r = math.hypot(x, y)
        if not r:
            return self.lon, self.lat
        c = 2 * math.asin(r / (2 * R_EARTH_KM))
        lat = math.asin(math.cos(c) * self.s - y * math.sin(c) * self.c / r)
        return self.lon + math.degrees(math.atan2(x * math.sin(c), r * self.c * math.cos(c) + y * self.s * math.sin(c))), math.degrees(lat)


def middle(rings) -> EqualArea:
    """The projection around the middle of the area of these rings (lon/lat, the outer ones only)."""
    x, y, z = (sum(v) for v in zip(*(to_xyz(*p) for r in rings for p in r)))
    at = EqualArea(math.degrees(math.atan2(y, x)), math.degrees(math.atan2(z, math.hypot(x, y))))
    for _ in range(3):
        sx = sy = total = 0.0
        for r in rings:
            pts = [at(*p) for p in r]
            a = ring_area(pts)
            cx = sum((p[0] + q[0]) * (p[0] * q[1] - q[0] * p[1]) for p, q in zip(pts, pts[1:] + pts[:1])) / 6
            cy = sum((p[1] + q[1]) * (p[0] * q[1] - q[0] * p[1]) for p, q in zip(pts, pts[1:] + pts[:1])) / 6
            sign = 1 if a > 0 else -1
            sx, sy, total = sx + sign * cx, sy + sign * cy, total + abs(a)
        at = EqualArea(*at.inverse(sx / total, sy / total))
    return at


def whole(polygons) -> list[list]:
    """Polygons cut at the 180th meridian (Russia, Fiji), joined there again."""
    flat = [p for poly in polygons for p in poly[0]]
    if max(p[0] for p in flat) < 179.99 or min(p[0] for p in flat) > -179.99:
        return polygons
    cut = [poly for poly in polygons if any(abs(p[0]) > 179.99 for p in poly[0])]
    edges = set()
    for poly in cut:
        edges ^= set(ring_edges([(180.0 if abs(x) > 179.99 else round(x % 360, 9), y) for x, y in poly[0]]))
    # What is left on the meridian is a seam whose two sides have other points.
    return [p for p in polygons if p not in cut] + [[r] for r in chain(edges)]


def near_parts(polygons) -> tuple[list, bool]:
    """The polygons no farther than FAR_KM from the largest, or from one that is near it; and whether any was left out."""
    dots = [[to_xyz(*p) for p in poly[0][:: max(1, len(poly[0]) // 60)]] for poly in polygons]
    near = 2 * math.sin(FAR_KM / R_EARTH_KM / 2)
    sizes = [abs(ring_area([EqualArea(*poly[0][0])(*p) for p in poly[0]])) for poly in polygons]
    start = sizes.index(max(sizes))
    have, todo = {start}, [start]
    while todo:
        i = todo.pop()
        for j in range(len(polygons)):
            if j not in have and any(math.dist(a, b) < near for a in dots[i] for b in dots[j]):
                have.add(j)
                todo.append(j)
    return [polygons[i] for i in sorted(have)], len(have) < len(polygons)


def shape(polygons) -> dict:
    """{km2, at, unit_km, rings} of polygons [[outer, hole, …], …] in lon/lat."""
    at = middle([poly[0] for poly in polygons])
    flat = [[[at(*p) for p in r] for r in poly] for poly in polygons]
    area = [abs(ring_area(poly[0])) - sum(abs(ring_area(r)) for r in poly[1:]) for poly in flat]
    km2 = sum(area)
    xs, ys = zip(*(p for poly in flat for p in poly[0]))
    tol = max(max(xs) - min(xs), max(ys) - min(ys)) / STEPS
    lost, rings = 0.0, []
    for a, poly in sorted(zip(area, flat), key=lambda t: t[0]):
        if a < (4 * tol) ** 2 and lost + a < LOST * km2:
            lost += a
            continue
        rings += [poly[0]] + [r for r in poly[1:] if abs(ring_area(r)) >= (2 * tol) ** 2]
    unit = float(f"{tol / 3:.1g}")
    out = []
    for r in sorted(rings, key=lambda r: -abs(ring_area(r))):  # so a hole comes after what it is in
        r = [tuple(p) for p in r]
        pts = [(round(x / unit), round(y / unit)) for x, y in simplify(r if r[0] == r[-1] else r + r[:1], tol)][:-1]
        out.append([*pts[0], *(v for p, q in zip(pts, pts[1:]) if p != q for v in (q[0] - p[0], q[1] - p[1]))])
    return {"km2": round(km2), "at": [round(at.lon, 3), round(at.lat, 3)], "unit_km": unit, "rings": out}


def grouped(rings) -> list[list]:
    """Loose rings (map km) as polygons: a ring inside another one is its hole (Puducherry in Tamil Nadu)."""
    rings = sorted(rings, key=lambda r: -abs(ring_area(r)))
    out = []
    for r in rings:
        home = next((p for p in out if Shape([p[0]]).contains(*[sum(v) / 2 for v in zip(r[0], r[1])])), None)
        home.append(r) if home else out.append([r])
    return out


def india(outlines, world) -> list[dict]:
    """India and its states, from the lines of outlines.json."""
    p = world["projection"]
    to_lonlat = MapProjection(p["min_x"], p["max_y"], p["margin"]).inverse
    state_of = [c["state"] for c in world["counties"]] + [None]  # [-1]: the outside
    out = []
    for code, abbr, name in [(None, "IND", "India"), *((s["code"], s["abbr"], s["name"]) for s in world["states"])]:
        on = (lambda k: k >= 0) if code is None else (lambda k: state_of[k] == code)
        rings = rings_from([points(flat) for a, b, flat in outlines["lines"] if on(a) != on(b)])
        out.append({"id": abbr, "en": name, **shape([[[to_lonlat(*q) for q in r] for r in poly] for poly in grouped(rings)])})
    return out


def countries(rows) -> list[dict]:
    out = []
    for c in rows:
        polygons, far = near_parts(whole(c["polygons"]))
        got = shape(polygons)
        if got["km2"] < MIN_KM2 and c["id"] not in SMALL:
            continue
        hi = c["hi"]
        for a, b in HI_SPELLING:
            hi = hi.replace(a, b)
        en, hi = NAMES.get(c["id"], (c["name"], hi))
        out.append({"id": c["id"], "en": en, "hi": hi, **({"far": 1} if far else {}), **got})
    return sorted(out, key=lambda c: c["en"])


def build() -> None:
    payload = load_interim_payload("country_outlines")
    outlines, world = (json.loads((WEB_DATA / f).read_text()) for f in ("outlines.json", "world.json"))
    home, abroad = india(outlines, world), countries(payload["data"]["countries"])
    write_web("true_size.json", {"version": 1, "vintage": payload.get("vintage"), "sources": ["india_boundaries", "country_outlines"],
                                 "india": home, "countries": abroad}, ascii=False)
    print(f"    India, {len(home) - 1} states and {len(abroad)} countries, {sum(len(r) // 2 for s in home + abroad for r in s['rings'])} points")


# ------------------------------------------------------------------ check


def ring_points(s) -> list[list[tuple[float, float]]]:
    """The rings of a shape of the file in km."""
    out = []
    for flat in s["rings"]:
        x = y = 0
        ring = []
        for dx, dy in zip(flat[::2], flat[1::2]):
            x, y = x + dx, y + dy
            ring.append((x * s["unit_km"], y * s["unit_km"]))
        out.append(ring)
    return out


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "true_size.json"
    if not path.exists():
        return [("NOTE", "true_size.json not built (True size needs it; run: build true_size)")]
    doc, world = json.loads(path.read_text(encoding="utf-8")), json.loads((Path(web_dir) / "world.json").read_text())
    if [s["id"] for s in doc["india"]] != ["IND", *(s["abbr"] for s in world["states"])]:
        return [("FAIL", "true_size.json: not India and the states of world.json (rebuild: build true_size)")]
    out = []
    for s in doc["india"] + doc["countries"]:
        rings = ring_points(s)
        drawn = sum(abs(ring_area(r)) * (-1 if Shape(rings[:i]).contains(*r[0]) else 1) for i, r in enumerate(rings))
        if abs(drawn / s["km2"] - 1) > 0.03:
            out.append(("FAIL", f"true_size.json: {s['en']} is drawn with {drawn:,.0f} km², not its {s['km2']:,}"))
    home = doc["india"][0]
    if abs(home["km2"] / INDIA_KM2 - 1) > 0.005:
        out.append(("FAIL", f"true_size.json: India has {home['km2']:,} km², not {INDIA_KM2:,}"))
    at, land = EqualArea(*home["at"]), Shape(ring_points(home))
    missing = [name for name, p in BOUNDARY_POINTS.items() if not land.contains(*at(*p))]
    if missing:
        out.append(("FAIL", f"true_size.json: outside India's outline: {', '.join(missing)}"))
    for c in doc["countries"]:  # no neighbour holds land of India
        at, land = EqualArea(*c["at"]), Shape(ring_points(c))
        held = [name for name, p in BOUNDARY_POINTS.items() if land.contains(*at(*p))]
        if held:
            out.append(("FAIL", f"true_size.json: {c['en']} holds land of India: {', '.join(held)}"))
    return out or [("PASS", f"true_size.json: India's official outline, {len(doc['india']) - 1} states, {len(doc['countries'])} countries, none with land of India, {path.stat().st_size / 1e3:.0f} kB")]
