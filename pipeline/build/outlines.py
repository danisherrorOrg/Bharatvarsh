"""The real outlines of India, its states and its districts, for the map to print (web/js/ext/explore/printModel.js).

The map itself is drawn on hexes; on paper those look jagged. geoBoundaries' districts (ADM2, India's official outline) share
their borders exactly, point for point, so they are cut into lines between two neighbours, each kept once and simplified once:
a border can't open a gap or cross itself between two districts, and the states and India are the same lines, chosen by who is
on either side. The source's one polygon over Gilgit-Baltistan and Pakistan-occupied Kashmir is divided along the line between
Ladakh and Jammu and Kashmir of the state outlines (ADM1).

A line is simplified to what paper can show: a small state fills the page as India does, so its borders are kept finer.
"""

from __future__ import annotations

import heapq
import json
import math
from collections import Counter, defaultdict
from pathlib import Path

from ..core.geo import MapProjection, Shape
from ..core.paths import WEB_DATA
from ..core.store import load_interim_payload, write_web
from .world import BOUNDARY_POINTS

REQUIRES = ["india_boundaries", "world.json"]
PRODUCES = ["outlines.json"]

UNIT_KM = 0.01  # the lines are whole numbers of this
PAGE_STEPS = 1000  # a line may be off by this part of the page's longer side (0.2 mm on A4) ...
TOLERANCE_KM = (0.03, 0.8)  # ... within these limits
MIN_HOLE_KM2 = 5.0  # smaller holes between districts are faults of the source (nine, the largest 1.3 km²)
MIN_ISLAND_KM2 = 0.5  # smaller islets are left out, unless a district has nothing larger
INDIA_KM2 = 3_287_263  # official area, as in check.py


def ring_area(ring) -> float:
    """Signed area of a ring (its first point need not be repeated)."""
    return sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1])) / 2


def ring_edges(ring):
    """The edges of a ring as sorted point pairs, without those of no length."""
    pts = [tuple(p) for p in ring]
    return [(min(a, b), max(a, b)) for a, b in zip(pts, pts[1:] + pts[:1]) if a != b]


def chain(edges) -> list[list[tuple]]:
    """Edges joined into lines, which end where the number of edges at a point is not two. A closed line repeats its first point."""
    at = defaultdict(list)
    for a, b in edges:
        at[a].append(b)
        at[b].append(a)
    left = set(edges)
    lines = []

    def walk(a, b):
        line = [a, b]
        left.discard((min(a, b), max(a, b)))
        while len(at[line[-1]]) == 2 and line[-1] != line[0]:
            n = next((n for n in at[line[-1]] if (min(n, line[-1]), max(n, line[-1])) in left), None)
            if n is None:
                break
            left.discard((min(n, line[-1]), max(n, line[-1])))
            line.append(n)
        return line

    for a in sorted(at):
        if len(at[a]) != 2:
            lines += [walk(a, b) for b in sorted(at[a]) if (min(a, b), max(a, b)) in left]
    while left:  # what remains are closed lines
        lines.append(walk(*min(left)))
    return lines


def simplify(line, tol: float):
    """Douglas-Peucker: the points without which the line would be off by more than `tol`. Its ends stay; a closed line keeps at least a triangle."""
    if line[0] == line[-1]:
        k = max(range(len(line)), key=lambda i: math.dist(line[0], line[i]))
        out = simplify(line[: k + 1], tol)[:-1] + simplify(line[k:], tol)
        if len(out) < 4:
            m = max(range(len(line)), key=lambda i: _off(line[i], line[0], line[k]))
            out = [line[i] for i in sorted({0, k, m, len(line) - 1})]
        return out
    keep, todo = {0, len(line) - 1}, [(0, len(line) - 1)]
    while todo:
        i, j = todo.pop()
        if j - i < 2:
            continue
        m = max(range(i + 1, j), key=lambda n: _off(line[n], line[i], line[j]))
        if _off(line[m], line[i], line[j]) > tol:
            keep.add(m)
            todo += [(i, m), (m, j)]
    return [line[i] for i in sorted(keep)]


def _off(p, a, b) -> float:
    """Distance of p from the segment a-b."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    n = dx * dx + dy * dy
    t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / n)) if n else 0.0
    return math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)


def cut_ring(ring, line):
    """A ring divided in two by a line across it, whose ends move to the ring's nearest points."""
    pts = [tuple(p) for p in ring]
    if pts[0] == pts[-1]:
        pts.pop()
    i, j = (min(range(len(pts)), key=lambda n: math.dist(pts[n], end)) for end in (line[0], line[-1]))
    mid = [tuple(p) for p in line[1:-1]]
    if i > j:
        i, j, mid = j, i, mid[::-1]
    return pts[i : j + 1] + mid[::-1], pts[j:] + pts[: i + 1] + mid


def divide_shared(ring, own, other):
    """The ring of a polygon that two states share, as (the part of `own`, the part of `other`): cut along the states' common border inside it."""
    border = set().union(*(ring_edges(r) for r in own)) & set().union(*(ring_edges(r) for r in other))
    line = max(chain(border), key=len)
    inside = Shape([ring])
    runs, cur = [], []
    for p in line:
        if inside.contains(*p):
            cur.append(p)
        elif cur:
            runs.append(cur)
            cur = []
    runs = sorted(runs + ([cur] if cur else []), key=len)
    a, b = cut_ring(ring, runs[-1])
    held = [sum(Shape(own).contains(*p) for p in part) / len(part) for part in (a, b)]
    return (a, b) if held[0] > held[1] else (b, a)


def label_point(rings, precision: float = 0.02) -> tuple[float, float, float]:
    """(x, y, r): the point inside the largest ring farthest from its edge, and how far: where a name has the most room. A square is
    divided in four only if a point in it could be better than the best so far (by `precision` of its room)."""
    ring = max(rings, key=lambda r: abs(ring_area(r)))
    edges = list(zip(ring, ring[1:] + ring[:1]))

    def room(x, y):  # negative outside
        near, inside = math.inf, False
        for (ax, ay), (bx, by) in edges:
            dx, dy = bx - ax, by - ay
            t = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)
            t = 0.0 if t < 0 else 1.0 if t > 1 else t
            ex, ey = x - ax - t * dx, y - ay - t * dy
            near = min(near, ex * ex + ey * ey)
            if (ay > y) != (by > y) and x < dx * (y - ay) / dy + ax:
                inside = not inside
        return math.sqrt(near) if inside else -math.sqrt(near)

    xs, ys = zip(*ring)
    half = min(max(xs) - min(xs), max(ys) - min(ys)) / 2
    squares = []
    best = (-math.inf, 0.0, 0.0)

    def add(x, y, h):
        nonlocal best
        d = room(x, y)
        best = max(best, (d, x, y))
        heapq.heappush(squares, (-(d + h * math.sqrt(2)), x, y, h))

    for i in range(math.ceil((max(xs) - min(xs)) / (2 * half))):
        for j in range(math.ceil((max(ys) - min(ys)) / (2 * half))):
            add(min(xs) + half * (2 * i + 1), min(ys) + half * (2 * j + 1), half)
    while squares:
        most, x, y, h = heapq.heappop(squares)
        if -most <= best[0] * (1 + precision) and best[0] > 0:
            break
        for sx in (-0.5, 0.5):
            for sy in (-0.5, 0.5):
                add(x + sx * h, y + sy * h, h / 2)
    return best[1], best[2], best[0]


def make(states, districts, codes, project) -> dict:
    """The file's `lines`, `districts` and `states` from the source's polygons (lon/lat). codes: (district codes, state codes), in
    world.json's order; project(lon, lat) → map km."""
    d_index, s_index = ({c: i for i, c in enumerate(cs)} for cs in codes)
    st_rings = {s["code"]: [[tuple(p) for p in r] for r in s["rings"]] for s in states}
    split = defaultdict(list)
    for d in districts:
        if d.get("split_of"):
            split[d["split_of"]].append(d)
    rings_of: dict[int, list] = {}
    for d in districts:
        parts = split.get(d.get("split_of"))
        if not parts:
            rings_of[d_index[d["code"]]] = [[tuple(p) for p in r] for r in d["rings"]]
    for one, two in split.values():
        a, b = divide_shared(one["rings"][0], st_rings[one["state_code"]], st_rings[two["state_code"]])
        rings_of[d_index[one["code"]]], rings_of[d_index[two["code"]]] = [a], [b]
    state_of = {d_index[d["code"]]: s_index[d["state_code"]] for d in districts}

    sides = defaultdict(set)
    for k, rings in rings_of.items():
        for r in rings:
            for e in ring_edges(r):
                sides[e] ^= {k}  # a district's own seam, passed twice, is no border
    if any(len(s) > 2 for s in sides.values()):
        raise ValueError("districts overlap: an edge has more than two of them")
    outer = chain([e for e, s in sides.items() if len(s) == 1])
    land = Shape([max(outer, key=lambda l: abs(ring_area([project(*p) for p in l])))])
    for l in outer:
        # Any point of a hole's edge is on no other outline, so its own first point tells whether it lies in the mainland.
        if l[0] == l[-1] and abs(ring_area([project(*p) for p in l])) < MIN_HOLE_KM2 and land.contains(*l[0]):
            # It goes to the district with the most of its edge, so that the lines around it still meet.
            to = Counter(k for e in ring_edges(l) for k in sides[e]).most_common(1)[0][0]
            for e in ring_edges(l):
                sides[e] ^= {to}

    extent = {}
    projected = {k: [[project(*p) for p in r] for r in rings] for k, rings in rings_of.items()}
    for k, rings in projected.items():
        for x, y in (p for r in rings for p in r):
            b = extent.setdefault(state_of[k], [x, y, x, y])
            extent[state_of[k]] = [min(b[0], x), min(b[1], y), max(b[2], x), max(b[3], y)]
    tol = {s: min(TOLERANCE_KM[1], max(TOLERANCE_KM[0], max(b[2] - b[0], b[3] - b[1]) / PAGE_STEPS)) for s, b in extent.items()}
    largest = {k: max(abs(ring_area(r)) for r in rings) for k, rings in projected.items()}

    groups = chain([e for e, s in sides.items() if s])
    lines = []
    for l in groups:
        on = sorted(sides[(min(l[0], l[1]), max(l[0], l[1]))])
        pts = [project(*p) for p in l]
        if pts[0] == pts[-1] and len(on) == 1 and (a := abs(ring_area(pts))) < MIN_ISLAND_KM2 and a < largest[on[0]] - 1e-9:
            continue
        pts = simplify(pts, min(tol[state_of[k]] for k in on))
        whole = [(round(x / UNIT_KM), round(y / UNIT_KM)) for x, y in pts]
        flat = [*whole[0], *(v for p, q in zip(whole, whole[1:]) if p != q for v in (q[0] - p[0], q[1] - p[1]))]
        lines.append([on[0], on[1] if len(on) > 1 else -1, flat])
    lines.sort(key=lambda l: (l[0], l[1], l[2][:2]))

    point = lambda rings: [round(v, 2) for v in label_point(rings)]
    borders, around = defaultdict(list), defaultdict(list)
    for a, b, flat in lines:
        for k in {a, b} - {-1}:
            around[k].append(points(flat))
        for s in {state_of[a], state_of.get(b, -1)} - {-1}:
            if state_of[a] != state_of.get(b, -1):
                borders[s].append(points(flat))
    return {
        "lines": lines,
        "districts": [point(rings_from(around[k])) for k in range(len(codes[0]))],
        "states": [point(rings_from(borders[s])) for s in range(len(codes[1]))],
    }


def points(flat) -> list[tuple[float, float]]:
    """A line of the file as map km."""
    x = y = 0
    out = []
    for i in range(0, len(flat), 2):
        x, y = x + flat[i], y + flat[i + 1]
        out.append((x * UNIT_KM, y * UNIT_KM))
    return out


def rings_from(lines) -> list[list[tuple[float, float]]]:
    """Closed rings (first point not repeated) from the lines around an area."""
    key = lambda p: (round(p[0] / UNIT_KM), round(p[1] / UNIT_KM))
    ends = defaultdict(list)
    for i, l in enumerate(lines):
        ends[key(l[0])].append(i)
        ends[key(l[-1])].append(i)
    used, rings = set(), []
    for i, l in enumerate(lines):
        if i in used:
            continue
        used.add(i)
        ring = list(l)
        while key(ring[-1]) != key(ring[0]):
            n = next((j for j in ends[key(ring[-1])] if j not in used), None)
            if n is None:
                raise ValueError(f"a border does not close at {ring[-1]}")
            used.add(n)
            ring += (lines[n] if key(lines[n][0]) == key(ring[-1]) else lines[n][::-1])[1:]
        rings.append(ring[:-1])
    return rings


def build() -> None:
    payload = load_interim_payload("india_boundaries")
    world = json.loads((WEB_DATA / "world.json").read_text())
    p = world["projection"]
    codes = [c["code"] for c in world["counties"]], [s["code"] for s in world["states"]]
    got = make(payload["data"]["states"], payload["data"]["districts"], codes, MapProjection(p["min_x"], p["max_y"], p["margin"]))
    write_web("outlines.json", {"version": 1, "vintage": payload.get("vintage"), "sources": ["india_boundaries"], "unit_km": UNIT_KM, **got})
    print(f"    {len(got['lines'])} lines, {sum(len(l[2]) // 2 for l in got['lines'])} points")


# ------------------------------------------------------------------ check


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "outlines.json"
    if not path.exists():
        return [("NOTE", "outlines.json not built (the map to print needs it; run: build outlines)")]
    doc, world = json.loads(path.read_text()), json.loads((Path(web_dir) / "world.json").read_text())
    n = len(world["counties"])
    if len(doc["districts"]) != n or len(doc["states"]) != len(world["states"]):
        return [("FAIL", "outlines.json: not the districts and states of world.json (rebuild: build outlines)")]
    seen = Counter(k for l in doc["lines"] for k in l[:2] if k >= 0)
    if len(seen) != n or max(seen) >= n:
        return [("FAIL", f"outlines.json: {n - len(seen)} districts have no border")]
    try:
        rings = rings_from([points(l[2]) for l in doc["lines"] if l[1] < 0])
    except ValueError as e:
        return [("FAIL", f"outlines.json: {e}")]
    p = world["projection"]
    project, shape = MapProjection(p["min_x"], p["max_y"], p["margin"]), Shape(rings)
    out = [name for name, at in BOUNDARY_POINTS.items() if not shape.contains(*project(*at))]
    area = sum(abs(ring_area(r)) for r in rings)
    if out:
        return [("FAIL", f"outlines.json: outside India's outline: {', '.join(out)}")]
    if abs(area / INDIA_KM2 - 1) > 0.005:
        return [("FAIL", f"outlines.json: India's outline holds {area:,.0f} km², not {INDIA_KM2:,}")]
    return [("PASS", f"outlines.json: {n} districts, India's official outline ({area:,.0f} km²), {path.stat().st_size / 1e3:.0f} kB")]
