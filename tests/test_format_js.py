"""web/js/format.js: lakh/crore with Indian grouping, ₹, and roll-over to the next unit (run with node if present)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

NODE = shutil.which("node")
SCRIPT = Path(__file__).parent / "js" / "format_cases.mjs"

CASES = [
    ("compact", 12, "12"), ("compact", 60432, "60,432"), ("compact", 2.5e5, "2.5 lakh"),
    ("compact", 9_999_999, "1 cr"), ("compact", 1.84e7, "1.84 cr"), ("compact", 1.688e10, "1,688 cr"),
    ("compact", 7.6e12, "7.6 lakh cr"), ("compact", 999_999_999_999, "1 lakh cr"), ("compact", -2.5e5, "-2.5 lakh"),
    ("compact", None, "–"),
    ("money", 85095, "₹85,095"), ("money", 2.3e5, "₹2.3 lakh"), ("money", -2.5e5, "-₹2.5 lakh"),
    ("money", 9.85e10, "₹9,850 cr"), ("money", 3.4e14, "₹340 lakh cr"), ("money", 9_999_999, "₹1 cr"),
    ("popShort", 95000, "95,000"), ("popShort", 6.0e6, "60 lakh"), ("popShort", 9_999_999, "1 cr"),
    ("popShort", 1.21e9, "121 cr"),
    # with the US$ switch on, at a rate of its own so that a new RBI rate does not change the expected text
    ("moneyUsd", 9235, "₹9,235 (US$100)"), ("moneyUsd", None, "–"),
    ("cityCompact", 9_999_999, "1 cr"), ("cityMoney", 7.6e12, "₹7.6 lakh cr"),
]


@unittest.skipUnless(NODE, "node is not installed")
class FormatJsTest(unittest.TestCase):
    def test_cases(self):
        out = subprocess.run([NODE, str(SCRIPT), json.dumps([[f, x] for f, x, _ in CASES])],
                             capture_output=True, text=True, check=True).stdout
        got = {(f, x): s for f, x, s in json.loads(out)}
        for f, x, want in CASES:
            with self.subTest(f=f, x=x):
                self.assertEqual(got[(f, x)], want)


if __name__ == "__main__":
    unittest.main()
