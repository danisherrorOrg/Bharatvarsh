"""The faults of the second round of test users stay fixed: broken links, the Explorer's link, names, sources, rivers and the census counts."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

from pipeline.core.paths import WEB

NODE = shutil.which("node")

# People counted on 1 March 2011, as the census publishes them (table A-1 and the District Census Handbooks).
COUNTED = {("North Twenty Four Parganas", "WB"): 10_009_781, ("South Twenty Four Parganas", "WB"): 8_161_961, ("Kota", "RJ"): 1_951_014,
           ("Patna", "BR"): 5_838_465, ("Bangalore Rural", "KA"): 990_923, ("East Jaintia Hills", "ML"): 122_939,
           ("West Jaintia Hills", "ML"): 272_185, ("Dibang Valley", "AR"): 8_004}


class CensusCounts(unittest.TestCase):
    def test_districts_have_the_published_count(self):
        d = json.loads((WEB / "data" / "counties.json").read_text())
        rows = [dict(zip(d["columns"], r)) for r in d["rows"]]
        by = {(r["name"], r["state"]): r for r in rows}
        for key, n in COUNTED.items():
            with self.subTest(key):
                self.assertEqual(by[key]["population"], n)
                self.assertIn(by[key]["people_match"], ("census", "counted"))
        self.assertEqual(sum(r["population"] or 0 for r in rows), 1_210_854_977)

    def test_the_states_have_their_own_survey_figures(self):
        kerala = next(s for s in json.loads((WEB / "data" / "states.json").read_text()) if s["abbr"] == "KL")
        self.assertEqual(kerala["stunting"], 0.234)  # the state's fact sheet, not the mean of its districts


@unittest.skipUnless(NODE, "node is not installed")
class Retest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        out = subprocess.run([NODE, str(Path(__file__).parent / "js" / "retest_cases.mjs")], capture_output=True, text=True)
        assert out.returncode == 0, out.stderr
        cls.got = json.loads(out.stdout)

    def test_a_broken_view_in_a_link_stays_on_the_map(self):
        self.assertEqual(self.got["views"], [True] * 5)

    def test_the_explorer_link_gives_the_same_table_back(self):
        self.assertNotIn(" ", self.got["link"])
        self.assertEqual(self.got["back"], self.got["setup"])
        nonsense, empty, unknown = self.got["odd"]
        self.assertIsNone(nonsense)
        self.assertIsNone(empty)
        self.assertEqual((unknown["cols"], unknown["filters"], unknown["sort"]), (["population"], [], None))

    def test_other_names(self):
        a = self.got["alias"]
        for text, name in zip(a, ("Prayagraj", "Ballari", "Gurugram", "Bengaluru", "बनारस")):
            self.assertIn(name, text)
        self.assertEqual(a[5], "")

    def test_a_card_cites_the_source_of_its_place(self):
        self.assertEqual(self.got["sources"], [["osm_rivers"], ["steel_plants"], ["wikidata_heritage"], []])

    def test_a_river_is_not_joined_to_a_far_namesake(self):
        self.assertGreater(self.got["rivers"], 20)
        self.assertEqual(self.got["far"], [])
        self.assertGreater(self.got["kaveriNamesakes"], 1)
        self.assertGreater(self.got["kaveriNorth"], self.got["h"] / 2)  # in the south; the other Kaveri is near Gujarat


if __name__ == "__main__":
    unittest.main()
