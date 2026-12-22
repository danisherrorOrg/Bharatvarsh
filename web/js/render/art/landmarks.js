// The landmark in a big city's tile: India Gate in Delhi, the Gateway of India in Mumbai, Charminar in Hyderabad … each a
// small front view, drawn in code from the building's best-known shapes, standing on a plaza at the front of the skyline.
//
//   landmarkOf(city) → id or null         by the city's name in cities.json (the towns a metro spills into have none)
//   drawLandmark(g, id, x, y, size, {px, detail})
//     (x, y) the middle of its foot; size its half-width, both in the units of g; px(n) → n css px in those units;
//     detail 0 far … 2 close
// All drawings are original.

const BY_CITY = {
  Delhi: "india_gate", Mumbai: "gateway", Kolkata: "howrah_bridge", Chennai: "gopuram", Hyderabad: "charminar", Bengaluru: "vidhana_soudha",
  Jaipur: "hawa_mahal", Agra: "taj", Amritsar: "golden_temple", Lucknow: "rumi_darwaza", Madurai: "gopuram", Varanasi: "ghat_temple",
  Thanjavur: "vimana",
};
export const landmarkOf = (city) => (city && !city.of ? BY_CITY[city.name] || null : null);

// Every painter works in a box x −1 … 1, y 0 (ground) … upwards negative, with these helpers.
function kit(g, detail, line) {
  const fill = (c) => { g.fillStyle = c; g.fill(); };
  const path = (pts) => { g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  /** A wall, lit on the left and shaded on the right. */
  const wall = (x, y, w, h, c, dark) => {
    g.fillStyle = c; g.fillRect(x, y - h, w, h);
    g.fillStyle = dark; g.fillRect(x + w * 0.72, y - h, w * 0.28, h);
  };
  const poly = (pts, c) => { path(pts); fill(c); };
  /** A pointed or round-headed opening. */
  const arch = (x, y, w, h, c, pointed = true) => {
    g.beginPath();
    g.moveTo(x - w / 2, y);
    g.lineTo(x - w / 2, y - h * 0.6);
    if (pointed) { g.quadraticCurveTo(x - w / 2, y - h * 0.86, x, y - h); g.quadraticCurveTo(x + w / 2, y - h * 0.86, x + w / 2, y - h * 0.6); }
    else g.arc(x, y - h * 0.6, w / 2, Math.PI, 0);
    g.lineTo(x + w / 2, y);
    g.closePath();
    fill(c);
  };
  /** An onion dome with a finial; (x, y) the middle of its base. */
  const dome = (x, y, r, h, c, dark, gold = "#d9a93a") => {
    g.beginPath();
    g.moveTo(x - r * 0.82, y);
    g.bezierCurveTo(x - r * 1.35, y - h * 0.42, x - r * 0.6, y - h * 0.8, x, y - h);
    g.bezierCurveTo(x + r * 0.6, y - h * 0.8, x + r * 1.35, y - h * 0.42, x + r * 0.82, y);
    g.closePath();
    const gr = g.createLinearGradient(x - r, 0, x + r, 0);
    gr.addColorStop(0.15, c);
    gr.addColorStop(1, dark);
    fill(gr);
    g.fillStyle = gold;
    g.fillRect(x - line * 0.6, y - h * 1.2, line * 1.2, h * 0.24);
  };
  const stripes = (x, y, w, h, n, c) => {
    if (detail < 1) return;
    g.fillStyle = c;
    for (let k = 1; k < n; k++) g.fillRect(x, y - (h * k) / n, w, line * 0.8);
  };
  return { g, fill, path, wall, poly, arch, dome, stripes, detail, line };
}

const SAND = "#e3c89a", SAND_D = "#b08d5a", BASALT = "#d8b67a", BASALT_D = "#a37b42", WHITE = "#f6f1e6", WHITE_D = "#c3bba9", SHADE = "#4a3626";

/** A tower of shrinking storeys crowded with figures (a South Indian temple gate): width w0 → w1 over n storeys. */
function gopuram(k, tones) {
  const n = 7, H = 1.55, base = 0.34, w0 = 0.62, w1 = 0.26;
  k.wall(-0.68, 0, 1.36, base, "#cdb48c", "#947a52");
  k.arch(0, 0, 0.26, base * 0.88, SHADE, false);
  for (let i = 0; i < n; i++) {
    const a = w0 + ((w1 - w0) * i) / n, b = w0 + ((w1 - w0) * (i + 0.86)) / n, y = -base - (H * i) / n, h = H / n;
    k.poly([[-a, y], [a, y], [b, y - h * 0.86], [-b, y - h * 0.86]], tones[i % tones.length]);
    k.poly([[a * 0.45, y], [a, y], [b, y - h * 0.86], [b * 0.45, y - h * 0.86]], "rgba(60,30,20,.24)");
    k.g.fillStyle = "#f2e2b8";
    k.g.fillRect(-a, y - h, a * 2, h * 0.16);
    if (k.detail >= 1) {
      k.g.fillStyle = "rgba(255,246,214,.75)";
      for (let j = -2; j <= 2; j++) if (j) k.g.fillRect(j * a * 0.36 - 0.025, y - h * 0.72, 0.05, h * 0.5);
      k.g.fillStyle = SHADE;
      k.g.fillRect(-0.04, y - h * 0.66, 0.08, h * 0.5);
    }
  }
  const top = -base - H;
  k.g.beginPath(); k.g.ellipse(0, top, w1 * 1.12, 0.14, 0, Math.PI, 0); k.fill("#d79a3c");
  k.g.fillStyle = "#e8c04a";
  for (const x of [-0.2, -0.1, 0, 0.1, 0.2]) k.g.fillRect(x - k.line * 0.5, top - 0.24, k.line, 0.12);
}

const PAINT = {
  india_gate(k) { // one great arch under a stepped attic
    k.wall(-0.62, 0, 1.24, 1.28, SAND, SAND_D);
    k.arch(0, 0, 0.5, 1.02, SHADE, false);
    k.arch(0.03, 0, 0.42, 0.96, "#9fc0d8", false);
    k.g.fillStyle = "#f0dcb4"; k.g.fillRect(-0.7, -1.34, 1.4, 0.09);
    k.wall(-0.58, -1.34, 1.16, 0.2, SAND, SAND_D);
    k.wall(-0.42, -1.54, 0.84, 0.13, SAND, SAND_D);
    k.wall(-0.24, -1.67, 0.48, 0.08, "#efdbb2", SAND_D);
    k.g.fillStyle = "#b5512f"; k.g.fillRect(-0.72, -0.1, 1.44, 0.1);
    if (k.detail >= 1) { k.arch(-0.46, -0.16, 0.13, 0.42, "rgba(74,54,38,.45)", false); k.arch(0.46, -0.16, 0.13, 0.42, "rgba(74,54,38,.55)", false); }
  },
  gateway(k) { // a tall arch between two halls, four turrets
    k.wall(-0.98, 0, 1.96, 0.78, BASALT, BASALT_D);
    k.wall(-0.5, 0, 1.0, 1.16, "#e2c288", BASALT_D);
    k.arch(0, 0, 0.5, 0.94, SHADE);
    k.arch(-0.74, 0, 0.24, 0.52, SHADE);
    k.arch(0.74, 0, 0.24, 0.52, "#3a2a1c");
    for (const x of [-0.5, -0.3, 0.3, 0.5]) { k.wall(x - 0.06, 0, 0.12, 1.34, "#ecd09a", BASALT_D); k.dome(x, -1.34, 0.08, 0.16, "#ecd09a", BASALT_D); }
    k.stripes(-0.98, 0, 1.96, 0.78, 5, "rgba(110,78,36,.35)");
  },
  howrah_bridge(k) { // the cantilever truss between two towers
    const { g } = k, steel = "#aeb9c2", dark = "#6c7883";
    g.fillStyle = "#5f97c4"; g.fillRect(-1.25, -0.1, 2.5, 0.1);
    g.lineJoin = "round"; g.lineCap = "round";
    const top = (x) => { const a = Math.abs(x); return a < 0.58 ? -0.72 - 0.42 * (a / 0.58) ** 2 : -1.14 + 0.78 * ((a - 0.58) / 0.67); };
    for (const [w, c] of [[k.line * 3, dark], [k.line * 1.7, steel]]) {
      g.strokeStyle = c; g.lineWidth = w;
      g.beginPath();
      for (let x = -1.25; x <= 1.2501; x += 0.05) x === -1.25 ? g.moveTo(x, top(x)) : g.lineTo(x, top(x));
      g.moveTo(-1.25, -0.32); g.lineTo(1.25, -0.32);
      for (const x of [-0.58, 0.58]) { g.moveTo(x, 0); g.lineTo(x, -1.16); }
      g.stroke();
    }
    g.lineWidth = k.line * 0.9; g.strokeStyle = "#8d99a4"; g.beginPath();
    for (let i = -8; i < 8; i++) { const x = i * 0.145, x2 = x + 0.145; g.moveTo(x, -0.32); g.lineTo(x, top(x)); g.moveTo(i % 2 ? x : x2, -0.32); g.lineTo(i % 2 ? x2 : x, top(i % 2 ? x2 : x)); }
    g.stroke();
    g.fillStyle = "#4b5660"; g.fillRect(-1.25, -0.33, 2.5, 0.06);
  },
  gopuram(k) { gopuram(k, ["#5fa39a", "#d08a5a", "#6f8fc0", "#c9a24e", "#b9606a"]); },
  vimana(k) { gopuram(k, ["#d2a878", "#c59a68", "#d8b184"]); },
  charminar(k) { // a square gate with four minarets
    const c = "#ead9b4", d = "#b39a6c";
    k.wall(-0.56, 0, 1.12, 0.92, c, d);
    k.arch(0, 0, 0.56, 0.78, SHADE);
    k.g.fillStyle = "#f6ead0"; k.g.fillRect(-0.6, -1.0, 1.2, 0.09);
    if (k.detail >= 1) for (let i = -3; i <= 3; i++) k.arch(i * 0.155, -0.99, 0.09, 0.16, SHADE);
    k.wall(-0.52, -1.0, 1.04, 0.2, c, d);
    for (const x of [-0.62, 0.62]) {
      k.wall(x - 0.09, 0, 0.18, 1.62, c, d);
      k.g.fillStyle = "#f6ead0";
      for (const y of [0.62, 0.98, 1.3, 1.6]) k.g.fillRect(x - 0.13, -y, 0.26, 0.05);
      k.dome(x, -1.64, 0.1, 0.24, c, d);
    }
  },
  vidhana_soudha(k) { // a long granite front, a porch of columns, a dome with small ones at the ends
    const c = "#dcd6c6", d = "#a39c89";
    k.wall(-1.2, 0, 2.4, 0.62, c, d);
    if (k.detail >= 1) for (let i = -7; i <= 7; i++) if (Math.abs(i) > 2) { k.g.fillStyle = "#6d6656"; k.g.fillRect(i * 0.155 - 0.035, -0.5, 0.07, 0.36); }
    k.wall(-0.42, 0, 0.84, 0.76, "#e8e2d2", d);
    k.g.fillStyle = "#6d6656"; k.g.fillRect(-0.36, -0.58, 0.72, 0.44);
    k.g.fillStyle = "#f4efe2"; for (let i = 0; i < 7; i++) k.g.fillRect(-0.36 + i * 0.112, -0.6, 0.045, 0.5);
    k.poly([[-0.5, 0], [0.5, 0], [0.38, -0.14], [-0.38, -0.14]], "#efe9da");
    k.wall(-0.24, -0.76, 0.48, 0.2, c, d);
    k.dome(0, -0.94, 0.24, 0.44, "#ece6d6", d);
    for (const x of [-1.08, 1.08]) { k.wall(x - 0.1, -0.62, 0.2, 0.1, c, d); k.dome(x, -0.71, 0.1, 0.2, "#ece6d6", d); }
  },
  hawa_mahal(k) { // five storeys of small bays, stepping in like a crown
    const c = "#e08a6a", d = "#a9553d", w = [0.92, 0.92, 0.72, 0.5, 0.28], h = 0.3;
    w.forEach((a, i) => {
      const y = -h * i;
      k.wall(-a, y, a * 2, h, c, d);
      const n = Math.max(3, Math.round(a * 9)) | 1, s = (2 * a) / n;
      for (let j = 0; j < n; j++) {
        const x = -a + s * (j + 0.5);
        k.arch(x, y - h * 0.18, s * 0.52, h * 0.62, j % 2 ? "#7d3524" : "#f5cdb6");
        if (i >= 1) { k.g.beginPath(); k.g.arc(x, y - h, s * 0.36, Math.PI, 0); k.fill(j > n * 0.7 ? "#c26c4e" : "#f0a988"); }
      }
      k.g.fillStyle = "#fbe6d6"; k.g.fillRect(-a, y - h * 0.1, a * 2, k.line);
    });
  },
  taj(k) { // the tomb on its plinth, four minarets
    for (const x of [-1.12, 1.12]) {
      k.poly([[x - 0.065, -0.14], [x + 0.065, -0.14], [x + 0.045, -1.18], [x - 0.045, -1.18]], x < 0 ? WHITE : "#e3dccd");
      k.g.fillStyle = "#b9b09c"; for (const y of [0.5, 0.84, 1.17]) k.g.fillRect(x - 0.085, -y, 0.17, 0.035);
      k.dome(x, -1.2, 0.065, 0.16, WHITE, WHITE_D);
    }
    k.wall(-1.25, 0, 2.5, 0.15, "#eee7d8", "#c3bba9");
    k.wall(-0.64, -0.14, 1.28, 0.62, WHITE, WHITE_D);
    k.wall(-0.24, -0.14, 0.48, 0.74, "#fffaf0", "#dcd5c6");
    k.arch(0, -0.14, 0.32, 0.6, "#7d7462");
    for (const x of [-0.44, 0.44]) { k.arch(x, -0.14, 0.17, 0.25, "#8d8471"); k.arch(x, -0.45, 0.17, 0.25, "#8d8471"); }
    for (const x of [-0.42, 0.42]) k.dome(x, -0.76, 0.13, 0.27, WHITE, WHITE_D);
    k.wall(-0.23, -0.8, 0.46, 0.14, WHITE, WHITE_D);
    k.dome(0, -0.92, 0.3, 0.66, "#fffdf6", "#bdb5a3");
  },
  golden_temple(k) { // a gold shrine standing in its tank
    k.g.beginPath(); k.g.ellipse(0, 0.02, 1.25, 0.26, 0, 0, Math.PI * 2); k.fill("#4c8fbe");
    k.g.beginPath(); k.g.ellipse(0, 0.04, 0.5, 0.1, 0, 0, Math.PI * 2); k.fill("rgba(236,190,70,.45)");
    k.wall(-0.6, -0.04, 1.2, 0.3, "#f7f2e6", "#cbc3b0");
    k.arch(0, -0.04, 0.2, 0.25, SHADE);
    for (const x of [-0.4, 0.4]) k.arch(x, -0.04, 0.15, 0.2, "#8a7750");
    k.wall(-0.58, -0.34, 1.16, 0.38, "#f0c04a", "#b17d1c");
    if (k.detail >= 1) for (let i = -3; i <= 3; i++) k.arch(i * 0.155, -0.4, 0.09, 0.22, "#7a5310");
    k.wall(-0.3, -0.72, 0.6, 0.16, "#f0c04a", "#b17d1c");
    k.dome(0, -0.88, 0.25, 0.4, "#ffd968", "#b98420", "#fff0b0");
    for (const x of [-0.5, 0.5]) k.dome(x, -0.72, 0.1, 0.2, "#ffd968", "#b98420", "#fff0b0");
  },
  rumi_darwaza(k) { // a tall half-dome gate with a frill along its edge
    const c = "#e9d3a4", d = "#b3935c";
    k.wall(-0.98, 0, 0.44, 0.8, c, d);
    k.wall(0.54, 0, 0.44, 0.8, c, d);
    k.arch(0, 0, 1.24, 1.62, c);
    k.arch(0, 0, 0.98, 1.36, "#c9a970");
    k.arch(0, 0, 0.72, 1.08, "#a9864e");
    k.arch(0, 0, 0.36, 0.62, SHADE);
    if (k.detail >= 1) { k.g.fillStyle = "#fff2cf"; for (let i = 0; i <= 8; i++) { const a = Math.PI * (1 - i / 8); k.g.beginPath(); k.g.arc(Math.cos(a) * 0.62, -0.98 - Math.sin(a) * 0.6, 0.045, 0, 7); k.g.fill(); } }
    for (const x of [-0.92, -0.6, 0.6, 0.92]) k.dome(x, -0.8, 0.07, 0.18, c, d);
    k.wall(-0.09, -1.58, 0.18, 0.12, c, d);
    k.dome(0, -1.7, 0.1, 0.18, c, d);
  },
  ghat_temple(k) { // curved spires above the river steps
    const spire = (x, y, w, h, c, d) => {
      k.g.beginPath(); k.g.moveTo(x - w, y); k.g.quadraticCurveTo(x - w * 0.95, y - h * 0.7, x, y - h); k.g.quadraticCurveTo(x + w * 0.95, y - h * 0.7, x + w, y); k.g.closePath();
      const gr = k.g.createLinearGradient(x - w, 0, x + w, 0); gr.addColorStop(0.2, c); gr.addColorStop(1, d); k.fill(gr);
      k.g.fillStyle = "#e8c04a"; k.g.fillRect(x - k.line * 0.6, y - h * 1.12, k.line * 1.2, h * 0.14);
    };
    k.g.fillStyle = "#4c8fbe"; k.g.fillRect(-1.2, -0.06, 2.4, 0.12);
    for (let i = 0; i < 5; i++) { k.g.fillStyle = i % 2 ? "#c9ab7d" : "#e0c59a"; k.g.fillRect(-1.1 + i * 0.05, -0.06 - 0.075 * (i + 1), 2.2 - i * 0.1, 0.08); }
    k.wall(-0.8, -0.42, 1.6, 0.26, "#d99a6c", "#a0633c");
    for (const x of [-0.6, -0.2, 0.2, 0.6]) k.arch(x, -0.42, 0.14, 0.2, SHADE);
    spire(-0.56, -0.66, 0.19, 0.6, "#e6b27c", "#a8693e");
    spire(0.56, -0.66, 0.19, 0.6, "#e6b27c", "#a8693e");
    spire(0, -0.66, 0.29, 1.02, "#f0c95e", "#b0781f");
  },
};
export const LANDMARKS = Object.freeze(Object.keys(PAINT));

export function drawLandmark(g, id, x, y, size, { px = (n) => n, detail = 1 } = {}) {
  const paint = PAINT[id];
  if (!paint) return false;
  g.save();
  g.translate(x, y);
  g.beginPath();
  g.ellipse(size * 0.35, size * 0.04, size * 1.15, size * 0.2, 0, 0, Math.PI * 2);
  g.fillStyle = "rgba(22,18,12,.32)";
  g.fill();
  g.scale(size, size);
  paint(kit(g, detail, Math.max(0.022, px(0.8) / size)));
  g.restore();
  return true;
}
