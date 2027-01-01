// Prints what web/js/nearest.js makes of the built data, for tests/test_nearest.py.
import { readFileSync } from "node:fs";
import { addTexts, toHindi } from "../../web/js/i18n/index.js";
import { NEAREST_HI } from "../../web/js/i18n/nearest.hi.js";
import { nearestHtml, withNearestColumns, withNearestLenses } from "../../web/js/nearest.js";
import { districtFacts } from "../../web/js/ui/facts.js";

const load = (n) => JSON.parse(readFileSync(new URL(`../../web/data/${n}.json`, import.meta.url)));
const near = load("nearest"), lenses = load("lenses"), counties = load("counties");
const c = withNearestColumns(counties, near), l = withNearestLenses(lenses, near);
const row = (test) => { const r = c.rows.find((x) => test(Object.fromEntries(c.columns.map((k, i) => [k, x[i]])))); return Object.fromEntries(c.columns.map((k, i) => [k, r[i]])); };
const text = (d) => nearestHtml(d).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const jodhpur = row((d) => d.name === "Jodhpur"), at = l.groups.findIndex((g) => g.id === "distance");
addTexts(NEAREST_HI);
const said = [...near.lenses.flatMap((x) => [x.name, x.note, x.description]), ...near.fields.flatMap((f) => [f.label, f.description]), near.group.name];
console.log(JSON.stringify({
  group: l.groups.slice(at, at + 2).map((g) => g.id),
  without: withNearestColumns(counties, null) === counties && withNearestLenses(lenses, null) === lenses,
  twice: withNearestColumns(c, near) === c && withNearestLenses(l, near) === l,
  rest: counties.rows.every((r, i) => r.every((v, j) => v === c.rows[i][j])),
  columns: c.columns.length, rowLengths: [...new Set(c.rows.map((r) => r.length))],
  jodhpur: text(jodhpur), nicobars: text(row((d) => d.name === "Nicobars")), pok: text(row((d) => d.population == null)),
  facts: districtFacts(jodhpur, c.fields).find((g) => /nearest/.test(g.group)).rows.map((r) => r.label),
  noHindi: said.filter((t) => !toHindi(t)),
}));
