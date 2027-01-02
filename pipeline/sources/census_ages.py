"""People by age and sex in each district, Census 2011 (table C-14), for the age pyramids (issue 25).

The Census's own site drops connections from where this was built. data/manual/census_ages/districts.csv is the table as a project on GitHub copied it from
there, without the parts for villages and towns; data/manual/README.md says how it was checked."""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

FILE = "districts.csv"
URL = "https://raw.githubusercontent.com/mihirs16/Census-of-India-2011-Dataset/master/censusindia.gov.in/census_age.csv"
GROUPS = [f"{a}-{a + 4}" for a in range(0, 80, 5)] + ["80+"]
INDIA = 1_210_854_977  # Census 2011, all ages


class CensusAges(Source):
    info = SourceInfo(
        id="census_ages",
        title="Census of India 2011: people by age and sex (table C-14)",
        publisher="Office of the Registrar General & Census Commissioner, India (Ministry of Home Affairs); copied from its site by the "
        "project mihirs16/Census-of-India-2011-Dataset",
        homepage="https://github.com/mihirs16/Census-of-India-2011-Dataset",
        license="Government of India open data (GODL-India); attribution: Census of India 2011. The copy names no licence of its own",
        description="Men and women in groups of five years of age, in each of the 640 districts of 2011. The districts add up to the state's figures, and the "
        "states to India's, to the last person. Many people round their age to one that ends in 0 or 5.",
        used_for=["Age pyramids of India, the states and the districts"],
    )

    def fetch(self, force=False):
        copy_manual(self, "census_ages", {FILE: URL}, force, "CSV")

    def process(self):
        out = {}
        with open(self.raw_dir / FILE, encoding="utf-8", newline="") as f:
            for r in csv.DictReader(f):
                out[r["district_2011"]] = {s: [int(r[f"{s} {g}"]) for g in GROUPS] for s in ("male", "female")} | {
                    "unknown": int(r["male Age not stated"]) + int(r["female Age not stated"])}
        people = sum(sum(d["male"]) + sum(d["female"]) + d["unknown"] for d in out.values())
        if len(out) != 640 or people != INDIA:
            raise ValueError(f"ages: expected 640 districts and {INDIA} people, got {len(out)} and {people}")
        return {"vintage": "Census of India 2011, table C-14", "_files": [FILE], "districts": out}
