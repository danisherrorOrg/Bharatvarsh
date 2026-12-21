"""Wonders: the World Heritage and NIRF rules, short names, placement by state, and wonders.json's check()."""

import copy
import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from pipeline.build import wonders
from pipeline.sources import nirf as nirf_source

from test_check import dataset


def fake_at(sites, state_of, lon, lat):
    """Points west of 70° E are off the map; others land in state 'AA', or 'BB' east of 80° E."""
    if lon < 70:
        return None
    return {"x": lon, "y": lat, "cell": 0, "state": "BB" if lon > 80 else "AA", "county": "D1", "cbsa": None}


def whs(id_, name, category, year, points, transboundary=False):
    return {"id": id_, "name": name, "category": category, "inscribed": year, "area_ha": None, "danger": False,
            "transboundary": transboundary, "countries": ["India", "France"] if transboundary else ["India"],
            "points": points}


class HeritageTest(unittest.TestCase):
    def test_kinds_ranks_and_off_map(self):
        whc = {"sites": [whs(252, "Taj Mahal", "Cultural", 1983, [[78.0, 27.2]]),
                         whs(335, "Nanda Devi and Valley of Flowers National Parks", "Natural", 1988, [[79.8, 30.4], [79.6, 30.7]]),
                         whs(1513, "Khangchendzonga National Park", "Mixed", 2016, [[88.4, 27.8]]),
                         whs(9, "Reef", "Natural", 2000, [[60.0, 10.0]]),
                         whs(1321, "The Architectural Work of Le Corbusier, an Outstanding Contribution", "Cultural", 2016,
                             [[76.8, 30.8]], transboundary=True)]}
        with mock.patch.object(wonders, "_at", fake_at):
            out, off = wonders.heritage(None, None, whc)
        self.assertEqual(off, ["Reef"])
        self.assertEqual([w["id"] for w in out], ["whc-252", "whc-335", "whc-1513", "whc-1321"])
        self.assertEqual([w["kind"] for w in out], ["landmark", "natural", "natural", "landmark"])
        self.assertEqual([w["rank"] for w in out], [1, 2, 3, 5])  # the off-map site keeps its place in the order
        self.assertEqual(out[1]["metrics"]["components"], 2)
        self.assertEqual(out[3]["metrics"]["transboundary"], ["India", "France"])
        self.assertIsNone(out[0]["metrics"]["transboundary"])
        self.assertEqual(out[3]["short"], "The Architectural Work of Le Corbusier")
        self.assertEqual(out[2]["state"], "BB")

    def test_short_names(self):
        self.assertEqual(wonders._short_whs("Humayun's Tomb, Delhi"), "Humayun's Tomb")
        self.assertEqual(wonders._short_whs("Moidams – the Mound-Burial System of the Ahom Dynasty"), "Moidams")
        self.assertEqual(wonders._short_whs("Dholavira: a Harappan City"), "Dholavira")
        self.assertEqual(wonders._short_whs("Group of Monuments at Hampi"), "Group of Monuments at Hampi")
        self.assertEqual(wonders._short_inst("Indian Institute of Technology Madras"), "IIT Madras")
        self.assertEqual(wonders._short_inst("All India Institute of Medical Sciences, Delhi"), "AIIMS Delhi")
        self.assertEqual(wonders._short_inst("Jadavpur University"), "Jadavpur University")


    def test_corrected_position_and_danger(self):
        whc = {"sites": [whs(944, "Mountain Railways of India", "Cultural", 1999, [[76.9, 30.8]]),
                         {**whs(1, "Fort", "Cultural", 2000, [[78.0, 27.2]]), "danger": True}]}
        with mock.patch.object(wonders, "_at", fake_at), mock.patch.object(wonders, "WHC_POSITION", {"944": (88.3, 27.0)}):
            out, _ = wonders.heritage(None, None, whc)
        self.assertEqual([(w["state"], w["metrics"]["in_danger"]) for w in out], [("BB", False), ("AA", True)])


class UniversityRuleTest(unittest.TestCase):
    PLACES = [{"name": "Aurangabad", "ascii": "Aurangabad", "alt": [], "lon": 75.3, "lat": 19.9, "population": 1_000_000},
              {"name": "Aurangabad", "ascii": "Aurangabad", "alt": [], "lon": 84.4, "lat": 24.8, "population": 100_000},
              {"name": "Pilani", "ascii": "Pilani", "alt": [], "lon": 75.6, "lat": 28.4, "population": 30_000}]
    STATES = {"AA": "Maharashtra", "BB": "Bihar"}

    def nirf(self, *rows):
        return {"year": 2025, "institutions": [
            {"id": f"IR-{k}", "name": n, "city": c, "state": s, "score": 50.0, "rank": r} for k, (n, c, s, r) in enumerate(rows)]}

    def test_top_n_by_rank_placed_in_their_state(self):
        rows = [("U2", "Aurangabad", "Bihar", 2), ("U1", "Aurangabad", "Maharashtra", 1), ("Unranked", "Pilani", "Maharashtra", None)]
        with mock.patch.object(wonders, "_at", fake_at):
            out = wonders.universities(None, None, self.nirf(*rows), self.PLACES, self.STATES)
        self.assertEqual([(w["name"], w["rank"], w["state"]) for w in out], [("U1", 1, "AA"), ("U2", 2, "BB")])
        self.assertEqual(out[0]["metrics"], {"nirf_rank": 1, "score": 50.0, "year": 2025, "city": "Aurangabad"})

    def test_a_known_campus_beats_the_city_centre(self):
        with mock.patch.object(wonders, "_at", fake_at), mock.patch.object(wonders, "CAMPUS", {"IR-0": (75.9, 28.1)}):
            out = wonders.universities(None, None, self.nirf(("U", "Pilani", "Maharashtra", 1)), self.PLACES, self.STATES)
        self.assertEqual((out[0]["x"], out[0]["y"]), (75.9, 28.1))

    def test_a_city_not_in_its_state_is_an_error(self):
        with mock.patch.object(wonders, "_at", fake_at), self.assertRaises(ValueError):
            wonders.universities(None, None, self.nirf(("U", "Pilani", "Bihar", 1)), self.PLACES, self.STATES)

    def test_nirf_page_parser(self):
        row = ('<tr><td>IR-O-U-0456</td><td>\n  Indian Institute of Technology Madras\n <div style="x"><a>More</a></div>'
               '<div class="tbl_hidden"><table><tr><td>90.58</td></tr></table></div></td>'
               '<td>Chennai</td><td>Tamil Nadu</td><td>87.31</td><td>1</td></tr>')
        self.assertEqual(nirf_source.parse(row), [{"id": "IR-O-U-0456", "name": "Indian Institute of Technology Madras",
                                                   "city": "Chennai", "state": "Tamil Nadu", "score": 87.31, "rank": 1}])


def good_doc():
    return {
        "version": 1, "vintage": {}, "sources": ["unesco_whc", "nirf"],
        "rules": [{"id": "world_heritage", "kind": "landmark", "kinds": ["natural", "landmark"], "text": "t"},
                  {"id": "nirf", "kind": "university", "kinds": ["university"], "text": "t"}],
        "wonders": [{"id": f"whc-{k}", "name": "P", "short": "P", "kind": "landmark" if k % 2 else "natural",
                     "rule": "world_heritage", "rank": k, "metrics": {"inscribed": 1983}, "x": 1.0, "y": 1.0, "cell": 0,
                     "cells": None, "county": "D1", "cbsa": "07-500100000", "state": "GA", "curated": False}
                    for k in range(1, 6)]
                   + [{"id": "nirf-1", "name": "U", "short": "U", "kind": "university", "rule": "nirf", "rank": 1,
                       "metrics": {"nirf_rank": 1}, "x": 1.0, "y": 1.0, "cell": 0, "cells": None, "county": None,
                       "cbsa": None, "state": "GA", "curated": False}],
    }


class WondersCheckTest(unittest.TestCase):
    def run_check(self, doc):
        web, _ = dataset()
        with tempfile.TemporaryDirectory() as tmp:
            for name in ("world.json", "cities.json"):
                (Path(tmp) / name).write_text(json.dumps(web[name]))
            if doc is not None:
                (Path(tmp) / "wonders.json").write_text(json.dumps(doc))
            return wonders.check(Path(tmp))

    def test_missing_file_is_a_note(self):
        self.assertEqual([lv for lv, _ in self.run_check(None)], ["NOTE"])

    def test_valid_file_passes(self):
        lines = self.run_check(good_doc())
        self.assertFalse([m for lv, m in lines if lv in ("FAIL", "WARN")], lines)

    def test_violations_fail(self):
        cases = {
            "ocean cell": lambda d: d["wonders"][0].update(cell=2),
            "foreign cell": lambda d: d["wonders"][0].update(cell=5),
            "rule": lambda d: d["wonders"][0].update(rule="nope"),
            "kind not in kinds": lambda d: d["wonders"][0].update(kind="university"),
            "rank": lambda d: d["wonders"][1].update(rank=1),
            "duplicate id": lambda d: d["wonders"][1].update(id="whc-1"),
            "state": lambda d: d["wonders"][0].update(state="ZZ"),
            "district": lambda d: d["wonders"][0].update(county="99999"),
            "cbsa": lambda d: d["wonders"][0].update(cbsa="99999"),
            "far": lambda d: d["wonders"][0].update(x=5000.0),
            "metrics": lambda d: d["wonders"][0].update(metrics=None),
        }
        for what, change in cases.items():
            doc = copy.deepcopy(good_doc())
            change(doc)
            with self.subTest(what=what):
                self.assertTrue([m for lv, m in self.run_check(doc) if lv == "FAIL"], what)


if __name__ == "__main__":
    unittest.main()
