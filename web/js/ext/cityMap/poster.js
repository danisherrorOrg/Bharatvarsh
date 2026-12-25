// The picture to keep: the whole map with its numbers, and the list of places under it.
import { pick } from "../../i18n/index.js";

const FONT = 'Georgia, "Noto Serif", "Noto Serif Devanagari", "Kohinoor Devanagari", "Nirmala UI", serif';
const CREDIT = "© OpenStreetMap contributors, Overture Maps Foundation · Terrain Tiles";

/** A canvas `width` px wide. */
export function makePoster(scene, spots, width = 3000) {
  const u = width / 100, scale = width / scene.W, high = Math.round(scene.height * scale), cols = 4;
  const rows = Math.ceil(spots.length / cols), foot = Math.round((rows * 2.5 + 7.6) * u);
  const c = document.createElement("canvas"), ctx = c.getContext("2d");
  c.width = width; c.height = high + foot;
  scene.draw(ctx, { x0: 0, y0: scene.top, scale, width, height: high });
  const disc = (x, y, n, r) => {
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = "#8a2f1c"; ctx.fill(); ctx.lineWidth = r * 0.16; ctx.strokeStyle = "#fff6e2"; ctx.stroke();
    ctx.fillStyle = "#fff6e2"; ctx.font = `700 ${r * 1.15}px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(n, x, y + r * 0.06);
  };
  spots.forEach((s, i) => disc(Math.min(width - u * 1.2, Math.max(u * 1.2, s.x * scale)), Math.min(high - u * 1.2, (s.y - scene.top) * scale), i + 1, u * 0.95));
  ctx.fillStyle = "#fbf0d6"; ctx.fillRect(0, high, width, foot);
  ctx.fillStyle = "#8a2f1c"; ctx.fillRect(0, high, width, u * 0.35);
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  const fitted = (text, size, weight, max) => { ctx.font = `${weight} ${size}px ${FONT}`; const w = ctx.measureText(text).width; if (w > max) ctx.font = `${weight} ${(size * max) / w}px ${FONT}`; };
  spots.forEach((s, i) => {
    const x = (2.4 + ((i / rows) | 0) * (97 / cols)) * u, y = high + (2.6 + (i % rows) * 2.5) * u;
    disc(x, y, i + 1, u * 0.85);
    ctx.textAlign = "left"; ctx.fillStyle = "#3b2a1e";
    const name = pick(s.place.en, s.place.hi || s.place.en);
    fitted(name, u * 1.35, "600", (97 / cols - 3) * u); ctx.fillText(name, x + u * 1.5, y);
  });
  ctx.fillStyle = "#6d5a49";
  const y = high + foot - u * 3.4, d = scene.data, about = d.about_en ? pick(d.about_en, d.about_hi) : pick(d.fact_en || "", d.fact_hi || "");
  fitted(about, u * 1.25, "italic 400", width - u * 4); ctx.fillText(about, u * 2, y);
  const last = `${pick("A picture, not to scale: the landmarks are drawn much larger than they are.", "यह चित्र है, पैमाने पर नहीं: मशहूर जगहें असल से बहुत बड़ी बनाई गई हैं।")}  ${CREDIT} · Bharatvarsh`;
  fitted(last, u * 1.05, "400", width - u * 4); ctx.fillText(last, u * 2, y + u * 1.9);
  return c;
}
