"""Visits of tourists to each state in 2024, from two tables of the RBI Handbook of Statistics on Indian States (issue 25), copied to
data/manual/state_lenses/tourist_visits_2024.csv (how they were read and checked: data/manual/README.md)."""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._manual import copy_manual
from .more_lenses import RBI_CODES, StateTables

FILE = "tourist_visits_2024.csv"
INDIAN = "https://rbidocs.rbi.org.in/rdocs/Publications/PDFs/13T_HSI30112026E572892C453241CD8CA5C4E2BDD9EB4B.PDF"
FOREIGN = "https://rbidocs.rbi.org.in/rdocs/Publications/PDFs/178T_HSI30112026BEC688A8E82A418190D52EE7DF6CBB7A.PDF"


class TouristVisits(Source):
    info = SourceInfo(
        id="tourist_visits",
        title="RBI Handbook of Statistics on Indian States: visits of tourists from India and from abroad",
        publisher="Reserve Bank of India, from the Ministry of Tourism (India Tourism Statistics)",
        homepage=StateTables.info.homepage,
        license=StateTables.info.license,
        description="Visits of tourists from India (table 13) and from abroad (table 178) to each state and union territory in 2024, edition 2025-26. A person "
        "who goes to three states counts three times. The states count in their own ways. Delhi and Maharashtra are estimates. Copied by hand (data/manual/README.md).",
        used_for=["State lenses of visits by tourists"],
    )

    def fetch(self, force=False):
        copy_manual(self, "state_lenses", {FILE: f"{INDIAN} {FOREIGN}"}, force, "PDF table")

    def process(self):
        with open(self.raw_dir / FILE, encoding="utf-8", newline="") as f:
            rows = {r["name"]: (float(r["indian_visits_million"]), float(r["foreign_visits_lakh"])) for r in csv.DictReader(f)}
        india = rows.pop("All India")
        for k, slack in ((0, 0.1), (1, 0.05)):  # the states are rounded
            if abs(sum(r[k] for r in rows.values()) - india[k]) > slack:
                raise ValueError(f"tourist visits: the states add up to {sum(r[k] for r in rows.values()):.3f}, not {india[k]}")
        of = {RBI_CODES[n]: r for n, r in rows.items()}
        return {"vintage": "RBI Handbook of Statistics on Indian States, edition 2025-26 (visits of 2024)", "_files": [FILE],
                "indian_visits": {c: round(v[0] * 1e6) for c, v in of.items()}, "foreign_visits": {c: round(v[1] * 1e5) for c, v in of.items()}}
