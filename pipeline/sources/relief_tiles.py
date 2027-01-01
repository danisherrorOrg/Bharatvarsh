"""The height of the ground all over the map, for the 3D model of India: AWS Terrain Tiles averaged on a grid of map km.

The same tiles as terrain_tiles.py (which has the format, the licence and the PNG decoder), at a coarser zoom: a pixel of ZOOM
is ~1.1-1.2 km here. Every cell of STEP_KM is the mean of SUB x SUB points in it, so a peak is lower than its summit: the model
shows the lie of the land, and the peaks are named with their surveyed heights.

process() → `h`: rows from the north, columns from the west, whole metres. A cell of sea is null; a point below sea level counts as 0.
`low` is the same ground in squares of LOW_KM, each with the lowest of its LOW_SUB x LOW_SUB points (below 0 too): a valley keeps its
floor, so water can be followed down it (build/raindrop.py).
"""

from __future__ import annotations

import math

from ..core.geo import MAP_BBOX, MapProjection
from ..core.source import Source, SourceInfo
from .terrain_tiles import URL, decode_png, terrarium

ZOOM = 7
STEP_KM = 4.0
SUB = 3
LOW_KM = 2.0
LOW_SUB = 2
SEA_SHARE = 0.5  # a cell with at least this much of it at or below sea level is sea


def world_px(lon: float, lat: float) -> tuple[float, float]:
    """Web Mercator pixel coordinates of a point at ZOOM (the tile is pixel // 256)."""
    n = 256 * 2**ZOOM
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n


def grid() -> tuple[MapProjection, int, int]:
    """(the map's projection, columns, rows) of the grid that covers the map."""
    proj, width, height = MapProjection.fit(MAP_BBOX)
    return proj, math.ceil(width / STEP_KM), math.ceil(height / STEP_KM)


def tiles() -> list[tuple[int, int]]:
    proj, cols, rows = grid()
    edge = [proj.inverse(x * STEP_KM, y * STEP_KM) for x in range(cols + 1) for y in (0, rows)]
    edge += [proj.inverse(x * STEP_KM, y * STEP_KM) for x in (0, cols) for y in range(rows + 1)]
    px, py = zip(*(world_px(lon, lat) for lon, lat in edge))
    return [(tx, ty) for tx in range(int(min(px)) // 256, int(max(px)) // 256 + 1) for ty in range(int(min(py)) // 256, int(max(py)) // 256 + 1)]


def tile_file(tx: int, ty: int) -> str:
    return f"{ZOOM}/{tx}/{ty}.png"


def cell_height(points: list[float]) -> int | None:
    """The height of a cell from the points in it, or None: sea."""
    if sum(p <= 0 for p in points) >= SEA_SHARE * len(points):
        return None
    return round(sum(max(0.0, p) for p in points) / len(points))


class ReliefTiles(Source):
    info = SourceInfo(
        id="relief_tiles",
        title="Terrain Tiles for the 3D model of India (SRTM, GMTED2010 and ETOPO1)",
        publisher="Mapzen / Linux Foundation Terrain Tiles on the Registry of Open Data on AWS; SRTM and GMTED2010 "
        "courtesy of the U.S. Geological Survey, ETOPO1 of the U.S. National Oceanic and Atmospheric Administration",
        homepage="https://registry.opendata.aws/terrain-tiles/",
        license="Public domain sources with attribution (https://github.com/tilezen/joerd/blob/master/docs/attribution.md)",
        description=f"Elevation tiles at zoom {ZOOM} (a pixel is ~1.1 km in India), averaged over squares of {STEP_KM:g} km for the "
        "3D model of the whole country. A square is the mean of its ground, so a peak in the model is lower than its summit.",
        used_for=["India in 3D", "Follow a raindrop"],
    )

    def fetch(self, force=False):
        want = tiles()
        print(f"    {len(want)} tiles at zoom {ZOOM}")
        for tx, ty in want:
            self.download(URL.format(z=ZOOM, x=tx, y=ty), tile_file(tx, ty), force=force, expect_binary=True)

    def process(self):
        cache = {}
        for t in tiles():
            w, h, rgb = decode_png((self.raw_dir / tile_file(*t)).read_bytes())
            if (w, h) != (256, 256):
                raise ValueError(f"tile {tile_file(*t)} is {w}x{h}, not 256x256")
            cache[t] = terrarium(rgb)
        proj, cols, rows = grid()

        def at(x: float, y: float) -> float:
            px, py = world_px(*proj.inverse(x, y))
            px, py = int(px), int(py)
            return cache[(px // 256, py // 256)][(py % 256) * 256 + px % 256]

        off = [(k + 0.5) / SUB for k in range(SUB)]
        out = [[cell_height([at((j + a) * STEP_KM, (i + b) * STEP_KM) for a in off for b in off]) for j in range(cols)] for i in range(rows)]
        k, near = round(STEP_KM / LOW_KM), [(n + 0.5) / LOW_SUB for n in range(LOW_SUB)]
        low = [[round(min(at((j + a) * LOW_KM, (i + b) * LOW_KM) for a in near for b in near)) for j in range(cols * k)] for i in range(rows * k)]
        return {"vintage": f"Terrain Tiles, zoom {ZOOM}", "_files": sorted(tile_file(*t) for t in cache),
                "step_km": STEP_KM, "cols": cols, "rows": rows, "h": out, "low_km": LOW_KM, "low": low}
