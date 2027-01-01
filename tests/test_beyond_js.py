"""web/js/ext/advisors/core/beyondModel.js: districts better than expected, over the built web/data (needs Node)."""

import itertools
import json
import re
import shutil
import statistics
import subprocess
import unittest
from pathlib import Path

from test_two_js import EYES, NO_DATA, oklab

ROOT = Path(__file__).parents[1]
SCRIPT = ROOT / "tests" / "js" / "beyond_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class BeyondJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.got = {}
        for lang in ("en", "hi"):
            run = subprocess.run(["node", str(SCRIPT), lang], capture_output=True, text=True)
            assert run.returncode == 0, run.stderr
            cls.got[lang] = json.loads(run.stdout)

    def checks(self):
        return [(c, [(r, o) for r, o in zip(self.got["en"]["rows"][c["table"]], c["of"]) if o]) for c in self.got["en"]["checks"]]

    def test_the_line(self):
        for got, want in zip(self.got["en"]["line"], [5, 2, -1]):
            self.assertAlmostEqual(got, want)

    def test_the_fit(self):
        for c, known in self.checks():
            self.assertEqual(len(known), c["n"])
            self.assertEqual(c["n"] + c["left"], len(self.got["en"]["rows"][0]))
            self.assertGreater(c["explained"], 0.2)
            # a least-squares line leaves nothing that goes with a condition (before the cut at 0 and 100%)
            b0, b1, b2 = c["line"]
            rest = [r[c["key"]] - (b0 + b1 * r["tv"] + b2 * r["urban"]) for r, _ in known]
            self.assertAlmostEqual(sum(rest), 0, places=6)
            for k in ("tv", "urban"):
                self.assertAlmostEqual(statistics.correlation(rest, [r[k] for r, _ in known]), 0, places=6)

    def test_only_figures_of_their_own(self):
        for c, known in self.checks():
            for r, o in known:
                self.assertEqual(o["actual"], r[c["key"]])
                if c["key"] == "literacy":
                    self.assertEqual(r["method"], "exact")
                else:
                    self.assertIn(r["nfhs6_match" if c["source"] == "nfhs6_districts" else "nfhs_match"], ("district", "merged"))
                self.assertEqual(o["approx"], r["method"] == "estimate")
                self.assertTrue(0 <= o["expected"] <= 1)

    def test_the_survey_in_use_is_named(self):
        year = {(c["key"], c["table"]): (c["source"], c["year"]) for c, _ in self.checks()}
        self.assertEqual(year["stunting", 0], ("nfhs5_districts", "2019–21"))
        self.assertEqual(year["stunting", 1], ("nfhs6_districts", "2023–24"))
        self.assertEqual(year["institutional_births", 1], ("nfhs6_districts", "2023–24"))
        self.assertEqual(year["clean_fuel", 1], ("nfhs5_districts", "2019–21"))
        for c, _ in self.checks():
            self.assertIn(c["year"], c["says"])

    def test_lists(self):
        for c, known in self.checks():
            gaps = [c["of"][k]["better"] for k in c["list"]]
            self.assertEqual(gaps, sorted(gaps, reverse=True))
            self.assertGreaterEqual(min(c["of"][k]["cls"] for k in c["list"][:12]), 3, "all that are listed are better than expected")
            self.assertEqual({o["cls"] for _, o in known}, set(range(5)))
            first = c["of"][c["list"][0]]
            self.assertEqual(first["actual"] > first["expected"], c["good"] > 0, "fewer short children is better")
            self.assertTrue(c["hexes"])
            self.assertTrue(c["sources"])
            self.assertIn("Census of India 2010–11 (houses)", c["credit"])

    def test_words_and_colours(self):
        for text in self.got["hi"]["texts"]:
            self.assertIsNone(re.search("[A-Za-z]", text), text)
        for name, eye in EYES.items():
            for p, q in itertools.combinations([*self.got["en"]["colours"], NO_DATA], 2):
                with self.subTest(eye=name, colours=(p, q)):
                    self.assertGreater(sum((x - y) ** 2 for x, y in zip(oklab(p, eye), oklab(q, eye))) ** 0.5, 0.085)


if __name__ == "__main__":
    unittest.main()
