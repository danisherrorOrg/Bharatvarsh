"""The newest health survey: its builder's sums, the built file, and web/js/survey6.js (needs Node)."""

import csv
import json
import shutil
import subprocess
import unittest
from pathlib import Path

from pipeline.build import survey6
from pipeline.core.paths import MANUAL, WEB

KEYS = ["stunting", "stunting_change", "institutional_births", "institutional_births_change"]


class Figures(unittest.TestCase):
    def test_a_change_needs_both_surveys(self):
        rec = {"stunting": 29.3, "stunting_before": 35.5, "institutional_births": 90.0, "institutional_births_before": None}
        self.assertEqual(survey6.figures(rec), {"stunting": 0.293, "stunting_change": -0.062, "institutional_births": 0.9,
                                                "institutional_births_change": None})
        self.assertEqual(set(survey6.figures({}).values()), {None})

    def test_no_change_is_the_middle_of_the_colours(self):
        lo, hi = survey6.symmetric([-0.2, 0.05, None, 0.1])
        self.assertEqual(lo, -hi)


class BuiltFile(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.doc = json.loads((WEB / "data" / "nfhs6.json").read_text())
        counties = json.loads((WEB / "data" / "counties.json").read_text())
        at = [counties["columns"].index(k) for k in ("state", "name")]
        cls.rows = {tuple(c[i] for i in at): dict(zip(cls.doc["columns"], r)) for c, r in zip(counties["rows"], cls.doc["rows"])}

    def test_states_are_the_official_fact_sheets(self):
        with open(MANUAL / "nfhs6_2024" / "states.csv", encoding="utf-8", newline="") as f:
            india = {r["indicator"]: r for r in csv.DictReader(f) if r["name"] == "India"}
        self.assertEqual(self.doc["nation"]["stunting"], float(india["stunting"]["nfhs6_total"]) / 100)
        self.assertEqual((len(self.doc["states"]), "MN" in self.doc["states"]), (35, False))

    def test_places_without_a_figure(self):
        none = {k for k, r in self.rows.items() if r["stunting"] is None}
        self.assertEqual({s for s, _ in none}, {"MN", "LA", "JK"})  # the last two: Gilgit-Baltistan and PoK
        kalimpong = self.rows["WB", "Kalimpong"]  # its borders are new, so there is no older figure to compare with
        self.assertEqual((kalimpong["stunting"], kalimpong["stunting_change"], kalimpong["nfhs6_match"]), (0.148, None, "district"))

    def test_puducherry_district_is_not_the_union_territory(self):
        r = self.rows["PY", "Puducherry"]  # from data/manual/nfhs6_2024/puducherry.csv
        self.assertEqual((r["stunting"], r["stunting_change"], r["institutional_births"], r["nfhs6_match"]), (0.137, -0.033, 1.0, "district"))

    def test_both_surveys_have_the_same_older_figure_for_a_district(self):
        """The NFHS-6 sheet prints the NFHS-5 figure again: eight NFHS-5 sheets had a neighbour's name (TRUE_NAME in sources/nfhs5.py)."""
        old = json.loads((WEB / "data" / "counties.json").read_text())
        new = json.loads((WEB / "data" / "nfhs6.json").read_text())
        seen = 0
        for a, b in zip(old["rows"], new["rows"]):
            a, b = dict(zip(old["columns"], a)), dict(zip(new["columns"], b))
            if a["nfhs_match"] != "district" or b["nfhs6_match"] != "district":
                continue
            for key in ("stunting", "institutional_births"):
                if b[f"{key}_change"] is not None:
                    seen += 1
                    self.assertAlmostEqual(a[key], b[key] - b[f"{key}_change"], delta=2e-4, msg=f"{a['name']}, {a['state']}: {key}")
        self.assertGreater(seen, 1300)

    def test_the_three_districts_told_by_their_older_figures(self):
        self.assertEqual([self.rows["DH", n]["stunting"] for n in ("Dadra & Nagar Haveli", "Daman", "Diu")], [0.397, 0.317, 0.252])


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class Survey6Js(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        script = Path(__file__).parent / "js" / "survey6_cases.mjs"
        cls.got = json.loads(subprocess.run(["node", str(script)], capture_output=True, text=True, check=True).stdout)

    def test_columns(self):
        d = self.got
        self.assertEqual(d["columns"], d["fieldKeys"])
        self.assertEqual(d["rowLengths"], [len(d["columns"])])
        self.assertEqual(len(d["columns"]), len(set(d["columns"])))
        i = d["columns"].index("stunting")
        self.assertEqual(d["columns"][i:i + 4], KEYS)
        self.assertTrue(d["rest"] and d["mine"] and d["without"] and d["twice"])
        self.assertEqual(d["sources"], ["nfhs6_districts"])

    def test_lenses(self):
        self.assertEqual(self.got["lensIds"], [[k, "nfhs6_districts"] for k in KEYS])
        self.assertEqual(self.got["format"], ["−6.2 points", "+0.4 points", "≤ −19.0 points", "0 points"])
        self.assertEqual(self.got["noHindi"], [])

    def test_cards(self):
        d = self.got
        self.assertEqual(d["kerala"]["stunting"], ["20.1%", "29.3%", "2023–24", "nfhs6_districts"])
        self.assertEqual(d["kerala"]["stunting_change"], ["−3.3 points", "−6.2 points", "2023–24", "nfhs6_districts"])
        self.assertEqual(d["manipur"], {})  # not surveyed
        self.assertEqual(d["old"]["stunting"][2:], ["2019–21", "nfhs5_districts"])  # without the file: the older survey, and its years
        self.assertEqual([v[2] for v in d["jodhpur"].values()], ["2023–24"] * 4)


if __name__ == "__main__":
    unittest.main()
