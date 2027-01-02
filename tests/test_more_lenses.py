"""The lenses of issue 25: the builder's sums, the built file, and web/js/moreLenses.js (needs Node)."""

import csv
import json
import shutil
import subprocess
import unittest
from pathlib import Path

from pipeline.build import more_lenses
from pipeline.core.paths import MANUAL, WEB


def houses(**of):
    """A 2011 district in the houses table: {figure: (rural, urban)}."""
    base = dict.fromkeys(more_lenses.CHECKED, (0.5, 0.5)) | of
    return {"rural": {k: v[0] for k, v in base.items()}, "urban": {k: v[1] for k, v in base.items()}, "total": {k: 0.123 for k in base}}


class Houses(unittest.TestCase):
    row = {"method": "estimate", "urban": 0.25, **dict.fromkeys(more_lenses.CHECKED, 0.5)}

    def test_an_unchanged_district_has_the_census_figure(self):
        got = more_lenses.houses_of({**self.row, "method": "exact", "census_2011": "001"}, {"001": houses(rented=(0.1, 0.5))}, ("rented",))
        self.assertEqual(got, {"rented": 0.123})

    def test_a_part_keeps_the_rural_and_urban_rates(self):
        got = more_lenses.houses_of({**self.row, "census_2011": "001"}, {"001": houses(rented=(0.1, 0.5))}, ("rented",))
        self.assertEqual(got, {"rented": 0.2})

    def test_two_parents_are_weighed_by_the_known_figures(self):
        census = {"001": houses(rented=(0.1, 0.1), latrine=(1.0, 1.0)), "002": houses(rented=(0.5, 0.5), latrine=(0.0, 0.0))}
        got = more_lenses.houses_of({**self.row, "latrine": 0.75, "census_2011": "001;002"}, census, ("rented",))
        self.assertEqual(got, {"rented": 0.2})  # three quarters of it came from the first

    def test_where_the_census_could_not_count(self):
        self.assertEqual(more_lenses.houses_of({"method": None}, {}, ("rented",)), {"rented": None})

    def test_night_light_of_a_new_district(self):
        light = {"001": {"light": 1.0}, "002": {"light": 3.0}}
        self.assertEqual(more_lenses.lights_of({"method": "estimate", "census_2011": "001;002"}, light), [1.0, 3.0])
        self.assertEqual(more_lenses.lights_of({"method": None, "census_2011": None}, light), [])


class BuiltFile(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.doc = json.loads((WEB / "data" / "more_lenses.json").read_text())
        counties = json.loads((WEB / "data" / "counties.json").read_text())
        at = [counties["columns"].index(k) for k in ("state", "name")]
        cls.rows = {tuple(c[i] for i in at): dict(zip(cls.doc["columns"], r)) for c, r in zip(counties["rows"], cls.doc["rows"])}
        cls.states = {lens["id"]: lens["states"] for lens in cls.doc["lenses"] if "states" in lens}

    def test_tourists(self):
        self.assertEqual((self.states["indian_visits"]["UP"], self.states["foreign_visits"]["MH"]), (646_810_000, 3_705_000))

    def test_places_without_a_figure(self):
        none = lambda k: {s for (s, _), r in self.rows.items() if r[k] is None}  # noqa: E731
        self.assertEqual(none("women_school10"), {"MN", "LA", "JK"})  # the last two: Gilgit-Baltistan and PoK
        self.assertEqual(none("rented"), {"LA", "JK"})
        self.assertIsNone(self.states["women_paid"]["MN"])
        self.assertIsNone(self.states["life_expectancy"]["GA"])
        self.assertEqual(self.states["life_expectancy"]["LA"], self.states["life_expectancy"]["JK"])

    def test_night_lights_are_where_the_towns_are(self):
        light = {k: r["night_lights"] for k, r in self.rows.items()}
        self.assertGreater(light["WB", "Kolkata"], 50)
        self.assertLess(light["AR", "Dibang Valley"], 0.5)
        self.assertEqual({s for (s, _), v in light.items() if v is None}, {"LA", "JK"})

    def test_states_are_the_tables(self):
        with open(MANUAL / "state_lenses" / "groundwater_2024.csv", encoding="utf-8", newline="") as f:
            rows = {r["name"]: r for r in csv.DictReader(f)}
        self.assertEqual(self.states["groundwater"]["PB"], float(rows["Punjab"]["stage_pct"]))
        india = rows.pop("All India")
        for k in ("extractable_bcm", "extraction_bcm"):
            self.assertAlmostEqual(sum(float(r[k]) for r in rows.values()), float(india[k]), delta=0.05)

    def test_every_lens_says_its_year_and_what_it_is_of(self):
        for lens in self.doc["lenses"]:
            self.assertRegex(lens["description"] + lens["note"], r"20\d\d", lens["id"])
            self.assertEqual("One figure for the whole state" in lens["description"], "states" in lens, lens["id"])


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class MoreLensesJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        script = Path(__file__).parent / "js" / "more_lenses_cases.mjs"
        cls.got = json.loads(subprocess.run(["node", str(script)], capture_output=True, text=True, check=True).stdout)

    def test_lenses(self):
        d = self.got
        self.assertEqual(len(d["ids"]), 20)
        self.assertEqual(d["lengths"], [d["hexes"]])
        self.assertFalse(d["sea"])
        self.assertTrue(d["land"] and d["without"] and d["twice"])
        self.assertEqual(d["groups"][d["groups"].index("knowledge") + 1], "work")
        self.assertEqual((d["kerala"], d["goa"]), ([8], [None]))

    def test_columns(self):
        self.assertTrue(self.got["columns"] and self.got["columnsKnown"])
        self.assertEqual(set(self.got["years"].values()), {"2023–24", "2019–21", "2010", "2011", "2024"})

    def test_each_has_what_the_page_needs(self):
        for k in ("noIcon", "noWords", "noSource", "noCredit", "noHindi"):
            self.assertEqual(self.got[k], [], k)

    def test_cards(self):
        says = self.got["says"]
        self.assertEqual(says["school"][1], True)
        self.assertEqual(says["deaths"], ["8 per 1,000 births", False])  # the state's figure, not the district's own
        self.assertEqual(says["life"], ["70.4 yrs", False])
        self.assertEqual(says["water"], ["150 % of a year's supply", False])
        self.assertIsNone(says["none"])
        self.assertRegex(says["size"][0], r"^\d\.\d people per home$")
        self.assertEqual(self.got["tick"], "≥ 150")
        self.assertRegex(self.got["approx"][0], "apportioned")
        self.assertIsNone(self.got["approx"][1])


if __name__ == "__main__":
    unittest.main()
