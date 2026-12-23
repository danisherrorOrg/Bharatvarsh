"""NITI Aayog's National Multidimensional Poverty Index, Progress Review 2023: headcount ratios of districts and states.

Published only as a PDF; its 36 "Overview of Districts" tables were transcribed once into data/manual/niti_mpi_2023/ by
parse_overview.py (see data/manual/README.md). The 707 rows are the districts NFHS-5 surveyed.
"""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._manual import copy_manual
from .nfhs5 import STATES as NFHS_STATES

PDF = "https://www.niti.gov.in/sites/default/files/2023-08/India-National-Multidimentional-Poverty-Index-2023.pdf"
FILE = "districts.csv"
STATE_FILE = "states.csv"  # the report's own state and national figures (PDF pages 64 and 17)
STATES = {**NFHS_STATES, "Andaman & Nicobar Islands": "IN-AN", "Delhi": "IN-DL",
          "Dadra & Nagar Haveli & Daman & Diu": "IN-DH"}


class NitiMpi(Source):
    info = SourceInfo(
        id="niti_mpi",
        title="National Multidimensional Poverty Index: A Progress Review 2023, district and state tables",
        publisher="NITI Aayog, Government of India (with OPHI and UNDP)",
        homepage=PDF,
        license="Government of India publication (GODL-India); attribution: NITI Aayog",
        description="Share of people who are multidimensionally poor (headcount ratio) in the 707 districts of the "
        "National Family Health Surveys: NFHS-5 (2019–21) and, where the district existed, NFHS-4 (2015–16). A person is "
        "poor when their household is deprived in at least a third of 12 weighted indicators of health, education and "
        "living standards. It is not an income measure. Survey estimates, so each carries sampling error.",
        used_for=["Poverty lens", "District, state and national poverty figures"],
    )

    def fetch(self, force=False):
        copy_manual(self, "niti_mpi_2023", {FILE: PDF, STATE_FILE: PDF}, force=force)

    def process(self):
        num = lambda v: float(v) if v else None  # noqa: E731
        with open(self.raw_dir / FILE, encoding="utf-8", newline="") as f:
            rows = [{"state": STATES[r["state"]], "name": r["district"], "headcount": num(r["headcount_2019_21"]),
                     "headcount_2015_16": num(r["headcount_2015_16"])} for r in csv.DictReader(f)]
        if len(rows) != 707:
            raise ValueError(f"expected the 707 NFHS-5 districts, got {len(rows)}")
        with open(self.raw_dir / STATE_FILE, encoding="utf-8", newline="") as f:
            heads = {r["state"]: num(r["headcount_2019_21"]) for r in csv.DictReader(f)}
        nation = heads.pop("India")
        states = {STATES[name]: v for name, v in heads.items()}
        if len(states) != 36:
            raise ValueError(f"expected 36 states and union territories, got {len(states)}")
        return {"vintage": "MPI Progress Review 2023 (NFHS-5, 2019–21)", "_files": [FILE, STATE_FILE],
                "districts": rows, "states": states, "nation": nation}
