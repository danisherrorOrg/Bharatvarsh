// The globe on a canvas: the sea, the pieces of land where they stood, India in gold, and what the step tells of (ice, coal, lava, mountains).
import { pick } from "../../i18n/index.js";
import { ball, both, eye, turnAt, turned } from "./model.js";
import { NAMES } from "./story.js";

const LAND = "#6d8f6f", HOME = "#b79a5c", GOLD = "#ffcf4d";
const COAL = [[86.4, 23.75], [87.1, 23.6], [85.2, 20.95], [82.7, 22.35], [79.5, 18.4]].map((p) => ball(...p)); // Jharia, Raniganj, Talcher, Korba, Singareni
const LAVA = [[73.8, 19.6], [75.5, 20.3], [74.2, 17.6], [77.2, 21.2], [76, 18.6], [72.9, 21.3]].map((p) => ball(...p)); // on the Deccan Traps
const ICE = [[77, 28], [80, 25], [84, 22.5], [78, 21], [76, 16], [79, 12], [73, 25]].map((p) => ball(...p));
const HILLS = [[74.6, 35.2], [77, 32.6], [79.6, 30.7], [82, 29.4], [84.6, 28.4], [87.2, 27.9], [90, 28], [92.8, 28.2], [95.2, 29.5]].map((p) => ball(...p)); // along the Himalaya

/** A ring as a path. What is behind the globe is drawn along its edge; a ring wholly behind is left out. */
function ringPath(path, m, ring, cx, cy, r) {
  if (!ring.some((p) => m[6] * p[0] + m[7] * p[1] + m[8] * p[2] > 0)) return;
  ring.forEach((p, i) => {
    let [x, y, z] = turned(m, p);
    if (z < 0) { const l = Math.hypot(x, y) || 1; x /= l; y /= l; }
    path[i ? "lineTo" : "moveTo"](cx + x * r, cy - y * r);
  });
  path.closePath();
}

/** at: {age, lon, lat (what the eye is over), mark}. */
export function drawGlobe(ctx, w, h, drift, at) {
  const cx = w / 2, cy = h / 2, r = Math.max(40, Math.min(w, h) / 2 - 8), see = eye(at.lon, at.lat), u = Math.max(0.8, Math.min(1.4, r / 250));
  ctx.clearRect(0, 0, w, h);
  const sea = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
  sea.addColorStop(0, "#1f5b8c"); sea.addColorStop(0.75, "#103a61"); sea.addColorStop(1, "#08213b");
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fillStyle = sea; ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.lineJoin = "round";

  const line = (points, color, width) => {
    ctx.beginPath();
    let on = false;
    for (const p of points) { const [x, y, z] = turned(see, p); if (z > 0) ctx[on ? "lineTo" : "moveTo"](cx + x * r, cy - y * r); on = z > 0; }
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  };
  for (const lat of [-60, -30, 30, 60]) line(Array.from({ length: 73 }, (_, i) => ball(i * 5, lat)), "rgba(200,225,255,.13)", 1);
  for (let lon = 0; lon < 360; lon += 30) line(Array.from({ length: 33 }, (_, i) => ball(lon, i * 5 - 80)), "rgba(200,225,255,.13)", 1);

  let home = see;
  for (const plate of drift.plates.values()) {
    const t = turnAt(drift, plate, at.age);
    if (!t) continue;
    const m = both(see, t), path = new Path2D();
    if (plate === drift.home) home = m;
    for (const c of plate.pieces) if (c.from >= at.age) ringPath(path, m, c.ring, cx, cy, r);
    ctx.fillStyle = ctx.strokeStyle = plate === drift.home ? HOME : LAND;
    ctx.lineWidth = 1; // closes the seams between the pieces
    ctx.fill(path); ctx.stroke(path);
  }
  line(Array.from({ length: 73 }, (_, i) => ball(i * 5, 0)), "rgba(255,255,255,.5)", 1.2);

  const india = new Path2D();
  for (const ring of drift.india) ringPath(india, home, ring, cx, cy, r);
  ctx.fillStyle = GOLD; ctx.fill(india);
  ctx.strokeStyle = "#4a3300"; ctx.lineWidth = 1.2; ctx.stroke(india);

  const each = (list, fn) => list.forEach((p, i) => { const [x, y, z] = turned(home, p); if (z > 0.05) fn(cx + x * r, cy - y * r, i); });
  const dot = (x, y, size, fill, edge) => { ctx.beginPath(); ctx.arc(x, y, size, 0, 7); ctx.fillStyle = fill; ctx.fill(); if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 1; ctx.stroke(); } };
  if (at.mark === "ice") each(ICE, (x, y) => dot(x, y, 5 * u, "rgba(240,250,255,.95)", "#7fb2d6"));
  if (at.mark === "coal") each(COAL, (x, y) => dot(x, y, 4 * u, "#14161a", "#fff"));
  if (at.mark === "lava") each(LAVA, (x, y) => { dot(x, y, 8 * u, "rgba(255,90,30,.4)"); dot(x, y, 3.6 * u, "#e02b10"); });
  if (at.age < 50) {
    const s = (3 + 7 * (1 - at.age / 50)) * u; // the mountains grow from the meeting to today
    each(HILLS, (x, y) => { ctx.beginPath(); ctx.moveTo(x - s * 0.8, y + s * 0.5); ctx.lineTo(x, y - s); ctx.lineTo(x + s * 0.8, y + s * 0.5); ctx.closePath(); ctx.fillStyle = "#fff"; ctx.fill(); ctx.strokeStyle = "#5b4636"; ctx.lineWidth = 1; ctx.stroke(); });
  }

  const placed = [];
  const word = (text, x, y, color, size, slope = "") => {
    ctx.font = `${slope} ${Math.round(size * u)}px system-ui, sans-serif`;
    const half = ctx.measureText(text).width / 2 + 3, tall = size * u * 0.7;
    if (Math.hypot(Math.abs(x - cx) + half, y - cy) > r || placed.some((p) => Math.abs(p[0] - x) < p[2] + half && Math.abs(p[1] - y) < p[3] + tall)) return; // no room
    placed.push([x, y, half, tall]);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.lineWidth = 3; ctx.strokeStyle = "rgba(5,15,28,.75)"; ctx.strokeText(text, x, y);
    ctx.fillStyle = color; ctx.fillText(text, x, y);
  };
  each([ball(80, 7.5)], (x, y) => word(pick("India", "भारत"), x + 26 * u, y + 8 * u, GOLD, 16, "bold"));
  let asia = null;
  for (const n of drift.names) {
    const t = turnAt(drift, n.plate, at.age);
    if (!t) continue;
    const p = turned(t, n.at), [x, y, z] = turned(see, p);
    if (n.id === "asia") asia = p;
    if (z > 0.2) word(pick(...NAMES[n.id]), cx + x * r, cy - y * r, "#f3f6ee", 13);
  }
  if (asia && at.age > 62 && at.age < 250) { // the sea between India and Asia
    const t = turnAt(drift, drift.home, at.age), a = turned(t, ball(80, 30)), [x, y, z] = turned(see, a.map((v, i) => v * 0.6 + asia[i] * 0.4));
    if (z > 0.2) word(pick("Tethys Sea", "टेथिस सागर"), cx + x * r, cy - y * r, "#a9d4ff", 13, "italic");
  }
  const [ex, ey] = turned(see, ball(at.lon - 52, 0));
  word(pick("Equator", "भूमध्य रेखा"), cx + ex * r, cy - ey * r - 9 * u, "rgba(255,255,255,.75)", 11);
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.strokeStyle = "rgba(160,205,255,.45)"; ctx.lineWidth = 1.5; ctx.stroke();
}
