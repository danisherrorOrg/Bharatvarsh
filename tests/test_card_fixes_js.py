"""Facts, lists and names that were once wrong on the cards and the map (needs Node)."""

import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).parent.parent
SCRIPT = Path(__file__).parent / "js" / "card_fixes_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class CardFixesJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        run = subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True)
        assert run.returncode == 0, run.stderr
        cls.got = json.loads(run.stdout)

    def test_the_air_thins_with_height(self):
        self.assertEqual(self.got["air"], [100, 50, 32])  # half at 5,500 m, under a third on Kanchenjunga

    def test_one_place_is_named_once(self):
        self.assertEqual(self.got["stepwell"], ["Rani ki Vav"])
        self.assertEqual(self.got["park"], ["Periyar National Park"])
        self.assertEqual(self.got["sameId"], ["One"])
        self.assertEqual(self.got["apart"], ["Udayagiri", "Udayagiri"])

    def test_a_states_minerals(self):
        groups = dict(self.got["jharkhand"])
        self.assertIn("Jharia coalfield", groups["Coalfields"])
        self.assertIn("Raniganj coalfield", groups["Coalfields"])  # shared with West Bengal
        self.assertIn("Noamundi iron ore mines", groups["Mines"])

    def test_water(self):
        self.assertTrue(self.got["canalIds"])
        self.assertEqual(self.got["ganga"], [True, True])

    def test_a_name_with_several_spots_takes_the_first_free_one(self):
        self.assertEqual(self.got["spots"], [True])

    def test_hindi(self):
        self.assertEqual(self.got["english"], [])
        for text in self.got["bar"]:
            self.assertTrue(text)

    def test_all_three_island_groups_are_vulnerable_tribes(self):
        line = re.search(r"const PVTG = new Set\(\[(.*?)\]\)", (ROOT / "web/js/app/regionList.js").read_text(encoding="utf-8"), re.S).group(1).lower()
        for name in ("onge", "shompen", "sentinelese"):
            self.assertIn(name, line)


if __name__ == "__main__":
    unittest.main()
