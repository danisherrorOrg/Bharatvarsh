"""The world builder's lagoon and small-state/island rules, on a tiny grid."""

import unittest
from collections import Counter

from pipeline.build import world
from pipeline.core.hexgrid import HexGrid

L, O = world.LAND, world.OCEAN


def setup():
    """5×4 grid of 10 km hexes: column 0 is sea, the rest is land of state 0 (GJ); two island-UT states own nothing."""
    grid = HexGrid(radius=10.0, cols=5, rows=4)
    owner = [world.WATER if grid.col_row(i)[0] == 0 else 0 for i in range(grid.size)]
    water = [O if o < 0 else L for o in owner]
    states = [{"code": "IN-GJ", "abbr": "GJ"}, {"code": "IN-AN", "abbr": "AN"}, {"code": "IN-CH", "abbr": "CH"}]
    return grid, owner, water, states


def hexagon(grid, i, r=4.0):
    cx, cy = grid.center(*grid.col_row(i))
    return [(cx - r, cy - r), (cx + r, cy - r), (cx + r, cy + r), (cx - r, cy + r)]


class LagoonTest(unittest.TestCase):
    def test_wet_hex_by_the_sea_becomes_a_lake_inland_one_stays(self):
        grid, owner, water, states = setup()
        coast, inland = grid.index(1, 1), grid.index(3, 1)  # (1, 1) touches the sea column; (3, 1) does not
        wet = {coast, inland}
        lagoons = world.mark_lagoons(grid, owner, water, states,
                                     lambda i: Counter({80: 70, 40: 30}) if i in wet else Counter({40: 100}))
        self.assertEqual([c for c, _, _ in lagoons], [coast])
        self.assertEqual((owner[coast], water[coast]), (world.WATER, world.LAKE))
        self.assertEqual((owner[inland], water[inland]), (0, L))  # like the inner Rann of Kutch

    def test_below_threshold_or_island_ut_stays_land(self):
        grid, owner, water, states = setup()
        i = grid.index(1, 2)
        owner[i] = 1  # an Andaman hex
        lagoons = world.mark_lagoons(grid, owner, water, states, lambda _: Counter({80: 90, 10: 10}))
        self.assertNotIn(i, [c for c, _, _ in lagoons])
        lagoons = world.mark_lagoons(*setup(), lambda _: Counter({80: 50, 40: 50}))
        self.assertEqual(lagoons, [])


class ForceSmallLandTest(unittest.TestCase):
    def test_state_without_hex_gets_its_centroid_hex(self):
        grid, owner, water, states = setup()
        target = grid.index(3, 2)
        rings = [[], [], [hexagon(grid, target, 2.0)]]  # Chandigarh: 16 km², inside Gujarat's hexes
        forced = world.force_small_land(grid, owner, water, states, rings)
        self.assertEqual(forced, [(target, "CH", 16)])
        self.assertEqual(owner[target], 2)

    def test_big_island_in_island_ut_becomes_land_small_one_does_not(self):
        grid, owner, water, states = setup()
        big, small = grid.index(0, 1), grid.index(0, 3)
        owner[grid.index(4, 3)] = 1  # AN already has a hex, so only the island rule applies
        rings = [[], [hexagon(grid, big, 6.0), hexagon(grid, small, 2.0)], []]  # 144 km² and 16 km²
        forced = world.force_small_land(grid, owner, water, states, rings)
        self.assertEqual([c for c, _, _ in forced], [big])
        self.assertEqual((owner[big], water[big]), (1, L))
        self.assertEqual(owner[small], world.WATER)

    def test_island_rule_only_for_island_uts(self):
        grid, owner, water, states = setup()
        sea = grid.index(0, 1)
        rings = [[hexagon(grid, sea, 6.0)], [], []]  # a 144 km² Gujarat island in the sea column
        self.assertEqual(world.force_small_land(grid, owner, water, states, rings), [])
        self.assertEqual(owner[sea], world.WATER)


if __name__ == "__main__":
    unittest.main()
