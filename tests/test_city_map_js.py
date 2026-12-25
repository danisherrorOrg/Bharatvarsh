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

    def test_the_list_finds_cities(self):
        self.assertEqual(self.got["find"]["pune"][0], "pune")
        self.assertEqual(self.got["find"]["hindi"][0], "pune")
        self.assertIn("jaipur", self.got["find"]["start"])
        self.assertTrue(self.got["find"]["state"])
        self.assertEqual(self.got["find"]["none"], [])
        self.assertEqual(self.got["byId"], ["jodhpur", "jodhpur", None])

    def test_every_state_has_colours_of_its_region(self):
        self.assertEqual({s for s, r in self.got["regions"].items() if r == "centre"}, {"MP"})  # centre is also what an unknown state gets

    def test_every_city_is_drawn_without_a_bad_number(self):
        for slug, c in self.got["cities"].items():
            with self.subTest(slug):
                self.assertGreater(c["items"], 250)  # the smallest towns
                self.assertGreater(c["calls"], 5_000)
                self.assertEqual((c["bad"], c["noArt"], c["outside"]), (0, [], []))
                self.assertEqual(c["marks"], c["drawn"])
                self.assertTrue(c["same"], "the same city gives another picture")

    def test_every_landmark_draws(self):
        for name, (calls, bad) in self.got["art"].items():
            self.assertGreater(calls, 10, name)
            self.assertEqual(bad, 0, name)

    def test_every_drawing_is_used(self):
        used = {p["art"] for d in self.files.values() for p in d["places"]}
        self.assertEqual(set(self.got["landmarks"]) - used, set())
        self.assertEqual({a for a in used if a} - set(self.got["art"]), set())

    def test_every_kind_has_a_name(self):
        self.assertEqual({p["kind"] for d in self.files.values() for p in d["places"] if p["kind"]} - set(self.got["names"]), set())

    def test_both_languages_give_the_same_figures(self):
        digits = lambda s: sorted(re.findall(r"\d[\d,.]*\d|\d", s))  # noqa: E731
        for slug, d in self.files.items():
            for p in [{**d, "id": "the city"}, *d["places"]]:
                if p["hi"] is not None:  # some names of places are not in Hindi yet: the page shows the English one
                    self.assertRegex(p["hi"], "[ऀ-ॿ]", f"{slug}/{p['id']}")
                if p["fact_en"]:
                    self.assertRegex(p["fact_hi"], "[ऀ-ॿ]")
                    self.assertTrue(p["source"].startswith("https://"), p["id"])
                    self.assertEqual(digits(p["fact_hi"]), digits(p["fact_en"]), f"{slug}/{p['id']}")

    def test_address(self):
        self.assertEqual(self.got["address"], [{"slug": "jodhpur", "place": None}, {"slug": "jaipur", "place": "hawa-mahal"}, None, None, "kochi", "kochi.vypin"])
