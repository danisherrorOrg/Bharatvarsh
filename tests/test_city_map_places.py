"""The places of the illustrated city maps: the corrections by hand are in, and only confirmed years are told."""

import json
import unittest
from pathlib import Path

from pipeline.sources.city_maps import HAPPENED, told

FOLDER = Path(__file__).resolve().parents[1] / "data" / "manual" / "city_maps"
WIKI = "https://en.wikipedia.org/wiki/X"


class CityMapPlaces(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cities = json.loads((FOLDER / "more_places.json").read_text(encoding="utf-8"))
        cls.changes = json.loads((FOLDER / "corrections.json").read_text(encoding="utf-8"))

    def test_only_a_confirmed_year_is_a_fact(self):
        self.assertIsNone(told({"year": 1900, "wiki": WIKI})["fact_en"])
        self.assertIsNone(told({"year": 1900, "how": "built", "wiki": None})["fact_en"])
        self.assertEqual(told({"year": 1900, "how": "built", "wiki": WIKI}), {"fact_en": "It was built in 1900.", "fact_hi": "इसका निर्माण 1900 में हुआ।", "source": WIKI})
        self.assertEqual(told({"year": 1900, "how": "built", "wiki": WIKI, "fact_en": "A", "fact_hi": "अ"})["fact_en"], "A")

    def test_the_corrections_are_applied(self):
        for slug, change in self.changes.items():
            city = self.cities[slug]
            places = {p["id"]: p for p in city["places"]}
            with self.subTest(slug):
                again = {p["en"] for p in change.get("add", [])}  # dropped at a wrong position, and added at the right one
                self.assertEqual([at for at in change.get("drop", []) if at in places and places[at]["en"] not in again], [])
                self.assertEqual({k: city["frame"][k] for k in change.get("frame", {})}, change.get("frame", {}))
                for at, fix in change.get("fix", {}).items():
                    if at in places:  # it may have given way to an added sight
                        self.assertEqual({k: places[at].get(k) for k in fix}, fix)
                    self.assertIn(fix.get("how"), [None, *HAPPENED])

    def test_no_place_is_on_a_map_twice(self):
        for slug, city in self.cities.items():
            names = [p["en"].lower() for p in city["places"]]
            self.assertEqual(len(names), len(set(names)), f"{slug}: {sorted(n for n in names if names.count(n) > 1)}")
