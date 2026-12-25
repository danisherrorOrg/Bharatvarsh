"""web/js/ext/waters/course.js: the way of the boat down a river and the cities it stops at (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "river_sail_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class RiverSail(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.got = json.loads(subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True, check=True).stdout)

    def test_pieces_become_one_course(self):
        self.assertEqual(self.got["joined"][:2], [0, 0])
        self.assertEqual(self.got["joined"][-2:], [300, 0])  # over the gap of 30 km, not over the one of 200
        self.assertEqual(self.got["length"], 300)
        self.assertEqual(self.got["cut"], [100, 230])  # only the points inside the country
        self.assertIsNone(self.got["short"])

    def test_places_on_it(self):
        self.assertEqual(self.got["at"], [150, 0, 1, 0])
        self.assertEqual(self.got["beyond"], [300, 0])
        self.assertEqual(self.got["stretch"], [[50, 0], [100, 0], [150, 0]])
        self.assertEqual(self.got["none"], [])

    def test_stops(self):
        self.assertEqual(self.got["along"], [[150, 3]])
        self.assertEqual(self.got["stops"], [["Town", True, []], ["Big", False, ["Beside"]]])
        self.assertEqual(self.got["stay"], [3200, 9000])

    def test_the_rivers_of_the_list(self):
        real = self.got["real"]
        for name, r in real.items():
            with self.subTest(name):
                self.assertTrue(r["ordered"] and r["ends"] and r["stops"])
                self.assertLessEqual(r["jump"], 60)
                self.assertTrue(16 <= r["seconds"] <= 80)
        ganga = [s for s in real["Ganga"]["stops"] if s in ("Haridwar", "Kanpur", "Prayagraj", "Varanasi", "Patna", "Kolkata")]
        self.assertEqual(ganga, ["Haridwar", "Kanpur", "Prayagraj", "Varanasi", "Patna", "Kolkata"])
        yamuna = [s for s in real["Yamuna"]["stops"] if s in ("Delhi", "Mathura", "Agra", "Prayagraj")]
        self.assertEqual(yamuna, ["Delhi", "Mathura", "Agra", "Prayagraj"])
        self.assertIn("Leh", real["Indus"]["stops"])
        self.assertIn("Guwahati", real["Brahmaputra"]["stops"])


if __name__ == "__main__":
    unittest.main()
