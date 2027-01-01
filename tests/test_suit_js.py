"""web/js/ext/explore/suit*.js: "Where would suit you?", over the built web/data (needs Node)."""

import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "suit_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class SuitJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.got = {}
        for lang in ("en", "hi"):
            run = subprocess.run(["node", str(SCRIPT), lang], capture_output=True, text=True)
            assert run.returncode == 0, run.stderr
            cls.got[lang] = json.loads(run.stdout)
        cls.en = cls.got["en"]

    def test_places(self):
        self.assertEqual(self.en["places"]["ties"], [0, 0, 0, 2 / 3, 1], "equal figures share a place, and the best has all the points")
        self.assertEqual(self.en["places"]["same"], [1, 1])
        self.assertEqual(self.en["places"]["none"], [None, 0, 1])

    def test_address(self):
        self.assertEqual(self.en["address"], {"back": "summer3,rain-2", "junk": None, "noOpposite": None, "none": {}, "empty": "none"})

    def test_a_missing_figure_is_left_out(self):
        gap = self.en["gap"]
        self.assertEqual((gap["known"], gap["asked"]), (1, 2))
        self.assertEqual(gap["match"], gap["alone"], "the match is that of the figure there is")
        self.assertIsNone(gap["tooFew"], "figures for under half of the weight make no match")

    def test_who_is_matched(self):
        en = self.en
        self.assertEqual(en["missing"], [])
        self.assertEqual(en["nothing"], 0)
        self.assertEqual(en["noDistricts"], 0)
        self.assertEqual(en["ranked"], en["districts"] - 2)
        self.assertTrue(0 <= en["range"][0] < en["range"][1] <= 1)

    def test_the_best(self):
        en = self.en
        self.assertEqual(en["literate"], en["bestLiterate"])
        self.assertIn("Leh(Ladakh)", en["cool"])
        self.assertIn("Jaisalmer", en["dry"])
        self.assertIn("Udupi", en["wet"])
        self.assertEqual(en["says"], {"pune": "Pune is here", "coast": "on the coast", "shimla": "hills in the district", "agra": "sea 820 km away"})

    def test_religion_and_caste_are_not_asked(self):
        self.assertFalse({"religion", "hindu", "muslim", "christian", "sikh", "buddhist", "sc", "st", "language", "other_language"} & set(self.en["ids"]))

    def test_hindi(self):
        for text in self.got["hi"]["words"]:
            self.assertIsNone(re.search("[A-Za-z]", text), text)

    def test_lens(self):
        self.assertTrue(self.en["lens"]["agrees"])
        self.assertLess(*self.en["lens"]["domain"])
        self.assertTrue(self.en["flooded"].startswith("Data: India Flood Inventory, IIT Delhi (CC BY-NC 4.0)"), self.en["flooded"])


if __name__ == "__main__":
    unittest.main()
