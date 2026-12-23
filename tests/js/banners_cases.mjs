// Where the city plates stand (web/js/render/banners.js, layoutOnly): run by tests/test_map_text_js.py.
import { drawBanners } from "../../web/js/render/banners.js";
const ctx = { font: "", save() {}, restore() {}, measureText: (t) => ({ width: String(t).length * 7 }) };
const city = (id, population, cell) => ({ id, name: id, population, cell });
const at = { 0: [300, 200], 1: [262, 206], 2: [285, 214] }; // three cities close together
const w = { grid: { R: 16, cx: (c) => at[c][0], cy: (c) => at[c][1] }, cityByCell: new Map() };
const cam = { scale: 0.4, w: 900, h: 600, toScreen: (x, y) => [x, y] };
const plates = (cities, more = {}) => drawBanners(ctx, cam, w, { cities, hoverCell: -1, ...more }, [], null, { layoutOnly: true });
const apart = (l) => l.every((a, i) => l.every((b, j) => i === j || a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y));
const big = plates([city("Chennai", 87e5, 0), city("Bengaluru", 85e5, 1), city("Coimbatore", 21e5, 2)]);
const small = plates([city("Chennai", 87e5, 0), city("Smallville", 21e5, 1)]);
const pin = plates([city("Smallville", 21e5, 0)], { pin: [250, 190, 90] });
console.log(JSON.stringify({ big: big.slice(0, 2).map((h) => h.city.id), apart: apart(big), small: small.map((h) => h.city.id), pin: pin.length }));
