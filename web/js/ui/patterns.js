// Patterns over the colours of a lens of categories (religion, language, crops, air quality), so that they can be told apart without
// colour: item k of a legend has pattern k, on the map and on its swatch. Off until "Patterns" in the legend is pressed; kept in the browser.
const KEY = "bharatvarsh.patterns";
let on = false;
try { on = localStorage.getItem(KEY) === "1"; } catch { /* storage blocked: off */ }
export const patternsOn = () => on;
export function setPatterns(v) {
  on = !!v;
  try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* storage blocked: for this visit only */ }
}

const N = 12; // side of a tile, css px
const L = (...p) => (c) => { for (const [a, b, d, e] of p) { c.moveTo(a, b); c.lineTo(d, e); } };
const dot = (r, ...p) => (c) => { for (const [x, y] of p) { c.moveTo(x + r, y); c.arc(x, y, r, 0, Math.PI * 2); } };
// The first is plain. Neighbours in the list differ in kind, not only in spacing.
const DRAW = [
  null, L([-3, 15, 15, -3], [-3, 3, 3, -3], [9, 15, 15, 9]), dot(1.7, [3, 3], [9, 9]), L([0, 6, 12, 6]), L([6, 0, 6, 12]), L([0, 6, 12, 6], [6, 0, 6, 12]),
  L([-3, -3, 15, 15], [9, -3, 15, 3], [-3, 9, 3, 15]), dot(3.2, [6, 6]), L([0, 3, 12, 3], [0, 9, 12, 9]), L([0, 0, 12, 12], [12, 0, 0, 12]), L([3, 0, 3, 12], [9, 0, 9, 12]),
  L([0, 9, 6, 3], [6, 3, 12, 9]), L([3, 6, 9, 6], [6, 3, 6, 9]), dot(1, [2, 2], [8, 2], [5, 6], [11, 6], [2, 10], [8, 10]),
];
export const PATTERNS = DRAW.length;

const tiles = new Map(); // "k|scale" → canvas
function tile(k, scale) {
  const id = `${k}|${scale}`;
  if (tiles.has(id)) return tiles.get(id);
  const cv = document.createElement("canvas");
  cv.width = cv.height = Math.round(N * scale);
  const c = cv.getContext("2d");
  c.scale(cv.width / N, cv.height / N);
  // A dark line with a light one beside it: seen on light and on dark colours.
  for (const [colour, off] of [["rgba(255,255,255,.55)", 0.9], ["rgba(0,0,0,.72)", 0]]) {
    c.save();
    c.translate(off, off);
    c.beginPath();
    DRAW[k](c);
    c.lineWidth = 1.5;
    c.strokeStyle = c.fillStyle = colour;
    if (DRAW[k].length === 1 && [2, 7, 13].includes(k)) c.fill(); else c.stroke();
    c.restore();
  }
  tiles.set(id, cv);
  return cv;
}
/** The tile of legend item k at `scale` device px per css px, null for the plain one. For the shared picture (app/share.js). */
export const patternTile = (k, scale = 2) => (DRAW[k % DRAW.length] ? tile(k % DRAW.length, scale) : null);
/** The CSS background-image of a legend swatch, "" for the plain one. */
export const swatch = (k) => (on && DRAW[k % DRAW.length] ? `background-image:url(${tile(k % DRAW.length, 2).toDataURL()});background-size:${N}px;` : "");

/** The static map layer, over the land and under the rivers. Only a lens of categories is patterned; band() is the range picked in the legend. */
export function patternLayer(grid, owner, band) {
  const made = new Map(); // lens → {sum, paths}
  const paths = (lens) => {
    const was = made.get(lens);
    let sum = 0;
    if (lens.live) for (const v of lens.values) sum = (sum * 31 + (v ?? 99)) | 0; // a live lens is filled in place
    if (was && was.sum === sum) return was.paths;
    const C = grid.corners, out = lens.categories.map(() => null);
    for (let i = 0; i < grid.size; i++) {
      const v = lens.values[i];
      if (v == null || owner[i] < 0) continue;
      const p = (out[v] ??= new Path2D()), x = grid.cx(i), y = grid.cy(i);
      p.moveTo(x + C[0][0], y + C[0][1]);
      for (let k = 1; k < 6; k++) p.lineTo(x + C[k][0], y + C[k][1]);
      p.closePath();
    }
    made.set(lens, { sum, paths: out });
    return out;
  };
  return {
    id: "patterns", z: 35, keepClean: true, visible: () => on, sig: () => "p",
    draw(ctx, vp, w, o) {
      const lens = o.lens;
      if (lens?.format !== "category") return;
      const m = ctx.getTransform(), dpr = Math.min(3, Math.max(1, Math.round(o.dpr))), b = band?.(lens);
      paths(lens).forEach((p, k) => {
        const kind = k % DRAW.length;
        if (!p || !DRAW[kind]) return;
        const t = lens.categories.length > 1 ? k / (lens.categories.length - 1) : 0;
        if (b && (t < b[0] || t > b[1])) return;
        const pat = ctx.createPattern(tile(kind, dpr), "repeat");
        pat.setTransform(new DOMMatrix().scale(o.dpr / dpr / m.a, o.dpr / dpr / m.d)); // the same size on the screen at every zoom
        ctx.fillStyle = pat;
        ctx.fill(p);
      });
    },
  };
}
