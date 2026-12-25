// The illustrated city maps, for looking at the drawing. /dev/citymap.html?city=jodhpur&w=1600&x=…&y=…&z=… (z times larger around
// x, y), or ?art=1 for every landmark, ?art=any for the general drawings, ?art=charminar,station for some.
import { createKit } from "../js/ext/cityMap/art/kit.js";
import { drawLandmark, KINDS, LANDMARKS } from "../js/ext/cityMap/art/landmarks.js";
import { createScene } from "../js/ext/cityMap/scene.js";
import { styleOf } from "../js/ext/cityMap/regions.js";

const q = new URLSearchParams(location.search), c = document.getElementById("c"), ctx = c.getContext("2d");
if (q.get("art")) {
  const names = q.get("art") === "1" ? LANDMARKS : q.get("art") === "any" ? KINDS.flatMap((k) => ["a", "b", "f"].map((id) => [k, id])) : q.get("art").split(","), size = +q.get("w") || 300, cols = +q.get("cols") || 6;
  c.width = cols * size; c.height = Math.ceil(names.length / cols) * size;
  ctx.fillStyle = "#e3c391"; ctx.fillRect(0, 0, c.width, c.height);
  names.forEach((n, i) => {
    ctx.save(); ctx.translate(((i % cols) + 0.5) * size, (((i / cols) | 0) + 0.74) * size); ctx.scale(size / 118, size / 118);
    const k = createKit(ctx, { line: 0.4 });
    Array.isArray(n) ? drawLandmark(k, n[0], null, n[1]) : drawLandmark(k, n); ctx.fillStyle = "#222"; ctx.font = "5px sans-serif"; ctx.fillText(n, -56, 28); ctx.restore();
  });
  document.title = `done ${names.length} landmarks`;
} else {
  const city = q.get("city") || "jodhpur", w = +q.get("w") || 1600, z = +q.get("z") || 1;
  const s = createScene(...await fetch(`${q.get("from") || "../data/citymaps"}/${city}.json`).then((r) => r.json()).then((d) => [d, styleOf(d)]));
  const scale = (w / s.W) * z, h = Math.round((s.height * w) / s.W), [px, py] = s.project(+(q.get("x") ?? s.W / 2), +(q.get("y") ?? 0));
  c.width = w; c.height = h;
  const t0 = performance.now();
  s.draw(ctx, z === 1 ? { x0: 0, y0: s.top, scale, width: w, height: h } : { x0: px - w / 2 / scale, y0: py - h / 2 / scale, scale, width: w, height: h });
  ctx.getImageData(0, 0, 1, 1);
  document.title = `done ${Math.round(performance.now() - t0)} ms, ${s.items.length} items, ${w}x${h}`;
}
