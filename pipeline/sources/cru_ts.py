"""Each year's rainfall and mean temperature, 1901-2025, on the 0.5-degree grid over India: CRU TS 4.10 (Harris, Osborn, Jones and Lister 2020),
from the extract in data/manual/cru_ts/ (make_rain.py next to it read the 210 and 165 MB originals once).

Licence: the Climatic Research Unit's high-resolution datasets "are made available under the Open Database License" with
attribution (https://crudata.uea.ac.uk/cru/data/hrg/, checked 2026-12-22), as for cru_cl2.
"""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

SITE = "https://crudata.uea.ac.uk/cru/data/hrg/cru_ts_4.10/cruts.2604091129.v4.10/"
FILES = {"annual_rain.csv": SITE + "pre/cru_ts4.10.1901.2025.pre.dat.gz",
         "annual_temperature.csv": SITE + "tmp/cru_ts4.10.1901.2025.tmp.dat.gz"}


class CruTsRain(Source):
    info = SourceInfo(
        id="cru_ts_rain",
        title="CRU TS 4.10: monthly precipitation and temperature on a 0.5-degree grid, 1901-2025 (yearly figures over India)",
        publisher="Climatic Research Unit, University of East Anglia",
        homepage="https://crudata.uea.ac.uk/cru/data/hrg/",
        license="Open Database License (ODbL) 1.0; attribution: Harris, I., Osborn, T.J., Jones, P., Lister, D. (2020), "
        "Scientific Data 7: 109, https://doi.org/10.1038/s41597-020-0453-3",
        description="Each year's rainfall and mean temperature, 1901-2025, on the 0.5-degree (about 55 km) cells over India, summed from CRU TS's "
        "monthly grid, which is interpolated from weather-station records. Where stations are few (the Himalaya, the "
        "north-east, early years) a cell leans towards its long-term mean, which hides some droughts and some change.",
        used_for=["Rainfall and temperature of 1991-2020, and their change since 1961-1990",
                  "A droughts lens that is not shown: the grid misses most dry years (pipeline/build/lenses.py HIDDEN)"],
    )

    def fetch(self, force=False):
        copy_manual(self, "cru_ts", FILES, force, transcribed_from="extract (make_rain.py)")

    def process(self):
        years, cells = self._table("annual_rain.csv", int)
        warm_years, warm = self._table("annual_temperature.csv", float)
        if warm_years != years:
            raise ValueError("the rain and the temperature table do not cover the same years")
        print(f"    {len(cells)} cells, {years[0]}-{years[-1]}")
        return {"vintage": f"CRU TS 4.10, {years[0]}-{years[-1]}", "_files": list(FILES), "res": 0.5,
                "first": years[0], "last": years[-1], "cells": cells, "temperature": warm}

    def _table(self, name, number):
        with open(self.raw_dir / name, encoding="utf-8", newline="") as f:
            rows = list(csv.reader(f))
        return [int(y) for y in rows[0][2:]], [[float(r[0]), float(r[1]), [number(v) if v else None for v in r[2:]]] for r in rows[1:]]
