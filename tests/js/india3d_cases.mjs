// The 3D model of India without a page: model.js, content.js and figures.js against the real files. Prints JSON for tests/test_india3d_js.py.
import { readFileSync } from "node:fs";
const at = (p) => new URL(`../../web/${p}`, import.meta.url);
const load = (n) => JSON.parse(readFileSync(at(`data/${n}.json`), "utf8"));
const m = await import(at("js/ext/india3d/model.js")), c = await import(at("js/ext/india3d/content.js")), f = await import(at("js/ext/india3d/figures.js"));
const { project } = await import(at("js/ext/live/model.js"));
const { REGIONS } = await import(at("js/app/regionList.js"));
const { prepareWorld } = await import(at("js/world.js"));
const out = {};

const r = m.readRelief(load("relief")), outlines = load("outlines"), world = load("world"), mountains = load("mountains"), lenses = load("lenses").lenses;
const map = ([lon, lat]) => { const p = project(world.projection, lon, lat); return [p.x, p.y]; }, h = (lon, lat) => m.heightAt(r, ...map([lon, lat]));
out.heights = { delhi: h(77.21, 28.61), kolkata: h(88.36, 22.57), haridwar: h(78.16, 29.95), behindGhats: h(74.4, 16), eastDeccan: h(78.1, 16) };

const lines = m.borders(outlines, 0.7), rings = m.districtRings(lines, world.counties.length), where = m.districtIndex(rings, r.cols, r.rows, r.step);
const code = (lon, lat) => { const d = where.at(...map([lon, lat])); return d < 0 ? null : world.counties[d].name; };
out.places = [code(78.05, 27.18), code(74.8, 34.08), code(74.31, 35.92), code(74.35, 31.55), code(85.32, 27.72)];
const area = (l) => Math.abs(l.reduce((a, p, i) => { const q = l[(i + 1) % l.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
const top = m.prisms(lines, rings, world.counties.map((_, i) => i)).top;
let tri = 0;
for (let i = 0; i < top.length; i += 9) tri += Math.abs((top[i + 3] - top[i]) * (top[i + 7] - top[i + 1]) - (top[i + 6] - top[i]) * (top[i + 4] - top[i + 1])) / 2;
out.area = tri;

const mesh = m.groundMesh(r, 1);
let big = 0;
for (const i of mesh.index) if (i > big) big = i;
out.mesh = { points: mesh.pos.length / 6, big, triangles: mesh.index.length / 3 };

// Every name has a place in India, every text two languages.
const ranges = new Map(mountains.ranges.map((x) => [x.name, [x.x, x.y]])), regions = new Map(REGIONS.map((x) => [x[0], map([x[4], x[5]])]));
out.landforms = c.LANDFORMS.map((l) => { const [kind, name] = (l.from || "").split(":"), p = l.at ? map(l.at) : (kind === "range" ? ranges : regions).get(name); return [l.en, l.hi, Boolean(p)]; });
out.peaks = c.PEAKS.map((id) => mountains.peaks.find((p) => p.id === id)?.elev_m ?? null);
out.texts = [...c.LOOKS, ...c.CUTS].map((o) => [o.id, o.en, o.hi, ...o.text]);
out.cuts = Object.fromEntries(c.CUTS.map((cut) => {
  const line = m.profile(r, cut.way.map(map), (x, y) => where.at(x, y) >= 0);
  return [cut.id, { km: line.at(-1).km, top: Math.max(...line.map((p) => p.h ?? 0)), off: Math.max(...cut.names.map((n) => m.nearestOn(line, ...map([n[2], n[3]])).off)), rivers: m.crossings(line, r.rivers).map((x) => x.name) }];
}));
const line = m.profile(r, c.CUTS.find((x) => x.id === "peninsula").way.map(map), (x, y) => where.at(x, y) >= 0), near = (km) => line.reduce((a, p) => (Math.abs(p.km - km) < Math.abs(a.km - km) ? p : a)).h;
out.wall = { at60: Math.max(...line.filter((p) => p.km <= 66).map((p) => p.h)), at100: near(100), at480: near(480) };
const hi = load("names_hi").rivers;
out.riversWithoutHindi = r.rivers.map((x) => x.name).filter((n) => !hi[n] && !c.RIVERS_HI[n]);

const byId = new Map(lenses.map((l) => [l.id, l]));
out.figuresMissing = c.FIGURES.filter((id) => !f.isFigure(byId.get(id)));
out.address = ["land", "land.himalaya", "land.cut-plains", "figures.literacy", "figures.literacy.districts"].map((a) => c.writeAddress(c.readAddress(a)));
out.bad = [c.readAddress(""), c.readAddress(null), c.readAddress("sky")];

const w = prepareWorld(world, load("cities"), {}), figs = f.createFigures(w, load("counties"), load("states"));
const lit = figs.of(byId.get("literacy"), "states"), kl = world.states.findIndex((s) => s.abbr === "KL"), per = figs.of(byId.get("literacy"), "districts");
const gone = world.counties.map((_, i) => i).filter((i) => figs.uncounted(byId.get("literacy"), i));
out.figures = { kerala: lit.values[kl], rank: m.ranks(lit.values)[kl], year: lit.year(kl), uncounted: gone.map((i) => world.counties[i].name), theirs: gone.map((i) => per.values[i]) };
out.empty = c.FIGURES.filter((id) => ["states", "districts"].some((level) => figs.of(byId.get(id), level).values.filter((v) => v != null).length < 30));
out.ranks = m.ranks([3, null, 5, 3, 0]);
out.heightOf = [m.heightOf(0), m.heightOf(1)];

// The camera: a point of the ground is found again under its own pixel, and nothing is seen through a hill.
const v = m.view({ x: 0, y: 0, az: 0.4, tilt: 0.9, dist: 3000 }, 800, 600), q = v.project(120, -300, 10), back = m.hit(v.ray(q[0], q[1]), () => 10, 50);
out.back = [Math.round(back[0]), Math.round(back[1])];
const hill = (x, y) => (Math.abs(y + 100) < 20 ? 200 : 0);
out.hidden = [m.hidden([0, 0, 5], [0, -1000, 300], hill, 210), m.hidden([0, 0, 5], [0, 1000, 300], hill, 210)];
console.log(JSON.stringify(out));
