// Two measures in one map, over the built web/data, for tests/test_two_js.py. argv[2]: the language.
import { readFileSync } from "node:fs";
globalThis.location = { search: `?lang=${process.argv[2]}` };
const { bandOf, canCut, classText, CORNERS, districtValues, NINE, nine, pairLens, thirds } = await import("../../web/js/ext/explore/twoModel.js");
const { WORDS } = await import("../../web/js/ext/explore/twoWords.js");
const { withFloodColumn, withFloodLens } = await import("../../web/js/floods.js");
const { lensScale } = await import("../../web/js/world.js");
const { PATTERNS } = await import("../../web/js/ui/patterns.js");
const { creditFor } = await import("../../web/js/app/share.js");
const read = (f) => JSON.parse(readFileSync(new URL(`../../web/data/${f}.json`, import.meta.url)));
const world = read("world"), floods = read("floods"), file = withFloodColumn(read("counties"), floods);
const all = withFloodLens(read("lenses").lenses, floods), lenses = all.filter(canCut), by = (id) => lenses.find((l) => l.id === id);
const rows = file.rows.map((r) => Object.fromEntries(file.columns.map((c, j) => [c, r[j]]))), hexes = rows.map(() => []);
world.county.forEach((d, i) => { if (d >= 0) hexes[d].push(i); });
rows.forEach((r, k) => { if (!hexes[k].length) hexes[k].push(r.cell); });
const values = (id) => districtValues(by(id), rows, (k) => hexes[k]);
const pair = (a, b) => pairLens(by(a), by(b), nine(values(a), values(b)), world.county);
const two = pair("literacy", "sex_ratio"), c = two.classes, t = lensScale(two);
const lit = values("literacy"), sex = values("sex_ratio");
console.log(JSON.stringify({
  cut: { plain: thirds([5, 1, 3, 2, 6, 4]), zeros: thirds([0, 0, 0, 0, 0, 0, 1, 2, 3, 4]), same: thirds([7, 7, null]), few: thirds([1, 2]), none: thirds([null]) },
  offered: lenses.map((l) => l.id), left: all.filter((l) => !canCut(l)).map((l) => l.id), unsaid: lenses.filter((l) => !WORDS[l.id]).map((l) => l.id),
  sizes: lenses.map((l) => { const v = values(l.id), g = thirds(v); return [l.id, v.filter((x) => x != null).length, ...g.groups.map((x) => x?.n ?? 0)]; }),
  counts: c.counts, none: c.none, districts: rows.length, floodsNone: pair("floods", "literacy").classes.none,
  corner: rows.filter((_, k) => lit[k] >= c.a.groups[2].min && sex[k] <= c.b.groups[0].max).length,
  hexesAgree: world.county.every((d, i) => two.values[i] === (d >= 0 ? c.of[d] : null)),
  bands: NINE.map((_, k) => NINE.map((_, j) => j).filter((j) => t(j) >= bandOf(k)[0] && t(j) <= bandOf(k)[1])),
  corners: CORNERS.map((k) => classText(by("literacy"), by("sex_ratio"), k)), middle: classText(by("literacy"), by("mpi_poor"), 4),
  colours: NINE, patterns: PATTERNS, credit: creditFor(pair("literacy", "floods")), once: creditFor(pair("literacy", "sex_ratio")),
}));
