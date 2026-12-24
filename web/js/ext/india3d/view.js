// The screen of "India in 3D" (index.js opens it): the picture, its names, the controls and the panels. It draws only when something changed.
import { drawn, lang, pick, placeName } from "../../i18n/index.js";
import { esc, int } from "../../format.js";
import { parseHex, rampColor } from "../../color.js";
import { formatLensTick, formatLensValue } from "../../ui/lenses.js";
import { icon } from "../../ui/icon.js";
import { lensScale } from "../../world.js";
import { REGIONS } from "../../app/regionList.js";
import { project as toMap } from "../live/model.js";
import { CUTS, FIGURES, HEIGHTS, heightColor, LANDFORMS, LEGEND_AT, LOOKS, PEAKS, RIVERS_HI, STRETCH } from "./content.js";
import { createFigures, isFigure } from "./figures.js";
import { createDrawing } from "./gl.js";
import { createProfile } from "./profile.js";
import { borders, crossings, districtIndex, districtRings, edgeWall, fit, FOV, groundMesh, heightAt, heightOf, hidden, hit, nearestOn, PLINTH, prisms, profile, ranks, readRelief, shiftOf, view as cameraView } from "./model.js";

const TOP_M = 7500, TALL = 330; // the end of the colours; how high (km) a prism at the top of the lens's scale is
const BORDER_KM = 0.7; // borders are thinned to this
const RAD = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
let parts = null; // what is worked out from the files once, kept while the page is open

/** The ground, the borders and the shapes, from relief.json and outlines.json. */
function prepare(app, relief, outlines) {
  if (parts) return parts;
  const w = app.w, r = readRelief(relief), lines = borders(outlines, BORDER_KM), rings = districtRings(lines, w.raw.counties.length);
  const india = districtRings(lines.filter((l) => l.b < 0).map((l) => ({ a: 0, b: -1, points: l.points })), 1)[0];
  const where = districtIndex(rings, r.cols, r.rows, r.step), box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const ring of india) for (const [x, y] of ring) { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
  const mid = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
  const rim = india.flat().filter((_, i) => i % 9 === 0).map(([x, y]) => [x - mid[0], mid[1] - y]);
  return (parts = { r, lines, rings, india, where, mid, rim, outlines, edge: edgeWall(lines, r) });
}

export function createView(app, { onClose, onChange }) {
  const w = app.w, reduce = matchMedia("(prefers-reduced-motion: reduce)").matches, t0 = performance.now();
  const state = { mode: "land", look: null, section: null, lens: "density", level: "states", stretch: 20 };
  const cam = { x: 0, y: 0, az: 0, tilt: 0.9, dist: 6500 }, timing = {};
  let p = null, ground = null, figures = null, values = null, sums = null, line = null, marker = null, picked = null, pointed = -1;
  let grow = 1, stretch = state.stretch, spin = false, raf = 0, alive = true, W = 1, H = 1, dpr = 1, now = null, started = false, moves = [], last = 0;

  // ---------------------------------------------------------------- the page
  const el = document.createElement("section");
  el.id = "india3d";
  el.className = "i3";
  el.dataset.en = ""; // every text here is in both languages already
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-label", pick("India in 3D", "3D में भारत"));
  const chip = (attr, id, text) => `<button type="button" class="chip" data-${attr}="${id}" aria-pressed="false">${esc(text)}</button>`;
  const say = (o) => pick(o.en, o.hi);
  const groups = (app.data.lenses?.groups || []).map((g) => ({ name: drawn(g.name), list: FIGURES.map((id) => app.lensById.get(id)).filter((l) => l?.group === g.id) })).filter((g) => g.list.length);
  el.innerHTML = `
    <canvas class="i3-gl" tabindex="0" role="application" aria-label="${pick("The model. Arrow keys turn and tilt it, Shift with the arrows moves it, plus and minus zoom.", "मॉडल। तीर वाली कुंजियां इसे घुमाती और झुकाती हैं, Shift के साथ खिसकाती हैं, + और − से पास-दूर होता है।")}"></canvas>
    <canvas class="i3-names" aria-hidden="true"></canvas>
    <header class="i3-head">
      <h2 tabindex="-1">${pick("India in 3D", "3D में भारत")}</h2>
      <div class="i3-modes" role="group" aria-label="${pick("What stands up", "क्या उठा हुआ दिखे")}">
        <button type="button" data-mode="land" aria-pressed="true">${icon("hills", "⛰", { size: 16 })}<span>${pick("Land", "ज़मीन")}</span></button>
        <button type="button" data-mode="figures" aria-pressed="false">${icon("g-prosperity", "▮", { size: 16 })}<span>${pick("Figures", "आंकड़े")}</span></button>
      </div>
      <button type="button" class="icon-btn i3-close" aria-label="${pick("Close the 3D view", "3D दृश्य बंद करें")}" title="${pick("Back to the map (Esc)", "नक्शे पर वापस (Esc)")}">${icon("close", "✕", { size: 13 })}</button>
    </header>
    <div class="i3-side panel">
      <div data-for="land">
        <div class="i3-row" role="group" aria-labelledby="i3-st"><b id="i3-st">${pick("Heights stretched", "ऊंचाई बढ़ाकर")}</b><span class="i3-chips">${STRETCH.map((x) => chip("stretch", x, `×${x}`)).join("")}</span></div>
        <p class="i3-small" data-true></p>
        <div class="i3-legend" role="img" aria-label="${pick("Colours of the ground by height, from green at the sea to white above 6,000 metres", "ऊंचाई के रंग: समुद्र के पास हरा, 6,000 मीटर के ऊपर सफ़ेद")}"><i></i><div class="i3-ticks">${LEGEND_AT.map((h) => `<span style="left:${(Math.sqrt(h / TOP_M) * 100).toFixed(1)}%">${int(h)}${h === LEGEND_AT.at(-1) ? ` ${pick("m", "मी")}` : ""}</span>`).join("")}</div></div>
        <div class="i3-row i3-cuts" role="group" aria-labelledby="i3-ct"><b id="i3-ct">${pick("Cut across India", "भारत को काटकर देखें")}</b><span class="i3-chips">${CUTS.map((c) => chip("cut", c.id, say(c))).join("")}</span></div>
      </div>
      <div data-for="figures" hidden>
        <label class="i3-row"><b>${pick("Height and colour show", "ऊंचाई और रंग में")}</b>
          <select class="i3-lens">${groups.map((g) => `<optgroup label="${esc(g.name)}">${g.list.map((l) => `<option value="${l.id}">${esc(drawn(l.name))}</option>`).join("")}</optgroup>`).join("")}</select></label>
        <div class="i3-row" role="group" aria-label="${pick("Places", "जगहें")}"><span class="i3-chips">${chip("level", "states", pick("States", "राज्य"))}${chip("level", "districts", pick("Districts", "ज़िले"))}</span></div>
        <div class="i3-legend"><i></i><div class="i3-ticks"></div></div>
        <p class="i3-small" data-about></p>
      </div>
    </div>
    <div class="i3-note panel" hidden aria-live="polite"></div>
    <div class="i3-cut panel" hidden></div>
    <nav class="i3-looks" aria-label="${pick("Viewpoints", "देखने की जगहें")}"><button type="button" class="chip" data-home aria-pressed="false">${pick("Whole of India", "पूरा भारत")}</button>${LOOKS.map((l) => chip("look", l.id, say(l))).join("")}</nav>
    <div class="i3-tools" role="group" aria-label="${pick("The view", "दृश्य")}">
      <button type="button" data-do="in" aria-label="${pick("Closer", "पास")}" title="${pick("Closer (+)", "पास (+)")}">+</button>
      <button type="button" data-do="out" aria-label="${pick("Farther", "दूर")}" title="${pick("Farther (−)", "दूर (−)")}">−</button>
      <button type="button" data-do="north" aria-label="${pick("North up", "उत्तर ऊपर")}" title="${pick("North up (N)", "उत्तर ऊपर (N)")}"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M12 2l4.2 10H7.8z" fill="#e0604c"/><path d="M12 22l4.2-10H7.8z" fill="#d9ceb0"/></svg></button>
      <button type="button" data-do="home" aria-label="${pick("Reset the view", "दृश्य शुरू जैसा करें")}" title="${pick("Reset (H)", "शुरू जैसा (H)")}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11.5 12 5l8 6.5M6.5 10v9h11v-9"/></svg></button>
      <button type="button" data-do="spin" aria-pressed="false" title="${pick("Turn slowly by itself", "अपने आप धीरे-धीरे घूमे")}">${pick("Turn", "घुमाएं")}</button>
    </div>
    <div class="i3-tip tooltip" hidden></div>
    <p class="i3-hint">${matchMedia("(pointer: coarse)").matches ? pick("One finger turns · two fingers move and zoom · tap a place", "एक उंगली से घुमाएं · दो से खिसकाएं और पास लाएं · जगह छुएं") : pick("Drag to turn · Shift-drag to move · scroll to zoom · click a place", "खींचकर घुमाएं · Shift दबाकर खिसकाएं · स्क्रॉल से पास-दूर · जगह पर क्लिक करें")}</p>
    <p class="i3-wait" role="status">${pick("Raising the mountains…", "पहाड़ उठाए जा रहे हैं…")}</p>
    <p class="i3-credit">${pick("Heights", "ऊंचाई")}: <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Terrain Tiles</a> (SRTM, GMTED2010: USGS; ETOPO1: NOAA) · ${pick("Borders", "सीमाएं")}: geoBoundaries · ${pick("Rivers", "नदियां")}: © OpenStreetMap contributors</p>`;
  const $ = (s) => el.querySelector(s), canvas = $(".i3-gl"), names = $(".i3-names"), ink = names.getContext("2d");
  const note = $(".i3-note"), cutBox = $(".i3-cut"), tip = $(".i3-tip"), wait = $(".i3-wait"), opener = document.activeElement;
  document.body.append(el);
  document.body.classList.add("i3-on");
  const behind = [...document.body.children].filter((c) => c !== el && c.id !== "toast" && c.id !== "announce" && !c.inert);
  for (const c of behind) c.inert = true;
  $(".i3-head h2").focus({ preventScroll: true });
  $("[data-for=land] .i3-legend i").style.background = `linear-gradient(90deg, ${HEIGHTS.map(([h, c]) => `${c} ${(Math.sqrt(Math.min(1, h / TOP_M)) * 100).toFixed(1)}%`).join(", ")})`;

  const gl = createDrawing(canvas, { onLost: () => say3(pick("The graphics were interrupted. One moment…", "ग्राफ़िक्स रुक गए। एक पल…")), onBack: () => { say3(null); request(); } });
  function say3(text, stay = false) { wait.hidden = !text; wait.textContent = text || ""; wait.classList.toggle("stay", stay); }

  // ---------------------------------------------------------------- the camera
  const phone = () => matchMedia("(max-width: 700px)").matches;
  /** The part of the picture that no panel covers, as margins in px. */
  function free() {
    const at = (s) => { const n = $(s); return n && !n.hidden && n.offsetWidth ? n.getBoundingClientRect() : null; };
    const side = at(".i3-side"), low = [at(".i3-looks"), at(".i3-cut"), phone() ? side : null].filter(Boolean), top = (at(".i3-head")?.bottom || 48) + 6;
    const o = { l: phone() || !side ? 8 : side.right + 14, r: phone() ? 8 : 62, t: top, b: H - Math.min(H - 20, ...low.map((x) => x.top)) + 8 };
    if (H - o.t - o.b < 120) o.b = Math.max(20, H - o.t - 120);
    return o;
  }
  const look = () => (now = cameraView(cam, W, H, shiftOf(free(), W, H)));
  /** The camera from which the whole country fills the free part of the picture. */
  function whole(az = 0, tilt = (H > W * 1.4 ? 62 : 52) * RAD, rim = p.rim) {
    const room = free(), c = { x: 0, y: 0, az, tilt, dist: 6000 }, pts = rim.map(([x, y]) => [x, y, state.mode === "figures" ? PLINTH + TALL * 0.3 : PLINTH]);
    for (let k = 0; k < 3; k++) {
      c.dist = fit(c, pts, W, H, room);
      const v = cameraView(c, W, H, shiftOf(room, W, H)), q = pts.map((a) => v.project(...a)).filter(Boolean), xs = q.map((a) => a[0]), ys = q.map((a) => a[1]);
      const to = onPlate(v, (Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2);
      if (to) { c.x = to[0]; c.y = to[1]; }
    }
    c.dist = fit(c, pts, W, H, room) * 1.015;
    return c;
  }
  const onPlate = (v, x, y, z = PLINTH) => { const { from, dir } = v.ray(x, y); if (dir[2] > -1e-3) return null; const t = (z - from[2]) / dir[2]; return [from[0] + dir[0] * t, from[1] + dir[1] * t]; };
  function lookOf(l) {
    const at = model(...at2(l.at)), room = free(), shape = (W - room.l - room.r) / (H - room.t - room.b);
    return { x: at[0], y: at[1], az: l.az * RAD, tilt: l.tilt * RAD, dist: l.km * 1.55 * Math.max(1, (1.35 / shape) ** 0.75) };
  }
  const at2 = ([lon, lat]) => { const q = toMap(w.raw.projection, lon, lat); return [q.x, q.y]; };
  const model = (x, y) => [x - p.mid[0], p.mid[1] - y], map = (x, y) => [x + p.mid[0], p.mid[1] - y];

  /** A change that takes time: fn(0 … 1) at every frame. A new one of the same name takes its place. */
  function move(name, ms, fn, then) {
    moves = moves.filter((m) => m.name !== name);
    if (reduce || ms <= 0) { fn(1); then?.(); return request(); }
    moves.push({ name, ms, fn, then, at: null });
    request();
  }
  function fly(to, ms = 1300) {
    const from = { ...cam }, turnBy = ((((to.az - from.az) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
    move("fly", ms, (t) => {
      const k = ease(t);
      cam.x = from.x + (to.x - from.x) * k;
      cam.y = from.y + (to.y - from.y) * k;
      cam.az = from.az + turnBy * k;
      cam.tilt = from.tilt + (to.tilt - from.tilt) * k;
      cam.dist = Math.exp(Math.log(from.dist) + (Math.log(to.dist) - Math.log(from.dist)) * k);
    });
  }
  const stopFlight = () => { moves = moves.filter((m) => m.name !== "fly"); };
  function hold() { // the hand takes over
    stopFlight();
    $(".i3-hint").hidden = true;
  }
  const limit = () => {
    cam.tilt = clamp(cam.tilt, 9 * RAD, 89 * RAD);
    cam.dist = clamp(cam.dist, 260, 13000);
    cam.x = clamp(cam.x, -1700, 1700);
    cam.y = clamp(cam.y, -1800, 1800);
  };

  // ---------------------------------------------------------------- the ground, as the pointer and the names need it
  const topKm = () => (state.mode === "figures" ? PLINTH + TALL * 1.35 : PLINTH + TOP_M * stretch / 1000);
  function groundZ(x, y) {
    const [mx, my] = map(x, y);
    if (state.mode === "figures") { const d = p.where.at(mx, my); return d < 0 ? null : PLINTH + sums.now[(sums.count + d) * 4 + 3]; }
    const { r } = p, i = Math.floor(my / r.step), j = Math.floor(mx / r.step);
    if (i < 0 || j < 0 || i >= r.rows || j >= r.cols || p.where.cell[i * r.cols + j] < 0) return null;
    return PLINTH + (heightAt(r, mx, my) ?? 0) * stretch / 1000;
  }
  /** What is under a point of the picture: {x, y (map km), district} or null. */
  function under(px, py) {
    const q = now && p && hit(now.ray(px, py), groundZ, topKm(), 2.5);
    if (!q) return null;
    const [x, y] = map(q[0], q[1]), district = p.where.at(x, y);
    return district < 0 ? null : { x, y, district };
  }

  // ---------------------------------------------------------------- drawing
  function request() { if (!raf && alive) raf = requestAnimationFrame(frame); }
  function frame(t) {
    raf = 0;
    if (!alive || !started) return;
    const dt = Math.min(60, t - (last || t));
    for (const m of [...moves]) {
      m.at ??= t;
      const k = Math.min(1, (t - m.at) / m.ms);
      m.fn(k);
      if (k === 1) { moves = moves.filter((x) => x !== m); m.then?.(); }
    }
    if (spin && !hands.size) cam.az += dt * 0.00012;
    limit();
    look();
    gl.draw({ view: now, figures: state.mode === "figures", stretch: stretch / 1000, mid: p.mid, size: [p.r.cols * p.r.step, p.r.rows * p.r.step], top: TOP_M, grow, hover: pointed, level: state.level, borders: 0.32 });
    if (!timing.first) { timing.first = performance.now() - t0; const bad = gl.errors(); if (bad.length) console.error("India in 3D:", bad.join("\n")); }
    drawNames();
    $("[data-do=north] svg").style.transform = `rotate(${(-cam.az / RAD).toFixed(1)}deg)`;
    last = t;
    if (moves.length || spin) request();
    else last = 0;
  }
  function resize() {
    W = Math.max(1, el.clientWidth);
    H = Math.max(1, el.clientHeight);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const c of [canvas, names]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    request();
  }

  /** The picture that lies over the map: red: rivers, green: borders, blue: India. */
  function paint() {
    const size = [p.r.cols * p.r.step, p.r.rows * p.r.step], px = Math.min(phone() ? 2048 : 4096, gl.maxTexture), c = document.createElement("canvas"), g = c.getContext("2d");
    c.width = c.height = px;
    g.fillStyle = "#000";
    g.fillRect(0, 0, px, px);
    g.scale(px / size[0], px / size[1]);
    g.lineJoin = g.lineCap = "round";
    const path = (list, closed) => { g.beginPath(); for (const l of list) { l.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (closed) g.closePath(); } };
    path(p.india, true);
    g.fillStyle = "#00f";
    g.fill("evenodd");
    g.globalCompositeOperation = "lighter";
    const figs = state.mode === "figures", same = (l) => figures && (figures.stateOf[l.a] === figures.stateOf[l.b]), code = (k) => w.raw.counties[k]?.state, inner = p.lines.filter((l) => l.b >= 0);
    if (figs && state.level === "districts") { path(inner.filter(same).map((l) => l.points)); g.strokeStyle = "#007800"; g.lineWidth = 2; g.stroke(); }
    path((figs ? p.lines : inner).filter((l) => code(l.a) !== code(l.b)).map((l) => l.points));
    g.strokeStyle = "#0f0";
    g.lineWidth = figs ? 3.4 : 2.4;
    g.stroke();
    if (!figs) for (const r of p.r.rivers) {
      path(r.parts.map((f) => f.flatMap((x, i) => (i % 2 ? [] : [[x, f[i + 1]]]))));
      g.strokeStyle = "#f00";
      g.lineWidth = 2.2 + 3.4 * Math.min(1, r.km / 1500);
      g.globalAlpha = 0.55 + 0.45 * Math.min(1, r.km / 700);
      g.stroke();
      g.globalAlpha = 1;
    }
    gl.paint(c);
  }

  // ---------------------------------------------------------------- names
  const serif = "'Palatino Linotype', Palatino, 'Book Antiqua', Georgia, 'Noto Serif Devanagari', serif", sans = "-apple-system, 'Segoe UI', system-ui, 'Noto Sans Devanagari', sans-serif";
  let landNames = [], peaks = [];
  async function findNames() {
    const file = await app.loadData("mountains"), ranges = new Map(), regions = new Map(REGIONS.map((r) => [r[0], [r[4], r[5]]]));
    for (const r of file?.ranges || []) if (!ranges.has(r.name)) ranges.set(r.name, [r.x, r.y]);
    landNames = LANDFORMS.map((l) => {
      const [kind, name] = (l.from || "").split(":"), at = l.at ? at2(l.at) : kind === "range" ? ranges.get(name) : regions.has(name) ? at2(regions.get(name)) : null;
      return at && { text: say(l), at, big: l.big };
    }).filter(Boolean);
    peaks = PEAKS.map((id) => file?.peaks.find((k) => k.id === id)).filter(Boolean).map((k) => ({ text: placeName(app.data.names_hi?.places?.[k.id] && lang() === "hi" ? app.data.names_hi.places[k.id] : k.name), m: k.elev_m, at: [k.x, k.y] }));
    request();
  }
  function drawNames() {
    const g = ink, taken = [], big = document.documentElement.classList.contains("big-text") ? 1.25 : 1, small = phone() ? 0.86 : 1;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.lineJoin = "round";
    const room = free();
    const fits = (b) => b[0] > 4 && b[2] < W - 4 && b[1] > room.t - 8 && b[3] < H - room.b + 8 && !(!phone() && b[0] < room.l - 6) && !taken.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]);
    const write = (text, x, y, fill, halo = "rgba(8,14,20,.78)", width = 3.2) => { g.lineWidth = width; g.strokeStyle = halo; g.strokeText(text, x, y); g.fillStyle = fill; g.fillText(text, x, y); };
    const top = topKm(), seen = (q, skip) => !hidden(q, now.eye, groundZ, top, skip);
    g.textBaseline = "middle";
    if (!note.hidden) { const b = note.getBoundingClientRect(); taken.push([b.left, b.top, b.right, b.bottom]); }
    if (line) drawMarker(g, taken);
    if (picked) drawPin(g, taken);
    if (state.mode === "figures") {
      if (!sums || moves.some((m) => m.name === "grow") && grow < 0.6) return;
      const { value } = sums, lens = app.lensById.get(state.lens), list = state.level === "states" ? p.outlines.states : p.outlines.districts;
      g.textAlign = "center";
      const all = list.map(([x, y, r], i) => ({ x, y, r, i })).filter((o) => value.values[o.i] != null);
      all.sort((a, b) => b.r - a.r || a.i - b.i);
      // Of the states, those with room for a name; of the districts, the highest and the lowest.
      const down = [...all].sort((a, b) => value.values[b.i] - value.values[a.i]), end = (list) => (new Set(list.map((o) => value.values[o.i])).size > 1 ? list : []); // many at 0 % have no lowest
      const some = state.level === "states" ? all : [...end(down.slice(0, 6)), ...end(down.slice(-3))];
      for (const o of some) {
        const [x, y] = model(o.x, o.y), z = PLINTH + kmOf(value.values[o.i]) + 4, q = now.project(x, y, z);
        if (!q) continue;
        const name = placeName((state.level === "states" ? w.raw.states : w.raw.counties)[o.i].name), size = Math.round(12.5 * big * small), sum = drawn(formatLensValue(lens, value.values[o.i]));
        g.font = `600 ${size}px ${sans}`;
        const wide = Math.max(g.measureText(name).width, g.measureText(sum).width) / 2 + 3, b = [q[0] - wide, q[1] - size * 1.35, q[0] + wide, q[1] + size * 1.35];
        if (state.level === "states" && (o.r * now.h) / (2 * Math.tan(FOV / 2) * q[2]) < size * 1.1) continue; // no room on its own top
        if (!fits(b) || !seen([x, y, z + 3], 10)) continue;
        taken.push(b);
        write(name, q[0], q[1] - size * 0.62, "#fff8e6");
        g.font = `700 ${size + 1}px ${sans}`;
        write(sum, q[0], q[1] + size * 0.66, "#ffdf94");
      }
      return;
    }
    const lands = (some) => {
      g.textAlign = "center";
      for (const l of landNames.filter(some)) {
        const [x, y] = model(...l.at), z = PLINTH + (heightAt(p.r, ...l.at) ?? 0) * stretch / 1000 + 8, q = now.project(x, y, z);
        if (!q) continue;
        const size = Math.round([0, 18, 14.5, 13][l.big] * big * small * clamp((5200 / q[2]) ** 0.35, 0.9, 1.35));
        g.font = `${lang() === "hi" ? "600" : "italic 600"} ${size}px ${serif}`;
        g.letterSpacing = lang() === "hi" ? "0px" : `${(size * 0.07).toFixed(1)}px`;
        const wide = g.measureText(l.text).width / 2 + 4, b = [q[0] - wide, q[1] - size * 0.72, q[0] + wide, q[1] + size * 0.72];
        if (fits(b) && seen([x, y, z], 40)) { taken.push(b); write(l.text, q[0], q[1], "#fff7e2", "rgba(20,14,8,.66)", 3.6); }
        g.letterSpacing = "0px";
      }
    };
    lands((l) => l.big === 1); // the great names, then the peaks, then the other names
    // A pin as high as the summit really is, above the averaged ground.
    const close = cam.dist < 4200;
    g.textAlign = "left";
    for (const k of peaks) {
      const [x, y] = model(...k.at), foot = PLINTH + (heightAt(p.r, ...k.at) ?? 0) * stretch / 1000, z = Math.max(foot + 6, PLINTH + k.m * stretch / 1000), q = now.project(x, y, z), f = now.project(x, y, foot);
      if (!q || !f || !seen([x, y, z], 26)) continue;
      const size = Math.round((close ? 13 : 12) * big * small), text = k.text, sum = `${int(k.m)} ${pick("m", "मी")}`;
      g.font = `600 ${size}px ${sans}`;
      const wide = g.measureText(`${text}  ${sum}`).width, py = Math.min(q[1], f[1] - 9), b = [q[0] - 6, py - size, q[0] + wide + 14, py + size * 0.7];
      if (!fits(b)) continue;
      taken.push(b);
      g.beginPath();
      g.moveTo(f[0], f[1]);
      g.lineTo(q[0], py);
      g.lineWidth = 1.4;
      g.strokeStyle = "rgba(255,240,208,.9)";
      g.stroke();
      g.beginPath();
      g.moveTo(q[0], py - 5); g.lineTo(q[0] + 4.6, py + 3.4); g.lineTo(q[0] - 4.6, py + 3.4); g.closePath();
      g.fillStyle = "#c8412f";
      g.fill();
      g.lineWidth = 1.2;
      g.strokeStyle = "#fff3d8";
      g.stroke();
      write(text, q[0] + 8, py, "#fffaf0");
      write(sum, q[0] + 8 + g.measureText(`${text}  `).width, py, "#ffd98a");
    }
    lands((l) => l.big === 2);
    lands((l) => l.big === 3);
  }
  function drawPin(g, taken) {
    const [x, y] = model(picked.x, picked.y), z = groundZ(x, y), q = z != null && now.project(x, y, z);
    if (!q) return;
    g.beginPath();
    g.arc(q[0], q[1], 6, 0, 7);
    g.fillStyle = "#ffd98a";
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = "#2a1a0c";
    g.stroke();
    taken.push([q[0] - 8, q[1] - 8, q[0] + 8, q[1] + 8]);
  }
  function drawMarker(g, taken) {
    const m = marker != null && line[marker];
    if (!m || m.h == null) return;
    const [x, y] = model(m.x, m.y), q = now.project(x, y, PLINTH + m.h * stretch / 1000 + 14);
    if (!q) return;
    const text = `${int(m.h)} ${pick("m", "मी")}`;
    g.beginPath();
    g.moveTo(q[0], q[1]);
    g.lineTo(q[0], q[1] - 34);
    g.lineWidth = 2;
    g.strokeStyle = "#fff3d8";
    g.stroke();
    g.beginPath();
    g.arc(q[0], q[1], 5.5, 0, 7);
    g.fillStyle = "#ffd98a";
    g.fill();
    g.stroke();
    g.font = `700 14px ${sans}`;
    g.textAlign = "center";
    const wide = g.measureText(text).width / 2 + 8, b = [q[0] - wide, q[1] - 58, q[0] + wide, q[1] - 34];
    g.fillStyle = "#1a120b";
    g.fillRect(b[0], b[1], b[2] - b[0], 24);
    g.strokeStyle = "#ecd08e";
    g.lineWidth = 1;
    g.strokeRect(b[0], b[1], b[2] - b[0], 24);
    g.fillStyle = "#ffe7b3";
    g.fillText(text, q[0], q[1] - 45.5);
    taken.push(b);
  }

  // ---------------------------------------------------------------- figures
  const kmOf = (v) => (v == null ? 0 : TALL * heightOf(lensScale(app.lensById.get(state.lens))(v)));
  /** The place a district is part of, as a number: its state, or itself. A district that nobody could count is always a place of its own. */
  const placeOf = (d) => (state.level === "states" && !sums.alone(d) ? figures.stateOf[d] : 1000 + d);
    async function figuresReady() {
    if (figures) return true;
    const counties = await app.loadCounties();
    if (!alive || !counties) return false;
    figures = createFigures(w, counties, app.data.states);
    const alone = figures.rows.map((r) => r?.method == null);
    gl.prisms(prisms(p.lines, p.rings, figures.stateOf.map((s, k) => (alone[k] ? 1000 + k : s))));
    return true;
  }
  /** The prisms go to the heights of the lens and the level of now; from: where they stand (the last ones, or the ground). */
  function raise() {
    const lens = app.lensById.get(state.lens), n = p.rings.length, ramp = lens.ramp.map(parseHex), scale = lensScale(lens), value = figures.of(lens, state.level);
    const cells = new Float32Array(n * 8), own = new Float32Array(n), old = sums?.now, alone = (d) => figures.uncounted(lens, d);
    sums = { value, count: n, now: cells, ranks: ranks(value.values), alone };
    for (let d = 0; d < n; d++) {
      const v = alone(d) ? null : value.values[state.level === "states" ? figures.stateOf[d] : d], c = v == null ? [139, 143, 148] : rampColor(ramp, scale(v)), to = [c[0] / 255, c[1] / 255, c[2] / 255, kmOf(v)];
      own[d] = placeOf(d);
      for (let i = 0; i < 4; i++) {
        cells[d * 4 + i] = old ? old[d * 4 + i] + (old[(n + d) * 4 + i] - old[d * 4 + i]) * grow : i < 3 ? to[i] : 0;
        cells[(n + d) * 4 + i] = to[i];
      }
    }
    gl.figures(cells, own);
    grow = 0;
    move("grow", old ? 900 : 1300, (t) => { grow = ease(t); gl.moved(); });
  }
  function legend() {
    const lens = app.lensById.get(state.lens), box = $("[data-for=figures]"), select = $(".i3-lens");
    if (![...select.options].some((o) => o.value === lens.id)) select.insertAdjacentHTML("beforeend", `<option value="${lens.id}">${esc(drawn(lens.name))}</option>`);
    select.value = lens.id;
    box.querySelector(".i3-legend i").style.background = `linear-gradient(90deg, ${lens.ramp.map(esc).join(", ")})`;
    box.querySelector(".i3-ticks").innerHTML = [0, 0.5, 1].map((t, k) => `<span class="t${k}" style="left:${t * 100}%">${esc(drawn(formatLensTick(lens, t, k * 2)))}</span>`).join("");
    const how = new Set(sums.value.how.filter(Boolean)), missing = sums.value.values.some((v, i) => v == null) || w.raw.counties.some((_, d) => sums.alone(d)), src = (app.data.sources || []).find((s) => s.id === lens.source);
    const year = [...new Set(sums.value.values.map((v, i) => (v == null ? "" : sums.value.year(i))))].filter(Boolean).sort();
    $("[data-about]").innerHTML = [`${esc(drawn(lens.unit || ""))}${year.length ? ` · ${esc(year.length > 1 ? `${year[0]} … ${year.at(-1)}` : year[0])}` : ""}.`,
      lens.scale === "log" ? pick("Each step up multiplies the figure (a log scale).", "हर बराबर क़दम पर आंकड़ा कई गुना होता है (लॉग पैमाना)।") : "",
      how.has("hexes") ? pick("A place's figure is the mean of its hexes on the map.", "जगह का आंकड़ा नक्शे के उसके हेक्सों का औसत है।") : how.has("districts") ? pick("States: worked out from their districts.", "राज्यों के आंकड़े उनके ज़िलों से निकाले गए हैं।") : "",
      missing ? `<span class="i3-none"></span>${pick("Flat and grey: no figure.", "सपाट और भूरा-सलेटी: आंकड़ा नहीं।")}` : "",
      src ? `<br>${esc(drawn(src.publisher && src.title.length > 44 ? src.publisher : src.title))}` : ""].filter(Boolean).join(" ");
  }

  // ---------------------------------------------------------------- places
  const plain = (name) => name.replace(/ \(no district data\)$/, "");
  const NOT_COUNTED = { "Gilgit-Baltistan": "गिलगित-बाल्टिस्तान", "Pakistan-occupied Kashmir": "पाक-अधिकृत कश्मीर" };
  const districtName = (d) => { const n = plain(w.raw.counties[d].name); return lang() === "hi" && NOT_COUNTED[n] ? NOT_COUNTED[n] : placeName(n); };
  const stateIndex = (d) => w.raw.states.findIndex((s) => s.code === w.raw.counties[d].state);
  /** What a prism says: name, value, year, rank. */
  function telling(d) {
    const lens = app.lensById.get(state.lens), alone = sums.alone(d), state1 = state.level === "states" && !alone, k = state1 ? figures.stateOf[d] : d;
    const v = alone ? null : sums.value.values[k], r = alone ? null : sums.ranks[k], year = v == null ? "" : sums.value.year(k), s = placeName(w.raw.states[stateIndex(d)].name);
    const value = v == null ? pick("no figure", "आंकड़ा नहीं") : drawn(formatLensValue(lens, lens.id === "rainfall" ? Math.round(v / 10) * 10 : v)), about = v != null && sums.value.how[k]; // rain to 10 mm, as on the cards
    const rank = r && (state1 ? pick(`${r.n} of ${r.of} states and territories, highest first`, `${r.of} राज्यों और केंद्र शासित प्रदेशों में ऊपर से ${r.n}`) : pick(`${r.n} of ${r.of} districts, highest first`, `${r.of} ज़िलों में ऊपर से ${r.n}`));
    return `<b>${esc(state1 ? s : districtName(d))}</b>${state1 ? "" : ` <span class="muted">${esc(s)}</span>`}<br>${esc(drawn(lens.name))}: <strong>${about ? "≈ " : ""}${esc(value)}</strong>${year ? ` <span class="muted">(${esc(year)})</span>` : ""}${
      rank ? `<br><span class="muted">${rank}</span>` : ""}${alone ? `<br><span class="muted">${pick("The Census of India could not count here.", "भारत की जनगणना यहां नहीं हो सकी।")}</span>` : ""}`;
  }
  function choose(u) {
    picked = u;
    tip.hidden = true;
    pointed = u && state.mode === "figures" ? placeOf(u.district) : -1;
    if (!u) return closeNote();
    const d = u.district, s = stateIndex(d), figs = state.mode === "figures", own = figs && state.level === "states" && !sums.alone(d);
    note.innerHTML = `${figs ? `<p>${telling(d)}</p>` : `<p><b>${esc(districtName(d))}</b> <span class="muted">${esc(placeName(w.raw.states[s].name))}</span><br>${pick("Height of the ground", "ज़मीन की ऊंचाई")}: <strong>≈ ${int(Math.round(heightAt(p.r, u.x, u.y) ?? 0))} ${pick("m", "मी")}</strong> <span class="muted">${pick("(mean of 4 km around)", "(आसपास के 4 किमी का औसत)")}</span></p>`}
      <button type="button" class="btn" data-card>${pick("Open its card", "इसका कार्ड खोलें")}</button>${closer}`;
    note.dataset.kind = "place";
    note.hidden = false;
    note.querySelector("[data-card]").onclick = () => { close(); app.selectState(s, { district: own ? null : d, fly: true }); };
    request();
  }
  const closer = `<button type="button" class="icon-btn i3-x" aria-label="${pick("Close", "बंद करें")}">${icon("close", "✕", { size: 11 })}</button>`;
  function closeNote() { note.hidden = true; note.innerHTML = ""; picked = null; pointed = -1; request(); }

  // ---------------------------------------------------------------- viewpoints and cuts
  function press() {
    const on = (sel, key, value) => el.querySelectorAll(sel).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset[key] === String(value))));
    on("[data-mode]", "mode", state.mode);
    on("[data-stretch]", "stretch", state.stretch);
    on("[data-cut]", "cut", state.section);
    on("[data-look]", "look", state.look);
    on("[data-level]", "level", state.level);
    el.querySelectorAll("[data-for]").forEach((b) => { b.hidden = b.dataset.for !== state.mode; });
    el.dataset.mode = state.mode;
    $("[data-true]").textContent = pick(`At true scale even Kanchenjunga would be a speck here: heights are ${state.stretch} times too tall for the distances.`, `असली पैमाने पर कंचनजंगा भी यहां एक कण जैसी दिखती: दूरियों के मुक़ाबले ऊंचाइयां ${state.stretch} गुना बढ़ाकर दिखाई गई हैं।`);
  }
  function setStretch(x, ms = 600) {
    const from = stretch;
    state.stretch = x;
    press();
    move("stretch", ms, (t) => { stretch = from + (x - from) * ease(t); gl.moved(); });
  }
  function toLook(id, ms) {
    const l = LOOKS.find((x) => x.id === id);
    state.look = l ? id : null;
    if (l) {
      closeNote();
      note.innerHTML = `<p><b>${esc(say(l))}</b><br>${esc(pick(...l.text))}</p>${closer}`;
      note.dataset.kind = "look";
      note.hidden = false;
    } else if (note.dataset.kind === "look") closeNote();
    press();
    fly(l ? lookOf(l) : whole(), ms);
    onChange();
  }
  const chart = createProfile(cutBox, { onMove: (i) => { marker = i; request(); }, onClose: () => cut(null) });
  const riverName = (n) => (lang() === "hi" ? app.data.names_hi?.rivers?.[n] || RIVERS_HI[n] || placeName(n) : n);
  function cut(id, ms = 1400) {
    const c = CUTS.find((x) => x.id === id);
    state.section = c ? id : null;
    line = c ? profile(p.r, c.way.map(at2), (x, y) => p.where.at(x, y) >= 0) : null;
    marker = null;
    gl.ribbon(line);
    cutBox.hidden = !c;
    if (c) {
      closeNote();
      state.look = null;
      chart.show({ title: say(c), text: pick(...c.text), line, rivers: crossings(line, p.r.rivers).map((x) => ({ ...x, text: riverName(x.name) })), names: c.names.map(([en, hi, lon, lat]) => ({ text: pick(en, hi), big: LANDFORMS.some((l) => l.en === en && l.big === 1), i: nearestOn(line, ...at2([lon, lat])).i })) });
    }
    press();
    const beside = line && line.flatMap((q) => { const [x, y] = model(q.x, q.y); return [[x - 330, y], [x + 330, y], [x, y - 330], [x, y + 330]]; }); // the line, and the land on both sides of it
    fly(c ? whole(c.az * (phone() ? 0.35 : 1) * RAD, c.tilt * RAD, beside) : whole(), ms);
    onChange();
  }

  async function setMode(mode) {
    const change = state.mode !== mode || !started;
    state.mode = mode;
    closeNote();
    tip.hidden = true;
    if (mode === "figures") {
      state.look = null;
      if (state.section) cut(null, 0);
      press();
      say3(figures ? null : pick("Setting up the figures…", "आंकड़े लगाए जा रहे हैं…"));
      if (!(await figuresReady())) { if (alive) say3(pick("The figures could not be loaded. Try again.", "आंकड़े लोड नहीं हुए। फिर कोशिश करें।"), true); return; }
      if (!alive || state.mode !== "figures") return;
      say3(null);
      raise();
      legend();
    } else press();
    if (change) { paint(); gl.moved(); }
    request();
  }

  // ---------------------------------------------------------------- the hand
  const hands = new Map();
  let grip = null, moved = 0;
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  const spot = (e) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  canvas.addEventListener("pointerdown", (e) => {
    if (!started) return;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* a pointer made by a test */ }
    hands.set(e.pointerId, spot(e));
    moved = hands.size > 1 ? 99 : 0;
    grip = { slide: e.button === 2 || e.button === 1 || e.shiftKey };
    tip.hidden = true;
    canvas.focus({ preventScroll: true });
  });
  /** Moves the model so that what was under one point of the picture is under another. */
  function slide(from, to) {
    look();
    const a = onPlate(now, ...from), b = onPlate(now, ...to);
    if (!a || !b) return;
    const by = Math.min(1, (cam.dist * 0.5) / (Math.hypot(a[0] - b[0], a[1] - b[1]) || 1)); // near the horizon a pixel is a hundred km
    cam.x += (a[0] - b[0]) * by;
    cam.y += (a[1] - b[1]) * by;
  }
  function zoom(by, at = null) {
    look();
    const old = cam.dist, g = at && onPlate(now, ...at);
    cam.dist = clamp(cam.dist * by, 260, 13000);
    const k = cam.dist / old;
    if (g && Math.hypot(g[0] - cam.x, g[1] - cam.y) < cam.dist * 1.5) { cam.x = g[0] + (cam.x - g[0]) * k; cam.y = g[1] + (cam.y - g[1]) * k; }
  }
  canvas.addEventListener("pointermove", (e) => {
    if (!started) return;
    const at = spot(e), was = hands.get(e.pointerId);
    if (!was) return e.pointerType === "mouse" && point(at);
    if (hands.size === 1) {
      const dx = at[0] - was[0], dy = at[1] - was[1];
      moved += Math.hypot(dx, dy);
      if (moved < 5) return;
      hold();
      if (grip.slide) slide(was, at);
      else { cam.az += dx * 0.006; cam.tilt += dy * 0.005; }
      hands.set(e.pointerId, at);
    } else {
      const other = [...hands].find(([id]) => id !== e.pointerId)[1], mid = (a) => [(a[0] + other[0]) / 2, (a[1] + other[1]) / 2], apart = (a) => Math.hypot(a[0] - other[0], a[1] - other[1]) || 1;
      hold();
      slide(mid(was), mid(at));
      zoom(apart(was) / apart(at), mid(at));
      hands.set(e.pointerId, at);
    }
    limit();
    request();
  });
  const drop = (e) => {
    const one = hands.size === 1, at = spot(e);
    if (!hands.delete(e.pointerId)) return;
    if (one && moved < 5 && e.type === "pointerup") { $(".i3-hint").hidden = true; choose(under(...at)); }
    else if (one) onChange();
  };
  canvas.addEventListener("pointerup", drop);
  canvas.addEventListener("pointercancel", drop);
  canvas.addEventListener("pointerleave", () => { tip.hidden = true; if (pointed >= 0 && !picked) { pointed = -1; request(); } });
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); if (!started) return; hold(); zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * 0.0016), spot(e)); request(); }, { passive: false });
  let pointing = 0;
  function point(at) { // one look under the pointer for a frame, however fast it moves
    cancelAnimationFrame(pointing);
    pointing = requestAnimationFrame(() => {
      if (!alive || state.mode !== "figures" || !sums || hands.size) return;
      const u = under(...at), place = u ? placeOf(u.district) : picked ? placeOf(picked.district) : -1;
      if (place !== pointed) { pointed = place; request(); }
      tip.hidden = !u;
      canvas.style.cursor = u ? "pointer" : "";
      if (!u) return;
      tip.innerHTML = telling(u.district);
      tip.style.left = `${Math.min(W - tip.offsetWidth - 8, at[0] + 16)}px`;
      tip.style.top = `${at[1] + tip.offsetHeight + 24 > H ? at[1] - tip.offsetHeight - 12 : at[1] + 16}px`;
    });
  }
  function turnTo(o, ms = 260) { hold(); fly({ ...cam, ...o }, ms); }
  const ACTS = {
    in: () => turnTo({ dist: cam.dist / 1.45 }), out: () => turnTo({ dist: Math.min(13000, cam.dist * 1.45) }), north: () => turnTo({ az: 0 }, 600),
    home: () => { hold(); if (state.section) cut(null); else toLook(null); },
    spin: () => { spin = !spin; $("[data-do=spin]").setAttribute("aria-pressed", String(spin)); request(); },
  };
  function onKey(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      if (!note.hidden) closeNote();
      else if (state.section) cut(null);
      else close();
    } else if (e.key === "Tab") return; // what is behind the view is inert
    if (e.key !== "Escape" && started && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest?.("select, input, a, [role=slider]")) {
      const onButton = Boolean(e.target.closest?.("button")), step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      if (step && !onButton) {
        e.preventDefault();
        if (e.shiftKey) { const s = cam.dist * 0.05, c = Math.cos(cam.az), n = Math.sin(cam.az); hold(); cam.x += (step[0] * c + step[1] * n) * s; cam.y += (step[1] * c - step[0] * n) * s; } else { hold(); cam.az -= step[0] * 0.1; cam.tilt += step[1] * 0.07; }
        limit();
        request();
      } else if (e.key === "+" || e.key === "=") ACTS.in();
      else if (e.key === "-" || e.key === "_") ACTS.out();
      else if (e.key === "n" || e.key === "N") ACTS.north();
      else if (e.key === "h" || e.key === "H") ACTS.home();
      else if (e.key === "Enter" && e.target === canvas) { const o = free(); choose(under((o.l + W - o.r) / 2, (o.t + H - o.b) / 2)); }
    }
    e.stopPropagation(); // the map behind has keys of its own
  }
  el.addEventListener("keydown", onKey);
  // After a click on what is not a control the focus is on the page itself.
  const onPage = (e) => { if (e.target === document.body) onKey(e); };
  document.addEventListener("keydown", onPage, true);
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.matches(".i3-close")) return close();
    if (b.matches(".i3-x") && note.contains(b)) { if (note.dataset.kind === "look") { state.look = null; press(); onChange(); } closeNote(); return canvas.focus({ preventScroll: true }); }
    if (!started) return;
    const d = b.dataset;
    if (d.mode && d.mode !== state.mode) { setMode(d.mode).then(() => alive && fly(whole(), 700)); onChange(); }
    else if (d.stretch) setStretch(+d.stretch);
    else if (d.cut) cut(d.cut === state.section ? null : d.cut);
    else if (d.look) { if (state.section) cut(null, 0); toLook(d.look); }
    else if ("home" in d) ACTS.home();
    else if (d.level && d.level !== state.level) { state.level = d.level; closeNote(); press(); paint(); raise(); legend(); onChange(); }
    else if (d.do) ACTS[d.do]();
  });
  $(".i3-lens").onchange = (e) => { state.lens = e.target.value; raise(); legend(); if (picked) choose(picked); onChange(); };

  // ---------------------------------------------------------------- opening and closing
  const watch = new ResizeObserver(() => { resize(); if (started && !moves.length && !hands.size && !state.look && home) Object.assign(cam, whole(cam.az, cam.tilt)); });
  let home = false;
  /** o: {mode, look, section, lens, level}: what to show; what is left out stays, or is the usual. */
  async function show(o) {
    if (!gl) return;
    if (!p) { want = { ...want, ...o }; return; }
    if (o.lens && isFigure(app.lensById.get(o.lens))) state.lens = o.lens;
    if (o.level) state.level = o.level;
    const mode = o.mode || (o.lens ? "figures" : o.look || o.section ? "land" : state.mode);
    if (mode === "figures" ? o.lens || o.level || state.mode !== mode : state.mode !== mode) await setMode(mode);
    if (!alive || mode !== "land") return;
    if (o.section) cut(CUTS.some((c) => c.id === o.section) ? o.section : null);
    else if (o.look) { if (state.section) cut(null, 0); toLook(o.look); }
    else if (state.section || state.look) { if (state.section) cut(null); else toLook(null); }
  }
  let want = {};
  async function start() {
    if (!gl) {
      say3(pick("This view needs WebGL 2, which this browser or device does not offer. The map itself works without it: close this view to go back.", "इस दृश्य को WebGL 2 चाहिए, जो इस ब्राउज़र या डिवाइस में नहीं है। नक्शा इसके बिना चलता है: वापस जाने के लिए इसे बंद करें।"), true);
      return el.classList.add("i3-none-gl");
    }
    const [relief, outlines] = await Promise.all([app.loadData("relief"), app.loadData("outlines")]);
    if (!alive) return;
    if (!relief || !outlines) return say3(pick("The ground could not be loaded. Check your connection and open the view again.", "ज़मीन के आंकड़े लोड नहीं हुए। इंटरनेट देखकर दृश्य फिर खोलें।"), true);
    timing.files = performance.now() - t0;
    p = prepare(app, relief, outlines);
    ground = groundMesh(p.r, phone() && (navigator.deviceMemory || 4) < 4 ? 2 : 1);
    resize();
    gl.ramp(Uint8Array.from({ length: 1024 }, (_, i) => (i % 4 === 3 ? 255 : Math.round(heightColor(TOP_M * ((i >> 2) / 255) ** 2)[i % 4]))));
    gl.land(p.r.land.map((v) => v * 255), p.r.cols, p.r.rows);
    const [mx, my] = p.mid, m = 40;
    gl.plate([m - mx, my - (p.r.rows * p.r.step - m), p.r.cols * p.r.step - m - mx, my - m], 90);
    gl.ground(ground, p.edge);
    timing.shapes = performance.now() - t0;
    const o = want;
    if (o.lens && isFigure(app.lensById.get(o.lens))) state.lens = o.lens;
    if (o.level) state.level = o.level;
    if (o.mode !== "figures") paint();
    press();
    started = true;
    const end = whole();
    Object.assign(cam, end);
    home = true;
    say3(null);
    setTimeout(() => { if (alive) $(".i3-hint").hidden = true; }, 9000);
    el.classList.add("i3-ready");
    findNames();
    if (o.mode === "figures") { await setMode("figures"); if (!alive) return; }
    if (o.section) cut(o.section, 0);
    else if (o.look) toLook(o.look, 0);
    else if (!reduce) { Object.assign(cam, { az: end.az - 0.55, tilt: 1.35, dist: end.dist * 1.7 }); fly(end, 1900); }
    request();
  }
  function close() {
    if (!alive) return;
    alive = false;
    cancelAnimationFrame(raf);
    cancelAnimationFrame(pointing);
    watch.disconnect();
    document.removeEventListener("keydown", onPage, true);
    gl?.dispose();
    for (const c of behind) c.inert = false;
    document.body.classList.remove("i3-on");
    el.remove();
    (opener?.isConnected && opener !== document.body ? opener : document.getElementById("map"))?.focus({ preventScroll: true });
    onClose();
  }
  watch.observe(el);
  queueMicrotask(() => start().catch((err) => { console.error("India in 3D", err); if (alive) say3(pick("The 3D view stopped with an error. Close it and try again.", "3D दृश्य में गड़बड़ी हुई। इसे बंद करके फिर खोलें।"), true); }));
  return { show, close, state, timing, get cam() { return { ...cam }; }, get ready() { return started && !moves.length; }, get profile() { return line; }, gl };
}
