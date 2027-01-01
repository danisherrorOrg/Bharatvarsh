// The picture to share: the map of India with your states in colour, and your counts. It is drawn in the browser, from the
// official borders of outlines.json, and goes nowhere unless it is saved or shared by hand.
import { pick } from "../../i18n/index.js";
import { int } from "../../format.js";
import { siteLabel } from "../../app/share.js";
import { readLines } from "../explore/printModel.js";

export const SIZE = [1080, 1350];
const SERIF = '"Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif', SANS = '-apple-system, "Segoe UI", system-ui, sans-serif';

/** Lines [[x, y], …] joined end to end into closed rings. Ends that meet are equal to the last digit: outlines.json has whole steps. */
export function ringsOf(lines) {
  const key = ([x, y]) => `${Math.round(x * 100)},${Math.round(y * 100)}`, at = new Map(), used = new Set(), rings = [];
  lines.forEach((l, i) => { for (const p of [l[0], l.at(-1)]) at.has(key(p)) ? at.get(key(p)).push(i) : at.set(key(p), [i]); });
  lines.forEach((l, i) => {
    if (used.has(i)) return;
    used.add(i);
    const ring = [...l];
    for (let next; key(ring[0]) !== key(ring.at(-1)) && (next = at.get(key(ring.at(-1))).find((j) => !used.has(j))) != null;) {
      used.add(next);
      const n = lines[next];
      ring.push(...(key(n[0]) === key(ring.at(-1)) ? n : [...n].reverse()).slice(1));
    }
    rings.push(ring);
  });
  return rings;
}

/** {w, outlines, states: Set of letters, dots: marks, rows: [[name, n, of]]} → {url, blob, name} */
export async function makePicture({ w, outlines, states, dots, rows }) {
  const [W, H] = SIZE, cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d"), { counties } = w.raw, all = w.raw.states;
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#17324a");
  bg.addColorStop(1, "#0b1824");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(201,164,92,.7)";
  ctx.lineWidth = 3;
  ctx.strokeRect(22, 22, W - 44, H - 44);

  ctx.textAlign = "center";
  ctx.fillStyle = "#ecd08e";
  ctx.font = `68px ${SERIF}`;
  ctx.fillText(pick("My India", "मेरा भारत"), W / 2, 108);
  ctx.fillStyle = "#efe4c6";
  ctx.font = `30px ${SANS}`;
  const [st, ci] = rows;
  ctx.fillText(pick(`${int(st[1])} of ${int(st[2])} states and union territories · ${int(ci[1])} of ${int(ci[2])} cities`, `${int(st[2])} में से ${int(st[1])} राज्य और केंद्र शासित प्रदेश · ${int(ci[2])} में से ${int(ci[1])} शहर`), W / 2, 160);

  // the map
  const lines = (outlines.read ??= readLines(outlines)), of = (k) => (k < 0 ? null : counties[k].state), box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const l of lines) for (const [x, y] of l.points) { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
  const top = 190, room = [W - 120, 830], s = Math.min(room[0] / (box[2] - box[0]), room[1] / (box[3] - box[1]));
  const ox = (W - (box[2] - box[0]) * s) / 2 - box[0] * s, oy = top + (room[1] - (box[3] - box[1]) * s) / 2 - box[1] * s;
  const path = (list, close) => { const p = new Path2D(); for (const r of list) { r.forEach(([x, y], i) => p[i ? "lineTo" : "moveTo"](x * s + ox, y * s + oy)); if (close) p.closePath(); } return p; };
  all.forEach((a, i) => {
    const edge = lines.filter((l) => (of(l.a) === a.code) !== (of(l.b) === a.code)).map((l) => l.points);
    ctx.fillStyle = states.has(a.abbr) ? `rgb(${w.stateColor[i].map((v) => v | 0).join(",")})` : "#33475a";
    ctx.fill(path(ringsOf(edge), true), "evenodd");
  });
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(11,24,36,.85)";
  ctx.lineWidth = 1.6;
  ctx.stroke(path(lines.filter((l) => of(l.a) !== of(l.b) && l.a >= 0 && l.b >= 0).map((l) => l.points)));
  ctx.strokeStyle = "#ecd08e";
  ctx.lineWidth = 2;
  ctx.stroke(path(lines.filter((l) => l.a < 0 || l.b < 0).map((l) => l.points)));
  ctx.fillStyle = "#ffcf4d";
  ctx.strokeStyle = "#2a1a06";
  ctx.lineWidth = 2;
  for (const d of dots) {
    if (d.x == null) continue;
    ctx.beginPath();
    ctx.arc(d.x * s + ox, d.y * s + oy, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // the sets, in two columns
  const sets = rows.slice(2).filter((r) => r[2]);
  sets.forEach(([name, n, total], i) => {
    const x = i % 2 ? W / 2 + 25 : 70, y = 1080 + Math.floor(i / 2) * 64, wide = W / 2 - 95;
    ctx.textAlign = "left";
    ctx.fillStyle = "#efe4c6";
    ctx.font = `25px ${SANS}`;
    ctx.fillText(name, x, y, wide - 110);
    ctx.textAlign = "right";
    ctx.fillStyle = n === total ? "#9be88f" : "#ecd08e";
    ctx.font = `600 25px ${SANS}`;
    ctx.fillText(`${int(n)} / ${int(total)}`, x + wide, y);
    ctx.fillStyle = "rgba(255,255,255,.14)";
    ctx.fillRect(x, y + 11, wide, 8);
    ctx.fillStyle = n === total ? "#9be88f" : "#ffcf4d";
    ctx.fillRect(x, y + 11, (wide * n) / total, 8);
  });
  ctx.textAlign = "center";
  ctx.fillStyle = "#b9ab88";
  ctx.font = `21px ${SANS}`;
  ctx.fillText(`Bharatvarsh · ${siteLabel()} · ${pick("Map", "नक्शा")}: geoBoundaries`, W / 2, H - 48);
  const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
  if (!blob) throw new Error("toBlob failed");
  return { url: URL.createObjectURL(blob), blob, name: "my-india.png" };
}
