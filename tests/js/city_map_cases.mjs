// The illustrated city maps in Node: every city's scene is made from its file, without drawing it.
import { readFileSync } from "node:fs";
import { CITIES, readAddress, writeAddress } from "../../web/js/ext/cityMap/content.js";
import { createScene } from "../../web/js/ext/cityMap/scene.js";
import { STYLES } from "../../web/js/ext/cityMap/styles.js";
import { drawLandmark, LANDMARKS } from "../../web/js/ext/cityMap/art/landmarks.js";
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

const cities = {};
for (const { slug } of CITIES) {
  const data = JSON.parse(readFileSync(new URL(`../../web/data/citymaps/${slug}.json`, import.meta.url), "utf8"));
  const scene = createScene(data, STYLES[slug]), again = createScene(data, STYLES[slug]), ctx = paper();
  scene.draw(ctx, { x0: 0, y0: scene.top, scale: 0.4, width: scene.W * 0.4, height: scene.height * 0.4 });
  const line = (s) => s.items.map((i) => `${Math.round(i.sx)},${Math.round(i.sy)}`).join(" ");
  cities[slug] = { items: scene.items.length, same: line(scene) === line(again), calls: ctx.got.calls, bad: ctx.got.bad,
    noArt: data.places.filter((p) => p.art && !LANDMARKS.includes(p.art)).map((p) => p.art), marks: scene.items.filter((i) => i.mark).length, drawn: data.places.filter((p) => p.art).length,
    outside: data.places.filter((p) => { const [x, y] = scene.project(p.x, p.y); return x < 0 || x > scene.W || y < scene.top || y > scene.bottom; }).map((p) => p.id) };
}
const art = {};
for (const name of LANDMARKS) { const ctx = paper(); drawLandmark(createKit(ctx), name); art[name] = [ctx.got.calls, ctx.got.bad]; }

console.log(JSON.stringify({ list: CITIES, cities, art,
  address: [readAddress("jodhpur"), readAddress("jaipur.hawa-mahal"), readAddress("atlantis"), readAddress(null), writeAddress({ slug: "kochi", place: null }), writeAddress({ slug: "kochi", place: "vypin" })] }));
