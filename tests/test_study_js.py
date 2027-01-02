"""web/js/ext/study (chapters, memory cards) and web/js/app/physio.js (the physical divisions), over the built web/data (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "study_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class StudyJs(unittest.TestCase):
    maxDiff = None

    @classmethod
    def setUpClass(cls):
        run = subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True)
        assert run.returncode == 0, run.stderr
        cls.got = json.loads(run.stdout)

    def test_chapters(self):
        """Every lens, switch, site and 3D view exists, every step has a source, and both languages give the same figures."""
        self.assertEqual(self.got["bad"], [])
        self.assertEqual(sorted(self.got["ids"]), self.got["files"])  # a chapter that is written is in the list

    def test_classes(self):
        """Pick your class: Classes 6 to 12, and each has lenses enough to run by itself. What they name is checked with the chapters."""
        c = self.got["classes"]
        self.assertEqual((c["numbers"], c["of"]), ([6, 7, 8, 9, 10, 11, 12], [9, 12, None, None]))
        self.assertGreaterEqual(min(c["lenses"]), 3)

    def test_memory_cards(self):
        c = self.got["cards"]
        self.assertEqual(c["first"], ["a", "b"])  # two new ones at a time
        self.assertEqual(c["sameDay"], ["b", "c"])  # what was known waits, what was not comes again
        self.assertEqual((c["nextDay"], c["waiting"]), (["b", "a", "c"], 2))
        self.assertEqual((c["box"], c["known"]), (4, 1))
        self.assertEqual((c["broken"], c["blocked"]), (3, 1))  # a broken store or none does not stop the page
        self.assertEqual(c["mixed"], ["r"])

    def test_physical_divisions(self):
        self.assertEqual((self.got["outside"], self.got["none"]), (0, 0))
        self.assertTrue(all(self.got["share"]))
        self.assertEqual(self.got["districts"], {
            "Shimla": "mountains", "Leh(Ladakh)": "mountains", "Patna": "plains", "Ludhiana": "plains", "Jaisalmer": "desert", "Pune": "plateau", "Nagpur": "plateau",
            "Ranchi": "plateau", "East Khasi Hills": "plateau", "Puri": "coast", "Alappuzha": "coast", "Nicobars": "islands"})
        self.assertEqual((self.got["regions"], self.got["ring"]), ([True] * 3, None))


if __name__ == "__main__":
    unittest.main()
