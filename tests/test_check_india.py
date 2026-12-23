"""check_india on the committed web/data: the real build passes, and each way of losing part of India fails."""

import copy
import json
import tempfile
import unittest
from pathlib import Path

from pipeline import check
from pipeline.core.paths import WEB_DATA

BUILT = all((WEB_DATA / f).exists() for f in check.web_outputs({}))


def col(docs, name):
    return docs["counties.json"]["columns"].index(name)


def set_column(docs, name, value):
    k = col(docs, name)
    for row in docs["counties.json"]["rows"]:
        row[k] = value


def swap_columns(docs, a, b):
    i, j = col(docs, a), col(docs, b)
    for row in docs["counties.json"]["rows"]:
        row[i], row[j] = row[j], row[i]


def swap_gsdp(docs, a, b):
    s = {x["abbr"]: x for x in docs["states.json"]}
    for get, k in ((lambda x: x, "gdp"), (lambda x: x["yields"], "gold")):
        get(s[a])[k], get(s[b])[k] = get(s[b])[k], get(s[a])[k]


def lose_people(docs, code_col_value, n):
    """n people gone from one district and from its state alike, so only the national sum can tell."""
    row = next(r for r in docs["counties.json"]["rows"] if r[col(docs, "name")] == code_col_value)
    row[col(docs, "population")] -= n
    next(s for s in docs["states.json"] if s["abbr"] == row[col(docs, "state")])["population"] -= n


@unittest.skipUnless(BUILT, "web/data is not built")
class CheckIndiaTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        docs = {f: json.loads((WEB_DATA / f).read_text()) for f in check.web_outputs({})}
        cls.ctx = check.check_world(check.Report(quiet=True), docs["world.json"])
        docs["world.json"] = {"rivers": docs["world.json"]["rivers"]}  # the rest is in ctx; keeps the copies below small
        docs["lenses.json"] = {"lenses": [{"id": l["id"], "values": l["values"] if l["id"] == "literacy" else []} for l in docs["lenses.json"]["lenses"]]}
        docs["sources.json"] = [{}]
        cls.text = json.dumps(docs)

    def fails(self, change=lambda docs, ctx: None):
        docs, ctx = json.loads(self.text), {**self.ctx, **{k: copy.copy(self.ctx[k]) for k in ("owner", "county", "states", "counties", "elev")}}
        change(docs, ctx)
        r = check.Report(quiet=True)
        check._guard(r, "India", check.check_india, docs, ctx, check.INDIA)
        return [m for lv, m in r.lines if lv == "FAIL"]

    def test_the_build_passes(self):
        self.assertEqual(self.fails(), [])

    def test_each_loss_fails(self):
        nation = lambda d: d["nation.json"]["nation"]  # noqa: E731
        first = lambda d: d["states.json"][0]  # noqa: E731
        no_data = lambda d: next(r for r in d["counties.json"]["rows"] if r[col(d, "method")] is None)  # noqa: E731
        cases = {
            "a state record missing": ("states and union", lambda d, c: c["states"].pop()),
            "a district record missing": ("district records", lambda d, c: c["counties"].pop()),
            "40 hexes foreign": ("area of the land", lambda d, c: [c["owner"].__setitem__(i, -2) for i in [i for i, o in enumerate(c["owner"]) if o == 17][:40]]),
            "no districts on the hexes": ("no district", lambda d, c: c.update(county=[-1] * len(c["county"]))),
            "two states swapped on the map": ("another state", lambda d, c: c.update(owner=[{9: 15, 15: 9}.get(o, o) for o in c["owner"]])),
            "a city in another state": ("cities on a hex", lambda d, c: d["cities.json"][0].update(cell=d["cities.json"][1]["cell"])),
            "a district's cell in another state": ("districts whose cell", lambda d, c: d["counties.json"]["rows"][0].__setitem__(col(d, "cell"), d["cities.json"][0]["cell"])),
            "only one 2011 parent listed": ("2011 districts", lambda d, c: [r.__setitem__(col(d, "census_2011"), (r[col(d, "census_2011")] or "").split(";")[0] or None) for r in d["counties.json"]["rows"]]),
            "a state with null people": ("without a population", lambda d, c: next(s for s in d["states.json"] if s["abbr"] == "LD").update(population=None)),
            "one small district's people gone": ("Σ districts population", lambda d, c: lose_people(d, "Nicobars", 36_842)),
            "nation population": ("nation.json population", lambda d, c: nation(d).update(population=1_210_000_000)),
            "states.json is null": ("Σ states", lambda d, c: d.update({"states.json": None})),
            "counties.json is null": ("", lambda d, c: d.update({"counties.json": None})),
            "nation yield 0": ("food", lambda d, c: nation(d)["yields"].update(food=0)),
            "state yields halved": ("science", lambda d, c: [s["yields"].update(science=s["yields"]["science"] // 2) for s in d["states.json"]]),
            "projection": ("population_2026", lambda d, c: nation(d).update(population_2026=1_300_000_000)),
            "district projection column": ("Σ districts population_2026", lambda d, c: set_column(d, "population_2026", 1)),
            "sc and st swapped": ("mean sc", lambda d, c: swap_columns(d, "sc", "st")),
            "science and culture swapped": ("science", lambda d, c: swap_columns(d, "science", "culture")),
            "density inverted": ("density", lambda d, c: set_column(d, "density", 1.0)),
            "gdp in lakh": ("outside", lambda d, c: nation(d).update(gdp=nation(d)["gdp"] / 1e5)),
            "gdp is not gold": ("yields.gold", lambda d, c: first(d)["yields"].update(gold=1)),
            "GSDP of Bihar and UP swapped": ("pc_nsdp", lambda d, c: swap_gsdp(d, "BR", "UP")),
            "town missing": ("agglomerations", lambda d, c: d["cities.json"].pop()),
            "small city": ("under", lambda d, c: d["cities.json"][-1].update(population=99_999)),
            "wrong capital": ("capital", lambda d, c: d["cities.json"][0].update(capital=True)),
            "a 2011 district lost": ("2011 districts", lambda d, c: d["counties.json"]["rows"][0].__setitem__(col(d, "census_2011"), None)),
            "people where the Census could not count": ("could not count", lambda d, c: no_data(d).__setitem__(col(d, "population"), 201_129)),
            "literacy column empty": ("literacy is null", lambda d, c: set_column(d, "literacy", None)),
            "a column of zeros": ("0 or null everywhere", lambda d, c: set_column(d, "car", 0)),
            "a lens missing": ("lenses not built", lambda d, c: d["lenses.json"]["lenses"].pop()),
            "no wonders": ("wonders", lambda d, c: d["wonders.json"].update(wonders=[])),
            "no roads": ("roads", lambda d, c: d["infrastructure.json"].update(roads=[])),
            "no age rows": ("age rows", lambda d, c: [v.update(age=None) for v in d["citizens.json"]["cities"].values()]),
            "a state renamed": ("names", lambda d, c: c["states"].__setitem__(0, {**c["states"][0], "name": "Pakistan"})),
            "no elevation": ("no elevation", lambda d, c: c.update(elev=[None] * len(c["elev"]))),
            "elevation in feet": ("highest hex", lambda d, c: c.update(elev=[round(e * 3.28) for e in c["elev"]])),
            "jobs all 0": ("jobs trade", lambda d, c: [s["jobs"].update(trade=0) for s in d["states.json"]]),
            "nation employed null": ("employed", lambda d, c: nation(d).update(employed=None)),
            "literacy 0": ("literacy outside", lambda d, c: first(d).update(literacy=0)),
            "a state's GSDP lost": ("without GSDP", lambda d, c: next(s for s in d["states.json"] if s["abbr"] == "LA").update(gdp=None)),
            "US dollars": ("currency", lambda d, c: d["nation.json"].update(currency="USD")),
            "metro false": ("metro", lambda d, c: d["cities.json"][0].update(metro=False)),
            "a column dropped": ("columns missing", lambda d, c: d["counties.json"]["columns"].__setitem__(col(d, "religion"), "x")),
            "a district without a name": ("no code, name", lambda d, c: d["counties.json"]["rows"][0].__setitem__(1, None)),
            "an empty lens": ("lens literacy", lambda d, c: next(l for l in d["lenses.json"]["lenses"] if l["id"] == "literacy").update(values=[None] * len(c["owner"]))),
            "a null row": ("too malformed", lambda d, c: d["counties.json"]["rows"].__setitem__(3, None)),
        }
        for label, (text, change) in cases.items():
            with self.subTest(label):
                fails = self.fails(change)
                self.assertTrue(any(text in m for m in fails), fails)

    def test_corrected_districts(self):
        """Districts the outlines once got wrong, against the census: unchanged ones, and one made from a sub-district."""
        doc = json.loads(self.text)["counties.json"]
        rows = {(r[col({"counties.json": doc}, "state")], r[1]): dict(zip(doc["columns"], r)) for r in doc["rows"]}
        self.assertEqual({k: (rows[k]["population"], rows[k]["census_2011"]) for k in [("LA", "Leh(Ladakh)"), ("LA", "Kargil")]},
                         {("LA", "Leh(Ladakh)"): (133_487, "003"), ("LA", "Kargil"): (140_802, "004")})
        for key, people in {("WB", "North Twenty Four Parganas"): 10_009_781, ("RJ", "Kota"): 1_951_014, ("BR", "Patna"): 5_838_465,
                            ("KA", "Bangalore Rural"): 990_923, ("AR", "Dibang Valley"): 8_004, ("ML", "East Jaintia Hills"): 122_939,
                            ("MN", "Jiribam"): 43_838, ("MN", "Imphal West"): 517_992, ("MN", "Imphal East"): 456_113 - 43_838}.items():
            self.assertEqual(rows[key]["population"], people, key)


class MalformedTest(unittest.TestCase):
    def test_malformed_files_are_fails_not_crashes(self):
        from test_check import dataset

        cases = {
            "nation.json": lambda w: w["nation.json"].update(yields=None),
            "counties.json": lambda w: w["counties.json"]["rows"].__setitem__(0, None),
            "cities.json": lambda w: w["cities.json"].__setitem__(0, None),
            "states.json": lambda w: w["states.json"].__setitem__(0, None),
            "lenses.json": lambda w: w["lenses.json"].update(lenses=None),
            "resources.json": lambda w: w["resources.json"].update(items=None),
            "sources.json": lambda w: w["sources.json"].__setitem__(0, None),
            "world.json": lambda w: w["world.json"].update(tables={"water": None, "relief": None, "cover": None}),
        }
        for name, change in cases.items():
            for india in (None, check.INDIA):
                web, interim = dataset()
                change(web)
                with self.subTest(name, india=bool(india)), tempfile.TemporaryDirectory() as tmp:
                    for f, doc in web.items():
                        (Path(tmp) / f).write_text(json.dumps(doc))
                    (Path(tmp) / "_world.json").write_text(json.dumps(interim["_world"]))
                    rep = check.run(Path(tmp), Path(tmp), quiet=True, builder_checks_=[], india=india)
                    self.assertTrue(any(name in m for lv, m in rep.lines if lv == "FAIL"), rep.lines)

    def test_a_file_holding_null_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            for f in ("states.json", "counties.json"):
                (Path(tmp) / f).write_text("null")
            rep = check.run(Path(tmp), Path(tmp), quiet=True, builder_checks_=[])
        fails = [m for lv, m in rep.lines if lv == "FAIL"]
        self.assertTrue({"states.json: holds no data (None)", "counties.json: holds no data (None)"} <= set(fails), fails)

    def test_a_pending_builders_file_may_be_missing(self):
        self.assertNotIn("wonders.json", check.web_outputs({"wonders.json": "Phase 9"}))
        with tempfile.TemporaryDirectory() as tmp:
            rep = check.run(Path(tmp), Path(tmp), quiet=True, builder_checks_=[], pending={"resources.json": "Phase 9"})
        self.assertFalse(any(m.startswith("resources.json: missing") for lv, m in rep.lines if lv == "FAIL"))
        self.assertTrue(any(m.startswith("wonders.json: missing") for lv, m in rep.lines if lv == "FAIL"))


if __name__ == "__main__":
    unittest.main()
