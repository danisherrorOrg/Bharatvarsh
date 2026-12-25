// The illustrated city maps in Node: the scenes of the first cities and of every tenth of the others are made and drawn on a paper that
// only looks at the numbers.
import { readFileSync } from "node:fs";
import { cityOf, findCities, KIND_NAMES, readAddress, writeAddress } from "../../web/js/ext/cityMap/content.js";
import { createScene } from "../../web/js/ext/cityMap/scene.js";
import { regionOf, styleOf } from "../../web/js/ext/cityMap/regions.js";
import { drawLandmark, KINDS, LANDMARKS } from "../../web/js/ext/cityMap/art/landmarks.js";
import { createKit } from "../../web/js/ext/cityMap/art/kit.js";

/** A canvas context that only looks at the numbers it is given. */
function paper() {
  const got = { calls: 0, bad: 0 };
  const ctx = new Proxy({}, {
    get: (_, name) => (name === "got" ? got : /^create.*Gradient$/.test(name) ? () => ({ addColorStop() {} }) : name === "measureText" ? () => ({ width: 10 })
      : (...a) => { got.calls++; if (a.some((v) => typeof v === "number" && !Number.isFinite(v))) got.bad++; }),
    set: (_, name, v) => { if (typeof v === "number" && !Number.isFinite(v) || /undefined|NaN/.test(String(v))) got.bad++; return true; },
  });
  return ctx;
}

const list = JSON.parse(readFileSync(new URL("../../web/data/citymaps.json", import.meta.url), "utf8")).cities;
const cities = {}, known = new Set([...LANDMARKS, ...KINDS]);
for (const { slug } of list.filter((c, i) => c.own || i % 10 === 0)) {
  const data = JSON.parse(readFileSync(new URL(`../../web/data/citymaps/${slug}.json`, import.meta.url), "utf8"));
  const scene = createScene(data, styleOf(data)), again = createScene(data, styleOf(data)), ctx = paper();
  scene.draw(ctx, { x0: 0, y0: scene.top, scale: 0.4, width: scene.W * 0.4, height: scene.height * 0.4 });
  const line = (s) => s.items.map((i) => `${Math.round(i.sx)},${Math.round(i.sy)}`).join(" ");
  cities[slug] = { items: scene.items.length, same: line(scene) === line(again), calls: ctx.got.calls, bad: ctx.got.bad,
    noArt: data.places.filter((p) => p.art && !known.has(p.art)).map((p) => p.art), marks: scene.items.filter((i) => i.mark).length, drawn: data.places.filter((p) => p.art).length,
    outside: data.places.filter((p) => { const [x, y] = scene.project(p.x, p.y); return x < 0 || x > scene.W || y < scene.top || y > scene.bottom; }).map((p) => p.id) };
}
const art = {};
for (const name of known) { const ctx = paper(); drawLandmark(createKit(ctx), name); art[name] = [ctx.got.calls, ctx.got.bad]; }

const found = (typed) => findCities(list, typed, (c) => (c.state === "GA" ? "Goa" : "")).slice(0, 3).map((c) => c.slug);
console.log(JSON.stringify({ cities, art, landmarks: LANDMARKS, kinds: KINDS, names: Object.keys(KIND_NAMES),
  regions: Object.fromEntries(list.map((c) => [c.state, regionOf(c.state)])),
  find: { pune: found("pune"), hindi: found("पुणे"), start: found("jai"), state: found("goa"), none: found("zzzz") }, byId: [cityOf(list, "jodhpur")?.slug, cityOf(list, "08-501600000")?.slug, cityOf(list, "atlantis")],
  address: [readAddress("jodhpur"), readAddress("jaipur.hawa-mahal"), readAddress("../x"), readAddress(null), writeAddress({ slug: "kochi", place: null }), writeAddress({ slug: "kochi", place: "vypin" })] }));
