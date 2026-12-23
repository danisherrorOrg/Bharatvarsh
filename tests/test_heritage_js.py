"""web/js/ext/heritage/model.js: which heritage sites are drawn at a zoom, and a circuit on its own (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "heritage_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class HeritageJs(unittest.TestCase):
    def test_model(self):
        got = json.loads(subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True, check=True).stdout)
        self.assertEqual(got["minRpx"], [0, 12, 6, 80, 12])  # a circuit member from 6 at most; another listed place from 12
        self.assertEqual(got["built"], ["Begun or built 1631 · Mughal architecture · founded by Shah Jahan", "Begun or built in the 13th century",
                                        "Begun or built in the 2nd century", "Begun or built 1650s · founded by A and B", ""])
        self.assertEqual(got["far"], ["Q1"])  # only the best known from far out
        self.assertEqual(got["mid"], ["Q1", "Q3", "Q5"])  # the best known and circuit places first; the temple stands on the fort
        self.assertEqual(got["close"], ["Q1", "Q3", "Q5", "Q2", "Q4"])  # the best known and circuits, then the rest of the list, then the rest
        self.assertEqual(got["circuit"], ["Q3"])  # a picked circuit shows its sites at any zoom, and nothing else
        self.assertEqual(got["members"], ["Q3"])
        self.assertEqual(got["unmapped"], [])  # a file without the list reads as none
        self.assertEqual(got["unknownKind"], ["stupa", "heritage"])
        self.assertEqual(got["nearest"], "Shrine")


if __name__ == "__main__":
    unittest.main()
