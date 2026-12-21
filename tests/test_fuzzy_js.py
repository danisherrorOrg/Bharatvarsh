"""web/js/app/fuzzy.js: misspelled place names still find the place, unrelated ones do not (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "fuzzy_cases.mjs"

CASES = [  # query, names (lower case, as search.js normalises them), expected distance (-1 = no match)
    ("hydrabad", ["hyderabad", "secunderabad"], 1),
    ("banglore", ["bengaluru", "bangalore"], 1),
    ("chenai", ["chennai", "madras"], 1),
    ("mubmai", ["mumbai", "bombay"], 1),  # two letters swapped
    ("ahmdab", ["ahmedabad", ""], 1),  # still typing: compared with the start of the name
    ("pradsh", ["andhra pradesh"], 1),  # a later word of the name
    ("ahmedabaad", ["delhi", "dilli"], -1),
    ("xelhi", ["delhi"], -1),  # the first letter must be right
    ("pun", ["pin"], -1),  # too short to guess
]


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class FuzzyJs(unittest.TestCase):
    def test_cases(self):
        out = subprocess.run(["node", str(SCRIPT), json.dumps([c[:2] for c in CASES])], capture_output=True, text=True, check=True)
        for (q, names, want), got in zip(CASES, json.loads(out.stdout), strict=True):
            with self.subTest(q=q, names=names):
                self.assertEqual(got, want)


if __name__ == "__main__":
    unittest.main()
