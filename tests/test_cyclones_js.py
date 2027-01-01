"""Cyclones year by year: cyclones.json and its builder, and web/js/ext/explore/cyclonesModel.js (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

from pipeline.build import cyclones
from pipeline.core.paths import WEB_DATA

SCRIPT = Path(__file__).parent / "js" / "cyclones_cases.mjs"


class CyclonesFile(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.doc = json.loads((WEB_DATA / "cyclones.json").read_text(encoding="utf-8"))
        cls.by = {s["name"][0]: s for s in cls.doc["storms"] if s["name"]}

    def test_the_famous_ones(self):
        for name, year, peak, state in (("Odisha super cyclone", 1999, 140, "OD"), ("Phailin", 2013, 115, "OD"), ("Hudhud", 2014, 100, "AP"),
                                        ("Amphan", 2020, 130, "WB"), ("Tauktae", 2021, 100, "GJ"), ("Vardah", 2016, 70, "TN")):
            s = self.by[name]
            self.assertEqual((s["year"], s["peak_kt"], s["over"][0]), (year, peak, state), name)
            self.assertIn("note", s)

    def test_the_year_is_the_calendars(self):
        self.assertEqual(self.by["Pabuk"]["year"], 2019)  # IBTrACS puts this storm of January 2019 in the season of 2018

    def test_every_written_line_is_a_storm(self):
        self.assertEqual(set(cyclones.written()) - {s["id"] for s in self.doc["storms"]}, set())

    def test_states_crossed(self):
        def at(x, y):
            return "A" if 10 <= x < 20 else "B" if x >= 20 else None

        self.assertEqual(cyclones.states_crossed([[0, 0, 0, 40], [3, 40, 0, 40]], 34, at), ["A", "B"])
        self.assertEqual(cyclones.states_crossed([[0, 0, 0, 40], [3, 40, 0, 30]], 34, at), [])  # no longer a cyclone
        self.assertEqual(cyclones.states_crossed([[0, 0, 0, 40], [30, 40, 0, 40]], 34, at), [])  # a gap


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class CyclonesJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        run = subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True, timeout=60)
        assert run.returncode == 0, run.stderr
        cls.got = json.loads(run.stdout)

    def test_wind(self):
        self.assertEqual(self.got["grades"], [0, 1, 1, 2, 3, 4, 4, 5])
        self.assertEqual(self.got["kmh"], [215, 240, 260])  # as IMD gives Phailin, Amphan and Odisha 1999

    def test_clock_leaves_out_the_quiet_weeks(self):
        self.assertEqual((self.got["hours"], self.got["empty"]), (95, 0))
        self.assertEqual(self.got["clock"], [True, True, True, 31, True])

    def test_where_a_storm_is(self):
        self.assertEqual(self.got["at"], [{"x": 50, "y": 0, "kt": 25}, {"x": 100, "y": 100, "kt": 50}, None, None, None, {"x": 900, "y": 0, "kt": 30}])

    def test_tracks(self):
        self.assertEqual(self.got["half"], [{"grade": 0, "pts": [[0, 0], [100, 0]]}, {"grade": 2, "pts": [[100, 0], [100, 50]]}])
        self.assertEqual((self.got["whole"], self.got["legs"], self.got["before"]), ([0, 2], 2, 0))
        self.assertEqual(self.got["far"], [7, 350])

    def test_words(self):
        self.assertEqual(self.got["words"], ["Cyclone of May 2001", "मई 2001 का चक्रवात", "बी", "1–2 May", "31 December – 2 January"])

    def test_the_lesson_says_what_the_file_says(self):
        r = self.got["real"]
        self.assertEqual((r["sum"], r["years"]), (r["storms"], 36))
        for text in r["step"]:
            for n in (r["storms"], r["bay"], r["storms"] - r["bay"]):
                self.assertIn(f" {n} ", text)
        self.assertGreater(r["seasons"] / r["storms"], 0.85)  # "mostly in two seasons"
        self.assertTrue(r["plays"])


if __name__ == "__main__":
    unittest.main()
