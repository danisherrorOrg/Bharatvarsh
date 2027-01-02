"""Age pyramids (issue 25): ages.json and its builder, and web/js/ext/explore/pyramidModel.js (needs Node)."""

from __future__ import annotations

import copy
import json
import shutil
import subprocess
import unittest
from pathlib import Path

from pipeline import check
from pipeline.build import ages

WEB_DATA = Path(__file__).resolve().parents[1] / "web" / "data"


class Builder(unittest.TestCase):
    def test_a_district_of_2011_is_in_the_state_of_most_of_its_people(self):
        rows = [{"census_2011": "1", "state": "AP", "population": 10}, {"census_2011": "1", "state": "TS", "population": 30},
                {"census_2011": "1;2", "state": "AP", "population": 20}, {"census_2011": None, "state": "LA", "population": None}]
        self.assertEqual(ages.state_now(rows), {"1": "TS", "2": "AP"})


class BuiltFile(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.doc = json.loads((WEB_DATA / "ages.json").read_text())

    def test_printed_figures(self):
        india = self.doc["states"]["IN"]
        self.assertEqual(sum(india) + self.doc["unknown"], 1_210_854_977)
        self.assertEqual(india[0] + india[17], 112_806_778)  # children under 5, table C-14
        self.assertEqual((len(self.doc["states"]), len(self.doc["districts"])), (37, 640))
        self.assertTrue(33e6 < sum(self.doc["states"]["TS"]) < 36e6)  # Telangana, which the census did not have

    def test_the_check_sees_a_lost_person(self):
        counties = json.loads((WEB_DATA / "counties.json").read_text())
        r = check.Report(quiet=True)
        check.check_ages(r, self.doc, counties)
        self.assertEqual(r.count("FAIL"), 0)
        doc = copy.deepcopy(self.doc)
        doc["districts"]["001"][0] -= 1
        check.check_ages(r, doc, counties)
        self.assertEqual(r.count("FAIL"), 1)


@unittest.skipUnless(shutil.which("node"), "needs Node")
class InTheBrowser(unittest.TestCase):
    def test_model(self):
        d = json.loads(subprocess.run(["node", Path(__file__).parent / "js" / "ages_cases.mjs"], capture_output=True, text=True, check=True).stdout)
        self.assertAlmostEqual(d["india"]["young"], 0.309, 2)  # of those whose age is known
        self.assertAlmostEqual(d["india"]["old"], 0.086, 2)
        self.assertTrue(d["bihar"]["median"] < d["india"]["median"] < d["kerala"]["median"])
        self.assertEqual((d["india"]["foot"], d["idukki"]["whole"], d["idukki"]["parents"]), ("narrow", True, 1))
        self.assertTrue(d["sums"])
        self.assertEqual((d["without"], d["changed"], d["nowhere"]), (2, 178, False))  # Gilgit-Baltistan and Pakistan-occupied Kashmir
        self.assertEqual((d["median"], d["feet"], d["reach"]), (5, ["narrow", "wide", "even"], 0.06))
        self.assertEqual(d["noHindi"], [])


if __name__ == "__main__":
    unittest.main()
