"""Issue 43: titles and best ranks of places, the lens table, the Explorer's words, the hard words and the sources' status (needs Node)."""

import csv
import io
import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "improvements_cases.mjs"
NO_MIDDLE = {"religion", "language", "main_crop", "cyclones", "earthquakes", "infant_deaths", "irrigated", "groundwater", "indian_visits", "foreign_visits"}


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class Improvements(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.got = json.loads(subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True, check=True).stdout)

    def test_every_written_title_is_of_one_place_on_the_map(self):
        self.assertEqual([w for w in self.got["written"] if w[2] != 1], [])

    def test_titles_follow_from_the_work(self):
        t = self.got["titles"]
        self.assertEqual(t["Kozhikode"]["text"], "Coconut district")
        self.assertIn("86%", t["Kozhikode"]["why"])
        self.assertEqual(t["Jorhat"]["text"], "Tea district")
        self.assertIn("wikipedia.org", t["Jorhat"]["url"])
        self.assertIn("factory", t["Surat"]["text"])
        self.assertNotIn("Linseed", json.dumps(t["Mumbai Suburban"]))  # almost nothing is sown there
        self.assertIsNone(self.got["untitled"])
        self.assertGreater(self.got["titled"], 600)
        self.assertEqual(self.got["city"]["text"], "Textile and diamond city")
        self.assertIsNone(self.got["plain"])

    def test_every_city_and_state_has_a_best_rank_in_the_upper_half(self):
        for kind, n in (("cityBest", 468), ("stateBest", 36)):
            self.assertEqual(len(self.got[kind]), n)
            for b in self.got[kind]:
                self.assertTrue(b and 1 <= b["n"] <= b["of"] / 2, b)

    def test_the_state_that_leads_a_lens_of_districts(self):
        top, own, unknown, empty = self.got["topState"]
        self.assertEqual(top["name"], "Keralam")
        self.assertAlmostEqual(top["value"], 0.94, places=2)
        self.assertEqual([own, unknown, empty], [None, None, None])  # a lens of states says it by itself; no figure, no name

    def test_india_stands_between_the_lowest_and_the_highest_place(self):
        for lens, t in self.got["tables"].items():
            with self.subTest(lens):
                if t["india"] is None:
                    self.assertIn(lens, NO_MIDDLE)
                    continue
                self.assertTrue(t["min"] <= t["india"]["value"] <= t["max"], t)
                self.assertTrue(0 <= t["india"]["at"] <= 1)
        tables = self.got["tables"]
        self.assertEqual((tables["literacy"]["india"]["value"], tables["literacy"]["india"]["own"]), (0.7298, True))
        self.assertFalse(tables["rainfall"]["india"]["own"])
        self.assertAlmostEqual(tables["density"]["india"]["value"], 382, delta=5)  # the census: 382 per km2
        self.assertAlmostEqual(tables["density_2025"]["india"]["value"], 444, delta=10)  # not its other column, the people of 2025
        self.assertAlmostEqual(tables["decadal_growth"]["india"]["value"], 0.177, delta=0.003)  # the census: 17.7%
        self.assertAlmostEqual(tables["hindu"]["india"]["value"], 0.798, delta=0.003)  # the census: 79.8%

    def test_places_without_figures_have_none(self):
        self.assertEqual(self.got["tables"]["literacy"]["noData"], [None, None])
        self.assertEqual(self.got["tables"]["literacy"]["n"], 734)
        self.assertEqual(self.got["tables"]["literacy"]["high"][0], "Aizawl")
        self.assertEqual(self.got["order"], ["Aizawl", "Alirajpur", None])
        self.assertEqual(self.got["places"], [[5, 1], [3, 2], [1, 4]])

    def test_the_csv_has_numbers_and_says_where_they_are_from(self):
        rows = list(csv.reader(io.StringIO(self.got["csv"].lstrip("\ufeff"))))
        self.assertEqual(rows[0][:4], ["Code", "District", "State", "Literacy, %"])
        raw = rows[0].index("Literacy, share 0 to 1")
        self.assertTrue(0 < float(rows[1][raw]) < 1)
        self.assertAlmostEqual(float(rows[1][3]), float(rows[1][raw]) * 100, delta=0.06)  # as the table shows it, and as it is
        self.assertIn(["Source", "Census"], rows)
        self.assertIn(["India", "0.73", "as published"], rows)

    def test_the_link_between_two_columns_in_words(self):
        up, down, flat, few, gaps = self.got["relation"]
        self.assertAlmostEqual(up["r"], 1)
        self.assertAlmostEqual(down["r"], -1)
        self.assertEqual((flat["r"], few["r"], gaps["n"]), (None, None, 12))
        words = self.got["words"]
        self.assertEqual(words["head"], "A strong link.")
        self.assertIn("lower “Poverty”", words["text"])
        self.assertIn("does not prove a cause", words["note"])
        self.assertIn("almost nothing", self.got["none"]["text"])
        self.assertIn("same column", self.got["same"]["head"])

    def test_the_ready_made_questions_name_columns_that_are_there(self):
        self.assertEqual([f["name"] for f in self.got["first"]], ["c", "a"])
        for name, level, columns, one in self.got["questions"]:
            with self.subTest(name):
                self.assertTrue(one, "answered by the chart or by the table, not both")
                if level == "districts":
                    self.assertEqual([c for c in columns if c not in [*self.got["districtColumns"], "strength"]], [])  # strength: worked out from three of them (questions.js addStrength)

    def test_hard_words_are_in_both_languages_with_lenses_that_exist(self):
        words = self.got["glossary"]
        self.assertEqual([w["w"] for w in words if not (w["full"] and w["lens"] and w["src"])], [])
        for w in ("Sex ratio", "Scheduled Tribes (ST)", "Rabi", "Kharif"):
            self.assertIn(w, [x["w"] for x in words])

    def test_sources_say_what_they_cover(self):
        self.assertEqual(self.got["unlisted"], [])
        full, early, nothing = self.got["status"]
        self.assertEqual(full["covers"], "734 of 736 districts have a figure from it")
        self.assertIsNone(early["covers"])
        self.assertIsNone(nothing)  # a source without a status shows none
        self.assertIn("Census 2027", full["edition"])


if __name__ == "__main__":
    unittest.main()
