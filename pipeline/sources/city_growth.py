"""The people of Indian cities in 2001, beside the count of 2011, for the growth arrows on the city plates.

The Census's own table of towns since 1901 (A-04, https://censusindia.gov.in/nada/index.php/catalog/42876) could not be downloaded when this
was made, so the counts come from the pages of City Population, which has them from the Census (data/manual/city_growth/; see
data/manual/README.md). Its data are CC BY 3.0: https://www.citypopulation.de/en/help/termsofuse/. A city is taken only where the count of 2011
there is the Census's to the last person: then both are about the same town or urban agglomeration.
"""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

CITIES = "https://www.citypopulation.de/en/india/cities/"
FILE = "cities_2001.csv"


class CityGrowth(Source):
    info = SourceInfo(
        id="city_growth",
        title="People of Indian cities in the censuses of 2001 and 2011",
        publisher="Thomas Brinkhoff: City Population, from the Census of India",
        homepage=CITIES,
        license="CC BY 3.0",
        description="The census counts of 2001 and 2011 of cities and urban agglomerations. Only cities whose count of 2011 is the same as in the "
        "Census's own table are used. No growth is shown where the two counts are of different areas: for the urban agglomerations of Kerala, which "
        "were drawn anew for 2011, and for cities that more than doubled.",
        used_for=["City plates: growth 2001-2011"],
    )

    def fetch(self, force=False):
        copy_manual(self, "city_growth", {FILE: CITIES}, force, transcribed_from="the pages of the states; the page of each row is in the file")

    def process(self):
        with open(self.raw_dir / FILE, encoding="utf-8", newline="") as f:
            rows = {r["id"]: {"p2001": int(r["people_2001"]), "p2011": int(r["people_2011"])} for r in csv.DictReader(f)}
        print(f"    {len(rows)} cities with a count of 2001")
        return {"vintage": "Censuses of 2001 and 2011", "_files": [FILE], "cities": rows}
