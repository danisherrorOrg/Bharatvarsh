"""Great lives as journeys (web/js/ext/explore/livesData.js): nineteen lives, a date and a source for every stop (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "lives_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class LivesJs(unittest.TestCase):
    maxDiff = None

    @classmethod
    def setUpClass(cls):
        run = subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True)
        assert run.returncode == 0, run.stderr
        cls.got = json.loads(run.stdout)

    def test_every_stop_is_complete(self):
        """Both languages with the same figures, the years in order, a source, and a place on the map."""
        self.assertEqual(self.got["bad"], [])

    def test_as_many_as_asked_for(self):
        self.assertTrue(15 <= len(self.got["ids"]) <= 20)
        self.assertLessEqual({"buddha", "ashoka", "shankara", "nanak", "mirabai", "lakshmibai", "vivekananda", "gandhi", "ambedkar", "bose"}, set(self.got["ids"]))
        self.assertTrue(all(5 <= n <= 13 for n in self.got["size"]))

    def test_what_lies_outside_india(self):
        """These stand in a neighbouring country or by the sea; a place beyond the map has its mark at the edge ("→")."""
        self.assertEqual([x for x in self.got["abroad"] if not x.startswith("→")], ["Banga", "Lahore", "Nankana Sahib", "Noakhali", "Rameswaram", "Shilaidaha", "Umerkot"])

    def test_the_slider(self):
        """A year shows the last stop not after it; where two share a year, the open one stays."""
        self.assertEqual(self.got["at"], ["Porbandar", "South Africa", "Sabarmati Ashram", "Dandi", "Delhi"])
        self.assertEqual(self.got["way"], [0, {"k": 1, "f": 0.5}, {"k": 12, "f": 0}])

    def test_dates(self):
        self.assertEqual(self.got["when"], [["about 563 BCE", "लगभग 563 ईसा पूर्व"], "2 October 1869"])
        self.assertEqual(self.got["span"], ["563–483 BCE", "563–483 ईसा पूर्व"])
        self.assertEqual(self.got["url"], "https://en.wikipedia.org/wiki/Siege_of_Chittorgarh_(1567%E2%80%931568)")


if __name__ == "__main__":
    unittest.main()
