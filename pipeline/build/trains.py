"""Every train of the timetable with its way through India, minute by minute → trains.json (docs/DATA_CONTRACTS.md).

The source (`train_timetable`) has the time at every station a train stops at or passes, so a train between two of them is where the time says,
on the straight line between them. A few positions and times in it are wrong; what a train cannot have done is dropped (`clean`).
Specials (numbers that begin with 0, which ran for a season) and slip coaches (carried by another train) are left out. Nothing is drawn outside India.
The browser moves them by the clock (web/js/ext/moving/).
"""

from __future__ import annotations

import heapq
import json
import math
import re
from collections import Counter, defaultdict
from itertools import accumulate
from pathlib import Path

from ..core.geo import MapProjection, Shape
from ..core.paths import WEB_DATA
from ..core.store import load_interim_payload, write_web
from .outlines import points, rings_from
from .sites import edge_distance

REQUIRES = ["train_timetable", "outlines.json", "transport.json", "world.json"]
PRODUCES = ["trains.json"]

DAY = 1440
OFF_KM = 2  # a station that is passed is left out if the train is no farther than this from where the line without it puts it
TOP_KMH = 160  # the fastest train of 2016, the Gatimaan Express
BORDER_KM = 2  # a station this close to the border is India's (Attari, Petrapole): the outline and the position are both rough
GAP_KM = 15  # where a train has no time at any station for longer than this, it follows the railway between the two
LINK_KM = 40  # two stations farther apart than this are not joined on the map of the lines
KINDS = {  # the source's types as four groups
    "fast": ("Raj", "Shtb", "JShtb", "Drnt"),
    "superfast": ("SF", "SKr", "GR"),
    "express": ("Exp", "Mail", ""),
    "local": ("Pass", "MEMU", "DEMU", "Hyd", "Del", "Klkt", "Toy"),
}
KIND_OF = {t: i for i, ts in enumerate(KINDS.values()) for t in ts}
WORDS = {"EXP": "Express", "EXP.": "Express", "EXPRES": "Express", "PASS": "Passenger", "PASS.": "Passenger", "SF": "Superfast", "JN": "Junction", "JN.": "Junction",
         "RD": "Road", "CANTT": "Cantt", "WKLY": "Weekly", "AC": "AC", "MEMU": "MEMU", "DEMU": "DEMU", "DMU": "DMU", "EMU": "EMU", "MMTS": "MMTS", "MG": "MG",
         "CST": "CST", "LTT": "LTT", "KSR": "KSR", "H.NIZAMUDDIN": "Hazrat Nizamuddin", "HYB": "Hyderabad", "MUM": "Mumbai", "KOL": "Kolkata"}


def tidy(text: str) -> str:
    """"HOWRAH - PUNE AC Duronto Exp" → "Howrah – Pune AC Duronto Express"."""
    out = []
    for w in re.sub(r"\s*-\s*", " – ", text.replace("*", " ")).split():
        up = w.upper()
        out.append(WORDS[up] if up in WORDS else re.sub(r"[A-Za-z]+", lambda m: m[0].capitalize(), w) if w == up and len(w) > 1 or w == w.lower() else w)
    return " ".join(out)


def clean(calls: list, at: dict) -> list[list]:
    """[[station, arrives, leaves], …] in minutes after the midnight of the first day: the calls with a place, without those that go back in time
    or lie where the train cannot have been."""
    way: list[list] = []
    for code, day, a, d in calls:
        if code not in at:
            continue
        a, d = a + (day - 1) * DAY, d + (day - 1) * DAY
        if d < a:
            d += DAY  # it stands there over midnight
        if way and a < way[-1][2]:  # the day is one too low in places
            a, d = a + DAY, d + DAY
            if a - way[-1][2] > DAY / 4:
                continue
        if d - a > DAY / 2 or (way and way[-1][0] == code):
            continue
        way.append([code, a, d])

    def can(p, q) -> bool:
        km = math.dist(at[p[0]], at[q[0]])
        return km <= TOP_KMH * (q[1] - p[2] + 2) / 60 + 1  # the times are whole minutes

    k = 1
    while k < len(way):
        p, q = way[k - 1], way[k]
        after = way[k + 1] if k + 1 < len(way) else None
        if can(p, q):
            # There and back again: a position that is wrong, but near enough for the time.
            if after and math.dist(at[p[0]], at[q[0]]) + math.dist(at[q[0]], at[after[0]]) > 4 * math.dist(at[p[0]], at[after[0]]) + 60:
                del way[k]
                continue
            k += 1
        elif (k == 1 or can(way[k - 2], q)) and not (after and can(p, after)):
            del way[k - 1]  # it was the one before
            k = max(1, k - 1)
        else:
            del way[k]
    return way


def thin(way: list, at: dict, off: float = OFF_KM) -> list[list]:
    """Without the stations it only passes where leaving them out moves the train by no more than `off` km at any time."""
    keep = {0, len(way) - 1} | {i for i, (_, a, d) in enumerate(way) if d > a}

    def split(i, j):
        if j - i < 2:
            return
        (c0, _, t0), (c1, t1, _) = way[i], way[j]
        (x0, y0), (x1, y1) = at[c0], at[c1]
        worst, where = off, None
        for k in range(i + 1, j):
            f = (way[k][1] - t0) / (t1 - t0) if t1 > t0 else 0
            e = math.dist(at[way[k][0]], (x0 + (x1 - x0) * f, y0 + (y1 - y0) * f))
            if e > worst:
                worst, where = e, k
        if where is not None:
            keep.add(where)
            split(i, where)
            split(where, j)

    firm = sorted(keep)
    for i, j in zip(firm, firm[1:]):
        split(i, j)
    return [way[i] for i in sorted(keep)]


def lines(ways: list, at: dict) -> list[tuple[str, str]]:
    """The railway as pairs of stations next to each other. A pair that only skips a station between them is left out."""
    used = Counter()
    for way in ways:
        for p, q in zip(way, way[1:]):
            if math.dist(at[p[0]], at[q[0]]) <= LINK_KM:
                used[tuple(sorted((p[0], q[0])))] += 1
    near = defaultdict(set)
    for a, b in used:
        near[a].add(b)
        near[b].add(a)
    out = []
    for a, b in sorted(used):
        d = math.dist(at[a], at[b])
        if not any(math.dist(at[a], at[m]) + math.dist(at[m], at[b]) < 1.08 * d + 0.3 for m in near[a] & near[b]):
            out.append((a, b))
    return out


class Railway:
    """The shortest way along the lines between two stations."""

    def __init__(self, pairs: list, at: dict):
        self.at, self.near, self.known = at, defaultdict(list), {}
        for a, b in pairs:
            km = math.dist(at[a], at[b])
            self.near[a].append((b, km))
            self.near[b].append((a, km))

    def between(self, a: str, b: str, most: float) -> list[tuple[str, float]]:
        """The stations from a to b with how far along they are, without a and b; [] if there is no way of at most `most` km."""
        if (a, b) not in self.known:
            goal, best, back, heap = self.at[b], {a: 0.0}, {}, [(0.0, a)]
            while heap:
                _, c = heapq.heappop(heap)
                if c == b:
                    break
                for n, km in self.near[c]:
                    far = best[c] + km
                    if far < best.get(n, math.inf) and far + math.dist(self.at[n], goal) <= most:
                        best[n], back[n] = far, c
                        heapq.heappush(heap, (far + math.dist(self.at[n], goal), n))
            way, c = [], b
            while c in back:
                c = back[c]
                way.append((c, best[c]))
            self.known[a, b] = [(c, far / best[b]) for c, far in reversed(way[:-1])]
        return self.known[a, b]


def along(way: list, at: dict, railway: Railway) -> list[list]:
    """The way with the stations it must have passed where the timetable names none for more than GAP_KM, at an even speed."""
    out = way[:1]
    for p, q in zip(way, way[1:]):
        km = math.dist(at[p[0]], at[q[0]])
        if km > GAP_KM:
            for c, f in railway.between(p[0], q[0], 1.5 * km):
                t = p[2] + (q[1] - p[2]) * f
                out.append([c, t, t])
        out.append(q)
    return out


def slow_enough(way: list, at: dict) -> list[list]:
    """Without the stations that would have a train of whole minutes race: small errors of the source that add up."""
    way, k = list(way), 1
    while k < len(way):
        if math.dist(at[way[k - 1][0]], at[way[k][0]]) > reach(way[k][1] - way[k - 1][2]):
            del way[k if k < len(way) - 1 else k - 1]
            k = max(1, k - 1)
        else:
            k += 1
    return way


def reach(minutes: float) -> float:
    """How far a train gets between two times in whole minutes, km."""
    return TOP_KMH * (minutes + 3) / 60 + 1


def line_order(pairs: list, at: dict) -> dict[str, int]:
    """Numbers for the stations that run on along the lines, so that the next station is mostly the next number: the file gets a third smaller."""
    near = defaultdict(list)
    for a, b in pairs:
        near[a].append(b)
        near[b].append(a)
    order: dict[str, int] = {}
    for first in sorted(at, key=lambda c: (len(near[c]) != 1, c)):
        todo = [first]
        while todo:
            c = todo.pop()
            if c not in order:
                order[c] = len(order)
                todo += sorted((n for n in near[c] if n not in order), key=lambda n: (-math.dist(at[c], at[n]), n))
    return order


def build() -> None:
    payload = load_interim_payload("train_timetable")
    d = payload["data"]
    world, outlines, transport = (json.loads((WEB_DATA / f).read_text(encoding="utf-8")) for f in ("world.json", "outlines.json", "transport.json"))
    proj = MapProjection(*(world["projection"][k] for k in ("min_x", "max_y", "margin")))
    india = Shape(rings_from([points(flat) for a, b, flat in outlines["lines"] if (a >= 0) != (b >= 0)]))
    known = {r[2]: r for r in transport["stations"]}  # Wikidata's: better names, and positions where the timetable has none
    at, names = {}, {}
    for code, s in d["stations"].items():
        w = known.get(code)
        if not s["at"] and not w:
            continue
        x, y = proj(*s["at"]) if s["at"] else (w[5], w[6])
        if india.contains(x, y) or edge_distance(india.rings, x, y) <= BORDER_KM:
            at[code], names[code] = (round(x, 1), round(y, 1)), w[1] if w else tidy(s["name"])
    ways, left = [], Counter()
    for t in d["trains"]:
        if t["number"].startswith("0") or not t["number"].isdigit():
            left["special or slip"] += 1
            continue
        way = clean(t["calls"], at)
        if len(way) < 2 or way[-1][1] <= way[0][2] or len(way) < 0.6 * len(t["calls"]):
            left["without a way"] += 1
            continue
        ways.append((t, way))
    joined = lines([w for _, w in ways], at)
    railway = Railway(joined, at)
    ways = [(t, [[c, math.floor(a), math.floor(b)] for c, a, b in thin(along(w, at, railway), at)]) for t, w in ways]
    ways = [(t, slow_enough(w, at)) for t, w in ways]
    used = {c for _, w in ways for c, _, _ in w} | {c for pair in joined for c in pair}
    index = line_order(joined, {c: at[c] for c in sorted(used)})
    trains = []
    for t, way in ways:
        stops, runs, halts, last, now = [], [], [], 0, way[0][2]
        for c, a, b in way:
            stops.append(index[c] - last)
            runs.append(max(0, a - now))
            halts.append(b - a)
            last, now = index[c], b
        runs[0] = halts[0] = halts[-1] = 0  # it is there from when it leaves until it arrives
        trains.append([t["number"], tidy(t["name"]), KIND_OF[t["type"]], t["km"] or None, way[0][2] % DAY, stops, runs, halts])
    print(f"    {len(trains)} trains, {len(used)} stations, {sum(len(t[5]) for t in trains)} positions; left out: {dict(left)}")
    write_web("trains.json", {"version": 1, "vintage": payload.get("vintage"), "sources": ["train_timetable"], "year": 2016, "kinds": list(KINDS),
                              "stations": [[c, names[c], *at[c], known[c][0] if c in known else None] for c in index], "lines": [i for a, b in joined for i in (index[a], index[b])],
                              "trains": trains}, ascii=False)


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "trains.json"
    if not path.exists():
        return [("NOTE", "trains.json missing; the trains cannot be played")]
    d, w = json.loads(path.read_text(encoding="utf-8")), json.loads((Path(web_dir) / "world.json").read_text())
    st, bad = d["stations"], []
    bad += [s[0] for s in st if not (s[0] and s[1] and 0 <= s[2] <= w["width"] and 0 <= s[3] <= w["height"])]
    if len(d["lines"]) % 2 or any(not 0 <= i < len(st) for i in d["lines"]):
        bad.append("the lines")
    for number, name, kind, km, start, steps, runs, halts in d["trains"]:
        stops = list(accumulate(steps))
        ok = (number and name and 0 <= kind < len(d["kinds"]) and (km is None or km > 0) and 0 <= start < DAY and len(stops) == len(runs) == len(halts) >= 2
              and all(0 <= i < len(st) for i in stops) and all(type(v) is int and v >= 0 for v in runs + halts) and sum(runs) > 0)
        if not (ok and all(math.dist(st[a][2:4], st[b][2:4]) <= reach(t) for a, b, t in zip(stops, stops[1:], runs[1:]))):
            bad.append(number)
    if len({t[0] for t in d["trains"]}) != len(d["trains"]):
        bad.append("numbers repeat")
    return [("FAIL", f"trains.json: {len(bad)} malformed ({bad[:5]})") if bad or not d["trains"]
            else ("PASS", f"trains.json: {len(d['trains'])} trains of {d['year']}, {len(st)} stations, {path.stat().st_size / 1e6:.2f} MB")]
