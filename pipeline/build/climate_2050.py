"""Each city and district in the past, now and around 2050, and the city whose climate of now is most like it → climate_2050.json
(docs/DATA_CONTRACTS.md). Shown by web/js/ext/explore/future.js.

A city has the figures of the 0.25-degree square (about 28 km) it lies in, a district the mean of the squares under its hexes. "Now" is the
mean of the two ways emissions may go, which hardly differ before 2040. Rain is only given as a change: in the mountains the amounts
of the models are far from the measured ones.

The twin of a place is the city with the smallest distance between its climate of now and the place's around 2050. The distance is in °C:
the root of the sum of
  * the mean square difference of the four seasons' day and night temperatures,
  * the mean square difference in hot days and warm nights, 20 days counting as 1 °C,
  * the mean square difference in the four seasons' rain, twice as much rain counting as 3 °C (25 mm are added to each, so that dry
    seasons do not decide).
These weights are our own choice. A twin is at least 100 km away, because a city's neighbours are like it in any year. Places where the models' rain is over 1.6
times the measured one, or under 1/1.6 of it, have no twin and are none.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

from ..core.geo import MapProjection
from ..core.hexgrid import HexGrid
from ..core.paths import WEB_DATA
from ..core.store import load_interim_payload, write_web

REQUIRES = ["climate_2050", "world.json", "counties.json", "cities.json", "lenses.json"]
PRODUCES = ["climate_2050.json"]

WAYS = {"fall": "ssp126", "rise": "ssp370"}
PAST, NOW, THEN = "historical.1995-2014", "2020-2039", "2040-2059"
RANGE = ("p10", "median", "p90")
DAYS_PER_DEGREE = 20
DEGREES_PER_DOUBLING = 3
RAIN_FLOOR = 25
APART_KM = 100
RAIN_OFF = 1.6
CLOSE, FAR = 1.5, 2.5  # °C: up to CLOSE the two are much alike; over FAR nothing in India is like it
MODELS = {"fall": 27, "rise": 24}  # so many at least are behind each figure: the attribute models_in_ensemble of the files
GROUND = ("hd35", "tr26")
SEASONS = ("tasmax", "tasmin")


class Squares:
    """The grid, and the mean of a field over a place's squares."""

    def __init__(self, data: dict, grid: HexGrid, proj: MapProjection):
        self.at = {tuple(c): i for i, c in enumerate(data["cells"])}
        self.fields, self.grid, self.proj = data["fields"], grid, proj

    def under(self, x: float, y: float) -> int | None:
        lon, lat = self.proj.inverse(x, y)
        return self.at.get((round(lat * 4), round(lon * 4)))

    def of_hexes(self, hexes: list[int]) -> list[int]:
        """The squares under each hex's centre and six points around it, as often as they are hit."""
        out = []
        for i in hexes:
            x, y = self.grid.center(*self.grid.col_row(i))
            points = [(x, y)] + [(x + self.grid.radius / 2 * math.cos(math.pi / 3 * k), y + self.grid.radius / 2 * math.sin(math.pi / 3 * k)) for k in range(6)]
            out += [s for p in points if (s := self.under(*p)) is not None]
        return out

    def mean(self, key: str, squares: list[int]) -> list[float]:
        """One figure for each season of the field (one for a year's)."""
        return [sum(season[s] for s in squares) / len(squares) for season in self.fields[key]]


def climate(sq: Squares, squares: list[int]) -> dict:
    """What the page shows of a place, and what its twin is looked for with."""
    get = lambda v, when, p: sq.mean(f"{v}.{when}.{p}", squares)  # noqa: E731
    both = lambda v, p: [(a + b) / 2 for a, b in zip(*(get(v, f"{s}.{NOW}", p) for s in WAYS.values()))]  # noqa: E731
    row = lambda v, when: [get(v, when, p)[0] for p in RANGE]  # noqa: E731
    shown = {k: [row(v, PAST), [both(v, p)[0] for p in RANGE], *(row(v, f"{s}.{THEN}") for s in WAYS.values())] for k, v in (("hot", "hd35"), ("warm", "tr26"))}
    shown["temp"] = [[t / 10 for t in r] for r in (row("tas", PAST), [both("tas", p)[0] for p in RANGE], *(row("tas", f"{s}.{THEN}") for s in WAYS.values()))]
    shown["rain"] = [[both("prpercnt", p)[0] for p in RANGE], *(row("prpercnt", f"{s}.{THEN}") for s in WAYS.values())]

    def sense(figure, p):
        return ([t / 10 for v in SEASONS for t in figure(v, p)], [figure(v, p)[0] for v in GROUND], [math.log2(mm + RAIN_FLOOR) for mm in figure("pr", "median")])
    return {"shown": shown, "rain_mm": sum(get("pr", PAST, "median")), "now": sense(both, "median"),
            "then": {w: [sense(lambda v, p, s=s: get(v, f"{s}.{THEN}", p), p) for p in RANGE] for w, s in WAYS.items()}}


def apart(a: tuple, b: tuple) -> float:
    square = lambda p, q, scale: sum(((x - y) * scale) ** 2 for x, y in zip(p, q)) / len(p)  # noqa: E731
    return math.sqrt(square(a[0], b[0], 1) + square(a[1], b[1], 1 / DAYS_PER_DEGREE) + square(a[2], b[2], DEGREES_PER_DOUBLING))


def build() -> None:
    read = lambda name: json.loads((WEB_DATA / name).read_text(encoding="utf-8"))  # noqa: E731
    world, counties, cities = read("world.json"), read("counties.json"), read("cities.json")
    measured = next(l["values"] for l in read("lenses.json")["lenses"] if l["id"] == "rainfall")
    grid, proj = HexGrid(**world["grid"]), MapProjection(*(world["projection"][k] for k in ("min_x", "max_y", "margin")))
    payload = load_interim_payload("climate_2050")
    sq = Squares(payload["data"], grid, proj)

    def place(squares, hexes, x, y):
        if not squares:
            return None
        rain = [measured[h] for h in hexes if measured[h]]
        c = climate(sq, squares) | {"x": x, "y": y}
        off = c["rain_mm"] * len(rain) / sum(rain) if rain else math.inf
        return c | {"trusted": 1 / RAIN_OFF <= off <= RAIN_OFF}

    towns = [place([s] if (s := sq.under(c["x"], c["y"])) is not None else [], [c["cell"]], c["x"], c["y"]) for c in cities]
    hexes: list[list[int]] = [[] for _ in world["counties"]]
    for i, d in enumerate(world["county"]):
        if d >= 0:
            hexes[d].append(i)
    cell = counties["columns"].index("cell")
    for d, r in enumerate(counties["rows"]):
        if not hexes[d] and r[cell] is not None:
            hexes[d] = [r[cell]]  # smaller than a hex: the one it lies in
    middle = lambda hs: [sum(grid.center(*grid.col_row(h))[k] for h in hs) / len(hs) for k in (0, 1)]  # noqa: E731
    lands = [place(sq.of_hexes(hs), hs, *middle(hs)) if hs else None for hs in hexes]

    could = [(i, t) for i, t in enumerate(towns) if t and t["trusted"]]

    def twins(p):
        """{way: {"at": [[city, distance] or null for the cool end, the middle and the warm end of the models], "own": distance to its own climate of now}}"""
        if not p["trusted"]:
            return None
        near = [(i, t) for i, t in could if math.hypot(t["x"] - p["x"], t["y"] - p["y"]) >= APART_KM]
        out = {}
        for way, ends in p["then"].items():
            found = [min(((apart(e, t["now"]), i) for i, t in near), default=(math.inf, -1)) for e in ends]
            out[way] = {"at": [[i, round(d, 1)] if round(d, 1) <= FAR else None for d, i in found], "own": round(apart(ends[1], p["now"]), 1)}
        return out

    def row(p):
        return p and {**{k: [[round(v, 1 if k == "temp" else None) for v in r] for r in rows] for k, rows in p["shown"].items()}, "twin": twins(p)}

    doc = {"version": 1, "vintage": payload.get("vintage"), "sources": ["climate_2050", "cru_cl2"],
           "periods": [[1995, 2014], [2020, 2039], [2040, 2059]], "models": MODELS, "close": CLOSE, "far": FAR, "apart_km": APART_KM,
           "cities": {c["id"]: row(t) for c, t in zip(cities, towns)}, "city_ids": [c["id"] for c in cities], "districts": [row(p) for p in lands]}
    some = [p for p in doc["cities"].values() if p]
    print(f"    {len(some)} cities and {sum(p is not None for p in doc['districts'])} districts; of the cities "
          f"{sum(p['twin'] is None for p in some)} without a twin for their rain, {sum(bool(p['twin'] and not p['twin']['rise']['at'][1]) for p in some)} unlike any other")
    write_web("climate_2050.json", doc)


def check(web_dir) -> list[tuple[str, str]]:
    path = Path(web_dir) / "climate_2050.json"
    if not path.exists():
        return [("NOTE", "climate_2050.json missing; 'Your city in 2050' cannot open")]
    d = json.loads(path.read_text(encoding="utf-8"))
    n, bad = len(d["city_ids"]), []

    def sound(p):
        in_order = all(len(r) == 3 and r == sorted(r) for k in ("hot", "warm", "temp", "rain") for r in p[k])
        days = all(0 <= v <= 366 for k in ("hot", "warm") for r in p[k] for v in r)
        twins = p["twin"] is None or all(t is None or 0 <= t[0] < n and 0 <= t[1] <= d["far"] for w in ("fall", "rise") for t in p["twin"][w]["at"])
        return in_order and days and twins and [len(p[k]) for k in ("hot", "warm", "temp", "rain")] == [4, 4, 4, 3]

    for name, p in [*d["cities"].items(), *enumerate(d["districts"])]:
        if p is not None and not sound(p):
            bad.append(name)
    for name, ids in (("cities.json", list(d["cities"])), ("world.json", d["districts"])):
        other = Path(web_dir) / name
        if other.exists():
            doc = json.loads(other.read_text(encoding="utf-8"))
            if (name == "cities.json" and [c["id"] for c in doc] != ids) or (name == "world.json" and len(doc["counties"]) != len(ids)):
                bad.append(f"not the places of {name}")
    if list(d["cities"]) != d["city_ids"]:
        bad.append("city_ids")
    return [("FAIL", f"climate_2050.json: {len(bad)} malformed ({bad[:5]})") if bad else
            ("PASS", f"climate_2050.json: {sum(p is not None for p in d['cities'].values())} cities and {sum(p is not None for p in d['districts'])} districts around 2050")]
