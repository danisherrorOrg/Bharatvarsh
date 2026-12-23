"""Today's names of renamed states and districts, the full lengths of rivers, and names nobody here can read."""

import json
import unittest

from pipeline.build import official_names, river_lengths, waters
from pipeline.core.paths import WEB_DATA


def load(name):
    return json.loads((WEB_DATA / name).read_text())


class OfficialNames(unittest.TestCase):
    def test_helpers(self):
        self.assertEqual(official_names.district_name("UP", "Allahabad"), "Prayagraj")
        self.assertEqual(official_names.district_name("IN-MH", "Aurangabad"), "Chhatrapati Sambhajinagar")
        self.assertEqual(official_names.district_name("IN-BR", "Aurangabad"), "Aurangabad")  # Bihar's keeps its name
        self.assertEqual(official_names.district_name("IN-CT", "Bijapur"), "Bijapur")
        self.assertEqual(official_names.state_name("IN-KL", "Kerala"), "Keralam")

    def test_the_data_has_them(self):
        world, counties = load("world.json"), load("counties.json")
        names = {(c["state"], c["name"]) for c in world["counties"]}
        self.assertEqual([k for k in official_names.DISTRICTS if k in names and k[1] != "Warangal"], [])
        self.assertEqual([(s, n) for (s, _), (n, _) in official_names.DISTRICTS.items() if (s, n) not in names], [])
        self.assertEqual([r[1] for r in counties["rows"]], [c["name"] for c in world["counties"]])
        self.assertEqual(len(names), len(world["counties"]))
        self.assertEqual([s["name"] for s in load("states.json")], [s["name"] for s in world["states"]])


class Rivers(unittest.TestCase):
    def test_only_the_pieces_near_the_longest_are_the_river(self):
        near, far = [0, 0, 100, 0], [0, 9000, 100, 0]  # unit 1 km
        rivers = [{"name": "A", "length_km": 100, "parts": [near]}, {"name": "A", "length_km": 50, "parts": [[200, 0, 50, 0]]},
                  {"name": "A", "length_km": 60, "parts": [far]}, {"name": "B", "length_km": 9, "parts": [near]}]
        river_lengths.add_full_lengths(rivers, 1, {"A": 300, "nowhere": 5})
        self.assertEqual([r.get("full_km") for r in rivers], [300, 300, None, None])

    def test_every_listed_river_is_on_the_map_and_one_row_of_the_search(self):
        full = {r["name"]: r["full_km"] for r in load("waters.json")["rivers"] if r.get("full_km")}
        self.assertEqual(full, river_lengths.read_lengths())
        index = load("search.json")
        size = index["columns"].index("size")
        rows = [r for r in index["rows"] if r[0] == "river" and r[2] == "Tungabhadra"]
        self.assertEqual([r[size] for r in rows], [531])

    def test_names_of_waterfalls_can_be_read(self):
        self.assertEqual([waters.readable(n) for n in ("Jog Falls", "जोग", "\u0421\u0442\u0440\u0443\u044f", "\u6069\u560e")], [True, True, False, False])
        self.assertEqual([f["name"] for f in load("waters.json")["falls"] if not waters.readable(f["name"])], [])


if __name__ == "__main__":
    unittest.main()
