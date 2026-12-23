"""pipeline/build/outlines.py on small shapes, and web/data/outlines.json itself."""

import json
import unittest

from pipeline.build import outlines as o
from pipeline.core.paths import WEB_DATA


def square(x, y, n=10):
    """A closed ring of 1 x 1 with n points on a side, so that neighbours share their points."""
    side = [(k / n, 0) for k in range(n)] + [(1, k / n) for k in range(n)] + [(1 - k / n, 1) for k in range(n)] + [(0, 1 - k / n) for k in range(n)]
    ring = [(round(x + a, 5), round(y + b, 5)) for a, b in side]
    return ring + ring[:1]


class Geometry(unittest.TestCase):
    def test_neighbours_share_one_line(self):
        """Two states, A with two districts and B with one, in a row: three outer lines, two between."""
        states = [{"code": "A", "rings": [square(0, 0), square(1, 0)]}, {"code": "B", "rings": [square(2, 0)]}]
        districts = [{"code": f"d{k}", "state_code": s, "rings": [square(k, 0)]} for k, s in enumerate("AAB")]
        got = o.make(states, districts, (["d0", "d1", "d2"], ["A", "B"]), lambda x, y: (100 * x, 100 * y))
        self.assertEqual(sorted((a, b) for a, b, _ in got["lines"]), [(0, -1), (0, 1), (1, -1), (1, -1), (1, 2), (2, -1)])
        between = next(f for a, b, f in got["lines"] if (a, b) == (0, 1))
        self.assertEqual(sorted(o.points(between)), [(100, 0), (100, 100)])  # straight: only its ends are left
        [india] = o.rings_from([o.points(f) for _, b, f in got["lines"] if b < 0])
        self.assertAlmostEqual(abs(o.ring_area(india)), 30000)
        self.assertEqual([round(p[2]) for p in got["districts"] + got["states"]], [50] * 5)

    def test_a_sliver_between_districts_is_closed(self):
        """A hole where districts meet goes to one of them: the lines around it still close, and it is no outline."""
        a = [(0, 0), (1, 0), (1, 0.5), (0.99, 0.51), (1, 0.52), (1, 1), (0, 1), (0, 0)]
        b = [(1, 0), (2, 0), (2, 1), (1, 1), (1, 0.52), (1, 0.5), (1, 0)]
        rows = [{"code": c, "state_code": c, "rings": [r]} for c, r in (("a", a), ("b", b))]
        got = o.make(rows, rows, (["a", "b"], ["a", "b"]), lambda x, y: (100 * x, 100 * y))
        self.assertEqual(sum(b < 0 for _, b, _ in got["lines"]), 2)
        self.assertEqual(sum(b == 1 for _, b, _ in got["lines"]), 1)

    def test_simplify(self):
        line = [(0, 0), (1, 0.05), (2, 0), (3, 2), (4, 0)]
        self.assertEqual(o.simplify(line, 0.1), [(0, 0), (2, 0), (3, 2), (4, 0)])
        self.assertGreaterEqual(len(o.simplify(square(0, 0), 50)), 4)  # an island never becomes a line

    def test_a_polygon_of_two_states_is_cut(self):
        ring = square(0, 0)
        cut = [(0.5, k / 10) for k in range(11)]
        left = [[(-1, 0), *cut, (-1, 1), (-1, 0)]]
        right = [[(2, 0), *cut, (2, 1), (2, 0)]]
        own, other = o.divide_shared(ring, left, right)
        self.assertAlmostEqual(abs(o.ring_area(own)), 0.5)
        self.assertAlmostEqual(abs(o.ring_area(other)), 0.5)
        self.assertLess(min(x for x, _ in own), 0.1)


class File(unittest.TestCase):
    def test_every_state_closes_and_holds_its_name(self):
        doc, world = (json.loads((WEB_DATA / f).read_text()) for f in ("outlines.json", "world.json"))
        state = [c["state"] for c in world["counties"]]
        for k, s in enumerate(world["states"]):
            with self.subTest(s["name"]):
                rings = o.rings_from([o.points(f) for a, b, f in doc["lines"] if (state[a] == s["code"]) != (b >= 0 and state[b] == s["code"])])
                x, y, room = doc["states"][k]
                self.assertTrue(o.Shape(rings).contains(x, y))
                self.assertGreater(room, 0)

    def test_the_file_passes_its_check(self):
        self.assertEqual([lvl for lvl, _ in o.check(WEB_DATA)], ["PASS"])


if __name__ == "__main__":
    unittest.main()
