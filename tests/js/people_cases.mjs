// "People since 1901", over the built web/data, for tests/test_people_1901.py. argv[2]: the language.
import { readFileSync } from "node:fs";
globalThis.location = { search: `?lang=${process.argv[2]}` };
const P = await import("../../web/js/ext/moving/peopleModel.js");
const { creditFor } = await import("../../web/js/app/share.js");
const read = (f) => JSON.parse(readFileSync(new URL(`../../web/data/${f}.json`, import.meta.url)));
const doc = read("people_1901"), world = read("world"), counties = read("counties"), base = read("lenses").lenses.find((l) => l.id === "density");
const code = (n) => world.counties.find((c) => c.name === n).code, s = (place) => P.seriesOf(doc, world, place, counties.census_2011_names);
const lens = (y) => P.peopleLens(y, doc, base, world.county, counties), now = lens(2011), then = lens(1901);
const k = (n) => world.counties.findIndex((c) => c.name === n), texts = (x, place) => doc.years.flatMap((_, i) => [P.countText(x, i), P.changeText(x, i, doc.years), P.noteText(x, i, doc.years, place)]);
const words = [null, ...Object.keys(doc.states), ...(process.argv[2] === "hi" ? [] : [code("Tawang"), code("Kamle")])].flatMap((p) => { const x = s(p); return [x.name, P.sinceText(x, doc.years), P.formerText(x), ...texts(x, p)]; }).concat(doc.years.map((_, i) => P.extremesText(doc, world, i)), now.name, now.unit);
console.log(JSON.stringify({
  back: P.formatView(P.parseView("1951,RJ", doc, world)), district: P.parseView(`1951,${code("Jodhpur")}`, doc, world)?.place === code("Jodhpur"), junk: ["1950", "1951,XX", "", "1951,RJ,"].map((t) => P.parseView(t, doc, world)),
  same: now.values.every((v, h) => v == null || Math.abs(v - base.values[h]) <= Math.max(0.5, base.values[h] * 0.01)), filled: now.values.filter((v) => v != null).length, hexes: base.values.filter((v) => v != null).length,
  tawang: [then.ofDistrict[k("Tawang")], now.ofDistrict[k("Tawang")]], credit: creditFor(now), pair: Boolean(now.pair),
  india: [P.countText(s(null), 0), P.changeText(s(null), 2, doc.years), P.noteText(s(null), 2, doc.years, null), P.sinceText(s(null), doc.years)],
  assam: [P.countText(s("AS"), 8), P.noteText(s("AS"), 8, doc.years, "AS")], arunachal: [P.countText(s("AR"), 0), P.changeText(s("AR"), 6, doc.years), P.sinceText(s("AR"), doc.years)],
  kamle: [s(code("Kamle")).people[6], P.formerText(s(code("Kamle")))], extremes: P.extremesText(doc, world, 11), first: P.extremes(doc, 0), words: [...new Set(words)],
}));
