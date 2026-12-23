"""The Local Government Directory's district codes: the number each district has in today's government datasets.

The Ministry of Panchayati Raj's directory (https://lgdirectory.gov.in/) gives every district a code for good: a new
district gets a new number and a renamed one keeps its own. Its download page needs a captcha, so the table is the copy
India Data Portal publishes, 765 districts, kept in data/manual/lgd/districts.csv.
"""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._manual import copy_manual
from .crops import STATES

URL = ("https://ckandev.indiadataportal.com/dataset/a7419751-ac37-46ad-b938-638cda7b7b60/resource/"
       "19df978a-675e-4ff5-8015-d0e1de447319/download/district-lgd-codes.csv")
STATE_CODES = {name.lower(): code for name, code in STATES.items()} | {"delhi": "IN-DL", "lakshadweep": "IN-LD"}


class LgdDistricts(Source):
    info = SourceInfo(
        id="lgd",
        title="Local Government Directory (LGD): district codes",
        publisher="Ministry of Panchayati Raj, Government of India; republished by India Data Portal",
        homepage="https://ckandev.indiadataportal.com/dataset/lgd-codes",
        license="Open Data Commons Attribution License (ODC-By) 1.0 (India Data Portal); attribution: Local Government "
        "Directory, Ministry of Panchayati Raj",
        description="The code of each of 765 districts in the government's own directory, which newer government datasets "
        "use to name a district. Matched to the map's 2021 districts by state and name.",
        used_for=["District codes in the CSV files"],
    )

    def fetch(self, force=False):
        copy_manual(self, "lgd", {"districts.csv": URL}, force, transcribed_from="CSV (columns kept: code, name, state, 2011 code)")

    def process(self):
        with open(self.raw_dir / "districts.csv", encoding="utf-8", newline="") as f:
            rows = list(csv.DictReader(f))
        out = [{"state": STATE_CODES[r["state"].lower()], "name": r["district"], "lgd": int(r["lgd_code"])} for r in rows]
        if len({r["lgd"] for r in out}) != len(out):
            raise ValueError("an LGD district code appears twice")
        return {"vintage": "LGD districts, 765 (2022)", "districts": out}
