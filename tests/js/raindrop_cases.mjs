// Follow a raindrop (ext/raindrop/), on a small made-up land and on the built web/data, for tests/test_raindrop_js.py.
import { readFileSync } from "node:fs";
import { chooseStops, pointAt } from "../../web/js/ext/waters/course.js";
import { createWaters } from "../../web/js/ext/waters/model.js";
import { createRain, smooth, stopsOf, tidyLegs } from "../../web/js/ext/raindrop/model.js";
import { endText, joinText, SPOTS } from "../../web/js/ext/raindrop/index.js";

const read = (f) => JSON.parse(readFileSync(new URL(`../../web/data/${f}.json`, import.meta.url)));

// Four squares of 2 km in a row: to the east, to the east, a river, the sea; below it a dry square and one over the border.
const small = createRain({ step_km: 2, unit: 0.5, india: [[0, 4], [0, 2]], flow: "22rsdP", ends: ["sea:Arabian Sea", "out:PK"], arms: [], joins: [[1, 1, [10, 8]], [-1]] },
  [{ name: "Brook", parts: [[5, 0, 5, 3]] }, { name: "Stream", parts: [[0, 6, 20, 6, 40, 6]] }]);
const a = small.drop(0.5, 1);

const waters = createWaters(read("waters")), rain = createRain(read("raindrop"), waters.rivers), cities = read("cities");
const go = (x, y) => {
  const j = rain.drop(x, y), stops = stopsOf(j, chooseStops(j.course, cities), pointAt);
  return { km: Math.round(j.course.length), wet: j.wet, rivers: [...new Set(j.legs.map((l) => l.name).filter(Boolean))], end: [j.end.kind, j.end.name], arm: j.arm,
    ordered: j.course.cum.every((k, i) => !i || k > j.course.cum[i - 1]) && stops.every((s, i) => !i || s.at >= stops[i - 1].at),
    stops: stops.map((s) => (s.join ? `${s.from}>${s.into}` : s.city.name)), says: [endText(j.end, { lake: "Pangong Tso" }).head, ...stops.filter((s) => s.join).map((s) => joinText(s, j.arm))].flat().every(Boolean) };
};
console.log(JSON.stringify({
  small: { pts: a.course.pts, legs: a.legs.map((l) => l.name), end: a.end }, dry: small.drop(1, 3).end, abroad: small.drop(3, 3).end, outside: small.drop(9, 9),
  smooth: smooth([[0, 0], [4, 0], [4, 4]]).length, same: smooth([[0, 0], [4, 0]]),
  tidy: tidyLegs([{ name: "A", from: 0, to: 50 }, { name: null, from: 50, to: 55 }, { name: "A", from: 55, to: 90 }, { name: "Sutluj", from: 90, to: 95 }, { name: "Sutlej", from: 95, to: 300 }]).map((l) => [l.name, l.from, l.to]),
  spots: SPOTS.map((s) => go(s[2], s[3])), cities: Object.fromEntries(["Bhopal", "Delhi", "Pune", "Nagpur", "Srinagar", "Guwahati", "Kochi", "Bikaner"].map((n) => { const c = cities.find((x) => x.name === n); return [n, go(c.x, c.y)]; })),
}));
