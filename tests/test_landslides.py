"""Landslide ranks (issue 25): the districts they are given to, the file's terms, and the page with them (needs Node)."""

import csv
import json
import shutil
import subprocess
import unittest
from pathlib import Path

from pipeline.build import landslides
from pipeline.core.paths import MANUAL, WEB


def load(name):
    return json.loads((WEB / "data" / name).read_text())


class Ranks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.doc, counties = load("landslides.json"), load("counties.json")
        at = [counties["columns"].index(k) for k in ("state", "name")]
        cls.rank = {tuple(r[i] for i in at): v for r, v in zip(counties["rows"], cls.doc["values"])}

    def test_every_rank_of_the_atlas_is_on_the_map(self):
        with open(MANUAL / "landslide_atlas" / "exposure_rank.csv", encoding="utf-8", newline="") as f:
            ranks = [int(r["rank"]) for r in csv.DictReader(f)]
        self.assertEqual(ranks, list(range(1, 148)))
        self.assertEqual({v for v in self.rank.values() if v is not None}, set(ranks))

    def test_districts(self):
        self.assertEqual((self.rank["UK", "Rudraprayag"], self.rank["KL", "Wayanad"], self.rank["AS", "Dima Hasao"]), (1, 13, 83))
        self.assertEqual((self.rank["JK", "Ramban"], self.rank["JK", "Kishtwar"]), (79, 79))  # made from Doda in 2007
        self.assertIsNone(self.rank["RJ", "Jodhpur"])  # not ranked, not "no landslides"

    def test_a_name_without_a_district_stops_the_build(self):
        bounds = [{"code": "a", "state_code": "IN-KL", "name": "Wayanad"}]
        with self.assertRaisesRegex(ValueError, "Atlantis"):
            landslides.ranks([{"state": "IN-KL", "name": "Wayanad", "rank": 1}, {"state": "IN-KL", "name": "Atlantis", "rank": 2}], bounds, {"a": None})

    def test_the_ranks_are_in_one_file(self):
        self.assertIn("no commercial use", self.doc["license"])
        others = {p.name for p in (WEB / "data").glob("*.json") if '"landslide_atlas"' in p.read_text()}
        self.assertEqual(others, {"landslides.json", "sources.json"})
        self.assertRegex((WEB / "js/app/share.js").read_text(), r'landslides: "[^"]*NRSC/ISRO 2023 \(non-commercial\)')


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class LandslidesJs(unittest.TestCase):
    def test_lens_and_column(self):
        script = Path(__file__).parent / "js" / "landslides_cases.mjs"
        d = json.loads(subprocess.run(["node", str(script)], capture_output=True, text=True, check=True).stdout)
        self.assertEqual(d["last"], ["floods", "landslides", "cyclones", "earthquakes"])
        self.assertTrue(d["columns"] and d["words"] and d["icon"])
        self.assertEqual(d["says"], "1 of 147 (1 is worst)")
        self.assertEqual(d["noHindi"], [])
        self.assertEqual((d["top"], d["place"], d["india"]), (1, 1, None))  # rank 1 is the top, and ranks have no average


if __name__ == "__main__":
    unittest.main()
