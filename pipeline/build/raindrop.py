"""raindrop.json: which way rain runs off every piece of India's ground, and which river each river runs into, for "Follow a raindrop"
(web/js/ext/raindrop/).

Two parts, both worked out here from this map's own heights and rivers:

* The ground. Squares of 2 km with the height of their valley floor (the relief_tiles source, `low`). Water runs to the steepest of the eight
  squares around it; a hollow is filled up to its lowest rim first ("priority-flood", Barnes, Lehman and Mulla 2014,
  https://doi.org/10.1016/j.cageo.2013.04.024). It stops at the first square with a mapped river, at the sea, in a lake without an outflow, or
  in the dunes of the Thar.
* The rivers. OpenStreetMap's lines run downstream, and a river mostly ends on the line of the one it joins. Where its line stops short of
  that, the way on is looked for over the ground. What is left ends in the sea, outside India, in a closed lake, or dries up.

The river lines themselves are those of waters.json: `joins` follows its `rivers` and their `parts`, in the same order.
"""

from __future__ import annotations

import heapq
import json
import math
from collections import defaultdict
from pathlib import Path

from ..core.geo import MapProjection, ring_contains
from ..core.paths import WEB_DATA
from ..core.store import load_interim_payload, write_web
from .relief import cells_inside, grown, india_rings, runs

REQUIRES = ["relief_tiles", "outlines.json", "waters.json", "world.json"]
PRODUCES = ["raindrop.json"]

MARGIN = 3  # squares kept beyond the border: a valley along it is not cut off
WORK_MARGIN = 14  # ... and worked on
AROUND = [(0, -1), (1, -1), (1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1)]  # a digit of `flow`: the step (dx, dy), from the north clockwise
RIVER, SEA, LAKE, SALT, SAND, OUT = "r", "s", "l", "k", "d", "x"  # ... or where the drop stops; SALT: the Rann; OUT only while working
SEAS = {"Bay of Bengal": "s", "Arabian Sea": "a", "Gulf of Mannar": "g", "Andaman Sea": "i"}  # ... in the file
ABROAD = {"PK": "P", "CN": "C", "NP": "N", "BT": "T", "BD": "B", "MM": "M"}  # ... on the other side of the border

JOIN_KM = 0.6  # a river ends on another one if its line is this near
GAP_KM = 80  # how far the way on from a river that stops short is looked for
GAP_RISE_M, GAP_RISE = 25, 0.1  # ... and how high a rim it may cross, with a share of its height: in a gorge a square misses the bed
SAME_KM = 30  # a river that goes on under its own name this near is one river: its line is broken at reservoirs
MOUTH_KM = 8  # a river that stops this near the sea, or the border, ends there
SAND_KM = 24  # in the Thar a drop that meets no river on so long a way soaks into the sand

# Lakes without an outflow: what runs into them stays, and dries up or soaks away.
# https://en.wikipedia.org/wiki/Endorheic_basin#Asia, https://en.wikipedia.org/wiki/Pangong_Tso, https://en.wikipedia.org/wiki/Lake_Moriri,
# https://en.wikipedia.org/wiki/Tso_Kar, https://en.wikipedia.org/wiki/Aksai_Chin_Lake, https://en.wikipedia.org/wiki/Sambhar_Salt_Lake
CLOSED = {"Pangong Tso", "Spanggur Tso", "Tso Moriri", "Tso Kar", "Aksai Chin Lake", "Sambhar Salt Lake"}
# The Great and the Little Rann of Kutch, by eye (lon, lat): salt flats near sea level, flooded in the monsoon, where the Luni and the Banas
# end. https://en.wikipedia.org/wiki/Rann_of_Kutch
RANN = [(68.6, 23.9), (68.7, 24.3), (69.6, 24.35), (70.6, 24.45), (71.1, 24.75), (71.5, 24.6), (71.25, 24.1), (71.75, 23.9), (71.95, 23.5),
        (71.5, 23.1), (70.9, 23.05), (70.75, 23.3), (71.0, 23.6), (70.4, 23.85), (69.9, 23.75), (69.2, 23.8)]
RANN_M = 9
# The Thar: what the Aravalli hills, the Luni's basin and the canals of Punjab leave. Rain there seldom reaches a river.
THAR = [(69.4, 27.2), (70.2, 28.1), (71.9, 27.9), (72.9, 29.0), (73.4, 30.1), (74.6, 29.95), (75.6, 29.3), (75.9, 28.3), (75.2, 27.5), (74.4, 27.1),
        (73.4, 26.9), (72.6, 26.5), (71.8, 26.1), (71.2, 25.6), (70.6, 25.6), (70.1, 25.7), (70.0, 26.6), (69.5, 26.7)]


def decoded(flat, unit: float) -> list[tuple[float, float]]:
    out, x, y = [], 0, 0
    for k in range(0, len(flat), 2):
        x, y = x + flat[k], y + flat[k + 1]
        out.append((x * unit, y * unit))
    return out


def length(pts) -> float:
    return sum(math.dist(a, b) for a, b in zip(pts, pts[1:]))


class Ground:
    """The squares and their heights. `sea`: at or below 0 m and joined to the open sea."""

    def __init__(self, low, step: float):
        self.low, self.step, self.rows, self.cols = low, step, len(low), len(low[0])
        self.sea = self._sea()

    def _sea(self):
        sea = [bytearray(self.cols) for _ in range(self.rows)]
        edge = [(j, i) for j in range(self.cols) for i in (0, self.rows - 1)] + [(j, i) for i in range(self.rows) for j in (0, self.cols - 1)]
        todo = [(j, i) for j, i in edge if self.low[i][j] <= 0]
        for j, i in todo:
            sea[i][j] = 1
        while todo:
            j, i = todo.pop()
            for dj, di in AROUND[::2]:
                a, b = j + dj, i + di
                if 0 <= a < self.cols and 0 <= b < self.rows and not sea[b][a] and self.low[b][a] <= 0:
                    sea[b][a] = 1
                    todo.append((a, b))
        return sea

    def cell(self, x: float, y: float) -> tuple[int, int]:
        return min(self.cols - 1, max(0, int(x / self.step))), min(self.rows - 1, max(0, int(y / self.step)))

    def crossed(self, pts):
        """The squares a line goes through."""
        out = {self.cell(*pts[0]): None}
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            n = max(1, math.ceil(math.dist((ax, ay), (bx, by)) / (self.step / 3)))
            for k in range(1, n + 1):
                out[self.cell(ax + (bx - ax) * k / n, ay + (by - ay) * k / n)] = None
        return list(out)


def flow_of(ground: Ground, work, stops: dict) -> dict:
    """(col, row) → a digit of AROUND or a stop's letter, for every square of `work`. stops: (col, row) → letter."""
    low, heap, level, parent, order = ground.low, [], {}, {}, {}
    for (j, i), kind in stops.items():
        level[j, i] = 0 if kind == SEA else low[i][j]
        heapq.heappush(heap, (level[j, i], len(level), j, i))
    n = len(level)
    while heap:
        h, _, j, i = heapq.heappop(heap)
        order[j, i] = len(order)
        for d, (dj, di) in enumerate(AROUND):
            a, b = j + dj, i + di
            if not (0 <= a < ground.cols and 0 <= b < ground.rows) or not work[b][a] or (a, b) in level:
                continue
            level[a, b] = max(h, low[b][a])
            parent[a, b] = (d + 4) % 8  # back to where the water came up from
            n += 1
            heapq.heappush(heap, (level[a, b], n, a, b))
    out = dict(stops)
    for (j, i), back in parent.items():
        best, steepest = back, 0.0
        for d, (dj, di) in enumerate(AROUND):
            to = level.get((j + dj, i + di))
            if to is not None and (fall := (level[j, i] - to) / (1.4142 if d % 2 else 1)) > steepest:
                best, steepest = d, fall
        out[j, i] = str(best)
    return out


class Lines:
    """The river lines, findable by place."""

    def __init__(self, parts, size: float = 4.0):
        self.parts, self.size, self.at = parts, size, defaultdict(set)
        for q, pts in enumerate(parts):
            for v, ((ax, ay), (bx, by)) in enumerate(zip(pts or [], (pts or [])[1:])):
                for gx in range(int(min(ax, bx) // size), int(max(ax, bx) // size) + 1):
                    for gy in range(int(min(ay, by) // size), int(max(ay, by) // size) + 1):
                        self.at[gx, gy].add((q, v))

    def near(self, x: float, y: float, pad: float) -> list[tuple[float, int, int]]:
        """[(km, part, the vertex there or just below it)], the nearest first, each part once."""
        best, s = {}, self.size
        for gx in range(int((x - pad) // s), int((x + pad) // s) + 1):
            for gy in range(int((y - pad) // s), int((y + pad) // s) + 1):
                for q, v in self.at.get((gx, gy), ()):
                    (ax, ay), (bx, by) = self.parts[q][v], self.parts[q][v + 1]
                    dx, dy = bx - ax, by - ay
                    t = max(0.0, min(1.0, ((x - ax) * dx + (y - ay) * dy) / ((dx * dx + dy * dy) or 1)))
                    d = math.hypot(ax + t * dx - x, ay + t * dy - y)
                    if d <= pad and (q not in best or d < best[q][0]):
                        best[q] = (d, v + math.ceil(t - 1e-6))
        return sorted((d, q, v) for q, (d, v) in best.items())


def joined(parts, names, lines: Lines) -> list:
    """For every part the one it runs into, [part, vertex], or None: of several that start at its end the one of the same name, then the longest."""
    onward = []
    for q, pts in enumerate(parts):
        options = []
        for d, p, v in lines.near(*pts[-1], JOIN_KM) if pts else ():
            left = length(parts[p][v:])
            if p != q and (left > 1.5 * d + 0.2 or d < 0.1):  # where two lines end on one point, one goes on over the other's end
                options.append((left < 0.2, not (names[q] and names[p] == names[q]), -left, p, v))
        onward.append([[p, v] for *_, p, v in sorted(options)])
    # Never in a circle: a way that comes back to its own river is given up for the next best.
    join = [None] * len(parts)
    for q in sorted(range(len(parts)), key=lambda q: -length(parts[q] or [])):
        for p, v in onward[q]:
            at, seen = p, {q}
            while at is not None and at not in seen:
                seen.add(at)
                at = join[at] and join[at][0]
            if at is None:
                join[q] = [p, v]
                break
    return join


def way_on(ground: Ground, start, reached, ok):
    """Over the ground from a river that stops short: the squares to the first one for which ok((col, row)) holds, or None. reached: its own squares."""
    low, first = ground.low, ground.cell(*start)
    base, far = low[first[1]][first[0]], GAP_KM / ground.step
    heap, back, n = [(base, 0, first)], {first: None}, 0
    while heap:
        h, _, at = heapq.heappop(heap)
        if h > base + GAP_RISE_M + GAP_RISE * max(0, base):
            return None
        if at != first and ok(at):
            path = [at]
            while back[path[-1]] is not None:
                path.append(back[path[-1]])
            return path[::-1]
        for dj, di in AROUND:
            a, b = to = at[0] + dj, at[1] + di
            if to in back or not (0 <= a < ground.cols and 0 <= b < ground.rows) or math.dist(to, first) > far or to in reached:
                continue
            back[to] = at
            n += 1
            heapq.heappush(heap, (max(h, low[b][a]) if low[b][a] >= h - 1 else low[b][a], n, to))
    return None


ARMS = {"Ganga": "Hooghly"}  # as in ext/waters/model.js: where the river leaves India, its arm is the way to the sea inside


def arms(waters: dict, parts, names) -> list[list[int]]:
    """[part, vertex, arm's part, vertex]: a river that is left there for its arm, the nearest point to where the arm's line begins."""
    out = []
    for river, arm in ARMS.items():
        own, side = ([q for q, n in enumerate(names) if n == name and parts[q]] for name in (river, arm))
        if own and side:
            q, p = (max(qs, key=lambda q: length(parts[q])) for qs in (own, side))
            out.append([q, min(range(len(parts[q])), key=lambda v: math.dist(parts[q][v], parts[p][0])), p, 0])
    return out


def sea_name(lon: float, lat: float) -> str:
    """The sea off a place on India's coast. Limits: https://en.wikipedia.org/wiki/Bay_of_Bengal and https://en.wikipedia.org/wiki/Laccadive_Sea"""
    if lon > 91.5:  # the islands: along the middle of the Andamans, and of the Nicobars
        return "Andaman Sea" if lon > (92.66 + (lat - 11.7) * 0.14 if lat > 10 else 92.78 + (9.2 - lat) * 0.47) else "Bay of Bengal"
    if lat < 9.3 and lon > 77.55:
        return "Gulf of Mannar"
    return "Bay of Bengal" if lon > 77.55 and not (lat > 20 and lon < 78) else "Arabian Sea"


def country(lon: float, lat: float) -> str:
    """The neighbour a river leaves India into, by where that is."""
    if lat > 35.9 and lon > 75.2:
        return "CN"  # north of the Karakoram
    if lon < 77 and lat < 37.1:
        return "PK"
    if lat < 27.9 and lon > 92.65:
        return "MM"
    if lat < 26.65 and lon > 87.9:
        return "BD"
    if 79.9 < lon < 88.25 and lat < 30.5:
        return "NP"
    if 88.7 < lon < 92.2 and lat < 28.2:
        return "BT"
    return "CN"


def make(tiles: dict, outlines: dict, waters: dict, proj: MapProjection) -> dict:
    step, unit = tiles["low_km"], waters["unit"]
    ground = Ground(tiles["low"], step)
    own = cells_inside(india_rings(outlines), ground.cols, ground.rows, step)
    kept, work = grown(own, MARGIN), grown(own, WORK_MARGIN)
    india = lambda c: bool(own[c[1]][c[0]])
    rann, thar = ([proj(*p) for p in ring] for ring in (RANN, THAR))
    middle = lambda c: ((c[0] + 0.5) * step, (c[1] + 0.5) * step)

    # Natural Earth's coarse pieces lie outside India, except the Indus: it goes on below Bunji where OpenStreetMap's line stops.
    parts, names = [], []
    for r in waters["rivers"]:
        for flat in r["parts"]:
            parts.append(decoded(flat, unit) if r["source"] == "osm_rivers" or r["name"] == "Indus" else None)
            names.append(r["name"])
    lines = Lines(parts)
    join = joined(parts, names, lines)

    lakes, col = {}, {c: k for k, c in enumerate(waters["lake_columns"])}
    for l in waters["lakes"]:
        if l[col["name"]] in CLOSED:
            rings = [decoded(r, unit) for r in l[col["rings"]]]
            inside = cells_inside(rings, ground.cols, ground.rows, step)
            squares = {(j, i) for i, row in enumerate(inside) for a, k in zip(runs(row)[::2], runs(row)[1::2]) for j in range(a, a + k)}
            lakes.update(dict.fromkeys(squares | {c for r in rings for c in ground.crossed(r)}, l[col["name"]]))
    is_rann = lambda c: ground.low[c[1]][c[0]] <= RANN_M and ring_contains(rann, *middle(c))

    river_at = defaultdict(list)
    for q, pts in enumerate(parts):
        for c in ground.crossed(pts) if pts else ():
            river_at[c].append(q)

    def ends_at(c):
        """What stops water in this square, or None."""
        if c in lakes:
            return f"lake:{lakes[c]}"
        if is_rann(c):
            return "rann"
        if ground.sea[c[1]][c[0]]:
            return f"sea:{sea_name(*proj.inverse(*middle(c)))}"
        return None

    def leads_to(q):
        seen = set()
        while q is not None and q not in seen:
            seen.add(q)
            q = join[q] and join[q][0]
        return seen

    # Rivers that stop short, the longest first: on over the ground, to another river that does not come from here, or to an end.
    by_name = defaultdict(list)
    for q, name in enumerate(names):
        if name and parts[q]:
            by_name[name].append(q)
    end, gaps, reach = [None] * len(parts), {}, round(MOUTH_KM / step)
    for q in sorted((q for q, j in enumerate(join) if parts[q] and j is None), key=lambda q: -length(parts[q])):
        last = parts[q][-1]
        if names[q] == "Indus" and not own[ground.cell(*last)[1]][ground.cell(*last)[0]]:
            end[q] = "out:PK"
            continue
        c = ground.cell(*last)
        near = sorted((math.hypot(dj, di), c[0] + dj, c[1] + di) for dj in range(-reach, reach + 1) for di in range(-reach, reach + 1))
        near = [(d, (j, i)) for d, j, i in near if d <= reach and 0 <= j < ground.cols and 0 <= i < ground.rows]
        around = [a for d, a in near if d < 1.5]
        # Beside an end; or somewhat farther from the sea, but at its level.
        here = next((e for d, a in near if (e := ends_at(a)) and (d < 1.5 or e[:3] == "sea" and ground.low[c[1]][c[0]] <= 6)), None)
        if here:
            end[q] = here
            continue
        if not own[c[1]][c[0]] and not any(india(a) for a in around):
            end[q] = f"out:{country(*proj.inverse(*last))}"
            continue
        again = min(((math.dist(last, parts[p][0]), p) for p in by_name.get(names[q], ()) if p != q and q not in leads_to(p)), default=(math.inf, 0))
        if again[0] <= SAME_KM:  # the same river goes on below a reservoir
            join[q], gaps[q] = [again[1], 0], []
            continue
        good = lambda a: ends_at(a) or not work[a[1]][a[0]] or any(q not in leads_to(p) for p in river_at.get(a, ()))
        path = way_on(ground, last, set(ground.crossed(parts[q])) - {c}, good)
        if path is None:
            abroad = next((a for _, a in near if not india(a)), None)
            end[q] = "sand" if ring_contains(thar, *last) else f"out:{country(*proj.inverse(*middle(abroad)))}" if abroad else "dry"
            continue
        goal = path[-1]
        here = ends_at(goal) or (not work[goal[1]][goal[0]] and f"out:{country(*proj.inverse(*middle(goal)))}")
        way = [middle(a) for a in path[1:]]
        if here:
            end[q] = here
        else:
            for _, p, v in lines.near(*middle(goal), step * 1.5):
                if q not in leads_to(p):
                    join[q] = [p, v]
                    break
            else:
                end[q] = "dry"
                continue
            way.pop()
        gaps[q] = [round(k / unit) for pt in way for k in pt]

    # The ground: every square with a river, the sea, a closed lake or the edge of the work is a place to stop.
    stops = {}
    for i, row in enumerate(work):
        for j, on in enumerate(row):
            if not on:
                continue
            c = (j, i)
            if c in lakes:
                stops[c] = LAKE
            elif is_rann(c):
                stops[c] = SALT
            elif ground.sea[i][j]:
                stops[c] = SEA
            elif c in river_at:
                stops[c] = RIVER
            elif any(0 <= i + di < ground.rows and 0 <= j + dj < ground.cols and not work[i + di][j + dj] for dj, di in AROUND):
                stops[c] = OUT
    flow = flow_of(ground, work, stops)
    dry_up(flow, lambda c: ring_contains(thar, *middle(c)), round(SAND_KM / step))

    def letter(j, i):
        d = flow.get((j, i), OUT)
        if d in "01234567":
            dj, di = AROUND[int(d)]
            if kept[i + di][j + dj]:
                return d
            d = OUT  # the way goes on beyond the squares of the file
        if d == SEA:
            return SEAS[sea_name(*proj.inverse(*middle((j, i))))]
        return ABROAD[country(*proj.inverse(*middle((j, i))))] if d == OUT else d

    text = "".join(letter(j, i) for i, row in enumerate(kept) for j, on in enumerate(row) if on)
    ends = sorted({e for e in end if e})
    joins = []
    for q, pts in enumerate(parts):
        if pts is None:
            joins.append(None)
        else:
            head = join[q] or [-1 - ends.index(end[q])]
            joins.append([*head, *([] if q not in gaps else [gaps[q]])])
    return {"step_km": step, "cols": ground.cols, "rows": ground.rows, "india": [runs(r) for r in kept], "flow": text,
            "unit": unit, "ends": ends, "joins": joins, "arms": arms(waters, parts, names)}


def dry_up(flow: dict, arid, steps: int) -> None:
    """Ends, in arid country, every way of more than `steps` squares to a river: a square a multiple of `steps` from its end soaks the water up."""
    far = {}
    for c in flow:
        way = []
        while c not in far and flow.get(c, OUT) in "01234567":
            way.append(c)
            dj, di = AROUND[int(flow[c])]
            c = (c[0] + dj, c[1] + di)
        n = far.get(c, 0)
        for c in reversed(way):
            far[c] = n = n + 1
    for c, n in far.items():
        if n % steps == 0 and arid(c):
            flow[c] = SAND


def build() -> None:
    payload = load_interim_payload("relief_tiles")
    outlines, waters, world = (json.loads((WEB_DATA / f).read_text()) for f in ("outlines.json", "waters.json", "world.json"))
    p = world["projection"]
    proj = MapProjection(p["min_x"], p["max_y"], p["margin"])
    got = make(payload["data"], outlines, waters, proj)
    write_web("raindrop.json", {
        "version": 1, "vintage": payload.get("vintage"), "sources": ["relief_tiles", "india_boundaries", "osm_rivers"],
        "rule": f"Worked out from heights in squares of {got['step_km']:g} km and the rivers mapped in OpenStreetMap: rain runs to the steepest square beside "
                "it until it meets a river, and each river runs into the one its line ends on. A model, not a survey: near a ridge, and in flat "
                "or dry country, real water can take another way.",
        **got})
    print(f"    {len(got['flow'])} squares, {sum(j is not None for j in got['joins'])} pieces of river, {len(got['ends'])} kinds of end")


# ------------------------------------------------------------------ check


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "raindrop.json"
    if not path.exists():
        return [("NOTE", "raindrop.json not built (Follow a raindrop needs it; run: build raindrop)")]
    d = json.loads(path.read_text())
    if d.get("version") != 1:
        return [("FAIL", "raindrop.json: version is not the contract's")]
    if len(d["india"]) != d["rows"] or any(len(r) % 2 or r and r[-2] + r[-1] > d["cols"] for r in d["india"]):
        return [("FAIL", f"raindrop.json: `india` is not runs of cells in {d['rows']} rows")]
    n = sum(sum(r[1::2]) for r in d["india"])
    letters = set("01234567") | {RIVER, LAKE, SALT, SAND} | set(SEAS.values()) | set(ABROAD.values())
    if len(d["flow"]) != n or not set(d["flow"]) <= letters:
        return [("FAIL", f"raindrop.json: {len(d['flow'])} directions for {n} squares, or one that the contract does not have")]
    # Every way over the ground comes to an end.
    at, k = {}, 0
    for i, r in enumerate(d["india"]):
        for a, m in zip(r[::2], r[1::2]):
            for j in range(a, a + m):
                at[j, i] = d["flow"][k]
                k += 1
    good = set()
    for c in at:
        way = []
        seen = set()
        while c not in good and at.get(c, "x") in "01234567":
            if c in seen:
                return [("FAIL", f"raindrop.json: the water runs in a circle at square {c}")]
            seen.add(c)
            way.append(c)
            dj, di = AROUND[int(at[c])]
            c = (c[0] + dj, c[1] + di)
        if c not in at:
            return [("FAIL", f"raindrop.json: the way from square {way[0]} leaves the file")]
        good.update(way)
    waters = Path(web_dir) / "waters.json"
    if waters.exists():
        sizes = [len(p) // 2 for r in json.loads(waters.read_text())["rivers"] for p in r["parts"]]
        joins = d["joins"]
        if len(joins) != len(sizes):
            return [("FAIL", f"raindrop.json: joins for {len(joins)} pieces of river, waters.json has {len(sizes)} (rebuild: build raindrop)")]
        done = set()
        for q, j in enumerate(joins):
            seen = set()
            while j is not None and q not in done and j[0] >= 0:
                if q in seen or joins[j[0]] is None or not 0 <= j[1] < sizes[j[0]]:
                    return [("FAIL", f"raindrop.json: river piece {q} joins in a circle, or a place that is not there (rebuild: build raindrop)")]
                seen.add(q)
                q, j = j[0], joins[j[0]]
            if j is not None and j[0] < 0 and -1 - j[0] >= len(d["ends"]):
                return [("FAIL", f"raindrop.json: river piece {q} has an end that `ends` does not have")]
            done |= seen
    return [("PASS", f"raindrop.json: the way of the water on {n} squares of {d['step_km']:g} km, {path.stat().st_size / 1e3:.0f} kB")]
