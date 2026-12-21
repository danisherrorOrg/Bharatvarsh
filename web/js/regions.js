// Where a hex lies in India: lon/lat from the world projection, and the landscape region that tunes its tile colour
// (world.js) and its art (render/art/terrain.js). Regions change only how the ground is painted, never a number.
//
// The boxes and lines below are drawn by eye along well-known features and only pick a style, so they need no more
// precision than a hex (32 km). Worlds without a projection (the dev gallery's synthetic ones) have no regions.
import { COVER } from "./terrain.js";

const RAD = Math.PI / 180;
const RE = 6371.0088; // pipeline/core/geo.py R_EARTH_KM

function albers({ lat1, lat2, lat0, lon0 }) {
  const p1 = lat1 * RAD, p2 = lat2 * RAD, p0 = lat0 * RAD;
  const n = (Math.sin(p1) + Math.sin(p2)) / 2;
  const c = Math.cos(p1) ** 2 + 2 * n * Math.sin(p1);
  return { n, c, rho0: (RE * Math.sqrt(c - 2 * n * Math.sin(p0))) / n, lon0 };
}

const geoTables = new WeakMap(); // world.json object → {p, a, lon, lat} | null
/** The lon/lat table of a world ({raw, grid}) with cell i filled in, or null when it has no known projection. */
export function geo(w, i) {
  let t = geoTables.get(w.raw);
  if (t === undefined) {
    const p = w.raw.projection, size = w.grid.size;
    t = p && p.albers ? { p, a: albers(p.albers), lon: new Float32Array(size).fill(NaN), lat: new Float32Array(size) } : null;
    geoTables.set(w.raw, t);
  }
  if (t && Number.isNaN(t.lon[i])) {
    const { n, c, rho0, lon0 } = t.a;
    const X = w.grid.cx(i) + t.p.min_x - t.p.margin, Y = t.p.max_y + t.p.margin - w.grid.cy(i);
    const dy = rho0 - Y, rho = Math.hypot(X, dy);
    const s = (c - ((rho * n) / RE) ** 2) / (2 * n);
    t.lon[i] = lon0 + Math.atan2(X, dy) / n / RAD;
    t.lat[i] = Math.asin(Math.max(-1, Math.min(1, s))) / RAD;
  }
  return t;
}

/** Piecewise-linear value at x along [[x, y], …] sorted by x (clamped at the ends). */
function along(line, x) {
  if (x <= line[0][0]) return line[0][1];
  for (let k = 1; k < line.length; k++) {
    const [x1, y1] = line[k], [x0, y0] = line[k - 1];
    if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return line.at(-1)[1];
}

const HIMALAYA_FOOT = [[73.5, 33.2], [75.5, 32.3], [77.5, 30.5], [80, 29.0], [84, 27.4], [88, 26.8], [92, 26.9], [95.5, 27.9], [97.5, 27.6]]; // lon → lat
const PLAIN_SOUTH = [[73.5, 29.2], [75.5, 28.6], [77.5, 26.8], [80, 25.5], [84, 24.6], [87, 23.3], [88, 21.4], [92, 21.4]]; // lon → lat
const GHATS_CREST = [[8.2, 77.4], [10, 77.0], [11.2, 76.4], [12.5, 75.7], [14, 74.9], [15.5, 74.2], [18, 73.6], [21.2, 73.9]]; // lat → lon
const THAR_EAST = [[24.6, 71.6], [26, 73.0], [28, 74.2], [30, 74.4]]; // lat → lon (the Aravallis)

const caches = new WeakMap();
/**
 * The landscape region of land cell i, or null:
 *   "himalaya"  north of the foothills      "kutch"   salt flats of the Rann of Kutch
 *   "thar"      the Thar desert             "plain"   the Indus–Ganga–Brahmaputra plain
 *   "ghats"     the Western Ghats           "deccan"  the Deccan plateau (see trapCountry)
 *   "northeast" the hills of the Northeast
 */
export function regionOf(w, i) {
  let c = caches.get(w.raw);
  if (!c) caches.set(w.raw, (c = new Map()));
  let r = c.get(i);
  if (r === undefined) c.set(i, (r = classify(w, i)));
  return r;
}

function classify(w, i) {
  const t = geo(w, i);
  if (!t) return null;
  const lon = t.lon[i], lat = t.lat[i], elev = w.raw.elev[i], cv = w.cover[i], rel = w.relief[i];
  if (lat > along(HIMALAYA_FOOT, lon)) return lon > 72.5 && lon < 98 ? "himalaya" : null;
  if (lat > 22.9 && lat < 24.7 && lon > 68.3 && lon < 71.7 && elev < 25 && cv === COVER.BARREN) return "kutch";
  if (lat > 24.6 && lat < 30.2 && lon > 69 && lon < along(THAR_EAST, lat)) return "thar";
  if (lat > 8 && lat < 21.3 && Math.abs(lon - along(GHATS_CREST, lat)) < 0.6 && (rel >= 1 || cv === COVER.DECIDUOUS)) return "ghats";
  if (lon > 89.7 && lat > 21 && (rel >= 1 || cv === COVER.DECIDUOUS)) return "northeast";
  if (lon > 73.5 && lat > along(PLAIN_SOUTH, lon) && elev < 320 && rel === 0) return "plain";
  if (lat > 11.5 && lat < 21.8 && lon > 73.9 && lon < 80.3 && elev > 250) return "deccan";
  return null;
}

/** The lava country of the north-western Deccan, whose hills are flat-topped steps of basalt. */
export function trapCountry(w, i) {
  const r = regionOf(w, i);
  if (r !== "deccan" && r !== "ghats") return false;
  const t = geo(w, i);
  return t.lat[i] > 15.8 && t.lon[i] < 78.6;
}
