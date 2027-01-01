// The growth of cities and the place of the day, over the built web/data. Prints JSON for tests/test_small_touches_js.py.
import { readFileSync } from "node:fs";
import { grownOf, growthWords } from "../../web/js/ext/growth/model.js";
import { placeOn } from "../../web/js/ext/explore/placeOfDay.js";

const read = (n) => JSON.parse(readFileSync(new URL(`../../web/data/${n}.json`, import.meta.url)));
const growth = read("city_growth"), cities = read("cities"), file = read("place_of_day");
const city = (name) => cities.find((c) => c.name === name);
const day = (n) => new Date(Date.parse("2027-01-01") + n * 864e5).toISOString().slice(0, 10);
const id = (p) => `${p.layer}:${p.id}`;
const peaks = file.places.peak.length, round = Array.from({ length: peaks }, (_, k) => id(placeOn(file, day(3 * k + 1))));
console.log(JSON.stringify({
  kolkata: growthWords(growth, city("Kolkata")).figure, shrank: growthWords(growth, city("Machilipatnam")).figure,
  unknown: [grownOf(growth, city("Kollam")), growthWords(growth, city("Kollam")), grownOf(null, city("Kolkata"))],
  kinds: [0, 1, 2, 3].map((n) => placeOn(file, day(n)).kind),
  same: id(placeOn(file, day(40))) === id(placeOn(file, day(40))), early: Boolean(placeOn(file, "2026-12-01").fact),
  peaks, different: new Set(round).size, later: Boolean(placeOn(file, day(5000)).fact),
}));
