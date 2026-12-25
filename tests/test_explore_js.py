"""web/js/ext/explore (stories, quiz), web/js/i18n (Hindi) and the city landmarks, over the built web/data (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "explore_cases.mjs"
WEB = Path(__file__).parent.parent / "web"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class ExploreJs(unittest.TestCase):
    maxDiff = None

    @classmethod
    def setUpClass(cls):
        run = subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True)
        assert run.returncode == 0, run.stderr
        cls.got = json.loads(run.stdout)

    def test_stories_match_the_map(self):
        """Every site and lens exists, the map flies to the site, and both languages give the same figures."""
        self.assertEqual(self.got["bad"], [])
        self.assertTrue(all(3 <= n <= 13 for n in self.got["steps"]))

    def test_the_way_of_a_story(self):
        """Its stops are the steps with a place; a story of views has no way. Only voices of the device read aloud, Indian ones first."""
        self.assertEqual(self.got["storyWay"], {"ganga": [0, 1, 2, 3, 5], "none": None, "voices": [2, -1]})

    def test_quiz(self):
        for kind, q in self.got["quiz"].items():
            with self.subTest(kind):
                self.assertEqual(q["ten"], 10)
                self.assertEqual(q["names"], q["n"])  # no question is asked twice or could mean two places
                self.assertEqual(q["unsolvable"], [])
                self.assertFalse(q["sea"])
        self.assertEqual(self.got["miss"], {"ok": False, "far": True, "clicked": "Punjab"})

    def test_answers_to_choose_from(self):
        """Different options, the right one among them, other questions in the next round, and every missed place can be asked again."""
        for kind, c in self.got["choices"].items():
            with self.subTest(kind):
                self.assertEqual(c["n"], [10, 10])
                self.assertEqual(c["options"], [2 if "_" in kind and not kind.startswith("name_") else 4])
                self.assertTrue(c["right"])
                self.assertEqual(c["lost"], 0)
                if kind in ("name_states", "name_districts", "whoami"):
                    self.assertEqual(c["repeats"], 0)
        self.assertEqual(self.got["lostFinds"], [])
        self.assertEqual(self.got["telltale"], [])  # a riddle does not name its animal
        self.assertLessEqual(set(self.got["near"]), {"Keralam", "Tamil Nadu", "Karnataka", "Goa", "Andhra Pradesh", "Telangana", "Puducherry"})
        self.assertEqual(self.got["files"], [["counties"], ["waters"], []])

    def test_a_park_and_the_reserve_around_it_are_one(self):
        """The parks known for the animal first, then national parks; the two Pench of two states stay two."""
        self.assertEqual(self.got["parks"], [4, 3, 5, 8, 2, 6])

    def test_the_answers_of_the_quiz(self):
        """A mine is named with its state, and the way from the guess to the place is given."""
        m = self.got["mineCheck"]
        self.assertEqual((m["nameless"], m["nearest"], m["three"]), ([], True, 3))
        self.assertEqual(m["ways"], ["east", "south-east", "south", "west", "north", "north-east"])
        self.assertEqual(m["articles"], ["a", "an", "an", "a"])

    def test_compare_partners(self):
        c = self.got["compare"]
        self.assertEqual(c["twice"], ["c:1"])  # a link that names a place twice says so
        self.assertEqual(c["beside"], ["Mohali", "Panchkula"])
        self.assertEqual(c["next"], [True, True, -1])

    def test_the_quiz_of_the_day_is_the_same_for_everybody(self):
        first, again, tomorrow = self.got["daily"]
        self.assertEqual(first, again)
        self.assertNotEqual(first, tomorrow)
        self.assertEqual(len(set(first)), 10)

    def test_map_to_print(self):
        p = self.got["print"]
        self.assertEqual((p["closed"], p["onLand"], p["noNaN"]), (True, True, True))
        self.assertEqual(p["names"], len({o for o in json.loads((WEB / "data" / "world.json").read_text())["owner"] if o >= 0}))

    def test_a_state_to_print(self):
        """Its districts are numbered 1, 2, 3 ...; the big rivers in it too, on its own land."""
        p = self.got["statePage"]
        self.assertEqual(p["districts"], p["all"])
        self.assertTrue(p["numbered"] and p["onLand"] and p["apart"])
        self.assertLess(p["delhi"], 70)  # km: the page is as large as Delhi is, not as its hexes are
        self.assertIn("Luni", p["rivers"])
        self.assertGreater(p["printable"], 25)

    def test_compare(self):
        c = self.got["compare"]
        # The kind of the other places first, where a name is both a city's and a district's.
        self.assertEqual(c["find"], [["city", "district", "other"], ["district", "city", "other"], ["city", "district", "other"]])
        self.assertEqual(c["none"], [])
        # No bar for a missing figure, for a state's GSDP shared out to a city, or for a figure with nothing to compare it to.
        self.assertEqual(c["bars"], [[0.5, 1, None, 0.25], [0.5, 1], [None, None], [0.25, None, 1], [None, None]])
        self.assertEqual(c["refs"], ["a", "b", "c", "d"])
        head, row, end = c["csv"].split("\r\n")
        self.assertEqual(head, "\ufeffGroup,Figure,Unit,Delhi,Delhi: year,Delhi: estimate,Pune,Pune: year,Pune: estimate,Source")
        self.assertEqual((row, end), ('People,"Growth, total",%,0,2011,,,,,Census', ""))

        # A district beside a state keeps every row, None where one of them has no figure (and 0 stays 0).
        self.assertEqual(c["rows"], [["st_share", 0, 0.2], ["crop_rice", 0.1, 0.3], ["gdp", None, 5]])
        added = c["added"]["values"]
        self.assertAlmostEqual(added["crop_rice"], 0.2)  # weighted by the hectares
        self.assertAlmostEqual(added["decadal_growth"], 310 / 300 - 1)
        self.assertIsNone(added["crop_wheat"])
        self.assertEqual((added["crops_area"], c["added"]["cropYears"]), (40, "2019-20 – 2022-23"))
        self.assertEqual(c["start"], [["d:1", "d:2"], ["c:1", "c:3"], ["s:1"], []])

    def test_a_short_citation(self):
        self.assertEqual(self.got["short"], "Pune (Bharatvarsh, 2026), u")
        # With its data: whose and of which year; the tables of one census are named once.
        self.assertEqual(self.got["shortData"], "Literacy, of people (data: Census of India 2011; MPI Progress Review 2023 (NFHS-5, 2019–21) and 1 more; map: Bharatvarsh, 2026), u")

    def test_the_sources_of_a_card(self):
        for card in ("state", "district", "city"):
            with self.subTest(card):
                self.assertLessEqual({"census2011_pca", "population_projections", "census2011_b04"}, set(self.got["cited"][card]))
        self.assertEqual(self.got["cited"]["empty"], ["census2011_pca"])
        self.assertEqual(self.got["notASource"], [])

    def test_names_and_facts_written_by_hand(self):
        self.assertEqual(self.got["easyMissing"], [])
        self.assertEqual(self.got["animals"], {"noFacts": [], "bad": []})
        self.assertEqual(self.got["when"], ["triangle", "buddha", "konkan", "jyotirlingas"])
        self.assertEqual(self.got["whenBad"], [])

    def test_hindi(self):
        self.assertEqual(self.got["strange"], [])  # a name spelled unlike the map's would never be used
        self.assertEqual(self.got["statesWithout"], [])
        self.assertEqual(self.got["untranslated"], [])
        self.assertEqual(self.got["repeat"], [])  # translating a translation again would never end
        self.assertEqual(self.got["hindi"], ["साझा करें", "केरलम", "≈ केरलम", "केरलम, पंजाब", None, None, None])

    def test_landmarks(self):
        lm = self.got["landmarks"]
        self.assertTrue(lm["drawn"])
        self.assertEqual(lm["depth"], 0)
        self.assertEqual(len(lm["cities"]), 13)  # every city named in landmarks.js is a city of the map
        self.assertEqual(lm["used"], lm["all"])
        self.assertIsNone(lm["spill"])


if __name__ == "__main__":
    unittest.main()
