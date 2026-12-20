from ..core.geo import bbox_intersects, geojson_lines, geojson_rings, load_geojson
from ..core.source import Source, SourceInfo

# Pinned to a release tag so the content (and sha256) cannot change under the same URL.
TAG = "v5.1.2"
BASE = f"https://raw.githubusercontent.com/nvkelso/natural-earth-vector/{TAG}/geojson"
# lon/lat window (west, south, east, north) that covers the whole hex grid, which reaches lon 62.1-103.3,
# lat 3.8-38.9 at its corners (MAP_BBOX in core/geo.py plus the Albers curvature).
BBOX = (61.0, 3.0, 104.0, 40.0)
# Country outlines come from Natural Earth's India point-of-view file, which draws India's official boundary
# (all of Jammu and Kashmir, Ladakh, Aksai Chin and Arunachal Pradesh). Never use the default admin-0 file.
COUNTRIES = "ne_10m_admin_0_countries_ind"
# River names as they are written in India (Natural Earth spells some with stray diacritics or in English).
RIVER_NAMES = {"Ganges": "Ganga", "Godävari": "Godavari", "Mahäna Nadï": "Mahanadi"}


class NaturalEarth(Source):
    info = SourceInfo(
        id="natural_earth",
        title="Natural Earth (countries from the 1:10m India point-of-view file; 1:50m lakes and rivers)",
        publisher="Natural Earth",
        homepage="https://www.naturalearthdata.com/",
        license="Public domain",
        description="Neighbouring countries (Pakistan, Afghanistan, China, Nepal, Bhutan, Bangladesh, Myanmar, Sri Lanka "
        "and others in the map window; shown fogged), large lakes and major rivers. Country outlines are the 1:10m "
        "India point-of-view file, so the borders match India's official boundary. "
        f"Files are pinned to the natural-earth-vector release {TAG}.",
        used_for=["Foreign land (India's neighbours)", "Lakes", "Rivers"],
    )

    FILES = [COUNTRIES, "ne_50m_lakes", "ne_50m_rivers_lake_centerlines"]

    def _path(self, name):
        return f"{TAG}/{name}.geojson"

    def fetch(self, force=False):
        for name in self.FILES:
            self.download(f"{BASE}/{name}.geojson", self._path(name), force=force)

    def _features(self, name):
        return load_geojson(self.raw_dir / self._path(name))

    def process(self):
        # Every country but India with land in the window (Pakistan, China, Nepal, Bangladesh, Sri Lanka...),
        # keeping only its rings there, so foreign coasts inside the map are land rather than sea.
        countries = []
        for f in self._features(COUNTRIES):
            if "IND" in (f["properties"].get("ADM0_A3"), f["properties"].get("ADM0_A3_IN")):
                continue
            rings = [r for r in geojson_rings(f["geometry"]) if bbox_intersects(r, BBOX)]
            if rings:
                countries.append({"name": f["properties"]["ADMIN"], "rings": rings})
        lakes = []
        for f in self._features("ne_50m_lakes"):
            rings = geojson_rings(f["geometry"])
            if rings and bbox_intersects(rings[0], BBOX):
                lakes.append({"name": f["properties"].get("name"), "rings": rings})
        rivers = []
        for f in self._features("ne_50m_rivers_lake_centerlines"):
            p = f["properties"]
            for line in geojson_lines(f["geometry"]):
                if bbox_intersects(line, BBOX):
                    rivers.append(
                        {"name": RIVER_NAMES.get(p.get("name"), " ".join(str(p.get("name") or "").split()) or None), "rank": p.get("scalerank", 10), "featurecla": p.get("featurecla"), "line": line}
                    )
        return {
            "vintage": f"Natural Earth {TAG} (1:10m India-view countries, 1:50m lakes and rivers)",
            "_files": [self._path(n) for n in self.FILES],
            "countries": countries,
            "lakes": lakes,
            "rivers": rivers,
        }


class NaturalEarthRoads(Source):
    """Natural Earth 1:10m roads and railroads (tile improvements). A separate source from the 1:50m set so the
    map's land and water (which the `world` builder reads) do not depend on these two ~45 MB files."""

    info = SourceInfo(
        id="natural_earth_roads",
        title="Natural Earth 1:10m roads and railroads",
        publisher="Natural Earth",
        homepage="https://www.naturalearthdata.com/",
        license="Public domain",
        description="Interstates, US highways and major state roads, and main railroads, as 1:10m line work. "
        "Shown as map art (roads and rail between hex centres), not as statistics: the road alignment dates from "
        "Natural Earth's older releases, carries no traffic or owner data, and the rail layer holds about half of the "
        f"real US rail network. Files are pinned to the natural-earth-vector release {TAG}.",
        used_for=["Interstates and major highways on the map", "Railroads on the map"],
    )

    FILES = ["ne_10m_roads", "ne_10m_railroads"]

    def _path(self, name):
        return f"{TAG}/{name}.geojson"

    def fetch(self, force=False):
        for name in self.FILES:
            self.download(f"{BASE}/{name}.geojson", self._path(name), force=force)

    def process(self):
        roads, rail, types = [], [], {}
        for f in load_geojson(self.raw_dir / self._path("ne_10m_roads")):
            p = f["properties"]
            if p.get("sov_a3") != "USA" or p.get("featurecla") == "Ferry":
                continue
            types[p.get("type")] = types.get(p.get("type"), 0) + 1
            if p.get("type") == "Ferry Route":
                continue
            lines = [ln for ln in geojson_lines(f["geometry"]) if bbox_intersects(ln, BBOX)]
            if not lines:
                continue
            roads.append({
                "level": p.get("level") or None,          # Interstate | Federal | State | None
                "type": p.get("type") or None,            # Major Highway, Secondary Highway, Beltway, ...
                "name": (str(p.get("name")).strip() or None) if p.get("name") not in (None, "") else None,
                "expressway": 1 if p.get("expressway") == 1 else 0,
                "scalerank": p.get("scalerank"),
                "lines": [[(round(x, 4), round(y, 4)) for x, y in ln] for ln in lines],
            })
        for f in load_geojson(self.raw_dir / self._path("ne_10m_railroads")):
            p = f["properties"]
            # No country field: the bbox keeps Canadian and Mexican lines too; the builder clips to US land.
            lines = [ln for ln in geojson_lines(f["geometry"]) if bbox_intersects(ln, BBOX)]
            if lines:
                rail.append({"scalerank": p.get("scalerank"), "category": p.get("category"),
                             "lines": [[(round(x, 4), round(y, 4)) for x, y in ln] for ln in lines]})
        print(f"    {len(roads)} US road features ({types}), {len(rail)} rail features in the map window")
        return {
            "vintage": f"Natural Earth {TAG} (1:10m)",
            "_files": [self._path(n) for n in self.FILES],
            "roads": roads,
            "rail": rail,
        }
