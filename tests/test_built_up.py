"""Cities growing since 1975: built_up.json, its pictures and builder, and web/js/ext/built/model.js (needs Node)."""

import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

from pipeline.build import built_up
from pipeline.core.paths import WEB_DATA

SCRIPT = Path(__file__).parent / "js" / "built_cases.mjs"
DELHI = "07-500100000"


class BuiltUpFile(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.doc = json.loads((WEB_DATA / "built_up.json").read_text(encoding="utf-8"))

    def test_years_end_before_the_projections(self):
        self.assertEqual(self.doc["years"], list(range(1975, 2021, 5)))

    def test_figures_are_in_a_sensible_range(self):
        india = self.doc["india_km2"]
        self.assertTrue(30_000 < india[-1] < 45_000)  # a little over 1% of India
        self.assertTrue(2 < self.doc["cities"][DELHI]["built_km2"][-1] / self.doc["cities"][DELHI]["built_km2"][0] < 2.2)

    def test_a_picture_shows_what_its_figures_say(self):
        """The ground coloured by 1975 and by 2020 grows about as the ground under buildings does."""
        w, h, count = built_up.steps_in((WEB_DATA / "built" / f"{DELHI}.png").read_bytes())
        self.assertEqual(sum(count), w * h)
        self.assertEqual(count[11:], [0] * 5)
        self.assertTrue(1.5 < sum(count[1:]) / count[1] < 4)

    def test_neighbours(self):
        near = {i: (dx, dy) for i, dx, dy in self.doc["cities"][DELHI]["near"]}
        dx, dy = near["06-501100000"]  # Gurugram: to the south-west
        self.assertTrue(dx < 0 < dy)

    def test_a_broken_picture_is_found(self):
        good = (WEB_DATA / "built" / f"{DELHI}.png").read_bytes()
        for bad in (b"", good[:400], b"GIF" + good[3:]):
            with self.assertRaises(Exception):
                built_up.steps_in(bad)


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class BuiltJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.got = {}
        for lang in ("en", "hi"):
            run = subprocess.run(["node", str(SCRIPT), lang], capture_output=True, text=True, timeout=60)
            assert run.returncode == 0, run.stderr
            cls.got[lang] = json.loads(run.stdout)
        cls.en = cls.got["en"]

    def test_address(self):
        self.assertEqual(self.en["addresses"], ["india", "india,1990", f"{DELHI},1990", DELHI, None, None, None, None])
        self.assertEqual(self.en["dated"], [False, True])

    def test_words(self):
        self.assertEqual(self.en["says"], ["296 km² under buildings in 1975", "607 km² under buildings in 2020, 2.1 times as much as in 1975"])

    def test_large_cities_that_spread_most(self):
        names, times = zip(*self.en["most"])
        self.assertIn("Bengaluru", names)
        self.assertEqual(list(times), sorted(times, reverse=True))
        self.assertLess(times[0], 5)

    def test_lens(self):
        self.assertTrue(self.en["lens"]["land"])
        self.assertTrue(0.1 < self.en["lens"]["top"] < 0.5)
        self.assertTrue(self.en["lens"]["credit"].startswith("Data: GHSL, European Commission JRC"))

    def test_picture(self):
        first, last = self.en["paint"]
        self.assertEqual(first[:3], first[8:11])  # what comes by 2020 is bare ground in 1975
        self.assertNotEqual(last[:3], last[8:11])
        self.assertEqual(first[4:7], last[4:7])
        self.assertEqual(self.en["bars"], [2, 5, 10])
        self.assertEqual(self.en["cities"], 468)

    def test_hindi(self):
        for text in self.got["hi"]["words"]:
            self.assertIsNone(re.search("[A-Za-z]", text), text)


if __name__ == "__main__":
    unittest.main()
