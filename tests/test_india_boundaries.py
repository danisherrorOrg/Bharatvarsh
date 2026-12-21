"""india_boundaries: a district's state, name clean-up; and the transitional PENDING registry (TODO.md Phase 3)."""

import io
import unittest
from contextlib import redirect_stdout

from pipeline import __main__ as cli
from pipeline.build import BUILDERS, pending_outputs
from pipeline.build import PENDING as PENDING_BUILDERS
from pipeline.sources import BY_ID
from pipeline.sources import PENDING as PENDING_SOURCES
from pipeline.sources import india_boundaries as ib


def square(x0, y0, size):
    return [(x0, y0), (x0 + size, y0), (x0 + size, y0 + size), (x0, y0 + size)]


STATES = [{"code": "IN-A", "rings": [square(0, 0, 10)]}, {"code": "IN-B", "rings": [square(10, 0, 10)]}]


class ParentStateTest(unittest.TestCase):
    def test_centroid_decides(self):
        self.assertEqual(ib.parent_state([square(12, 2, 3)], STATES), 1)

    def test_largest_part_decides(self):
        self.assertEqual(ib.parent_state([square(1, 1, 1), square(11, 1, 5)], STATES), 1)

    def test_outside_every_state_takes_the_nearest(self):
        self.assertEqual(ib.parent_state([square(-5, 3, 1)], STATES), 0)  # an island off state A's coast

    def test_overrides_and_names(self):
        self.assertEqual(set(ib.STATE_OVERRIDE.values()), {"IN-DH", "IN-PY", "IN-NL", "IN-AS"})
        self.assertEqual(ib.clean("North  & Middle Andaman"), "North & Middle Andaman")
        self.assertEqual(ib.clean("North "), "North")
        self.assertTrue(set(ib.ISO_FIX.values()) <= ib.UTS | {"IN-MZ", "IN-TS"})


class PendingTest(unittest.TestCase):
    def test_entries_are_known(self):
        self.assertTrue(set(PENDING_SOURCES) <= set(BY_ID))
        self.assertTrue(set(PENDING_BUILDERS) <= set(BUILDERS))
        self.assertNotIn("world", PENDING_BUILDERS)
        for sid in ("etopo", "india_boundaries", "natural_earth", "worldcover"):
            self.assertNotIn(sid, PENDING_SOURCES)

    def test_no_names_skips_pending(self):
        with redirect_stdout(io.StringIO()):
            picked = cli._pick([], BY_ID, "source", PENDING_SOURCES)
            builders = cli.select_builders([], BUILDERS)
        self.assertEqual(set(picked), set(BY_ID) - set(PENDING_SOURCES))
        self.assertIn("world", builders)
        self.assertFalse(set(builders) & set(PENDING_BUILDERS))

    def test_no_us_sources_or_builders_left(self):
        """Phase 6 deleted the last source and builder of usaciv's US data."""
        self.assertEqual(PENDING_SOURCES, {})
        self.assertEqual(PENDING_BUILDERS, {})

    def test_pending_outputs(self):
        out = pending_outputs()
        self.assertNotIn("disasters.json", out)
        self.assertNotIn("lenses.json", out)
        self.assertNotIn("cities.json", out)
        self.assertNotIn("world.json", out)
