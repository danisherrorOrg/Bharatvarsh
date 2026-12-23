// The parts written after the retest (TODO.md Phase 16) that need no page. Prints JSON for tests/test_retest_js.py.
import { readFileSync } from "node:fs";
import { Camera } from "../../web/js/camera.js";
import { aliasOf, hindiAliasOf } from "../../web/js/app/aliases.js";
import { siteSources } from "../../web/js/app/placeActions.js";
import { readSetup, writeSetup } from "../../web/js/ext/advisors/views/explorer.js";
import { bigRivers } from "../../web/js/ext/explore/quizModel.js";

const load = (n) => JSON.parse(readFileSync(new URL(`../../web/data/${n}.json`, import.meta.url)));

const cam = new Camera(3000, 3200);
cam.resize(1000, 800);
cam.fit(0, 0, 3000, 3200);
const views = [[1e99, -1e99, 900], [-1e308, 1e308, -900], [NaN, NaN, NaN], [Infinity, -Infinity, Infinity], [1500, 1600, cam.fitScale * 2]].map(([x, y, s]) => {
  cam.fit(0, 0, 3000, 3200);
  const [ix, iy] = cam.inside(x, y), k = cam.clampScale(s);
  return [ix, iy, k].every(Number.isFinite) && ix >= 0 && ix <= 3000 && iy >= 0 && iy <= 3200 && k >= cam.minScale && k <= cam.maxScale;
});

const fields = new Set(["population", "literacy", "state"]);
const read = (t) => readSetup(t, ["states", "districts"], (l, k) => fields.has(k), (l, k) => k !== "state");
const setup = { level: "districts", cols: ["population", "literacy"], filters: [{ key: "population", op: ">", value: 1e6 }, { key: "state", op: "=", value: "Uttar Pradesh | ~,x" }], sort: { key: "literacy", dir: "asc" }, query: "Prayag, राज" };
const link = writeSetup(setup);

const waters = load("waters"), rivers = bigRivers(waters);
const spread = (r) => { // the longest step from one part to the nearest other part, km
  const pts = r.parts.map((p) => p.filter((_, i) => i % 6 === 0 || i === p.length - 1));
  return Math.max(0, ...pts.map((p, i) => Math.min(Infinity, ...pts.flatMap((q, j) => (i === j ? [] : p.flatMap(([x, y]) => q.map(([a, b]) => Math.hypot(a - x, b - y))))))).filter(Number.isFinite));
};
const kaveri = rivers.find((r) => r.name === "Kaveri"), xs = kaveri.parts.flat();
const g = load("world").projection;

console.log(JSON.stringify({
  views, link, back: read(link), setup,
  odd: [read("nonsense|x"), read(""), read("districts|population,made_up|made_up~gt~3|made_up~asc")],
  alias: [aliasOf("Prayagraj"), aliasOf("Ballari"), aliasOf("Gurugram"), aliasOf("Bengaluru Urban"), hindiAliasOf("Varanasi"), hindiAliasOf("Nowhere")],
  sources: [siteSources({ layer: "lakes", item: { kind: "river" } }), siteSources({ layer: "resources", item: { type: "steel" } }, { resources: { types: [{ id: "steel", source: "steel_plants" }] } }),
    siteSources({ layer: "heritage", item: { kind: "tomb" } }), siteSources({ layer: "nothing", item: {} })],
  rivers: rivers.length, far: rivers.filter((r) => spread(r) > 90).map((r) => r.name), kaveriNorth: Math.min(...xs.map((p) => p[1])), kaveriNamesakes: waters.rivers.filter((r) => r.name === "Kaveri").length, h: load("world").height, g,
}));
