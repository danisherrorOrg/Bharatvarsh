// "Cities growing since 1975", over the built web/data, for tests/test_built_up.py. argv[2]: the language.
import { readFileSync } from "node:fs";
globalThis.location = { search: `?lang=${process.argv[2]}` };
const M = await import("../../web/js/ext/built/model.js");
const { creditFor } = await import("../../web/js/app/share.js");
const read = (f) => JSON.parse(readFileSync(new URL(`../../web/data/${f}.json`, import.meta.url)));
const doc = read("built_up"), cities = read("cities"), world = read("world"), delhi = "07-500100000";
const back = (t) => { const v = M.parseView(t, doc); return v && M.formatView(v, doc.years); };
const lens = M.builtLens(doc, 9, world), most = M.spreadMost(doc, cities), series = doc.cities[delhi].built_km2;
const grey = [0, 0, 0, 255, 17, 17, 17, 255, 170, 170, 170, 255]; // never, by 1975, by 2020
console.log(JSON.stringify({
  addresses: ["india", "india,1990", `${delhi},1990`, `${delhi},2020`, "india,1991", "nowhere", "", "constructor"].map(back), dated: [M.parseView(delhi, doc).dated, M.parseView(`${delhi},1990`, doc).dated],
  says: [M.grown(series, 0, doc.years), M.grown(series, 9, doc.years)], most: most.map(([c, x]) => [c.name, x]),
  lens: { land: world.owner.every((o, i) => (lens.values[i] === null) === (o < 0)), top: Math.max(...lens.values), credit: creditFor(lens) },
  paint: [0, 9].map((s) => [...M.paintSteps(grey, s, new Uint8ClampedArray(12))]), bars: [6, 14, 39].map(M.barKm), cities: M.listOf(doc, cities).length,
  words: [M.grown(series, 0, doc.years), M.grown(series, 9, doc.years), M.timesText(2), lens.name, lens.unit],
}));
