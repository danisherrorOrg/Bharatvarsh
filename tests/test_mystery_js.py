"""web/js/ext/explore/mysteryModel.js (the mystery district of the day), over the built web/data (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "mystery_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class MysteryJs(unittest.TestCase):
    maxDiff = None

    @classmethod
    def setUpClass(cls):
        run = subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True)
        assert run.returncode == 0, run.stderr
        cls.got = json.loads(run.stdout)

    def test_the_district_of_a_day(self):
        """The same for everybody, and none twice before every district has had its day."""
        self.assertGreater(self.got["pool"], 500)
        self.assertEqual(self.got["different"], self.got["pool"])
        self.assertTrue(self.got["same"] and self.got["later"])

    def test_clues(self):
        """Five for every district; only the last one tells its state and first letter, and none its name."""
        self.assertEqual(self.got["bad"], [])
        self.assertEqual(self.got["tells"], [True, True, False, True])

    def test_guesses(self):
        self.assertEqual(self.got["far"], [False, True, True])  # Kollam to Jaipur: about 2,000 km to the north
        self.assertTrue(60 <= self.got["near"] <= 150)
        self.assertEqual(self.got["hit"], [True, 0])
        self.assertEqual(self.got["tiny"], [])  # a district without a hex of its own can be guessed, too
        self.assertGreater(self.got["guessable"], 730)

    def test_names(self):
        f = self.got["find"]
        self.assertEqual((f["jaipr"][0], f["jaipur"][0], f["pune"]), ("Jaipur, Rajasthan", "Jaipur, Rajasthan", ["Pune, Maharashtra"]))
        self.assertEqual(f["bilaspur"], ["Bilaspur, Chhattisgarh", "Bilaspur, Himachal Pradesh"])
        self.assertEqual(f["allahabad"][0], "Prayagraj, Uttar Pradesh")
        self.assertEqual((f["zzzz"], f[""]), ([], []))

    def test_sharing_tells_nothing(self):
        self.assertEqual(self.got["text"], "Bharatvarsh mystery district #2 · 3/6\n🟫🟨🟩\nhttps://x/#mystery=today")
        self.assertEqual(self.got["lost"], "Bharatvarsh mystery district #1 · X/6")

    def test_what_is_kept(self):
        new = {"day": "2027-01-02", "codes": [], "gaveUp": False}
        self.assertEqual(self.got["kept"], [new, new, {"day": "2027-01-02", "codes": ["a"], "gaveUp": True}])


if __name__ == "__main__":
    unittest.main()
