"""City districts: the B-04 location-quotient rule, badges, the city mix and districts.json's check()."""

import copy
import json
import tempfile
import unittest
from pathlib import Path

from pipeline.build import districts as D

# A nation of 1,000,000 urban main workers spread evenly over the non-farm groups.
GROUPS = [g for g in D.GROUPS if g not in D.FARM]
NAT = {g: 1_000_000 / len(GROUPS) for g in GROUPS} | dict.fromkeys(D.FARM, 0)
NAT_TOTAL = 1_000_000


def city(**over):
    """A city of 100,000 workers spread like the nation, with some groups changed (others scaled to keep 100,000)."""
    base = {g: 100_000 / len(GROUPS) for g in GROUPS}
    rest = 100_000 - sum(over.values())
    scale = rest / sum(v for g, v in base.items() if g not in over)
    return {g: (over[g] if g in over else v * scale) for g, v in base.items()} | dict.fromkeys(D.FARM, 0)


class RuleTest(unittest.TestCase):
    def run_rule(self, emp):
        return D.evaluate(emp, sum(emp.values()), NAT, NAT_TOTAL)

    def test_even_city_has_no_district(self):
        self.assertEqual(self.run_rule(city()), [])

    def test_broad_district(self):
        out = self.run_rule(city(admin_public=15_000))
        self.assertEqual([d["id"] for d in out], ["government_plaza"])
        d = out[0]
        self.assertEqual(d["via"], "broad")
        self.assertAlmostEqual(d["lq"], 15_000 / 100_000 / (1 / len(GROUPS)), places=2)
        self.assertIsNone(d["avg_pay"])
        self.assertIsNone(d["sub"])  # single-group districts have no speciality

    def test_specialty_district(self):
        # household industry passes the speciality rule, but the Industrial zone as a whole stays under 1.25
        hhi = 18_000  # over 3× the norm (5,882), while the three groups together (20,000) stay under 1.25 × 17,647
        out = self.run_rule(city(manufacturing_hhi=hhi, manufacturing=1_000, mining=1_000))
        ind = [d for d in out if d["id"] == "industrial_zone"]
        self.assertEqual(len(ind), 1)
        self.assertEqual((ind[0]["via"], ind[0]["sub"]), ("specialty", "manufacturing_hhi"))
        self.assertLess(ind[0]["lq"], D.MIN_LQ)

    def test_small_cities_pass_by_share_but_specialities_need_min_jobs(self):
        emp = {g: v / 100 for g, v in city(admin_public=15_000).items()}  # 1,000 workers in all
        self.assertEqual([d["id"] for d in self.run_rule(emp)], ["government_plaza"])  # 15% ≥ MIN_SHARE
        emp = {g: v / 100 for g, v in city(manufacturing_hhi=18_000, manufacturing=1_000, mining=1_000).items()}
        self.assertEqual(self.run_rule(emp), [])  # the speciality has 180 workers, under MIN_JOBS

    def test_ranked_by_strength_and_capped(self):
        out = self.run_rule(city(admin_public=12_000, utilities=20_000, accommodation=11_000))
        self.assertEqual([d["id"] for d in out], ["aqueduct", "government_plaza", "entertainment_complex"])
        self.assertEqual([d["strength"] for d in out], sorted((d["strength"] for d in out), reverse=True))
        self.assertLessEqual(len(self.run_rule(city(**{g: 9_000 for g in GROUPS[:9]}))), D.MAX_PER_CITY)


class BadgeTest(unittest.TestCase):
    def test_labels(self):
        gov = {"id": "government_plaza", "lq": 1.5, "share": 0.1, "sub": None, "sub_lq": None, "strength": 5}
        self.assertEqual(D.badge_for(gov)["label"], "Government town")
        self.assertEqual(D.badge_for(gov, capital=True)["label"], "Capital city")
        ind = {"id": "industrial_zone", "lq": 1.4, "share": 0.2, "sub": "manufacturing_hhi", "sub_lq": 3.5, "strength": 9}
        self.assertEqual(D.badge_for(ind)["label"], "Craft town")
        self.assertEqual(D.badge_for(dict(ind, sub_lq=2.0))["label"], "Factory town")
        self.assertEqual(D.badge_for(ind)["basis"], "census2011_b04")
        self.assertIsNone(D.badge_for(None))

    def test_extreme_district_names_the_badge(self):
        a = {"id": "commercial_hub", "lq": 1.6, "emp": 30_000, "share": 0.3, "strength": 9000}
        b = {"id": "aqueduct", "lq": 7.0, "emp": 5_000, "share": 0.05, "strength": 3000}
        self.assertIs(D.badge_district([a, b]), b)
        self.assertIs(D.badge_district([a, dict(b, share=0.01)]), a)

    def test_type_needs_a_clear_lead_and_enough_workers(self):
        a = {"id": "government_plaza", "lq": 1.4, "emp": 900_000, "share": 0.14, "strength": 9000}
        b = {"id": "aqueduct", "lq": 1.8, "emp": 5_000, "share": 0.01, "strength": 3000}
        self.assertIsNone(D.badge_district([a, b]))  # the strongest does not stand out; a weaker one does not step in
        self.assertEqual(D.badge_district([dict(a, lq=1.5)])["id"], "government_plaza")
        self.assertIsNone(D.badge_district([dict(a, lq=2.0, emp=699)]))
        self.assertIsNotNone(D.badge_district([dict(a, sub_lq=3.2)]))

    def test_every_catalog_label_and_speciality(self):
        for d in D.CATALOG:
            self.assertTrue(set(d["sub"]) <= set(d["groups"]), d["id"])
            self.assertTrue(set(d["badge"]["labels"]) <= set(d["sub"]), d["id"])
            self.assertTrue(set(d["groups"]) <= set(D.GROUPS), d["id"])


class CityMixTest(unittest.TestCase):
    def test_weighted_by_people_and_farm_from_pca(self):
        urban_a = dict.fromkeys(D.GROUPS, 0) | {"manufacturing": 100, "trade": 100, "cultivators": 999}
        urban_b = dict.fromkeys(D.GROUPS, 0) | {"trade": 100}
        b04 = {"001": {"urban": urban_a}, "002": {"urban": urban_b}}
        ua = {"MAINWORK_P": 1100, "MAIN_CL_P": 60, "MAIN_AL_P": 40, "district_pop": {"001": 3000, "002": 1000}}
        mix = D.city_mix(ua, b04)
        self.assertEqual((mix["cultivators"], mix["agri_labourers"]), (60, 40))
        self.assertAlmostEqual(mix["manufacturing"], 1000 * 0.75 * 0.5)
        self.assertAlmostEqual(mix["trade"], 1000 * (0.75 * 0.5 + 0.25))
        self.assertAlmostEqual(sum(mix.values()), 1100)

    def test_no_b04_is_none(self):
        self.assertIsNone(D.city_mix({"MAINWORK_P": 10, "MAIN_CL_P": 0, "MAIN_AL_P": 0, "district_pop": {"9": 1}}, {}))


def good_doc():
    row = {"emp": 100000, "avg_pay": None, "counties": None,
           "top": [{"group": "utilities", "emp": 20000, "lq": 3.0, "avg_pay": None, "oty_pct": None,
                    "suppressed": 0, "lower_bound": False}],
           "districts": [{"id": "aqueduct", "lq": 3.0, "emp": 20000, "share": 0.2, "strength": 13000},
                         {"id": "government_plaza", "lq": 1.5, "emp": 12000, "share": 0.12, "strength": 4000}],
           "badge": {"id": "utility", "label": "Utility town", "district": "aqueduct", "basis": "census2011_b04"}}
    return {"version": 1, "vintage": "v", "year": 2011, "sources": ["census2011_b04"],
            "rule": {"text": "t", "max_per_city": 5}, "catalog": D.CATALOG,
            "industries": {g: {"title": t} for g, t in D.GROUPS.items()}, "national": {"emp": 1},
            "cities": {"c1": row, "c2": None}, "counties": {"D1": {"emp": 5, "districts": []}}}


class CheckTest(unittest.TestCase):
    def run_check(self, doc):
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / "cities.json").write_text(json.dumps([{"id": "c1"}, {"id": "c2"}]))
            (Path(tmp) / "world.json").write_text(json.dumps({"counties": [{"code": "D1"}]}))
            if doc is not None:
                (Path(tmp) / "districts.json").write_text(json.dumps(doc))
            return D.check(Path(tmp))

    def test_missing_file_is_a_note(self):
        self.assertEqual([lv for lv, _ in self.run_check(None)], ["NOTE"])

    def test_valid(self):
        self.assertEqual([lv for lv, _ in self.run_check(good_doc())], ["PASS"])

    def test_violations(self):
        cases = {
            "unknown district": lambda d: d["cities"]["c1"]["districts"][0].update(id="harbor"),
            "order": lambda d: d["cities"]["c1"]["districts"].reverse(),
            "badge district": lambda d: d["cities"]["c1"]["badge"].update(district="campus"),
            "zero workers": lambda d: d["cities"]["c1"]["districts"][0].update(emp=0),
            "unknown group": lambda d: d["cities"]["c1"]["top"][0].update(group="5417"),
            "city ids": lambda d: d["cities"].pop("c2"),
            "district code": lambda d: d["counties"].update({"99999": {"emp": 1, "districts": []}}),
            "catalog group": lambda d: d["catalog"].append(dict(D.CATALOG[0], id="x", groups=["naics"])),
            "missing key": lambda d: d.pop("rule"),
        }
        for what, change in cases.items():
            doc = copy.deepcopy(good_doc())
            change(doc)
            with self.subTest(what=what):
                self.assertTrue([m for lv, m in self.run_check(doc) if lv == "FAIL"], what)


if __name__ == "__main__":
    unittest.main()
