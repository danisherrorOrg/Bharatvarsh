"""Work figures of the states from the annual report of the Periodic Labour Force Survey (PLFS), January to December 2025.

Read from the PDF's text layer into data/manual/plfs_2025/states.csv (how, and how it was checked: data/manual/README.md)."""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._manual import copy_manual
from .nfhs6 import STATES, _key

REPORT = ("https://mospi.gov.in/uploads/publications_reports/"
          "publications_reports1780040415321_0624fb13-fb47-40bc-b470-7c7e9635c3ef_PLFS_2025_F_REV_29052026.pdf")
FILE = "states.csv"
CODES = STATES | {"andamanandnisland": "IN-AN", "delhi": "IN-DL", "jammuandkashmir": "IN-JK"}


class Plfs2025(Source):
    info = SourceInfo(
        id="plfs_2025",
        title="Periodic Labour Force Survey (PLFS): annual report 2025, tables 8, 16 to 18 and 27",
        publisher="National Statistics Office, Ministry of Statistics and Programme Implementation (MoSPI)",
        homepage="https://www.mospi.gov.in/",
        license="Government of India publication, used with attribution: National Statistics Office, PLFS 2025",
        description="Labour force, people at work, unemployment, farm work and schooling of each state and union territory, January to December 2025, from "
        "interviews in 2,70,472 homes. Usual status: what a person did for most of the year before, and side work of 30 days or more. Estimates "
        "from a sample, uncertain in the small territories. Not to be compared with the reports before 2025: the survey's design changed.",
        used_for=["State lenses of work, unemployment and graduates", "Work figures on the states' cards"],
    )

    def fetch(self, force=False):
        copy_manual(self, "plfs_2025", {FILE: REPORT}, force, "PDF table")

    def process(self):
        with open(self.raw_dir / FILE, encoding="utf-8", newline="") as f:
            rows = {r.pop("name"): {k: round(float(v) / 100, 4) for k, v in r.items()} for r in csv.DictReader(f)}
        nation = rows.pop("all India")
        for name, r in [*rows.items(), ("all India", nation)]:
            for of in ("", "_male", "_female"):  # the unemployed are the labour force without those at work; each figure has one decimal
                rate = 1 - r[f"wpr{of}"] / r[f"lfpr{of}"]
                if abs(rate - r[f"unemployment{of}"]) > 0.0005 + 0.001 / r[f"lfpr{of}"]:
                    raise ValueError(f"PLFS: {name} unemployment{of} {r[f'unemployment{of}']} against {rate:.4f}")
        return {"vintage": "PLFS annual report 2025 (January to December 2025)", "_files": [FILE],
                "states": {CODES[_key(n)]: r for n, r in rows.items()}, "nation": nation}
