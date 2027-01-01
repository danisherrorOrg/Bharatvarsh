// "Better than expected" over the built web/data, for tests/test_beyond_js.py. argv[2]: the language.
import { readFileSync } from "node:fs";
globalThis.location = { search: `?lang=${process.argv[2]}` };
const { CHECKS, CLASSES, expect, gapLens, leastSquares, ranked, withSource } = await import("../../web/js/ext/advisors/core/beyondModel.js");
const { withSurvey6Columns } = await import("../../web/js/survey6.js");
const { creditFor } = await import("../../web/js/app/share.js");
const read = (f) => JSON.parse(readFileSync(new URL(`../../web/data/${f}.json`, import.meta.url)));
const nfhs5 = read("counties"), nfhs6 = withSurvey6Columns(nfhs5, read("nfhs6")), world = read("world"), sources = new Set(read("sources").map((s) => s.id));
const KEEP = ["tv", "urban", "method", "nfhs_match", "nfhs6_match", "literacy", "institutional_births", "stunting", "clean_fuel"];
const made = [nfhs5, nfhs6].map((file) => ({ fields: file.fields, rows: file.rows.map((r) => Object.fromEntries(file.columns.flatMap((c, j) => (KEEP.includes(c) ? [[c, r[j]]] : [])))) }));
const checks = made.flatMap(({ fields, rows }, k) => CHECKS.map((c) => [withSource(c, fields), rows, k]));
console.log(JSON.stringify({
  line: leastSquares([[0, 0], [1, 0], [0, 1], [2, 3]], [5, 7, 4, 6]), // y = 5 + 2a - b
  colours: CLASSES.map((c) => c.color), texts: [...CLASSES.map((c) => c.name), ...checks.flatMap(([c]) => [c.label, c.name, c.says, c.limit])],
  rows: made.map((m) => m.rows),
  checks: checks.map(([c, rows, k]) => {
    const res = expect(c, rows), list = ranked(res), lens = gapLens(c, res, world.county);
    return { id: `${c.id} ${c.source}`, source: c.source, year: c.year, says: c.says, table: k, key: c.key, good: c.good, ...res, of: res.of, list, credit: creditFor(lens), sources: lens.pair.every((p) => sources.has(p.source)),
      hexes: world.county.every((d, i) => lens.values[i] === (d >= 0 ? res.of[d]?.cls ?? null : null)) };
  }),
}));
