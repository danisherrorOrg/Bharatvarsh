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

    def test_the_district_is_the_places_own(self):  # not that of the 32 km hex it lies on
        self.assertEqual(self.got["districts"], ["South East", "Raigarh", "Idukki"])

    def test_names_and_codes(self):
        self.assertEqual(self.got["taj"], [{"kind": "tomb", "sub": "Tomb · <UP>", "layer": "heritage", "toggle": "heritage"}])
        self.assertEqual(self.got["delhi"], "Indira Gandhi International Airport")
        self.assertEqual(self.got["station"], "New Delhi (NDLS)")

    def test_picking_goes_there_and_opens_the_card(self):
        self.assertEqual(self.got["calls"], [
            ["toggle", "heritage", True], ["fly", 4], ["card", "heritage", "Q9141"],
            ["toggle", "waters", True], ["fit"], ["card", "lakes", "river:Ganga"],
            ["animal", "tiger"],
            ["resources", True], ["fly", 4], ["card", "resources", "202"]])

    def test_labels(self):
        lab = self.got["labels"]
        self.assertEqual(lab["important"], ["BIG"])  # the less important name gives way
        self.assertEqual(lab["apart"], ["one", "two"])
        self.assertEqual(lab["twice"], ["Jaipur"])  # one place, one name
        self.assertEqual(lab["river"], ["Ganga", "Ganga"])
        self.assertEqual(lab["banner"], [])  # neither under a city's banner nor its name again
        self.assertEqual(self.got["weight"], [0, 9.9, 9.9])

    def test_what_the_search_box_finds(self):
        first = {
            # in Hindi: a town, a river, a crop inside a group, an everyday word, lenses, a place with its kind, a kind of thing
            "विदिशा": "city:Vidisha", "बेतवा": "river:Betwa", "सोयाबीन": "lens:Oilseeds", "बारिश": "lens:Rainfall", "गेहूँ": "lens:Wheat",
            "सूखा": "lens:Rainfall", "वर्षा": "lens:Rainfall", "बेतवा नदी": "river:Betwa", "ताजमहल": "tomb:Taj Mahal", "झरना": "waterfall:Elephant Falls",
            # a district with its word, an everyday word, regions, topics, old names, and words that no single thing has
            "गया जिला": "district:Gaya", "कुपोषण": "lens:Stunting", "थार": "region:Thar Desert", "siachen": "region:Siachen Glacier", "baga beach": "region:Baga Beach",
            "ganges": "river:Ganga", "cauvery": "river:Kaveri", "gdp": "topic:GDP and income", "unesco": "topic:World Heritage Sites", "bharat": "topic:India",
            "kerala": "state:Keralam", "gurgaon": "city:Gurugram", "literacy rate bihar": "lens:Literacy", "train from delhi to agra": "state:Delhi",
            # other names, and the better-known thing first
            "golden temple": "gurdwara:Harmandir Sahib", "vijayanagara": "monument:Hampi", "devagiri": "fort:Daulatabad Fort", "sohra": "town:Cherrapunji",
            "mahabaleshwar": "town:Mahabaleshwar", "omkareshwar": "temple:Omkareshwar Temple", "elephant": "animal:Asian elephant",
            "waterfall": "waterfall:Elephant Falls", "delhi": "state:Delhi", "hydrabad": "city:Hyderabad", "taj mahal agra": "tomb:Taj Mahal",
        }
        got = json.loads(subprocess.run(["node", str(SCRIPT.with_name("search_box_cases.mjs")), *first], capture_output=True, text=True, check=True).stdout)
        self.assertEqual({q: r[0] if r else None for q, r in got.items()}, first)


if __name__ == "__main__":
    unittest.main()
