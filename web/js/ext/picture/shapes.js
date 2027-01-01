// The square and the tall picture of the map, for the chat and story apps of a phone: the lens as a title, the map, and a legend
// in type that can be read on a small screen. The wide one is app/share.js composeImage().
import { creditFor, emblem, lensSays, NO_DATA, siteLabel } from "../../app/share.js";
import { drawn, lang, pick, placeName } from "../../i18n/index.js";
import { NO_DATA_CSS } from "../../world.js";

export const SHAPES = { wide: [1600, 900], square: [1080, 1080], tall: [1080, 1920] };
// Devanagari comes from the device: none of the first names has it.
const DEVANAGARI = '"Noto Serif Devanagari", "Kohinoor Devanagari", "Nirmala UI", "Noto Sans Devanagari"';
export const SERIF = `"Palatino Linotype", Palatino, "Book Antiqua", Georgia, ${DEVANAGARI}, serif`;
export const SANS = `-apple-system, "Segoe UI", system-ui, ${DEVANAGARI}, sans-serif`;
export const GOLD = "#ecd08e", INK = "#f3e6c4", DIM = "#c9bb97";

/** Writes `text` at (x, y), in smaller type where it is wider than `max`. Returns its width. */
export function write(ctx, text, x, y, { size, max = Infinity, color = INK, font = SERIF, weight = "", align = "left" }) {
  ctx.font = `${weight} ${size}px ${font}`;
  const w = ctx.measureText(text).width;
  if (w > max) ctx.font = `${weight} ${Math.floor((size * max) / w)}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(text, x, y);
  ctx.textAlign = "left";
  return Math.min(w, max);
}

/** `text` in lines no wider than `max`, in the font that is set. */
export function linesOf(ctx, text, max) {
  const lines = [];
  for (const word of String(text).split(" ")) {
    const longer = lines.length ? `${lines.at(-1)} ${word}` : null;
    if (longer && ctx.measureText(longer).width <= max) lines[lines.length - 1] = longer; else lines.push(word);
  }
  return lines;
}

export function ground(ctx, x, y, w, h) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, "#24364a"); g.addColorStop(1, "#111a25");
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}
export const rule = (ctx, x, y, w) => { ctx.fillStyle = "#c9a45c"; ctx.fillRect(x, y, w, 4); };
export function frame(ctx, W, H) { ctx.strokeStyle = "rgba(201,164,92,.85)"; ctx.lineWidth = 4; ctx.strokeRect(2, 2, W - 4, H - 4); }

/** info: what composeImage() gets (app/share.js). shape: "square" or "tall". */
export function composeShape(info, shape) {
  const [W, H] = SHAPES[shape], tall = shape === "tall", M = 48, { lens, selection: sel } = info;
  const cv = document.createElement("canvas"), ctx = cv.getContext("2d");
  cv.width = W; cv.height = H;

  // The legend first: its height says what is left for the map.
  const used = lens?.categories?.length ? new Set(lens.values) : null;
  const names = used ? [...lens.categories.map((c, k) => ({ name: drawn(c.name), color: c.color, k })).filter((c) => used.has(c.k)), { name: NO_DATA, color: NO_DATA_CSS, k: -1 }] : [];
  const size = names.length <= 12 ? 26 : tall ? 22 : 20, row = size + (tall ? 14 : 11);
  ctx.font = `${size}px ${SANS}`;
  const cols = names.length ? Math.max(1, Math.min(tall ? 3 : 5, Math.floor((W - 2 * M) / (Math.max(...names.map((c) => ctx.measureText(c.name).width)) + 56)))) : 1;
  const rows = Math.ceil(names.length / cols), legend = names.length ? rows * row + 10 : lens?.ramp?.length ? 96 : 0;
  const head = tall ? 290 : 128, foot = legend + (tall ? 200 : 104), mapH = H - head - foot;

  ctx.fillStyle = "#0d2a47";
  ctx.fillRect(0, head, W, mapH);
  const map = document.createElement("canvas");
  map.width = W; map.height = mapH;
  let ok = false;
  try { ok = info.renderMap(map, W, mapH, mapH < 700 ? 1.5 : 2); } catch (err) { console.warn("picture: map render failed", err); } // names large enough for a phone
  if (ok) ctx.drawImage(map, 0, head);

  // --- the title
  ground(ctx, 0, 0, W, head);
  rule(ctx, 0, head - 4, W);
  const title = lens ? drawn(lens.name) : pick("India, as it is", "भारत, जैसा वह है"), says = lens ? drawn(lensSays(lens)) : pick("Land, hills, rivers and cities", "ज़मीन, पहाड़, नदियां और शहर");
  const where = sel?.name ? [placeName(sel.name), sel.sub && drawn(sel.sub)].filter(Boolean).join(" · ") : "";
  if (tall) {
    emblem(ctx, M + 30, 78, 30);
    write(ctx, pick("BHARATVARSH", "भारतवर्ष"), M + 78, 91, { size: 36, weight: "bold", color: GOLD });
    write(ctx, title, M, 176, { size: 66, max: W - 2 * M, color: INK });
    write(ctx, says, M, 222, { size: 30, max: W - 2 * M, color: DIM, font: SANS });
    if (where) write(ctx, where, M, 264, { size: 30, max: W - 2 * M, color: GOLD, font: SANS });
  } else {
    write(ctx, title, M, 62, { size: 48, max: W - 2 * M, color: INK });
    write(ctx, [says, where].filter(Boolean).join("  |  "), M, 102, { size: 26, max: W - 2 * M, color: DIM, font: SANS });
  }

  // --- the legend
  const y0 = H - foot;
  ground(ctx, 0, y0, W, foot);
  rule(ctx, 0, y0, W);
  if (names.length) names.forEach((c, i) => {
    const x = M + (i % cols) * ((W - 2 * M) / cols), y = y0 + 22 + Math.floor(i / cols) * row;
    ctx.fillStyle = c.color;
    ctx.fillRect(x, y, 34, size);
    const tile = c.k >= 0 ? info.pattern?.(c.k) : null;
    if (tile) { const p = ctx.createPattern(tile, "repeat"); p.setTransform(new DOMMatrix().translate(x, y)); ctx.fillStyle = p; ctx.fillRect(x, y, 34, size); }
    write(ctx, c.name, x + 46, y + size - 4, { size, font: SANS, max: (W - 2 * M) / cols - 50 });
  });
  else if (lens?.ramp?.length) {
    const none = NO_DATA, wn = write(ctx, none, W - M, y0 + 50, { size: 26, font: SANS, align: "right" }), rw = W - 2 * M - wn - 90;
    ctx.fillStyle = NO_DATA_CSS;
    ctx.fillRect(W - M - wn - 44, y0 + 28, 34, 26);
    const g = ctx.createLinearGradient(M, 0, M + rw, 0);
    lens.ramp.forEach((c, i) => g.addColorStop(i / (lens.ramp.length - 1), c));
    ctx.fillStyle = g;
    ctx.fillRect(M, y0 + 28, rw, 26);
    write(ctx, `≤ ${info.formatValue(lens, 0)}`, M, y0 + 88, { size: 26, font: SANS });
    write(ctx, `≥ ${info.formatValue(lens, 1)}`, M + rw, y0 + 88, { size: 26, font: SANS, align: "right" });
  }

  // --- where it is from. On the tall one it stays clear of the lower edge.
  const y = y0 + legend + (tall ? 62 : 50), site = siteLabel();
  write(ctx, site, tall ? M : M + 52, y, { size: tall ? 36 : 28, weight: "bold", color: GOLD });
  if (!tall) emblem(ctx, M + 20, y - 9, 20);
  ctx.font = `20px ${SANS}`;
  linesOf(ctx, drawn(creditFor(lens)), W - 2 * M).slice(0, 2).forEach((l, i) => write(ctx, l, M, y + 36 + i * 28, { size: 20, font: SANS, color: DIM }));
  frame(ctx, W, H);
  cv.lang = lang();
  return cv;
}
