"""web/js/ext/raindrop/: where a drop of rain goes, in the browser's model (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "raindrop_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class RaindropModel(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.got = json.loads(subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True, check=True).stdout)

    def test_a_small_land(self):
        s = self.got["small"]
        self.assertEqual((s["pts"][:2], s["pts"][-2:]), ([0.5, 1], [40, 6]))  # from where it fell to the mouth of the second river
        self.assertEqual((s["legs"], s["end"]), (["Brook", "Stream"], {"kind": "sea", "name": "Arabian Sea"}))
        self.assertEqual(self.got["dry"]["kind"], "sand")
        self.assertEqual(self.got["abroad"], {"kind": "out", "name": "PK"})
        self.assertIsNone(self.got["outside"])

    def test_lines_and_names(self):
        self.assertGreater(self.got["smooth"], 3)
        self.assertEqual(self.got["same"], [[0, 0], [4, 0]])
        self.assertEqual(self.got["tidy"], [["A", 0, 90], ["Sutlej", 90, 300]])

    def test_the_places_of_the_list(self):
        ends = [(s["rivers"][-1] if s["rivers"] else None, *s["end"]) for s in self.got["spots"]]
        self.assertEqual(ends, [
            ("Narmada", "sea", "Arabian Sea"), ("Hooghly", "sea", "Bay of Bengal"), ("Mahanadi", "sea", "Bay of Bengal"),  # one hill, three ways
            ("Krishna", "sea", "Bay of Bengal"), ("Hooghly", "sea", "Bay of Bengal"), ("Indus", "out", "PK"), ("Luni", "rann", None), (None, "sand", None)])
        self.assertIn("Son", self.got["spots"][1]["rivers"])

    def test_cities(self):
        got = self.got["cities"]
        self.assertEqual(got["Bhopal"]["rivers"], ["Betwa", "Yamuna", "Ganga", "Hooghly"])
        self.assertIn("Betwa>Yamuna", got["Bhopal"]["stops"])
        self.assertIn("Krishna", got["Pune"]["rivers"])
        self.assertIn("Godavari", got["Nagpur"]["rivers"])
        self.assertEqual(got["Srinagar"]["rivers"], ["Jhelum"])
        self.assertEqual(got["Guwahati"]["end"], ["out", "BD"])
        self.assertEqual(got["Kochi"]["end"], ["sea", "Arabian Sea"])
        self.assertEqual(got["Bikaner"]["end"], ["sand", None])
        for name, g in [*got.items(), *enumerate(self.got["spots"])]:
            with self.subTest(name):
                self.assertTrue(g["ordered"] and g["says"])
                self.assertLessEqual(g["wet"], g["km"] + 1)


if __name__ == "__main__":
    unittest.main()
