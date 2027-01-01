"""India in the world: the World Bank's answers, the year to compare in, india_world.json, and the browser's ranks (needs Node)."""

import copy
import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

from pipeline.build import india_world as b
from pipeline.core.paths import WEB_DATA
from pipeline.sources.world_bank import INDICATORS, rows_of

SCRIPT = Path(__file__).parent / "js" / "india_world_cases.mjs"


class Pipeline(unittest.TestCase):
    def test_answers_of_the_api(self):
        self.assertEqual(rows_of('[{"pages": 1}, [{"value": 1}]]')[1], [{"value": 1}])
        for bad in ('[{"message": [{"id": "120"}]}]', '[{"pages": 2}, [{"value": 1}]]', '[{"pages": 1}, null]'):
            with self.assertRaises(ValueError):
                rows_of(bad)

    def test_the_year(self):
        full = {"IND": 5, "WLD": 200, **{f"C{k}": 100 - k for k in range(30)}}
        without = lambda *out: {c: v for c, v in full.items() if c not in out}  # noqa: E731
        self.assertEqual(b.year_of({"2023": full, "2024": full}, "total"), "2024")
        self.assertEqual(b.year_of({"2023": full, "2024": without("C0")}, "total"), "2023")  # the highest country has not reported yet
        self.assertEqual(b.year_of({"2023": full, "2024": without("C0")}, "each"), "2024")
        self.assertEqual(b.year_of({"2023": full, "2024": without("C25")}, "total"), "2024")
        self.assertEqual(b.year_of({"2023": full, "2024": without(*(f"C{k}" for k in range(20, 30)))}, "each"), "2023")
        few = without(*(f"C{k}" for k in range(5, 30)))
        self.assertEqual(b.year_of({"2023": full, "2024": few, "2025": few}, "each"), "2023")  # as few as the year before is not enough
        self.assertEqual(b.year_of({"2023": full, "2024": without("IND")}, "each"), "2023")
        self.assertEqual(b.year_of({"2023": full, "2024": without("WLD")}, "each"), "2023")

    def test_tidy(self):
        self.assertEqual([b.tidy(64.9434967, "share"), b.tidy(1463865525, "people"), b.tidy(3908963178796.46, "usd"), b.tidy(None, "usd"), b.tidy(0, "count")],
                         [0.649435, 1463865525, 3908960000000, None, 0])

    def test_measures_match_the_source(self):
        self.assertEqual({k for k, _, _ in b.MEASURES}, set(INDICATORS))


class File(unittest.TestCase):
    def test_check(self):
        doc = json.loads((WEB_DATA / "india_world.json").read_text(encoding="utf-8"))

        def said(change):
            d = copy.deepcopy(doc)
            change(d)
            with tempfile.TemporaryDirectory() as tmp:
                (Path(tmp) / "india_world.json").write_text(json.dumps(d), encoding="utf-8")
                return b.check(Path(tmp))[0]

        india = [c[0] for c in doc["countries"]].index("IN")
        self.assertEqual(said(lambda d: None)[0], "PASS")
        self.assertEqual(said(lambda d: d["countries"].pop(india))[0], "FAIL")
        self.assertIn("a figure is missing", said(lambda d: d["measures"][0]["values"].__setitem__(india, None))[1])
        self.assertIn("out of range", said(lambda d: d["measures"][7]["values"].__setitem__(0, 64))[1])
        self.assertIn("of the world", said(lambda d: d["measures"][2].update(world=1))[1])


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class Browser(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.got = {}
        for lang in ("en", "hi"):
            run = subprocess.run(["node", str(SCRIPT), lang], capture_output=True, text=True)
            assert run.returncode == 0, run.stderr
            cls.got[lang] = json.loads(run.stdout)

    def test_every_measure(self):
        for m in self.got["en"]["all"]:
            self.assertTrue(m["sorted"], m["key"])
            self.assertEqual(m["of"] + m["none"], len(self.got["en"]["countries"]))
            self.assertGreater(m["of"], 150, m["key"])
            self.assertNotRegex(m["india"] + m["last"], "NaN|undefined|–")
        by = {m["key"]: m for m in self.got["en"]["all"]}
        self.assertEqual((by["population"]["n"], by["area"]["n"]), (1, 7))
        self.assertAlmostEqual(by["population"]["share"], 0.178, delta=0.01)
        self.assertRegex(by["gdp"]["india"], r"^US\$[\d.]+ trillion$")
        self.assertIsNone(by["life"]["share"])

    def test_headlines(self):
        got = self.got["en"]
        self.assertEqual(got["top"][0], "population")
        self.assertIn("gdp_person", got["low"])
        self.assertFalse(set(got["top"]) & set(got["low"]))

    def test_ties_and_missing_figures(self):
        self.assertEqual(self.got["en"]["small"], {"places": [["LK", 1, 0], ["IN", 2, 1], ["NP", 2, 1]], "mean": 30, "share": 0.2, "none": ["JG"]})

    def test_names(self):
        for lang in ("en", "hi"):
            names = self.got[lang]["countries"]
            self.assertEqual(len(names), len(set(names)))
        self.assertIn("United States", self.got["en"]["countries"])
        for text in [*self.got["hi"]["countries"], *(m["about"] for m in self.got["hi"]["all"])]:
            self.assertRegex(text, "[\u0900-\u097f]")
        self.assertEqual([n for n in self.got["hi"]["countries"] if any(c.isascii() and c.isalpha() for c in n)], [])


if __name__ == "__main__":
    unittest.main()
