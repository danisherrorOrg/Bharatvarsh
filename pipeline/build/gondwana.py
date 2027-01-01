"""gondwana.json: India's journey over the last 300 million years, for the globe of web/js/ext/gondwana/.

Today's coastlines in the pieces that moved apart, and how each plate has to be turned to stand where it stood, every 5 million years. The browser
turns the pieces and draws them. India is the official outline of true_size.json, and moves with the Indian plate in one piece, so that a reader
can find it: its far north was in fact pressed together and raised.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

from ..core.geo import Shape
from ..core.paths import WEB_DATA
from ..core.store import load_interim_payload, write_web
from .outlines import ring_area, simplify
from .true_size import EqualArea, ring_points, to_xyz
from .world import BOUNDARY_POINTS

REQUIRES = ["plate_model", "true_size.json"]
PRODUCES = ["gondwana.json"]

INDIA = 501  # the Indian plate
MIN_KM2 = 4000  # smaller pieces can't be seen on a globe
TOL_KM = 18
SAME = 0.5  # plates that never part by more than this many degrees move as one
UNIT = 1e4  # turns are stored as whole numbers: x, y, z of a unit quaternion times this (w is positive)
# Names on the globe: the plate (of the source) each one moves with, and a point of today: lon, lat.
NAMES = {"africa": (701, 24, -2), "antarctica": (802, 65, -76), "australia": (801, 134, -25), "madagascar": (702, 46.8, -19.5),
         "south_america": (201, -56, -12), "asia": (301, 92, 58), "north_america": (101, -98, 50)}


def apart(a, b) -> float:
    """Degrees between two turns."""
    return math.degrees(2 * math.acos(min(1.0, abs(sum(i * j for i, j in zip(a, b))))))


def groups(turns: dict[int, list]) -> dict[int, int]:
    """{plate: the plate that speaks for it}; India's first, then the lowest number."""
    heads, out = [], {}
    for p in sorted(turns, key=lambda p: (p != INDIA, p)):
        same = next((h for h in heads if all((a is None) == (b is None) and (a is None or apart(a, b) < SAME) for a, b in zip(turns[p], turns[h]))), None)
        if same is None:
            heads.append(p)
        out[p] = p if same is None else same
    return out


def smaller(ring, tol=TOL_KM) -> tuple[list[float], float]:
    """A ring of lon/lat as [lon, lat, lon, lat, …] in tenths of a degree, and its km²."""
    at = EqualArea(*ring[0])
    flat = [at(*p) for p in ring]
    if flat[0] != flat[-1]:
        flat.append(flat[0])
    km2, out = abs(ring_area(flat)), []
    if km2 < MIN_KM2:
        return out, km2
    for x, y in simplify(flat, tol)[:-1]:
        lon, lat = at.inverse(x, y)
        p = [round(((lon + 180) % 360 - 180) * 10), round(lat * 10)]
        if p != out[-2:]:
            out += p
    return out, km2


def packed(t) -> list[int] | None:
    if t is None:
        return None
    sign = -1 if t[0] < 0 else 1
    return [round(v * sign * UNIT) for v in t[1:]]


def build() -> None:
    payload = load_interim_payload("plate_model")
    data = payload["data"]
    turns = {int(p): t for p, t in data["turns"].items()}
    head = groups(turns)
    plates: dict[int, dict] = {}
    for c in data["pieces"]:
        for ring in c["rings"]:
            flat, km2 = smaller(ring)
            if len(flat) < 6:
                continue
            h = head[c["plate"]]
            p = plates.setdefault(h, {"id": h, "turns": [packed(t) for t in turns[h]], "pieces": []})
            p["pieces"].append({**({"from": c["from"]} if c["from"] is not None else {}), "ring": flat})
    home = json.loads((WEB_DATA / "true_size.json").read_text(encoding="utf-8"))["india"][0]
    at = EqualArea(*home["at"])
    india = [flat for flat, km2 in (smaller([at.inverse(*q) for q in r], 8) for r in ring_points(home)) if flat]
    write_web("gondwana.json", {"version": 1, "vintage": payload.get("vintage"), "sources": ["plate_model", "india_boundaries"], "ages": data["ages"],
                                "india_plate": INDIA, "india": india,
                                "names": {k: {"plate": head[p], "at": [lon, lat]} for k, (p, lon, lat) in NAMES.items() if p in head}, "plates": sorted(plates.values(), key=lambda p: p["id"])})
    print(f"    {len(plates)} plates, {sum(len(p['pieces']) for p in plates.values())} pieces, {sum(len(c['ring']) // 2 for p in plates.values() for c in p['pieces'])} points")


# ------------------------------------------------------------------ check


def place(plate: dict, k: int, lon: float, lat: float) -> tuple[float, float] | None:
    """Where a point of today stood at ages[k]: (lon, lat)."""
    t = plate["turns"][k]
    if t is None:
        return None
    x, y, z = (v / UNIT for v in t)
    w = math.sqrt(max(0.0, 1 - x * x - y * y - z * z))
    a, b, c = to_xyz(lon, lat)
    p, q, r = 2 * (y * c - z * b), 2 * (z * a - x * c), 2 * (x * b - y * a)
    a, b, c = a + w * p + y * r - z * q, b + w * q + z * p - x * r, c + w * r + x * q - y * p
    return math.degrees(math.atan2(b, a)), math.degrees(math.asin(max(-1.0, min(1.0, c))))


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "gondwana.json"
    if not path.exists():
        return [("NOTE", "gondwana.json not built (From Gondwana to the Himalaya needs it; run: build gondwana)")]
    doc = json.loads(path.read_text(encoding="utf-8"))
    out = []
    ages, by = doc["ages"], {p["id"]: p for p in doc["plates"]}
    if ages[0] != 0 or any(len(p["turns"]) != len(ages) for p in doc["plates"]):
        out.append(("FAIL", "gondwana.json: a plate has not one turn for each age"))
    if any(n["plate"] not in by for n in doc["names"].values()):
        out.append(("FAIL", "gondwana.json: a name sits on a plate that is not there"))
    still = [p["id"] for p in doc["plates"] if p["turns"][0] != [0, 0, 0]]
    if still:
        out.append(("FAIL", f"gondwana.json: plates not at their place today: {still[:5]}"))
    land = Shape([list(zip((v / 10 for v in r[::2]), (v / 10 for v in r[1::2]))) for r in doc["india"]])
    missing = [name for name, p in BOUNDARY_POINTS.items() if not land.contains(*p)]
    if missing:
        out.append(("FAIL", f"gondwana.json: outside India's outline: {', '.join(missing)}"))
    india = by.get(doc["india_plate"])
    if india is None:
        return out + [("FAIL", "gondwana.json: no Indian plate")]
    lat = {a: place(india, k, 78, 22)[1] for k, a in enumerate(ages)}
    # The middle of India lay far south in Gondwana, crossed the equator after the Deccan eruptions, and has only gone north since.
    if not (lat[150] < -35 and lat[65] < -10 and lat[30] > 0 and all(lat[a] < lat[b] for a, b in ((100, 80), (80, 60), (60, 40), (40, 20), (20, 0)))):
        out.append(("FAIL", f"gondwana.json: India did not move north as the model has it: {lat}"))
    return out or [("PASS", f"gondwana.json: {len(by)} plates over {ages[-1]} million years, India's official outline, {path.stat().st_size / 1e3:.0f} kB")]
