"""Small, dependency-free geometry helpers.

Everything on the map lives in "map km": an Albers equal-area projection of
India (standard parallels 12°N and 28°N, origin 20°N 82°E), shifted so the
top-left of the map is (0, 0) and y points *down* (like screen coordinates).
Both the hex grid and the browser use this space. The map covers MAP_BBOX.
"""

from __future__ import annotations

import json
import math
from collections import defaultdict
from dataclasses import dataclass
from typing import Iterable

R_EARTH_KM = 6371.0088

# Albers parameters for India: standard parallels 12°N and 28°N bracket most of its land (8–37°N), so the
# scale error stays small; the origin 20°N 82°E is near its centre. world.json carries them in
# `projection.albers` so web/js reads the same values.
ALBERS_INDIA = {"lat1": 12.0, "lat2": 28.0, "lat0": 20.0, "lon0": 82.0}

# The map window in lon/lat (west, south, east, north): India, the Andaman and Nicobar Islands, Lakshadweep,
# and a margin into the neighbours and the sea. The map is the projected rectangle that encloses it.
MAP_BBOX = (66.0, 5.0, 99.0, 38.0)


class Albers:
    """Albers equal-area conic on a sphere; defaults are ALBERS_INDIA."""

    def __init__(self, lat1=ALBERS_INDIA["lat1"], lat2=ALBERS_INDIA["lat2"], lat0=ALBERS_INDIA["lat0"], lon0=ALBERS_INDIA["lon0"]):
        self.params = {"lat1": lat1, "lat2": lat2, "lat0": lat0, "lon0": lon0}
        p1, p2, p0 = map(math.radians, (lat1, lat2, lat0))
        self.lon0 = math.radians(lon0)
        self.n = (math.sin(p1) + math.sin(p2)) / 2
        self.c = math.cos(p1) ** 2 + 2 * self.n * math.sin(p1)
        self.rho0 = R_EARTH_KM * math.sqrt(self.c - 2 * self.n * math.sin(p0)) / self.n

    def __call__(self, lon: float, lat: float) -> tuple[float, float]:
        rho = R_EARTH_KM * math.sqrt(self.c - 2 * self.n * math.sin(math.radians(lat))) / self.n
        theta = self.n * (math.radians(lon) - self.lon0)
        return rho * math.sin(theta), self.rho0 - rho * math.cos(theta)

    def inverse(self, x: float, y: float) -> tuple[float, float]:
        """Albers km → (lon, lat)."""
        dy = self.rho0 - y
        rho = math.hypot(x, dy)
        theta = math.atan2(x, dy)
        s = (self.c - (rho * self.n / R_EARTH_KM) ** 2) / (2 * self.n)
        return math.degrees(self.lon0 + theta / self.n), math.degrees(math.asin(max(-1.0, min(1.0, s))))


@dataclass
class MapProjection:
    """lon/lat → map km (origin top-left, y down)."""

    min_x: float
    max_y: float
    margin: float

    def __post_init__(self):
        self._albers = Albers()

    def __call__(self, lon: float, lat: float) -> tuple[float, float]:
        x, y = self._albers(lon, lat)
        return x - self.min_x + self.margin, self.max_y - y + self.margin

    def inverse(self, x: float, y: float) -> tuple[float, float]:
        """map km → (lon, lat)."""
        return self._albers.inverse(x + self.min_x - self.margin, self.max_y + self.margin - y)

    def to_dict(self) -> dict:
        return {"min_x": self.min_x, "max_y": self.max_y, "margin": self.margin}

    @classmethod
    def fit(cls, bbox: tuple[float, float, float, float], margin: float = 0.0, steps: int = 64) -> tuple["MapProjection", float, float]:
        """The projection whose map is the rectangle enclosing a lon/lat box, plus `margin` km on every side.

        Parallels and meridians are curves in Albers, so the box edges are sampled, not just its corners.
        Returns (projection, width_km, height_km).
        """
        west, south, east, north = bbox
        albers = Albers()
        edge = [(west + (east - west) * k / steps, lat) for k in range(steps + 1) for lat in (south, north)]
        edge += [(lon, south + (north - south) * k / steps) for k in range(steps + 1) for lon in (west, east)]
        xs, ys = zip(*(albers(lon, lat) for lon, lat in edge))
        proj = cls(min(xs), max(ys), margin)
        return proj, max(xs) - min(xs) + 2 * margin, max(ys) - min(ys) + 2 * margin


def ring_contains(ring: list[tuple[float, float]], x: float, y: float) -> bool:
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


class Shape:
    """A (multi)polygon as a bag of rings; even-odd rule handles holes."""

    def __init__(self, rings: Iterable[list[tuple[float, float]]]):
        self.rings = [r for r in rings if len(r) >= 3]
        xs = [p[0] for r in self.rings for p in r] or [0]
        ys = [p[1] for r in self.rings for p in r] or [0]
        self.bbox = (min(xs), min(ys), max(xs), max(ys))

    def contains(self, x: float, y: float) -> bool:
        x0, y0, x1, y1 = self.bbox
        if x < x0 or x > x1 or y < y0 or y > y1:
            return False
        inside = False
        for r in self.rings:
            if ring_contains(r, x, y):
                inside = not inside
        return inside


class ShapeIndex:
    """Bucket shapes by coarse grid square so point lookups only test a few shapes."""

    def __init__(self, shapes: list[Shape], cell_km: float = 100.0):
        self.shapes = shapes
        self.cell = cell_km
        self.buckets: dict[tuple[int, int], list[int]] = defaultdict(list)
        for k, s in enumerate(shapes):
            x0, y0, x1, y1 = s.bbox
            for gx in range(int(x0 // cell_km), int(x1 // cell_km) + 1):
                for gy in range(int(y0 // cell_km), int(y1 // cell_km) + 1):
                    self.buckets[(gx, gy)].append(k)

    def locate(self, x: float, y: float) -> int:
        for k in self.buckets.get((int(x // self.cell), int(y // self.cell)), ()):
            if self.shapes[k].contains(x, y):
                return k
        return -1


# --- file formats -----------------------------------------------------------

def geojson_rings(geom: dict) -> list[list[tuple[float, float]]]:
    t, c = geom["type"], geom["coordinates"]
    polys = [c] if t == "Polygon" else c if t == "MultiPolygon" else []
    return [[(round(x, 5), round(y, 5)) for x, y, *_ in ring] for poly in polys for ring in poly]


def geojson_lines(geom: dict) -> list[list[tuple[float, float]]]:
    t, c = geom["type"], geom["coordinates"]
    lines = [c] if t == "LineString" else c if t == "MultiLineString" else []
    return [[(round(x, 5), round(y, 5)) for x, y, *_ in line] for line in lines]


def load_geojson(path) -> list[dict]:
    with open(path, encoding="utf-8") as f:
        return json.load(f)["features"]


def bbox_intersects(points: Iterable[tuple[float, float]], bbox: tuple[float, float, float, float]) -> bool:
    x0, y0, x1, y1 = bbox
    return any(x0 <= x <= x1 and y0 <= y <= y1 for x, y in points)
