"""Projected population of India and its states, 2011-2036 (National Commission on Population, MoHFW, 2020).

The report is a PDF whose text layer splits numbers into pieces, so its consolidated Table 21 was copied by hand into
data/manual/mohfw_projections_2020/ (see data/manual/README.md); `fetch` copies it into data/raw/ with the PDF's URL.
"""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

FOLDER = "mohfw_projections_2020"
FILE = "table21_population_1march_thousands.csv"
URL = "https://nhm.gov.in/New_Updates_2018/Report_Population_Projection_2019.pdf"


class PopulationProjections(Source):
    info = SourceInfo(
        id="population_projections",
        title="Population Projections for India and States 2011-2036 (Technical Group, National Commission on Population)",
        publisher="National Commission on Population, Ministry of Health & Family Welfare, Government of India",
        homepage=URL,
        license="Government of India publication (GODL-India); attribution: Report of the Technical Group on Population "
        "Projections, NCP/MoHFW (July 2020)",
        description="Projected total population on 1 March of 2011, 2016, 2021, 2026, 2031 and 2036 for India and "
        "every state/UT on today's boundaries (cohort-component projection from Census 2011). Used for today's (2026) "
        "population of states and the nation, always marked ≈ as a projection, and for growth since 2011.",
        used_for=["Projected population (≈) and growth since 2011"],
    )

    def fetch(self, force=False):
        copy_manual(self, FOLDER, {FILE: URL}, force)

    def process(self):
        with open(self.raw_dir / FILE, newline="") as f:
            rows = list(csv.DictReader(f))
        years = [k for k in rows[0] if k.isdigit()]
        states: dict[str, dict[str, int]] = {}
        nation = None
        for r in rows:
            vals = {y: int(r[y]) * 1000 for y in years}
            if r["code"] == "IN":
                nation = vals
                continue
            code = r["code"].split("/")[0]  # IN-DH/DNH + IN-DH/DD → today's Dadra and Nagar Haveli and Daman and Diu
            prev = states.get(code)
            states[code] = {y: vals[y] + (prev[y] if prev else 0) for y in years}
        return {"vintage": "NCP/MoHFW Population Projections 2011-2036 (July 2020), Table 21",
                "_files": [FILE], "years": [int(y) for y in years], "nation": nation, "states": states}
