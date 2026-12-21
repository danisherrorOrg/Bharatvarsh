"""docs/DATA_CONTRACTS.md names what the builders write: district columns, lenses, resource types, yields, map files."""

import json
import re
import unittest

from pipeline import check
from pipeline.build import counties, districts, lenses, resources
from pipeline.build.economy import YIELD_KEYS
from pipeline.core.paths import ROOT

DOC = (ROOT / "docs" / "DATA_CONTRACTS.md").read_text(encoding="utf-8")


def section(title):
    return re.search(rf"^##+ {re.escape(title)}.*?(?=^##+ |\Z)", DOC, re.M | re.S).group()


class ContractTest(unittest.TestCase):
    def test_every_web_file_has_a_section(self):
        for name in check.web_outputs({}):
            self.assertIn(name, section(name))

    def test_district_columns(self):
        cols = re.search(r'"columns": (\[.*?\])', section("counties.json"), re.S).group(1)
        self.assertEqual(json.loads(cols), [f["key"] for f in counties.fields()])

    def test_lens_ids(self):
        rows = re.findall(r"^\| (`[^|]*) \|", section("lenses.json"), re.M)
        self.assertEqual({i for r in rows for i in re.findall(r"`(\w+)`", r)}, set(lenses.EXPECTED))

    def test_resource_types_in_rank_order(self):
        ids = section("resources.json").split("Type ids (rank order):")[1]
        at = [ids.find(f"`{t['id']}`") for t in resources.TYPES]
        self.assertNotIn(-1, at)
        self.assertEqual(at, sorted(at))

    def test_city_district_ids(self):
        rows = re.findall(r"^\| (\w+) \| ", section("districts.json"), re.M)
        self.assertEqual(rows[1:], [d["id"] for d in districts.CATALOG])

    def test_yields(self):
        self.assertEqual(check.YIELD_KEYS, YIELD_KEYS)
        for k in YIELD_KEYS:
            self.assertIn(f"**{k.capitalize()}**", section("nation.json"))


if __name__ == "__main__":
    unittest.main()
