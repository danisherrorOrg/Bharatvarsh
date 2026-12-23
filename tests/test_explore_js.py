"""web/js/ext/explore (stories, quiz), web/js/i18n (Hindi) and the city landmarks, over the built web/data (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "explore_cases.mjs"
WEB = Path(__file__).parent.parent / "web"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class ExploreJs(unittest.TestCase):
    maxDiff = None

    @classmethod
    def setUpClass(cls):
        run = subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True)
        assert run.returncode == 0, run.stderr
        cls.got = json.loads(run.stdout)

    def test_stories_match_the_map(self):
        """Every site and lens exists, the map flies to the site, and both languages give the same figures."""
        self.assertEqual(self.got["bad"], [])
        self.assertTrue(all(3 <= n <= 13 for n in self.got["steps"]))

    def test_quiz(self):
        for kind, q in self.got["quiz"].items():
            with self.subTest(kind):
                self.assertEqual(q["ten"], 10)
                self.assertEqual(q["names"], q["n"])  # no question is asked twice or could mean two places
                self.assertEqual(q["unsolvable"], [])
                self.assertFalse(q["sea"])
        self.assertEqual(self.got["miss"], {"ok": False, "far": True, "clicked": "Punjab"})

    def test_the_quiz_of_the_day_is_the_same_for_everybody(self):
        first, again, tomorrow = self.got["daily"]
        self.assertEqual(first, again)
        self.assertNotEqual(first, tomorrow)
        self.assertEqual(len(set(first)), 10)

    def test_map_to_print(self):
        p = self.got["print"]
        self.assertEqual((p["closed"], p["onLand"], p["noNaN"]), (True, True, True))
        self.assertEqual(p["names"], len({o for o in json.loads((WEB / "data" / "world.json").read_text())["owner"] if o >= 0}))

    def test_hindi(self):
        self.assertEqual(self.got["strange"], [])  # a name spelled unlike the map's would never be used
        self.assertEqual(self.got["statesWithout"], [])
        self.assertEqual(self.got["untranslated"], [])
        self.assertEqual(self.got["repeat"], [])  # translating a translation again would never end
        self.assertEqual(self.got["hindi"], ["साझा करें", "केरलम", "≈ केरलम", "केरलम, पंजाब", None, None, None])

    def test_landmarks(self):
        lm = self.got["landmarks"]
        self.assertTrue(lm["drawn"])
        self.assertEqual(lm["depth"], 0)
        self.assertEqual(len(lm["cities"]), 13)  # every city named in landmarks.js is a city of the map
        self.assertEqual(lm["used"], lm["all"])
        self.assertIsNone(lm["spill"])


if __name__ == "__main__":
    unittest.main()
