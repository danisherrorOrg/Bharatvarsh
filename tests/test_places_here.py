"""What to see, rivers, wetlands, passes and peoples on the state and district cards (web/js/ui/placesHere.js; needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "places_here_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class PlacesHereJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        run = subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True)
        assert run.returncode == 0, run.stderr
        cls.got = json.loads(run.stdout)

    def test_what_to_see_in_a_state(self):
        visit = {g: (total, names) for g, total, names in self.got["visit"]}
        self.assertEqual(visit["Famous sights"][1], ["The Old Fort, Town", "Small Temple"])  # one place, named once; none of Bihar's
        self.assertEqual(visit["Hill stations"][1], ["Hill"])
        self.assertEqual(visit["Biggest station and airport"][1], ["Big"])
        self.assertNotIn("Beaches", visit)
        self.assertEqual(self.got["islands"], [["Beaches", 1, ["Sand"]]])  # an "and" inside a state's name

    def test_land_and_peoples(self):
        self.assertEqual(self.got["land"], [["Ramsar wetlands", 1, ["Beel"]], ["Passes", 1, ["Low La"]], ["Peoples", 2, ["Bodo", "Naga"]]])

    def test_famous_first_and_the_whole_list_at_hand(self):
        self.assertEqual(self.got["famous"], [["Passes", 3, ["Rohtang Pass", "Haldighati", "High La"]]])
        self.assertEqual(self.got["hills"][0], ["Hill stations", 3, ["Shimla", "Mussoorie", "Hill"]])
        self.assertEqual(self.got["all"], [[8, 11, True]])

    def test_rivers_by_their_length_in_the_hexes(self):
        self.assertEqual(self.got["rivers"], [{"id": "river:Luni:2", "name": "Luni", "km": 45}])  # both pieces; opens the longer
        self.assertEqual(self.got["one"], [{"id": "river:Luni:2", "name": "Luni", "km": 10}])
        self.assertEqual(self.got["none"], [])


if __name__ == "__main__":
    unittest.main()
