"""web/js/ext/myIndia: the places somebody has been to, and the sets they fill (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "my_india_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class MyIndiaJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        run = subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True)
        assert run.returncode == 0, run.stderr
        cls.got = json.loads(run.stdout)

    def test_marks_are_kept(self):
        g = self.got
        self.assertEqual(g["kept"], [{"k": "city:2", "n": "Two"}, {"k": "city:1", "n": "One"}])
        self.assertFalse(g["removed"])  # nothing is left behind once the last mark is gone
        self.assertEqual(g["blocked"], [1, False])
        self.assertEqual(g["broken"], [[], [], [], [{"k": "a:1", "n": "1"}]])

    def test_sets(self):
        g = self.got
        self.assertEqual({k: g["sizes"][k] for k in ("states", "capitals", "char_dham", "jyotirlinga", "heritage")},
                         {"states": 36, "capitals": 34, "char_dham": 4, "jyotirlinga": 12, "heritage": 45})
        self.assertGreaterEqual(g["sizes"]["tigers"], 35)
        self.assertGreaterEqual(g["sizes"]["hills"], 40)
        self.assertEqual((g["noState"], g["noPlace"], g["twice"], g["tigers"]), ([], [], [], 0))
        self.assertEqual(g["waiting"], ["char_dham", "jyotirlinga", "heritage", "tigers", "hills"])
        self.assertEqual(g["chandigarh"], [["CH", 3]])

    def test_what_one_mark_counts_for(self):
        c = self.got["counts"]
        self.assertEqual(c["amber"], ["states/Rajasthan", "heritage/Hill Forts of Rajasthan"])
        self.assertEqual(c["taj"], ["states/Uttar Pradesh", "heritage/Taj Mahal"])
        self.assertEqual(c["fatehpur"], ["states/Uttar Pradesh", "heritage/Fatehpur Sikri"])
        self.assertEqual(c["delhiJantar"], ["states/Delhi"])  # the World Heritage Site is Jaipur's
        self.assertEqual(c["kedarnath"], ["states/Uttarakhand", "jyotirlinga/Kedarnath Temple"])
        self.assertEqual(c["delhi"], ["states/Delhi", "cities/Delhi", "capitals/New Delhi"])
        self.assertEqual(c["newDelhi"], c["delhi"])
        self.assertEqual(c["shimla"], ["states/Himachal Pradesh", "cities/Shimla", "capitals/Shimla", "hills/Shimla"])
        self.assertEqual(c["vijayawada"], ["states/Andhra Pradesh", "cities/Vijayawada"])  # not Amaravati
        self.assertEqual(c["kaziranga"], ["states/Assam", "heritage/Kaziranga National Park", "tigers/Kaziranga"])
        self.assertEqual((c["river"], c["state"]), ([], ["states/Goa"]))
        self.assertEqual(self.got["twins"], 0)

    def test_parts_of_world_heritage_sites_are_on_the_map(self):
        self.assertEqual(self.got["parts"], [])
        self.assertEqual(self.got["orphans"], ["Jantar Mantar", "Sarkhej Roza"])  # Delhi's, and one outside Ahmedabad's walls

    def test_state_borders_close_in_the_picture(self):
        self.assertEqual(self.got["open"], [])


if __name__ == "__main__":
    unittest.main()
