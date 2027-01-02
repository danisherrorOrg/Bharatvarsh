// Mountains: named peaks and passes (Wikidata) and the names of the mountain ranges and plateaus (Natural Earth),
// drawn over the hexes. Data: mountains.json, loaded after the first frame. The hexes' own height and relief do not
// change: they are ETOPO's, in world.json. A peak's card opens its 3D view (view3d.js; terrain3d.json lists them).
import { esc, int } from "../../format.js";
import { LABEL_FONT } from "../../world.js";
import { PRIO, weight } from "../../render/labels.js";
import { RANGES, slug } from "../../app/regionCards.js";
import { lang, pick, placeName, placeOf } from "../../i18n/index.js";
import { lazyData } from "../lazy.js";
import { passFact, passStates } from "./passFacts.js";
import { createMountains } from "./model.js";
import * as view3d from "./view3d.js";

const muted = (s) => `<span class="muted">${s}</span>`;
const markSize = (Rpx) => Math.max(9, Math.min(22, Rpx * 0.34)); // css px
const ft = (m) => int(Math.round(m * 3.28084 / 10) * 10);

function tip(p, stateName, has3d) {
  const lines = [`<b>${esc(placeOf(p.id, p.name))}</b> ${muted(p.kind === "peak" ? "Peak" : "Mountain pass")}`];
  if (p.elev_m != null) lines.push(`<b>${int(p.elev_m)} m</b> ${muted(`(${ft(p.elev_m)} ft)`)}`);
  else lines.push(muted("no height in the data"));
  const joins = p.kind === "pass" && passFact(p);
  if (joins) lines.push(esc(pick(...joins)));
  if (stateName) lines.push(esc(stateName));
  lines.push(muted("Wikidata"));
  if (has3d) lines.push(muted("Click for its facts and a 3D view"));
  return lines.join("<br>");
}

/** A summit: a small dark triangle, snow-capped above 5,000 m. (x, y) is the summit, size in css px. */
export function drawPeak(ctx, x, y, size, elev) {
  const h = size * 0.8, b = size * 0.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + b, y + h);
  ctx.lineTo(x - b, y + h);
  ctx.closePath();
  ctx.fillStyle = "#5b4330";
  ctx.fill();
  if (elev != null && elev >= 5000) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + b * 0.42, y + h * 0.42);
    ctx.lineTo(x, y + h * 0.33);
    ctx.lineTo(x - b * 0.42, y + h * 0.42);
    ctx.closePath();
    ctx.fillStyle = "#f6f3ea";
    ctx.fill();
  }
  ctx.lineWidth = Math.max(1, size * 0.08);
  ctx.strokeStyle = "rgba(255,244,220,.85)";
  ctx.stroke();
}

/** A pass: two arcs back to back, the map sign for a gap between two heights. */
export function drawPass(ctx, x, y, size) {
  const r = size * 0.42, gap = size * 0.16;
  ctx.lineCap = "round";
  for (const [lw, ink] of [[Math.max(3, size * 0.3), "rgba(255,244,220,.85)"], [Math.max(1.5, size * 0.14), "#6b3a22"]]) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = ink;
    ctx.beginPath();
    ctx.arc(x - gap - r, y, r, -Math.PI / 3, Math.PI / 3);
    ctx.moveTo(x + gap + r + r * Math.cos((2 * Math.PI) / 3), y + r * Math.sin((2 * Math.PI) / 3));
    ctx.arc(x + gap + r, y, r, (2 * Math.PI) / 3, (4 * Math.PI) / 3);
    ctx.stroke();
  }
}

const GREAT = ["Himalayas", "Western Ghats", "Deccan Plateau", "Eastern Ghats", "Vindhya Range", "Aravalli Range", "Satpura Range", "Karakoram", "Chota Nagpur Plateau", "Khasi Hills"];
function greatRanges(ranges, o, W, H) {
  GREAT.forEach((name, n) => {
    const r = ranges.filter((g) => g.name === name).sort((a, b) => b.length_km - a.length_km)[0];
    if (!r) return;
    const [x, y] = o.toScreen(r.x, r.y), steep = Math.abs(r.angle) > 0.7, c = Math.cos(r.angle) * r.length_km * o.s, q = Math.sin(r.angle) * r.length_km * o.s;
    const spots = []; // along the range: the long ones that run north to south turn with it, the others stay level
    for (const at of [0, -0.12, 0.12, -0.24, 0.24]) for (const dy of [0, -12, 12]) {
      const sx = x + c * at, sy = y + q * at + dy;
      if (sx > 40 && sy > 12 && sx < W - 40 && sy < H - 12) spots.push([sx, sy, steep && r.length_km > 1000 ? r.angle : 0]);
    }
    const px = o.app?.isMobile?.() ? 11 : 12.5;
    if (spots.length) o.labels.add({ text: name, said: pick(name.replace(/ Range$/, ""), RANGES[name]?.[0]), x: 0, y: 0, spots, size: px - 1, font: `700 ${px}px ${LABEL_FONT}`, fill: "#ffe7bd", stroke: "rgba(58,32,10,.92)", lw: 3.4, prio: 98.9 - n / 10 });
  });
}

/** has3d(peak) → true if the peak has a 3D view; open3d(peak) opens it (a button on the card). */
export function makeMountainLayers(m, on, stateName = () => "", has3d = () => false, open3d = null) {
  const visible = () => on() && !!m();
  const sig = () => (m() ? "m1" : "");

  const ranges = {
    id: "range-names", z: 61, // over the city tiles, under the water names
    visible, sig,
    draw(ctx, vp, w, o) {
      if (o.lens) return;
      o.screen();
      const W = (vp.x1 - vp.x0) * o.s, H = (vp.y1 - vp.y0) * o.s;
      // With "Mountains and rivers" and the whole country in view: the great ranges in one readable size, placed with the rivers' names.
      if (o.app?.state?.physical && o.Rpx < 14) return greatRanges(m().ranges, o, W, H);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      for (const r of m().ranges) {
        const len = r.length_km * o.s; // its length on screen
        const [x, y] = o.toScreen(r.x, r.y);
        if (x < -len || y < -len || x > W + len || y > H + len) continue;
        const hi = lang() === "hi" ? RANGES[r.name]?.[0] : null, text = hi || r.name.toUpperCase();
        const px = Math.max(10, Math.min(30, len / 22));
        ctx.font = `600 ${px.toFixed(1)}px ${LABEL_FONT}`;
        ctx.letterSpacing = hi ? "0px" : `${(px * 0.35).toFixed(1)}px`; // letter spacing breaks Devanagari
        const tw = ctx.measureText(text).width;
        if (tw > len * 1.15 || len > W * 6) { ctx.letterSpacing = "0px"; continue; } // too small to name, or zoomed far inside it
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(r.angle);
        ctx.strokeStyle = "rgba(255,240,210,.45)";
        ctx.lineWidth = Math.max(2, px * 0.18);
        ctx.strokeText(text, 0, 0);
        ctx.fillStyle = r.kind === "plateau" ? "rgba(92,62,34,.62)" : "rgba(84,50,26,.75)";
        ctx.fillText(text, 0, 0);
        ctx.restore();
        ctx.letterSpacing = "0px";
      }
    },
  };

  const marks = {
    id: "peaks", z: 64, minRpx: 3, // over the city tiles, beside the dams
    visible, sig,
    draw(ctx, vp, w, o) {
      if (o.lens) ctx.globalAlpha = 0.6; // a lens is on: the marks stay, quieter, and their names go
      const size = markSize(o.Rpx), list = m().shownAt(o.Rpx, w.grid.R, size);
      o.screen();
      const W = (vp.x1 - vp.x0) * o.s, H = (vp.y1 - vp.y0) * o.s;
      const seen = [];
      for (const p of list) {
        const [x, y] = o.toScreen(p.x, p.y);
        if (x < -size || y < -size || x > W + size || y > H + size) continue;
        if (p.kind === "peak") drawPeak(ctx, x, y - size * 0.4, size, p.elev_m);
        else drawPass(ctx, x, y, size);
        seen.push([p, x, y]);
      }
      ctx.globalAlpha = 1;
      if (o.Rpx < 9 || o.lens) return;
      for (const [p, x, y] of seen) {
        const peak = p.kind === "peak";
        o.labels.add({ text: p.elev_m != null ? `${p.name} ${int(p.elev_m)}` : p.name, said: `${placeOf(p.id, p.name)}${p.elev_m != null ? ` ${int(p.elev_m)}` : ""}`, x: x + size * 0.6, y, align: "left", size: 11,
          font: `${peak ? "600" : "italic 600"} 11px ${LABEL_FONT}`, fill: peak ? "#fff3d6" : "#f6dcc0", stroke: "rgba(40,26,12,.7)",
          prio: PRIO.PEAK - (peak ? 0 : 5) + (p.elev_m || 0) / 1000 });
      }
    },
    hit(x, y, Rpx) {
      const p = m().at(x, y, Rpx, marks.R, markSize(Rpx));
      return p && { kind: p.kind, data: p };
    },
    tooltip: (it) => tip(it.data, it.kind === "pass" || it.data.kind === "pass" ? passStates(it.data).map((s) => placeName(stateName(s))).join(", ") : stateName(it.data.state), it.kind === "peak" && has3d(it.data)),
    find: (id) => { const p = m() && [...m().peaks, ...m().passes].find((x) => x.id === id); return p ? { kind: p.kind, data: p } : null; },
    card: (it) => ({ id: it.data.id, x: it.data.x, y: it.data.y, district: it.data.district, wikidata: it.data.id, wikipedia: true, // rules in mountains.json
      actions: it.kind === "peak" && open3d && has3d(it.data) ? [{ label: "See it in 3D", icon: "hills", run: () => open3d(it.data) }] : [] }),
    R: 16,
  };
  return [ranges, marks];
}

export function install(app) {
  let model = null, on = false, passes = false, with3d = null; // with3d: terrain3d.json's peaks (id → model summit), once loaded
  const { w } = app;
  const stateName = (abbr) => w.raw.states.find((s) => s.abbr === abbr)?.name || "";
  const has3d = (p) => !!with3d && p.id in with3d;
  const open3d = (p) => view3d.open(p, stateName(p.state));
  const load = lazyData(app, "mountains", (d) => {
    model = createMountains(d);
    model.only(!on);
    app.mountains = model;
    app.loadData("terrain3d").then((t) => { with3d = t?.peaks || null; app.emit("layer", "terrain3d"); }, () => {});
  });
  const layers = makeMountainLayers(() => model, () => on || passes, stateName, has3d, open3d);
  layers[0].visible = () => on && !!model; // the ranges' names belong to the mountains alone
  layers[1].R = w.grid.R;
  layers[1].minRpx = 0; // the passes alone show from anywhere; with the peaks, from 3
  layers[1].sig = () => (model ? `m${on ? 1 : 0}` : "");
  for (const l of layers) app.registerStaticLayer(l);
  app.ui.addMapToggle({
    id: "mountains", label: "Mountains", icon: "terrain", default: true,
    title: "Named peaks and passes (Wikidata) and the names of mountain ranges and plateaus (Natural Earth)",
    get: () => on,
    set: (v) => { on = !!v; layers[1].minRpx = on ? 3 : 0; model?.only(!on); if (on) load(); app.requestDraw(); },
  });
  app.ui.addMapToggle({
    id: "passes", label: "Mountain passes", icon: "hills", title: "The mountain passes alone (Wikidata); with Mountains on, the peaks too",
    get: () => passes,
    set: (v) => { passes = !!v; if (passes) load(); app.requestDraw(); },
  });
  // A click on the name of a range opens its card. The name is as wide as ranges.draw() writes it, near enough.
  app.on("mapclick", (ev) => {
    if (!model || !on || app.mode || ev.city) return false;
    const [x, y] = app.cam.toWorld(ev.x, ev.y), s = app.cam.scale;
    const r = model.ranges.find((g) => {
      const len = g.length_km * s, px = Math.max(10, Math.min(30, len / 22)), wide = g.name.length * px * 1.05, c = Math.cos(g.angle), q = Math.sin(g.angle), dx = (x - g.x) * s, dy = (y - g.y) * s;
      return wide <= len * 1.15 && len <= app.cam.w * 6 && Math.abs(dx * c + dy * q) <= wide / 2 && Math.abs(dy * c - dx * q) <= px * 0.75;
    });
    if (!r) return false;
    app.openSite("ranges", slug(r.name));
    return true;
  });
  // Back closes the 3D view and leaves the card behind it (ext/explore/index.js, which is installed after this).
  app.on("extensions", () => app.explore?.addLoose({ get isOpen() { return view3d.isOpen(); }, close: view3d.close }));
  app.on("escape", () => (view3d.isOpen() ? (view3d.close(), true) : false));
}
