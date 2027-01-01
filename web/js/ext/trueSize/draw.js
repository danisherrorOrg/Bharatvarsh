// The two places on a canvas, for the page and for the picture to share.
import { emblem, siteLabel } from "../../app/share.js";
import { pick } from "../../i18n/index.js";
import { int } from "../../format.js";
import { DIM, frame, GOLD, ground, INK, linesOf, rule, SANS, SERIF, write } from "../picture/shapes.js";
import { areaText, nameOf, roundKm, scaleFor, sentence } from "./model.js";

export const TOP = "#ffcf4d", UNDER = "#6fd0ff"; // the one that is moved, and the one it lies on
const SPECK = 14; // px: a shape smaller than this gets a ring around it

function path(s, scale) {
  const p = new Path2D(), cx = (s.box[0] + s.box[2]) / 2, cy = (s.box[1] + s.box[3]) / 2;
  for (const r of s.rings) {
    r.forEach(([x, y], i) => p[i ? "lineTo" : "moveTo"]((x - cx) * scale, (y - cy) * scale));
    p.closePath();
  }
  return p;
}

/** Draws into the box [x, y, w, h]. at: {dx, dy (km from the middle), turn (degrees)}; u: the size of lines and letters. Returns px per km. */
export function drawPair(ctx, [x, y, w, h], a, b, at, u = 1) {
  const scale = scaleFor(a, b, w - 36 * u, h - 76 * u), mx = x + w / 2, my = y + (h - 20 * u) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = "#0d2a47";
  ctx.fillRect(x, y, w, h);
  for (const [s, color, fill] of [[b, UNDER, "rgba(111,208,255,.34)"], [a, TOP, "rgba(255,207,77,.5)"]]) {
    ctx.save();
    ctx.translate(mx, my);
    if (s === a) { ctx.translate(at.dx * scale, at.dy * scale); ctx.rotate((at.turn * Math.PI) / 180); }
    const p = path(s, scale), size = Math.max(s.box[2] - s.box[0], s.box[3] - s.box[1]) * scale;
    ctx.lineJoin = "round";
    ctx.fillStyle = fill;
    ctx.fill(p, "evenodd");
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6 * u;
    ctx.stroke(p);
    if (size < SPECK * u) { ctx.beginPath(); ctx.arc(0, 0, SPECK * u, 0, 7); ctx.setLineDash([4 * u, 3 * u]); ctx.stroke(); }
    ctx.restore();
  }
  const km = roundKm((w * 0.3) / scale), len = km * scale, bx = x + w - 14 * u - len, by = y + h - 12 * u;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2 * u;
  ctx.beginPath();
  ctx.moveTo(bx, by - 6 * u); ctx.lineTo(bx, by); ctx.lineTo(bx + len, by); ctx.lineTo(bx + len, by - 6 * u);
  ctx.stroke();
  write(ctx, `${km >= 1 ? int(km) : km} ${pick("km", "किमी")}`, bx + len / 2, by - 8 * u, { size: 12 * u, font: SANS, align: "center" });
  ctx.restore();
  return scale;
}

/** The picture to share, 1080 × 1080. */
export function picture(a, b, at, notes) {
  const W = 1080, H = 1080, M = 48, cv = document.createElement("canvas"), ctx = cv.getContext("2d");
  cv.width = W; cv.height = H;
  ctx.font = `44px ${SERIF}`;
  const title = linesOf(ctx, sentence(a, b), W - 2 * M), head = 92 + title.length * 54, foot = 104 + (notes.length ? 30 : 0);
  ground(ctx, 0, 0, W, head);
  title.forEach((l, i) => write(ctx, l, M, 64 + i * 54, { size: 44 }));
  let x = M;
  for (const [s, color] of [[a, TOP], [b, UNDER]]) {
    ctx.fillStyle = color;
    ctx.fillRect(x, head - 47, 24, 24);
    x += 34 + write(ctx, `${nameOf(s)}, ${areaText(s.km2)}`, x + 34, head - 26, { size: 25, font: SANS, max: W / 2 - M - 50 }) + 36;
  }
  drawPair(ctx, [0, head, W, H - head - foot], a, b, at, 2);
  rule(ctx, 0, head - 4, W);
  ground(ctx, 0, H - foot, W, foot);
  rule(ctx, 0, H - foot, W);
  emblem(ctx, M + 20, H - foot + 42, 20);
  write(ctx, siteLabel(), M + 52, H - foot + 51, { size: 28, weight: "bold", color: GOLD });
  const small = [...(notes.length ? [notes.join(" ")] : []), pick("Both at one scale, in an equal-area projection. Outlines: geoBoundaries, Natural Earth", "दोनों एक ही पैमाने पर, समान-क्षेत्रफल प्रक्षेप में। सीमाएं: geoBoundaries, Natural Earth")];
  small.forEach((l, i) => write(ctx, l, M, H - foot + 84 + i * 28, { size: 20, font: SANS, color: DIM, max: W - 2 * M }));
  frame(ctx, W, H);
  return cv;
}
