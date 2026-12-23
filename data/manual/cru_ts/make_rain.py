"""One-off: each year's rainfall and mean temperature, 1901-2025, on the 0.5-degree cells of India, from CRU TS 4.10 →
annual_rain.csv, annual_temperature.csv. Not part of the pipeline (the originals are 210 and 165 MB for tables of 1 MB).

  python data/manual/cru_ts/make_rain.py <cru_ts4.10.1901.2025.pre.dat.gz>
  python data/manual/cru_ts/make_rain.py <cru_ts4.10.1901.2025.tmp.dat.gz>

The file: https://crudata.uea.ac.uk/cru/data/hrg/cru_ts_4.10/cruts.2604091129.v4.10/pre/cru_ts4.10.1901.2025.pre.dat.gz. CRU TS v4 is
made available under the Open Database License with attribution: Harris, I., Osborn, T.J., Jones, P., Lister, D. (2020),
"Version 4 of the CRU TS monthly high-resolution gridded multivariate climate dataset", Scientific Data 7: 109,
https://doi.org/10.1038/s41597-020-0453-3 (licence: https://crudata.uea.ac.uk/cru/data/hrg/, checked 2026-12-22).

The .dat file is month after month, January 1901 first; each month is 360 lines (latitude rows, the southernmost,
89.75 S, first) of 720 values (longitude columns from 179.75 W), eight characters each, in tenths of a millimetre; -999
over the sea. Checked against known rainfall: the cells of Jaisalmer, Delhi and Mumbai average 182, 748 and 2,142 mm a
year over 1901-1930.

A cell is kept if its centre or one of its corners lies inside India's official outline (data/interim/india_boundaries.json).
annual_rain.csv: lon, lat (the cell's centre), then one column per year: the sum of its twelve months in whole mm, empty if a
month is missing.
annual_temperature.csv: the same, the mean of the twelve months (each weighted by its days, February 28.25) in °C. The .tmp file
is in tenths of a degree, in the same folder of the site as the .pre file (…/v4.10/tmp/).
"""

from __future__ import annotations

import csv
import gzip
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "transport"))
from make_transport import india  # noqa: E402

FIRST, LAST = 1901, 2025
WINDOW = (66.0, 5.0, 99.0, 38.0)  # west, south, east, north


DAYS = (31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31)


def main(path: Path) -> None:
    rain = ".pre." in path.name
    if not rain and ".tmp." not in path.name:
        raise SystemExit("a .pre. or a .tmp. file of CRU TS is needed")
    name = "annual_rain.csv" if rain else "annual_temperature.csv"
    inside = india()
    w, s, e, n = WINDOW
    rows = range(int((s + 90) / 0.5), int((n + 90) / 0.5))
    cols = range(int((w + 180) / 0.5), int((e + 180) / 0.5))
    keep = []
    for r in rows:
        for c in cols:
            lat, lon = -89.75 + 0.5 * r, -179.75 + 0.5 * c
            if any(inside(lon + dx, lat + dy) for dx, dy in ((0, 0), (-.25, -.25), (-.25, .25), (.25, -.25), (.25, .25))):
                keep.append((r, c, lon, lat))
    by_row: dict[int, list] = {}
    for r, c, lon, lat in keep:
        by_row.setdefault(r, []).append((c, (lon, lat)))
    years = list(range(FIRST, LAST + 1))
    total = {(lon, lat): [0] * len(years) for _, _, lon, lat in keep}
    missing = {cell: [False] * len(years) for cell in total}
    with gzip.open(path, "rt", encoding="ascii") as f:
        for m in range(12 * len(years)):
            y = m // 12
            for r in range(360):
                line = f.readline()
                for c, cell in by_row.get(r, ()):
                    v = int(line[8 * c:8 * c + 8])
                    if v < 0 if rain else v == -999:
                        missing[cell][y] = True
                    else:
                        total[cell][y] += v if rain else v * DAYS[m % 12] / sum(DAYS)
    with open(HERE / name, "w", encoding="utf-8", newline="") as out:
        wr = csv.writer(out, lineterminator="\n")
        wr.writerow(["lon", "lat", *years])
        for cell, t in total.items():
            if all(missing[cell]):
                continue
            wr.writerow([cell[0], cell[1], *("" if missing[cell][k] else round(v / 10) if rain else round(v / 10, 2) for k, v in enumerate(t))])
    print(f"→ {name}: {sum(not all(m) for m in missing.values())} cells, {FIRST}-{LAST}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(Path(sys.argv[1]))
