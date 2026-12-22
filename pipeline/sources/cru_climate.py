"""Long-term climate: the CRU CL 2.0 ten-minute climatology of mean monthly precipitation, temperature and diurnal
temperature range, 1961-1990 (New, Lister, Hulme and Makin 2002), https://crudata.uea.ac.uk/cru/data/hrg/tmc/.

Interpolated from station means onto a grid of 10 arc-minutes (about 18 km) over land. Its files are plain text, one
grid cell per line: latitude and longitude (2f9.3), then twelve monthly values (12f7.1; precipitation also has twelve
coefficients of variation after them, not used). Only the cells in WINDOW are kept.

Licence: the Climatic Research Unit's high-resolution datasets "are made available under the Open Database License"
with attribution (https://crudata.uea.ac.uk/cru/data/hrg/, checked 2026-12-22). WorldClim was looked at first and
dropped: its data may not be redistributed (https://www.worldclim.org/about.html).
"""

from __future__ import annotations

import gzip

from ..core.source import Source, SourceInfo

BASE = "https://crudata.uea.ac.uk/cru/data/hrg/tmc/"
FILES = {"pre": "grid_10min_pre.dat.gz", "tmp": "grid_10min_tmp.dat.gz", "dtr": "grid_10min_dtr.dat.gz"}
WINDOW = (66.0, 5.0, 99.0, 38.0)  # west, south, east, north: India's official outline with a margin
RES = 1 / 6  # degrees


def parse_line(line: str) -> tuple[float, float, list[float]]:
    """(lat, lon, twelve monthly values) of one fixed-width record."""
    lat, lon = float(line[0:9]), float(line[9:18])
    return lat, lon, [float(line[18 + 7 * m:25 + 7 * m]) for m in range(12)]


def read_grid(path, window=WINDOW) -> dict[tuple[float, float], list[float]]:
    """{(lon, lat): twelve monthly values} of the cells inside the window."""
    w, s, e, n = window
    out = {}
    with gzip.open(path, "rt", encoding="ascii") as f:
        for line in f:
            if len(line) < 18:
                continue
            lat, lon = float(line[0:9]), float(line[9:18])
            if s <= lat <= n and w <= lon <= e:
                _, _, vals = parse_line(line)
                out[(lon, lat)] = vals
    return out


class CruClimate(Source):
    info = SourceInfo(
        id="cru_cl2",
        title="CRU CL 2.0: mean monthly climate of global land areas at 10 arc-minutes, 1961-1990",
        publisher="Climatic Research Unit, University of East Anglia; School of Geography, University of Oxford; "
        "International Water Management Institute",
        homepage=BASE,
        license="Open Database License (ODbL) 1.0, contents under the Database Contents License; attribution: "
        "New, M., Lister, D., Hulme, M., Makin, I. (2002), Climate Research 21: 1-25",
        description="Mean precipitation, temperature and daily temperature range of each month, 1961-1990, interpolated "
        "from weather-station means onto a 10 arc-minute (about 18 km) grid over land. A long-term average, not "
        "today's weather or any one year's: rainfall varies a lot from year to year, and decades of warming since "
        "1990 are not in it. Sparse stations make the Himalaya and the far north-east least certain.",
        used_for=["Climate lenses: rainfall, monsoon, temperature"],
    )

    def fetch(self, force=False):
        for name in FILES.values():
            self.download(BASE + name, name, force=force, expect_binary=True)

    def process(self):
        grids = {k: read_grid(self.raw_dir / name) for k, name in FILES.items()}
        cells = sorted(set(grids["pre"]) & set(grids["tmp"]) & set(grids["dtr"]), key=lambda p: (-p[1], p[0]))
        print(f"    CRU CL 2.0: {len(cells)} land cells of 10' in {WINDOW}")
        return {"vintage": "CRU CL 2.0, 1961–1990 means", "_files": list(FILES.values()), "res": RES,
                "window": list(WINDOW), "months": ["pre_mm", "tmp_c", "dtr_c"],
                "cells": [[lon, lat, grids["pre"][(lon, lat)], grids["tmp"][(lon, lat)], grids["dtr"][(lon, lat)]]
                          for lon, lat in cells]}
