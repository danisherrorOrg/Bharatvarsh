"""The figures newer than the census (issue 17): the GeoTIFF reader, the sharing out of cells, the built file, and web/js/newer.js (needs Node)."""

import json
import shutil
import struct
import subprocess
import unittest
from pathlib import Path

from pipeline.build import newer
from pipeline.core.paths import WEB
from pipeline.sources.ghs_pop import read_directory


class Cells(unittest.TestCase):
    grid = {"west": 0.0, "north": 4.0, "step": 1.0, "cols": 4, "rows": [None] * 4}

    def shares(self, ring, within=None):
        got = newer.cells_in(newer.edges_of([ring]), self.grid, within and newer.edges_of([within]))
        return {(r, c): round(s, 6) for r, c, s in got}

    def test_a_cell_is_cut_by_the_outline(self):
        self.assertEqual(self.shares([[0.5, 1], [2, 1], [2, 3], [0.5, 3]]), {(1, 0): 0.5, (1, 1): 1, (2, 0): 0.5, (2, 1): 1})

    def test_two_halves_make_the_whole(self):
        a, b = self.shares([[0, 0], [4, 0], [4, 4]]), self.shares([[0, 0], [4, 4], [0, 4]])
        self.assertTrue(all(abs(a.get((r, c), 0) + b.get((r, c), 0) - 1) < 1e-5 for r in range(4) for c in range(4)))

    def test_within_another_outline(self):
        self.assertEqual(self.shares([[0, 0], [4, 0], [4, 1], [0, 1]], [[1, 0], [2, 0], [2, 4], [1, 4]]), {(3, 1): 1})

    def test_an_island_in_an_outline_is_left_out(self):
        edges = newer.edges_of([[[0, 0], [4, 0], [4, 4], [0, 4]], [[1, 1], [3, 1], [3, 3], [1, 3]]])
        self.assertEqual(newer.spans(edges, 2.5), [(0, 1), (3, 4)])


class BigTiff(unittest.TestCase):
    def test_directory(self):
        entry = struct.pack("<HHQQ", 256, 4, 1, 43200) + struct.pack("<HHQQ", 33550, 12, 2, 16 + 8 + 40 + 8)
        buf = struct.pack("<2sHHHQ", b"II", 43, 8, 0, 16) + struct.pack("<Q", 2) + entry + bytes(8) + struct.pack("<2d", 0.25, 0.5)
        self.assertEqual(read_directory(buf), {256: (43200,), 33550: (0.25, 0.5)})
        with self.assertRaises(ValueError):
            read_directory(buf[:-4])
        with self.assertRaises(ValueError):
            read_directory(b"MM" + buf[2:])


class BuiltFile(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.doc = json.loads((WEB / "data" / "newer.json").read_text())

    def test_india_of_2025(self):
        self.assertTrue(1.42e9 < self.doc["nation"]["population_2025"] < 1.48e9)  # the UN's figure for 2025 is 1.46 billion
        self.assertTrue(all(v is not None for r in self.doc["rows"] for v in r))

    def test_the_survey_s_printed_figures(self):
        self.assertEqual([self.doc["nation"][k] for k in ("unemployment", "youth_unemployment", "at_work", "graduates")], [0.031, 0.099, 0.574, 0.141])
        for lens in self.doc["lenses"][1:]:
            self.assertEqual(sum(v is not None for v in lens["states"].values()), 36, lens["id"])


@unittest.skipUnless(shutil.which("node"), "needs Node")
class InTheBrowser(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        out = subprocess.run(["node", Path(__file__).parent / "js" / "newer_cases.mjs"], capture_output=True, text=True, check=True).stdout
        cls.got = json.loads(out)

    def test_lenses_and_columns(self):
        d = self.got
        self.assertEqual(d["ids"], ["density_2025", "unemployment", "youth_unemployment", "at_work", "women_at_work", "farm_workers", "graduates"])
        self.assertEqual(d["work"], [1, 1])  # the group is there once, and also when more_lenses.json is not
        self.assertTrue(d["without"] and d["columns"] and d["rows"])
        self.assertEqual(d["years"], ["2025", "2025"])

    def test_states_and_india(self):
        self.assertTrue(all(0 < v < 1 for v in self.got["state"]))
        self.assertEqual(self.got["nation"], 0.031)
        self.assertEqual(self.got["says"][:2], [True, True])

    def test_each_has_what_the_page_needs(self):
        for k in ("noIcon", "noWords", "noCredit", "noHindi"):
            self.assertEqual(self.got[k], [], k)


if __name__ == "__main__":
    unittest.main()
