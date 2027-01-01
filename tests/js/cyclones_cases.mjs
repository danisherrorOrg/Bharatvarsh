// The sums of "Cyclones year by year" (web/js/ext/explore/cyclonesModel.js) on made-up storms and on the built file, for tests/test_cyclones_js.py.
import { readFileSync } from "node:fs";
import { CHAPTERS } from "../../web/js/ext/study/chapters.js";
import { byYear, clockOf, distanceTo, gradeOf, kmh, nameOf, readStorms, spanText, stormAt, trackUntil } from "../../web/js/ext/explore/cyclonesModel.js";

const made = (id, start, points, name = null) => ({ id, year: +start.slice(0, 4), start, name, sea: "bay", peak_kt: Math.max(...points.map((p) => p[3])), over: [], points });
const [a, b, c] = readStorms({ gap_h: 24, storms: [
  made("a", "2001-05-01T00:00Z", [[0, 0, 0, 25], [10, 100, 0, 50], [20, 100, 100, 50]]),
  made("b", "2001-05-01T10:00Z", [[0, 0, 0, 40], [20, 200, 0, 40]], ["Bee", "बी"]),
  made("c", "2001-12-30T20:00Z", [[0, 0, 0, 40], [5, 50, 0, 40], [60, 900, 0, 30], [65, 950, 0, 30]]),
] });
const H = 3600e3, clock = clockOf([c, a, b]), t = (s, h) => s.t0 + h * H;
const file = JSON.parse(readFileSync(new URL("../../web/data/cyclones.json", import.meta.url))), storms = readStorms(file), years = byYear(storms, file.first_year, file.last_year);
const step = CHAPTERS.find((x) => x.id === "climate").steps.find((s) => s.cyclone);
console.log(JSON.stringify({
  grades: [33, 34, 47, 48, 64, 90, 119, 120].map(gradeOf), kmh: [115, 130, 140].map(kmh),
  hours: clock.hours, // a and b overlap: 30 hours; c: 65
  clock: [clock.at(0) === t(a, 0), clock.at(25) === t(a, 25), clock.at(31) === t(c, 1), clock.of(t(c, 1)), clock.at(1e6) === t(c, 65)], empty: clockOf([]).hours,
  at: [stormAt(a, t(a, 5)), stormAt(a, t(a, 20)), stormAt(a, t(a, 21)), stormAt(a, t(a, -1)), stormAt(c, t(c, 30)), stormAt(c, t(c, 60))],
  half: trackUntil(a, t(a, 15)), whole: trackUntil(a).map((r) => r.grade), legs: trackUntil(c).length, before: trackUntil(a, t(a, 0)).length,
  far: [distanceTo(a, 50, 7), distanceTo(c, 400, 0)],
  words: [nameOf(a), nameOf(a, 1), nameOf(b, 1), spanText(a), spanText(c)],
  real: { storms: storms.length, years: years.length, sum: years.reduce((n, y) => n + y.storms.length, 0), bay: storms.filter((s) => s.sea === "bay").length,
    seasons: storms.filter((s) => [4, 5, 6, 10, 11, 12].includes(+s.start.slice(5, 7))).length, step: step.text, plays: storms.some((s) => s.id === step.cyclone) },
}));
