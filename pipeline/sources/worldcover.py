"""ESA WorldCover 2021 v200 land cover, read from the smallest overview of each 3°×3° tile, in pure Python.

Each tile is a Cloud Optimized GeoTIFF in EPSG:4326 (https://esa-worldcover.org/en/data-access) of 36,000 × 36,000
10 m pixels, 8-bit, DEFLATE-compressed, 1024 × 1024 internal tiles, with overviews down to 562 × 562 pixels
(~590 m). A COG puts its directories and its smallest overview at the start of the file, so the first
HEAD_BYTES of a tile (one HTTP range request, ~128 kB instead of ~90 MB) hold everything needed here. The
overview is decoded with `struct` and `zlib` (TODO.md Phase 3, option B: no third-party library), then resampled
by nearest neighbour to a 1 arc-minute (~1.85 km) lon/lat grid over the map window, kept as one string per row.
"""

from __future__ import annotations

import json
import struct
import urllib.error
import zlib

from ..core.source import Source, SourceInfo

BASE = "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021"
GRID_FILE = "esa_worldcover_grid.geojson"  # the index of every tile that exists (tiles of open ocean don't)
HEAD_BYTES = 131072
# Tiles to read: every tile whose 3° cell overlaps India (lon 68.1-97.4, lat 6.7-37.1). Lower-left corners.
TILE_LATS = range(6, 39, 3)
TILE_LONS = range(66, 99, 3)
# The output grid: 1 arc-minute cells over lat 6-39, lon 66-99 (exactly those tiles).
RES = 60  # cells per degree
WEST, NORTH = TILE_LONS[0], TILE_LATS[-1] + 3
COLS, ROWS = (TILE_LONS[-1] + 3 - WEST) * RES, (NORTH - TILE_LATS[0]) * RES

# WorldCover class → one character, so each raster row is a short string. "." is no data / no tile (sea).
LEGEND = {0: ".", 10: "t", 20: "s", 30: "g", 40: "c", 50: "b", 60: "r", 70: "i", 80: "w", 90: "h", 95: "m", 100: "l"}
CLASSES = {
    10: "Tree cover", 20: "Shrubland", 30: "Grassland", 40: "Cropland", 50: "Built-up", 60: "Bare / sparse vegetation",
    70: "Snow and ice", 80: "Permanent water bodies", 90: "Herbaceous wetland", 95: "Mangroves", 100: "Moss and lichen",
}


def tile_name(lat: int, lon: int) -> str:
    return f"{'N' if lat >= 0 else 'S'}{abs(lat):02d}{'E' if lon >= 0 else 'W'}{abs(lon):03d}"


def tile_url(name: str) -> str:
    return f"{BASE}/map/ESA_WorldCover_10m_2021_v200_{name}_Map.tif"


def read_ifds(buf: bytes) -> list[dict[int, tuple]]:
    """The image file directories of a classic (non-Big) little/big-endian TIFF, as {tag: values}. Values whose
    data lie beyond `buf` raise ValueError."""
    e = {b"II": "<", b"MM": ">"}.get(buf[:2])
    if e is None or struct.unpack(e + "H", buf[2:4])[0] != 42:
        raise ValueError("not a classic TIFF")
    fmt = {1: ("B", 1), 3: ("H", 2), 4: ("I", 4), 16: ("Q", 8)}
    out, off = [], struct.unpack(e + "I", buf[4:8])[0]
    while off:
        if off + 2 > len(buf):
            raise ValueError("TIFF directory beyond the downloaded header")
        n = struct.unpack(e + "H", buf[off:off + 2])[0]
        tags = {}
        for k in range(n):
            p = off + 2 + 12 * k
            tag, typ, cnt = struct.unpack(e + "HHI", buf[p:p + 8])
            if typ not in fmt:
                continue  # ASCII, double… (geo keys): not needed here
            f, size = fmt[typ]
            if size * cnt <= 4:
                data = buf[p + 8:p + 8 + size * cnt]
            else:
                at = struct.unpack(e + "I", buf[p + 8:p + 12])[0]
                data = buf[at:at + size * cnt]
                if len(data) < size * cnt:
                    raise ValueError(f"TIFF tag {tag} beyond the downloaded header")
            tags[tag] = struct.unpack(e + f * cnt, data)
        out.append(tags)
        p = off + 2 + 12 * n
        off = struct.unpack(e + "I", buf[p:p + 4])[0]
    return out


def smallest_overview(buf: bytes) -> tuple[int, bytes]:
    """(size, pixels) of the smallest image in a WorldCover COG header: one internal tile, row-major, `size` px."""
    ifds = read_ifds(buf)
    ov = min(ifds, key=lambda t: t[256][0])
    w, h = ov[256][0], ov[257][0]
    tw, th = ov[322][0], ov[323][0]
    if w != h or w > tw or h > th:
        raise ValueError(f"smallest overview {w}×{h} is not one square internal tile ({tw}×{th})")
    if ov[259][0] != 8 or ov[258][0] != 8 or ov.get(317, (1,))[0] != 1:
        raise ValueError("expected 8-bit DEFLATE without predictor")
    start, count = ov[324][0], ov[325][0]
    if start + count > len(buf):
        raise ValueError(f"overview tile ends at byte {start + count}, beyond the {len(buf)}-byte header")
    raw = zlib.decompress(buf[start:start + count])
    if len(raw) != tw * th:
        raise ValueError("overview tile has the wrong size")
    return w, bytes(raw[r * tw + c] for r in range(h) for c in range(w))


class WorldCover(Source):
    info = SourceInfo(
        id="worldcover",
        title="ESA WorldCover 2021 v200 (10 m land cover)",
        publisher="European Space Agency (ESA) WorldCover consortium",
        homepage="https://esa-worldcover.org/en",
        license="CC BY 4.0. © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) "
        "processed by ESA WorldCover consortium. Zanaga, D. et al. (2022), doi:10.5281/zenodo.7254221",
        description="Global land cover for 2021 in 11 classes (tree cover, shrubland, grassland, cropland, built-up, "
        "bare, snow and ice, water, herbaceous wetland, mangroves, moss and lichen). Bharatvarsh reads only the "
        "smallest overview stored in each 3°×3° tile (562 × 562 pixels, about 590 m; ESA built the overviews, "
        "not this project), takes the nearest overview pixel at every 1 arc-minute (~1.85 km) point, and "
        "samples that grid inside each hex. Small features (narrow rivers, villages) can vanish at that scale.",
        used_for=["Hex land cover (biomes)", "Forest / cropland / built-up shares"],
    )

    def tiles(self) -> list[str]:
        index = json.loads((self.raw_dir / GRID_FILE).read_text())
        have = {f["properties"]["ll_tile"] for f in index["features"]}
        return [n for lat in TILE_LATS for lon in TILE_LONS if (n := tile_name(lat, lon)) in have]

    def fetch(self, force=False):
        self.download(f"{BASE}/{GRID_FILE}", GRID_FILE, force=force)
        for name in self.tiles():
            try:
                self.download(tile_url(name), f"head/{name}.bin", force=force,
                              headers={"Range": f"bytes=0-{HEAD_BYTES - 1}"}, expect_binary=True)
            except urllib.error.HTTPError as exc:
                if exc.code != 404:  # the index lists a few tiles that were never published
                    raise
                print(f"    {name}: not published (404), treated as sea")

    def process(self):
        rows = [bytearray(b"." * COLS) for _ in range(ROWS)]
        legend = {code: ord(ch) for code, ch in LEGEND.items()}
        used, unknown = [], set()
        for name in self.tiles():
            path = self.raw_dir / "head" / f"{name}.bin"
            if not path.exists():
                continue
            used.append(f"head/{name}.bin")
            size, px = smallest_overview(path.read_bytes())
            lat0, lon0 = int(name[1:3]) * (1 if name[0] == "N" else -1), int(name[4:7]) * (1 if name[3] == "E" else -1)
            r_off, c_off = (NORTH - (lat0 + 3)) * RES, (lon0 - WEST) * RES
            n = 3 * RES
            for r in range(n):
                src = min(size - 1, int((r + 0.5) * size / n)) * size  # overview row nearest the cell centre
                out = rows[r_off + r]
                for c in range(n):
                    v = px[src + min(size - 1, int((c + 0.5) * size / n))]
                    ch = legend.get(v)
                    if ch is None:
                        unknown.add(v)
                        ch = legend[0]
                    out[c_off + c] = ch
        if unknown:
            print(f"    warning: unknown WorldCover codes treated as no data: {sorted(unknown)}")
        print(f"    {len(used)} tiles mosaicked into a {COLS}×{ROWS} 1′ grid")
        return {
            "vintage": "ESA WorldCover 2021 v200, smallest tile overview (~590 m) resampled to 1 arc-minute",
            "_files": [GRID_FILE] + used,
            "crs": "EPSG:4326",
            # Edges of the grid: cell (r, c) covers lon west + c/res .. + (c+1)/res, lat north - r/res .. - (r+1)/res.
            "west": WEST, "north": NORTH, "res": RES, "cols": COLS, "rows_n": ROWS,
            "legend": {ch: code for code, ch in LEGEND.items()},
            "classes": CLASSES,
            "rows": [r.decode("ascii") for r in rows],
        }
