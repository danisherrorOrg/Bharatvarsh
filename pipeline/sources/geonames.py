"""GeoNames: positions of India's cities (the Census publishes no coordinates for its towns)."""

from __future__ import annotations

import io
import zipfile

from ..core.source import Source, SourceInfo

URL = "https://download.geonames.org/export/dump/cities15000.zip"


class GeonamesCities(Source):
    info = SourceInfo(
        id="geonames_cities",
        title="GeoNames cities15000 (populated places of 15,000 people or more), India",
        publisher="GeoNames",
        homepage="https://download.geonames.org/export/dump/",
        license="Creative Commons Attribution 4.0 (CC BY 4.0)",
        description="Latitude and longitude of every Indian city or town of 15,000 people or more, with its other "
        "spellings (Bengaluru/Bangalore, Ahmedabad/Ahmadabad). A city banner is placed at the GeoNames point that "
        "matches the Census urban agglomeration's main town; the census, not GeoNames, gives every number.",
        used_for=["City positions", "Towns of 15,000 or more outside the cities, with their population"],
    )

    def fetch(self, force=False):
        self.download(URL, "cities15000.zip", force=force, expect_binary=True)

    def process(self):
        with zipfile.ZipFile(self.raw_dir / "cities15000.zip") as z:
            text = io.TextIOWrapper(z.open("cities15000.txt"), encoding="utf-8")
            places = []
            for line in text:
                f = line.rstrip("\n").split("\t")
                if f[8] != "IN":
                    continue
                places.append({
                    "id": int(f[0]), "name": f[1], "ascii": f[2],
                    "alt": [a for a in f[3].split(",") if a and a.isascii()],
                    "lat": float(f[4]), "lon": float(f[5]), "fcode": f[7], "admin1": f[10],
                    "population": int(f[14] or 0),
                })
        print(f"    {len(places)} Indian places")
        return {"vintage": "GeoNames cities15000", "_files": ["cities15000.zip"], "places": places}
