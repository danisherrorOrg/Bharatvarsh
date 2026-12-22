"""Each year's rainfall, 1901-2025, on the 0.5-degree grid over India: CRU TS 4.10 (Harris, Osborn, Jones and Lister 2020),
from the extract in data/manual/cru_ts/ (make_rain.py next to it read the 210 MB original once).

Licence: the Climatic Research Unit's high-resolution datasets "are made available under the Open Database License" with
attribution (https://crudata.uea.ac.uk/cru/data/hrg/, checked 2026-12-22), as for cru_cl2.
"""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

URL = ("https://crudata.uea.ac.uk/cru/data/hrg/cru_ts_4.10/cruts.2604091129.v4.10/pre/"
       "cru_ts4.10.1901.2025.pre.dat.gz")


class CruTsRain(Source):
    info = SourceInfo(
        id="cru_ts_rain",
        title="CRU TS 4.10: monthly precipitation on a 0.5-degree grid, 1901-2025 (yearly totals over India)",
        publisher="Climatic Research Unit, University of East Anglia",
        homepage="https://crudata.uea.ac.uk/cru/data/hrg/",
        license="Open Database License (ODbL) 1.0; attribution: Harris, I., Osborn, T.J., Jones, P., Lister, D. (2020), "
        "Scientific Data 7: 109, https://doi.org/10.1038/s41597-020-0453-3",
        description="Each year's rainfall, 1901-2025, on the 0.5-degree (about 55 km) cells over India, summed from CRU TS's "
        "monthly grid, which is interpolated from weather-station records. Where stations are few (the Himalaya, the "
        "north-east, early years) a cell leans towards its long-term mean, which hides some droughts.",
        used_for=["Droughts lens"],
    )

    def fetch(self, force=False):
        copy_manual(self, "cru_ts", {"annual_rain.csv": URL}, force, transcribed_from="extract (make_rain.py)")

    def process(self):
        with open(self.raw_dir / "annual_rain.csv", encoding="utf-8", newline="") as f:
            rows = list(csv.reader(f))
        years = [int(y) for y in rows[0][2:]]
        cells = [[float(r[0]), float(r[1]), [int(v) if v else None for v in r[2:]]] for r in rows[1:]]
        print(f"    {len(cells)} cells, {years[0]}-{years[-1]}")
        return {"vintage": f"CRU TS 4.10, {years[0]}-{years[-1]}", "_files": ["annual_rain.csv"], "res": 0.5,
                "first": years[0], "last": years[-1], "cells": cells}
