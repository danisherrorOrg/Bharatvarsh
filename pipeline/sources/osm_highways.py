"""National Highway numbers from OpenStreetMap: points along each highway (data/manual/osm_national_highways/).

Natural Earth's Indian roads have no route numbers, so the numbers come from OpenStreetMap ways whose `ref` is an NH
number. The Overpass API is slow and often answers 502, so the extract is made once by the script next to the file and
committed; see data/manual/README.md.
"""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

FILE = "highways.csv"


class OsmHighways(Source):
    info = SourceInfo(
        id="osm_highways",
        title="National Highway numbers in OpenStreetMap",
        publisher="© OpenStreetMap contributors",
        homepage="https://www.openstreetmap.org/copyright",
        license="Open Database License (ODbL) 1.0; attribution: © OpenStreetMap contributors",
        description="Centre points (to about 1 km) of the roads that carry a current National Highway number in "
        "OpenStreetMap, extracted in December 2026. Mapped by volunteers: a number can be missing or out of date.",
        used_for=["National Highway numbers of road links (Infrastructure)"],
    )

    def fetch(self, force=False):
        copy_manual(self, "osm_national_highways", {FILE: "https://maps.mail.ru/osm/tools/overpass/api/interpreter"}, force,
                    transcribed_from="Overpass API extract (make_highways.py)")

    def process(self):
        with open(self.raw_dir / FILE, encoding="utf-8", newline="") as f:
            points = [[r["ref"], float(r["lat"]), float(r["lon"])] for r in csv.DictReader(f)]
        return {"vintage": "OpenStreetMap, December 2026", "_files": [FILE], "points": points}
