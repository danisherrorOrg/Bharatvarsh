// The boat journeys (ext/waters/course.js), on small made-up rivers and on the built web/data, for tests/test_river_sail_js.py.
import { readFileSync } from "node:fs";
import { chooseStops, courseOf, joinParts, pointAt, stopsAlong, stretch } from "../../web/js/ext/waters/course.js";
import { createWaters } from "../../web/js/ext/waters/model.js";
import { RIVERS, speedOf, stayFor } from "../../web/js/ext/explore/sail.js";
import { makeGrid } from "../../web/js/hex.js";

const read = (f) => JSON.parse(readFileSync(new URL(`../../web/data/${f}.json`, import.meta.url)));
const raw = read("world"), cities = read("cities"), waters = createWaters(read("waters")), t = read("towns"), grid = makeGrid(raw.grid);
const towns = t.towns.map((r) => Object.fromEntries(t.columns.map((c, k) => [c, r[k]])));
const inIndia = (x, y) => { const c = grid.cellAt(x, y); return c >= 0 && raw.owner[c] >= 0; };

const line = { parts: [[100, 0, 200, 0], [0, 0, 100, 0], [230, 0, 300, 0], [500, 0, 600, 0], [100, 0, 120, 5]] };
const c = courseOf(line), cut = courseOf(line, (x) => x >= 50 && x <= 250);
const city = (id, x, y, population) => ({ id, name: id, x, y, population });
const stops = chooseStops(c, [city("Big", 150, 3, 2e6), city("Beside", 152, 1, 1e5), city("Far", 60, 40, 1e5)], [city("Town", 60, 2, 2e4), city("Dry", 260, 7, 2e4), city("Close", 158, 1, 3e4)]);

const real = {};
for (const n of RIVERS) {
  const course = courseOf(waters.riverById(`river:${n}`), inIndia), s = chooseStops(course, cities, towns);
  let jump = 0;
  for (let i = 1; i < course.cum.length; i++) jump = Math.max(jump, course.cum[i] - course.cum[i - 1]);
  real[n] = { km: Math.round(course.length), jump: Math.round(jump), stops: s.map((x) => x.city.name), ordered: s.every((x, i) => !i || x.at >= s[i - 1].at),
    ends: [course.pts.slice(0, 2), course.pts.slice(-2)].every(([x, y]) => inIndia(x, y)), seconds: Math.round(course.length / speedOf(course.length)) };
}
console.log(JSON.stringify({
  joined: joinParts(line.parts), length: c.length, cut: [cut.pts[0], cut.pts.at(-2)], short: courseOf({ parts: [[0, 0, 30, 0]] }),
  at: pointAt(c, 150), beyond: pointAt(c, 9999).slice(0, 2), stretch: stretch(c, 50, 150), none: stretch(c, 50, 50),
  stops: stops.map((s) => [s.city.name, s.town, s.also.map((x) => x.name)]), along: stopsAlong(c, [city("Big", 150, 3, 2e6)]).map((s) => [s.at, s.off]),
  stay: [stayFor(""), stayFor("x".repeat(1000))], real,
}));
