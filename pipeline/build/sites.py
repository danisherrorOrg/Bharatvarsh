"""Placing point sites (power plants, coalfields, ports, airports, wonders) on the India hex map.

A helper, not a builder (no build()). Shared by resources, infrastructure and wonders so every site layer
answers "which hex, which state, which district, which city" the same way:

* `cell`: the Indian land cell (`owner >= 0`) at the point, else the nearest one within `rings` hexes (a port on
  a bay, an offshore field), else -1 (the site is not on the map). x/y stay the true position until `settle`.
* `state`: the abbr of the state/UT that owns the cell (world.json `states[owner].abbr`).
* `county`: the district code at the cell's centre (world.json `counties[].code`), or None.
* `cbsa`: the id of the cities.json city (Urban Agglomeration or town) whose footprint holds the cell, the most
  populous one if several do, or None. The key keeps its usaciv name so the front end reads it unchanged.
"""

from __future__ import annotations

import json
import math

from ..core.geo import MapProjection
from ..core.hexgrid import HexGrid
from ..core.paths import WEB_DATA


class Sites:
    def __init__(self, world: dict, cities: list[dict] | None = None):
        self.proj = MapProjection(**world["projection"])
        self.grid = HexGrid(**world["grid"])
        self.owner, self.county, self.codes = world["owner"], world["county"], world["counties"]
        self.abbrs = [code.split("-", 1)[1] for code in world["states"]]
        if cities is None:
            path = WEB_DATA / "cities.json"
            cities = json.loads(path.read_text()) if path.exists() else []
        self.city_of: dict[int, str] = {}
        for c in sorted(cities, key=lambda c: c.get("population") or 0):  # the most populous city wins a shared cell
            for cell in c.get("footprint") or [c["cell"]]:
                self.city_of[cell] = c["id"]

    def land_cell(self, x: float, y: float, rings: int = 1) -> int:
        """The Indian land cell at x/y, else the nearest one in the first ring (up to `rings`) holding any; -1."""
        grid, owner = self.grid, self.owner
        cell = grid.cell_at(x, y)
        if cell < 0:
            return -1
        if owner[cell] >= 0:
            return cell
        seen, frontier = {cell}, [cell]
        for _ in range(rings):
            ring = list(dict.fromkeys(n for c in frontier for n in grid.neighbours(c) if n not in seen))
            seen.update(ring)
            land = [n for n in ring if owner[n] >= 0]
            if land:
                return min(land, key=lambda n: math.dist(grid.center(*grid.col_row(n)), (x, y)))
            frontier = ring
        return -1

    def place(self, lon: float, lat: float, rings: int = 1) -> tuple[float, float, int]:
        """(x, y, cell) for a lon/lat; cell -1 when no Indian land is within `rings` hexes."""
        x, y = self.proj(lon, lat)
        return x, y, self.land_cell(x, y, rings)

    def where(self, cell: int) -> dict:
        """{state, county, cbsa} of a land cell."""
        ci = self.county[cell]
        return {"state": self.abbrs[self.owner[cell]], "county": self.codes[ci] if ci >= 0 else None,
                "cbsa": self.city_of.get(cell)}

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
