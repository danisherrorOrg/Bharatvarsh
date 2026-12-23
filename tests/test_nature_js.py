"""web/js/ext/nature/model.js: what is at a point, and which signs and zoos are drawn at a zoom (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "nature_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class NatureJs(unittest.TestCase):
    def test_model(self):
        got = json.loads(subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True, check=True).stdout)
        want = {
            "areasAtPark": ["w2", "r1"],  # the park before the reserve around it
            "areasAtEdge": ["r1"], "areasOutside": [], "forest": "w3", "noForest": None,
            "animalsOfPark": ["tiger"],
            "signsFar": [],  # too small on screen to carry signs
            "signsClose": ["r1"],  # the park's signs would sit on the reserve's
            "zoosFar": ["a"],  # B stands on A; the park waits for a closer zoom
            "zoosClose": ["a", "b", "c"],
            "nearest": "a", "thinKeepsFirst": [1],
            "reservesMissing": [],  # every park named as a tiger reserve is on the map, with a Hindi name
            "homesMissing": [],  # every park named as an animal's home is on the map
            "seen": ["few sightings on record", "seen in 1 protected area", "seen in 3 protected areas"],
        }
        for key, value in want.items():
            with self.subTest(key):
                self.assertEqual(got[key], value)


if __name__ == "__main__":
    unittest.main()
