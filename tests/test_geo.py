"""The India projection (pipeline/core/geo.py) and the map window it is fitted to."""

import math
import unittest

from pipeline.build.world import HEX_RADIUS_KM, MARGIN_KM
from pipeline.core.geo import ALBERS_INDIA, MAP_BBOX, R_EARTH_KM, Albers, MapProjection
from pipeline.core.hexgrid import HexGrid


def km_between(a, b):
    """Great-circle distance in km between two (lon, lat) points."""
    (lo1, la1), (lo2, la2) = [(math.radians(x), math.radians(y)) for x, y in (a, b)]
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * R_EARTH_KM * math.asin(math.sqrt(h))


class IndiaProjectionTest(unittest.TestCase):
    proj, width, height = MapProjection.fit(MAP_BBOX, MARGIN_KM)
    grid = HexGrid.covering(width, height, HEX_RADIUS_KM)

    def test_parameters(self):
        self.assertEqual(ALBERS_INDIA, {"lat1": 12.0, "lat2": 28.0, "lat0": 20.0, "lon0": 82.0})
        self.assertEqual(Albers().params, ALBERS_INDIA)
        self.assertEqual(MAP_BBOX, (66.0, 5.0, 99.0, 38.0))
        self.assertEqual(HEX_RADIUS_KM, 16.0)

    def test_delhi_round_trip(self):
        """Phase 2 'done when': Delhi projects into the grid and back within 1 km."""
        delhi = (77.2, 28.6)
        x, y = self.proj(*delhi)
        i = self.grid.cell_at(x, y)
        self.assertGreaterEqual(i, 0)
        self.assertLess(km_between(self.proj.inverse(x, y), delhi), 1.0)
        # and the hex it falls in has its centre within one hex radius
        cx, cy = self.grid.center(*self.grid.col_row(i))
        self.assertLessEqual(km_between(self.proj.inverse(cx, cy), delhi), HEX_RADIUS_KM + 0.5)

    def test_places_inside_the_map(self):
        """India's extremes and the island groups all land on the grid, away from its edge."""
        places = {
            "Gilgit": (74.31, 35.92), "Aksai Chin": (79.3, 35.2), "Tawang": (91.86, 27.59),
            "Kanyakumari": (77.54, 8.08), "Indira Point": (93.84, 6.75), "Port Blair": (92.73, 11.62),
            "Kavaratti": (72.64, 10.57), "Guhar Moti (Kutch)": (68.03, 23.87), "Kibithu": (96.98, 28.27),
            "Siachen (Indira Col)": (76.78, 35.67),
        }
        for name, (lon, lat) in places.items():
            x, y = self.proj(lon, lat)
            self.assertGreaterEqual(self.grid.cell_at(x, y), 0, name)
            self.assertTrue(100 < x < self.width - 100 and 100 < y < self.height - 100, name)
            self.assertLess(km_between(self.proj.inverse(x, y), (lon, lat)), 0.01, name)

    def test_bbox_corners_on_the_map_edge(self):
        """The map is the rectangle enclosing MAP_BBOX: every box point is inside, the extremes touch the edge."""
        west, south, east, north = MAP_BBOX
        pts = [(west + (east - west) * k / 20, south + (north - south) * j / 20) for k in range(21) for j in range(21)]
        xy = [self.proj(lon, lat) for lon, lat in pts]
        for x, y in xy:
            self.assertTrue(-1e-6 <= x <= self.width + 1e-6 and -1e-6 <= y <= self.height + 1e-6)
        self.assertAlmostEqual(min(x for x, _ in xy), 0.0, places=6)
        self.assertAlmostEqual(min(y for _, y in xy), 0.0, places=6)
        # the far edges: max x is at a corner; max y lies mid-way along the south edge, so sample it finely
        self.assertAlmostEqual(max(x for x, _ in xy), self.width, places=6)
        south_edge = [self.proj(west + (east - west) * k / 2000, south)[1] for k in range(2001)]
        self.assertAlmostEqual(max(south_edge), self.height, delta=1e-3)

    def test_equal_area(self):
        """A 1° box near Nagpur keeps its spherical area (Albers is equal-area)."""
        lon, lat = 79.0, 21.0
        # the box's edges along parallels are arcs; sample them densely for the shoelace area
        ring = [self.proj(lon + k / 50, lat) for k in range(51)] + [self.proj(lon + 1 - k / 50, lat + 1) for k in range(51)]
        area = abs(sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1]))) / 2
        sphere = R_EARTH_KM**2 * math.radians(1) * (math.sin(math.radians(lat + 1)) - math.sin(math.radians(lat)))
        self.assertAlmostEqual(area / sphere, 1.0, places=4)


if __name__ == "__main__":
    unittest.main()
