// Prints what web/js/ext/explore/pyramidModel.js makes of data/ages.json, for tests/test_ages.py.
import { readFileSync } from "node:fs";
import { median, pyramids, reach, foot } from "../../web/js/ext/explore/pyramidModel.js";
import { addTexts, toHindi } from "../../web/js/i18n/index.js";
import { MORE_LENSES_HI } from "../../web/js/i18n/moreLenses.hi.js";

const load = (n) => JSON.parse(readFileSync(new URL(`../../web/data/${n}.json`, import.meta.url)));
const doc = load("ages"), c = load("counties"), s = load("sources").find((x) => x.id === "census_ages");
const rows = c.rows.map((r) => Object.fromEntries(c.columns.map((k, i) => [k, r[i]]))), all = pyramids(doc, rows);
const code = (state, name) => rows.find((d) => d.state === state && d.name === name).code;
const brief = (p) => ({ young: p.young, old: p.old, median: p.median, foot: p.foot, whole: p.whole, parents: p.parents?.length });
addTexts(MORE_LENSES_HI);
console.log(JSON.stringify({
  india: brief(all.get("IN")), kerala: brief(all.get("KL")), bihar: brief(all.get("BR")), idukki: brief(all.get(code("KL", "Idukki"))),
  sums: rows.map((d) => all.get(d.code)).filter(Boolean).every((p) => Math.abs(p.young + p.middle + p.old - 1) < 1e-9 && Math.abs(p.share.reduce((a, b) => a + b) - 1) < 1e-9),
  without: rows.filter((d) => !all.known(d.code)).length, changed: rows.filter((d) => all.get(d.code)?.whole === false).length, nowhere: all.known("XX"),
  median: median([10, 10, 0, 0], 2), feet: [[1, 0, 2, 1, 0, 2], [2, 0, 1, 2, 0, 1], [1, 0, 1, 1, 0, 1]].map((v) => foot(v, 3)), reach: reach({ share: [0.051, 0.02] }),
  noHindi: [s.title, s.publisher, s.description, s.vintage].filter((t) => !toHindi(t)),
}));
