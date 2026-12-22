"""web/js/ext/mountains/terrain3d.js: the 3D view's block of ground, its sides and draw order (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "terrain3d_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class Terrain3dJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.got = json.loads(subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True, check=True).stdout)

    def test_stats(self):
        s = self.got["stats"]
        # the sea counts as 0 m for the lowest ground; the block stands on a round height below it
        self.assertEqual((s["min"], s["max"], s["low"], s["summit"], s["relief"], s["half"]), (-50, 3000, 0, 3010, 3000, 2))
        self.assertEqual((s["tick"], s["base"]), (500, 0))

    def test_heights_are_km_times_the_exaggeration(self):
        self.assertAlmostEqual(self.got["summitZ"], 6.0, places=5)
        self.assertEqual((self.got["seaZ"], self.got["baseZ"]), (0, 0))

    def test_sides_and_order_follow_the_camera(self):
        self.assertEqual(self.got["facingNorthward"], {"north": False, "south": True, "west": False, "east": False})
        self.assertEqual(self.got["facingSouthward"], {"north": True, "south": False, "west": False, "east": False})
        self.assertEqual(self.got["farNorthward"][0], 0)  # looking north, a northern row is drawn first
        self.assertEqual(self.got["farSouthward"][0], 3)

    def test_colours(self):
        self.assertEqual(self.got["snow"], [240, 244, 248])
        self.assertNotEqual(self.got["cliff"], self.got["snow"])  # snow does not stick to cliffs
        self.assertEqual(self.got["sea"], [52, 110, 160])
        self.assertEqual(self.got["steps"], [50, 500, 1000])


if __name__ == "__main__":
    unittest.main()
