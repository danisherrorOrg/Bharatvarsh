"""Your city in 2050: climate_2050.json and its builder, and web/js/ext/explore/futureModel.js (needs Node)."""

import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

from pipeline.build import climate_2050 as built
from pipeline.core.paths import WEB_DATA

SCRIPT = Path(__file__).parent / "js" / "future_cases.mjs"


class Climate2050File(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        read = lambda f: json.loads((WEB_DATA / f).read_text(encoding="utf-8"))  # noqa: E731
        cls.doc, cls.cities = read("climate_2050.json"), read("cities.json")
        cls.of = {c["name"]: cls.doc["cities"][c["id"]] for c in cls.cities}

    def twin(self, name, way="rise"):
        t = self.of[name]["twin"][way]["at"][1]
        return t and self.cities[t[0]]["name"]

    def test_it_gets_hotter_everywhere(self):
        for name, p in self.of.items():
            past, now, fall, rise = (r[1] for r in p["temp"])
            self.assertTrue(past < now < fall and now < rise, name)
            self.assertLess(rise - past, 3, name)

    def test_figures_are_in_a_sensible_range(self):
        self.assertTrue(80 <= self.of["Delhi"]["hot"][0][1] <= 150)
        self.assertEqual(self.of["Shimla"]["hot"][0], [0, 0, 0])
        self.assertAlmostEqual(self.of["Chennai"]["temp"][0][1], 28.5, delta=0.7)

    def test_twins(self):
        self.assertEqual(self.twin("Delhi"), "Agra")
        self.assertIsNone(self.of["Srinagar"]["twin"])  # four times the measured rain
        pos = {c["id"]: (c["x"], c["y"]) for c in self.cities}
        for c in self.cities:
            for way in (self.doc["cities"][c["id"]]["twin"] or {}).values():
                for t in filter(None, way["at"]):
                    x, y = pos[self.doc["city_ids"][t[0]]]
                    self.assertGreaterEqual(((x - c["x"]) ** 2 + (y - c["y"]) ** 2) ** 0.5, built.APART_KM)

    def test_distance(self):
        here = ([20.0] * 8, [100, 50], [5.0] * 4)
        self.assertEqual(built.apart(here, here), 0)
        self.assertAlmostEqual(built.apart(here, ([21.0] * 8, [100, 50], [5.0] * 4)), 1)
        self.assertAlmostEqual(built.apart(here, ([20.0] * 8, [120, 70], [5.0] * 4)), 1)
        self.assertAlmostEqual(built.apart(here, ([20.0] * 8, [100, 50], [6.0] * 4)), 3)


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class FutureJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.got = {}
        for lang in ("en", "hi"):
            run = subprocess.run(["node", str(SCRIPT), lang], capture_output=True, text=True, timeout=60)
            assert run.returncode == 0, run.stderr
            cls.got[lang] = json.loads(run.stdout)
        cls.en = cls.got["en"]

    def test_address(self):
        self.assertEqual(self.en["back"], "hot,rise,2050,07-500100000")
        self.assertEqual(self.en["junk"], [None] * 3)
        self.assertEqual(self.en["noPast"], "now")
        self.assertEqual(self.en["district"], "Churu district, Rajasthan")

    def test_figures(self):
        self.assertEqual(self.en["delhi"], [88, 118, 153])
        self.assertIsNone(self.en["rainPast"])
        self.assertEqual(len(self.en["rainNow"]), 3)
        self.assertEqual(self.en["cities"], 468)

    def test_what_is_said_of_a_twin(self):
        en = self.en
        self.assertEqual(en["twins"]["Delhi"]["text"], "Delhi around 2050 will feel like Agra today.")
        self.assertEqual(en["twins"]["Srinagar"]["near"], "unsure")
        self.assertEqual((en["close"]["near"], en["close"]["ends"]), ("close", "By the coolest models: C1. By the warmest: C3."))
        self.assertIn("still be most like X today", en["own"]["text"])
        self.assertIn("no city of India", en["own"]["ends"])
        self.assertEqual((en["rough"]["near"], en["rough"]["text"][:28]), ("rough", "No city is a close match for"))
        self.assertEqual((en["none"]["twin"], en["none"]["near"]), (None, "none"))

    def test_lens(self):
        self.assertTrue(self.en["lens"]["agrees"])
        self.assertLess(self.en["lens"]["rain"], 1)
        self.assertTrue(self.en["lens"]["credit"].startswith("Data: World Bank CCKP"))

    def test_hindi(self):
        for text in self.got["hi"]["words"]:
            self.assertIsNone(re.search("[A-Za-z]", text), text)


if __name__ == "__main__":
    unittest.main()
