// "Your city in 2050", over the built web/data, for tests/test_climate_2050.py. argv[2]: the language.
import { readFileSync } from "node:fs";
globalThis.location = { search: `?lang=${process.argv[2]}` };
const F = await import("../../web/js/ext/explore/futureModel.js");
const { creditFor } = await import("../../web/js/app/share.js");
const read = (f) => JSON.parse(readFileSync(new URL(`../../web/data/${f}.json`, import.meta.url)));
const doc = read("climate_2050"), cities = read("cities"), world = read("world"), places = F.placesOf(doc, cities, world);
const id = (n) => cities.find((c) => c.name === n).id, cityName = (i) => places.cityOf(i).name, twin = (n, way = "rise") => F.twinOf(places.get(id(n)).figures, way, n, cityName, doc);
const view = { measure: "hot", way: "rise", time: "2050", place: id("Delhi") }, lens = F.futureLens(view, doc, world.county), rain = F.futureLens({ ...view, measure: "rain" }, doc, world.county);
const fake = (at, own) => F.twinOf({ twin: { rise: { at, own } } }, "rise", "X", (i) => `C${i}`, doc);
const every = Object.keys(doc.cities).flatMap((k) => F.WAYS.map((w) => F.twinOf(doc.cities[k], w, "क", () => "ख", doc))).flatMap((t) => [t.text, t.ends]);
console.log(JSON.stringify({
  back: F.formatView(F.parseView(F.formatView(view), places.known)), district: places.get(world.counties.find((c) => c.name === "Churu").code).full,
  junk: [F.parseView("cold,rise,2050", places.known), F.parseView("hot,rise,2050,nowhere", places.known), F.parseView("", places.known)], noPast: F.parseView("rain,fall,past", places.known).time,
  delhi: F.figure(places.get(id("Delhi")).figures, view), rainPast: F.figure(places.get(id("Delhi")).figures, { measure: "rain", way: "fall", time: "past" }), rainNow: F.figure(places.get(id("Delhi")).figures, { measure: "rain", way: "fall", time: "now" }),
  twins: { Delhi: twin("Delhi"), Srinagar: twin("Srinagar") }, close: fake([[1, 1], [2, 1], [3, 1]], 2), own: fake([[1, 1], [2, 1], null], 0.5), rough: fake([[2, 2], [2, 2], [2, 2]], 3), none: fake([null, null, null], 1),
  lens: { agrees: world.county.every((d, i) => lens.values[i] === (d >= 0 ? doc.districts[d].hot[3][1] : null)), rain: Math.max(...rain.ofDistrict), credit: creditFor(lens) },
  words: [...new Set([...every, ...F.MEASURES.flatMap((m) => [m.name, m.long, m.unit, m.say(12), F.rangeText(m, [1, 2, 3]), F.rangeText(m, [1, 1, 1])]), ...Object.values(F.TIME_NAMES), ...Object.values(F.WAY_NAMES)])], cities: places.list.length,
}));
