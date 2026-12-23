// One label placer for every map layer. A layer does not write its names itself: it hands them to o.labels.add() while it
// draws, and when all layers are done the names are placed together, the most important first, so two layers never write
// over each other, over a wonder's plate or over a city banner. A place already named close by (a capital under its city's
// banner, a town beside its station) is not named twice.
//
//   const labels = createLabels()
//   labels.add({text, x, y, font, fill, stroke, prio, …})   see add()
//   labels.block([x0, y0, x1, y1], text?)                   a box names must keep clear of
//   labels.soften([x0, y0, x1, y1])                    a box only the `soft` names keep clear of (the big state names)
//   labels.flush(ctx)                                       place and draw (ctx in screen css px) → what was drawn
//
// PRIO: a layer adds up to 9.9 to its own number for the more important of its things.
import { placeName } from "../i18n/index.js";
import { textScale } from "../ui/bigText.js";

export const PRIO = Object.freeze({
  SEA: 100, CAPITAL: 90, PEAK: 70, HERITAGE: 60, AREA: 55, STATION: 50, LAKE: 45, TOWN: 40, RIVER: 38, DAM: 35, FALLS: 32, HARBOUR: 30,
  CANAL: 28, FOREST: 25, ZOO: 22, METRO: 20, DISTRICT: 10, DISTRICT_LENS: 57,
});
/** 0…9.9 on a log scale: v at `top` or more gives 9.9. */
export const weight = (v, top) => (v > 0 ? Math.min(9.9, (Math.log1p(v) / Math.log1p(top)) * 9.9) : 0);

const GAP = 2; // px kept free around each name
const TWICE = 150; // px: the same name nearer than this is the same place
const CELL = 96; // px, buckets of the collision grid
const key = (s) => String(s || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

export function createLabels() {
  const queue = [];
  const blocks = [], softBoxes = [];
  return {
    /**
     * x, y: css px on this canvas. align "center" | "left"; angle in radians (about x, y); size: the font's px, for the box.
     * soft: true gives way to the boxes of soften() as well. "Bigger text" makes every name bigger here.
     * said: what is written when it is not placeName(text) (i18n placeOf); `text` still tells the same place.
     * spots: [[x, y, angle], …] places to try in turn, for a name that may stand anywhere along its river.
     * once: false lets the same name stand near itself (a long river).
     */
    add(l) { if (l.text) queue.push(l); },
    block(box, text = "") { blocks.push([box, text]); },
    soften(box) { softBoxes.push(box); },
    get size() { return queue.length; },
    flush(ctx) {
      const grid = new Map(), names = new Map(), drawn = [];
      const cells = (b, f) => {
        for (let i = Math.floor(b[0] / CELL); i <= Math.floor(b[2] / CELL); i++) {
          for (let j = Math.floor(b[1] / CELL); j <= Math.floor(b[3] / CELL); j++) if (f(`${i},${j}`)) return true;
        }
        return false;
      };
      const put = (b, text, x, y) => {
        cells(b, (k) => { grid.has(k) ? grid.get(k).push(b) : grid.set(k, [b]); });
        const n = key(text);
        if (n) names.has(n) ? names.get(n).push([x, y]) : names.set(n, [[x, y]]);
      };
      const hit = (b) => cells(b, (k) => (grid.get(k) || []).some((q) => b[0] < q[2] && q[0] < b[2] && b[1] < q[3] && q[1] < b[3]));
      for (const [b, text] of blocks) put(b, text, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2);
      const big = textScale();
      ctx.save();
      ctx.lineJoin = "round";
      ctx.textBaseline = "middle";
      queue.forEach((l, i) => (l.i = i));
      queue.sort((a, b) => (b.prio || 0) - (a.prio || 0) || a.i - b.i);
      const place = (l) => {
        const n = key(l.text);
        if (l.once !== false && names.get(n)?.some(([x, y]) => Math.hypot(x - l.x, y - l.y) < TWICE)) return false;
        ctx.font = big === 1 ? l.font : l.font.replace(/([\d.]+)px/, (_, px) => `${(px * big).toFixed(1)}px`);
        const said = l.said || placeName(l.text), w = ctx.measureText(said).width, h = (l.size || 11) * 1.15 * big;
        let b;
        if (l.angle) {
          const c = Math.abs(Math.cos(l.angle)), s = Math.abs(Math.sin(l.angle)), bw = (w * c + h * s) / 2, bh = (w * s + h * c) / 2;
          b = [l.x - bw, l.y - bh, l.x + bw, l.y + bh];
        } else {
          const x0 = l.align === "left" ? l.x : l.x - w / 2;
          b = [x0 - GAP, l.y - h / 2, x0 + w + GAP, l.y + h / 2];
        }
        if (hit(b) || (l.soft && softBoxes.some((q) => b[0] < q[2] && q[0] < b[2] && b[1] < q[3] && q[1] < b[3]))) return false;
        put(b, l.text, l.x, l.y);
        ctx.textAlign = l.align || "center";
        ctx.strokeStyle = l.stroke;
        ctx.fillStyle = l.fill;
        ctx.lineWidth = l.lw || 3;
        if (l.angle) {
          ctx.save();
          ctx.translate(l.x, l.y);
          ctx.rotate(l.angle);
          ctx.strokeText(said, 0, 0);
          ctx.fillText(said, 0, 0);
          ctx.restore();
        } else {
          ctx.strokeText(said, l.x, l.y);
          ctx.fillText(said, l.x, l.y);
        }
        drawn.push({ text: l.text, box: b, prio: l.prio });
        return true;
      };
      for (const l of queue) l.spots ? l.spots.some(([x, y, angle]) => place({ ...l, x, y, angle })) : place(l);
      ctx.restore();
      queue.length = 0;
      return drawn;
    },
  };
}
