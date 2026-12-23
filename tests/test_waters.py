"""Water bodies: the extracts' coding, the builder's rules, its check(), and what the real waters.json must hold."""

import json
import math
import tempfile
import unittest
from pathlib import Path

import mini_india as mini
from pipeline.build import water_facts, waters
from pipeline.sources.water_bodies import decode
from test_mini_india import build_all

WEB = Path(__file__).parents[1] / "web" / "data"
COL = {c: k for k, c in enumerate(waters.LAKE_COLUMNS)}


def undo(a, unit=waters.UNIT_KM):
    x = y = 0
    out = []
    for dx, dy in zip(a[::2], a[1::2]):
        x, y = x + dx, y + dy
        out.append((x * unit, y * unit))
    return out


class Rules(unittest.TestCase):
    def test_extract_coding(self):
        self.assertEqual(decode("745000 212000 10 -5"), [[74.5, 21.2], [74.501, 21.1995]])

    def test_coded_round_trips_and_drops_repeats(self):
        pts = [(100.0, 50.0), (100.01, 50.01), (101.0, 49.0)]
        self.assertEqual(waters.coded(pts), [2000, 1000, 20, -20])
        for got, want in zip(undo(waters.coded(pts)), (pts[0], pts[2])):
            self.assertLess(math.dist(got, want), 1e-6)

    def test_rank(self):
        self.assertEqual([waters.rank_of(k) for k in (2500, 1200, 299, 40, 39)], [3, 3, 7, 9, 10])
        self.assertEqual(waters.rank_of(900, named=False), waters.SMALLEST_RANK)

    def test_middle_is_on_the_water(self):
        bend = [[(0, 0), (10, 0), (10, 10), (8, 10), (8, 2), (0, 2)]]  # an L: its centroid is on land
        self.assertTrue(waters.inside(bend, *waters.middle(bend)))
        square = [(0, 0), (10, 0), (10, 10), (0, 10)]
        ring = [square, [(3, 3), (7, 3), (7, 7), (3, 7)]]  # an island in the middle
        self.assertTrue(waters.inside(ring, *waters.middle(ring)))

    def test_leftovers_keep_only_what_no_river_follows(self):
        near = waters.NearRivers([[(0, 0), (50, 0)]], 8)
        runs = waters.leftovers([(0, 1), (100, 1)], near)
        self.assertEqual(len(runs), 1)
        self.assertGreater(runs[0][0][0], 55)
        self.assertEqual(waters.leftovers([(0, 1), (60, 1)], near), [])  # too short to matter


class Mini(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(tmp.cleanup)
        cls.web, _ = build_all(Path(tmp.name), mini.interims(), only=("world", "waters"))
        cls.doc = json.loads((cls.web / "waters.json").read_text())

    def test_lakes_largest_first_with_their_state_and_islands(self):
        rows = self.doc["lakes"]
        self.assertEqual([r[COL["id"]] for r in rows], [5, 7])
        self.assertEqual([r[COL["state"]] for r in rows], ["TS", "AP"])
        self.assertEqual(len(rows[0][COL["rings"]]), 2)
        self.assertEqual((rows[1][COL["name"]], rows[1][COL["volume_mcm"]]), (None, None))

    def test_rivers(self):
        got = {(r["name"], r["source"]): r for r in self.doc["rivers"]}
        self.assertEqual(got["Munneru", "osm_rivers"]["rank"], 8)
        self.assertEqual((got[None, "osm_rivers"]["rank"], got[None, "osm_rivers"]["length_km"]), (10, None))
        self.assertIsNone(got["Godavari", "natural_earth"]["length_km"])

    def test_dams_most_prominent_first_with_their_lake(self):
        self.assertEqual([(d["id"], d["state"], d["lake"]) for d in self.doc["dams"]], [("Q1", "TS", 5), ("osm1", "AP", 7)])
        self.assertEqual((self.doc["dams"][1]["name"], self.doc["dams"][1]["height_m"]), (None, None))

    def test_check_passes_and_catches_damage(self):
        self.assertNotIn("FAIL", {lv for lv, _ in waters.check(self.web)})
        for text, damage in {
            "malformed lakes": lambda d: d["lakes"][0].__setitem__(COL["kind"], "sea"),
            "not sorted": lambda d: d["lakes"].reverse(),
            "share an id": lambda d: d["lakes"][0].__setitem__(0, 7),
            "malformed rivers": lambda d: d["rivers"][0]["parts"][0].__setitem__(0, -99999),
            "malformed dams": lambda d: d["dams"][0].__setitem__("height_m", 835.0),
            "lake_columns": lambda d: d.pop("unit"),
        }.items():
            with self.subTest(text), tempfile.TemporaryDirectory() as tmp:
                doc = json.loads(json.dumps(self.doc))
                damage(doc)
                (Path(tmp) / "world.json").write_text((self.web / "world.json").read_text())
                (Path(tmp) / "waters.json").write_text(json.dumps(doc))
                self.assertIn(text, " | ".join(m for lv, m in waters.check(Path(tmp)) if lv == "FAIL"))

    def test_missing_file_is_a_note(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual([lv for lv, _ in waters.check(Path(tmp))], ["NOTE"])


class AllOfIndia(unittest.TestCase):
    """The committed waters.json."""

    @classmethod
    def setUpClass(cls):
        cls.doc = json.loads((WEB / "waters.json").read_text())

    def test_the_well_known_lakes_are_there_and_in_their_state(self):
        rows = {(r[COL["name"]], r[COL["state"]]) for r in self.doc["lakes"]}
        for want in [("Chilika Lake", "OD"), ("Wular Lake", "JK"), ("Loktak Lake", "MN"), ("Pangong Tso", "LA"), ("Tso Moriri", "LA"),
                     ("Hirakud Reservoir", "OD"), ("Sambhar Salt Lake", "RJ"), ("Vembanad Lake", "KL"), ("Pulicat Lake", "AP")]:
            with self.subTest(want):
                self.assertTrue(want in rows)

    def test_the_great_rivers_are_there_and_about_as_long_as_they_should_be(self):
        km = {}
        for r in self.doc["rivers"]:
            if r["name"] and r["length_km"]:
                km[r["name"]] = max(km.get(r["name"], 0), r["length_km"])
        # published lengths: Godavari 1,465 km, Krishna 1,400, Narmada 1,312, Yamuna 1,376, Kaveri 805
        for name, true_km in {"Godavari": 1465, "Krishna": 1400, "Narmada": 1312, "Yamuna": 1376, "Kaveri": 805}.items():
            with self.subTest(name):
                self.assertAlmostEqual(km.get(name, 0) / true_km, 1, delta=0.2)
        self.assertIn("Ganga", km)
        self.assertIn("Brahmaputra", km)

    def test_the_great_dams_hold_back_their_reservoirs(self):
        lakes = {r[COL["id"]]: r[COL["name"]] for r in self.doc["lakes"]}
        got = {d["name"]: (d["state"], d["river"], lakes.get(d["lake"])) for d in self.doc["dams"]}
        for name, want in {"Tehri Dam": ("UK", "Bhagirathi", "Tehri Reservoir"), "Bhakra Dam": ("HP", "Sutlej", "Gobind Sagar"),
                           "Sardar Sarovar Dam": ("GJ", "Narmada", "Sardar Sarovar"), "Nagarjuna Sagar Dam": ("TS", "Krishna", "Nagarjuna Sagar")}.items():
            with self.subTest(name):
                self.assertEqual(got[name], want)


class Facts(unittest.TestCase):
    def test_a_depth_no_lake_has_is_left_out(self):
        self.assertEqual(water_facts.believable(1, 3540.0, 187.0, {}), (None, None))
        self.assertEqual(water_facts.believable(1, 3540.0, 40.0, {}), (3540.0, 40.0))
        self.assertEqual(water_facts.believable(15304, 3540.0, 187.0, {"15304": {}}), (3540.0, None))  # its area was the wrong part

    def test_every_great_river_has_its_facts(self):
        d = json.loads((WEB / "waters.json").read_text(encoding="utf-8"))
        self.assertEqual(set(d["river_facts"]), {r["name"] for r in d["rivers"] if r.get("full_km")})
        self.assertEqual(d["river_facts"], water_facts.river_facts())
        self.assertEqual(d["lake_figures"], water_facts.lake_figures())
        cols = d["lake_columns"]
        self.assertFalse([r[cols.index("id")] for r in d["lakes"] if (r[cols.index("depth_m")] or 0) > water_facts.DEEPEST_MEAN_M])


if __name__ == "__main__":
    unittest.main()
