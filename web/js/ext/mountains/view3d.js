// The 3D view of a peak: the ground within 18 km of its summit as a block you can turn, at true scale or with the
// heights stretched. Canvas 2D, cells drawn far to near (terrain3d.js has the geometry). The heights are the Terrain
// Tiles' (pipeline/sources/terrain_tiles.py), fetched from data/terrain3d/<Wikidata id>.json when the view opens.
import { esc, int } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { pick, placeName, placeOf } from "../../i18n/index.js";
import { createTerrain } from "./terrain3d.js";

const EXAGS = [1, 2, 3];
const OFF_M = 400; // a model summit this much below the surveyed height gets a note
const TILT0 = 0.5, AZ0 = 0.35;
const metres = (v) => pick(`${int(v)} m`, `${int(v)} मी`);
const CREDIT = "Terrain: Terrain Tiles (AWS Open Data); SRTM and GMTED2010 courtesy of the U.S. Geological Survey, ETOPO1 of NOAA.";

let exagPref = 1; // kept between peaks while the page is open
const files = new Map(); // id → Promise<doc>

function loadPeak(id) {
  if (!files.has(id)) {
    files.set(id, fetch(new URL(`../../../data/terrain3d/${encodeURIComponent(id)}.json`, import.meta.url)).then((r) => {
      if (!r.ok) throw new Error(`data/terrain3d/${id}.json: HTTP ${r.status}`);
      return r.json();
    }));
    files.get(id).catch(() => files.delete(id));
  }
  return files.get(id);
}

let current = null; // the open view: {close()}

export const isOpen = () => !!current;
export const close = () => current?.close();

/** Opens the 3D view of a peak ({id, name, elev_m, state}); stateName is its state's name. */
export function open(peak, stateName = "") {
  current?.close();
  const name = placeOf(peak.id, peak.name), state = placeName(stateName);
  const el = document.createElement("section");
  el.className = "panel peak3d";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-label", pick(`${name} in 3D`, `${name} 3D में`));
  el.dataset.en = ""; // every text here is in both languages already
  el.innerHTML = `
    <header class="p3-head">
      <div><h2>${esc(name)}</h2><div class="muted">${pick("Peak", "चोटी")}${state ? ` · ${esc(state)}` : ""}</div></div>
      <button type="button" class="icon-btn p3-close" aria-label="${pick("Close the 3D view", "3D दृश्य बंद करें")}">${icon("close", "✕", { size: 12 })}</button>
    </header>
    <div class="p3-facts" aria-live="polite"><span class="muted">${pick("Loading the terrain…", "भू-आकृति लोड हो रही है…")}</span></div>
    <div class="p3-stage"><canvas aria-label="${esc(pick(`3D model of the ground around ${name}. Drag to turn it.`, `${name} के आसपास की ज़मीन का 3D मॉडल। घुमाने के लिए खींचें।`))}"></canvas></div>
    <div class="p3-bar">
      <span class="p3-group" role="group" aria-label="${pick("Height scale", "ऊंचाई का पैमाना")}">
        <span class="muted">${pick("Heights", "ऊंचाई")}</span>
        ${EXAGS.map((x) => `<button type="button" class="chip" data-exag="${x}" aria-pressed="false">${x === 1 ? pick("True scale", "असली अनुपात") : `×${x}`}</button>`).join("")}
      </span>
      <span class="p3-group">
        <button type="button" class="chip" data-act="spin" aria-pressed="false">${pick("Turn", "घुमाएं")}</button>
        <button type="button" class="chip" data-act="reset">${pick("Reset view", "शुरुआती दृश्य")}</button>
      </span>
    </div>
    <p class="p3-note muted"></p>
    <p class="p3-credit muted">${esc(pick(CREDIT, `भू-आकृति: ${CREDIT.slice(9)}`))}</p>`;
  document.body.appendChild(el);
  const canvas = el.querySelector("canvas"), ctx = canvas.getContext("2d");
  const stage = el.querySelector(".p3-stage"), facts = el.querySelector(".p3-facts"), note = el.querySelector(".p3-note");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let terrain = null, mesh = null, exag = exagPref, spin = !reduce, raf = 0, alive = true;
  const cam = { az: AZ0, tilt: TILT0, zoom: 1, scale: 1, cx: 0, cy: 0 };
  let W = 0, H = 0, dpr = 1;

  function setButtons() {
    for (const b of el.querySelectorAll("[data-exag]")) b.setAttribute("aria-pressed", String(+b.dataset.exag === exag));
    el.querySelector('[data-act="spin"]').setAttribute("aria-pressed", String(spin));
  }

  function resize() {
    const r = stage.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(1, r.width);
    H = Math.max(1, r.height);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    request();
  }

  /** Scale and centre so that the block fits the canvas from every side at this tilt. */
  function fit() {
    if (!terrain) return;
    const { half } = terrain.stats, top = (terrain.stats.max / 1000) * exag;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let a = 0; a < 8; a++) {
      const v = terrain.view(mesh, { az: (a * Math.PI) / 4, tilt: cam.tilt, scale: 1, cx: 0, cy: 0 });
      for (const [x, y] of [[-half, -half], [half, -half], [half, half], [-half, half]])
        for (const z of [mesh.baseZ, top]) {
          const p = v.project(x, y, z);
          x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
        }
    }
    const s = Math.min(Math.min(W * 0.86, W - 116) / (x1 - x0), // the ruler's figures need 58 px beside the block
      (H * 0.86) / (y1 - y0));
    cam.scale = s * cam.zoom;
    cam.cx = W / 2 - ((x0 + x1) / 2) * cam.scale;
    cam.cy = H / 2 - ((y0 + y1) / 2) * cam.scale;
  }

  function draw() {
    raf = 0;
    if (!alive) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#22364a");
    sky.addColorStop(1, "#0f1a26");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    if (!terrain) return;
    fit();
    const v = terrain.view(mesh, cam), { n } = terrain, { px, py } = v;
    ctx.lineJoin = "round";
    ctx.lineWidth = 0.6;
    for (const q of v.order) {
      const i = Math.floor(q / (n - 1)), j = q % (n - 1), a = i * n + j;
      ctx.beginPath();
      ctx.moveTo(px[a], py[a]);
      ctx.lineTo(px[a + 1], py[a + 1]);
      ctx.lineTo(px[a + n + 1], py[a + n + 1]);
      ctx.lineTo(px[a + n], py[a + n]);
      ctx.closePath();
      ctx.fillStyle = ctx.strokeStyle = mesh.fill[q];
      ctx.fill();
      ctx.stroke(); // hides the hairline seams between cells
    }
    drawSides(v);
    drawRuler(v);
    drawSummit(v);
    if (spin && !drag) { cam.az += 0.003; request(); }
  }

  // The edge samples of each side, in order, and the side's own light.
  function sideIndices(side) {
    const { n } = terrain, out = [];
    for (let k = 0; k < n; k++) {
      out.push(side === "north" ? k : side === "south" ? (n - 1) * n + k : side === "west" ? k * n : k * n + n - 1);
    }
    return out;
  }
  const SIDE_LIGHT = { north: 0.62, west: 0.72, south: 0.95, east: 0.82 };

  function drawSides(v) {
    const { xs, ys, zs, baseZ } = mesh, { h } = terrain, { tick, base, max } = terrain.stats;
    for (const side of ["north", "south", "west", "east"]) {
      if (!v.facing[side]) continue;
      const idx = sideIndices(side), lit = SIDE_LIGHT[side];
      ctx.beginPath();
      idx.forEach((k, m) => (m ? ctx.lineTo(v.px[k], v.py[k]) : ctx.moveTo(v.px[k], v.py[k])));
      for (let m = idx.length - 1; m >= 0; m--) {
        const p = v.project(xs[idx[m]], ys[idx[m]], baseZ);
        ctx.lineTo(p[0], p[1]);
      }
      ctx.closePath();
      ctx.fillStyle = `rgb(${[112, 86, 62].map((c) => Math.round(c * lit)).join(",")})`;
      ctx.fill();
      // A line along the side at every tick height, where the ground is higher than it.
      ctx.strokeStyle = "rgba(255,236,200,.28)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let t = base + tick; t < max; t += tick) {
        const z = (t / 1000) * mesh.exag;
        for (let m = 0; m < idx.length - 1; m++) {
          const ka = idx[m], kb = idx[m + 1], ha = Math.max(0, h[ka]), hb = Math.max(0, h[kb]);
          if (ha <= t && hb <= t) continue;
          let f0 = 0, f1 = 1;
          if (ha <= t) f0 = (t - ha) / (hb - ha);
          if (hb <= t) f1 = (t - ha) / (hb - ha);
          const x = (f) => xs[ka] + (xs[kb] - xs[ka]) * f, y = (f) => ys[ka] + (ys[kb] - ys[ka]) * f;
          const p0 = v.project(x(f0), y(f0), z), p1 = v.project(x(f1), y(f1), z);
          ctx.moveTo(p0[0], p0[1]);
          ctx.lineTo(p1[0], p1[1]);
        }
      }
      ctx.stroke();
      ctx.strokeStyle = "rgba(0,0,0,.35)";
      ctx.stroke();
    }
  }

  /** A height scale standing at the block's left-most front corner, up to the highest ground. */
  function drawRuler(v) {
    const { half, tick, base, max } = terrain.stats;
    let best = null;
    for (const [x, y] of [[-half, -half], [half, -half], [half, half], [-half, half]]) {
      const p = v.project(x, y, mesh.baseZ);
      const front = (x < 0 ? v.facing.west : v.facing.east) || (y < 0 ? v.facing.south : v.facing.north);
      if (front && (!best || p[0] < best.p[0])) best = { x, y, p };
    }
    if (!best) return;
    const at = (m) => v.project(best.x, best.y, (m / 1000) * mesh.exag);
    const top = at(max), bottom = best.p;
    ctx.strokeStyle = "rgba(236,208,142,.85)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(bottom[0], bottom[1]);
    ctx.lineTo(top[0], top[1]);
    ctx.stroke();
    ctx.font = "11px -apple-system, 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    // Labels at least 14 px apart: every tick, or every 2nd, 5th or 10th (true scale squeezes the ruler).
    const px1 = Math.abs(bottom[1] - at(base + tick)[1]) || 1;
    const every = tick * ([1, 2, 5, 10, 20].find((m) => px1 * m >= 14) ?? 20);
    for (let t = base; t <= max + 1; t += every) {
      const p = at(t);
      ctx.beginPath();
      ctx.moveTo(p[0] - 5, p[1]);
      ctx.lineTo(p[0], p[1]);
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(10,16,24,.75)";
      const x = Math.max(p[0] - 8, ctx.measureText(metres(t)).width + 4); // zoomed in, the ruler can leave the canvas
      ctx.strokeText(metres(t), x, p[1]);
      ctx.fillStyle = "#ecd08e";
      ctx.fillText(metres(t), x, p[1]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "rgba(236,208,142,.85)";
    }
  }

  function drawSummit(v) {
    const { n } = terrain, k = ((n - 1) / 2) * n + (n - 1) / 2;
    const x = v.px[k], y = v.py[k], len = Math.max(26, H * 0.07);
    ctx.strokeStyle = "rgba(255,244,220,.95)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - len);
    ctx.stroke();
    ctx.fillStyle = "#c0392b";
    ctx.beginPath();
    ctx.moveTo(x, y - len);
    ctx.lineTo(x + 12, y - len + 4);
    ctx.lineTo(x, y - len + 8);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, 2.5, 0, Math.PI * 2);
    ctx.fill();
    const label = peak.elev_m != null ? `${name} · ${metres(peak.elev_m)}` : name;
    ctx.font = "600 12px -apple-system, 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(10,16,24,.8)";
    ctx.strokeText(label, x, y - len - 4);
    ctx.fillStyle = "#fff3d6";
    ctx.fillText(label, x, y - len - 4);
  }

  function request() {
    if (!raf && alive) raf = requestAnimationFrame(draw);
  }

  function setExag(x) {
    exag = exagPref = x;
    if (terrain) mesh = terrain.mesh(exag);
    setButtons();
    request();
  }

  // --- pointer: drag to turn and tilt, wheel or pinch to zoom ---------------------------------------------------
  const pointers = new Map();
  let drag = false, pinch0 = 0, zoom0 = 1;
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    drag = true;
    if (spin) { spin = false; setButtons(); }
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]);
      zoom0 = cam.zoom;
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      cam.zoom = Math.min(4, Math.max(0.6, (zoom0 * Math.hypot(a[0] - b[0], a[1] - b[1])) / (pinch0 || 1)));
    } else {
      cam.az -= (e.clientX - last[0]) * 0.008;
      cam.tilt = Math.min(1.45, Math.max(0.12, cam.tilt + (e.clientY - last[1]) * 0.006));
    }
    request();
  });
  const up = (e) => {
    pointers.delete(e.pointerId);
    drag = pointers.size > 0;
  };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    cam.zoom = Math.min(4, Math.max(0.6, cam.zoom * Math.exp(-e.deltaY * 0.0015)));
    request();
  }, { passive: false });
  canvas.tabIndex = 0;
  canvas.addEventListener("keydown", (e) => {
    const turn = { ArrowLeft: 0.12, ArrowRight: -0.12 }[e.key], tilt = { ArrowUp: 0.08, ArrowDown: -0.08 }[e.key];
    if (turn == null && tilt == null && e.key !== "+" && e.key !== "-") return;
    e.preventDefault();
    if (turn != null) cam.az += turn;
    if (tilt != null) cam.tilt = Math.min(1.45, Math.max(0.12, cam.tilt + tilt));
    if (e.key === "+") cam.zoom = Math.min(4, cam.zoom * 1.15);
    if (e.key === "-") cam.zoom = Math.max(0.6, cam.zoom / 1.15);
    request();
  });

  el.addEventListener("click", (e) => {
    if (e.target.closest(".p3-close")) return closeView();
    const x = e.target.closest("[data-exag]");
    if (x) return setExag(+x.dataset.exag);
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "spin") { spin = !spin; setButtons(); request(); }
    if (act === "reset") { Object.assign(cam, { az: AZ0, tilt: TILT0, zoom: 1 }); request(); }
  });

  canvas.addEventListener("contextrestored", request);
  const ro = new ResizeObserver(resize);
  ro.observe(stage);
  const back = document.activeElement;

  // Escape closes this view first, wherever the focus is, and not the card behind it (main.js handles the key after us).
  const onKey = (e) => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    closeView();
  };
  document.addEventListener("keydown", onKey, true);

  function closeView() {
    if (!alive) return;
    alive = false;
    document.removeEventListener("keydown", onKey, true);
    cancelAnimationFrame(raf);
    ro.disconnect();
    el.remove();
    if (current === view) current = null;
    back?.focus?.();
  }
  const view = { close: closeView };
  current = view;
  setButtons();
  el.querySelector(".p3-close").focus();

  loadPeak(peak.id).then((doc) => {
    if (!alive) return;
    terrain = createTerrain(doc);
    mesh = terrain.mesh(exag);
    const s = terrain.stats, km = Math.round(2 * s.half);
    const rows = [];
    if (peak.elev_m != null) rows.push(`<span><b>${metres(peak.elev_m)}</b> <span class="muted">${pick("surveyed height (Wikidata)", "मापी गई ऊंचाई (Wikidata)")}</span></span>`);
    rows.push(`<span><b>${metres(s.relief)}</b> <span class="muted">${pick(`from the lowest ground in view (${int(s.low)} m) to the highest`, `यहां की सबसे नीची ज़मीन (${int(s.low)} मी) से सबसे ऊंची तक`)}</span></span>`);
    rows.push(`<span><b>${km} × ${km} ${pick("km", "किमी")}</b> <span class="muted">${pick("of ground", "ज़मीन")}</span></span>`);
    facts.innerHTML = rows.join("");
    const notes = [];
    if (peak.elev_m != null && peak.elev_m - s.summit > OFF_M)
      notes.push(pick(`The model's summit here is ${int(s.summit)} m, ${int(peak.elev_m - s.summit)} m below the surveyed height: the peak is sharper than the model's 250 m pixels, or Wikidata's position is off the summit.`,
        `मॉडल में यहां चोटी ${int(s.summit)} मी की है, मापी गई ऊंचाई से ${int(peak.elev_m - s.summit)} मी कम: चोटी मॉडल के 250 मी के पिक्सेल से ज़्यादा नुकीली है, या Wikidata में इसकी जगह शिखर से हटकर है।`));
    if (s.max > s.summit + OFF_M) notes.push(pick(`Higher ground in view: ${int(s.max)} m.`, `यहां इससे ऊंची ज़मीन भी है: ${int(s.max)} मी।`));
    note.textContent = notes.join(" ");
    note.hidden = !notes.length;
    request();
  }).catch((err) => {
    if (!alive) return;
    console.warn("3D peak failed to load", err);
    facts.innerHTML = `<span class="muted">${pick("The terrain for this peak could not be loaded.", "इस चोटी की भू-आकृति लोड नहीं हो सकी।")}</span>`;
  });
  return view;
}
