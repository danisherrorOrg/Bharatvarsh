"""web/js/app/searchIndex.js over the built search.json, and the label placer web/js/render/labels.js (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "search_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class SearchJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.got = json.loads(subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True, check=True).stdout)

    def test_every_row_can_be_found(self):
        self.assertEqual(self.got["unknown"], [])
        self.assertEqual(self.got["entries"], self.got["rows"])
        self.assertTrue(self.got["weights"])

    def test_names_and_codes(self):
        self.assertEqual(self.got["taj"], [{"kind": "tomb", "sub": "Tomb · <UP>", "layer": "heritage", "toggle": "heritage"}])
        self.assertEqual(self.got["delhi"], "Indira Gandhi International Airport")
        self.assertEqual(self.got["station"], "New Delhi (NDLS)")

    def test_picking_goes_there_and_opens_the_card(self):
        self.assertEqual(self.got["calls"], [
            ["toggle", "heritage", True], ["fly", 4], ["card", "heritage", "Q9141"],
            ["toggle", "waters", True], ["fit"],
            ["animal", "tiger"],
            ["resources", True], ["fly", 4]])

    def test_labels(self):
        lab = self.got["labels"]
        self.assertEqual(lab["important"], ["BIG"])  # the less important name gives way
        self.assertEqual(lab["apart"], ["one", "two"])
        self.assertEqual(lab["twice"], ["Jaipur"])  # one place, one name
        self.assertEqual(lab["river"], ["Ganga", "Ganga"])
        self.assertEqual(lab["banner"], [])  # neither under a city's banner nor its name again
        self.assertEqual(self.got["weight"], [0, 9.9, 9.9])


if __name__ == "__main__":
    unittest.main()
