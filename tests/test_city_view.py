"""Builder helpers for the City view, Explorer and Advisors: ranks, peers, district fields,
resource summaries and state land shares / energy (pure functions on tiny inputs)."""

import unittest

from pipeline.build import cities, counties, resources, states


class RanksTest(unittest.TestCase):
    def city(self, id, pop, gdp, growth, food):
        return {"id": id, "population": pop, "gdp": gdp, "growth": growth,
                "yields": {"food": food, "production": 1, "gold": gdp, "science": None, "culture": 1}}

    def test_ranks_and_peers(self):
        cs = [self.city("A", 1000, 100.0, 0.01, 5), self.city("B", 500, 100.0, None, 9),
              self.city("C", 450, None, 0.05, 1), self.city("D", 100, 1.0, 0.02, 1)]
        cities.add_ranks(cs)
        r = {c["id"]: c["ranks"] for c in cs}
        self.assertEqual([r[i]["population"] for i in "ABCD"], [1, 2, 3, 4])
        self.assertEqual([r[i]["gdp_per_capita"] for i in "ABCD"], [2, 1, None, 3])
        self.assertEqual([r[i]["growth"] for i in "ABCD"], [3, None, 1, 2])
        self.assertEqual([r[i]["food"] for i in "ABCD"], [2, 1, 3, 4])  # tie C/D keeps population order
        self.assertIsNone(r["A"]["science"])
        self.assertEqual(set(r["A"]), set(cities.RANK_KEYS))
        self.assertEqual(cs[1]["peers"][:2], ["C", "A"])  # by ratio: 450/500 is closer than 1000/500
        self.assertTrue(all(c["id"] not in c["peers"] and len(c["peers"]) == 3 for c in cs))


class ResourceSummaryTest(unittest.TestCase):
    def test_summary(self):
        types = [{"id": "wind", "unit": "MW"}, {"id": "oil", "unit": "thousand t/yr"},
                 {"id": "coal_mine", "unit": "Mt coal resources"}]
        items = [{"type": "wind", "value": 500, "state": "TN"}, {"type": "wind", "value": 700.4, "state": "TN"},
                 {"type": "wind", "value": 600, "state": "GJ"}, {"type": "oil", "value": 5183, "state": "GJ"},
                 {"type": "oil", "value": 188, "state": "GJ"}, {"type": "oil", "value": None, "state": "GJ"}]
        s = resources.summarize(items, types)
        self.assertEqual(s["national"]["wind"], {"count": 3, "value": 1800, "unit": "MW"})
        self.assertEqual(s["national"]["oil"], {"count": 3, "value": 5371, "unit": "thousand t/yr"})  # nulls skipped
        self.assertEqual(s["national"]["coal_mine"], {"count": 0, "value": 0, "unit": "Mt coal resources"})
        self.assertEqual(list(s["states"]), ["GJ", "TN"])
        self.assertEqual(s["states"]["TN"]["wind"]["value"], 1200)
        self.assertNotIn("coal_mine", s["states"]["TN"])
        self.assertTrue(s["note"])


class StateLandTest(unittest.TestCase):
    def test_land_shares(self):
        keys = states.PCT_KEYS
        world = {"owner": [0, 0, 0, 1], "cover": [1, 7, 0, 1],
                 "pct": {k: ([100, 50, 0, 10] if k == "forest" else [0, 50, 0, 0] if k == "crop" else [0] * 4) for k in keys}}
        land = states.land_shares(world, 0)  # cell 2 has no land-cover samples: left out
        self.assertEqual(land["forest"], 0.75)
        self.assertEqual(land["crop"], 0.25)
        self.assertIsNone(states.land_shares(world, 5))


class CountyFieldsTest(unittest.TestCase):
    def test_fields_cover_requested_metrics(self):
        keys = [f["key"] for f in counties.fields()]
        for k in ("code", "name", "state", "population", "population_2026", "land_km2", "density", "literacy",
                  "sex_ratio", "urban", "employed", "food", "production", "science", "culture", "gold",
                  "forest", "crop", "developed", "method", "census_2011", "city", "cell"):
            self.assertIn(k, keys)
        self.assertEqual(len(keys), len(set(keys)))
        self.assertEqual(next(f for f in counties.fields() if f["key"] == "gold")["format"], "inr")
        # Only the land shares and the map-hex column are about hexes.
        self.assertTrue(all("hex" not in f["description"].lower() or f["key"] in counties.LAND or f["key"] == "cell" for f in counties.fields()))


if __name__ == "__main__":
    unittest.main()
