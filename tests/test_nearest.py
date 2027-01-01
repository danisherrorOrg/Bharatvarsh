"""How far the nearest station, airport and port are: the builder's measuring, the built file, and web/js/nearest.js (needs Node)."""

import json
import math
import shutil
import subprocess
import unittest
from pathlib import Path

from pipeline.build import nearest
from pipeline.core.geo import MAP_BBOX, MapProjection, Shape
from pipeline.core.paths import WEB_DATA

PROJ = MapProjection.fit(MAP_BBOX)[0]


class Measuring(unittest.TestCase):
    def test_great_circle(self):
        # Delhi to Mumbai airports: about 1,136 km on the globe
        self.assertAlmostEqual(nearest.km((77.0833, 28.5574), (72.8681, 19.0886)), 1136, delta=5)
        self.assertEqual(nearest.km((80, 20), (80, 20)), 0)

    def test_the_search_finds_what_trying_all_finds(self):
        places = [{"lon": 70 + (k * 37 % 200) / 10, "lat": 9 + (k * 53 % 240) / 10, "place": str(k)} for k in range(150)]
        near, at = nearest.Nearest(places, PROJ), [PROJ(p["lon"], p["lat"]) for p in places]
        for k in range(60):
            x, y = PROJ(67 + k * 0.5, 7 + (k * 7 % 29))
            self.assertEqual(near(x, y)[1], min(range(150), key=lambda j: math.hypot(at[j][0] - x, at[j][1] - y)))

    def test_one_place_far_away(self):
        near = nearest.Nearest([{"lon": 93.0, "lat": 11.0, "place": "a"}], PROJ)
        self.assertEqual(near(*PROJ(70.0, 30.0))[1], 0)

    def test_samples_lie_inside_and_a_speck_has_one(self):
        tri = Shape([[(0, 0), (90, 0), (0, 90)]])
        pts = nearest.sample(tri)
        self.assertGreaterEqual(len(pts), nearest.MIN_POINTS)
        self.assertTrue(all(tri.contains(x, y) for x, y in pts))
        self.assertTrue(nearest.sample(Shape([[(0, 0), (0.01, 0), (0, 0.01)]])))

    def test_rounding_and_names(self):
        self.assertEqual([nearest.rounded(v) for v in (0, 4.26, 9.96, 73.4)], [0.1, 4.3, 10, 73])
        self.assertEqual([nearest.short(n) for n in ("Kolkata Dock System (Syama Prasad Mookerjee Port)", "Port of Navlakhi", "Vizhinjam International Seaport",
                                                     "Deendayal Port (Kandla)", "JAKHO PORT")], ["Kolkata", "Navlakhi", "Vizhinjam", "Kandla", "Jakho"])


class BuiltFile(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.doc = json.loads((WEB_DATA / "nearest.json").read_text())
        counties = json.loads((WEB_DATA / "counties.json").read_text())
        name = counties["columns"].index("name")
        cls.of = {c[name]: dict(zip(cls.doc["columns"], r)) for c, r in zip(counties["rows"], cls.doc["rows"])}

    def test_well_known_places(self):
        self.assertEqual((self.of["Jodhpur"]["near_airport_name"], self.of["Jodhpur"]["near_port_name"]), ("Jodhpur", "Navlakhi"))
        self.assertLess(self.of["Mumbai"]["near_station"], 3)
        self.assertLess(self.of["Mumbai"]["near_hospital"], 4)
        self.assertLess(self.of["Nicobars"]["near_hospital"], 100)  # the islands' own hospitals
        self.assertLess(self.of["Chandigarh"]["near_airport"], 12)
        self.assertGreater(self.of["Nicobars"]["near_station"], 1000)  # no railway on the islands

    def test_no_port_that_is_not_there_yet(self):
        named = {r["near_port_name"] for r in self.of.values()}
        self.assertFalse(named & {nearest.short(n) for n in nearest.NOT_SEAPORTS})
        ports = {h["name"] for h in json.loads((WEB_DATA / "transport.json").read_text())["harbours"]}
        self.assertEqual(set(nearest.NOT_SEAPORTS) - ports, set(), "a name that is no longer in transport.json")

    def test_check(self):
        self.assertEqual([level for level, _ in nearest.check(WEB_DATA)], ["PASS"])


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class NearestJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        script = Path(__file__).parent / "js" / "nearest_cases.mjs"
        cls.got = json.loads(subprocess.run(["node", str(script)], capture_output=True, text=True, check=True).stdout)

    def test_lenses_and_columns(self):
        d = self.got
        self.assertEqual(d["group"], ["distance", "farming"])
        self.assertTrue(d["without"] and d["twice"] and d["rest"])
        self.assertEqual(d["rowLengths"], [d["columns"]])

    def test_card(self):
        d = self.got
        self.assertRegex(d["jodhpur"], r"Airport Jodhpur \d+ km")
        self.assertIn("no railway on the islands", d["nicobars"])
        self.assertEqual(d["pok"], "")
        self.assertEqual(d["facts"], ["Hospital", "Railway station", "Airport", "Seaport"])

    def test_hindi(self):
        self.assertEqual(self.got["noHindi"], [])


if __name__ == "__main__":
    unittest.main()
