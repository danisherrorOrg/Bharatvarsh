"""web/js/ext/explore/myStateModel.js and app/myState.js: a state's place on every measure, over the built web/data (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "my_state_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class MyStateJs(unittest.TestCase):
    maxDiff = None

    @classmethod
    def setUpClass(cls):
        cls.got = {}
        for lang in ("en", "hi"):
            run = subprocess.run(["node", str(SCRIPT), lang], capture_output=True, text=True)
            assert run.returncode == 0, run.stderr
            cls.got[lang] = json.loads(run.stdout)

    def test_every_measure_places_every_state(self):
        got = self.got["en"]
        self.assertGreater(len(got["measures"]), 55)
        self.assertEqual(len(got["measures"]), len(set(got["measures"])))
        self.assertNotIn("energy_mw", got["measures"])  # only the big plants: no fair rank
        self.assertEqual(got["unknown"], [])
        self.assertTrue(got["complete"])
        self.assertTrue(got["descending"])
        self.assertTrue(got["meanInside"])

    def test_the_same_ranks_as_the_state_cards(self):
        self.assertEqual(self.got["en"]["yields"], [])

    def test_places_ties_and_missing_figures(self):
        """[place, how many share it, of how many]; null where there is no figure, never the last place."""
        some = self.got["en"]["some"]
        self.assertEqual(some["literacyKL"], [1, 0, 36])
        self.assertEqual(some["literacyBR"], [36, 0, 36])
        self.assertIsNone(some["gdpLD"])
        self.assertIsNone(some["riceDL"])
        self.assertEqual(some["sugarUP"][0], 1)
        place, tied, of = some["nuclearBR"]
        self.assertEqual(place + tied, of)  # the last place is shared by all that have none
        self.assertEqual(self.got["en"]["noNuclear"], tied + 1)

    def test_orders_and_extremes(self):
        got = self.got["en"]
        self.assertEqual(got["high"], [1, 1, 1])
        self.assertEqual(got["lastLD"], [None])  # a measure without a figure comes last
        self.assertIn("literacy", got["firstKL"])
        self.assertIn("literacy", got["lastBR"])
        self.assertNotIn("christian", got["lastBR"])  # religion and caste are no headline

    def test_mark(self):
        self.assertIsNone(self.got["en"]["none"])
        self.assertIn('.cn-tr[data-key="KL"]', self.got["en"]["css"])
        self.assertIn('[data-kind="state"][data-ref="7"]', self.got["en"]["css"])

    def test_hindi(self):
        """Every measure's name, topic and description."""
        self.assertEqual(self.got["hi"]["english"], [])
        self.assertEqual(self.got["hi"]["englishAbout"], [])


if __name__ == "__main__":
    unittest.main()
