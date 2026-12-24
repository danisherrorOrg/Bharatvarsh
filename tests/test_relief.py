"""relief.json, the ground of the 3D model: its shapes, its rivers and its check."""

import copy
import json
import tempfile
import unittest
from pathlib import Path

from pipeline.build import relief
from pipeline.sources import relief_tiles

WEB = Path(__file__).resolve().parent.parent / "web" / "data"
# A square of 40 km (from 20 to 60 km) with a border inside it: districts 0 and 1, units of 0.01 km.
OUTLINES = {"unit_km": 0.01, "lines": [[0, -1, [4000, 2000, -2000, 0, 0, 4000, 2000, 0]], [1, -1, [4000, 6000, 2000, 0, 0, -4000, -2000, 0]], [0, 1, [4000, 2000, 0, 4000]]]}


class Shapes(unittest.TestCase):
    def test_cells_inside_the_outline_and_around_it(self):
        rings = relief.india_rings(OUTLINES)
        self.assertEqual(len(rings), 1)
        own = relief.cells_inside(rings, 10, 10, 10.0)
        self.assertEqual([relief.runs(r) for r in own], [[]] * 2 + [[2, 4]] * 4 + [[]] * 4)
        self.assertEqual([relief.runs(r) for r in relief.grown(own, 1)], [[]] + [[1, 6]] * 6 + [[]] * 3)

    def test_runs(self):
        self.assertEqual(relief.runs(bytearray([1, 1, 0, 0, 1])), [0, 2, 4, 1])

    def test_a_cell_of_sea_is_null_and_ground_below_the_sea_is_0(self):
        self.assertIsNone(relief_tiles.cell_height([-5, -5, 0, 3]))
        self.assertEqual(relief_tiles.cell_height([-9, 30, 30, 30]), 22)

    def test_rivers_are_long_named_and_only_in_india(self):
        def river(name, km, *flat):
            return {"name": name, "length_km": km, "parts": [list(flat)]}
        waters = {"unit": 1.0, "rivers": [river("Short", 200, 0, 0, 200, 0), river(None, 900, 0, 0, 200, 0), river("Abroad", 900, 0, 50, 200, 50), river("Long", 400, 0, 0, 100, 0, 100, 0, 100, 40)]}
        got = relief.long_rivers(waters, lambda x, y: y < 30)
        self.assertEqual(got, [{"name": "Long", "km": 400, "parts": [[0.0, 0.0, 200.0, 0.0]]}])


class TheFile(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.doc = json.loads((WEB / "relief.json").read_text())

    def check(self, change):
        with tempfile.TemporaryDirectory() as tmp:
            doc = copy.deepcopy(self.doc)
            change(doc)
            (Path(tmp) / "relief.json").write_text(json.dumps(doc))
            for f in ("world.json", "outlines.json"):
                (Path(tmp) / f).symlink_to(WEB / f)
            return relief.check(Path(tmp))[0]

    def test_it_passes(self):
        self.assertEqual(self.check(lambda d: None)[0], "PASS")

    def test_ground_missing_inside_the_official_outline_fails(self):
        def drop(d):  # the northernmost rows: Ladakh and Gilgit-Baltistan
            n = 0
            for i in range(120):
                n += sum(d["india"][i][1::2])
                d["india"][i] = []
            d["h"] = [sum(d["h"][:n + 1]), *d["h"][n + 1:]]
        level, text = self.check(drop)
        self.assertEqual(level, "FAIL", text)

    def test_a_wrong_count_fails(self):
        self.assertIn("heights for", self.check(lambda d: d["h"].pop())[1])


if __name__ == "__main__":
    unittest.main()
