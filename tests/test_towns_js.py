"""web/js/ext/towns/model.js: which towns are drawn at a zoom (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "towns_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class TownsJs(unittest.TestCase):
    def test_model(self):
        got = json.loads(subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True, check=True).stdout)
        self.assertEqual(got["far"], [1])  # only the big town from far out
        self.assertEqual(got["mid"], [1, 3])  # the small one stands on the big one until much closer
        self.assertEqual(got["close"], [1, 2, 3])
        self.assertEqual(got["minRpx"], [10, 32, 32])  # an unknown population counts as 15,000
        self.assertEqual(got["nearest"], "Unknown")


if __name__ == "__main__":
    unittest.main()
