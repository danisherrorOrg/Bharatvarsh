"""The 2011 census count of every sub-district (tehsil, taluk, mandal, circle, block), and the district each is in now.

A district made after 2011 has no census table of its own, but it was put together from whole sub-districts in all but a
few cases, and those were counted. So its people are a sum, not an estimate (pipeline/build/census_districts.py).

* A-1.xlsx: https://censusindia.gov.in/nada/index.php/catalog/42526, total, rural and urban people of the 5,955 areas
  the 640 districts are divided into; they add up to the district, everywhere. Code 99999 is "Area not under any
  sub-district": the towns of West Bengal and Tripura, and some city corporations.
* data/manual/census_subdistricts/ (its README says how each table was made): lgd_subdistricts.csv, the district code the
  Local Government Directory has for each 2011 sub-district code; placed.csv, the ones that directory leaves out or that
  moved after the map's borders of 2021; published.csv, the 2011 people of the new districts as published, to check the
  sums and to divide the few sub-districts that were split.
"""

from __future__ import annotations

import csv
from collections import Counter

from ..core.source import Source, SourceInfo
from ._manual import copy_manual
from .census2011 import NADA, sheet_rows

A1 = f"{NADA}/42526/download/46152/A-1_NO_OF_VILLAGES_TOWNS_HOUSEHOLDS_POPULATION_AND_AREA.xlsx"
LGD = ("https://ckandev.indiadataportal.com/dataset/a7419751-ac37-46ad-b938-638cda7b7b60/resource/"
       "42cd589e-2dc4-4f9c-a245-f201cee357e7/download/sub-district-lgd-codes.csv")
WIKI = "https://en.wikipedia.org/wiki/List_of_districts_in_India"
NO_SUBDISTRICT = "99999"


class CensusSubdistricts(Source):
    info = SourceInfo(
        id="census2011_subdistricts",
        title="Census of India 2011: table A-1, people of each sub-district, and the district each is in now",
        publisher="Office of the Registrar General & Census Commissioner, India (Ministry of Home Affairs); district of each "
        "sub-district: Local Government Directory, republished by India Data Portal",
        homepage=f"{NADA}/42526",
        license="Government of India open data (GODL-India); attribution: Census of India 2011. Sub-district codes: Open Data "
        "Commons Attribution License (ODC-By) 1.0 (India Data Portal)",
        description="People counted on 1 March 2011 in each tehsil, taluk, mandal, circle or block. The people of a district "
        "made since 2011 are the sum of the sub-districts it was made from; where one was divided, the published 2011 count "
        "of the new district decides.",
        used_for=["2011 people of the districts made since 2011"],
    )

    def fetch(self, force=False):
        self.download(A1, "A-1.xlsx", force=force, expect_binary=True)
        copy_manual(self, "census_subdistricts", {"lgd_subdistricts.csv": LGD, "placed.csv": WIKI, "published.csv": WIKI}, force,
                    transcribed_from="CSV (columns kept: 2011 code, name, district code); the other two by hand")

    def _table(self, name):
        with open(self.raw_dir / name, encoding="utf-8", newline="") as f:
            return list(csv.DictReader(f))

    def process(self):
        areas, districts = {}, {}
        for r in sheet_rows(self.raw_dir / "A-1.xlsx"):
            if len(r) < 11 or r[3] not in ("SUB-DISTRICT", "DISTRICT") or r[5] not in ("Rural", "Urban"):
                continue
            n = int(float(r[10] or 0))
            if r[3] == "DISTRICT":
                districts[r[1], r[5]] = n
            else:
                areas.setdefault((r[1], r[2]), {"district": r[1], "code": r[2], "name": " ".join(r[4].split())})[r[5].lower()] = n
        for (d, kind), n in districts.items():
            got = sum(a[kind.lower()] for a in areas.values() if a["district"] == d)
            if got != n:
                raise ValueError(f"A-1: the sub-districts of {d} have {got} {kind.lower()} people, the district {n}")
        lgd = {r["census_2011_code"]: int(r["lgd_district_code"]) for r in self._table("lgd_subdistricts.csv")}
        times = Counter(code for _, code in areas)  # a code used in two districts is a sub-district the border cuts
        for a in areas.values():
            a["lgd"] = lgd.get(a["code"]) if times[a["code"]] == 1 and a["code"] != NO_SUBDISTRICT else None
        placed = self._table("placed.csv")
        unknown = [r["name"] for r in placed if (r["district_2011"], r["subdistrict_2011"]) not in areas]
        if unknown:
            raise ValueError(f"placed.csv names sub-districts the census does not have: {unknown}")
        return {"vintage": "Census of India 2011, table A-1", "areas": list(areas.values()), "placed": placed,
                "published": [{**r, "people": int(r["people"]) if r["people"] else None} for r in self._table("published.csv")]}
