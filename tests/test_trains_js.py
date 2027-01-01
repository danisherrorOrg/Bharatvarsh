"""Trains through a day: trains.json, its builder, and web/js/ext/moving/model.js (needs Node)."""

import json
import math
import shutil
import subprocess
import unittest
from itertools import accumulate
from pathlib import Path

from pipeline.build import trains
from pipeline.core.paths import WEB_DATA

SCRIPT = Path(__file__).parent / "js" / "trains_cases.mjs"
AT = {"A": (0, 0), "B": (20, 0), "C": (40, 0), "D": (60, 0), "X": (40, 900), "N": (40, 6)}


class Builder(unittest.TestCase):
    def test_names(self):
        self.assertEqual(trains.tidy("HOWRAH - PUNE AC Duronto Exp"), "Howrah – Pune AC Duronto Express")
        self.assertEqual(trains.tidy("Falaknuma Lingampalli MMTS*"), "Falaknuma Lingampalli MMTS")

    def test_a_wrong_position_is_dropped(self):
        way = trains.clean([["A", 1, 0, 0], ["B", 1, 20, 20], ["X", 1, 40, 42], ["D", 1, 60, 60]], AT)
        self.assertEqual([c for c, _, _ in way], ["A", "B", "D"])

    def test_a_wrong_start_is_dropped(self):
        way = trains.clean([["X", 1, 0, 0], ["B", 1, 20, 20], ["C", 1, 40, 42], ["D", 1, 60, 60]], AT)
        self.assertEqual([c for c, _, _ in way], ["B", "C", "D"])

    def test_over_midnight(self):
        way = trains.clean([["A", 1, 1430, 1430], ["B", 1, 5, 10], ["C", 2, 30, 30]], AT)  # the day of B is one too low
        self.assertEqual(way, [["A", 1430, 1430], ["B", 1445, 1450], ["C", 1470, 1470]])

    def test_a_stop_stays_and_a_station_on_the_line_goes(self):
        self.assertEqual([c for c, _, _ in trains.thin([["A", 0, 0], ["B", 20, 20], ["C", 40, 41], ["D", 61, 61]], AT)], ["A", "C", "D"])
        self.assertEqual([c for c, _, _ in trains.thin([["A", 0, 0], ["N", 40, 40], ["D", 60, 60]], AT)], ["A", "N", "D"])  # a bend

    def test_the_way_follows_the_lines(self):
        pairs = trains.lines([[["A", 0, 0], ["B", 20, 20], ["C", 40, 40], ["D", 60, 60]], [["A", 0, 0], ["C", 30, 30]]], AT)
        self.assertEqual(pairs, [("A", "B"), ("B", "C"), ("C", "D")])  # not A to C, which only skips B
        way = trains.along([["A", 0, 0], ["D", 60, 60]], AT, trains.Railway(pairs, AT))
        self.assertEqual([(c, round(a)) for c, a, _ in way], [("A", 0), ("B", 20), ("C", 40), ("D", 60)])

    def test_the_file(self):
        doc = json.loads((WEB_DATA / "trains.json").read_text(encoding="utf-8"))
        self.assertEqual(doc["year"], 2016)
        self.assertFalse([t[0] for t in doc["trains"] if t[0].startswith("0") or not t[0].isdigit()])
        self.assertGreater(len(doc["trains"]), 4800)
        # A train's way is no longer than the km the timetable gives for it, but for what the positions are off by.
        st, far = doc["stations"], 0
        for t in doc["trains"]:
            stops = list(accumulate(t[5]))
            far += bool(t[3] and sum(math.dist(st[a][2:4], st[b][2:4]) for a, b in zip(stops, stops[1:])) > 1.15 * t[3] + 20)
        self.assertLess(far, 0.02 * len(doc["trains"]))


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class TrainsJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        run = subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True, timeout=60)
        if run.returncode:
            raise AssertionError(run.stderr)
        cls.d = json.loads(run.stdout)

    def test_places(self):
        self.assertEqual(self.d["places"], [[0, 0, 0, True], [50, 0, 0, False], [100, 0, 1, True], [100, 0, 1, True], [100, 25, 1, False], [100, 50, 2, True], [100, 50, 2, True]])

    def test_who_is_on_the_way(self):
        # The long one has three runs on the rails at once in the first hours after its start, those of the two days before too.
        self.assertEqual(self.d["at"], {"1410": [["101", 10], ["102", 1350], ["102", 2790]], "5": [["101", 45], ["102", 1385], ["102", 2825]],
                                        "70": [["101", 110], ["102", 10], ["102", 1450], ["102", 2890]], "1399": [["102", 1339], ["102", 2779]]})

    def test_clock_and_words(self):
        self.assertEqual(self.d["clock"], ["08:30", "00:05", 510, None, None, 90])
        self.assertEqual(self.d["words"], ["17 h", "45 min", "1 घंटे 15 मिनट"])
        self.assertEqual(self.d["halts"], ["A", "B", "C"])

    def test_finding(self):
        self.assertEqual(self.d["found"], [["101"], ["102", "101"], ["102", "101"], 2, 0])

    def test_the_real_ones(self):
        self.assertEqual(self.d["known"], [])
        self.assertEqual(self.d["kinds"], list(trains.KINDS))
        self.assertEqual(self.d["longest"], "15905")
        self.assertIn("Howrah", self.d["rajdhani"][0])
        self.assertEqual(self.d["rajdhani"][1:], ["New Delhi", 1020, 1447])
        self.assertEqual(self.d["vivek"][3], 4279)
        self.assertGreater(self.d["day"][0], 1500)
        self.assertLess(self.d["day"][1], 3500)
        self.assertGreater(self.d["jodhpur"], 20)


if __name__ == "__main__":
    unittest.main()
