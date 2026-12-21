"""Citizens: largest-remainder figures, Census rows, median age, matching cities to city tables, and check()."""

import copy
import json
import tempfile
import unittest
from pathlib import Path

from pipeline.build import citizens as C

AGES = {"0-4": 10, "5-9": 10, "10-14": 10, "15-19": 10, "20-24": 10, "25-29": 10, "30-34": 10, "35-39": 10,
        "40-44": 5, "45-49": 5, "50-54": 0, "55-59": 0, "60-64": 0, "65-69": 0, "70-74": 0, "75-79": 0, "80+": 0,
        "Age not stated": 3}
EDU = {"illiterate": 10, "literate_no_level": 1, "below_primary": 2, "primary": 3, "middle": 4, "matric": 20,
       "higher_secondary": 10, "diploma_non_technical": 1, "diploma_technical": 4, "graduate": 45, "unclassified": 7}


class LargestRemainderTest(unittest.TestCase):
    def test_sums_exactly(self):
        for vals in ({"a": 1, "b": 1, "c": 1}, {"a": 0.2, "b": 0.3, "c": 99.5}, {"a": 7, "b": 0, "c": 13}):
            for n in (1, 10, 20):
                self.assertEqual(sum(C.largest_remainder(vals, n).values()), n)

    def test_proportional_and_deterministic(self):
        self.assertEqual(C.largest_remainder({"a": 50, "b": 30, "c": 20}, 10), {"a": 5, "b": 3, "c": 2})
        self.assertEqual(C.largest_remainder({"a": 1, "b": 1, "c": 1}, 1), {"a": 1, "b": 0, "c": 0})

    def test_zero_and_negative(self):
        self.assertEqual(C.largest_remainder({"a": 0, "b": 0}, 10), {"a": 0, "b": 0})
        self.assertEqual(C.largest_remainder({"a": -5, "b": 5}, 4), {"a": 0, "b": 4})


class RowTest(unittest.TestCase):
    def test_age_row_and_median(self):
        r = C.row(AGES, "age")
        self.assertEqual(r["counts"], {"child": 30, "young": 30, "midlife": 30, "elder": 0})  # "not stated" left out
        self.assertEqual(r["total"], 90)
        self.assertEqual(sum(r["figures"].values()), C.FIGURES["age"])
        self.assertEqual(r["median"], 22.5)  # the 45th of 90 people: 40 under 20, then halfway through the 10 aged 20-24

    def test_education_row_leaves_unclassified_out(self):
        r = C.row(EDU, "education")
        self.assertEqual(r["counts"], {"no_schooling": 10, "below_secondary": 10, "secondary": 30, "diploma": 5, "graduate": 45})
        self.assertEqual(r["total"], 100)
        self.assertEqual(r["graduates"], 0.45)

    def test_workforce_row(self):
        rec = {"cultivators": 1, "agri_labourers": 1, "plantation": 2, "manufacturing": 30, "manufacturing_hhi": 5,
               "mining": 5, "admin_public": 20, "education_health": 36}
        r = C.row(rec, "workforce")
        self.assertEqual((r["counts"]["farmer"], r["counts"]["maker"], r["counts"]["official"]), (4, 40, 20))
        self.assertEqual(sum(r["figures"].values()), C.FIGURES["workforce"])

    def test_missing_is_null_not_zero(self):
        self.assertIsNone(C.row(None, "age"))
        self.assertIsNone(C.row({}, "education"))

    def test_specialists(self):
        nat = {"age": C.row(AGES, "age")}
        city = {"age": C.row(dict(AGES, **{"60-64": 30}), "age")}
        sp = C.specialists(city, nat)
        self.assertEqual([(s["key"], s["ratio"] >= C.SPECIALIST_HIGH) for s in sp if s["key"] == "elder"], [])  # national 0 share
        city = {"age": C.row(dict(AGES, **{"0-4": 60}), "age")}
        self.assertEqual(C.specialists(city, nat)[0]["key"], "child")


class MatchTest(unittest.TestCase):
    TABLES = {"27-802814": {"name": "Greater Mumbai (M Corp.)"}, "27-802795": {"name": "Thane (M Corp.)"},
              "24-800999": {"name": "(g) Kalol (M+OG)"}, "08-800522": {"name": "Jaipur (M Corp.)"}}

    def by_name(self):
        out = {}
        for k, t in self.TABLES.items():
            out.setdefault((k.split("-")[0], C._clean(t["name"])), []).append(k)
        return out

    def test_clean(self):
        self.assertEqual(C._clean("(g) Kalol (M+OG)"), "kalol")
        self.assertEqual(C._clean("Greater Mumbai (M Corp.)"), "greater mumbai")

    def test_town_by_code_and_ua_by_member_towns(self):
        town = {"id": "08-800522", "kind": "town"}
        self.assertEqual([t["name"] for t in C.city_tables(town, None, self.TABLES, self.by_name())], ["Jaipur (M Corp.)"])
        ua = {"id": "27-501300000", "kind": "ua", "towns": ["Greater Mumbai", "Thane", "Mira Bhayandar"], "full": "Greater Mumbai UA"}
        self.assertEqual(len(C.city_tables(ua, None, self.TABLES, self.by_name())), 2)
        elsewhere = {"id": "27-509900000", "kind": "ua", "towns": ["Kalol"], "full": "Kalol UA"}  # the table is Gujarat's
        self.assertEqual(C.city_tables(elsewhere, None, self.TABLES, self.by_name()), [])
        small = {"id": "32-500300000", "kind": "ua", "towns": ["Kannur"], "full": "Kannur UA"}
        self.assertEqual(C.city_tables(small, None, self.TABLES, self.by_name()), [])


def good_doc():
    row = {"workforce": C.row({"manufacturing": 50, "trade": 50}, "workforce"), "age": C.row(AGES, "age"),
           "education": C.row(EDU, "education"), "specialists": [], "reliable": True, "towns_counted": ["X"]}
    return {"version": 1, "vintage": "v", "sources": [], "figures": C.FIGURES, "rows": C.ROW_LABELS, "groups": {},
            "national": copy.deepcopy(row), "cities": {"c1": row, "c2": None}}


class CheckTest(unittest.TestCase):
    def run_check(self, doc):
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / "cities.json").write_text(json.dumps([{"id": "c1"}, {"id": "c2"}]))
            if doc is not None:
                (Path(tmp) / "citizens.json").write_text(json.dumps(doc))
            return C.check(Path(tmp))

    def test_missing_file_is_a_note(self):
        self.assertEqual([lv for lv, _ in self.run_check(None)], ["NOTE"])

    def test_valid(self):
        self.assertEqual([lv for lv, _ in self.run_check(good_doc())], ["PASS"])

    def test_violations(self):
        cases = {
            "sum": lambda d: d["cities"]["c1"]["age"]["counts"].update(child=999),
            "figures": lambda d: d["cities"]["c1"]["age"]["figures"].update(child=99),
            "keys": lambda d: d["cities"]["c1"]["education"]["counts"].pop("diploma"),
            "ids": lambda d: d["cities"].pop("c2"),
            "national": lambda d: d["national"].update(age=None),
            "specialist": lambda d: d["cities"]["c1"]["specialists"].append({"row": "commute", "key": "walk"}),
        }
        for what, change in cases.items():
            doc = copy.deepcopy(good_doc())
            change(doc)
            with self.subTest(what=what):
                self.assertTrue([m for lv, m in self.run_check(doc) if lv == "FAIL"], what)


if __name__ == "__main__":
    unittest.main()
