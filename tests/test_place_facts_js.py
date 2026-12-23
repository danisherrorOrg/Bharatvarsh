"""web/js/app/placeFacts.js: the facts worked out for a card, and none where the data has a gap (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "place_facts_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class PlaceFactsJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.got = json.loads(subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True, check=True).stdout)

    def test_rank(self):
        self.assertEqual(self.got["rank"], {"n": 2, "of": 4})  # the one of unknown height does not count
        self.assertIsNone(self.got["unknown"])
        self.assertIsNone(self.got["alone"])

    def test_a_dam(self):
        facts = self.got["dam"]
        self.assertIn("The 2nd highest of the 4 dams on this map with a known height.", facts)
        self.assertIn("The highest of the 3 mapped in Odisha.", facts)
        self.assertIn("About 2 times as high as the Qutub Minar (72.5 m).", facts)
        self.assertIn("One of 2 dams on the Mahanadi on this map.", facts)

    def test_a_gap_gives_no_fact(self):
        self.assertFalse([f for f in self.got["noHeight"] if "high" in f or "null" in f or "NaN" in f])
        self.assertEqual(self.got["noSuchLayer"], [])
        self.assertEqual(self.got["notLoaded"], 2)  # its file is not there yet: only the city and the position

    def test_nearest_city(self):
        self.assertEqual(self.got["north"], "50 km north of Near, the nearest city, in a straight line.")
        self.assertIsNone(self.got["tooNear"])


if __name__ == "__main__":
    unittest.main()
