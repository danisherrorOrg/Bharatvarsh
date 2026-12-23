"""build/sites.py: a site near a state line goes to a hex of its own state, and is filed under that state."""

import unittest

from pipeline.build.sites import Sites, district_ok
from pipeline.core.geo import Shape
from pipeline.core.hexgrid import HexGrid


def sites(owner, state_at):
    """A Sites on a 4 × 3 grid of 10 km hexes with the given owners, skipping the world.json loading.
    `state_at(x, y)` stands in for the official outlines."""
    s = Sites.__new__(Sites)
    s.grid = HexGrid(10, 4, 3)
    s.owner, s.county, s.codes = owner, [-1] * 12, []
    s.abbrs, s.city_of, s.city_xy, s.city_pop = ["AA", "BB"], {}, {}, {}
    s._state_of = state_at
    return s


class LocateTest(unittest.TestCase):
    def setUp(self):
        # Column 0 belongs to AA, the rest to BB; the official line runs through column 1.
        self.owner = [0 if i % 4 == 0 else 1 for i in range(12)]
        self.x, self.y = HexGrid(10, 4, 3).center(1, 1)

    def test_moves_to_adjacent_hex_of_own_state(self):
        s = sites(self.owner, lambda x, y: 0)  # the point is officially in AA, its hex is BB's
        cell = s.locate(self.x, self.y)
        self.assertEqual(s.owner[cell], 0)
        self.assertIn(cell, s.grid.neighbours(s.grid.cell_at(self.x, self.y)))
        self.assertEqual(s.where(cell, self.x, self.y)["state"], "AA")

    def test_stays_when_hex_is_own_state(self):
        s = sites(self.owner, lambda x, y: 1)
        self.assertEqual(s.locate(self.x, self.y), s.grid.cell_at(self.x, self.y))

    def test_filed_state_wins_over_outline(self):
        s = sites(self.owner, lambda x, y: 1)  # outline says BB, the source files it under AA
        self.assertEqual(s.owner[s.locate(self.x, self.y, state="AA")], 0)

    def test_no_adjacent_hex_keeps_cell_but_files_official_state(self):
        owner = [1] * 12
        s = sites(owner, lambda x, y: 0)
        cell = s.locate(self.x, self.y)
        self.assertEqual(cell, s.grid.cell_at(self.x, self.y))
        self.assertEqual(s.where(cell, self.x, self.y)["state"], "AA")
        self.assertEqual(s.where(cell)["state"], "BB")


class DistrictTest(unittest.TestCase):
    def setUp(self):
        # AA has districts 0 (x 0–10) and 1 (x 10–20); BB has district 2 (x 20–30).
        box = lambda x0, x1: Shape([[(x0, 0), (x1, 0), (x1, 20), (x0, 20)]])  # noqa: E731
        self.s = sites([0] * 12, lambda x, y: 0 if x < 20 else 1 if x < 30 else -1)
        self.s._districts = {0: [(0, box(0, 10)), (1, box(10, 20))], 1: [(2, box(20, 30))]}

    def test_is_that_of_the_point_not_of_its_hex(self):
        self.assertEqual([self.s.district_of(x, 5) for x in (9, 11, 21)], [0, 1, 2])

    def test_stays_in_the_places_own_state(self):
        self.assertEqual(self.s.district_of(21, 5, "AA"), 1)  # a rough border: the nearest district of its state

    def test_a_harbour_takes_the_nearest_and_the_open_sea_none(self):
        self.assertEqual(self.s.district_of(5, 25, "AA"), 0)
        self.assertIsNone(self.s.district_of(5, 40, "AA"))
        self.assertIsNone(self.s.district_of(35, 5))

    def test_check(self):
        world = {"states": [{"code": "IN-AA", "abbr": "AA"}, {"code": "IN-BB", "abbr": "BB"}],
                 "counties": [{"state": "IN-AA"}, {"state": "IN-BB"}]}
        self.assertEqual([district_ok(k, "AA", world) for k in (None, 0, 1, 2, -1)], [True, True, False, False, False])


class OffshoreTest(unittest.TestCase):
    def test_offshore_site_snaps_to_its_own_state(self):
        # Water everywhere but cell 3 (BB, nearer) and cell 8 (AA, farther); the field is filed under AA.
        owner = [-1] * 12
        owner[3], owner[8] = 1, 0
        s = sites(owner, lambda x, y: -1)
        x, y = s.grid.center(2, 0)
        self.assertEqual(s.locate(x, y, rings=3), 3)
        self.assertEqual(s.locate(x, y, rings=3, state="AA"), 8)


class CityNearTest(unittest.TestCase):
    def setUp(self):
        self.s = sites([1] * 12, lambda x, y: 1)
        g = self.s.grid
        self.s.city_of = {1: "town", 3: "metro"}
        self.s.city_xy = {"town": g.center(1, 0), "metro": g.center(3, 0)}
        self.s.city_pop = {"town": 100_000, "metro": 10_000_000}

    def test_rings_zero_is_the_footprint_only(self):
        self.assertEqual(self.s.city_near(1), "town")
        self.assertIsNone(self.s.city_near(2))

    def test_big_city_beats_a_nearer_small_town(self):
        x, y = self.s.grid.center(2, 0)
        self.assertEqual(self.s.city_near(2, 2, x - 3, y), "metro")  # 7 km from town, 13 km from metro

    def test_nothing_in_reach(self):
        self.s.city_of = {}
        self.assertIsNone(self.s.city_near(2, 2))


if __name__ == "__main__":
    unittest.main()
