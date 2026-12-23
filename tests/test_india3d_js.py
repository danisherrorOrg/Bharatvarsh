"""web/js/ext/india3d: the 3D model of India, its texts and its figures against the data (needs Node)."""

import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "india3d_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class India3dJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.got = json.loads(subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True, check=True).stdout)

    def near(self, value, want, by):
        self.assertLessEqual(abs(value - want), by, value)

    def test_the_ground_is_where_the_texts_say(self):
        h = self.got["heights"]
        self.near(h["delhi"], 220, 15)
        self.near(h["kolkata"], 10, 5)
        self.near(h["haridwar"], 314, 40)  # the town's height; its square of 4 km has the first hills in it
        wall = self.got["wall"]  # the cut along 16° N: up at 700 m within 60 km, and falling to the east
        self.assertGreater(wall["at60"], 700)
        self.near(wall["at100"], 700, 90)
        self.near(wall["at480"], 300, 60)

    def test_places_are_on_the_official_side_of_the_border(self):
        agra, srinagar, gilgit, lahore, kathmandu = self.got["places"]
        self.assertEqual((agra, srinagar), ("Agra", "Srinagar"))
        self.assertIn("Gilgit-Baltistan", gilgit)
        self.assertEqual((lahore, kathmandu), (None, None))

    def test_the_prisms_cover_india(self):
        self.near(self.got["area"], 3_287_000, 15_000)  # km², Survey of India's area: 3,287,263

    def test_the_mesh_uses_its_points(self):
        self.assertEqual(self.got["mesh"]["big"], self.got["mesh"]["points"] - 1)
        self.assertGreater(self.got["mesh"]["triangles"], 400_000)

    def test_every_name_has_a_place_and_two_languages(self):
        self.assertGreaterEqual(len(self.got["landforms"]), 14)
        for en, hi, found in self.got["landforms"]:
            self.assertTrue(found, en)
            self.assertRegex(hi, "[ऀ-ॿ]", en)
        self.assertNotIn(None, self.got["peaks"])
        for id_, en, hi, text, text_hi in self.got["texts"]:
            self.assertRegex(hi, "[ऀ-ॿ]", id_)
            self.assertFalse(re.search("[ऀ-ॿ]", en + text), id_)
            self.assertRegex(text_hi, "[ऀ-ॿ]", id_)
        self.assertEqual(self.got["riversWithoutHindi"], [])

    def test_the_cuts_cross_what_they_name(self):
        cuts = self.got["cuts"]
        for id_, cut in cuts.items():
            self.assertLess(cut["off"], 15, id_)  # km from the way to the farthest of its names
        self.assertTrue({"Ganga", "Narmada", "Godavari", "Krishna"} <= set(cuts["north-south"]["rivers"]))
        self.assertGreater(cuts["north-south"]["top"], 5000)
        self.assertIn("Brahmaputra", cuts["plains"]["rivers"])

    def test_figures(self):
        got = self.got["figures"]
        self.assertEqual((self.got["figuresMissing"], self.got["empty"]), ([], []))
        self.assertAlmostEqual(got["kerala"], 0.94, places=2)
        self.assertEqual((got["rank"]["n"], got["year"]), (1, "2011"))
        self.assertTrue(any("Gilgit" in n for n in got["uncounted"]))
        self.assertEqual(set(got["theirs"]), {None})  # no figure, not 0 and not a neighbour's
        self.assertEqual([r and r["n"] for r in self.got["ranks"]], [2, None, 1, 2, 4])
        self.assertGreater(self.got["heightOf"][0], 0)  # the lowest figure still stands up; only "no figure" is flat

    def test_addresses(self):
        self.assertEqual(self.got["address"], ["land", "land.himalaya", "land.cut-plains", "figures.literacy", "figures.literacy.districts"])
        self.assertEqual(self.got["bad"], [None, None, None])

    def test_the_camera(self):
        self.assertEqual(self.got["back"], [120, -300])
        self.assertEqual(self.got["hidden"], [True, False])


if __name__ == "__main__":
    unittest.main()
