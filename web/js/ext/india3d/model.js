// The numbers behind "India in 3D": the ground (relief.json), the borders as solid shapes (outlines.json), the camera and
// what a ray from the eye hits. No DOM and no WebGL, so tests/test_india3d_js.py runs it in Node.
//
// Space of the model: kilometres, x east and y north from the middle of the map, z up. Map km (y down) stay outside.
import { readLines } from "../explore/printModel.js";

export const PLINTH = 16; // km: India stands on a block this high, so that its coast has an edge too

/** relief.json decoded: {step, cols, rows, ground (metres by cell, NaN: none), land (1: a neighbour's or India's land), highest, rivers}. */
export function readRelief(doc) {
  const { cols, rows, step_km: step } = doc, ground = new Float32Array(cols * rows).fill(NaN), land = new Uint8Array(cols * rows);
  let v = 0, n = 0;
  doc.india.forEach((r, i) => { for (let k = 0; k < r.length; k += 2) for (let j = r[k]; j < r[k] + r[k + 1]; j++) ground[i * cols + j] = v += doc.h[n++]; });
  doc.land.forEach((r, i) => { for (let k = 0; k < r.length; k += 2) land.fill(1, i * cols + r[k], i * cols + r[k] + r[k + 1]); });
  return { step, cols, rows, ground, land, highest: doc.highest_m, rivers: doc.rivers };
}

/** The height (m) at a point of the map, between the four cells around it; null where the file has no ground. */
export function heightAt(r, x, y) {
  const fx = x / r.step - 0.5, fy = y / r.step - 0.5, j = Math.floor(fx), i = Math.floor(fy);
  let sum = 0, all = 0;
  for (const [a, b, w] of [[i, j, (1 - fx + j) * (1 - fy + i)], [i, j + 1, (fx - j) * (1 - fy + i)], [i + 1, j, (1 - fx + j) * (fy - i)], [i + 1, j + 1, (fx - j) * (fy - i)]]) {
    const h = a < 0 || b < 0 || a >= r.rows || b >= r.cols ? NaN : r.ground[a * r.cols + b];
    if (h === h) { sum += h * w; all += w; }
  }
  return all > 0.01 ? sum / all : null;
}

/**
 * The ground as a mesh: {pos (x, y in map km, h in m, slope east and north in m/km, hollow in m: how far below its surroundings), index}.
 * `every`: 2 takes each second cell, for a phone.
 */
export function groundMesh(r, every = 1) {
  const { cols, rows, ground: g, step } = r, id = new Int32Array(cols * rows).fill(-1), near = blurred(r, 5);
  let cells = 0;
  for (const h of g) if (h === h) cells++;
  const out = new Float32Array(cells * 6), index = new Uint32Array(cells * 6);
  const at = (i, j, h) => { const v = i < 0 || j < 0 || i >= rows || j >= cols ? NaN : g[i * cols + j]; return v === v ? v : h; };
  let n = 0, m = 0;
  const tri = (a, b, c) => { index[m] = a; index[m + 1] = b; index[m + 2] = c; m += 3; };
  for (let i = 0; i < rows; i += every) for (let j = 0; j < cols; j += every) {
    const k = i * cols + j, h = g[k];
    if (h !== h) continue;
    id[k] = n;
    const o = 6 * n++, w = at(i, j - 1, h), e = at(i, j + 1, h), u = at(i - 1, j, h), d = at(i + 1, j, h);
    out[o] = (j + 0.5) * step; out[o + 1] = (i + 0.5) * step; out[o + 2] = h;
    out[o + 3] = (e - w) / (2 * step); out[o + 4] = (u - d) / (2 * step); out[o + 5] = near[k] - h;
  }
  for (let i = 0; i + every < rows; i += every) for (let j = 0; j + every < cols; j += every) {
    const k = i * cols + j, a = id[k], b = id[k + every], c = id[k + every * cols], d = id[k + every * cols + every];
    // The shorter diagonal in height, so that ridges and valleys stay whole. Counter-clockwise from above.
    if (a >= 0 && b >= 0 && c >= 0 && d >= 0) {
      if (Math.abs(out[a * 6 + 2] - out[d * 6 + 2]) < Math.abs(out[b * 6 + 2] - out[c * 6 + 2])) { tri(a, c, d); tri(a, d, b); } else { tri(a, c, b); tri(b, c, d); }
    }
    else if (a >= 0 && b >= 0 && c >= 0) tri(a, c, b);
    else if (b >= 0 && c >= 0 && d >= 0) tri(b, c, d);
    else if (a >= 0 && c >= 0 && d >= 0) tri(a, c, d);
    else if (a >= 0 && b >= 0 && d >= 0) tri(a, d, b);
  }
  return { pos: out.subarray(0, n * 6), index: index.subarray(0, m), count: n };
}

/** The mean height within `by` cells, over what ground there is: by running sums, so its cost does not grow with `by`. */
function blurred({ cols, rows, ground: g }, by) {
  let sum = new Float64Array(g.length), n = new Float64Array(g.length);
  for (let k = 0; k < g.length; k++) if (g[k] === g[k]) { sum[k] = g[k]; n[k] = 1; }
  const pass = (a, len, lines, stepIn, stepLine) => {
    const out = new Float64Array(a.length);
    for (let l = 0; l < lines; l++) {
      const o = l * stepLine;
      let s = 0;
      for (let k = 0; k < Math.min(by, len); k++) s += a[o + k * stepIn];
      for (let k = 0; k < len; k++) {
        if (k + by < len) s += a[o + (k + by) * stepIn];
        if (k - by - 1 >= 0) s -= a[o + (k - by - 1) * stepIn];
        out[o + k * stepIn] = s;
      }
    }
    return out;
  };
  sum = pass(pass(sum, cols, rows, 1, cols), rows, cols, cols, 1);
  n = pass(pass(n, cols, rows, 1, cols), rows, cols, cols, 1);
  for (let k = 0; k < sum.length; k++) sum[k] = n[k] ? sum[k] / n[k] : 0;
  return sum;
}

// ---------------------------------------------------------------- borders

/** Douglas-Peucker: a line without the points that change it by less than `tol` km. The ends stay, a closed line keeps a triangle. */
export function thinLine(p, tol) {
  const last = p.length - 1, closed = last > 2 && p[0][0] === p[last][0] && p[0][1] === p[last][1], keep = new Uint8Array(p.length);
  const off = (q, a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], n = dx * dx + dy * dy, t = n ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / n)) : 0;
    return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy);
  };
  const farthest = (i, j) => { let m = -1, d = -1; for (let k = i + 1; k < j; k++) { const o = off(p[k], p[i], p[j]); if (o > d) { d = o; m = k; } } return [m, d]; };
  const todo = [];
  keep[0] = keep[last] = 1;
  if (closed) {
    const [m] = farthest(0, last), [a, da] = farthest(0, m), [b, db] = farthest(m, last);
    keep[m] = 1;
    keep[da > db ? a : b] = 1;
    todo.push([0, m], [m, last]);
  } else todo.push([0, last]);
  while (todo.length) {
    const [i, j] = todo.pop();
    if (j - i < 2) continue;
    const [m, d] = farthest(i, j);
    if (d > tol) { keep[m] = 1; todo.push([i, m], [m, j]); }
  }
  return p.filter((_, i) => keep[i]);
}

/** The lines of outlines.json, thinned: [{a, b, points}]. */
export const borders = (file, tol) => (file.read ??= readLines(file)).map((l) => ({ a: l.a, b: l.b, points: thinLine(l.points, tol) }));

/** The rings of every district, closed without a repeated point: [[ring, …], …], a ring [[x, y], …]. The lines around a district always close. */
export function districtRings(lines, count) {
  const around = Array.from({ length: count }, () => []), key = (p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
  for (const l of lines) { around[l.a].push(l.points); if (l.b >= 0) around[l.b].push(l.points); }
  return around.map((list) => {
    const ends = new Map(), used = new Set(), rings = [];
    list.forEach((l, i) => { for (const p of [l[0], l.at(-1)]) ends.has(key(p)) ? ends.get(key(p)).push(i) : ends.set(key(p), [i]); });
    list.forEach((l, i) => {
      if (used.has(i)) return;
      used.add(i);
      const ring = [...l];
      while (key(ring.at(-1)) !== key(ring[0])) {
        const n = ends.get(key(ring.at(-1))).find((j) => !used.has(j));
        if (n == null) return; // cannot be: check fails on such a file
        used.add(n);
        const next = list[n];
        ring.push(...(key(next[0]) === key(ring.at(-1)) ? next : [...next].reverse()).slice(1));
      }
      ring.pop();
      if (ring.length > 2) rings.push(ring);
    });
    return rings;
  });
}

const area = (r) => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return s / 2; };
export function inRings(rings, x, y) {
  let n = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) n = !n;
  }
  return n;
}

/** Triangles that fill the rings (even-odd: a ring inside another is a hole), as a flat list of points. Ears are cut one by one. */
export function fillRings(rings) {
  const out = [], level = rings.map((r, i) => rings.filter((q, j) => j !== i && inRings([q], ...r[0])).length);
  rings.forEach((outer, i) => {
    if (level[i] % 2) return;
    let ring = area(outer) > 0 ? [...outer] : [...outer].reverse();
    // A hole is joined to the outer ring by a cut there and back, the rightmost hole first.
    const holes = rings.filter((h, j) => level[j] === level[i] + 1 && inRings([outer], ...h[0])).map((h) => (area(h) < 0 ? h : [...h].reverse()));
    for (const h of holes.map((r) => ({ r, k: r.reduce((m, p, k) => (p[0] > r[m][0] ? k : m), 0) })).sort((a, b) => b.r[b.k][0] - a.r[a.k][0])) {
      const p = h.r[h.k], seen = (q) => ring.every((a, k) => { const b = ring[(k + 1) % ring.length]; return a === q || b === q || !cross(p, q, a, b); });
      const order = ring.map((q, k) => [Math.hypot(q[0] - p[0], q[1] - p[1]), k]).sort((a, b) => a[0] - b[0]), to = (order.find(([, k]) => seen(ring[k])) || order[0])[1];
      ring = [...ring.slice(0, to + 1), ...h.r.slice(h.k), ...h.r.slice(0, h.k + 1), ...ring.slice(to)];
    }
    cutEars(ring, out);
  });
  return out;
}
const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const cross = (p, q, a, b) => turn(p, q, a) * turn(p, q, b) < 0 && turn(a, b, p) * turn(a, b, q) < 0;
function cutEars(ring, out) {
  const p = ring.slice();
  let idle = 0;
  for (let i = 0; p.length > 3;) {
    const n = p.length, a = p[(i + n - 1) % n], b = p[i % n], c = p[(i + 1) % n], t = turn(a, b, c);
    const ear = t > 0 && !p.some((q) => q !== a && q !== b && q !== c && !(q[0] === a[0] && q[1] === a[1]) && !(q[0] === c[0] && q[1] === c[1]) && turn(a, b, q) >= 0 && turn(b, c, q) >= 0 && turn(c, a, q) >= 0);
    if (ear || idle > n) { // a thinned border can cross itself: then a corner is dropped, too small to see
      if (ear) out.push(a, b, c);
      p.splice(i % n, 1);
      idle = 0;
      i = (i + n - 2) % (n - 1); // back one: the corner before may be an ear now
    } else { i = (i + 1) % n; idle++; }
  }
  if (turn(...p) > 0) out.push(...p);
}

/** Which district lies at a point: {at(x, y) → index or -1, cell (Int16Array by the grid's cells)}, by rows of cells and, near a border, the border itself. */
export function districtIndex(rings, cols, rows, step) {
  const cell = new Int16Array(cols * rows).fill(-1);
  rings.forEach((list, d) => {
    const xs = new Map();
    for (const r of list) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [x0, y0] = r[j], [x1, y1] = r[i];
      for (let k = Math.max(0, Math.floor(Math.min(y0, y1) / step - 0.5)); k <= Math.min(rows - 1, Math.max(y0, y1) / step + 0.5); k++) {
        const y = (k + 0.5) * step;
        if ((y0 > y) !== (y1 > y)) { const x = x0 + ((x1 - x0) * (y - y0)) / (y1 - y0); xs.has(k) ? xs.get(k).push(x) : xs.set(k, [x]); }
      }
    }
    for (const [k, l] of xs) {
      l.sort((a, b) => a - b);
      for (let i = 0; i + 1 < l.length; i += 2) for (let j = Math.max(0, Math.floor(l[i] / step + 0.5)); (j + 0.5) * step < l[i + 1] && j < cols; j++) cell[k * cols + j] = d;
    }
  });
  const at = (x, y) => {
    const j = Math.floor(x / step), i = Math.floor(y / step), seen = new Set();
    if (i < 0 || j < 0 || i >= rows || j >= cols) return -1;
    for (let a = Math.max(0, i - 1); a <= Math.min(rows - 1, i + 1); a++) for (let b = Math.max(0, j - 1); b <= Math.min(cols - 1, j + 1); b++) seen.add(cell[a * cols + b]);
    if (seen.size === 1) return cell[i * cols + j];
    for (const d of seen) if (d >= 0 && inRings(rings[d], x, y)) return d;
    return -1;
  };
  return { at, cell };
}

/**
 * The prisms of all districts as triangles: {top: Float32Array of [x, y, district] (map km), walls: Float32Array of
 * [x, y, district, its neighbour or -1, up (0 or 1), normal x, normal y], stateWalls: how many of the walls' points come first because
 * they stand between states or at the edge of India}. stateOf: the state of each district. A wall belongs to one district and
 * faces out; its normals turn smoothly along a border.
 */
export function prisms(lines, rings, stateOf) {
  const top = [], first = [], rest = [];
  rings.forEach((r, d) => { for (const p of fillRings(r)) top.push(p[0], p[1], d); });
  for (const { a, b, points: p } of lines) {
    const n = p.length, closed = p[0][0] === p[n - 1][0] && p[0][1] === p[n - 1][1], list = b < 0 || stateOf[a] !== stateOf[b] ? first : rest;
    const seg = p.slice(1).map((q, i) => { const dx = q[0] - p[i][0], dy = q[1] - p[i][1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; });
    const nrm = p.map((_, i) => {
      const u = seg[i - 1] ?? (closed ? seg.at(-1) : seg[0]), v = seg[i] ?? (closed ? seg[0] : seg.at(-1));
      // A sharp corner stays sharp enough: beyond a right angle the light would fall on it from nowhere.
      const x = u[0] + v[0], y = u[1] + v[1], l = Math.hypot(x, y);
      return l > 0.2 ? [x / l, y / l] : v;
    });
    // Which side `a` is on: a small step from the middle of the longest piece.
    let k = 0, best = 0;
    for (let i = 0; i < n - 1; i++) { const l = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]); if (l > best) { best = l; k = i; } }
    const mx = (p[k][0] + p[k + 1][0]) / 2, my = (p[k][1] + p[k + 1][1]) / 2, e = Math.min(0.05, best / 10);
    const out = inRings(rings[a], mx + seg[k][0] * e, my + seg[k][1] * e) ? -1 : 1; // the normal that leaves `a`
    for (const [own, other, s] of b < 0 ? [[a, b, out]] : [[a, b, out], [b, a, -out]]) {
      for (let i = 0; i < n - 1; i++) {
        const v = (q, up, m) => list.push(q[0], q[1], own, other, up, m[0] * s, m[1] * s);
        for (const [q, up] of [[i, 0], [i + 1, 0], [i, 1], [i, 1], [i + 1, 0], [i + 1, 1]]) v(p[q], up, nrm[q]);
      }
    }
  }
  return { top: new Float32Array(top), walls: new Float32Array(first.concat(rest)), stateWalls: first.length / 7 };
}

/** The edge of India as a wall from the plate to the ground: [x, y, h (m), up (0, 1), normal x, normal y] by triangles. */
export function edgeWall(lines, r, longest = 5) {
  const out = [];
  for (const { b, points } of lines) {
    if (b >= 0) continue;
    const p = [];
    points.forEach((q, i) => {
      if (i) { const o = points[i - 1], n = Math.ceil(Math.hypot(q[0] - o[0], q[1] - o[1]) / longest); for (let k = 1; k < n; k++) p.push([o[0] + ((q[0] - o[0]) * k) / n, o[1] + ((q[1] - o[1]) * k) / n]); }
      p.push(q);
    });
    const h = p.map(([x, y]) => heightAt(r, x, y) ?? 0);
    for (let i = 0; i < p.length - 1; i++) {
      const dx = p[i + 1][0] - p[i][0], dy = p[i + 1][1] - p[i][1], l = Math.hypot(dx, dy) || 1;
      for (const [q, up] of [[i, 0], [i + 1, 0], [i, 1], [i, 1], [i + 1, 0], [i + 1, 1]]) out.push(p[q][0], p[q][1], h[q], up, dy / l, -dx / l);
    }
  }
  return new Float32Array(out);
}

// ---------------------------------------------------------------- the cut

/** Points along a way over the map, every `step` km: [{km, x, y, h (m or null: outside India)}]. way: [[x, y], …]; inside(x, y) → bool. */
export function profile(r, way, inside, step = 4) {
  const out = [], legs = way.slice(1).map((q, i) => Math.hypot(q[0] - way[i][0], q[1] - way[i][1])), all = legs.reduce((a, l) => a + l, 0);
  for (let km = 0, i = 0, from = 0; km <= all; km += step) {
    while (i < legs.length - 1 && km > from + legs[i]) from += legs[i++];
    const p = way[i], q = way[i + 1], t = (km - from) / legs[i], x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t;
    out.push({ km, x, y, h: inside(x, y) ? heightAt(r, x, y) : null });
  }
  // What lies outside India at either end is left out; a gap in the middle stays.
  const a = out.findIndex((p) => p.h != null), b = out.findLastIndex((p) => p.h != null);
  return out.slice(a, b + 1).map((p) => ({ ...p, km: p.km - out[a].km }));
}

/** Where along the profile a point of the map is nearest: {i, off (km from the way)}. */
export function nearestOn(line, x, y) {
  let i = 0, off = Infinity;
  line.forEach((p, k) => { const d = Math.hypot(p.x - x, p.y - y); if (d < off) { off = d; i = k; } });
  return { i, off };
}

/** The rivers a profile crosses, each at its first crossing: [{name, i, big (km of river)}], in order of the way. */
export function crossings(line, rivers) {
  const found = [];
  for (const r of rivers) {
    let at = -1;
    for (const f of r.parts) for (let k = 0; k + 3 < f.length && at < 0; k += 2) {
      const a = [f[k], f[k + 1]], b = [f[k + 2], f[k + 3]];
      for (let i = 0; i + 1 < line.length; i++) {
        const p = line[i], q = line[i + 1];
        if (Math.min(a[0], b[0]) > Math.max(p.x, q.x) || Math.max(a[0], b[0]) < Math.min(p.x, q.x) || Math.min(a[1], b[1]) > Math.max(p.y, q.y) || Math.max(a[1], b[1]) < Math.min(p.y, q.y)) continue;
        if (cross([p.x, p.y], [q.x, q.y], a, b)) { at = i; break; }
      }
    }
    if (at >= 0 && !found.some((x) => x.name === r.name)) found.push({ name: r.name, i: at, big: r.km });
  }
  return found.sort((a, b) => a.i - b.i);
}

// ---------------------------------------------------------------- the camera

/**
 * cam: {x, y (the point looked at, model km), az (radians, 0 looks north, turning to the east), tilt (radians above the horizon), dist (km)}
 * → {m (column-major 4x4, world → clip), eye, project(x, y, z) → [px, py, depth] or null behind the eye, ray(px, py) → {from, dir}}
 * shift: where the middle of the picture is moved to, in parts of half the width and height.
 */
export const FOV = 0.52;
export function view(cam, w, h, shift = [0, 0]) {
  const sa = Math.sin(cam.az), ca = Math.cos(cam.az), st = Math.sin(cam.tilt), ct = Math.cos(cam.tilt);
  const fwd = [sa * ct, ca * ct, -st], right = [ca, -sa, 0], up = [sa * st, ca * st, ct];
  const eye = [cam.x - fwd[0] * cam.dist, cam.y - fwd[1] * cam.dist, -fwd[2] * cam.dist];
  const f = 1 / Math.tan(FOV / 2), fx = f * (h / w), near = Math.max(4, cam.dist * 0.06), far = cam.dist + 7000;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], tx = -dot(right, eye), ty = -dot(up, eye), tz = dot(fwd, eye);
  const A = (far + near) / (far - near), B = (-2 * far * near) / (far - near), [sx, sy] = shift;
  // clip = P · V with clip.w = the distance ahead
  const row = [
    [fx * right[0] + sx * fwd[0], fx * right[1] + sx * fwd[1], fx * right[2] + sx * fwd[2], fx * tx - sx * tz],
    [f * up[0] + sy * fwd[0], f * up[1] + sy * fwd[1], f * up[2] + sy * fwd[2], f * ty - sy * tz],
    [A * fwd[0], A * fwd[1], A * fwd[2], -A * tz + B],
    [fwd[0], fwd[1], fwd[2], -tz],
  ];
  const m = new Float32Array(16);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) m[c * 4 + r] = row[r][c];
  const project = (x, y, z) => {
    const cw = row[3][0] * x + row[3][1] * y + row[3][2] * z + row[3][3];
    if (cw < near) return null;
    const cx = row[0][0] * x + row[0][1] * y + row[0][2] * z + row[0][3], cy = row[1][0] * x + row[1][1] * y + row[1][2] * z + row[1][3];
    return [(cx / cw + 1) * w / 2, (1 - cy / cw) * h / 2, cw];
  };
  const ray = (px, py) => {
    const a = ((2 * px) / w - 1 - sx) / fx, b = (1 - (2 * py) / h - sy) / f, d = [0, 1, 2].map((k) => fwd[k] + right[k] * a + up[k] * b), l = Math.hypot(...d);
    return { from: eye, dir: d.map((v) => v / l) };
  };
  return { m, eye, fwd, near, project, ray, w, h };
}

/** The nearest point where a ray meets the ground `z(x, y)` (km; null: nothing there), or null. top: nothing is higher. */
export function hit({ from, dir }, z, top, step = 3) {
  if (dir[2] >= -1e-4) return null;
  let t = Math.max(0, (top - from[2]) / dir[2]);
  const end = -from[2] / dir[2], at = (s) => [from[0] + dir[0] * s, from[1] + dir[1] * s, from[2] + dir[2] * s];
  for (let last = t; t <= end + step; last = t, t += step) {
    const p = at(t), g = z(p[0], p[1]);
    if (g != null && p[2] <= g) {
      for (let a = last, b = t, k = 0; k < 8; k++) { const m = (a + b) / 2, q = at(m), o = z(q[0], q[1]); if (o != null && q[2] <= o) b = m; else a = m; if (k === 7) t = b; }
      return at(t);
    }
  }
  return null;
}

/** Whether something of the ground stands between a point and the eye. The first `skip` km from the point do not count. */
export function hidden(p, eye, z, top, skip = 24, step = 8) {
  const d = [eye[0] - p[0], eye[1] - p[1], eye[2] - p[2]], l = Math.hypot(...d), u = d.map((v) => v / l);
  if (u[2] <= 0) return true;
  for (let t = skip; t < l; t += step) {
    const h = p[2] + u[2] * t;
    if (h > top) return false;
    const g = z(p[0] + u[0] * t, p[1] + u[1] * t);
    if (g != null && g > h + 1) return true;
  }
  return false;
}

/** How far the eye must be for all points to lie in the free part of the picture: free = {l, r, t, b} in px. */
export function fit(cam, points, w, h, free) {
  let lo = 200, hi = 20000;
  for (let k = 0; k < 24; k++) {
    const dist = (lo + hi) / 2, v = view({ ...cam, dist }, w, h, shiftOf(free, w, h));
    points.every((p) => { const q = v.project(...p); return q && q[0] >= free.l && q[0] <= w - free.r && q[1] >= free.t && q[1] <= h - free.b; }) ? (hi = dist) : (lo = dist);
  }
  return hi;
}
export const shiftOf = (free, w, h) => [(free.l - free.r) / w, (free.b - free.t) / h];

// ---------------------------------------------------------------- figures

/** How high a figure stands, 0 … 1.35, from its place on the lens's own scale; what lies past the ends of the scale is still told apart. */
export const heightOf = (t) => Math.max(0.03, Math.min(1.35, t));

/** Where a place stands among those that have a figure: [{n (1: highest), of}] by index, null without one. */
export function ranks(values) {
  const all = values.filter((v) => v != null).sort((a, b) => b - a), first = new Map();
  all.forEach((v, i) => { if (!first.has(v)) first.set(v, i + 1); });
  return values.map((v) => (v == null ? null : { n: first.get(v), of: all.length }));
}
