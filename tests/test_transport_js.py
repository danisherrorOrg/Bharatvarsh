"""web/js/ext/transport/model.js: which stations and harbours are drawn at a zoom, and the metro line at a point (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "transport_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class TransportJs(unittest.TestCase):
    def test_model(self):
        got = json.loads(subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True, check=True).stdout)
        want = {
            "stationsFar": ["Q1"],  # only the best known from far out
            "stationsMid": ["Q1", "Q3"],  # the halt stands on the junction until much closer
            "stationsClose": ["Q1", "Q2", "Q3"],
            "harboursFar": ["w1"], "harboursClose": ["w1", "w2"],  # fishing harbours from a closer zoom
            "lineNear": "Red Line", "lineFar": None, "metroOfStation": "Town Metro", "bbox": [40, 50, 60, 50],
        }
        for key, value in want.items():
            with self.subTest(key):
                self.assertEqual(got[key], value)


if __name__ == "__main__":
    unittest.main()
