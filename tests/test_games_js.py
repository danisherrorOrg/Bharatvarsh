"""web/js/ext/explore/gamesModel.js (battle cards, guess the topic, guess the number, shortest round trip), over the built web/data (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "games_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class GamesJs(unittest.TestCase):
    maxDiff = None

    @classmethod
    def setUpClass(cls):
        run = subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True)
        assert run.returncode == 0, run.stderr
        cls.got = json.loads(run.stdout)

    def test_nothing_is_wrong(self):
        """Six figures on every card, four different answers to a topic, every figure on its slider, and the shortest trip is the shortest."""
        self.assertEqual(self.got["bad"], [])

    def test_battle_cards(self):
        decks = self.got["decks"]
        self.assertGreaterEqual(decks["states"], 30)
        self.assertEqual(decks["cities"], 60)
        self.assertGreater(decks["districts"], 500)
        self.assertEqual(self.got["duel"], [1, -1, 0])
        self.assertTrue(330_000 < self.got["area"] < 355_000)  # Rajasthan: 3.42 lakh km²

    def test_topics(self):
        """None on religion, caste or tribe; none twice before the others have come."""
        self.assertEqual((self.got["faith"], self.got["unknown"]), ([], []))
        self.assertEqual(self.got["topics"], 24)

    def test_points(self):
        self.assertEqual(self.got["points"][:3], [100, 70, 0])
        self.assertTrue(70 <= self.got["points"][3] <= 80)  # twice as many people

    def test_round_trip(self):
        self.assertTrue(1100 < self.got["delhiMumbai"] < 1200)
        self.assertEqual(self.got["over"], [0, 1, 12])

    def test_what_is_kept(self):
        none = {"cardsPlayed": 0, "cardsWon": 0, "topic": 0, "number": 0, "tripPlayed": 0, "tripFound": 0}
        self.assertEqual(self.got["kept"], [none, {**none, "topic": 5}])


if __name__ == "__main__":
    unittest.main()
