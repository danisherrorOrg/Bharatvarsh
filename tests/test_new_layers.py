"""District names across sources, wrong 2011 outlines, unknown land as null, solar parks, mines and national parks."""

import unittest
from types import SimpleNamespace
from unittest import mock

from pipeline import check
from pipeline.build import census_districts, district_names, infrastructure, resources, states, wonders
from pipeline.sources import national_parks


def d(code, name, state):
    return {"code": code, "name": name, "state_code": state}


class DistrictNamesTest(unittest.TestCase):
    def test_own_name_sound_alias_merge_and_parent(self):
        rows = [{"state": "IN-HR", "name": "Bhiwani", "v": 10.0}, {"state": "IN-HR", "name": "Charki Dadri", "v": 20.0},
                {"state": "IN-HR", "name": "Gurugram", "v": 5.0}, {"state": "IN-JK", "name": "Shopian", "v": 1.5},
                {"state": "IN-WB", "name": "Darjeeling", "v": 7.0}, {"state": "IN-WB", "name": "Kolkata", "v": None}]
        ds = [d("a", "Bhiwani", "IN-HR"), d("b", "Gurgaon", "IN-HR"), d("c", "Shupiyan", "IN-JK"),
              d("e", "Darjiling", "IN-WB"), d("f", "Kalimpong", "IN-WB"), d("g", "Kolkata", "IN-WB"), d("h", "Nowhere", "IN-GA")]
        m = district_names.match(rows, ds, {})
        self.assertEqual({c: kind for c, (_, kind) in m.items()},
                         {"a": "merged", "b": "district", "c": "district", "e": "district", "f": "parent", "g": "district", "h": None})
        self.assertEqual(district_names.values(m, "v"),
                         {"a": 15.0, "b": 5.0, "c": 1.5, "e": 7.0, "f": 7.0, "g": None, "h": None})

    def test_same_sound_twice_is_not_guessed(self):
        rows = [{"state": "IN-XX", "name": "Rampur"}]
        m = district_names.match(rows, [d("a", "Ramapur", "IN-XX"), d("b", "Rampura", "IN-XX")], {})
        self.assertEqual([k for _, k in m.values()], [None, None])

    def test_duplicate_rows_fail(self):
        with self.assertRaises(ValueError):
            district_names.match([{"state": "IN-BR", "name": "Aurangabad"}] * 2, [], {})


class WrongOutlineTest(unittest.TestCase):
    def test_imphal_people_stay_whole(self):
        names = ["Imphal West", "Imphal East", "Jiribam", "Pherzawl"]
        codes, by_code = names, {n: d(n, n, "IN-MN") for n in names}
        shares = {"277": {"rural": {3: 1.0}, "urban": {3: 1.0}}, "278": {"rural": {0: 1.0}, "urban": {0: 1.0}}}
        parents = {3: {"277": 1.0}, 0: {"278": 1.0}}
        census_districts.replace_wrong_outlines(shares, parents, codes, by_code)
        self.assertEqual(shares["277"], {"rural": {0: 1.0}, "urban": {0: 1.0}})
        for kind in ("rural", "urban"):
            self.assertAlmostEqual(sum(shares["278"][kind].values()), 1.0)
        self.assertEqual(round(shares["278"]["rural"][2] * 272906 + shares["278"]["urban"][2] * 183207), 42838)
        self.assertEqual(parents, {3: {}, 0: {}})


class UnknownLandTest(unittest.TestCase):
    def test_state_shares_keep_unmeasured_class_null(self):
        pct = {k: [50, None] if k == "forest" else [0, None] for k in states.PCT_KEYS}
        pct["pasture"] = None
        out = states.land_shares({"pct": pct, "cover": [1, None], "owner": [0, 0]}, 0)
        self.assertEqual((out["forest"], out["pasture"], out["crop"]), (0.5, None, 0.0))

    def test_check_cells_nullable(self):
        r = check.Report(quiet=True)
        self.assertTrue(check.check_cells(r, "x", [1, None], 2, 0, 5, nullable=True))
        self.assertFalse(check.check_cells(r, "x", [1, None], 2, 0, 5))


class SolarParkTest(unittest.TestCase):
    def test_a_park_is_one_site_and_neighbours_stay(self):
        grid = SimpleNamespace(col_row=lambda c: (c, 0), center=lambda col, row: (col * 27.7, 0.0))
        p = lambda name, mw: {"name": name, "mw": mw}  # noqa: E731
        clusters = {("solar", 1): [p("NPKSP1", 600), p("Other", 50)], ("solar", 2): [p("NPKSP2", 300)],
                    ("solar", 90): [p("NPKSP9", 10)]}
        resources.merge_parks(SimpleNamespace(grid=grid), clusters)
        self.assertEqual([x["name"] for x in clusters[("solar", 1)]], ["NPKSP1", "Other", "NPKSP2"])
        self.assertEqual(clusters[("solar", 2)], [])
        self.assertEqual(len(clusters[("solar", 90)]), 1)  # too far to be the same site


class HighwayTest(unittest.TestCase):
    def test_a_link_carries_the_highways_of_both_hexes(self):
        grid = SimpleNamespace(cell_at=lambda x, y: int(x) if x >= 0 else -1)
        nh = infrastructure.highways_by_cell(grid, lambda lon, lat: (lon, lat),
                                             [["NH44", 0, 1.1], ["NH44", 0, 1.2], ["NH48", 0, 1.3], ["NH44", 0, 2.0],
                                              ["NH44", 0, 2.1], ["NH48", 0, 2.5], ["NH7", 0, 2.2], ["NH9", 0, -5]])
        self.assertEqual(infrastructure.link_highways(nh, 1, 2), "NH44, NH48")
        self.assertIsNone(infrastructure.link_highways(nh, 2, 3))
        self.assertNotIn(-1, nh)


class NationalParksTest(unittest.TestCase):
    def test_parse_carries_the_state_down(self):
        html = ("<table><tr><td>Name of State</td><td>No.</td><td>Name</td><td>Year</td><td>Area</td></tr>"
                "<tr><td>Assam</td><td>1</td><td>Manas</td><td>1990</td><td>500.00</td></tr>"
                "<tr><td>2</td><td>Nameri</td><td>1998</td><td>200.00</td></tr></table>")
        self.assertEqual([(p["state"], p["name"], p["area_km2"]) for p in national_parks.parse(html)],
                         [("Assam", "Manas", 500.0), ("Assam", "Nameri", 200.0)])

    def test_whs_parks_keep_their_rank_but_are_not_repeated(self):
        src = {"parks": [{"name": "Hemis", "state": "Ladakh", "year": 1981, "area_km2": 3350.0},
                         {"name": "Kaziranga", "state": "Assam", "year": 1974, "area_km2": 889.5},
                         {"name": "Kanha", "state": "Madhya Pradesh", "year": 1955, "area_km2": 800.0}],
               "positions": {"Hemis": {"name": "Hemis National Park", "lat": 34, "lon": 77},
                             "Kanha": {"name": "Kanha National Park", "lat": 22, "lon": 80}}}
        at = lambda s, so, lon, lat: {"x": 0, "y": 0, "cell": 1, "state": "LA" if lat > 30 else "MP", "county": None, "cbsa": None}  # noqa: E731
        with mock.patch.object(wonders, "_at", at):
            out = wonders.national_parks(None, None, src, {"LA": "Ladakh", "MP": "Madhya Pradesh"})
            self.assertEqual([(w["id"], w["rank"]) for w in out], [("np-hemis", 1), ("np-kanha", 3)])
            src["parks"][0]["state"] = "Assam"
            with self.assertRaises(ValueError):  # a position outside the park's own state
                wonders.national_parks(None, None, src, {"LA": "Ladakh", "MP": "Madhya Pradesh"})


if __name__ == "__main__":
    unittest.main()
