"""The boundary rule (TODO.md Phase 0) in the world builder's check(): India's official boundary must be on the map."""

import json
import tempfile
import unittest
from pathlib import Path

from pipeline.build import world
from pipeline.core.geo import ALBERS_INDIA, MAP_BBOX, MapProjection
from pipeline.core.hexgrid import HexGrid

RADIUS = 150.0  # big hexes keep the test grid small (about 15 × 17 cells over the whole map)


def make_world(owner_of=lambda lon, lat: 0):
    """A world.json over the real map window whose cell owners come from owner_of(lon, lat) at each cell centre."""
    proj, width, height = MapProjection.fit(MAP_BBOX)
    grid = HexGrid.covering(width, height, RADIUS)
    owner = [owner_of(*proj.inverse(*grid.center(*grid.col_row(i)))) for i in range(grid.size)]
    return {
        "grid": grid.to_dict(),
        "projection": {**proj.to_dict(), "albers": ALBERS_INDIA},
        "owner": owner,
        "states": [{"code": "IN-LA", "abbr": "LA", "name": "Ladakh", "type": "ut"},
                   {"code": "IN-AR", "abbr": "AR", "name": "Arunachal Pradesh", "type": "state"}],
    }


def run(doc):
    with tempfile.TemporaryDirectory() as tmp:
        if doc is not None:
            (Path(tmp) / "world.json").write_text(json.dumps(doc))
        return world.check(Path(tmp))


def levels(lines, level):
    return [m for lv, m in lines if lv == level]


class BoundaryRuleTest(unittest.TestCase):
    def test_passes_when_the_points_are_indian_land(self):
        lines = run(make_world(lambda lon, lat: 1 if lon > 88 else 0))
        self.assertEqual(levels(lines, "FAIL"), [])
        self.assertTrue(any("Gilgit → Ladakh" in m and "Tawang → Arunachal Pradesh" in m for m in levels(lines, "PASS")))

    def test_fails_when_aksai_chin_is_foreign(self):
        # As the default Natural Earth file would draw it: Aksai Chin as Chinese land.
        def owner(lon, lat):
            return world.FOREIGN if lon > 78.5 and lat > 34.5 else 1 if lon > 88 else 0

        fails = levels(run(make_world(owner)), "FAIL")
        self.assertTrue(any("Aksai Chin" in m and "foreign land" in m for m in fails))
        self.assertFalse(any("Gilgit" in m for m in fails))

    def test_fails_when_a_point_is_water(self):
        fails = levels(run(make_world(lambda lon, lat: world.WATER if lon < 76 and lat > 34 else 1 if lon > 88 else 0)), "FAIL")
        self.assertTrue(any("Gilgit" in m and "water" in m for m in fails))

    def test_fails_without_projection_or_with_other_albers(self):
        doc = make_world()
        del doc["projection"]
        self.assertTrue(levels(run(doc), "FAIL"))
        doc = make_world()
        doc["projection"]["albers"] = {**ALBERS_INDIA, "lon0": -96.0}
        self.assertTrue(levels(run(doc), "FAIL"))

    def test_fails_when_a_state_has_no_hex(self):
        fails = levels(run(make_world(lambda lon, lat: 0)), "FAIL")  # Arunachal Pradesh owns nothing
        self.assertTrue(any("without a hex" in m and "Arunachal Pradesh" in m for m in fails))

    def test_missing_world_is_a_note(self):
        self.assertEqual([lv for lv, _ in run(None)], ["NOTE"])


if __name__ == "__main__":
    unittest.main()
