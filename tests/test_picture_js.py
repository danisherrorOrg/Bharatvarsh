"""web/js/ext/picture: the "My district" poster's ranks, facts and outlines, and its QR code (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://bharatvarsh-seven.vercel.app/"
# (text, mask, modules on a side, sha256 of the rows of 0 and 1) as the Python package qrcode 8 makes them at level M:
# https://pypi.org/project/qrcode/ . One of most sizes from 29 to 57 modules, the last one full.
CODES = [
    (SITE, 0, 29, "82b5681e5e04a8c8"),
    (SITE + "#state=IN-RJ&district=76128533B84094142280102", 3, 37, "8bea2bad3e115691"),
    (SITE + "?lang=hi#state=IN-RJ&district=76128533B84094142280102", 5, 41, "3d933b89e517ea62"),
    ("x" * 40, 4, 29, "a1abd084322217da"),
    ("x" * 120, 6, 45, "72579d773290ffd8"),
    ("x" * 150, 7, 49, "b768b07c6269a839"),
    ("भारत" * 17, 1, 57, "a17796bdd1022de0"),
    ("x" * 213, 2, 57, "c3d58fa09f509305"),
]


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class PictureJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        run = subprocess.run(["node", str(ROOT / "tests" / "js" / "picture_cases.mjs"), json.dumps([c[:2] for c in CODES])],
                             capture_output=True, text=True, check=True)
        cls.got = json.loads(run.stdout)
        cls.by = {(d["name"], d["state"]): d for d in cls.got["districts"]}

    def test_the_qr_code_is_what_another_program_makes(self):
        for (text, mask, size, sha), got in zip(CODES, self.got["qr"], strict=True):
            with self.subTest(text=text[:60], mask=mask):
                self.assertEqual(got, [size, sha])
        self.assertEqual(self.got["free"], 29)
        self.assertTrue(self.got["tooLong"])

    def test_every_district_has_a_closed_outline_inside_india(self):
        self.assertEqual([d["name"] for d in self.got["districts"] if not (d["rings"] and d["closed"] and d["inside"])], [])
        self.assertTrue(self.got["india"]["closed"])
        self.assertEqual([len(r) for r in self.got["joined"]], [5])

    def test_ranks_are_the_best_and_true(self):
        for d in self.got["districts"]:
            with self.subTest(d["name"]):
                if not d["counted"]:
                    self.assertEqual(d["ranks"], [])
                    continue
                self.assertTrue(1 <= len(d["ranks"]) <= 3)
                for r in d["ranks"]:
                    self.assertTrue(1 <= r["n"] <= r["of"] / 2, r)
                    self.assertTrue(r["india"] or r["of"] >= 8, r)
        people = {r["key"]: r for r in self.by["Pune", "MH"]["ranks"]}["population"]
        file = json.loads((ROOT / "web" / "data" / "counties.json").read_text(encoding="utf-8"))
        at = file["columns"].index("population")
        counts = sorted((r[at] for r in file["rows"] if r[at] is not None), reverse=True)
        pune = next(r[at] for r in file["rows"] if r[1] == "Pune")
        self.assertEqual((people["n"], people["of"]), (counts.index(pune) + 1, len(counts)))
        self.assertIn(f"of {len(counts)} in India", people["text"])

    def test_no_rank_for_crops_where_almost_nothing_is_sown(self):
        self.assertFalse([r for r in self.by["Mumbai Suburban", "MH"]["ranks"] if r["key"].startswith("crop_")])

    def test_a_fact_is_of_a_place_in_the_district(self):
        self.assertEqual(self.got["facts"]["jodhpur"]["name"], "Jodhpur")
        self.assertIn("1459", self.got["facts"]["jodhpur"]["text"])
        self.assertIsNone(self.got["facts"]["sheohar"])  # then the poster tells its languages


if __name__ == "__main__":
    unittest.main()
