"""Corrected facts stay corrected: parks, dams, cities' districts, dates, Hindi spellings, and the lists to remember."""
import json
import re
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "web" / "data"


def read(name):
    return json.loads((DATA / f"{name}.json").read_text())


class Facts(unittest.TestCase):
    def test_parks(self):
        parks = {p["name"]: p["states"] for p in read("nature")["parks"]}
        self.assertEqual(sorted(parks["Pench National Park"]), ["MH", "MP"])
        self.assertFalse([p for p in parks if "Sanctuary" in p])
        self.assertTrue(100 <= len(parks) <= 112)

    def test_dams_on_their_river(self):
        dams = {}
        for d in read("waters")["dams"]:
            dams.setdefault(d["name"], []).append((d["state"], d["river"]))
        for name, want in {"Gandhi Sagar Dam": ("MP", "Chambal"), "Bansagar Dam": ("MP", "Son"), "Tehri Dam": ("UK", "Bhagirathi")}.items():
            self.assertEqual(dams[name], [want], name)

    def test_a_city_has_the_district_it_stands_in(self):
        c = next(c for c in read("cities") if c["name"] == "Tezpur")
        names = {d["code"]: d["name"] for d in read("world")["counties"]}
        self.assertEqual(names[c["district"]], "Sonitpur")

    def test_no_sultanate_building_before_the_sultanates(self):
        f = read("heritage")
        names = {s[0]: s[1] for s in f["sites"]}
        when = {names[i]: int(b[0]) for i, b in f["built"].items() if i in names and re.fullmatch(r"-?\d+", str(b[0] or ""))}
        early = [n for n, y in when.items() if y < 1190 and re.search(r"Masjid|Mosque|Sharqi|Tughla|Jaunpur", n)]
        self.assertEqual(early, [])

    def test_hindi_slips(self):
        bad = re.compile("उद्दान|बहूद्देशीय|अभ्यारण्य|जलाशय जलाशय")
        hits = [str(p) for d in ("web/js", "web/data") for p in (ROOT / d).rglob("*.js*") if bad.search(p.read_text(errors="ignore"))]
        self.assertEqual(hits, [])

    def test_lists(self):
        out = subprocess.run(["node", "--input-type=module", "-e", """
import { readFileSync } from "node:fs";
import { LISTS, asChapter, rowsOf } from "./web/js/ext/study/lists.js";
const out = {};
for (const l of LISTS) {
  const d = JSON.parse(readFileSync(`./web/data/${l.file}.json`));
  const rows = l.rows(d);
  out[l.id] = { n: rows.length, mp: rowsOf(l, rows, "MP").map((r) => r.name[0]), bad: rows.filter((r) => r.name.length !== 2 || !r.name[0] || !r.states).length };
}
console.log(JSON.stringify(out));"""], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(out.returncode, 0, out.stderr)
        got = json.loads(out.stdout)
        self.assertEqual({k for k, v in got.items() if v["bad"] or not v["n"]}, set())
        self.assertIn("Pench National Park", got["list-parks"]["mp"])


if __name__ == "__main__":
    unittest.main()
