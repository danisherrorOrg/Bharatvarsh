// "Where would suit you?", over the built web/data, for tests/test_suit_js.py. argv[2]: the language.
import { readFileSync } from "node:fs";
globalThis.location = { search: `?lang=${process.argv[2]}` };
const { formatWants, GROUPS, LEVELS, MEASURES, parseWants, places, START, suitLens, suitModel } = await import("../../web/js/ext/explore/suitModel.js");
const { withFloodColumn, withFloodLens } = await import("../../web/js/floods.js");
const { makeGrid } = await import("../../web/js/hex.js");
const { creditFor } = await import("../../web/js/app/share.js");
const read = (f) => JSON.parse(readFileSync(new URL(`../../web/data/${f}.json`, import.meta.url)));
const world = read("world"), floods = read("floods"), counties = withFloodColumn(read("counties"), floods);
const lenses = new Map(withFloodLens(read("lenses").lenses, floods).map((l) => [l.id, l]));
const model = suitModel({ lenses, counties, world, grid: makeGrid(world.grid), cities: read("cities") });
const names = model.rows.map((r) => r.name), find = (n) => names.indexOf(n), M = (id) => MEASURES.find((m) => m.id === id);
const top = (wants) => model.match(wants).top.map((k) => names[k]);
const mixed = model.match({ floods: 1, literacy: 3 }), only = model.match({ floods: 3, literacy: 2 }), gap = model.rows.findIndex((r) => r.flood_severity == null && r.literacy != null);
const lit = model.match({ literacy: 1 }), all = model.match(Object.fromEntries(MEASURES.map((m) => [m.id, 1]))), lens = suitLens(START, model.match(START), lenses, world.county);
console.log(JSON.stringify({
  places: { ties: places([0, 0, 0, 5, 9]), same: places([4, 4]), none: places([null, 1, 2]) },
  address: { back: formatWants(parseWants("rain-2,summer3")), junk: parseWants("x3,summer9,tree"), noOpposite: parseWants("summer-3"), none: parseWants("none"), empty: formatWants({}) },
  missing: MEASURES.filter((m) => !model.has(m)).map((m) => m.id),
  gap: { match: mixed.of[gap], alone: lit.of[gap], known: mixed.known[gap], asked: mixed.asked.length, tooFew: only.of[gap] },
  nothing: model.match({}).of.filter((v) => v != null).length, noDistricts: all.of.filter((v, k) => v != null && model.rows[k].method == null).length, ranked: all.of.filter((v) => v != null).length, districts: names.length,
  range: [Math.min(...all.of.filter((v) => v != null)), Math.max(...all.of.filter((v) => v != null))],
  cool: top({ summer: 3 }), literate: top({ literacy: 2 }), bestLiterate: model.rows.filter((r) => r.literacy != null).sort((a, b) => b.literacy - a.literacy).slice(0, 10).map((r) => r.name),
  wet: top({ rain: -3 }), dry: top({ rain: 3 }),
  says: { pune: model.say(M("city"), find("Pune")), coast: model.say(M("sea"), find("Jagatsinghapur")), shimla: model.say(M("hills"), find("Shimla")), agra: model.say(M("sea"), find("Agra")) },
  words: [...MEASURES.flatMap((m) => [m.name, m.other || "", m.note, model.say(m, find("Agra")) || ""]), ...LEVELS, ...GROUPS.map((g) => g[1])],
  lens: { id: lens.id, domain: lens.domain, agrees: world.county.every((d, i) => lens.values[i] === (d >= 0 ? lens.ofDistrict[d] : null)), credit: creditFor(lens) },
  flooded: creditFor(suitLens({ floods: 1, hills: 1 }, model.match({ floods: 1, hills: 1 }), lenses, world.county)), ids: MEASURES.map((m) => m.lens || m.far),
}));
