"""What the second group of simulated visitors asked for: sights of a city, the mystery of the day, words for touch screens and screen readers, and
the rivers of the lesson on the printed map (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).parent.parent
SCRIPT = Path(__file__).parent / "js" / "visitors2_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class Visitors2Js(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        run = subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True)
        assert run.returncode == 0, run.stderr
        cls.got = json.loads(run.stdout)

    def test_a_city_shows_its_best_known_sights(self):
        self.assertLessEqual({"Charminar", "Golconda Fort"}, set(self.got["hyderabad"]))
        self.assertLessEqual({"Shaniwar Wada", "Sinhagad"}, set(self.got["pune"]))
        self.assertIn("Red Fort", self.got["delhi"])
        for sights in (self.got["hyderabad"], self.got["pune"], self.got["delhi"]):
            self.assertTrue(4 <= len(sights) <= 6)

    def test_the_mystery_of_today(self):
        self.assertTrue(self.got["solved"]["won"] and "2 of 6" in self.got["solved"]["text"])
        self.assertEqual(self.got["begun"]["text"], "1 of 6 guesses")
        self.assertEqual([self.got["old"]["over"], self.got["old"]["text"], self.got["broken"]], [False, "", ""])

    def test_words_for_a_touch_screen(self):
        self.assertEqual(self.got["tap"], "Tap a bar; tap to keep it. Clicks")
        self.assertEqual(self.got["tapHi"], "पट्टी पर उंगली रखें; छुएं।")

    def test_an_arrow_has_words(self):
        self.assertIn('<span aria-hidden="true">▲</span><span class="sr-only">higher than</span> <span>India 73%</span>', self.got["row"])

    def test_the_rivers_of_the_lesson_come_first(self):
        self.assertEqual(self.got["lessonUnknown"], ["Siang"])  # the map has no line of this name: the lesson writes it
        self.assertEqual(self.got["firstRivers"], self.got["lessonRivers"])
        self.assertGreater(self.got["more"], len(self.got["lessonRivers"]))
        self.assertTrue(self.got["canals"])

    def test_it_is_not_called_a_strategy_game(self):
        for name in ("index.html", "manifest.webmanifest", "js/main.js", "js/app/welcome.js"):
            self.assertFalse("strategy" in (ROOT / "web" / name).read_text(encoding="utf-8"), name)


if __name__ == "__main__":
    unittest.main()
