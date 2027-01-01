"""One-off: hot days, warm nights, rain and the seasons' temperatures on the 0.25-degree squares of India, in the past and around 2050 →
grid.json.gz. Not part of the pipeline: the originals are NetCDF and HDF5 files of the whole world (86 files, 0.6 GB).

  uv run --no-project --with h5py --with numpy --with scipy python data/manual/climate_2050/make_grid.py <folder for the downloads>

The files: World Bank Climate Change Knowledge Portal (CCKP), "CMIP6 0.25-degree", in the public bucket s3://wbg-cckp/data/cmip6-x0.25/
(https://registry.opendata.aws/wbg-cckp/). Licence: Creative Commons Attribution 4.0
(https://datacatalog.worldbank.org/search/dataset/0042297, checked 2027-01-01). CCKP worked them out from NASA's NEX-GDDP-CMIP6, the
daily figures of CMIP6 climate models corrected with observations (Thrasher et al. 2022, https://doi.org/10.1038/s41597-022-01393-4), whose
output is under CC0 since September 2022 (https://registry.opendata.aws/nex-gddp-cmip6).

Each file is the mean of twenty years, of one way the world's emissions may go, and one place in the range of the models: the 10th percentile,
the median or the 90th. Kept are the squares under the hexes and the cities of the map (web/data/world.json, cities.json).
"""

from __future__ import annotations

import gzip
import json
import math
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import h5py
import numpy as np
from scipy.io import netcdf_file

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
from pipeline.core.geo import MapProjection  # noqa: E402
from pipeline.core.hexgrid import HexGrid  # noqa: E402

BUCKET = "https://wbg-cckp.s3.amazonaws.com/data/cmip6-x0.25"
PAST = ("historical", "1995-2014")
AHEAD = [(s, p) for s in ("ssp126", "ssp370") for p in ("2020-2039", "2040-2059")]
RANGE = ("p10", "median", "p90")
# (variable, annual or seasonal, product, periods, percentiles, factor that makes whole numbers of it)
WANTED = [
    *((v, "annual", "climatology", [PAST, *AHEAD], RANGE, 1) for v in ("hd35", "tr26")),  # days a year
    ("tas", "annual", "climatology", [PAST, *AHEAD], RANGE, 10),  # tenths of a degree, the mean of the year
    ("prpercnt", "annual", "anomaly", AHEAD, RANGE, 1),  # % more or less rain than in 1995-2014
    *((v, "seasonal", "climatology", AHEAD, RANGE, 10) for v in ("tasmax", "tasmin")),  # tenths of a degree
    ("pr", "seasonal", "climatology", [PAST, *AHEAD], ("median",), 1),  # mm in a season
]


def download(folder: Path, name: str) -> Path:
    path = folder / name.rsplit("/", 1)[-1]
    if not path.exists():
        part = path.with_suffix(".part")
        urllib.request.urlretrieve(f"{BUCKET}/{name}", part)
        part.rename(path)
    return path


def read(path: Path, field: str) -> np.ndarray:
    """→ [season or 1, latitude from 90 S, longitude from 180 W], NaN where there is no figure."""
    with path.open("rb") as f:
        classic = f.read(3) == b"CDF"
    if classic:
        with netcdf_file(path, mmap=False) as nc:
            lat, lon, a = (np.array(nc.variables[k][:], dtype=float) for k in ("lat", "lon", field))
    else:
        with h5py.File(path) as nc:
            lat, lon, a = (np.array(nc[k][:], dtype=float) for k in ("lat", "lon", field))
    assert lat.shape == (721,) and lat[0] == -90 and lon.shape == (1440,) and lon[0] == -180, path
    a[np.abs(a) > 1e19] = np.nan
    return a


def squares() -> list[tuple[int, int]]:
    world = json.loads((ROOT / "web/data/world.json").read_text())
    proj, grid = MapProjection(*(world["projection"][k] for k in ("min_x", "max_y", "margin"))), HexGrid(**world["grid"])
    points = [(c["x"], c["y"]) for c in json.loads((ROOT / "web/data/cities.json").read_text())]
    for i, owner in enumerate(world["owner"]):
        if owner >= 0:
            x, y = grid.center(*grid.col_row(i))
            points += [(x, y)] + [(x + grid.radius / 2 * math.cos(math.pi / 3 * k), y + grid.radius / 2 * math.sin(math.pi / 3 * k)) for k in range(6)]
    counties = json.loads((ROOT / "web/data/counties.json").read_text())
    cell = counties["columns"].index("cell")
    points += [grid.center(*grid.col_row(r[cell])) for r in counties["rows"] if r[cell] is not None]
    return sorted({(round(lat * 4), round(lon * 4)) for lon, lat in (proj.inverse(x, y) for x, y in points)})


def main(folder: Path) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    jobs = [(f"{v}.{scenario}.{period}.{p}", f"{product}-{v}-{agg}-mean", factor,
             f"{v}/ensemble-all-{scenario}/{product}-{v}-{agg}-mean_cmip6-x0.25_ensemble-all-{scenario}_climatology_{p}_{period}.nc")
            for v, agg, product, periods, ps, factor in WANTED for scenario, period in periods for p in ps]
    with ThreadPoolExecutor(8) as pool:
        paths = list(pool.map(lambda j: download(folder, j[3]), jobs))
    cells = squares()
    rows, cols = np.array([c[0] + 360 for c in cells]), np.array([c[1] + 720 for c in cells])
    fields = {}
    for (key, field, factor, _), path in zip(jobs, paths):
        a = read(path, field)[:, rows, cols] * factor
        fields[key] = [[None if math.isnan(v) else round(v) for v in season] for season in a.tolist()]
    out = {"cells": cells, "fields": fields}  # a cell: latitude and longitude of its middle, times 4
    text = json.dumps(out, separators=(",", ":")).encode()
    (Path(__file__).with_name("grid.json.gz")).write_bytes(gzip.compress(text, 9, mtime=0))
    print(f"{len(cells)} squares, {len(fields)} fields, {sum(v is None for f in fields.values() for s in f for v in s)} without a figure")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
