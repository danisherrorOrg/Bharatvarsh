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


    def test_places_keep_their_true_position(self):
        text = (ROOT / "web" / "js" / "corrections.js").read_text(encoding="utf-8")  # laid over wonders.json as it loads
        x, y = json.loads(re.search(r"TRUE_PLACES = (\{.*?\});", text, re.S)[1])["whc-232"]
        self.assertLess(abs(x - 1346.0) + abs(y - 1096.5), 1)  # 28.593 N, 77.251 E, south of the middle of Delhi
        moved = [i for i in read("resources")["items"] if "at" in i]
        self.assertGreater(len(moved), 30)
        self.assertEqual([i["name"] for i in moved if i["at"] == [i["x"], i["y"]]], [])

    def test_famous_sights(self):
        f = read("heritage")
        by = {s[0]: dict(zip(f["columns"], s)) for s in f["sites"]}
        for q in ("Q1356352", "Q4141623", "Q7604504", "Q3345501", "Q10904104", "Q245347"):  # Victoria Memorial, Golconda, Statue of Unity …
            self.assertIn(q, by)
        names = {d["code"]: d["name"] for d in read("world")["counties"]}
        fort = next(s for s in by.values() if s["name"].startswith("Old Fort, Jumerati"))
        self.assertIn(list(names.values())[fort["district"]], ("Narmadapuram", "Hoshangabad"))
        self.assertEqual(f["built"]["Q179046"][0], "1571")

    def test_world_heritage_sites_found_once_are_still_named_as_such(self):
        """around.js LISTED_AS: the sites that the search file holds only under their heritage entry."""
        f = read("heritage")
        here, rows = {}, {r[1] for r in read("search")["rows"] if r[0] == "world_heritage"} - {"whc-255"}  # corrections.js TWICE
        for s in f["sites"]:
            here.setdefault(s[1].lower(), s[0])
        want = {here[x["name"].lower()] for x in read("wonders")["wonders"] if x["rule"] == "world_heritage" and x["id"] not in rows}
        line = re.search(r'LISTED_AS = new Set\("([^"]+)"', (ROOT / "web/js/app/around.js").read_text())[1]
        self.assertEqual(set(line.split()), want)

    def test_dams_and_names(self):
        w = read("waters")
        high = {d["name"]: d["height_m"] for d in w["dams"]}
        self.assertEqual((high["Nagarjuna Sagar Dam"], high["Koyna Dam"], high["Rihand Dam"]), (124, 103.2, 91.46))
        named = [c["name"] for c in w["canals"]] + [x[w["lake_columns"].index("name")] for x in w["lakes"]]
        self.assertEqual([n for n in named if n and re.search(r"pump ?house|water plant", n, re.I)], [])

    def test_facts_in_two_languages_and_nameless_sites(self):
        out = subprocess.run(["node", "--input-type=module", "-e", """
import { SITE_FACTS } from "./web/js/ext/heritage/siteFacts.js";
import { passStates } from "./web/js/ext/mountains/passFacts.js";
import { nameless, withNames } from "./web/js/app/nameless.js";
import { MONUMENTS, builderQuestions } from "./web/js/ext/study/monuments.js";
console.log(JSON.stringify({ ids: Object.keys(SITE_FACTS), bad: Object.entries(SITE_FACTS).filter(([, t]) => t.length !== 2 || !/[\u0900-\u097F]/.test(t[1])).map((e) => e[0]),
  zoji: passStates({ id: "Q867075", state: "JK" }), other: passStates({ id: "x", state: "SK" }),
  nameless: ["Ancient Mound", "Three high conical mounds of brick which are evidently the ruins of stupas", "Painted Rock Shelters, Buddhist stupas and other remains", "Agroha Mound", "Rani ki Vav", "A Temple"].map(nameless),
  only: withNames([{ name: "Ancient Mound" }]).length, n: MONUMENTS.length, dull: builderQuestions().filter((q) => new Set(q.a.map((a) => a[0])).size !== 4).length }));"""], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(out.returncode, 0, out.stderr)
        got = json.loads(out.stdout)
        have = {s[0] for s in read("heritage")["sites"]}
        self.assertEqual((got["bad"], [i for i in got["ids"] if i not in have]), ([], []))
        self.assertEqual((got["zoji"], got["other"]), (["JK", "LA"], ["SK"]))
        self.assertEqual(got["nameless"], [True, True, True, False, False, False])
        self.assertEqual((got["only"], got["dull"]), (1, 0))
        self.assertGreaterEqual(got["n"], 30)


if __name__ == "__main__":
    unittest.main()
