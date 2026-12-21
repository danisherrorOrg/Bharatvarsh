"""Placing point sites (power plants, coalfields, ports, airports, wonders) on the India hex map.

A helper, not a builder (no build()). Shared by resources, infrastructure and wonders so every site layer
answers "which hex, which state, which district, which city" the same way:

* `cell`: the Indian land cell (`owner >= 0`) at the point, else the nearest one within `rings` hexes (a port on
  a bay, an offshore field), else -1 (the site is not on the map). x/y stay the true position until `settle`.
* `state`: the abbr of the state/UT whose official outline (geoBoundaries ADM1, `india_boundaries`) holds the point,
  else of the state/UT that owns the cell. A 16 km hex near a state border can belong to the neighbouring state
  (Farakka's power station falls in a hex of Jharkhand), so `locate` also moves such a site to the nearest adjacent
  hex of its own state, if there is one; `cell`, and so per-state sums by cell, then agree with `state`.
* `county`: the district code at the cell's centre (world.json `counties[].code`), or None.
* `cbsa`: the id of the cities.json city (Urban Agglomeration or town) whose footprint holds the cell, the most
  populous one if several do, or None. The key keeps its usaciv name so the front end reads it unchanged.
"""

from __future__ import annotations

import json
import math

from ..core.geo import MapProjection, Shape, ShapeIndex
from ..core.hexgrid import HexGrid
from ..core.paths import WEB_DATA
from ..core.store import load_interim


class StateOf:
    """The state/UT (owner index) whose official outline holds a map point, or -1."""

    def __init__(self, sites: "Sites", boundaries: dict):
        order = {code: i for i, code in enumerate(sites.state_codes)}
        st = [s for s in boundaries["states"] if s["code"] in order]
        self.owner = [order[s["code"]] for s in st]
        self.index = ShapeIndex([Shape([[sites.proj(lon, lat) for lon, lat in r] for r in s["rings"]]) for s in st])

    def __call__(self, x: float, y: float) -> int:
        k = self.index.locate(x, y)
        return self.owner[k] if k >= 0 else -1


class Sites:
    def __init__(self, world: dict, cities: list[dict] | None = None):
        self.proj = MapProjection(**world["projection"])
        self.grid = HexGrid(**world["grid"])
        self.owner, self.county, self.codes = world["owner"], world["county"], world["counties"]
        self.state_codes = world["states"]
        self.abbrs = [code.split("-", 1)[1] for code in world["states"]]
        self._state_of: StateOf | None = None
        if cities is None:
            path = WEB_DATA / "cities.json"
            cities = json.loads(path.read_text()) if path.exists() else []
        self.city_of: dict[int, str] = {}
        self.city_xy = {c["id"]: (c["x"], c["y"]) for c in cities if "x" in c}
        self.city_pop = {c["id"]: c.get("population") or 1 for c in cities}
        for c in sorted(cities, key=lambda c: c.get("population") or 0):  # the most populous city wins a shared cell
            for cell in c.get("footprint") or [c["cell"]]:
                self.city_of[cell] = c["id"]

    def land_cell(self, x: float, y: float, rings: int = 1, only: int | None = None) -> int:
        """The Indian land cell at x/y, else the nearest one in the first ring (up to `rings`) holding any; -1.
        With `only` (an owner index), only that state's/UT's land counts."""
        grid, owner = self.grid, self.owner
        ok = (lambda o: o >= 0) if only is None else (lambda o: o == only)
        cell = grid.cell_at(x, y)
        if cell < 0:
            return -1
        if ok(owner[cell]):
            return cell
        seen, frontier = {cell}, [cell]
        for _ in range(rings):
            ring = list(dict.fromkeys(n for c in frontier for n in grid.neighbours(c) if n not in seen))
            seen.update(ring)
            land = [n for n in ring if ok(owner[n])]
            if land:
                return min(land, key=lambda n: math.dist(grid.center(*grid.col_row(n)), (x, y)))
            frontier = ring
        return -1

    def state_of(self, x: float, y: float) -> int:
        """The owner index of the state/UT whose official outline holds x/y, or -1 (sea, abroad)."""
        if self._state_of is None:
            self._state_of = StateOf(self, load_interim("india_boundaries"))
        return self._state_of(x, y)

    def locate(self, x: float, y: float, rings: int = 1, state: str | None = None) -> int:
        """`land_cell`, then moved to the nearest adjacent hex of the site's own state when the cell belongs to
        another state (see the module docstring). The own state is `state` (an abbr: the state a source files the
        site under) when given, else the one whose official outline holds x/y. x/y are not moved: `settle` does."""
        if rings > 1 and state in self.abbrs:  # an offshore site snaps to its own state's coast, not just any
            cell = self.land_cell(x, y, rings, self.abbrs.index(state))
            if cell >= 0:
                return cell
        cell = self.land_cell(x, y, rings)
        if cell < 0:
            return cell
        own = self.abbrs.index(state) if state in self.abbrs else self.state_of(x, y)
        if own >= 0 and self.owner[cell] != own:
            near = [n for n in self.grid.neighbours(cell) if self.owner[n] == own]
            if near:
                cell = min(near, key=lambda n: math.dist(self.grid.center(*self.grid.col_row(n)), (x, y)))
        return cell

    def place(self, lon: float, lat: float, rings: int = 1, state: str | None = None) -> tuple[float, float, int]:
        """(x, y, cell) for a lon/lat (cell from `locate`); cell -1 when no Indian land is within `rings` hexes."""
        x, y = self.proj(lon, lat)
        return x, y, self.locate(x, y, rings, state)

    def city_near(self, cell: int, rings: int = 0, x: float | None = None, y: float | None = None) -> str | None:
        """With rings 0: the city whose footprint holds `cell`, or None. Else, among the cities with a footprint cell
        within `rings` hexes (the cell itself included), the one with the least distance from its own point
        (cities.json x/y) to the site's true point x/y (the cell's centre when not given) ÷ √population; None."""
        if rings <= 0:
            return self.city_of.get(cell)
        grid = self.grid
        here = (x, y) if x is not None else grid.center(*grid.col_row(cell))
        seen, frontier, hits = {cell}, [cell], [cell] if cell in self.city_of else []
        for _ in range(rings):
            ring = list(dict.fromkeys(n for c in frontier for n in grid.neighbours(c) if n not in seen))
            seen.update(ring)
            hits += [n for n in ring if n in self.city_of]
            frontier = ring
        if not hits:
            return None
        ids = {self.city_of[n] for n in hits}
        # Gravity: distance ÷ √population, so a big city 15 km away beats a small town 12 km away (Delhi's
        # airport sits next to Gurugram) and an airport whose own hex is a neighbour town's goes to the big city.
        return min(sorted(ids), key=lambda c: math.dist(self.city_xy.get(c, here), here) / math.sqrt(self.city_pop[c]))

    def where(self, cell: int, x: float | None = None, y: float | None = None, city_rings: int = 0) -> dict:
        """{state, county, cbsa} of a land cell; `state` from the official outline at x/y when given and in India;
        `cbsa` from `city_near(cell, city_rings)`."""
        ci = self.county[cell]
        own = self.state_of(x, y) if x is not None else -1
        return {"state": self.abbrs[own if own >= 0 else self.owner[cell]], "county": self.codes[ci] if ci >= 0 else None,
                "cbsa": self.city_near(cell, city_rings, x, y)}

    def settle(self, items: list[dict]) -> int:
        """Round x/y to 0.1 km, and move any point whose rounded position is not in its cell (an offshore or
        snapped site, a cluster's mean point) to that cell's centre, so x/y and cell always agree. Returns how
        many moved."""
        moved = 0
        for it in items:
            x, y = round(it["x"], 1), round(it["y"], 1)
            if self.grid.cell_at(x, y) != it["cell"]:
                x, y = (round(v, 1) for v in self.grid.center(*self.grid.col_row(it["cell"])))
                moved += 1
            it["x"], it["y"] = x, y
        return moved
