"""The names of the districts on the map (web/js/render/districtNames.js, labels.js) and the toolbar's steps (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "map_text_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class MapTextJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.got = json.loads(subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True, check=True).stdout)

    def test_a_district_is_named_on_its_middle_hex(self):
        """One without a hex of its own has no name on the map."""
        self.assertEqual(self.got["spots"], [["Dohad", 30, 3], ["Jhabua", 90, 1]])

    def test_district_names_give_way(self):
        self.assertEqual(self.got["soft"], ["Hill"])  # to the big state names, which other names may cross
        self.assertEqual(self.got["weaker"], ["Station"])

    def test_a_lens_shows_them_earlier_and_the_quiz_never(self):
        self.assertEqual(self.got["farTerrain"], [])
        self.assertIn("Dohad", self.got["farLens"])
        self.assertIn("Dohad", self.got["nearTerrain"])
        self.assertFalse(self.got["quiz"])

    def test_a_metropolis_is_never_left_unnamed(self):
        """Bengaluru's plate moves aside from Chennai's; a smaller city in the way has none, and no plate covers the open pin."""
        run = subprocess.run(["node", str(SCRIPT.with_name("banners_cases.mjs"))], capture_output=True, text=True, check=True)
        self.assertEqual(json.loads(run.stdout), {"big": ["Chennai", "Bengaluru"], "apart": True, "small": ["Chennai"], "pin": 0})

    def test_toolbar_steps(self):
        self.assertEqual(self.got["steps"], [0, 2])


if __name__ == "__main__":
    unittest.main()
