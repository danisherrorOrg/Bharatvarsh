"""Figures in words and in tables: ranks that say best or worst, states ranked by a crop's area, the combined rank, millions (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).parent.parent
SCRIPT = Path(__file__).parent / "js" / "figure_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class FiguresJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        run = subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True)
        assert run.returncode == 0, run.stderr
        cls.got = json.loads(run.stdout)

    def test_a_rank_says_which_end_is_the_good_one(self):
        self.assertEqual(self.got["words"], ["3rd biggest fall of 4 states and territories", "worst of 3 districts", "best of 3 districts", "2nd best of 3 districts", "", ""])

    def test_states_are_ranked_by_the_land_under_a_crop(self):
        states = self.got["states"]
        amounts = [a for _, a, _ in states]
        by_area = [n for n, a, _ in sorted(states, key=lambda s: -(s[1] or 0))]
        by_share = [n for n, _, v in sorted(states, key=lambda s: -s[2])]
        self.assertEqual(by_area[0], "Uttar Pradesh")
        self.assertNotEqual(by_share[0], by_area[0])  # the share is not the amount
        self.assertAlmostEqual(max(amounts), self.got["paddy"], delta=self.got["paddy"] * 0.001)
        for name in by_area[:5]:
            self.assertIn(name, self.got["top"])

    def test_the_csv_has_both_ranks_and_both_forms_of_a_share(self):
        head = self.got["csv"][0]
        for part in ("%", "share 0 to 1", "India", "hectares"):
            self.assertIn(part, head)

    def test_the_search_box_knows_what_there_is(self):
        for q in ("hospital", "hospitals", "doctor"):
            self.assertEqual(self.got["hints"][q], [True, False], q)
        for q in ("wasting", "underweight"):
            self.assertIn(True, self.got["hints"][q], q)

    def test_the_combined_rank(self):
        self.assertEqual(self.got["strength"][0], "Gurugram")
        self.assertEqual(self.got["strengthNone"], 0)  # a district without one of the three figures has no rank
        self.assertEqual(sorted(self.got["metros"]), ["Ahmedabad", "Bengaluru", "Chennai", "Delhi", "Hyderabad", "Kolkata", "Mumbai", "Pune"])
        self.assertEqual(self.got["setup"][0]["value"], "the 8 biggest metros")  # it survives in a link
        self.assertEqual(self.got["business"], 3)

    def test_two_measures_say_when_one_is_the_states(self):
        self.assertEqual(self.got["note"], [False, True, True])

    def test_millions_only_when_asked_for(self):
        self.assertEqual(self.got["millions"], ["3.3 cr", "33,00,000", "33 million", "3,300,000", "1.2 billion", True, True])

    def test_one_recent_count_of_people_on_a_card(self):
        facts = (ROOT / "web/js/ui/facts.js").read_text(encoding="utf-8")
        self.assertNotIn('["population_2025"', facts)
        self.assertIn('["population_2026"', facts)


if __name__ == "__main__":
    unittest.main()
