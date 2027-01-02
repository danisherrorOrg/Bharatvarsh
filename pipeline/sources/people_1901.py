"""The people of every district and state of 2011 in the twelve censuses from 1901 to 2011 (Census of India, table A-2).

The Census's site drops connections from where this was made, so the table is a copy of a copy: data/manual/people_1901/make_tables.py says
whose. It was held against the Census tables the map already has (the builder's check does it again) and against the tables of 37 districts in
Wikipedia, which cite the Census: 417 of 419 counts were the same (data/manual/README.md)."""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

TABLE = "https://censusindia.gov.in/nada/index.php/catalog/43333"
FILES = ("districts.csv", "states.csv")
YEARS = list(range(1901, 2012, 10))


class People1901(Source):
    info = SourceInfo(
        id="people_1901",
        title="Decadal variation in population since 1901 (Census of India 2011, table A-2)",
        publisher="Office of the Registrar General and Census Commissioner, India; copied by the project India Civ",
        homepage=TABLE,
        license="Census of India, reproduced with its source named; the copy it was read from: MIT, Copyright (c) 2026 0xAnto, https://github.com/0xanto/india-civ",
        description="The people of each district and state in the twelve censuses from 1901 to 2011. The Census worked the older counts out again on the "
        "borders of 2011. It has no count of its own for 69 districts in some of the early censuses. No census was held in Jammu and Kashmir in 1951 and "
        "1991 or in Assam in 1981: for the states the Census put in figures between the counts before and after.",
        used_for=["People since 1901"],
    )

    def fetch(self, force=False):
        copy_manual(self, "people_1901", {f: TABLE for f in FILES}, force, transcribed_from="the copy in the project India Civ (make_tables.py)")

    def process(self):
        def read(name):
            with open(self.raw_dir / name, encoding="utf-8", newline="") as f:
                return [{**r, "people": [int(r[str(y)]) if r[str(y)] else None for y in YEARS]} for r in csv.DictReader(f)]
        districts, states = (read(f) for f in FILES)
        return {"vintage": "Censuses of 1901 to 2011, on the borders of 2011", "_files": list(FILES), "years": YEARS,
                "districts": {r["code"]: {"state": r["state"], "name": r["name"], "people": r["people"]} for r in districts},
                "states": {r["state"]: r["people"] for r in states}}
