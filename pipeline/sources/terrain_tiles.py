"""Terrain around each named peak, for the 3D view: AWS Terrain Tiles (Terrarium PNGs) sampled on a square grid.

The hexes' ETOPO1 samples are ~5.5 km apart, so a mountain is one or two numbers there. The Terrain Tiles mix SRTM,
GMTED2010 and ETOPO1 (in India, SRTM wherever it has data) and at zoom ZOOM a pixel is ~250-300 m. fetch() downloads
every tile that a peak's window touches; the peaks are read from data/manual/mountains/peaks.csv, the same list the
wikidata_mountains source copies, so the two always agree.

Format (https://github.com/tilezen/joerd/blob/master/docs/formats.md): 256x256 RGB PNG in Web Mercator, elevation in
metres = R * 256 + G + B / 256 - 32768. Registry: https://registry.opendata.aws/terrain-tiles/. The PNG is decoded
here with zlib (standard library only): 8-bit RGB, not interlaced, the five PNG row filters.

process() → for each peak, GRID x GRID heights (whole metres) on a square of side 2 * HALF_KM centred on the summit,
rows north to south and columns west to east, STEP_KM apart (bilinear between tile pixels), and the highest tile pixel
within SUMMIT_KM of the summit (the model's summit, a little below the surveyed one: a pixel averages ~250 m).
"""

from __future__ import annotations

import csv
import math
import struct
import zlib

from ..core.paths import MANUAL
from ..core.source import Source, SourceInfo

ZOOM = 9
HALF_KM = 18.0
GRID = 73  # samples per side: STEP_KM = 2 * HALF_KM / (GRID - 1) = 0.5 km
STEP_KM = 2 * HALF_KM / (GRID - 1)
SUMMIT_KM = 1.0
URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
KM_PER_DEG_LAT = 110.574
KM_PER_DEG_LON = 111.320  # at the equator; times cos(latitude)


def peaks() -> list[dict]:
    with open(MANUAL / "mountains" / "peaks.csv", encoding="utf-8", newline="") as f:
        return [{"id": r["id"], "lon": float(r["lon"]), "lat": float(r["lat"])} for r in csv.DictReader(f)]


def world_px(lon: float, lat: float) -> tuple[float, float]:
    """Web Mercator pixel coordinates of a point at ZOOM (the tile is pixel // 256)."""
    n = 256 * 2**ZOOM
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n


def window(p: dict):
    """(lon, lat) of every grid sample of a peak's window, row by row from the north-west corner."""
    dlat, dlon = 1 / KM_PER_DEG_LAT, 1 / (KM_PER_DEG_LON * math.cos(math.radians(p["lat"])))
    for i in range(GRID):
        north = HALF_KM - i * STEP_KM
        for j in range(GRID):
            east = -HALF_KM + j * STEP_KM
            yield p["lon"] + east * dlon, p["lat"] + north * dlat


def tiles_for(p: dict) -> set[tuple[int, int]]:
    dlat, dlon = HALF_KM / KM_PER_DEG_LAT, HALF_KM / (KM_PER_DEG_LON * math.cos(math.radians(p["lat"])))
    x0, y0 = world_px(p["lon"] - dlon, p["lat"] + dlat)
    x1, y1 = world_px(p["lon"] + dlon, p["lat"] - dlat)
    return {(tx, ty) for tx in range(int(x0 - 1) // 256, int(x1 + 1) // 256 + 1)
            for ty in range(int(y0 - 1) // 256, int(y1 + 1) // 256 + 1)}


def tile_file(tx: int, ty: int) -> str:
    return f"{ZOOM}/{tx}/{ty}.png"


def decode_png(data: bytes) -> tuple[int, int, bytes]:
    """(width, height, RGB bytes) of an 8-bit RGB, non-interlaced PNG."""
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError("not a PNG")
    i, idat, w = 8, bytearray(), 0
    while i < len(data):
        (n,), kind = struct.unpack(">I", data[i:i + 4]), data[i + 4:i + 8]
        body = data[i + 8:i + 8 + n]
        i += 12 + n
        if kind == b"IHDR":
            w, h, depth, color, _, _, interlace = struct.unpack(">IIBBBBB", body)
            if depth != 8 or color != 2 or interlace:
                raise ValueError(f"unsupported PNG (depth {depth}, colour type {color}, interlace {interlace})")
        elif kind == b"IDAT":
            idat += body
        elif kind == b"IEND":
            break
    raw, bpp = zlib.decompress(bytes(idat)), 3
    stride = w * bpp
    out, prev, pos = bytearray(), bytearray(stride), 0
    for _ in range(h):
        f, line = raw[pos], bytearray(raw[pos + 1:pos + 1 + stride])
        pos += 1 + stride
        if f == 1:
            for x in range(bpp, stride):
                line[x] = (line[x] + line[x - bpp]) & 255
        elif f == 2:
            for x in range(stride):
                line[x] = (line[x] + prev[x]) & 255
        elif f == 3:
            for x in range(stride):
                line[x] = (line[x] + ((line[x - bpp] if x >= bpp else 0) + prev[x]) // 2) & 255
        elif f == 4:
            for x in range(stride):
                a = line[x - bpp] if x >= bpp else 0
                b, c = prev[x], prev[x - bpp] if x >= bpp else 0
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                line[x] = (line[x] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        elif f != 0:
            raise ValueError(f"bad PNG row filter {f}")
        out += line
        prev = line
    return w, h, bytes(out)


def terrarium(rgb: bytes) -> list[float]:
    return [rgb[k] * 256 + rgb[k + 1] + rgb[k + 2] / 256 - 32768 for k in range(0, len(rgb), 3)]


class TerrainTiles(Source):
    info = SourceInfo(
        id="terrain_tiles",
        title="Terrain Tiles (SRTM, GMTED2010 and ETOPO1)",
        publisher="Mapzen / Linux Foundation Terrain Tiles on the Registry of Open Data on AWS; SRTM and GMTED2010 "
        "courtesy of the U.S. Geological Survey, ETOPO1 of the U.S. National Oceanic and Atmospheric Administration",
        homepage="https://registry.opendata.aws/terrain-tiles/",
        license="Public domain sources with attribution (https://github.com/tilezen/joerd/blob/master/docs/attribution.md)",
        description=f"Elevation tiles at zoom {ZOOM} (a pixel is ~250-300 m in India), mostly from NASA's Shuttle "
        f"Radar Topography Mission. Sampled every {STEP_KM:g} km on a {2 * HALF_KM:g} km square around each named "
        "peak for its 3D view. A pixel averages its area, so a model summit is a little below the surveyed height.",
        used_for=["3D view of each peak"],
    )

    def fetch(self, force=False):
        tiles = sorted({t for p in peaks() for t in tiles_for(p)})
        print(f"    {len(tiles)} tiles at zoom {ZOOM}")
        for tx, ty in tiles:
            self.download(URL.format(z=ZOOM, x=tx, y=ty), tile_file(tx, ty), force=force, expect_binary=True)

    def process(self):
        cache: dict[tuple[int, int], list[float]] = {}

        def height(px: float, py: float) -> float:
            tx, ty = int(px) // 256, int(py) // 256
            if (tx, ty) not in cache:
                w, h, rgb = decode_png((self.raw_dir / tile_file(tx, ty)).read_bytes())
                if (w, h) != (256, 256):
                    raise ValueError(f"tile {tile_file(tx, ty)} is {w}x{h}, not 256x256")
                cache[(tx, ty)] = terrarium(rgb)
            return cache[(tx, ty)][(int(py) % 256) * 256 + int(px) % 256]

        def bilinear(lon: float, lat: float) -> float:
            px, py = world_px(lon, lat)
            px, py = px - 0.5, py - 0.5  # a pixel's value is at its centre
            x0, y0 = math.floor(px), math.floor(py)
            fx, fy = px - x0, py - y0
            top = height(x0, y0) * (1 - fx) + height(x0 + 1, y0) * fx
            bottom = height(x0, y0 + 1) * (1 - fx) + height(x0 + 1, y0 + 1) * fx
            return top * (1 - fy) + bottom * fy

        out, files = {}, set()
        for p in peaks():
            files |= {tile_file(*t) for t in tiles_for(p)}
            hs = [round(bilinear(lon, lat)) for lon, lat in window(p)]
            cx, cy = world_px(p["lon"], p["lat"])
            r = SUMMIT_KM / (KM_PER_DEG_LON * math.cos(math.radians(p["lat"]))) / 360 * 256 * 2**ZOOM  # in pixels
            summit = max(height(x, y) for x in range(int(cx - r), int(cx + r) + 1)
                         for y in range(int(cy - r), int(cy + r) + 1) if (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r)
            out[p["id"]] = {"summit_m": round(max(summit, hs[(GRID // 2) * GRID + GRID // 2])), "h": hs}
        print(f"    {len(out)} peaks from {len(cache)} tiles")
        return {
            "vintage": f"Terrain Tiles, zoom {ZOOM}",
            "_files": sorted(files),
            "zoom": ZOOM, "grid": GRID, "step_km": STEP_KM, "half_km": HALF_KM,
            "peaks": out,
        }
