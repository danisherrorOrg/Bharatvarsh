// What the second group of visitors asked of the figures, for tests/test_tools_js.py.
import { readFileSync } from "node:fs";
import { asksOf } from "../../web/js/app/searchAsks.js";
import { rankWords, shortRank } from "../../web/js/app/rankWords.js";
import { withClimateColumns } from "../../web/js/climateColumns.js";
import { leadingOilseeds } from "../../web/js/app/oilseeds.js";
import { relationLine } from "../../web/js/ext/advisors/core/relation.js";
import { yearOf } from "../../web/js/ext/advisors/core/provenance.js";
import { mostlyEmpty } from "../../web/js/ext/explore/compareModel.js";
import { farmLines } from "../../web/js/ext/picture/posterModel.js";
import { futureCsv } from "../../web/js/ext/explore/futureModel.js";

const read = (f) => JSON.parse(readFileSync(new URL(`../../web/data/${f}.json`, import.meta.url)));
const raw = read("world"), lenses = new Map(read("lenses").lenses.map((l) => [l.id, l])), file = withClimateColumns(read("counties"), lenses, raw);
const rows = file.rows.map((r) => Object.fromEntries(file.columns.map((c, i) => [c, r[i]]))), d = (n) => rows.find((r) => r.name === n), m = d("Malkangiri"), k = rows.indexOf(m);
const mine = lenses.get("rainfall_recent").values.filter((_, i) => raw.county[i] === k);
console.log(JSON.stringify({
  asks: ["compare A and B", "a vs b", "pune and nagpur comparison", "things to see near agra", "growth of surat", "jammu and kashmir", "hospital near me", "delhi"].map((q) => asksOf(q)?.kind ?? null),
  level: asksOf("compare Agra district and Pune district"),
  short: [shortRank(rankWords(2, [1, 2, 3], { better: "good" })), shortRank("3rd highest of 36 states and territories")],
  rain: [m.rainfall_recent, Math.round(mine.reduce((a, b) => a + b, 0) / mine.length), yearOf(file.fields[file.columns.indexOf("rainfall_recent")])], widths: file.rows.every((r) => r.length === file.columns.length && r.length === file.fields.length),
  oil: Object.fromEntries([...leadingOilseeds(rows)].map(([n, s]) => [n, s[0]])),
  words: [0.32, -0.5, 0.65, 0.05].map((r) => relationLine({ r })), empty: [mostlyEmpty([{ values: [1, null] }, { values: [1, 2] }, { values: [null, 2] }]), mostlyEmpty([{ values: [1, 2] }])],
  farm: farmLines(d("Vidisha"), ["Betwa"]).map(([w]) => w), town: farmLines(d("Chennai")),
  csv: futureCsv({ full: "X", figures: { hot: [[1, 2, 3], [4, 5, 6], [7, 8, 9], [10, 11, 12]] } }).split("\r\n").slice(1, 5),
}));
