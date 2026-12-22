"""web/js/ext/waters/canals.js: which canals and waterfalls are drawn at a zoom (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "canals_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class CanalsJs(unittest.TestCase):
    def test_model(self):
        got = json.loads(subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True, check=True).stdout)
        self.assertEqual(got["canalMinRpx"], [0, 16])  # the longest from far out
        self.assertEqual(got["bbox"], [0, 0, 100, 0])
        self.assertEqual((got["nearFar"], got["nearClose"]), (None, "Short Canal"))  # not hovered before it is drawn
        self.assertEqual(got["fallsAt8"], ["n1", "n2"])  # the first dozen from a hex radius of 8 px
        self.assertEqual(got["fallsAt7"], [])


if __name__ == "__main__":
    unittest.main()
