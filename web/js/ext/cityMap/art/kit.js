// The drawing kit of the illustrated city maps: ink outlines and flat colours, the parts that Indian buildings are made of.
//
// Everything is drawn from the front and a little from above, as on a painted picture map: a wall is a rectangle, its flat
// roof a paler strip behind it. x runs to the right, y down; `y` of a part is its foot. A landmark is drawn 100 units wide
// around x = 0 with its foot at y = 0 (landmarks.js); houses and trees are drawn in metres (scene.js).

const cache = new Map();
/** A colour made lighter (f > 0) or darker (f < 0). "#rrggbb" only. */
export function shade(hex, f) {
  const key = hex + f;
  let out = cache.get(key);
  if (!out) {
    const n = parseInt(hex.slice(1), 16), to = f > 0 ? 255 : 0, k = Math.abs(f);
    out = "#" + [16, 8, 0].map((s) => Math.round(((n >> s) & 255) * (1 - k) + to * k).toString(16).padStart(2, "0")).join("");
    cache.set(key, out);
  }
  return out;
}

/** Random numbers that are the same at every visit. */
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DARK = "#4a3527";

/** The kit for one canvas. `ink` is the outline's colour, `line` its width in the units of the drawing. */
export function createKit(ctx, { ink = "#3b2a1e", line = 0.45 } = {}) {
  const k = { ctx, ink, line };
  const finish = (fill, stroke = true, w = 1) => {
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = k.ink; ctx.lineWidth = k.line * w; ctx.stroke(); }
  };
  const path = (pts, close = true) => {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    if (close) ctx.closePath();
  };
  k.finish = finish;
  k.poly = (pts, fill, stroke = true) => { path(pts); finish(fill, stroke); };
  k.stroke = (pts, color = k.ink, w = 1) => { path(pts, false); ctx.strokeStyle = color; ctx.lineWidth = k.line * w; ctx.stroke(); };
  k.rect = (x, y, w, h, fill, stroke = true) => { ctx.beginPath(); ctx.rect(x, y - h, w, h); finish(fill, stroke); };
  k.oval = (x, y, rx, ry, fill, stroke = true) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); finish(fill, stroke); };

  /** A block: its front, a darker band at the right and the roof behind. d: depth of the roof. */
  k.box = (x, y, w, h, fill, d = 0, roof = shade(fill, 0.28)) => {
    if (d) k.poly([x, y - h, x + w, y - h, x + w - d * 0.35, y - h - d, x + d * 0.35, y - h - d], roof);
    k.rect(x, y, w, h, fill);
    ctx.fillStyle = "rgba(60,30,20,.13)";
    ctx.fillRect(x + w * 0.8, y - h, w * 0.2, h);
  };
  /** A round tower or bastion that narrows upwards. */
  k.tower = (x, y, w, h, fill, { taper = 0.12, top = true, merlons = false } = {}) => {
    const t = (w * taper) / 2, a = x - w / 2, b = x + w / 2, e = w * 0.13;
    ctx.beginPath();
    ctx.moveTo(a, y); ctx.lineTo(a + t, y - h); ctx.lineTo(b - t, y - h); ctx.lineTo(b, y);
    ctx.quadraticCurveTo(x, y + e * 2, a, y);
    finish(fill);
    ctx.beginPath();
    ctx.moveTo(x + w * 0.17, y + e * 0.8); ctx.lineTo(x + w * 0.17, y - h); ctx.lineTo(b - t, y - h); ctx.lineTo(b, y);
    ctx.fillStyle = "rgba(60,30,20,.16)"; ctx.fill();
    if (top) k.oval(x, y - h, w / 2 - t, e, shade(fill, 0.3));
    if (merlons) k.merlons(a + t, y - h + e * 0.6, w - 2 * t, fill, w / 6);
  };
  /** A row of battlements standing on a wall's edge. */
  k.merlons = (x, y, w, fill, step = 2.2, h = step * 0.75) => {
    const n = Math.max(2, Math.round(w / step)), s = w / n;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = x + i * s + s * 0.14, b = a + s * 0.72;
      ctx.moveTo(a, y); ctx.lineTo(a, y - h * 0.6); ctx.lineTo((a + b) / 2, y - h); ctx.lineTo(b, y - h * 0.6); ctx.lineTo(b, y); ctx.closePath();
    }
    finish(fill, true, 0.7);
  };
  /** The outline of an arch, its foot at y. kind: round, point (four-centred) or cusp (the scalloped arch of Rajput halls). */
  const archPath = (x, y, w, h, kind) => {
    const r = Math.min(w / 2, h), s = y - h + r * (kind === "round" ? 1 : 0.95), m = x + w / 2;
    ctx.moveTo(x, y); ctx.lineTo(x, s);
    if (kind === "round") ctx.arc(m, s, w / 2, Math.PI, 0);
    else if (kind === "cusp") {
      const p = [[x + w * 0.04, y - h + r * 0.5], [x + w * 0.25, y - h + r * 0.18], [m, y - h], [x + w * 0.75, y - h + r * 0.18], [x + w * 0.96, y - h + r * 0.5], [x + w, s]];
      let [px, py] = [x, s];
      for (const [qx, qy] of p) { ctx.quadraticCurveTo((px + qx) / 2 + (qx - m) * 0.14, (py + qy) / 2 - r * 0.12, qx, qy); [px, py] = [qx, qy]; }
    } else { ctx.quadraticCurveTo(x, y - h + r * 0.35, m, y - h); ctx.quadraticCurveTo(x + w, y - h + r * 0.35, x + w, s); }
    ctx.lineTo(x + w, y); ctx.closePath();
  };
  k.arch = (x, y, w, h, fill = DARK, kind = "point", stroke = true) => { ctx.beginPath(); archPath(x - w / 2, y, w, h, kind); finish(fill, stroke, 0.8); };
  /** n arches in a row between x and x + w. */
  k.arcade = (x, y, w, h, n, fill = DARK, kind = "point", gap = 0.3) => {
    const s = w / n;
    ctx.beginPath();
    for (let i = 0; i < n; i++) archPath(x + (i + gap / 2) * s, y, s * (1 - gap), h, kind);
    finish(fill, true, 0.6);
  };
  /** Rows of small windows. */
  k.windows = (x, y, w, h, cols, rows, fill = DARK, kind = "point", size = 0.5) => {
    const s = w / cols, r = h / rows;
    ctx.beginPath();
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) archPath(x + (i + (1 - size) / 2) * s, y - j * r - r * 0.22, s * size, r * 0.58, kind);
    finish(fill, false);
  };
  k.finial = (x, y, h, fill = "#e8b93c") => {
    k.stroke([x, y, x, y - h], k.ink, 1.1);
    k.oval(x, y - h * 0.3, h * 0.17, h * 0.17, fill); k.oval(x, y - h * 0.62, h * 0.11, h * 0.11, fill);
  };
  /** A dome standing on y. kind: onion, round, low (a flat one) or rib (onion with ribs). */
  k.dome = (x, y, r, fill, kind = "onion", { top = r * 0.55, gold = "#e8b93c", lotus = true } = {}) => {
    const h = { onion: 1.35, rib: 1.35, round: 1, low: 0.7 }[kind] * r, bulge = kind === "onion" || kind === "rib" ? 1.12 : 1;
    const shape = () => {
      ctx.beginPath(); ctx.moveTo(x - r * 0.9, y);
      if (bulge > 1) {
        ctx.bezierCurveTo(x - r * 1.28, y - h * 0.42, x - r * 0.62, y - h * 0.8, x, y - h);
        ctx.bezierCurveTo(x + r * 0.62, y - h * 0.8, x + r * 1.28, y - h * 0.42, x + r * 0.9, y);
      } else {
        ctx.bezierCurveTo(x - r * 1.02, y - h * 0.75, x - r * 0.55, y - h, x, y - h);
        ctx.bezierCurveTo(x + r * 0.55, y - h, x + r * 1.02, y - h * 0.75, x + r * 0.9, y);
      }
      ctx.closePath();
    };
    shape(); ctx.save(); ctx.fillStyle = fill; ctx.fill(); ctx.clip();
    ctx.fillStyle = "rgba(50,25,20,.17)"; ctx.beginPath(); ctx.ellipse(x + r * 0.95, y - h * 0.36, r * 0.75, h, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.4)"; ctx.beginPath(); ctx.ellipse(x - r * 0.48, y - h * 0.52, r * 0.13, h * 0.2, 0.3, 0, 7); ctx.fill();
    if (kind === "rib") for (const f of [-0.66, -0.25, 0.25, 0.66]) { ctx.beginPath(); ctx.moveTo(x + r * f * 0.9, y); ctx.quadraticCurveTo(x + r * f * 1.35, y - h * 0.5, x, y - h); ctx.strokeStyle = shade(fill, -0.28); ctx.lineWidth = k.line * 0.7; ctx.stroke(); }
    ctx.restore(); shape(); finish(null);
    if (lotus && r > 3) k.rect(x - r * 0.95, y + r * 0.12, r * 1.9, r * 0.16, shade(fill, -0.12));
    if (top) k.finial(x, y - h, top, gold);
  };
  /** A small open pavilion with a dome. w: its width. */
  k.chhatri = (x, y, w, fill, dome = fill, kind = "onion") => {
    const h = w * 0.62, n = 4;
    k.rect(x - w * 0.55, y, w * 1.1, w * 0.12, fill);
    k.rect(x - w * 0.42, y - w * 0.12, w * 0.84, h - w * 0.12, shade(fill, -0.42), false);
    for (let i = 0; i < n; i++) k.rect(x - w * 0.46 + (i * w * 0.82) / (n - 1), y - w * 0.12, w * 0.1, h - w * 0.12, fill);
    k.poly([x - w * 0.66, y - h + w * 0.05, x + w * 0.66, y - h + w * 0.05, x + w * 0.5, y - h - w * 0.1, x - w * 0.5, y - h - w * 0.1], shade(fill, 0.1));
    k.dome(x, y - h - w * 0.1, w * 0.42, dome, kind, { lotus: false, top: w * 0.26 });
  };
  /** A minaret with `rings` balconies and a dome. */
  k.minaret = (x, y, w, h, fill, { rings = 2, dome = fill, taper = 0.25 } = {}) => {
    k.tower(x, y, w, h, fill, { taper, top: false });
    for (let i = 1; i <= rings; i++) { const f = i / rings, ww = w * (1 - taper * f) * 1.35; k.rect(x - ww / 2, y - h * f + w * 0.12, ww, w * 0.24, shade(fill, 0.15)); }
    k.rect(x - w * 0.3, y - h, w * 0.6, w * 0.6, shade(fill, -0.2));
    k.dome(x, y - h - w * 0.6, w * 0.42, dome, "onion", { lotus: false, top: w * 0.5 });
  };
  /** The curved tower of a northern temple. */
  k.shikhara = (x, y, w, h, fill, { flag = "#e2572b", gold = "#e8b93c", ribs = 5 } = {}) => {
    const side = (t, s) => x + s * (w / 2) * (1 - 0.18 * t - 0.5 * t ** 3);
    ctx.beginPath(); ctx.moveTo(x - w / 2, y);
    for (let t = 0; t <= 1.001; t += 0.1) ctx.lineTo(side(t, -1), y - h * t);
    for (let t = 1; t >= -0.001; t -= 0.1) ctx.lineTo(side(t, 1), y - h * t);
    ctx.closePath(); finish(fill);
    ctx.save(); ctx.clip(); ctx.fillStyle = "rgba(60,30,20,.16)"; ctx.fillRect(x + w * 0.16, y - h, w, h); ctx.restore();
    for (let i = 1; i < ribs * 2; i++) { const t = i / (ribs * 2); k.stroke([side(t, -1), y - h * t, side(t, 1), y - h * t], shade(fill, -0.3), 0.6); }
    for (const s of [-0.42, 0.42]) { ctx.beginPath(); for (let t = 0; t <= 1.001; t += 0.1) ctx.lineTo(x + (side(t, 1) - x) * s, y - h * t); ctx.strokeStyle = shade(fill, -0.34); ctx.lineWidth = k.line * 0.7; ctx.stroke(); }
    k.oval(x, y - h - w * 0.05, w * 0.25, w * 0.09, shade(fill, 0.15));
    k.finial(x, y - h - w * 0.1, w * 0.34, gold);
    if (flag) k.flag(x + w * 0.04, y - h - w * 0.1, w * 0.72, flag);
  };
  /** The gate tower of a southern temple: storeys full of painted figures. */
  k.gopuram = (x, y, w, h, { tiers = 7, base = "#c9b48e", seed = 1 } = {}) => {
    const rnd = random(seed), paint = ["#e4574c", "#3fa7a0", "#f2b134", "#4f7ec0", "#e889a8", "#6fae5a", "#f6ead0"];
    const bh = h * 0.2;
    k.box(x - w / 2, y, w, bh, base); k.arch(x, y, w * 0.22, bh * 0.86, DARK, "round");
    k.windows(x - w * 0.46, y - bh * 0.1, w * 0.3, bh * 0.8, 3, 1, shade(base, -0.3)); k.windows(x + w * 0.16, y - bh * 0.1, w * 0.3, bh * 0.8, 3, 1, shade(base, -0.3));
    const th = (h * 0.68) / tiers, at = (i) => (w / 2) * (0.94 - (0.5 * i) / tiers);
    for (let i = 0; i < tiers; i++) {
      const a = at(i), b = at(i + 1), y0 = y - bh - i * th;
      k.poly([x - a, y0, x + a, y0, x + b, y0 - th, x - b, y0 - th], i % 2 ? "#5fa79c" : "#d98f6c");
      const n = Math.max(5, Math.round((a * 2) / (th * 0.62)));
      for (let j = 0; j < n; j++) {
        const px = x + ((j + 0.5) / n - 0.5) * (a + b) * 0.95, r = th * 0.24;
        ctx.fillStyle = paint[(rnd() * paint.length) | 0]; ctx.beginPath(); ctx.ellipse(px, y0 - th * 0.36, r * 0.8, r * 1.35, 0, 0, 7); ctx.fill();
        ctx.fillStyle = "#f3cfa4"; ctx.beginPath(); ctx.arc(px, y0 - th * 0.72, r * 0.6, 0, 7); ctx.fill();
      }
      k.rect(x - th * 0.32, y0, th * 0.64, th * 0.8, DARK, false);
      k.rect(x - a * 1.02, y0 + th * 0.06, a * 2.04, th * 0.12, "#f0dcae");
    }
    const t = at(tiers), y1 = y - bh - tiers * th, r = h * 0.09;
    ctx.beginPath(); ctx.moveTo(x - t * 1.05, y1); ctx.bezierCurveTo(x - t * 1.25, y1 - r * 1.3, x - t * 0.7, y1 - r * 1.25, x, y1 - r * 1.15); ctx.bezierCurveTo(x + t * 0.7, y1 - r * 1.25, x + t * 1.25, y1 - r * 1.3, x + t * 1.05, y1); ctx.closePath(); finish("#e7a23b");
    for (let i = -2; i <= 2; i++) k.finial(x + i * t * 0.36, y1 - r * 1.08, h * 0.05);
  };
  k.flag = (x, y, h, fill) => { k.stroke([x, y, x, y - h], k.ink, 1.1); k.poly([x, y - h, x + h * 0.62, y - h * 0.84, x, y - h * 0.62], fill); };
  /** India's flag on a pole; the wheel is only a dot at this size. */
  k.tricolour = (x, y, h, w = h * 0.42) => { k.stroke([x, y, x, y - h], k.ink, 1.6); ["#f29a3a", "#fffaf0", "#4f9a54"].forEach((c, i) => k.rect(x, y - h + w * 0.22 * (i + 1), w, w * 0.22, c, false)); k.oval(x + w / 2, y - h + w * 0.33, w * 0.08, w * 0.08, "#2f5f9e", false); };
  k.pediment = (x, y, w, h, fill) => { k.poly([x - w / 2, y, x + w / 2, y, x, y - h], fill); k.poly([x - w * 0.34, y - h * 0.14, x + w * 0.34, y - h * 0.14, x, y - h * 0.78], shade(fill, -0.12)); };
  k.columns = (x, y, w, h, n, fill) => { const s = w / (n - 1), t = Math.min(s * 0.4, h * 0.2); for (let i = 0; i < n; i++) k.rect(x + i * s - t / 2, y, t, h, fill); };
  k.steps = (x, y, w, h, n, fill, spread = 0) => { for (let i = 0; i < n; i++) { const e = spread * (1 - i / n); k.rect(x - e, y - (i * h) / n, w + 2 * e, h / n, i % 2 ? shade(fill, -0.1) : fill); } };
  k.clock = (x, y, r) => { k.oval(x, y, r, r, "#fffaf0"); k.stroke([x, y, x, y - r * 0.7], k.ink, 1.2); k.stroke([x, y, x + r * 0.5, y + r * 0.1], k.ink, 1.2); };
  /** A sloping tiled roof over a front of width w. */
  k.tiles = (x, y, w, h, fill = "#c25a3a", over = w * 0.05) => {
    k.poly([x - over, y, x + w + over, y, x + w - h * 0.7, y - h, x + h * 0.7, y - h], fill);
    for (let i = 1; i < 4; i++) k.stroke([x - over + (h * 0.7 + over) * (i / 4), y - (h * i) / 4, x + w + over - (h * 0.7 + over) * (i / 4), y - (h * i) / 4], shade(fill, -0.25), 0.6);
  };

  // --- plants, people and what moves -------------------------------------------------------------------------------
  k.tree = (x, y, r, fill = "#7f9a4e") => {
    k.rect(x - r * 0.12, y, r * 0.24, r * 0.8, "#7a5638");
    ctx.beginPath();
    ctx.arc(x - r * 0.55, y - r * 1.05, r * 0.52, 2.2, 5.2); ctx.arc(x + r * 0.02, y - r * 1.55, r * 0.6, 3.6, 5.9); ctx.arc(x + r * 0.58, y - r * 1.02, r * 0.5, 4.4, 1.4); ctx.arc(x, y - r * 0.8, r * 0.5, 0.6, 2.6);
    ctx.closePath(); finish(fill);
    ctx.beginPath(); ctx.arc(x - r * 0.25, y - r * 1.4, r * 0.3, 3, 5); ctx.moveTo(x + r * 0.15, y - r * 0.95); ctx.arc(x + r * 0.4, y - r * 1.05, r * 0.26, 3, 5);
    ctx.strokeStyle = shade(fill, 0.3); ctx.lineWidth = k.line; ctx.stroke();
  };
  k.palm = (x, y, h, fill = "#5f9149", lean = 0.12) => {
    const tx = x + h * lean, ty = y - h;
    ctx.beginPath(); ctx.moveTo(x - h * 0.035, y); ctx.quadraticCurveTo(x, y - h * 0.6, tx - h * 0.02, ty); ctx.lineTo(tx + h * 0.02, ty); ctx.quadraticCurveTo(x + h * 0.05, y - h * 0.6, x + h * 0.035, y); ctx.closePath(); finish("#a07a4e");
    ctx.beginPath();
    for (const a of [-2.9, -2.35, -1.75, -1.15, -0.55, 0, 0.5, 2.7]) {
      const c = Math.cos(a), s = Math.sin(a), r = h * 0.42;
      ctx.moveTo(tx, ty); ctx.quadraticCurveTo(tx + c * r * 0.6, ty + s * r * 0.75 - r * 0.12, tx + c * r, ty + s * r * 0.5 + r * 0.24); ctx.quadraticCurveTo(tx + c * r * 0.5, ty + s * r * 0.4 + r * 0.08, tx, ty);
    }
    finish(fill, true, 0.8);
  };
  k.cypress = (x, y, h, fill = "#5d8248") => { ctx.beginPath(); ctx.moveTo(x - h * 0.13, y); ctx.quadraticCurveTo(x - h * 0.2, y - h * 0.5, x, y - h); ctx.quadraticCurveTo(x + h * 0.2, y - h * 0.5, x + h * 0.13, y); ctx.closePath(); finish(fill); };
  k.cactus = (x, y, h, fill = "#7d9a5b") => {
    for (const [dx, a, b] of [[0, 0, 1], [-0.2, 0.25, 0.72], [0.2, 0.35, 0.84]]) { ctx.beginPath(); ctx.moveTo(x, y - h * a * 0.7); if (dx) ctx.lineTo(x + h * dx, y - h * a); ctx.lineTo(x + h * dx, y - h * b); ctx.lineCap = "round"; ctx.strokeStyle = k.ink; ctx.lineWidth = h * 0.15; ctx.stroke(); ctx.strokeStyle = fill; ctx.lineWidth = h * 0.15 - k.line * 2; ctx.stroke(); ctx.lineCap = "butt"; }
  };
  k.person = (x, y, h, cloth, skin = "#9c6a45") => {
    k.poly([x - h * 0.2, y, x + h * 0.2, y, x + h * 0.11, y - h * 0.68, x - h * 0.11, y - h * 0.68], cloth);
    k.oval(x, y - h * 0.82, h * 0.13, h * 0.15, skin);
  };
  k.turban = (x, y, h, cloth = "#f6efe0", red = "#d8433b") => { k.person(x, y, h, cloth); k.oval(x, y - h * 0.94, h * 0.17, h * 0.1, red); };
  k.camel = (x, y, s, fill = "#d29a58", rider = true) => {
    ctx.beginPath(); ctx.moveTo(x - s * 0.5, y - s * 0.5); ctx.quadraticCurveTo(x - s * 0.3, y - s * 0.72, x - s * 0.16, y - s * 0.66); ctx.quadraticCurveTo(x, y - s * 1.02, x + s * 0.15, y - s * 0.64);
    ctx.quadraticCurveTo(x + s * 0.4, y - s * 0.5, x + s * 0.48, y - s * 1.0); ctx.lineTo(x + s * 0.74, y - s * 0.98); ctx.lineTo(x + s * 0.72, y - s * 0.86); ctx.lineTo(x + s * 0.58, y - s * 0.86);
    ctx.quadraticCurveTo(x + s * 0.55, y - s * 0.36, x + s * 0.3, y - s * 0.36); ctx.lineTo(x - s * 0.4, y - s * 0.36); ctx.closePath(); finish(fill);
    for (const d of [-0.42, -0.3, 0.2, 0.32]) k.stroke([x + s * d, y - s * 0.4, x + s * (d - 0.02), y], shade(fill, -0.2), 2.4);
    if (rider) { k.poly([x - s * 0.18, y - s * 0.62, x + s * 0.18, y - s * 0.62, x + s * 0.1, y - s * 0.88, x - s * 0.1, y - s * 0.88], "#c8443c"); k.turban(x, y - s * 0.82, s * 0.55); }
  };
  k.elephant = (x, y, s, fill = "#94908c", cloth = "#c8443c") => {
    for (const d of [-0.34, -0.16, 0.14, 0.3]) k.rect(x + s * d - s * 0.06, y, s * 0.13, s * 0.4, fill);
    k.oval(x - s * 0.03, y - s * 0.56, s * 0.46, s * 0.3, fill); k.oval(x + s * 0.44, y - s * 0.66, s * 0.2, s * 0.21, fill);
    ctx.beginPath(); ctx.moveTo(x + s * 0.55, y - s * 0.6); ctx.quadraticCurveTo(x + s * 0.74, y - s * 0.4, x + s * 0.62, y - s * 0.12); ctx.strokeStyle = k.ink; ctx.lineWidth = s * 0.12; ctx.stroke(); ctx.strokeStyle = fill; ctx.lineWidth = s * 0.12 - k.line * 2; ctx.stroke();
    k.oval(x + s * 0.34, y - s * 0.62, s * 0.11, s * 0.17, shade(fill, 0.15));
    k.poly([x - s * 0.26, y - s * 0.84, x + s * 0.18, y - s * 0.84, x + s * 0.2, y - s * 0.46, x - s * 0.28, y - s * 0.46], cloth); k.rect(x - s * 0.28, y - s * 0.44, s * 0.48, s * 0.05, "#e8b93c");
  };
  k.cow = (x, y, s, fill = "#efe6d6") => {
    for (const d of [-0.36, -0.24, 0.16, 0.28]) k.stroke([x + s * d, y - s * 0.35, x + s * d, y], k.ink, 1.8);
    k.oval(x - s * 0.04, y - s * 0.48, s * 0.42, s * 0.2, fill); k.oval(x + s * 0.44, y - s * 0.62, s * 0.15, s * 0.11, fill);
    ctx.beginPath(); ctx.arc(x + s * 0.4, y - s * 0.8, s * 0.13, 0.4, 2.6); ctx.strokeStyle = k.ink; ctx.lineWidth = k.line * 1.4; ctx.stroke();
  };
  k.auto = (x, y, s, fill = "#f0c02c") => {
    ctx.beginPath(); ctx.moveTo(x - s * 0.45, y - s * 0.12); ctx.lineTo(x - s * 0.42, y - s * 0.5); ctx.quadraticCurveTo(x - s * 0.3, y - s * 0.68, x, y - s * 0.66); ctx.quadraticCurveTo(x + s * 0.25, y - s * 0.64, x + s * 0.34, y - s * 0.38); ctx.lineTo(x + s * 0.5, y - s * 0.3); ctx.lineTo(x + s * 0.5, y - s * 0.12); ctx.closePath(); finish(fill);
    k.rect(x - s * 0.3, y - s * 0.3, s * 0.44, s * 0.24, DARK, false); k.rect(x - s * 0.45, y - s * 0.12, s * 0.95, s * 0.12, "#3f7a4c");
    for (const d of [-0.28, 0.36]) k.oval(x + s * d, y - s * 0.08, s * 0.1, s * 0.1, "#333333");
  };
  k.bus = (x, y, s, fill = "#c8443c") => { k.box(x - s / 2, y - s * 0.08, s, s * 0.36, fill, s * 0.12); k.windows(x - s * 0.47, y - s * 0.2, s * 0.94, s * 0.22, 6, 1, "#dff0f2", "round", 0.74); for (const d of [-0.3, 0.3]) k.oval(x + s * d, y - s * 0.07, s * 0.08, s * 0.08, "#333333"); };
  /** Mumbai's black and yellow taxi. */
  k.cab = (x, y, s) => { k.poly([x - s * 0.24, y - s * 0.28, x + s * 0.2, y - s * 0.28, x + s * 0.12, y - s * 0.5, x - s * 0.18, y - s * 0.5], "#f0c02c"); k.rect(x - s * 0.13, y - s * 0.3, s * 0.24, s * 0.14, "#dff0f2", false); k.rect(x - s * 0.46, y - s * 0.08, s * 0.92, s * 0.22, "#33302c"); for (const d of [-0.28, 0.28]) k.oval(x + s * d, y - s * 0.07, s * 0.09, s * 0.09, "#5c6a77"); };
  k.tram = (x, y, s, fill = "#e9dfca") => { k.stroke([x, y - s * 0.5, x + s * 0.12, y - s * 0.62], k.ink, 1.2); k.box(x - s / 2, y - s * 0.06, s, s * 0.17, "#3f7a8f", 0); k.box(x - s / 2, y - s * 0.22, s, s * 0.2, fill, s * 0.08); k.windows(x - s * 0.48, y - s * 0.2, s * 0.96, s * 0.2, 9, 1, "#5c4a3a", "round", 0.7); for (const d of [-0.32, -0.2, 0.2, 0.32]) k.oval(x + s * d, y - s * 0.04, s * 0.045, s * 0.045, "#333333"); };
  k.boat = (x, y, s, fill = "#a9683c", { sail = null, roof = null, people = 0 } = {}) => {
    for (let i = 0; i < people; i++) k.person(x - s * 0.28 + (i * s * 0.5) / people, y - s * 0.12, s * 0.28, ["#e4574c", "#f2b134", "#4f7ec0", "#f6ead0"][i % 4]);
    if (roof) { k.columns(x - s * 0.24, y - s * 0.12, s * 0.48, s * 0.2, 4, "#f6ead0"); k.poly([x - s * 0.32, y - s * 0.3, x + s * 0.32, y - s * 0.3, x + s * 0.24, y - s * 0.42, x - s * 0.24, y - s * 0.42], roof); }
    if (sail) { k.stroke([x, y - s * 0.1, x, y - s], k.ink, 1.4); k.poly([x + s * 0.03, y - s * 0.98, x + s * 0.42, y - s * 0.2, x + s * 0.03, y - s * 0.2], sail); }
    ctx.beginPath(); ctx.moveTo(x - s * 0.54, y - s * 0.2); ctx.quadraticCurveTo(x - s * 0.36, y + s * 0.06, x, y + s * 0.05); ctx.quadraticCurveTo(x + s * 0.36, y + s * 0.06, x + s * 0.54, y - s * 0.2); ctx.quadraticCurveTo(x, y - s * 0.06, x - s * 0.54, y - s * 0.2); ctx.closePath(); finish(fill);
    ctx.beginPath(); ctx.moveTo(x - s * 0.5, y + s * 0.12); ctx.quadraticCurveTo(x, y + s * 0.18, x + s * 0.5, y + s * 0.12); ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = k.line * 1.6; ctx.stroke();
  };
  k.ship = (x, y, s, fill = "#33506b") => {
    k.box(x - s * 0.36, y - s * 0.16, s * 0.18, s * 0.24, "#f6ead0", s * 0.03); k.rect(x - s * 0.32, y - s * 0.4, s * 0.09, s * 0.12, "#e2572b");
    const c = ["#d8533f", "#e8b93c", "#4f8f86", "#4f7ec0", "#b9603a"];
    for (let i = 0; i < 10; i++) k.rect(x - s * 0.14 + (i % 5) * s * 0.1, y - s * 0.16 - ((i / 5) | 0) * s * 0.08, s * 0.1, s * 0.08, c[(i * 3 + ((i / 5) | 0)) % 5]);
    k.poly([x - s * 0.5, y - s * 0.17, x + s * 0.56, y - s * 0.17, x + s * 0.44, y + s * 0.03, x - s * 0.44, y + s * 0.03], fill); k.stroke([x - s * 0.46, y - s * 0.02, x + s * 0.46, y - s * 0.02], "#c8443c", 2.4);
  };
  k.kite = (x, y, s, fill) => { k.poly([x, y - s, x + s * 0.7, y, x, y + s, x - s * 0.7, y], fill); k.stroke([x, y + s, x - s * 0.5, y + s * 2, x + s * 0.2, y + s * 3], k.ink, 0.7); };
  k.bird = (x, y, s) => { ctx.beginPath(); ctx.moveTo(x - s, y - s * 0.3); ctx.quadraticCurveTo(x - s * 0.4, y - s * 0.6, x, y); ctx.quadraticCurveTo(x + s * 0.4, y - s * 0.6, x + s, y - s * 0.3); ctx.strokeStyle = k.ink; ctx.lineWidth = k.line * 1.3; ctx.stroke(); };
  return k;
}
