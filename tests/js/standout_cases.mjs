// What stands out about a district and which are like it, over the built web/data. Prints JSON for tests/test_standout_js.py.
import { readFileSync } from "node:fs";

const load = (n) => JSON.parse(readFileSync(new URL(`../../web/data/${n}.json`, import.meta.url)));
const hi = process.argv[2] === "hi";
if (hi) globalThis.location = { search: "?lang=hi" };
const { standouts } = await import("../../web/js/app/standout.js");
const world = load("world"), counties = load("counties"), lenses = load("lenses").lenses;
const app = { w: { raw: world }, data: { counties, nation: load("nation") }, lensById: new Map(lenses.map((l) => [l.id, l])) };
const m = standouts(app), at = (c) => counties.columns.indexOf(c), cell = (k, c) => counties.rows[k][at(c)];
const index = (name, state) => counties.rows.findIndex((r) => r[at("name")] === name && r[at("state")] === state);
const ks = counties.rows.map((_, k) => k), best = ks.map((k) => m.best(k)), like = ks.map((k) => m.like(k));
const none = ks.filter((k) => cell(k, "method") == null);
const parents = (k) => String(cell(k, "census_2011")).split(";");

// Every surprise once before one comes again, and the same seed the same order.
const size = [...m.pool().values()].flat().length, seen = new Set(), shown = [];
for (let i = 0; i < size; i++) shown.push(m.surprise(seen));
const again = m.surprise(seen);

const out = {
  silent: ks.filter((k) => !none.includes(k) && !best[k]).map((k) => cell(k, "name")),
  noCensus: none.map((k) => [best[k]?.key ?? null, like[k].length]),
  said: Object.fromEntries([["Dhubri", "AS"], ["Jaisalmer", "RJ"], ["Chennai", "TN"], ["Bijnor", "UP"], ["Jaipur", "RJ"], ["Mahe", "PY"], ["Dima Hasao", "AS"]].map(([n, s]) => [n, best[index(n, s)]?.text ?? null])),
  like: Object.fromEntries([["Jaisalmer", "RJ"], ["Bijnor", "UP"], ["Ludhiana", "PB"]].map(([n, s]) => [n, like[index(n, s)].map((x) => [cell(x.k, "name"), cell(x.k, "state"), x.shared])])),
  counts: [...new Set(like.filter((_, k) => !none.includes(k)).map((l) => l.length))],
  siblings: ks.filter((k) => like[k].some((x) => parents(x.k).some((c) => parents(k).includes(c)))).length,
  fromOneState: Math.max(...like.map((l) => Math.max(0, ...l.map((x) => l.filter((y) => cell(y.k, "state") === cell(x.k, "state")).length)))),
  odd: best.filter((b) => b && /NaN|undefined|null|Infinity|–/.test(b.text)).length,
  // A figure taken over from the district it was carved from is not its own.
  borrowed: ks.filter((k) => (cell(k, "nfhs_match") === "parent" && m.all(k).some((x) => x.key === "clean_fuel")) || (cell(k, "mpi_match") === "parent" && m.all(k).some((x) => x.key === "mpi_poor")) || (cell(k, "crops_match") === "parent" && m.all(k).some((x) => /^crop_/.test(x.key)))).length,
  estimatesRanked: ks.filter((k) => cell(k, "method") === "estimate" && m.all(k).some((x) => ["literacy", "tap_water", "farm"].includes(x.key) && /^.*(?:Only \d+ of|None of)/.test(x.text))).length,
  latin: hi ? [...new Set(best.filter(Boolean).map((b) => b.text).concat(like.flatMap((l) => l.flatMap((x) => x.shared))).flatMap((t) => t.match(/[A-Za-z]{2,}/g) || []))] : [],
  kinds: [...m.pool()].map(([key, l]) => [key, l.length]),
  surprises: { size, different: new Set(shown).size, again: shown.includes(again) },
};
console.log(JSON.stringify(out));
