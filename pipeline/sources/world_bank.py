"""World Development Indicators: ten figures of every country, from the World Bank's API.

https://datahelpdesk.worldbank.org/knowledgebase/articles/889392-about-the-indicators-api-documentation describes the API. Its list of
"countries" also holds groups (South Asia, High income): those have the region "NA" and are left out, but for the world (WLD).
Each indicator's own metadata (https://api.worldbank.org/v2/sources/2/series/NY.GDP.MKTP.CD/metadata) gives its licence: CC BY 4.0 for all ten.
"""

from __future__ import annotations

import json

from ..core.source import Source, SourceInfo

API = "https://api.worldbank.org/v2"
YEARS = "2016:2030"  # the API sends the years there are
# key → the World Bank's code
INDICATORS = {
    "population": "SP.POP.TOTL", "life": "SP.DYN.LE00.IN", "gdp": "NY.GDP.MKTP.CD", "gdp_person": "NY.GDP.PCAP.CD",
    "exports": "NE.EXP.GNFS.CD", "imports": "NE.IMP.GNFS.CD", "articles": "IP.JRN.ARTC.SC", "internet": "IT.NET.USER.ZS",
    "area": "AG.LND.TOTL.K2", "cereals": "AG.PRD.CREL.MT",
}


def rows_of(text: str) -> tuple[dict, list[dict]]:
    """(the head, the rows) of an answer of the API; an error, or an answer in more than one page, is refused."""
    doc = json.loads(text)
    if len(doc) != 2 or not doc[1]:
        raise ValueError(f"World Bank API: no data, {str(doc)[:200]}")
    if doc[0]["pages"] != 1:
        raise ValueError(f"World Bank API: {doc[0]['pages']} pages, only the first was read")
    return doc[0], doc[1]


class WorldBank(Source):
    info = SourceInfo(
        id="world_bank",
        title="World Development Indicators",
        publisher="The World Bank",
        homepage="https://datacatalog.worldbank.org/search/dataset/0037712",
        license="CC BY 4.0",
        description="Ten figures of every country: population, life expectancy, GDP, GDP per person, exports, imports, science articles, "
        "internet users, land area and cereal harvest. The World Bank collects them from the United Nations, the FAO, the ITU, the US "
        "National Science Foundation and the countries' own statistics offices.",
        used_for=["India in the world"],
    )

    def fetch(self, force=False):
        self.download(f"{API}/country?format=json&per_page=400", "countries.json", force=force)
        for key, code in INDICATORS.items():
            self.download(f"{API}/country/all/indicator/{code}?format=json&date={YEARS}&per_page=10000", f"{key}.json", force=force)

    def process(self):
        read = lambda name: rows_of((self.raw_dir / name).read_text(encoding="utf-8"))  # noqa: E731
        countries = {c["id"]: {"code": c["iso2Code"], "name": c["name"].strip()} for c in read("countries.json")[1] if c["region"]["id"] != "NA"}
        indicators, updated = {}, ""
        for key in INDICATORS:
            head, rows = read(f"{key}.json")
            updated = max(updated, head["lastupdated"])
            years: dict[str, dict[str, float]] = {}
            for r in rows:
                if r["value"] is not None and (r["countryiso3code"] in countries or r["countryiso3code"] == "WLD"):
                    years.setdefault(r["date"], {})[r["countryiso3code"]] = r["value"]
            indicators[key] = years
        return {"vintage": f"World Development Indicators, updated {updated}", "_files": ["countries.json", *(f"{k}.json" for k in INDICATORS)],
                "countries": countries, "indicators": indicators}
