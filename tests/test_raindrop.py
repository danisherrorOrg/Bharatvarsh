"""raindrop.json: the way of water over the ground and from river to river, and its check."""

import json
import tempfile
import unittest
from pathlib import Path

from pipeline.build import raindrop

WEB = Path(__file__).resolve().parents[1] / "web" / "data"


class Water(unittest.TestCase):
    def test_runs_to_the_lowest_way_out(self):
        # A hollow of 1 m in the middle, its rim lowest (5 m) to the east, where a river runs.
        low = [[9, 9, 9, 9], [9, 1, 5, 0], [9, 9, 9, 9]]
        flow = raindrop.flow_of(raindrop.Ground(low, 2.0), [[1] * 4] * 3, {(3, 1): "r"})
        self.assertEqual((flow[1, 1], flow[2, 1], flow[3, 1]), ("2", "2", "r"))
        self.assertEqual(flow[0, 0], "3")  # straight down into the hollow

    def test_long_ways_in_dry_country_end(self):
        flow = {(0, 0): "r", **{(j, 0): "6" for j in range(1, 8)}}
        raindrop.dry_up(flow, lambda c: c[0] > 1, 3)
        self.assertEqual("".join(flow[j, 0] for j in range(8)), "r66d66d6")

    def test_rivers_join_and_never_in_a_circle(self):
        parts = [[(0, 0), (10, 0)], [(10, -5), (10, 0), (10, 9)], [(10, 9), (0, 9), (0, 0)], None]
        names = ["A", "B", "C", None]
        join = raindrop.joined(parts, names, raindrop.Lines(parts))
        self.assertIsNone(join[3])
        self.assertEqual(sum(j is None for j in join[:3]), 1)  # A, B and C end on one another: one of them has to be the last
        self.assertEqual(raindrop.joined(parts[:2], names[:2], raindrop.Lines(parts[:2])), [[1, 1], None])

    def test_seas_and_neighbours(self):
        self.assertEqual([raindrop.sea_name(*p) for p in [(72.8, 19), (80.3, 13), (78.2, 8.7), (76.2, 9.9), (92.75, 11.7), (92.5, 11.7), (93.95, 7)]],
                         ["Arabian Sea", "Bay of Bengal", "Gulf of Mannar", "Arabian Sea", "Andaman Sea", "Bay of Bengal", "Andaman Sea"])
        self.assertEqual([raindrop.country(*p) for p in [(70, 26), (88.8, 24.5), (94.2, 24), (84, 27.5), (90, 26.9), (79.5, 35.7), (76, 36.5)]],
                         ["PK", "BD", "MM", "NP", "BT", "CN", "CN"])


class BuiltFile(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.text = (WEB / "raindrop.json").read_text()

    def check(self, **change):
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / "raindrop.json").write_text(json.dumps({**json.loads(self.text), **change}))
            (Path(tmp) / "waters.json").write_text((WEB / "waters.json").read_text())
            return raindrop.check(Path(tmp))[0]

    def test_check(self):
        doc = json.loads(self.text)
        self.assertEqual(raindrop.check(WEB)[0][0], "PASS")
        self.assertIn("directions", self.check(flow=doc["flow"][:-1])[1])
        self.assertIn("rebuild", self.check(joins=doc["joins"][:-1])[1])
        q = next(q for q, j in enumerate(doc["joins"]) if j and j[0] >= 0)
        self.assertIn("circle", self.check(joins=[[q, 0] if k == q else j for k, j in enumerate(doc["joins"])])[1])


if __name__ == "__main__":
    unittest.main()
