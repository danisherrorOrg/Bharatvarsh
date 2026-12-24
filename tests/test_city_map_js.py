"""web/js/ext/cityMap: the illustrated city maps against their data (needs Node)."""

import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "web" / "data"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class CityMapJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        run = subprocess.run(["node", str(ROOT / "tests" / "js" / "city_map_cases.mjs")], capture_output=True, text=True, check=True)
        cls.got = json.loads(run.stdout)
        cls.index = json.loads((DATA / "citymaps.json").read_text(encoding="utf-8"))
        cls.files = {c["slug"]: json.loads((DATA / "citymaps" / f"{c['slug']}.json").read_text(encoding="utf-8")) for c in cls.index["cities"]}

    def test_the_menu_has_the_cities_of_the_data(self):
        self.assertEqual(self.got["list"], [{k: c[k] for k in ("slug", "city", "en", "hi")} for c in self.index["cities"]])

    def test_every_city_is_drawn_without_a_bad_number(self):
        for slug, c in self.got["cities"].items():
            with self.subTest(slug):
                self.assertGreater(c["items"], 1500)  # Jaisalmer is a small town
                self.assertGreater(c["calls"], 20_000)
                self.assertEqual((c["bad"], c["noArt"], c["outside"]), (0, [], []))
                self.assertEqual(c["marks"], c["drawn"])
                self.assertTrue(c["same"], "the same city gives another picture")

    def test_every_landmark_draws(self):
        for name, (calls, bad) in self.got["art"].items():
            self.assertGreater(calls, 10, name)
            self.assertEqual(bad, 0, name)

    def test_every_drawing_is_used(self):
        used = {p["art"] for d in self.files.values() for p in d["places"]}
        self.assertEqual(set(self.got["art"]) - used, set())

    def test_both_languages_give_the_same_figures(self):
        digits = lambda s: sorted(re.findall(r"\d[\d,.]*\d|\d", s))  # noqa: E731
        for slug, d in self.files.items():
            for p in d["places"]:
                self.assertRegex(p["hi"], "[ऀ-ॿ]")
                if p["fact_en"]:
                    self.assertRegex(p["fact_hi"], "[ऀ-ॿ]")
                    self.assertTrue(p["source"].startswith("https://"), p["id"])
                    self.assertEqual(digits(p["fact_hi"]), digits(p["fact_en"]), f"{slug}/{p['id']}")

    def test_address(self):
        self.assertEqual(self.got["address"], [{"slug": "jodhpur", "place": None}, {"slug": "jaipur", "place": "hawa-mahal"}, None, None, "kochi", "kochi.vypin"])
