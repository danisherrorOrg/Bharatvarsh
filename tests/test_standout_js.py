"""web/js/app/standout*.js: what stands out about a district and which are like it, over the built web/data (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "standout_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class StandoutJs(unittest.TestCase):
    maxDiff = None

    @classmethod
    def setUpClass(cls):
        cls.got = {}
        for lang in ("en", "hi"):
            run = subprocess.run(["node", str(SCRIPT), lang], capture_output=True, text=True)
            assert run.returncode == 0, run.stderr
            cls.got[lang] = json.loads(run.stdout)

    def test_every_district_has_a_sentence(self):
        for lang, got in self.got.items():
            with self.subTest(lang):
                self.assertEqual(got["silent"], [])
                self.assertEqual(got["odd"], 0)
        said = self.got["en"]["said"]
        self.assertIn("under sugarcane, 18 times India's figure", said["Bijnor"])
        self.assertIn("mm of rain falls in a year (India:", said["Jaisalmer"])
        self.assertIn("about", said["Dhubri"])  # its borders changed: an estimate has no rank

    def test_hindi(self):
        self.assertEqual(self.got["hi"]["latin"], ["IT"])

    def test_a_figure_of_the_parent_district_does_not_stand_out(self):
        self.assertEqual(self.got["en"]["borrowed"], 0)
        self.assertEqual(self.got["en"]["estimatesRanked"], 0)

    def test_districts_like_it(self):
        got = self.got["en"]
        self.assertLessEqual(set(got["counts"]), {2, 3, 4})
        self.assertEqual(got["siblings"], 0)
        self.assertLessEqual(got["fromOneState"], 2)
        self.assertEqual([x[0] for x in got["like"]["Jaisalmer"]][:2], ["Barmer", "Bikaner"])
        self.assertEqual([x[1] for x in got["noCensus"]], [0, 0])

    def test_surprises(self):
        """Many, of many kinds, and none twice before all were shown."""
        s = self.got["en"]["surprises"]
        self.assertGreater(s["size"], 150)
        self.assertEqual(s["different"], s["size"])
        self.assertTrue(s["again"])
        self.assertGreater(len(self.got["en"]["kinds"]), 15)
