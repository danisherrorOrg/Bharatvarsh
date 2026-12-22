"""web/js/ext/mountains/model.js: which peaks and passes are drawn at a zoom, and which is under the pointer (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "mountains_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class MountainsJs(unittest.TestCase):
    def test_model(self):
        got = json.loads(subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True, check=True).stdout)
        want = {"far": [f"P{k}" for k in range(12)], "passClose": True, "besideFar": False, "besideClose": True,
                "hit": "Gap", "miss": None, "ranges": 1}
        for key, value in want.items():
            with self.subTest(key):
                self.assertEqual(got[key], value)
        self.assertEqual(got["zoom"], sorted(got["zoom"]))


if __name__ == "__main__":
    unittest.main()
