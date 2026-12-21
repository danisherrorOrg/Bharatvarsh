"""infrastructure builder: hex rasterisation of lines, site placement rules and its check()."""

import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from pipeline.build import infrastructure as infra
from pipeline.core.hexgrid import HexGrid

GRID = HexGrid(10.0, 12, 10)


class IdentityProj:
    """lon/lat are already map km in these tests."""

    def __call__(self, lon, lat):
        return lon, lat


def centre(cell):
    return GRID.center(*GRID.col_row(cell))


class HexLineTest(unittest.TestCase):
    def test_walk_steps_are_neighbours_and_ends_are_kept(self):
        for a, b in [(0, GRID.size - 1), (13, 58), (5, 5), (40, 41), (GRID.index(11, 0), GRID.index(0, 9))]:
            path = infra.hex_walk(GRID, a, b)
            self.assertEqual(path[0], a)
            self.assertEqual(path[-1], b)
            self.assertEqual(len(path), infra.hex_distance(GRID, a, b) + 1)
            for u, v in zip(path, path[1:]):
                self.assertIn(v, GRID.neighbours(u))

    def test_straighten_drops_corner_clips(self):
        # Row 2 → row 3 → row 2 along a row boundary: the row-3 cell only clips a corner.
        a, b, c = GRID.index(2, 2), GRID.index(2, 3), GRID.index(3, 2)
        self.assertIn(c, GRID.neighbours(a))
        self.assertEqual(infra.straighten(GRID, [a, b, c]), [a, c])

    def test_horizontal_line_along_row_boundary_does_not_zigzag(self):
        # y halfway between rows 2 and 3: plain sampling alternates between the two rows.
        y = (centre(GRID.index(0, 2))[1] + centre(GRID.index(0, 3))[1]) / 2
        runs = infra.sample_cells(GRID, [(1.0, y), (180.0, y)])
        links = {l for run in runs for l in infra.links_of(GRID, run)}
        cells = {c for l in links for c in l}
        rows = [GRID.col_row(c)[1] for c in cells]
        self.assertGreater(len(links), 5)
        # Each column is crossed once: no up-down sawtooth.
        self.assertLessEqual(len(links), len(cells) - 1)
        self.assertTrue(set(rows) <= {2, 3})

    def test_keep_breaks_runs(self):
        y = centre(GRID.index(0, 4))[1]
        runs = infra.sample_cells(GRID, [(1.0, y), (180.0, y)], keep=lambda x, _: not 80 < x < 110)
        self.assertEqual(len(runs), 2)


class NoForeign:
    def locate(self, x, y):
        return -1


class RoadsTest(unittest.TestCase):
    def test_classes_and_land_rules(self):
        owner = [0] * GRID.size
        foreign = GRID.index(9, 5)
        owner[foreign] = -2
        y = centre(GRID.index(0, 5))[1]
        y2 = centre(GRID.index(0, 7))[1]
        y1 = centre(GRID.index(0, 1))[1]
        ne = {"roads": [
            {"type": "Major Highway", "expressway": 0, "scalerank": 3, "lines": [[(1.0, y), (190.0, y)]]},
            {"type": "Road", "expressway": 0, "scalerank": 4,
             "lines": [[(1.0, y), (60.0, y)], [(1.0, y2), (100.0, y2)]]},
            {"type": "Unknown", "expressway": 0, "scalerank": infra.ROAD_MAX_SCALERANK + 1,
             "lines": [[(1.0, y1), (150.0, y1)]]},
        ]}
        roads = infra.build_roads(GRID, IdentityProj(), owner, ne, NoForeign())
        pairs = [(a, b) for a, b, *_ in roads]
        self.assertEqual(len(pairs), len(set(pairs)))
        for a, b, cls, name in roads:
            self.assertLess(a, b)
            self.assertIn(b, GRID.neighbours(a))
            self.assertNotIn(foreign, (a, b))
            self.assertIsNone(name)  # Natural Earth gives South Asian roads no route numbers
        row5 = [r for r in roads if GRID.col_row(r[0])[1] == 5 and GRID.col_row(r[1])[1] == 5]
        self.assertTrue(row5 and all(r[2] == 0 for r in row5), "a major highway wins over a road on shared links")
        self.assertTrue(any(r[2] == 1 for r in roads))
        self.assertFalse(any(GRID.col_row(r[0])[1] == 1 for r in roads), "low-rank roads are left out")

    def test_rail_tiers_and_land_rules(self):
        owner = [0] * GRID.size
        owner[GRID.index(9, 5)] = -2
        y, y2 = centre(GRID.index(0, 5))[1], centre(GRID.index(0, 7))[1]
        ne = {"rail": [{"scalerank": infra.RAIL_MAIN_SCALERANK, "lines": [[(1.0, y), (190.0, y)]]},
                       {"scalerank": infra.RAIL_MAIN_SCALERANK + 1, "lines": [[(1.0, y2), (100.0, y2)]]}]}
        rail = infra.build_rail(GRID, IdentityProj(), owner, ne, NoForeign())
        tiers = {GRID.col_row(a)[1]: t for a, b, t in rail if GRID.col_row(a)[1] == GRID.col_row(b)[1]}
        self.assertEqual(tiers, {5: 0, 7: 1})
        self.assertFalse(any(owner[c] == -2 for a, b, _ in rail for c in (a, b)))

    def test_a_line_stops_at_a_foreign_outline_inside_a_shared_hex(self):
        class East:  # a foreign country east of x = 100, whose hexes are not marked foreign (sea, or shared with India)
            def locate(self, x, y):
                return 0 if x >= 100 else -1

        y = centre(GRID.index(0, 5))[1]
        ne = {"roads": [{"type": "Major Highway", "expressway": 0, "scalerank": 3, "lines": [[(1.0, y), (190.0, y)]]}],
              "rail": [{"scalerank": 1, "lines": [[(1.0, y), (190.0, y)]]}]}
        for links in (infra.build_roads(GRID, IdentityProj(), [0] * GRID.size, ne, East()),
                      infra.build_rail(GRID, IdentityProj(), [0] * GRID.size, ne, East())):
            self.assertTrue(links)
            self.assertLess(max(centre(c)[0] for l in links for c in l[:2]), 100 + GRID.radius)

    def test_ports_and_airports(self):
        at = {"x": 1.0, "y": 1.0, "cell": 0, "state": "TS", "county": "D1", "cbsa": None}  # the hex is Telangana's
        port = {"id": "P", "name": "P", "state": "AP", "lon": 0, "lat": 0, "tons": 1, "overseas": 1, "coastal": 0, "tons_prev": 1, "rank": 1}
        air = lambda i, n, prev: {"id": i, "name": i, "city": i, "aai_name": i, "lon": 0, "lat": 0, "passengers": n, "passengers_prev": prev}  # noqa: E731
        with mock.patch.object(infra, "_at", lambda *a: dict(at)):
            ports = infra.build_ports(None, {"year": "2024-25", "ports": [port]})
            airports, _ = infra.build_airports(None, {"year": "2024-25", "airports": [air("NEW", 200_000, 0), air("BIG", 900_000, 800_000)]})
        self.assertEqual(ports[0]["state"], "AP")  # the state the ministry files it under
        self.assertEqual([(a["id"], a["passengers_prev"]) for a in airports], [("BIG", 800_000), ("NEW", None)])  # opened this year: null

    def test_hub_classes(self):
        self.assertEqual([infra._hub(n) for n in (79_000_000, 10_000_000, 2_000_000, 150_000)], ["L", "L", "M", "S"])
        self.assertEqual(set(infra.HUBS), {"L", "M", "S"})


def write_world(web, owner=None):
    owner = owner if owner is not None else [0] * GRID.size
    (web / "world.json").write_text(json.dumps({
        "grid": GRID.to_dict(), "owner": owner, "states": [{"code": "IN-MH", "abbr": "MH"}],
        "counties": [{"code": "D1", "name": "A", "state": "IN-MH"}]}))
    (web / "cities.json").write_text(json.dumps([{"id": "27-501300000"}]))


def good_doc():
    a = GRID.index(3, 3)
    b = GRID.neighbours(a)[0]
    x, y = centre(a)
    return {
        "version": 1, "vintage": {"roads": "v"}, "sources": ["natural_earth_roads"],
        "road_classes": infra.ROAD_CLASSES, "rail_tiers": infra.RAIL_TIERS,
        "roads": [[min(a, b), max(a, b), 0, None]], "rail": [[min(a, b), max(a, b), 1]],
        "ports": [{"id": "JNPA", "name": "P", "type": "coastal", "tons": 5, "overseas": 4, "coastal": 1, "tons_prev": None,
                   "rank": 1, "x": x, "y": y, "cell": a, "county": "D1", "cbsa": "27-501300000", "state": "MH"}],
        "airports": [{"id": "BOM", "hub": "L", "passengers": 10, "passengers_prev": None,
                      "x": x + 3, "y": y, "cell": a, "county": None, "cbsa": None, "state": "MH"}],
    }


class CheckTest(unittest.TestCase):
    def run_check(self, doc, owner=None):
        with tempfile.TemporaryDirectory() as tmp:
            web = Path(tmp)
            write_world(web, owner)
            if doc is not None:
                (web / "infrastructure.json").write_text(json.dumps(doc))
            return infra.check(web)

    def levels(self, lines):
        return {lv for lv, _ in lines}

    def test_missing_file_is_a_note(self):
        lines = self.run_check(None)
        self.assertEqual(self.levels(lines), {"NOTE"})

    def test_good_file_passes(self):
        lines = self.run_check(good_doc())
        self.assertNotIn("FAIL", self.levels(lines), lines)
        self.assertIn("PASS", self.levels(lines))

    def test_violations_fail(self):
        def non_neighbour(d):
            d["roads"][0][1] = d["roads"][0][0] + 5

        def dup(d):
            d["rail"].append(list(d["rail"][0]))

        def water_site(d):
            d["ports"][0]["cell"] = 0

        def bad_cbsa(d):
            d["airports"][0]["cbsa"] = "99999"

        def bad_state(d):
            d["ports"][0]["state"] = "ZZ"

        def missing_key(d):
            del d["airports"]

        owner = [0] * GRID.size
        owner[0] = -1
        for change in (non_neighbour, dup, water_site, bad_cbsa, bad_state, missing_key):
            doc = good_doc()
            change(doc)
            with self.subTest(change.__name__):
                self.assertIn("FAIL", self.levels(self.run_check(doc, owner)))


if __name__ == "__main__":
    unittest.main()
