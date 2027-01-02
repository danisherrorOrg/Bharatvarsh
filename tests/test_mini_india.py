"""Every builder, run in order on the hand-made India of mini_india.py, then pipeline.check on what they wrote."""

import contextlib
import copy
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import mini_india as mini
from pipeline import check
from pipeline.build import BUILDERS, catalog, census_districts, cities, counties, lenses
from pipeline.core import store
from pipeline.core.geo import MapProjection
from pipeline.core.hexgrid import HexGrid

FILE = {"url": "https://example.org/x.csv", "retrieved": "2026-12-21", "sha256": "0" * 64, "bytes": 1}


def build_all(root: Path, interims: dict, only=None, **fixes) -> tuple[Path, Path]:
    """Write the interims under `root` and run all builders (or `only` those) there. `fixes` replace names
    of census_districts. Returns (web dir, interim dir)."""
    web, interim = root / "web", root / "interim"
    web.mkdir()
    interim.mkdir()
    for name, payload in interims.items():
        (interim / f"{name}.json").write_text(json.dumps(payload))
    patches = [mock.patch.object(store, "INTERIM", interim), mock.patch.object(store, "WEB_DATA", web),
               mock.patch.object(catalog, "read_manifest", lambda source_id: {"x.csv": FILE}),
               *(mock.patch.object(census_districts, k, v) for k, v in fixes.items())]
    patches += [mock.patch.object(m, "WEB_DATA", web) for name, m in sys.modules.items()
                if name.startswith("pipeline.build.") and hasattr(m, "WEB_DATA")]
    with contextlib.ExitStack() as stack:
        for p in patches:
            stack.enter_context(p)
        with contextlib.redirect_stdout(io.StringIO()):
            for name, mod in BUILDERS.items():
                if only is None or name in only:
                    mod.build()
    return web, interim


class MiniIndiaTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(tmp.cleanup)
        cls.web, cls.interim = build_all(Path(tmp.name), mini.interims())
        cls.doc = {p.stem: json.loads(p.read_text()) for p in cls.web.glob("*.json")}
        cls.states = {s["abbr"]: s for s in cls.doc["states"]}
        cls.cities = {c["name"]: c for c in cls.doc["cities"]}
        co = cls.doc["counties"]
        cls.districts = {r[0]: dict(zip(co["columns"], r)) for r in co["rows"]}
        w = cls.doc["world"]
        cls.owner = w["owner"]
        cls.proj = MapProjection(*(w["projection"][k] for k in ("min_x", "max_y", "margin")))
        cls.grid = HexGrid(**w["grid"])

    def cell(self, lon, lat):
        return self.grid.cell_at(*self.proj(lon, lat))

    def lens(self, id_):
        return next(l["values"] for l in self.doc["lenses"]["lenses"] if l["id"] == id_)

    def test_every_web_file_is_built_and_check_passes(self):
        self.assertEqual(sorted(f"{n}.json" for n in self.doc), check.web_outputs({}))
        checks = [(n, fn) for n, fn in check.builder_checks() if n not in ("world", "outlines", "relief", "true_size", "gondwana")]  # the boundary and the Himalaya need all of India
        rep = check.run(self.web, self.interim, quiet=True, builder_checks_=checks, india=None)
        self.assertEqual([m for lv, m in rep.lines if lv == "FAIL"], [])
        # Three things are odd on purpose: no Delhi, and no survey, MPI or crop row for Visakhapatnam (over half of this India's land).
        warns = [m for lv, m in rep.lines if lv == "WARN"]
        crops = ["lens main_crop", *(f"lens crop_{k}" for k in ("rice", "wheat", "millets", "pulses", "oilseeds", "cotton", "sugarcane"))]
        self.assertEqual([m.split(":")[0] for m in warns], ["cities.json", "lens stunting", "lens institutional_births", "lens mpi_poor",
                                                            "lens clean_fuel", "lens sanitation", *crops], warns)
        self.assertTrue(any("density conservation" in m and "100.00%" in m for lv, m in rep.lines if lv == "PASS"))

    def test_this_is_not_all_of_india(self):
        rep = check.run(self.web, self.interim, quiet=True, builder_checks_=[])
        fails = " | ".join(m for lv, m in rep.lines if lv == "FAIL")
        for text in ("states and union territories", "district records", "area of the land hexes", "nation.json population",
                     "Σ states population", "Σ districts population", "capital", "2011 districts"):
            self.assertIn(text, fails)

    def test_world(self):
        w = self.doc["world"]
        self.assertEqual([s["abbr"] for s in w["states"]], ["AP", "TS"])
        for lon, lat, want in [(80.2, 17.6, 1), (81.0, 17.6, 1), (82.4, 17.6, 0), (84.2, 17.6, -1), (80.7, 8.0, -2)]:
            self.assertEqual(self.owner[self.cell(lon, lat)], want, (lon, lat))
        self.assertEqual({self.owner[c] for c, k in enumerate(w["county"]) if k >= 0}, {0, 1})
        i = self.cell(81.0, 17.4)
        self.assertEqual((w["cover"][i], w["pct"]["forest"][i], w["elev"][i], w["relief"][i]), (1, 100, 100, 0))
        self.assertGreater(w["relief"][self.cell(80.95, 18.1)], 0)
        self.assertIsNone(w["pct"]["pasture"])
        self.assertEqual({r["name"] for r in w["rivers"]}, {"Godavari"})

    def test_people_are_counted_once(self):
        d = self.districts
        self.assertEqual(sum(r["population"] for r in d.values()), mini.INDIA_POP)
        self.assertEqual(sum(s["population"] for s in self.states.values()), mini.INDIA_POP)
        self.assertEqual(self.doc["nation"]["nation"]["population"], mini.INDIA_POP)
        self.assertEqual((d[mini.VIZAG]["population"], d[mini.VIZAG]["method"]), (4_200_000, "exact"))
        # Khammam (2011) split by area for rural people (0.6° and 0.9° of longitude) and by built-up land for urban ones.
        for code in (mini.KHAMMAM, mini.BHADRADRI):
            self.assertEqual((d[code]["method"], d[code]["census_2011"]), ("estimate", "541"))
        self.assertAlmostEqual((d[mini.BHADRADRI]["population"] - d[mini.BHADRADRI]["population"] * d[mini.BHADRADRI]["urban"])
                               / 2_000_000, 0.6, delta=0.03)
        self.assertGreater(d[mini.KHAMMAM]["urban"], d[mini.BHADRADRI]["urban"])
        self.assertAlmostEqual(d[mini.KHAMMAM]["decadal_growth"], 0.04, places=3)  # a part keeps its parent's growth

    def test_every_column_of_an_unchanged_district(self):
        """Visakhapatnam: 42 lakh people (22 rural, 20 urban), worked out by hand from the shares in mini_india.py."""
        area = 211.9 * 155.7  # km, 2° of longitude at 17.6N × 1.4° of latitude
        row = dict(self.districts[mini.VIZAG])
        self.assertAlmostEqual(row.pop("land_km2"), area, delta=area * 0.01)
        self.assertAlmostEqual(row.pop("density"), 4_200_000 / area, delta=2)
        self.assertEqual(self.owner[row.pop("cell")], 0)
        for k, at_least in (("crop", 0.8), ("developed", 0.01)):
            self.assertGreater(row.pop(k), at_least)
        self.assertEqual((row.pop("forest") < 0.05, row.pop("grass")), (True, 0))
        b04 = lambda share, groups: round(share * groups)  # noqa: E731
        rural, urban = 2_200_000 * 0.1 / 17, 2_000_000 * 0.38 / 17  # main workers in each of the 17 non-farm groups
        for k, groups in (("production", 4), ("science", 3), ("culture", 2)):
            self.assertAlmostEqual(row.pop(k), b04(rural + urban, groups), delta=5)
        self.assertEqual(row, {
            "code": mini.VIZAG, "name": "Visakhapatnam", "state": "AP", "population": 4_200_000, "population_2026": 4_830_000,
            "households": 1_050_000, "literacy": 0.7, "sex_ratio": 923, "urban": 0.4762, "sc": 0.15, "st": 0.05,
            "decadal_growth": 0.2, "hindu": 0.3, "muslim": 0.1, "christian": 0.52, "sikh": 0.005, "buddhist": 0.01, "jain": 0.015,
            "other_religions": 0.02, "religion_not_stated": 0.03, "religion": "christian", "language": "telugu",
            "language_share": 0.95, "other_language": 0.05, "top_languages": "Telugu 95%; Urdu 5%", "mother_tongue": "Telugu 95%",
            "electricity": 0.9, "tap_water": 0.5,
            "latrine": 0.4, "banking": 0.6, "tv": 0.5, "phone": 0.7, "computer": 0.05, "two_wheeler": 0.2, "car": 0.02,
            "no_assets": 0.15, "stunting": None, "institutional_births": None, "clean_fuel": None, "sanitation": None,
            "nfhs_match": None, "nfhs_district": None, "mpi_poor": None, "mpi_match": None, "employed": 1_680_000,
            "food": 700_000, "gold": 15_000_000_000_000, "main_crop": None, "top_crops": None, "crop_rice": None,
            "crop_wheat": None, "crop_millets": None, "crop_pulses": None, "crop_oilseeds": None, "crop_cotton": None,
            "crop_sugarcane": None, "crops_area": None, "crops_year": None, "crops_match": None,
            "method": "exact", "people_match": "census", "census_2011": "544", "lgd": None, "city": "28-802947"})

    def test_lenses_show_their_own_column(self):
        from pipeline.build import lenses

        inland = self.cell(82.4, 17.6)  # a hex wholly in Visakhapatnam district
        row = self.districts[mini.VIZAG]
        for lid in lenses.DISTRICT_LENSES:
            with self.subTest(lid):  # the column of the same name (docs/DATA_CONTRACTS.md)
                self.assertEqual(self.lens(lid)[inland], row[lid])

    def test_crops_by_name_or_from_the_parent_district(self):
        kh, bh = self.districts[mini.KHAMMAM], self.districts[mini.BHADRADRI]
        self.assertEqual({k: kh[k] for k in ("main_crop", "top_crops", "crops_area", "crops_year", "crops_match",
                                              "crop_cotton", "crop_rice", "crop_wheat")},
                         {"main_crop": "cotton", "top_crops": "Cotton 45%; Rice 40%; Chillies 15%", "crops_area": 200_000,
                          "crops_year": "2022-23", "crops_match": "district", "crop_cotton": 0.45, "crop_rice": 0.4,
                          "crop_wheat": 0.0})
        # Bhadradri was carved out of Khammam: Khammam's shares (≈), but no hectares of its own
        self.assertEqual((bh["crops_match"], bh["main_crop"], bh["crop_cotton"], bh["crops_area"]), ("parent", "cotton", 0.45, None))
        lens = next(l for l in self.doc["lenses"]["lenses"] if l["id"] == "main_crop")
        cotton = [c["id"] for c in lens["categories"]].index("cotton")
        self.assertEqual(lens["values"][self.cell(80.4, 17.4)], cotton)
        self.assertIsNone(lens["values"][self.cell(82.4, 17.6)])  # Visakhapatnam has no crop row: null, not 0

    def test_languages(self):
        kh, bh = self.districts[mini.KHAMMAM], self.districts[mini.BHADRADRI]
        for d in (kh, bh):
            self.assertEqual((d["language"], d["top_languages"].split()[0], d["top_languages"].split("; ")[1].split()[0]),
                             ("telugu", "Telugu", "Koya"))
            self.assertAlmostEqual(d["language_share"] + d["other_language"], 1)
        # Koya and Urdu speakers (680,000 + 130,000 of 2.6 million in 2011 Khammam) are counted once over its two parts
        others = sum(d["other_language"] * d["population"] for d in (kh, bh))
        self.assertAlmostEqual(others / 2_600_000, 810_000 / 2_600_000, delta=0.001)
        lens = next(l for l in self.doc["lenses"]["lenses"] if l["id"] == "language")
        self.assertEqual([c["id"] for c in lens["categories"]], ["telugu", "other_languages"])
        self.assertEqual({v for v in lens["values"] if v is not None}, {0})

    def test_climate(self):
        west, east = self.cell(80.2, 17.6), self.cell(82.8, 17.6)
        self.assertEqual((self.lens("rainfall")[west], self.lens("rainfall")[east]), (880, 1760))
        self.assertEqual(self.lens("monsoon")[west], round(800 / 880, 4))
        # the mean of the months; the hottest month's mean maximum (32 + 10 / 2); the coldest month's mean minimum (20 − 5)
        self.assertEqual((self.lens("temperature")[west], self.lens("hottest")[west], self.lens("coldest")[west]), (26.0, 37.0, 15.0))

    def test_climate_change(self):
        west, east, sea = self.cell(80.2, 17.6), self.cell(82.8, 17.6), self.doc["world"]["owner"].index(-1)
        # west: three dry years (1980, 1985, 1990) of the first thirty, six (1995 … 2020) of the second: 960 → 920 mm
        self.assertEqual((self.lens("rainfall_recent")[west], self.lens("rainfall_change")[west]), (920, round(920 / 960 - 1, 4)))
        self.assertEqual((self.lens("rainfall_recent")[east], self.lens("rainfall_change")[east]), (1000, 0))  # a real zero
        self.assertEqual((self.lens("temperature_recent")[west], self.lens("warming")[west]), (25.6, 0.6))
        self.assertEqual([self.lens(k)[sea] for k in lenses.CHANGE_LENSES], [None] * 4)

    def test_mountains(self):
        doc = self.doc["mountains"]
        self.assertEqual([(p["name"], p["state"]) for p in doc["peaks"]],
                         [("Papikonda Peak", "AP"), ("Khammam Hill", "TS"), ("Off the Coast", "AP")])
        self.assertEqual([(p["name"], p["elev_m"]) for p in doc["passes"]], [("Araku Ghat", None)])
        self.assertEqual([r["name"] for r in doc["ranges"]], ["Papi Hills"])  # not the one in Sri Lanka
        r = doc["ranges"][0]
        self.assertLess(abs(r["angle"]), 0.1)  # it runs west to east
        self.assertAlmostEqual(r["length_km"], 140, delta=15)

    def test_heritage(self):
        doc = self.doc["heritage"]
        rows = [dict(zip(doc["columns"], r)) for r in doc["sites"]]
        self.assertEqual([(r["name"], r["state"], r["circuits"]) for r in rows],  # most Wikipedias first, Sri Lanka left out
                         [("Vizag Mosque", "AP", []), ("Khammam Temple", "TS", ["jyotirlinga"]), ("Sea Fort", "AP", [])])
        self.assertEqual((rows[0]["whs"], rows[2]["asi"]), (True, "N-AP-1"))
        self.assertEqual([c["id"] for c in doc["circuits"]], ["jyotirlinga"])
        self.assertEqual(doc["circuits"][0]["unmapped"], [{"name": "Lost Shrine", "why": "no published position"}])
        self.assertEqual([r["listed"] for r in rows], [False, True, False])

    def test_terrain3d(self):
        doc = self.doc["terrain3d"]
        self.assertEqual(doc["peaks"], {"Q10": 990, "Q11": 395, "Q12": 280})
        self.assertEqual((doc["grid"], doc["step_km"]), (3, 1.0))
        g = json.loads((self.web / "terrain3d" / "Q10.json").read_text())
        self.assertEqual((g["id"], g["grid"], g["summit_m"], g["h"][4], g["h"][6]), ("Q10", 3, 990, 990, -20))

    def test_relief(self):
        doc = self.doc["relief"]
        self.assertEqual(len(doc["h"]), sum(sum(r[1::2]) for r in doc["india"]))
        first = next(i for i, r in enumerate(doc["india"]) if r)
        self.assertEqual(doc["h"][0], 100 * doc["india"][first][0])
        self.assertEqual((doc["land"][0], doc["land"][-1]), ([0, doc["cols"]], []))

    def test_raindrop(self):
        doc = self.doc["raindrop"]
        self.assertEqual(len(doc["flow"]), sum(sum(r[1::2]) for r in doc["india"]))
        self.assertEqual(len(doc["joins"]), sum(len(r["parts"]) for r in self.doc["waters"]["rivers"]))
        self.assertIn("6", doc["flow"])  # the ground falls to the west

    def test_city_maps(self):
        self.assertEqual(self.doc["citymaps"]["cities"], [{"slug": "vizag", "city": "28-802947", "en": "Vizag", "hi": "विज़ाग", "state": "AP", "places": 2, "own": True}])
        d = json.loads((self.web / "citymaps" / "vizag.json").read_text(encoding="utf-8"))
        fort, lake = d["places"]
        self.assertEqual((lake["x"], lake["y"]), (2000, 1500))
        self.assertEqual((fort["x"], fort["y"]), (2000 - 1107, 1500))  # the top is east, so north is to the left
        self.assertIsNone(lake["fact_en"])
        self.assertEqual((d["state"], d["source"]), ("AP", "https://en.wikipedia.org/wiki/Visakhapatnam"))  # the city's fact in facts.csv

    def test_nature(self):
        doc = self.doc["nature"]
        col = {c: k for k, c in enumerate(doc["area_columns"])}
        areas = {r[col["name"]]: r for r in doc["areas"]}
        self.assertEqual(list(areas), ["Papi Tiger Reserve", "Papikonda National Park"])  # largest first; not the one in Sri Lanka
        self.assertEqual([areas[n][col["animals"]] for n in areas], [["tiger"], ["tiger"]])
        self.assertEqual(areas["Papikonda National Park"][col["state"]], "AP")
        forest = dict(zip(doc["forest_columns"], doc["forests"][0]))
        self.assertEqual((forest["name"], forest["reserved"], forest["state"]), ("Khammam Reserved Forest", True, "TS"))
        animals = {a["id"]: a for a in doc["animals"]}
        self.assertEqual(list(animals), ["tiger", "elephant"])  # the lion has no sightings
        self.assertEqual((animals["tiger"]["records"], animals["tiger"]["areas"], len(animals["tiger"]["cells"])), (4, 2, 2))
        self.assertEqual(animals["elephant"]["areas"], 0)
        self.assertEqual([(z["name"], z["state"]) for z in doc["zoos"]],
                         [("Indira Gandhi Zoological Park", "AP"), ("Town Park", "TS")])

    def test_canals_and_falls(self):
        doc = self.doc["waters"]
        self.assertEqual([(c["name"], c["length_km"]) for c in doc["canals"]], [("Eluru Canal", 60)])
        self.assertEqual([(f["name"], f["state"], f["height_m"]) for f in doc["falls"]], [("Bogatha Falls", "TS", 15)])

    def test_towns(self):
        doc = self.doc["towns"]
        self.assertEqual([r[1:4] for r in doc["towns"]], [["Narsipatnam", 33_000, "AP"], ["Paderu", None, "AP"]])

    def test_transport(self):
        doc = self.doc["transport"]
        col = {c: k for k, c in enumerate(doc["station_columns"])}
        self.assertEqual([(r[col["code"]], r[col["state"]]) for r in doc["stations"]], [("VSKP", "AP"), ("KMT", "TS")])
        metro = doc["metros"][0]
        self.assertEqual((metro["name"], metro["state"], len(metro["lines"]), metro["length_km"]), ("Vizag Metro", "AP", 1, 15.0))
        self.assertEqual([s[0] for s in metro["stations"]], ["Beach Road"])  # not the stop 5 km off the line
        self.assertEqual([(h["name"], h["kind"], h["state"]) for h in doc["harbours"]],
                         [("Bheemili Fishing Harbour", "fishing", "AP")])  # the other is part of the Major Port

    def test_floods_have_their_own_file(self):
        doc = self.doc["floods"]
        by_code = dict(zip([r[0] for r in self.doc["counties"]["rows"]], doc["values"]))
        self.assertEqual((by_code[mini.VIZAG], by_code[mini.BHADRADRI]), (14.5, 9.0))  # its own, and its 2011 parent's
        self.assertEqual(doc["lens"]["values"][self.cell(82.4, 17.6)], 14.5)

    def test_landslide_ranks_have_their_own_file(self):
        doc = self.doc["landslides"]
        by_code = dict(zip([r[0] for r in self.doc["counties"]["rows"]], doc["values"]))
        self.assertEqual((by_code[mini.KHAMMAM], by_code[mini.BHADRADRI], by_code[mini.VIZAG]), (4, 4, None))  # its own, its 2011 parent's, not ranked

    def test_the_newest_survey_has_its_own_file(self):
        doc = self.doc["nfhs6"]
        row = dict(zip([r[0] for r in self.doc["counties"]["rows"]], doc["rows"]))
        self.assertEqual(row[mini.KHAMMAM], [0.2, -0.05, 0.995, 0.005, "district"])
        self.assertEqual(row[mini.BHADRADRI], [0.3, None, 0.92, None, "district"])  # no older figure: no change
        self.assertEqual(row[mini.VIZAG], [None] * 5)
        self.assertEqual(doc["states"]["TS"]["institutional_births_change"], 0)  # measured, and the same
        self.assertEqual(doc["nation"]["stunting_change"], -0.062)
        self.assertIsNone(doc["lenses"][0]["values"][self.cell(82.4, 17.6)])

    def test_more_lenses_have_their_own_file(self):
        doc = self.doc["more_lenses"]
        row = {r[0]: dict(zip(doc["columns"], x)) for r, x in zip(self.doc["counties"]["rows"], doc["rows"])}
        self.assertEqual((row[mini.BHADRADRI]["women_school10"], row[mini.BHADRADRI]["vaccinated"]), (0.4, None))  # too few children asked
        self.assertEqual((row[mini.BHADRADRI]["anaemia_women"], row[mini.VIZAG]["anaemia_women"]), (0.6, None))
        self.assertEqual({r["rented"] for r in row.values()}, {0.1})
        self.assertEqual((row[mini.BHADRADRI]["night_lights"], row[mini.VIZAG]["night_lights"]), (1.2, 3.0))
        lens = {x["id"]: x for x in doc["lenses"]}
        self.assertEqual(len(lens["rented"]["land"]), sum(o >= 0 for o in self.owner))
        self.assertEqual(lens["women_paid"]["states"], {"AP": None, "TS": 0.532})

    def test_newer_figures_have_their_own_file(self):
        doc = self.doc["newer"]
        for row, d in zip(doc["rows"], self.doc["counties"]["rows"]):
            self.assertAlmostEqual(row[0], 0.85, delta=0.16, msg=d[0])  # 100 people in a cell of 11 x 10.6 km
        lens = {x["id"]: x for x in doc["lenses"]}
        self.assertEqual(lens["unemployment"]["states"], {"AP": None, "TS": 0.04})
        self.assertEqual(doc["nation"]["women_at_work"], 0.388)
        self.assertEqual(len(lens["density_2025"]["land"]), sum(o >= 0 for o in self.owner))

    def test_people_since_1901(self):
        doc = self.doc["people_1901"]
        self.assertEqual((doc["districts"]["541"][0], doc["estimated"]), (900_000, {"541": [0]}))  # all that its state has
        self.assertIsNone(doc["districts"]["544"][0])

    def test_people_of_cities(self):
        c = self.cities["Khammam"]
        self.assertEqual((c["population"], c["population_2026"], c["employed"], c["literacy"], c["sex_ratio"]),
                         (260_000, round(260_000 * 1.1154), 104_000, 0.7, 923))
        self.assertEqual(c["workers"], 117_000)  # main and marginal

    def test_missing_is_null_never_zero(self):
        d = self.districts
        self.assertIsNone(d[mini.VIZAG]["stunting"])
        self.assertIsNone(d[mini.VIZAG]["nfhs_match"])
        self.assertIsNone(self.lens("stunting")[self.cell(82.4, 17.6)])
        self.assertEqual((d[mini.KHAMMAM]["stunting"], d[mini.BHADRADRI]["stunting"]), (0.25, 0.35))
        self.assertEqual(d[mini.BHADRADRI]["mpi_poor"], 0.04)  # the parent's
        self.assertIsNone(self.cities["Khammam"]["growth"])
        row = self.doc["citizens"]["cities"][self.cities["Khammam"]["id"]]
        self.assertIsNone(row["age"])
        self.assertIsNotNone(row["workforce"])
        for lens in self.doc["lenses"]["lenses"]:
            self.assertTrue(all(v is None for v, o in zip(lens["values"], self.owner) if o < 0), lens["id"])

    def test_gold_growth_and_ranks(self):
        ts, ap = self.states["TS"], self.states["AP"]
        self.assertEqual((ts["gdp"], ts["gdp_year"], ap["gdp"], ap["gdp_year"]), (16e12, "2024-25", 15e12, "2024-25"))
        self.assertEqual((ts["ranks"]["gold"], ap["ranks"]["gold"]), (1, 2))
        self.assertEqual((ts["pc_nsdp"], ap["pc_nsdp"]), (380_000, 266_000))
        self.assertEqual(self.doc["nation"]["nation"]["gdp"], 31e12)
        self.assertEqual((ts["growth"], ts["growth_years"], ts["population_2026"]), (0.1154, [2011, 2026], 2_900_000))
        self.assertAlmostEqual(self.cities["Khammam"]["gdp"], 16e12 * 260_000 / 2_600_000, delta=1)
        self.assertAlmostEqual(self.districts[mini.VIZAG]["gold"], 15e12, delta=1e8)

    def test_capitals(self):
        ts, ap = self.states["TS"]["capitals"], self.states["AP"]["capitals"]
        self.assertEqual([(c["name"], c["role"], c["city"]) for c in ts], [("Khammam", "capital", "28-502300000")])
        # the main capital first, then the second one; a capital that is no census city has a null city
        self.assertEqual([(c["name"], c["role"], c["city"]) for c in ap],
                         [("Visakhapatnam", "capital", "28-802947"), ("Paderu", "winter", None)])
        self.assertTrue(all(self.owner[c["cell"]] == 0 for c in ap))

    def test_cities(self):
        self.assertEqual([c["name"] for c in self.doc["cities"]], ["Visakhapatnam", "Khammam", "Kothagudem"])
        self.assertEqual([c["states"] for c in self.doc["cities"]], [["AP"], ["TS"], ["TS"]])
        vizag = self.cities["Visakhapatnam"]
        self.assertGreater(len(vizag["footprint"]), 1)  # over 10 lakh: built-up neighbours join, others do not
        built = self.doc["world"]["pct"]["developed"]
        self.assertTrue(all(built[c] >= 30 for c in vizag["footprint"] if c != vizag["cell"]))
        self.assertLess(len(vizag["footprint"]), 1 + sum(self.owner[n] >= 0 for n in self.grid.neighbours(vizag["cell"])))
        # A district belongs to the city on its hexes, or to the one that holds most of its people: Khammam holds 10% of 541's.
        self.assertEqual([self.districts[d]["city"] for d in (mini.KHAMMAM, mini.BHADRADRI)], ["28-502300000", "28-802900"])
        types = {n: self.doc["districts"]["cities"][c["id"]]["badge"] for n, c in self.cities.items()}
        self.assertEqual(types["Khammam"]["label"], "Knowledge city")
        self.assertIsNone(types["Visakhapatnam"])  # nothing stands out: "Diversified"

    def test_sites_and_networks(self):
        items = {i["type"]: i for i in self.doc["resources"]["items"]}
        self.assertEqual(set(items), {"coal_plant", "coal_mine", "gas", "bauxite", "wind", "refinery", "steel", "textile"})  # the 90 MW plant is under the threshold
        # the refinery's two rows are one site; the hand-placed factories have no figure
        self.assertEqual((items["refinery"]["value"], items["refinery"]["state"]), (15.0, "AP"))
        self.assertEqual((items["steel"]["value"], items["steel"]["state"], items["textile"]["state"]), (None, "AP", "TS"))
        national = self.doc["resources"]["summary"]["national"]
        self.assertEqual((national["refinery"]["value"], national["steel"]["value"], national["steel"]["count"]), (15, None, 1))
        self.assertEqual((items["gas"]["state"], self.owner[items["gas"]["cell"]]), ("AP", 0))  # offshore → its state's coast
        self.assertEqual((items["coal_mine"]["value"], items["coal_mine"]["state"]), (27000, "TS"))
        self.assertIsNone(items["bauxite"]["value"])
        self.assertEqual((self.states["AP"]["energy"]["total"], self.states["TS"]["energy"]["total"]), (2130, 0))
        self.assertEqual(items["wind"]["value"], 130)  # summed per hex
        inf = self.doc["infrastructure"]
        self.assertEqual([a["id"] for a in inf["airports"]], ["VTZ"])
        self.assertEqual({k: v for k, v in inf["ports"][0].items() if k not in ("x", "y", "cell")}, {
            "id": "Visakhapatnam", "name": "Visakhapatnam Port", "type": "coastal", "rank": 1, "tons": 82_000_000,
            "overseas": 60_000_000, "coastal": 22_000_000, "tons_prev": 81_000_000, "year": "2024-25", "state": "AP",
            "county": mini.VIZAG, "cbsa": "28-802947", "district": 0})
        self.assertEqual({k: inf["airports"][0][k] for k in ("hub", "passengers", "passengers_prev", "state", "cbsa")},
                         {"hub": "M", "passengers": 2_900_000, "passengers_prev": 2_800_000, "state": "AP", "cbsa": "28-802947"})
        self.assertTrue(inf["roads"] and inf["rail"])
        self.assertTrue(all(self.owner[a] >= 0 and self.owner[b] >= 0 for a, b, *_ in inf["roads"]))  # none in Sri Lanka
        self.assertIn("NH16", {r[3] for r in inf["roads"]})
        self.assertEqual({w["id"]: w["state"] for w in self.doc["wonders"]["wonders"]},
                         {"whc-1570": "TS", "np-papikonda": "AP", "nirf-IR-1": "AP"})

    def test_workers_are_compared_with_the_right_india(self):
        work = mini.interims()["census2011_b04"]["data"]["states"]["28"]
        urban = sum(v for k, v in work["urban"].items() if k != "main")
        self.assertAlmostEqual(self.doc["citizens"]["national"]["workforce"]["total"], urban, delta=20)  # cities: urban India
        row = self.doc["districts"]["counties"][mini.VIZAG]  # districts: rural and urban workers, against all of India
        self.assertAlmostEqual(row["emp"], 0.4 * 4_200_000, delta=20)
        kham = self.doc["districts"]["counties"][mini.KHAMMAM]
        lq = {d[0]: d[1] for d in kham["districts"]}
        self.assertTrue(lq)
        west_work = next(d for d in json.loads((self.interim / "_census_districts.json").read_text())["data"]["districts"]
                         if d["code"] == mini.KHAMMAM)["b04"]["total"]
        share = lambda rec: sum(rec[g] for g in ("information", "information_hhi", "education_health")) / sum(v for k, v in rec.items() if k != "main")  # noqa: E731
        self.assertAlmostEqual(lq["campus"], share(west_work) / share(work["total"]), delta=0.02)

    def test_hindi_names(self):
        d = self.doc["names_hi"]
        names = dict(zip((c["name"] for c in self.doc["world"]["counties"]), d["districts"]))
        self.assertEqual((names["Visakhapatnam"], names["Khammam"]), ("विशाखापत्तनम", None))
        self.assertEqual((d["places"], d["rivers"]), ({"Q30": "खम्मम मंदिर", "VTZ": "अल्लूरी सीताराम राजू अंतरराष्ट्रीय हवाई अड्डा"}, {}))  # the airport: written by hand in names_hi.py

    def test_land_lenses(self):
        east, trees = self.cell(82.4, 17.6), self.cell(81.0, 17.4)
        self.assertEqual([(self.lens("farmland")[c], self.lens("forest")[c]) for c in (east, trees)], [(1, 0), (0, 1)])

    def test_lenses(self):
        west, east = self.cell(80.1, 17.9), self.cell(82.4, 17.6)
        rel = self.lens("religion")
        self.assertEqual((counties.RELIGION_IDS[rel[west]], counties.RELIGION_IDS[rel[east]]), ("hindu", "christian"))
        coast = self.cell(83.2, 17.8)
        self.assertEqual((self.lens("cyclones")[coast], self.lens("cyclones")[west]), (1, 0))  # 0 here is a real zero
        self.assertEqual(self.lens("earthquakes")[self.cell(80.7, 17.8)], 1)
        # ten years 40% short in the west; in the east none (a real zero)
        world = json.loads((self.interim / "_world.json").read_text())["data"]
        dry = lenses.drought_counts(HexGrid(**world["grid"]), MapProjection(**world["projection"]), world["owner"], mini.interims()["cru_ts_rain"]["data"])
        self.assertEqual((dry[self.cell(80.0, 17.5)], dry[self.cell(82.5, 17.8)]), (10, 0))
        self.assertNotIn("droughts", [l["id"] for l in self.doc["lenses"]["lenses"]])  # worked out, not shown (lenses.HIDDEN)


def layer(src, name):
    return src[name]["data"]


class AwkwardIndiaTest(unittest.TestCase):
    """The same India with the odd cases of the real one: plants listed twice, sites and towns on the sea, gaps in the data."""

    @classmethod
    def setUpClass(cls):
        src = mini.interims()
        plants = layer(src, "wri_gppd")["plants"]
        plant = lambda name, mw, lon, lat, fuel: {**plants[0], "name": name, "mw": mw, "lon": lon, "lat": lat, "fuel": fuel}  # noqa: E731
        plants += [plant("KUNDANKULAM", 2000, 82.0, 18.1, "nuclear"), plant("Kudankulam", 1834, 83.0, 17.3, "nuclear"),
                   plant("NOWHERE", 3000, None, None, "coal"), plant("LONE WIND", 60, 80.2, 17.9, "wind"),
                   plant("BhSP1", 150, 80.1, 17.6, "solar"), plant("BhSP2", 120, 80.4, 17.6, "solar")]
        oil = layer(src, "ppac_oil_gas")
        oil["crude_tmt"] = {"Far": {"2024-25": 900.0, "2025-26": 500.0}}
        oil["positions"]["Far"] = {"name": "Far", "state": "TS", "lon": 83.6, "lat": 17.6, "offshore": True, "note": None}
        # Three more towns: one at Kothagudem's own point, one off the western edge, nearest to Telangana, and one off the east
        # coast that belongs to Telangana, which has no land near (like Puducherry, between hexes of Tamil Nadu and the sea).
        pca = layer(src, "census2011_pca")
        town = next(u for u in pca["uas"] if u["id"] == "28-802900")
        pca["uas"] += [{**town, "id": "28-802901", "name": "Palwancha (M)", "towns": ["Palwancha (M)"], "TOT_P": 110_000},
                       {**town, "id": "28-802902", "name": "Westport (M)", "towns": ["Westport (M)"], "TOT_P": 105_000},
                       {**town, "id": "28-802903", "name": "Seaport (M)", "towns": ["Seaport (M)"], "TOT_P": 104_000}]
        places = layer(src, "geonames_cities")["places"]
        spot = lambda name, lon, lat: {**places[0], "name": name, "ascii": name, "lon": lon, "lat": lat, "population": 100_000}  # noqa: E731
        places += [spot("Palwancha", 80.61889, 17.55107), spot("Westport", 79.75, 17.6), spot("Seaport", 83.55, 17.6)]
        # Earthquakes near every hex; no satellite pixels around 82.4E 18.0N.
        quake = layer(src, "usgs_earthquakes")["quakes"][0]
        layer(src, "usgs_earthquakes")["quakes"] = [{**quake, "id": f"q{k}", "lon": 80.0 + 0.6 * k, "lat": 17.6} for k in range(6)]
        wc = layer(src, "worldcover")
        for r in range(7, 13):
            wc["rows"][r] = wc["rows"][r][:31] + "." * 7 + wc["rows"][r][38:]
        tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(tmp.cleanup)
        with mock.patch.dict(cities.STATE_OF, {"28-802903": "IN-TS"}):
            cls.web, cls.interim = build_all(Path(tmp.name), src)
        cls.doc = {p.stem: json.loads(p.read_text()) for p in cls.web.glob("*.json")}
        cls.owner = cls.doc["world"]["owner"]

    cell = MiniIndiaTest.cell
    lens = MiniIndiaTest.lens
    proj = property(lambda self: MapProjection(*(self.doc["world"]["projection"][k] for k in ("min_x", "max_y", "margin"))))
    grid = property(lambda self: HexGrid(**self.doc["world"]["grid"]))

    def test_plants(self):
        items = {}
        for i in self.doc["resources"]["items"]:
            items.setdefault(i["type"], []).append(i)
        self.assertEqual([i["value"] for i in items["nuclear"]], [2000])  # listed twice: one station,
        self.assertEqual(items["nuclear"][0]["cell"], self.cell(83.0, 17.3))  # at the second row's position
        self.assertEqual([i["value"] for i in items["coal_plant"]], [2000])  # none without a position
        self.assertEqual([i["value"] for i in items["wind"]], [130])  # a 60 MW hex is under the threshold
        self.assertEqual([(i["name"], i["value"]) for i in items["solar"]], [("Bhadla Solar Park", 270)])  # one park over two hexes

    def test_an_offshore_field_goes_to_its_own_states_coast_with_the_latest_figure(self):
        oil = next(i for i in self.doc["resources"]["items"] if i["type"] == "oil")
        self.assertEqual((oil["value"], oil["state"], self.owner[oil["cell"]]), (500, "TS", 1))

    def test_towns(self):
        cities = {c["name"]: c for c in self.doc["cities"]}
        self.assertEqual(len({c["cell"] for c in cities.values()}), 6)  # no two share a hex
        self.assertEqual((cities["Westport"]["states"], self.owner[cities["Westport"]["cell"]]), (["TS"], 1))  # the nearest state
        self.assertEqual((cities["Seaport"]["states"], self.owner[cities["Seaport"]["cell"]]), (["TS"], 0))  # never left in the sea

    def test_gaps_are_null_and_hazard_colours_start_at_zero(self):
        gap = self.cell(82.45, 18.0)
        self.assertGreaterEqual(self.owner[gap], 0)
        self.assertEqual([self.lens(k)[gap] for k in ("forest", "farmland", "developed")], [None] * 3)
        quakes = next(l for l in self.doc["lenses"]["lenses"] if l["id"] == "earthquakes")
        self.assertGreater(min(v for v in quakes["values"] if v is not None), 0)
        self.assertEqual(quakes["domain"][0], 0)


class CrosswalkTest(unittest.TestCase):
    """2011 districts onto today's."""

    def districts(self, change=lambda src: None, **fixes):
        src = mini.interims()
        change(src)
        with tempfile.TemporaryDirectory() as tmp:
            _, interim = build_all(Path(tmp), src, {"world", "census_districts"}, **fixes)
            rows = json.loads((interim / "_census_districts.json").read_text())["data"]["districts"]
        return {r["code"]: {**r, "people": ((r["pca"] or {}).get("total") or {}).get("TOT_P")} for r in rows}

    def test_people_are_counted(self):
        d = self.districts()
        self.assertEqual({k: (r["people"], r["method"], r["people_match"]) for k, r in d.items()}, {
            mini.KHAMMAM: (1_400_000, "estimate", "counted"), mini.BHADRADRI: (1_200_000, "estimate", "counted"),
            mini.VIZAG: (4_200_000, "exact", "census")})

    def test_no_people_where_the_census_could_not_count(self):
        d = self.districts(lambda src: layer(src, "census2011_subdistricts").update(placed=[]), NO_DATA={mini.BHADRADRI})
        self.assertEqual((d[mini.BHADRADRI]["people"], d[mini.BHADRADRI]["method"], d[mini.KHAMMAM]["people"]), (None, None, 2_600_000))

    def test_an_outline_over_two_states_is_counted_once(self):
        def one_outline(src):
            for d in layer(src, "india_boundaries")["districts"]:
                if d["code"] != mini.KHAMMAM:
                    d.update(rings=mini.rect(80.5, 83.4), split_of="X")

        d = self.districts(change=one_outline, NO_DATA={mini.BHADRADRI, mini.VIZAG}, HOME={("28", "Visakhapatnam"): ("IN-TS", "Khammam")})
        a, b = d[mini.BHADRADRI]["area_km2"], d[mini.VIZAG]["area_km2"]
        self.assertAlmostEqual(a / (a + b), 0.9 / 2.9, delta=0.02)
        self.assertAlmostEqual((a + b) / d[mini.KHAMMAM]["area_km2"], 2.9 / 0.6, delta=0.1)


class MissingInputTest(unittest.TestCase):
    def test_a_state_without_gsdp_has_null_gold(self):
        src = copy.deepcopy(mini.interims())
        rbi = src["rbi_gsdp"]["data"]
        del rbi["gsdp"]["IN-TS"], rbi["pc_nsdp"]["IN-TS"]
        with tempfile.TemporaryDirectory() as tmp:
            web, interim = build_all(Path(tmp), src)
            states = {s["abbr"]: s for s in json.loads((web / "states.json").read_text())}
            cities = {c["name"]: c for c in json.loads((web / "cities.json").read_text())}
            rep = check.run(web, interim, quiet=True, builder_checks_=[], india=None)
        self.assertIsNone(states["TS"]["yields"]["gold"])
        self.assertIsNone(states["TS"]["ranks"]["gold"])
        self.assertEqual((cities["Khammam"]["gdp"], cities["Khammam"]["ranks"]["gold"]), (None, None))
        self.assertFalse(rep.failed, [m for lv, m in rep.lines if lv == "FAIL"])


if __name__ == "__main__":
    unittest.main()
