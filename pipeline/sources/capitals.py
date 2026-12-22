"""Capitals of India's states and union territories, with summer, winter and joint capitals.

A hand-made table (data/manual/capitals/capitals.csv): the capitals from Wikipedia's list, with a position for each from
GeoNames or the place's Wikipedia page (the URL is on each row; see data/manual/README.md).
"""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

PAGE = "https://en.wikipedia.org/wiki/List_of_state_and_union_territory_capitals_in_India"
FILE = "capitals.csv"
ROLES = {"capital", "summer", "winter", "joint", "legislature"}


class Capitals(Source):
    info = SourceInfo(
        id="capitals",
        title="Capitals of the states and union territories of India",
        publisher="Wikipedia (list of state and union territory capitals); positions: GeoNames and Wikipedia",
        homepage=PAGE,
        license="Wikipedia text CC BY-SA 4.0; GeoNames CC BY 4.0",
        description="The capital of each of the 28 states and 8 union territories, with the second capitals some have: "
        "summer and winter capitals (Jammu and Kashmir, Himachal Pradesh, Uttarakhand), the seats of winter sessions of "
        "the legislature (Nagpur, Belagavi), Ladakh's joint capital Kargil and Goa's assembly seat Porvorim.",
        used_for=["States: capitals", "Map: capital markers", "States & UTs list"],
    )

    def fetch(self, force=False):
        copy_manual(self, "capitals", {FILE: PAGE}, force,
                    transcribed_from="hand list (Wikipedia; positions GeoNames / Wikipedia, the URL of each is in the file)")

    def process(self):
        with open(self.raw_dir / FILE, encoding="utf-8", newline="") as f:
            rows = list(csv.DictReader(f))
        out = []
        for r in rows:
            if r["role"] not in ROLES:
                raise ValueError(f"capitals.csv: unknown role {r['role']!r} for {r['name']}")
            out.append({"state": r["state"], "name": r["name"], "role": r["role"], "note": r["note"] or None,
                        "lat": float(r["lat"]), "lon": float(r["lon"]), "source": r["position_source"]})
        if len({r["state"] for r in out}) != 36:
            raise ValueError(f"capitals.csv: expected 36 states and UTs, got {len({r['state'] for r in out})}")
        print(f"    {len(out)} capitals of 36 states and UTs")
        return {"vintage": "Wikipedia, December 2026", "_files": [FILE], "capitals": out}
