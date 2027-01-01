"""The growth of cities (web/js/ext/growth/model.js) and the place of the day (web/js/ext/explore/placeOfDay.js), over the built web/data (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "small_touches_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class SmallTouchesJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        run = subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True)
        assert run.returncode == 0, run.stderr
        cls.got = json.loads(run.stdout)

    def test_growth(self):
        self.assertEqual(self.got["kolkata"], "▲ +6.5%")
        self.assertEqual(self.got["shrank"], "▼ −5.3%")

    def test_a_city_that_cannot_be_compared_says_nothing(self):
        self.assertEqual(self.got["unknown"], [None, None, None])

    def test_the_place_of_a_day(self):
        """The kinds take turns, and no peak comes twice before every one has had its day."""
        self.assertEqual(self.got["kinds"], ["city", "peak", "monument", "city"])
        self.assertTrue(self.got["same"] and self.got["early"] and self.got["later"])
        self.assertEqual(self.got["different"], self.got["peaks"])


if __name__ == "__main__":
    unittest.main()
