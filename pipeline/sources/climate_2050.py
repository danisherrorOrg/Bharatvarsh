"""Hot days, warm nights, rain and the seasons' temperatures of the past, of now and around 2050 on a 0.25-degree grid over India, from the
extract in data/manual/climate_2050/ (make_grid.py next to it read the 0.6 GB of originals once; its docstring has the licences)."""

from __future__ import annotations

import gzip
import json

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

FILES = {"grid.json.gz": "https://registry.opendata.aws/wbg-cckp/"}


class Climate2050(Source):
    info = SourceInfo(
        id="climate_2050",
        title="Projected climate data, CMIP6 0.25-degree (Climate Change Knowledge Portal)",
        publisher="The World Bank, Climate Change Knowledge Portal; from NASA's NEX-GDDP-CMIP6",
        homepage="https://datacatalog.worldbank.org/search/dataset/0042297",
        license="CC BY 4.0 (the NASA projections behind it: CC0)",
        description="What about 25 climate models say of 1995-2014, 2020-2039 and 2040-2059 if the world's emissions fall fast (SSP1-2.6) or keep "
        "rising (SSP3-7.0): days of 35 °C and more, nights that stay at 26 °C and more, the mean temperature, the change in rain, and the temperatures and rain of the four "
        "seasons, on squares of about 28 km. Each as the median of the models and as the 10th and 90th percentile. NASA corrected the "
        "models with observations (Thrasher et al. 2022, https://doi.org/10.1038/s41597-022-01393-4).",
        used_for=["Your city in 2050"],
    )

    def fetch(self, force=False):
        copy_manual(self, "climate_2050", FILES, force, transcribed_from="extract (make_grid.py)")

    def process(self):
        d = json.loads(gzip.decompress((self.raw_dir / "grid.json.gz").read_bytes()))
        short = [k for k, seasons in d["fields"].items() if any(len(s) != len(d["cells"]) for s in seasons)]
        if short:
            raise ValueError(f"climate_2050: not one figure for each square in {short}")
        print(f"    {len(d['cells'])} squares, {len(d['fields'])} fields")
        return {"vintage": "CMIP6 0.25-degree, means of 1995-2014, 2020-2039 and 2040-2059", "_files": list(FILES), **d}
