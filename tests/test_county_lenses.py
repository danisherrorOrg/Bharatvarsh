"""District lenses for India (lenses.py, health.py, census_districts.carry_a02) and the US disasters builder, which
stays until Phase 6 of TODO.md replaces it (OpenFEMA, NOAA)."""

import json
import tempfile
import unittest
from pathlib import Path

from pipeline.build import census_districts, counties, disasters, health, lenses
from pipeline.sources import noaa_billion, openfema


class SpreadTest(unittest.TestCase):
    """District values onto hexes: people by sample share, rates by population-weighted mean."""

    world = {"county_samples": [[0, 0, 0, 0, 1, 1, 1], [1, 1, 1, 1, 1, 1, 1], [-1] * 7, []]}

    def test_people_are_counted_once(self):
        people, weights = lenses.spread_population(self.world, [700, 1100, 50], [0, 1, 2])
        self.assertAlmostEqual(people[0], 700 + 1100 * 3 / 10)
        self.assertAlmostEqual(people[1], 1100 * 7 / 10)
        self.assertAlmostEqual(people[2], 50)  # district 2 is hit by no sample: placed whole on its cell
        self.assertAlmostEqual(sum(p for p in people if p), 1850)

    def test_mean_is_weighted_and_skips_nulls(self):
        _, weights = lenses.spread_population(self.world, [700, 1100, None], [0, 1, 2])
        vals = lenses.spread_mean(weights, [0.5, 0.9, 0.1], 4)
        self.assertAlmostEqual(vals[0], (0.5 * 700 + 0.9 * 330) / 1030, places=4)
        self.assertEqual(vals[1], 0.9)
        self.assertIsNone(vals[2])  # a district with no population is no data, never 0
        self.assertIsNone(lenses.spread_mean(weights, [None, None, None], 4)[0])

    def test_largest_religion_sums_people(self):
        _, weights = lenses.spread_population(self.world, [700, 1100], [0, 1])
        shares = {rid: [0.0, 0.0] for rid in counties.RELIGION_IDS}
        shares["hindu"] = [0.9, 0.2]
        shares["muslim"] = [0.1, 0.7]
        out = lenses.largest_religion(weights, shares, [700, 1100])
        # hex 0: Hindu 630 + 66, Muslim 70 + 231 → Hindu; hex 1: Muslim
        self.assertEqual([counties.RELIGION_IDS[i] for i in out[:2]], ["hindu", "muslim"])
        self.assertIsNone(out[2])


class HazardsTest(unittest.TestCase):
    def setUp(self):
        from pipeline.core.hexgrid import HexGrid

        class Flat:  # lon/lat taken as map km, to test the geometry alone
            def __call__(self, lon, lat):
                return lon, lat

        self.grid = HexGrid(radius=10.0, cols=30, rows=30)
        self.proj = Flat()
        self.owner = [0] * self.grid.size

    def test_a_storm_counts_once_per_hex_and_only_while_strong(self):
        cx, cy = self.grid.center(15, 15)
        track = [[cx - 300, cy + 50, 40], [cx, cy + 50, 40], [cx + 300, cy + 50, 40]]  # 50 km off, twice near
        weak = [[cx - 300, cy, 20], [cx + 300, cy, 20]]
        i = self.grid.index(15, 15)
        counts = lenses.cyclone_counts(self.grid, self.proj, self.owner, [{"points": track}, {"points": weak}], 34, 100)
        self.assertEqual(counts[i], 1)
        far = self.grid.index(15, 2)
        self.assertEqual(counts[far], 0)  # a real zero on land, not null

    def test_quakes_within_radius(self):
        cx, cy = self.grid.center(10, 10)
        quakes = [{"lon": cx + 30, "lat": cy}, {"lon": cx + 150, "lat": cy}]
        counts = lenses.quake_counts(self.grid, self.proj, self.owner, quakes, 100)
        self.assertEqual(counts[self.grid.index(10, 10)], 1)


class NfhsMatchTest(unittest.TestCase):
    nfhs = [
        {"state": "IN-WB", "name": "Darjeeling", "stunting": 30.0},
        {"state": "IN-HR", "name": "Bhiwani", "stunting": 30.0},
        {"state": "IN-HR", "name": "Dadri", "stunting": 20.0},
        {"state": "IN-WB", "name": "Kolkata", "stunting": 29.6},
        {"state": "IN-UP", "name": "Muzaffarnagar", "stunting": 40.0},
    ]

    def test_kinds_of_match(self):
        districts = [{"code": c, "name": n, "state_code": s} for c, n, s in [
            ("a", "Kolkata", "IN-WB"), ("b", "Darjiling", "IN-WB"), ("c", "Bhiwani", "IN-HR"),
            ("d", "Kalimpong", "IN-WB"), ("e", "Samli", "IN-UP"), ("f", "Nowhere", "IN-UP")]]
        parents = {"e": "Muzaffarnagar", "f": None}
        m = health.match_nfhs(self.nfhs, districts, parents, ["stunting"])
        self.assertEqual((m["a"]["match"], m["a"]["values"]["stunting"]), ("district", 29.6))
        self.assertEqual(m["b"]["match"], "district")  # spelling alias
        self.assertEqual((m["c"]["match"], m["c"]["values"]["stunting"]), ("merged", 25.0))
        self.assertEqual((m["d"]["match"], m["d"]["nfhs"]), ("parent", "Darjeeling"))  # carved after the survey
        self.assertEqual((m["e"]["match"], m["e"]["nfhs"]), ("parent", "Muzaffarnagar"))  # by its 2011 parent
        self.assertEqual(m["f"], {"values": {"stunting": None}, "match": None, "nfhs": None})

    def test_norm(self):
        self.assertEqual(health.norm("Warangal (U)"), "warangalu")
        self.assertEqual(health.norm("Dadra & Nagar Haveli"), "dadraandnagarhaveli")


class CarryA02Test(unittest.TestCase):
    a02 = {"001": {"p2001": 800, "p2011": 1000}, "002": {"p2001": 500, "p2011": 500}}
    pca = {"001": {"total": {"TOT_P": 1000}, "rural": {"TOT_P": 600}, "urban": {"TOT_P": 400}},
           "002": {"total": {"TOT_P": 500}, "rural": {"TOT_P": 500}, "urban": {"TOT_P": 0}}}

    def test_part_keeps_parent_growth(self):
        part = census_districts.carry_a02(self.a02, self.pca, {"001": {"rural": 0.5, "urban": 0.25}}, None)
        # 0.5 × 600 + 0.25 × 400 = 400 of the 1000 people of 2011: 40% of both counts
        self.assertEqual(part, {"p2001": 320, "p2011": 400})

    def test_exact_and_missing(self):
        self.assertEqual(census_districts.carry_a02(self.a02, self.pca, {}, "002"), {"p2001": 500, "p2011": 500})
        self.assertIsNone(census_districts.carry_a02(self.a02, self.pca, {"009": {"rural": 1, "urban": 1}}, None))


class DeclarationsTest(unittest.TestCase):
    fema = {
        "disasters": {
            "1": {"state": "AL", "type": "Hurricane", "date": "2005-08-29", "counties": ["01001", "01003"], "statewide": False},
            "2": {"state": "AL", "type": "Tornado", "date": "2011-04-28", "counties": ["01001"], "statewide": True},
            "3": {"state": "CT", "type": "Snowstorm", "date": "2013-02-08", "counties": ["09001"], "statewide": False},
            "4": {"state": "AK", "type": "Earthquake", "date": "2018-11-30", "counties": ["02020"], "statewide": False},
        },
        "ct_crosswalk": {"09001": ["09120", "09190"]},
    }

    def test_counts_types_and_last_date(self):
        per = disasters.county_declarations(self.fema, ["01001", "01003", "09120", "09190", "09110"])
        self.assertEqual(per["01001"]["total"], 2)
        self.assertEqual(per["01001"]["hurricane"], 1)
        self.assertEqual(per["01001"]["severe_storm"], 1)  # Tornado → severe storms & tornadoes
        self.assertEqual(per["01001"]["last_date"], "2011-04-28")
        self.assertEqual(per["01003"]["total"], 1)
        for g in ("09120", "09190"):  # old Fairfield County → the planning regions overlapping it
            self.assertEqual(per[g]["winter"], 1)
        self.assertEqual(per["09110"]["total"], 0)
        self.assertIsNone(per["09110"]["last_date"])
        for rec in per.values():
            self.assertEqual(sum(rec[t] for t in disasters.TYPE_IDS), rec["total"])

    def test_unknown_incident_type_is_other(self):
        self.assertEqual(disasters.incident_type("Volcanic Eruption"), "other")
        self.assertEqual(disasters.incident_type("Severe Ice Storm"), "winter")

    def test_page_url_filters_dr_without_biological(self):
        url = openfema.page_url(20000)
        self.assertIn("declarationType%20eq%20'DR'", url)
        self.assertIn("incidentType%20ne%20'Biological'", url)
        self.assertIn("$skip=20000", url)
        self.assertIn("$orderby=id", url)


class NoaaTest(unittest.TestCase):
    def test_title_lines_are_skipped(self):
        text = "1980-2024 Billion-Dollar Disasters Cost (in $Millions)\nstate,\"drought\"\nTX,12.5\n"
        self.assertEqual(noaa_billion._table(text, "state"), [{"state": "TX", "drought": "12.5"}])


class ChecksTest(unittest.TestCase):
    def test_missing_outputs_are_notes(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual({lv for lv, _ in disasters.check(tmp)}, {"NOTE"})
            self.assertEqual({lv for lv, _ in lenses.check(tmp)}, {"NOTE"})

    def test_lens_without_note_or_lenses_missing_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / "lenses.json").write_text(json.dumps({"vintage": "x", "groups": [], "lenses": [
                {"id": "density", "source": "census2011_pca", "values": []}]}))
            msgs = [m for lv, m in lenses.check(tmp) if lv == "FAIL"]
            self.assertTrue(any("note" in m for m in msgs), msgs)
            notes = [m for lv, m in lenses.check(tmp) if lv == "NOTE"]
            self.assertTrue(any("not built" in m for m in notes), notes)

    def doc(self):
        cols = ["geoid", "total", *disasters.TYPE_IDS, "last_date"]
        return {
            "version": 1, "vintage": {}, "sources": ["fema_declarations", "noaa_billions"],
            "fema": {"window": ["2000-01-01", "2026-01-01"], "types": disasters.FEMA_TYPES,
                     "counties": {"columns": cols, "rows": [["01001", 2, 1, 0, 0, 1, 0, 0, "2011-04-28"]]},
                     "states": {"AL": {"total": 2, "statewide": 1, "by_type": {"hurricane": 1, "severe_storm": 1}}},
                     "recent": [{"date": "2026-01-01"}, {"date": "2025-06-01"}]},
            "noaa": {"years": [1980, 2024], "final": True, "states": {"AL": {}},
                     "national": {"events": 3, "cost_usd": 1e10, "by_year": [{"year": 1980, "events": 3, "cost_usd": 1e10}]}},
        }

    def run_check(self, doc):
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / "disasters.json").write_text(json.dumps(doc))
            (Path(tmp) / "world.json").write_text(json.dumps({"counties": [{"geoid": "01001", "name": "Autauga County"}]}))
            return disasters.check(tmp)

    def test_good_file_passes(self):
        lines = self.run_check(self.doc())
        self.assertFalse([m for lv, m in lines if lv == "FAIL"], lines)

    def test_types_not_summing_to_total_fail(self):
        doc = self.doc()
        doc["fema"]["counties"]["rows"][0][1] = 5
        self.assertTrue(any(lv == "FAIL" for lv, _ in self.run_check(doc)))

    def test_wrong_county_order_fails(self):
        doc = self.doc()
        doc["fema"]["counties"]["rows"][0][0] = "01003"
        self.assertTrue(any(lv == "FAIL" for lv, _ in self.run_check(doc)))


class ContractTest(unittest.TestCase):
    """The built lenses.json (skipped when web/data has not been built)."""

    def test_built_lenses(self):
        path = Path(__file__).resolve().parents[1] / "web" / "data" / "lenses.json"
        if not path.exists():
            self.skipTest("web/data/lenses.json not built")
        doc = json.loads(path.read_text())
        by_id = {l["id"]: l for l in doc["lenses"]}
        self.assertEqual([lid for lid in lenses.EXPECTED if lid not in by_id], [])
        for lid, lens in by_id.items():
            self.assertTrue(lens.get("note"), lid)
            self.assertTrue(lens.get("source"), lid)
        self.assertEqual(by_id["religion"]["format"], "category")
        self.assertEqual([c["id"] for c in by_id["religion"]["categories"]], counties.RELIGION_IDS)
        self.assertTrue(all(v is None or v >= -1 for v in by_id["decadal_growth"]["values"]))
        for lid in ("cyclones", "earthquakes"):
            self.assertTrue(all(v is None or isinstance(v, int) for v in by_id[lid]["values"]), lid)
        self.assertFalse({"faith", "amenities", "veterans", "income", "poverty", "broadband"} & set(by_id))


if __name__ == "__main__":
    unittest.main()
