"""Questions in the search box, ranks in words, climate columns, leading oilseeds, the poster of a farming district, the CSV of 2050 (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class ToolsJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        out = subprocess.run(["node", str(Path(__file__).parent / "js" / "tools_cases.mjs")], capture_output=True, text=True, check=True)
        cls.got = json.loads(out.stdout)

    def test_questions(self):
        self.assertEqual(self.got["asks"], ["compare", "compare", "compare", "near", "growth", None, None, None])
        self.assertEqual(self.got["level"], {"kind": "compare", "a": "agra", "b": "pune", "level": "district"})

    def test_words(self):
        self.assertEqual(self.got["short"], ["2nd best", "3rd highest"])
        self.assertEqual(self.got["words"], ["A weak link (rank correlation 0.32)", "A moderate link (rank correlation −0.50)",
                                             "A strong link (rank correlation 0.65)", "No link to speak of (rank correlation 0.05)"])

    def test_climate_columns_are_the_means_of_the_hexes(self):
        own, mean, year = self.got["rain"]
        self.assertEqual((own, year), (mean, "1991–2020"))
        self.assertTrue(self.got["widths"])

    def test_oilseeds(self):
        self.assertEqual(self.got["oil"], {"Soybean": "MP", "Rapeseed and mustard": "RJ", "Groundnut": "GJ"})

    def test_compare_poster_and_csv(self):
        self.assertEqual(self.got["empty"], [True, False])
        self.assertEqual(self.got["farm"], ["Main crops", "Rain", "Rivers"])
        self.assertIsNone(self.got["town"])
        self.assertEqual(self.got["csv"][0], "X,days a year of 35 °C and more,1995–2014,,1,2,3")
        self.assertIn("SSP3-7.0", self.got["csv"][3])


if __name__ == "__main__":
    unittest.main()
