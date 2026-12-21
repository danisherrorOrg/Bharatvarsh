"""Census towns spanning several districts, pinned 1:1 districts, and districts that must own a hex."""

import unittest

from pipeline.build.census_districts import pin_unchanged
from pipeline.build.world import give_districts_a_hex
from pipeline.sources.census2011 import split_multi_district


def district(urban):
    return {"urban": {"TOT_P": urban}}


class SplitMultiDistrictTest(unittest.TestCase):
    def test_split_by_room_left_and_fill_first(self):
        uas = [{"id": "27-501300000", "name": "Greater Mumbai UA", "district_pop": {"000": 1000, "517": 500}},
               {"id": "28-501400000", "name": "Hyderabad UA", "district_pop": {"000": 900, "537": 100}}]
        districts = {"518": district(750), "519": district(250), "535": district(400), "536": district(600),
                     "537": district(500)}
        split_multi_district(uas, districts)
        self.assertEqual(uas[0]["district_pop"], {"517": 500, "518": 750, "519": 250})
        # Hyderabad (536!) fills first (600), the other 300 split by room left: Medak 400, Rangareddy 500 - 100.
        hyd = uas[1]["district_pop"]
        self.assertEqual(hyd["536"], 600)
        self.assertEqual(hyd["535"] + hyd["537"], 300 + 100)
        self.assertEqual(sum(hyd.values()), 1000)

    def test_unknown_multi_district_town_fails(self):
        with self.assertRaises(ValueError):
            split_multi_district([{"id": "99-1", "name": "X", "district_pop": {"000": 5}}], {})


class PinUnchangedTest(unittest.TestCase):
    def test_leh_and_kargil_map_one_to_one(self):
        codes = ["k", "l"]
        by_code = {"k": {"state_code": "IN-LA", "name": "Kargil"}, "l": {"state_code": "IN-LA", "name": "Leh(Ladakh)"}}
        shares = {"004": {"rural": {0: 0.9, 1: 0.1}, "urban": {0: 0.9, 1: 0.1}}, "003": {"rural": {1: 1.0}, "urban": {1: 1.0}}}
        from_parent = {0: {"004": 0.8}, 1: {"003": 1.0, "004": 0.1}}
        pin_unchanged(shares, from_parent, codes, by_code)
        self.assertEqual(shares["004"], {"rural": {0: 1.0}, "urban": {0: 1.0}})
        self.assertEqual(from_parent, {0: {"004": 1.0}, 1: {"003": 1.0}})


class GiveDistrictsAHexTest(unittest.TestCase):
    def test_small_district_takes_its_best_hex_from_a_big_one(self):
        # Four hexes of one state; district 0 holds all of them by centre point, district 1 covers 3 points of hex 2.
        county = [0, 0, 0, 0]
        samples = [[0] * 7, [0] * 7, [0, 0, 1, 1, 1, 0, 0], [0, 1, 0, 0, 0, 0, 0]]
        given, homeless = give_districts_a_hex(county, samples, [0] * 4, ["S", "S", "S"], ["S"])
        self.assertEqual(given, [(1, 2)])
        self.assertEqual(homeless, [2])  # no sample point anywhere
        self.assertEqual(county, [0, 0, 1, 0])

    def test_never_takes_a_districts_last_hex(self):
        county = [0, 1]
        samples = [[0, 2, 2, 2, 2, 2, 2], [1] * 7]
        _, homeless = give_districts_a_hex(county, samples, [0, 0], ["S", "S", "S"], ["S"])
        self.assertEqual(homeless, [2])
        self.assertEqual(county, [0, 1])


if __name__ == "__main__":
    unittest.main()
