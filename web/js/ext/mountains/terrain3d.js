// The 3D view's geometry: a peak's height grid (web/data/terrain3d/<id>.json, docs/DATA_CONTRACTS.md) as a block of
// ground seen from any side. No DOM and no canvas, so tests/test_terrain3d_js.py runs it in Node; view3d.js draws it.
//
//   createTerrain(doc) → {n, step, h, stats, mesh(exag), view(mesh, cam)}
//   cam: {az, tilt, scale, cx, cy}   az: radians, 0 = looking north; tilt: radians above the horizon; scale: px per km
//
// Map km throughout: x east, y north, z up (metres / 1000 × exaggeration), the summit at x = y = 0. Ground below sea
// level is drawn as a flat sea at 0 m.

export const SNOW_M = 5000; // as drawPeak's snow cap
const SUN = norm([-0.55, 0.6, 0.58]); // from the north-west, high: the usual map light

function norm(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

// Land colours by height; ~green lowland, olive, tan, brown, grey rock.
const RAMP = [[0, [88, 132, 62]], [600, [116, 146, 70]], [1400, [160, 152, 92]], [2400, [150, 124, 92]],
  [3400, [128, 112, 100]], [4400, [138, 132, 128]]];
const SNOW = [240, 244, 248], ROCK = [108, 98, 92], SEA = [52, 110, 160];

/** [r, g, b] of ground at `h` metres whose slope is `steep` (0 flat … 1 vertical). */
export function groundColor(h, steep) {
  if (h < 0) return SEA;
  let c = RAMP[RAMP.length - 1][1];
  for (let k = 1; k < RAMP.length; k++) {
    if (h <= RAMP[k][0]) {
      const [h0, c0] = RAMP[k - 1], [h1, c1] = RAMP[k], t = (h - h0) / (h1 - h0);
      c = [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t];
      break;
    }
  }
  const rock = Math.min(1, Math.max(0, (steep - 0.55) / 0.3)); // cliffs show bare rock
  c = c.map((v, i) => v + (ROCK[i] - v) * rock);
  if (h >= SNOW_M - 300) { // snow fades in over 300 m, and does not stick to cliffs
    const s = Math.min(1, (h - (SNOW_M - 300)) / 300) * (1 - Math.min(1, Math.max(0, (steep - 0.7) / 0.2)));
    c = c.map((v, i) => v + (SNOW[i] - v) * s);
  }
  return c;
}

/** A round step for height ticks: about four to eight of them between `lo` and `hi` metres. */
export function rulerStep(lo, hi) {
  const range = Math.max(1, hi - lo);
  for (const s of [50, 100, 200, 250, 500, 1000, 2000]) if (range / s <= 8) return s;
  return 2000;
}

export function createTerrain(doc) {
  const n = doc.grid, step = doc.step_km, h = doc.h;
  if (!(n > 1) || h.length !== n * n) throw new Error("terrain3d: the grid is not n × n");
  const c = (n - 1) / 2, half = c * step;
  let min = Infinity, max = -Infinity, low = Infinity;
  for (const v of h) {
    if (v < min) min = v;
    if (v > max) max = v;
    if (Math.max(0, v) < low) low = Math.max(0, v);
  }
  const ground = (k) => Math.max(0, h[k]);
  // The block stands on a base a little below the lowest ground (sea level for a coast), on a round height.
  const tick = rulerStep(low, max);
  const base = Math.max(0, Math.floor((low - tick * 0.5) / tick) * tick);
  const stats = { min, max, low, base, tick, summit: doc.summit_m ?? max, relief: max - low, half };

  /** Vertices (x, y, z km) and per-cell colours and light for a vertical exaggeration. */
  function mesh(exag) {
    const xs = new Float32Array(n * n), ys = new Float32Array(n * n), zs = new Float32Array(n * n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const k = i * n + j;
      xs[k] = (j - c) * step;
      ys[k] = (c - i) * step;
      zs[k] = (ground(k) / 1000) * exag;
    }
    const cells = (n - 1) * (n - 1), fill = new Array(cells);
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1; j++) {
      const a = i * n + j, b = a + 1, d = a + n, e = d + 1;
      const hm = (h[a] + h[b] + h[d] + h[e]) / 4;
      // The light falls on the slope as it is drawn (exaggerated); the colour follows the true slope.
      const sx = ((zs[b] + zs[e]) - (zs[a] + zs[d])) / (2 * step), sy = ((zs[a] + zs[b]) - (zs[d] + zs[e])) / (2 * step);
      const nrm = norm([-sx, -sy, 1]);
      const lit = Math.max(0, nrm[0] * SUN[0] + nrm[1] * SUN[1] + nrm[2] * SUN[2]);
      const tx = sx / exag, ty = sy / exag, steep = Math.atan(Math.hypot(tx, ty)) / (Math.PI / 2);
      const sea = h[a] < 0 && h[b] < 0 && h[d] < 0 && h[e] < 0;
      const col = groundColor(sea ? -1 : Math.max(0, hm), steep);
      const shade = sea ? 1 : 0.45 + 0.75 * lit;
      fill[i * (n - 1) + j] = `rgb(${col.map((v) => Math.min(255, Math.round(v * shade))).join(",")})`;
    }
    return { exag, xs, ys, zs, fill, baseZ: (base / 1000) * exag };
  }

  /** Projects the mesh for a camera: screen x/y per vertex, cells far to near, and which sides of the block face us. */
  function view(m, cam) {
    const ca = Math.cos(cam.az), sa = Math.sin(cam.az), ct = Math.cos(cam.tilt), st = Math.sin(cam.tilt);
    const dist = half * 6; // a long lens: a little perspective
    const project = (x, y, z) => {
      const xr = x * ca - y * sa, yr = x * sa + y * ca; // yr: away from the viewer
      const depth = yr * ct - z * st, up = z * ct + yr * st;
      const f = dist / (dist + depth);
      return [cam.cx + xr * cam.scale * f, cam.cy - up * cam.scale * f, depth];
    };
    const N = n * n, px = new Float32Array(N), py = new Float32Array(N), pd = new Float32Array(N);
    for (let k = 0; k < N; k++) {
      const p = project(m.xs[k], m.ys[k], m.zs[k]);
      px[k] = p[0];
      py[k] = p[1];
      pd[k] = p[2];
    }
    const cells = (n - 1) * (n - 1), order = new Uint32Array(cells), depth = new Float32Array(cells);
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1; j++) {
      const q = i * (n - 1) + j, a = i * n + j;
      order[q] = q;
      depth[q] = (pd[a] + pd[a + 1] + pd[a + n] + pd[a + n + 1]) / 4;
    }
    order.sort((p, q) => depth[q] - depth[p]);
    // Sides: north (row 0), south (row n-1), west (col 0), east (col n-1). One faces us if its outward normal points
    // toward the camera: the normal's "away" component (yr of (0, 1), (0, -1), (-1, 0), (1, 0)) is negative.
    const E = 1e-9; // a side seen exactly edge-on is not drawn
    const facing = { north: ca < -E, south: -ca < -E, west: -sa < -E, east: sa < -E };
    return { px, py, pd, order, facing, project };
  }

  return { n, step, h, stats, mesh, view };
}
