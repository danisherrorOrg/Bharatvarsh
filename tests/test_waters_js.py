"""web/js/ext/waters/model.js: decoding waters.json and finding the water under the pointer (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "waters_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class WatersJs(unittest.TestCase):
    def test_model(self):
        got = json.loads(subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True, check=True).stdout)
        want = {"decode": [1, 2, 0.5, 3.5], "inLake": 1, "onIsland": None, "outside": None, "nearTiny": 2, "acrossBucket": "Long",
                "tooFar": None, "smallHiddenFarOut": None, "smallShownClose": "Short", "unnamed": None, "parts": 4,
                "damLake": 1, "damsFar": ["Q1"], "damsClose": ["Q1", "Q2"], "damsTooFar": 0}
        for key, value in want.items():
            with self.subTest(key):
                self.assertEqual(got[key], value)
        self.assertEqual(got["zoom"], sorted(got["zoom"]))


if __name__ == "__main__":
    unittest.main()
