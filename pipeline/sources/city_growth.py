"""The people of Indian cities in 2001, beside the count of 2011, for the growth arrows on the city plates.

The Census's own table of towns since 1901 (A-04, https://censusindia.gov.in/nada/index.php/catalog/42876) could not be downloaded when this
was made, so the counts of 2001 come from two lists on Wikipedia that copy it (data/manual/city_growth/; see data/manual/README.md). A city is
taken only where the list's count of 2011 is the Census's to the last person: then both are about the same town or urban agglomeration.
"""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

CITIES = "https://en.wikipedia.org/wiki/List_of_cities_in_India_by_population"
FILE = "cities_2001.csv"


class CityGrowth(Source):
    info = SourceInfo(
        id="city_growth",
        title="People of Indian cities in the censuses of 2001 and 2011",
        publisher="Wikipedia (lists of cities and of urban agglomerations), from the Census of India",
        homepage=CITIES,
        license="Wikipedia text CC BY-SA 4.0",
        description="The census counts of 2001 and 2011 of 129 cities, read from two lists. Only cities whose count of 2011 is the same as in the "
        "Census's own table are used. Each census counted a city within its borders of that year.",
        used_for=["City plates: growth 2001-2011"],
    )

    def fetch(self, force=False):
        copy_manual(self, "city_growth", {FILE: CITIES}, force, transcribed_from="two Wikipedia lists, the page of each row is in the file")

    def process(self):
        with open(self.raw_dir / FILE, encoding="utf-8", newline="") as f:
            rows = {r["id"]: {"p2001": int(r["people_2001"]), "p2011": int(r["people_2011"])} for r in csv.DictReader(f)}
        print(f"    {len(rows)} cities with a count of 2001")
        return {"vintage": "Censuses of 2001 and 2011", "_files": [FILE], "cities": rows}
