from ..core.geo import load_geojson
from ..core.source import Source, SourceInfo
from .natural_earth import BASE, COUNTRIES, TAG


class CountryOutlines(Source):
    """The countries of the world, whole. A separate source from `natural_earth`, which keeps only what lies in the map window."""

    info = SourceInfo(
        id="country_outlines",
        title="Natural Earth 1:10m countries of the world (India point-of-view file)",
        publisher="Natural Earth",
        homepage="https://www.naturalearthdata.com/downloads/10m-cultural-vectors/",
        license="Public domain",
        description="Outlines of the countries of the world, for laying a state of India over them at its true size. They are the 1:10m India "
        "point-of-view file, so a neighbour's outline never holds land of India; India itself and its states are drawn from geoBoundaries "
        "instead. Inland waters are part of a country here. Dependencies, military bases and a few small disputed places are left out. "
        f"Files are pinned to the natural-earth-vector release {TAG}.",
        used_for=["True size: countries to compare with"],
    )

    def _path(self):
        return f"{TAG}/{COUNTRIES}.geojson"

    def fetch(self, force=False):
        self.download(f"{BASE}/{COUNTRIES}.geojson", self._path(), force=force)

    def process(self):
        out = []
        for f in load_geojson(self.raw_dir / self._path()):
            p, g = f["properties"], f["geometry"]
            if p["TYPE"] in ("Dependency", "Lease") or p["ADM0_A3"] in ("IND", "ALD", "FLK") or (p["TYPE"] == "Indeterminate" and p["ADM0_A3"] != "PSX"):
                continue
            polygons = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
            out.append({"id": p["ADM0_A3"], "name": p["ADMIN"], "hi": p["NAME_HI"], "polygons": [[[pt[:2] for pt in r] for r in poly] for poly in polygons]})
        return {"vintage": f"Natural Earth {TAG} (1:10m India-view countries)", "_files": [self._path()], "countries": out}
