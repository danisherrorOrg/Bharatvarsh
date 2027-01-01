// "Better than expected" over the built web/data, for tests/test_beyond_js.py. argv[2]: the language.
import { readFileSync } from "node:fs";
globalThis.location = { search: `?lang=${process.argv[2]}` };
const { CHECKS, CLASSES, expect, gapLens, leastSquares, ranked } = await import("../../web/js/ext/advisors/core/beyondModel.js");
const { creditFor } = await import("../../web/js/app/share.js");
const read = (f) => JSON.parse(readFileSync(new URL(`../../web/data/${f}.json`, import.meta.url)));
const file = read("counties"), world = read("world"), sources = new Set(read("sources").map((s) => s.id));
const rows = file.rows.map((r) => Object.fromEntries(file.columns.map((c, j) => [c, r[j]])));
console.log(JSON.stringify({
  line: leastSquares([[0, 0], [1, 0], [0, 1], [2, 3]], [5, 7, 4, 6]), // y = 5 + 2a - b
  colours: CLASSES.map((c) => c.color), texts: [...CLASSES.map((c) => c.name), ...CHECKS.flatMap((c) => [c.label, c.name, c.says, c.limit])],
  checks: CHECKS.map((c) => {
    const res = expect(c, rows), list = ranked(res), lens = gapLens(c, res, world.county);
    return { id: c.id, key: c.key, good: c.good, ...res, of: res.of, list, credit: creditFor(lens), sources: lens.pair.every((p) => sources.has(p.source)),
      hexes: world.county.every((d, i) => lens.values[i] === (d >= 0 ? res.of[d]?.cls ?? null : null)) };
  }),
}));
