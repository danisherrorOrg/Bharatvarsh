"""People since 1901: people_1901.json and its builder, and web/js/ext/moving/peopleModel.js (needs Node)."""

import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

from pipeline.build import people_1901 as built
from pipeline.core.paths import WEB_DATA

SCRIPT = Path(__file__).parent / "js" / "people_cases.mjs"


class Estimates(unittest.TestCase):
    def test_the_rest_of_the_state_is_shared_out(self):
        d = {"a": {"state": "X", "people": [None, 30, 40]}, "b": {"state": "X", "people": [None, 10, 80]}, "c": {"state": "X", "people": [20, 20, 20]}}
        self.assertEqual(built.fill(d, {"X": [40, 60, 140]}), {"a": [0], "b": [0]})
        self.assertEqual((d["a"]["people"][0], d["b"]["people"][0]), (15, 5))  # by the census after it, not by the last

    def test_no_estimate_without_a_rest(self):
        for total in (None, 20):  # the state was not counted, or its count is used up
            d = {"a": {"state": "X", "people": [None, 30]}, "c": {"state": "X", "people": [20, 20]}}
            self.assertEqual(built.fill(d, {"X": [total, 50]}), {})
            self.assertIsNone(d["a"]["people"][0])


class TheFile(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.doc = json.loads((WEB_DATA / "people_1901.json").read_text(encoding="utf-8"))

    def test_districts_add_up_to_india(self):
        rows = self.doc["districts"].values()
        for year in (1971, 1981, 1991, 2001, 2011):  # every district has a count, or an estimate from its state's
            i = self.doc["years"].index(year)
            self.assertAlmostEqual(sum(r[i] for r in rows), self.doc["india"][i], delta=20, msg=year)

    def test_who_has_none(self):
        none = [c for c, r in self.doc["districts"].items() if r[0] is None]
        self.assertEqual(len(none), 21)  # 16 of Arunachal Pradesh, 4 of Nagaland, Karbi Anglong
        self.assertEqual(sum(0 in years for years in self.doc["estimated"].values()), 48)


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class PeopleJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.got = {}
        for lang in ("en", "hi"):
            run = subprocess.run(["node", str(SCRIPT), lang], capture_output=True, text=True, timeout=60)
            assert run.returncode == 0, run.stderr
            cls.got[lang] = json.loads(run.stdout)
        cls.en = cls.got["en"]

    def test_address(self):
        self.assertEqual(self.en["back"], "1951,RJ")
        self.assertTrue(self.en["district"])
        self.assertEqual(self.en["junk"][:3], [None] * 3)

    def test_lens(self):
        self.assertTrue(self.en["same"])  # in 2011 it is the lens of people per km²
        self.assertGreater(self.en["filled"], 0.99 * self.en["hexes"])
        self.assertIsNone(self.en["tawang"][0])
        self.assertGreater(self.en["tawang"][1], 0)
        self.assertIn("Census of India, table A-2", self.en["credit"])
        self.assertTrue(self.en["pair"])

    def test_words(self):
        en = self.en
        self.assertEqual(en["india"][:2], ["23.8 cr", "−0.3% since 1911"])
        self.assertIn("fewer people than the one before", en["india"][2])
        self.assertIn("5.1 times as many", en["india"][3])
        self.assertTrue(en["assam"][0].startswith("≈ 1.8"))
        self.assertIn("No census was held here", en["assam"][1])
        self.assertEqual(en["arunachal"][:2], ["no count", "Its first count"])
        self.assertIn("in 1961", en["arunachal"][2])
        self.assertIn("Lower Subansiri", en["kamle"][1])
        self.assertIn("most Bihar +25.4%", en["extremes"])
        self.assertIsNone(en["first"])

    def test_hindi(self):
        for text in self.got["hi"]["words"]:
            self.assertIsNone(re.search("[A-Za-z]", text), text)


if __name__ == "__main__":
    unittest.main()
