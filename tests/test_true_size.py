"""True size: pipeline/build/true_size.py on small shapes, its file, and the sentences of web/js/ext/trueSize (needs Node)."""

import copy
import json
import math
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

from pipeline.build import true_size as t
from pipeline.build.outlines import ring_area
from pipeline.core.paths import WEB_DATA

SCRIPT = Path(__file__).parent / "js" / "true_size_cases.mjs"


def box(w, s, e, n, step=0.5):
    """A box of lon/lat with points along its edges."""
    k, m = round((e - w) / step), round((n - s) / step)
    return ([(w + i * step, s) for i in range(k)] + [(e, s + i * step) for i in range(m)]
            + [(e - i * step, n) for i in range(k)] + [(w, n - i * step) for i in range(m)])


def box_km2(w, s, e, n):
    return t.R_EARTH_KM ** 2 * math.radians(e - w) * (math.sin(math.radians(n)) - math.sin(math.radians(s)))


class Shapes(unittest.TestCase):
    def test_the_same_box_is_as_large_in_the_north_as_it_is(self):
        for lat in (0, 30, 65):
            got = t.shape([[box(10, lat, 20, lat + 5)]])
            self.assertAlmostEqual(got["km2"] / box_km2(10, lat, 20, lat + 5), 1, 3)
            self.assertAlmostEqual(got["at"][0], 15, 2)

    def test_projection_and_its_inverse(self):
        at = t.EqualArea(78, 22)
        for p in ((78, 22), (100, 60), (20, -40)):
            for a, b in zip(at.inverse(*at(*p)), p):
                self.assertAlmostEqual(a, b, 6)
        self.assertLess(at(78, 30)[1], 0)  # north is up

    def test_a_hole_is_not_counted(self):
        got = t.shape([[box(0, 0, 10, 10), box(4, 4, 6, 6)]])
        self.assertAlmostEqual(got["km2"] / (box_km2(0, 0, 10, 10) - box_km2(4, 4, 6, 6)), 1, 3)
        a, b = (abs(ring_area(r)) for r in t.ring_points(got))
        self.assertGreater(a, b)

    def test_a_country_cut_at_the_180th_meridian_is_joined(self):
        got = t.whole([[box(170, 60, 180, 70)], [box(-180, 60, -175, 70)], [box(150, 60, 155, 62)]])
        self.assertEqual(len(got), 2)
        self.assertAlmostEqual(t.shape(got)["km2"] / (box_km2(170, 60, 185, 70) + box_km2(150, 60, 155, 62)), 1, 3)

    def test_far_parts_are_left_out(self):
        home, island, overseas = [box(0, 45, 5, 50)], [box(8, 42, 9, 43)], [box(-54, 2, -52, 5)]
        self.assertEqual(t.near_parts([island, home, overseas]), ([island, home], True))
        self.assertEqual(t.near_parts([home, island]), ([home, island], False))


class File(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.doc = json.loads((WEB_DATA / "true_size.json").read_text(encoding="utf-8"))

    def checked(self, doc):
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / "true_size.json").write_text(json.dumps(doc), encoding="utf-8")
            (Path(tmp) / "world.json").write_text((WEB_DATA / "world.json").read_text())
            return t.check(Path(tmp))

    def test_check(self):
        self.assertEqual([level for level, _ in self.checked(self.doc)], ["PASS"])
        bad = copy.deepcopy(self.doc)
        by = {s["id"]: s for s in bad["countries"]}
        by["PAK"].update({k: bad["india"][0][k] for k in ("km2", "at", "unit_km", "rings")})  # a neighbour that holds land of India
        by["DEU"]["km2"] *= 2
        said = " ".join(m for level, m in self.checked(bad) if level == "FAIL")
        self.assertIn("Pakistan holds land of India", said)
        self.assertIn("Germany is drawn", said)

    def test_areas_are_near_the_official_ones(self):
        """km², from https://data.worldbank.org/indicator/AG.SRF.TOTL.K2 (2022); Rajasthan and Keralam as on the districts' cards."""
        km2 = {s["id"]: s["km2"] for s in self.doc["india"] + self.doc["countries"]}
        for who, official in {"DEU": 357590, "CHE": 41290, "JPN": 377970, "NPL": 147180, "BRA": 8515770, "ZAF": 1219090, "AUS": 7741220, "RJ": 342786, "KL": 39072}.items():
            self.assertAlmostEqual(km2[who] / official, 1, delta=0.015, msg=who)

    def test_every_country_has_two_names(self):
        for s in self.doc["countries"]:
            self.assertRegex(s["hi"], r"^[\u0900-\u097f ,()-]+$")


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class TrueSizeJs(unittest.TestCase):
    def test_model(self):
        run = subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stderr)
        got = json.loads(run.stdout)
        self.assertEqual(got["say"][:4], ["Rajasthan is about as large as Germany.", "Keralam is about as large as Switzerland.",
                                          "Rajasthan is about 94 times as large as Goa.", "The Netherlands is about as large as Keralam."])
        self.assertRegex(got["say"][4], r"^The United States is about 2\.9 times as large as India\.$")
        self.assertRegex(got["say"][5], r"about 3,000 times as large as Chandigarh")
        self.assertEqual(got["area"], ["3,43,000 km²", "114 km²", "32,80,000 km²"])
        self.assertIn("DEU", got["like"][0])
        self.assertEqual(len(got["like"][0]), 5)
        self.assertEqual([x for x in got["like"][1] if len(x) == 3], [])  # no country is near Lakshadweep's size
        self.assertEqual(got["pairs"][:3] + got["pairs"][5:6], ["RJ-DEU", "KL-CHE", "RJ-DEU", "DEU-RJ"])
        for p in got["pairs"]:
            a, b = p.split("-")
            self.assertNotEqual(a, b)
        self.assertEqual(got["km"], [500, 1, 0.2, 20])
        self.assertEqual(got["notes"], [None, "The United States is drawn without its far-off parts.", True])
        self.assertTrue(got["fits"])


if __name__ == "__main__":
    unittest.main()
