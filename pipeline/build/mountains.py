"""Mountains: named peaks and passes (Wikidata) and the names of mountain ranges and plateaus (Natural Earth) → mountains.json.

Drawn over the hexes and never changing them: the hexes' height and relief are the world builder's (ETOPO).

* Peaks and passes are at their true position, each with the state of India's official outline it lies in (a summit on
  the border line, outside it by a few hundred metres, takes the state of the nearest Indian land hex).
* A range or plateau is named where it lies in India: its Natural Earth area is sampled every SAMPLE_DEG degrees, and
  one with at least MIN_SHARE of the samples inside India's official outline is kept, and ALSO_KEEP (except
  LEAVE_OUT). Its label sits at the
  in-India sample nearest the samples' mean, along their long axis; `length_km` is their extent along that axis.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

from ..core.geo import MapProjection, Shape
from ..core.hexgrid import HexGrid
from ..core.store import load_interim, write_web
from .cities import nearest_land
from .sites import Sites, district_ok

REQUIRES = ["_world", "india_boundaries", "wikidata_mountains", "natural_earth_regions"]
PRODUCES = ["mountains.json"]

SAMPLE_DEG = 0.1
MIN_SHARE = 0.4
ROUND = 0.7  # width / length above which an area counts as round
# Named although less than MIN_SHARE of Natural Earth's area for them is in India (most of it is in Nepal and Tibet).
ALSO_KEEP = {"Himalayas"}
# Natural Earth areas left out: name → why.
LEAVE_OUT = {"Salt Range": "Natural Earth's area for it lies north-east of the real range, which is wholly in Pakistan's "
                           "Punjab (https://en.wikipedia.org/wiki/Salt_Range)"}
TALLEST_M = 8611  # K2, the highest point inside India's official boundary


def axis(points: list[tuple[float, float]]) -> tuple[float, float, float]:
    """(angle of the long axis in radians, in −π/2..π/2, y down; length along it; width across it) of a cloud of points."""
    n = len(points)
    mx, my = sum(x for x, _ in points) / n, sum(y for _, y in points) / n
    sxx = sum((x - mx) ** 2 for x, _ in points) / n
    syy = sum((y - my) ** 2 for _, y in points) / n
    sxy = sum((x - mx) * (y - my) for x, y in points) / n
    angle = 0.5 * math.atan2(2 * sxy, sxx - syy)
    c, s = math.cos(angle), math.sin(angle)
    along = [(x - mx) * c + (y - my) * s for x, y in points]
    across = [-(x - mx) * s + (y - my) * c for x, y in points]
    if angle > math.pi / 2:
        angle -= math.pi
    elif angle < -math.pi / 2:
        angle += math.pi
    return angle, max(along) - min(along), max(across) - min(across)


def build() -> None:
    world = load_interim("_world")
    proj, grid, owner = MapProjection(**world["projection"]), HexGrid(**world["grid"]), world["owner"]
    sites = Sites(world, cities=[])
    states = load_interim("india_boundaries")["states"]
    shapes = [(s["abbr"], Shape(s["rings"])) for s in states]
    abbr_by_code = {s["code"]: s["abbr"] for s in states}
    abbr_of = {k: abbr_by_code[code] for k, code in enumerate(world["states"])}  # _world states are codes

    def state_at(lon: float, lat: float) -> str:
        for abbr, sh in shapes:
            if sh.contains(lon, lat):
                return abbr
        x, y = proj(lon, lat)
        c = nearest_land(grid, owner, max(grid.cell_at(x, y), 0), x, y, -9)
        if c < 0:
            raise ValueError(f"no Indian land near {lon}, {lat}")
        return abbr_of[owner[c]]

    def place(p: dict) -> dict:
        x, y = proj(p["lon"], p["lat"])
        abbr = state_at(p["lon"], p["lat"])
        return {"id": p["id"], "name": p["name"], "elev_m": p["elev_m"], "x": round(x, 2), "y": round(y, 2),
                "state": abbr, "district": sites.district_of(x, y, abbr)}

    wm = load_interim("wikidata_mountains")
    peaks = sorted((place(p) for p in wm["peaks"]), key=lambda p: (-p["elev_m"], p["name"]))
    passes = sorted((place(p) for p in wm["passes"]), key=lambda p: (-(p["elev_m"] or 0), p["name"]))

    ranges = []
    for r in load_interim("natural_earth_regions")["regions"]:
        sh = Shape(r["rings"])
        xs = [lon for ring in r["rings"] for lon, _ in ring]
        ys = [lat for ring in r["rings"] for _, lat in ring]
        inside, total = [], 0
        lat = math.floor(min(ys) / SAMPLE_DEG) * SAMPLE_DEG + SAMPLE_DEG / 2
        while lat < max(ys):
            lon = math.floor(min(xs) / SAMPLE_DEG) * SAMPLE_DEG + SAMPLE_DEG / 2
            while lon < max(xs):
                if sh.contains(lon, lat):
                    total += 1
                    if any(s.contains(lon, lat) for _, s in shapes):
                        inside.append(proj(lon, lat))
                lon += SAMPLE_DEG
            lat += SAMPLE_DEG
        share = len(inside) / total if total else 0
        if r["name"] in LEAVE_OUT or len(inside) < 10:
            continue
        angle, length, width = axis(inside)
        if share < MIN_SHARE and r["name"] not in ALSO_KEEP:
            continue
        if width > ROUND * length:  # a broad area (the Deccan) has no long axis worth following: its name is level
            angle = 0.0
        mx, my = sum(x for x, _ in inside) / len(inside), sum(y for _, y in inside) / len(inside)
        x, y = min(inside, key=lambda p: (p[0] - mx) ** 2 + (p[1] - my) ** 2)
        ranges.append({"name": r["name"], "kind": r["kind"], "x": round(x, 2), "y": round(y, 2), "angle": round(angle, 3),
                       "length_km": round(length), "width_km": round(width), "share_in_india": round(share, 2)})
    ranges.sort(key=lambda r: -r["length_km"])
    print(f"    {len(peaks)} peaks, {len(passes)} passes, {len(ranges)} ranges and plateaus: "
          + ", ".join(r["name"] for r in ranges))
    write_web("mountains.json", {
        "version": 1,
        "vintage": {"peaks": wm.get("vintage", "Wikidata, December 2026"), "ranges": "Natural Earth v5.1.2"},
        "sources": ["wikidata_mountains", "natural_earth_regions"],
        "rules": {
            "peaks": "Every mountain, hill or volcano inside India's official boundary that has a height and an article in "
                     "the English Wikipedia, at its summit. Highest first; the map shows more of them as you zoom in.",
            "passes": "Every mountain pass (and Western Ghats road pass, ghat) inside India's official boundary with an "
                      "article in the English Wikipedia.",
            "ranges": "Mountain ranges and plateaus whose rough area (drawn by Natural Earth to place a label) lies at "
                      f"least {round(100 * MIN_SHARE)}% inside India's official boundary, and the Himalayas, named along "
                      "their length in India."},
        "peaks": peaks, "passes": passes, "ranges": ranges})


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "mountains.json"
    if not path.exists():
        return [("NOTE", "mountains.json missing; mountains not checked")]
    d, w = json.loads(path.read_text()), json.loads((Path(web_dir) / "world.json").read_text())
    if d.get("version") != 1:
        return [("FAIL", "mountains.json: version is not the contract's")]
    abbrs = {s["abbr"] for s in w["states"]}
    on_map = lambda p: 0 <= p["x"] <= w["width"] and 0 <= p["y"] <= w["height"]  # noqa: E731
    out = []
    for key in ("peaks", "passes"):
        items = d.get(key) or []
        bad = [p.get("name") for p in items if not (p.get("name") and p.get("state") in abbrs and on_map(p) and district_ok(p.get("district", -1), p["state"], w)
               and (p.get("elev_m") is None or 0 < p["elev_m"] <= TALLEST_M))]
        if key == "peaks":
            bad += [p.get("name") for p in items if p.get("elev_m") is None]
        if len({p.get("id") for p in items}) != len(items):
            bad.append("(ids repeat)")
        heights = [p.get("elev_m") or 0 for p in items]
        if heights != sorted(heights, reverse=True):  # the front end draws the first ones first
            bad.append("(not highest first)")
        out.append(("FAIL", f"mountains.json: {len(bad)} malformed {key} ({bad[:5]})") if bad
                   else ("PASS", f"mountains.json: {len(items)} {key} well formed"))
    bad = [r.get("name") for r in d.get("ranges") or [] if not (r.get("name") and r.get("kind") in ("range", "plateau")
           and on_map(r) and abs(r.get("angle", 9)) <= math.pi / 2 + 1e-6 and r.get("length_km", 0) > 0)]
    out.append(("FAIL", f"mountains.json: malformed ranges {bad}") if bad
               else ("PASS", f"mountains.json: {len(d.get('ranges') or [])} ranges and plateaus"))
    top = (d.get("peaks") or [{}])[0]
    out.append(("NOTE", f"mountains.json: highest peak {top.get('name')} {top.get('elev_m')} m ({top.get('state')})"))
    return out
