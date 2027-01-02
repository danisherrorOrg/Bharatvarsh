"""One-off: when the ground in and around each city was built over, and the built-up land of all India, 1975 to 2020 → cities.zip and
india.json.gz. Not part of the pipeline: the originals are GeoTIFFs of the whole world (30 GB), of which this reads India's pieces over the net.

  uv run --no-project --with rasterio --with numpy python data/manual/built_up/make_extract.py

The files: GHS-BUILT-S R2023A of the European Commission's Joint Research Centre, in its public bucket s3://jrc-ghsl/ghs-built-s/
(https://registry.opendata.aws/ghs-built-s/). Licence: Creative Commons Attribution 4.0 (same page, checked 2027-01-02). Each pixel has the
square metres of it that stand under buildings; here pixels of 3 arc seconds (about 93 m) for the cities and of 30 for India.

Satellites saw 1975, 1990, 2000, 2014 (Landsat) and 2018 (Sentinel-2); the other years are worked out between them, and 2020 just after the last
(GHSL Data Package 2023, https://publications.jrc.ec.europa.eu/repository/bitstream/JRC133256/JRC133256_01.pdf). In this data ground that is
built over stays so, which the script checks; so one number for each pixel is enough: the first year in which a tenth of it is under buildings.

cities.zip: <city id>.png, grey, 4 bits: 0 not built over by 2020, 1 by 1975, 2 by 1980 … 10 by 2020. The middle of the picture is the city's place on
the map, and it reaches `km` from there to each side. india.json.gz: the figures (docs/DATA_CONTRACTS.md, built_up.json, explains them).
"""

from __future__ import annotations

import gzip
import json
import math
import os
import struct
import sys
import zipfile
import zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

os.environ |= {"GDAL_DISABLE_READDIR_ON_OPEN": "EMPTY_DIR", "GDAL_HTTP_MAX_RETRY": "6", "GDAL_HTTP_RETRY_DELAY": "2", "GDAL_CACHEMAX": "256"}
import numpy as np  # noqa: E402
import rasterio  # noqa: E402
from rasterio.windows import Window  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
from pipeline.core.geo import MapProjection  # noqa: E402
from pipeline.core.hexgrid import HexGrid  # noqa: E402

BUCKET = "/vsicurl/https://jrc-ghsl.s3.eu-central-1.amazonaws.com/ghs-built-s/r2023a/4326"
YEARS = list(range(1975, 2021, 5))
SHARE = 0.1  # a pixel counts as built over from this share of it under buildings
KM_PER_DEGREE = 111.32
AT_ONCE = 48


def radius_km(people: int) -> int:
    """How far around a city is looked at: 6 km for one lakh people, 14 for ten lakh, 39 for Mumbai. Our own choice."""
    return round(6 * (people / 1e5) ** 0.36)


def area_m2(lat, step: float):
    return (step * KM_PER_DEGREE * 1000) ** 2 * np.cos(np.radians(lat))


def png(a: np.ndarray) -> bytes:
    """A grey picture of 4 bits a pixel, its rows unfiltered (pipeline/build/built_up.py reads it with zlib alone)."""
    h, w = a.shape
    if w % 2:
        a = np.hstack([a, np.zeros((h, 1), a.dtype)])
    rows = (a[:, ::2] << 4 | a[:, 1::2]).astype(np.uint8)
    chunk = lambda kind, body: struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body))  # noqa: E731
    data = b"".join(b"\0" + r.tobytes() for r in rows)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 4, 0, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(data, 9)) + chunk(b"IEND", b"")


def read(res: str, short: str, year: int, window) -> np.ndarray:
    with rasterio.open(f"{BUCKET}/{res}/{year}/GHS_BUILT_S_E{year}_GLOBE_R2023A_4326_{short}_V1_0.tif") as src:
        return src.read(1, window=window(src.transform))


def main() -> None:
    world = json.loads((ROOT / "web/data/world.json").read_text())
    cities = json.loads((ROOT / "web/data/cities.json").read_text())
    proj, grid = MapProjection(*(world["projection"][k] for k in ("min_x", "max_y", "margin"))), HexGrid(**world["grid"])
    places = {c["id"]: (*proj.inverse(c["x"], c["y"]), radius_km(c["population"])) for c in cities}

    def window_of(lon, lat, km):
        half = math.ceil(km / KM_PER_DEGREE * 1200), math.ceil(km / KM_PER_DEGREE / math.cos(math.radians(lat)) * 1200)

        def window(t):
            col, row = ~t * (lon, lat)
            return Window(math.floor(col) - half[1], math.floor(row) - half[0], 2 * half[1] + 1, 2 * half[0] + 1)
        return window

    with ThreadPoolExecutor(AT_ONCE) as pool:
        whole = [pool.submit(read, "30asec", "30ss", y, lambda t: Window(*(math.floor(v) for v in ~t * (67.5, 37.5)), 3660, 3720)) for y in YEARS]
        pieces = {i: [pool.submit(read, "3asec", "3ss", y, window_of(*p)) for y in YEARS] for i, p in places.items()}
        figures = {}
        with zipfile.ZipFile(Path(__file__).with_name("cities.zip"), "w", zipfile.ZIP_STORED) as z:
            for n, (i, (lon, lat, km)) in enumerate(places.items()):
                a = np.stack([f.result() for f in pieces.pop(i)]).astype(np.int32)
                assert (np.diff(a, axis=0) >= 0).all() and a.max() < 10000, i
                h, w = a.shape[1:]
                dy = (np.arange(h) - h // 2)[:, None] / 1200 * KM_PER_DEGREE
                dx = (np.arange(w) - w // 2)[None, :] / 1200 * KM_PER_DEGREE * math.cos(math.radians(lat))
                inside = dx * dx + dy * dy <= km * km
                built = a >= SHARE * area_m2(lat, 1 / 1200)
                first = np.where(built.any(axis=0), built.argmax(axis=0) + 1, 0).astype(np.uint8)
                z.writestr(zipfile.ZipInfo(f"{i}.png", (2027, 1, 2, 0, 0, 0)), png(first))
                figures[i] = {"km": km, "built_km2": [round(float(v), 2) for v in (a * inside).sum(axis=(1, 2)) / 1e6]}
                if n % 50 == 0:
                    print(n, i, figures[i], flush=True)

        with rasterio.open(f"{BUCKET}/30asec/2020/GHS_BUILT_S_E2020_GLOBE_R2023A_4326_30ss_V1_0.tif") as src:
            t, (col, row) = src.transform, (math.floor(v) for v in ~src.transform * (67.5, 37.5))
        hexes = np.zeros((len(YEARS), len(world["owner"])))
        layers = np.stack([f.result() for f in whole]).astype(np.int32)
    assert (np.diff(layers, axis=0) >= 0).all()
    for r, c in zip(*np.nonzero(layers[-1])):
        x, y = proj(*(t * (col + int(c) + 0.5, row + int(r) + 0.5)))
        cell = grid.cell_at(x, y)
        if cell >= 0 and world["owner"][cell] >= 0:
            hexes[:, cell] += layers[:, r, c]
    out = {"years": YEARS, "share": SHARE, "cities": figures,
           "hexes": {str(k): [round(v / 1e6, 2) for v in hexes[:, k].tolist()] for k in np.nonzero(hexes[-1])[0]}}
    Path(__file__).with_name("india.json.gz").write_bytes(gzip.compress(json.dumps(out, separators=(",", ":")).encode(), 9, mtime=0))
    print([round(v) for v in hexes.sum(axis=1) / 1e6], "km² of India;", len(out["hexes"]), "hexes")


if __name__ == "__main__":
    main()
