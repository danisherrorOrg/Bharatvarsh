// An illustrated city map as a picture: the ground of web/data/citymaps/<city>.json (real streets, water, walls, heights
// and houses) seen from above and in front. x runs to the right and y towards the reader, in metres of ground; the picture
// squeezes y by TILT and lifts a place by its height. Things that stand are drawn from the far edge to the near one.
//
// The same city gives the same picture every time: what is not in the data (trees, people, boats, the colour of a house)
// comes from random numbers with a fixed seed.
import { createKit, random, shade } from "./art/kit.js";
import { lang } from "../../i18n/index.js";
import { secondName } from "./localNames.js";
import { drawLandmark } from "./art/landmarks.js";

export const TILT = 0.72;
const CELL = 20; // metres of the grid that says what a place is
const FREE = 0, WATER = 1, ROAD = 2, HOUSE = 3, GREEN = 4, WOOD = 5, MARK = 6;

const pairs = (flat) => { const out = []; for (let i = 0; i < flat.length; i += 2) out.push([flat[i], flat[i + 1]]); return out; };
/** Points along a line, every `step` metres: f(x, y, dx, dy). */
export function along(flat, step, f) {
  let left = step / 2;
  for (let i = 2; i < flat.length; i += 2) {
    const x = flat[i - 2], y = flat[i - 1], dx = flat[i] - x, dy = flat[i + 1] - y, len = Math.hypot(dx, dy);
    if (!len) continue;
    while (left <= len) { f(x + (dx * left) / len, y + (dy * left) / len, dx / len, dy / len); left += step; }
    left -= len;
  }
}

/** data: the city's file. style: styles.js. */
export function createScene(data, style) {
  const { w: W, h: H, step, heights } = data, lift = style.lift ?? 1.6;
  const ny = heights.length, nx = heights[0].length;
  const base = heights.flat().sort((a, b) => a - b)[(nx * ny) >> 2];
  const heightAt = (x, y) => {
    const u = Math.min(nx - 1.001, Math.max(0, x / step)), v = Math.min(ny - 1.001, Math.max(0, y / step)), i = u | 0, j = v | 0, a = u - i, b = v - j;
    return (heights[j][i] * (1 - a) + heights[j][i + 1] * a) * (1 - b) + (heights[j + 1][i] * (1 - a) + heights[j + 1][i + 1] * a) * b - base;
  };
  const flatY = (y) => y * TILT;
  const Y = (x, y) => flatY(y) - heightAt(x, y) * lift;
  let far = Infinity, near = Infinity;
  for (let x = 0; x <= W; x += step) { far = Math.min(far, Y(x, 0)); near = Math.min(near, Y(x, H)); }
  const top = Math.min(far, 0) - W * (style.sky ?? 0.1), bottom = near;

  // The tone of the ground by its slope (0 light … 7 dark; -1: flat), even between the points of the height grid.
  const slope = heights.map((row, j) => row.map((_, i) => {
    const h = (a, b) => heights[Math.min(ny - 1, Math.max(0, b))][Math.min(nx - 1, Math.max(0, a))];
    const ex = (h(i + 1, j) - h(i - 1, j)) / (2 * step), ey = (h(i, j + 1) - h(i, j - 1)) / (2 * step);
    return [3 + ex * 11 - ey * 8, Math.abs(ex) + Math.abs(ey)];
  }));
  const toneAt = (x, y) => {
    const u = Math.min(nx - 1.001, x / step), v = Math.min(ny - 1.001, y / step), i = u | 0, j = v | 0, a = u - i, b = v - j;
    const mix = (n) => (slope[j][i][n] * (1 - a) + slope[j][i + 1][n] * a) * (1 - b) + (slope[j + 1][i][n] * (1 - a) + slope[j + 1][i + 1][n] * a) * b;
    return mix(1) < 0.055 ? -1 : Math.max(0, Math.min(7, Math.round(mix(0))));
  };

  // What hides behind a hill: a place whose picture lies below the ground in front of it.
  const F = 50, fx = Math.ceil(W / F) + 1, fy = Math.ceil(H / F) + 1, crest = new Float32Array(fx * fy).fill(Infinity);
  for (let j = fy - 2; j >= 0; j--) for (let i = 0; i < fx; i++) crest[j * fx + i] = Math.min(crest[(j + 1) * fx + i], Y(i * F, (j + 1) * F));
  const hidden = (x, y) => { const i = Math.min(fx - 1, Math.max(0, Math.round(x / F))), j = Math.min(fy - 1, Math.max(0, Math.floor(y / F))); return Y(x, y) > crest[j * fx + i] + 14; };

  // ---- what each place is ---------------------------------------------------------------------------------------
  const cx = Math.ceil(W / CELL), cy = Math.ceil(H / CELL), kind = new Uint8Array(cx * cy);
  const is = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? HOUSE : kind[((y / CELL) | 0) * cx + ((x / CELL) | 0)]);
  const put = (x, y, v) => { if (x >= 0 && y >= 0 && x < W && y < H) kind[((y / CELL) | 0) * cx + ((x / CELL) | 0)] = v; };
  const fillArea = (rings, v) => {
    for (let j = 0; j < cy; j++) {
      const y = (j + 0.5) * CELL, cut = [];
      for (const r of rings) for (let i = 0; i < r.length; i += 2) {
        const n = (i + 2) % r.length, y0 = r[i + 1], y1 = r[n + 1];
        if (y0 > y !== y1 > y) cut.push(r[i] + ((y - y0) / (y1 - y0)) * (r[n] - r[i]));
      }
      cut.sort((a, b) => a - b);
      for (let i = 0; i + 1 < cut.length; i += 2) for (let x = Math.max(0, Math.ceil(cut[i] / CELL - 0.5)); x < Math.min(cx, cut[i + 1] / CELL - 0.5); x++) kind[j * cx + x] = v;
    }
  };
  for (const a of data.woods) fillArea(a, WOOD);
  for (const a of data.greens) fillArea(a, GREEN);
  for (const a of data.water) fillArea(a, WATER);
  for (const l of [...data.main, ...data.through, ...data.lanes, ...data.rail]) along(l, 8, (x, y) => put(x, y, ROAD));
  const houses = [];
  for (let i = 0; i < data.houses.length; i += 7) {
    const [x, y, a, b, turn, floors, old] = data.houses.slice(i, i + 7);
    houses.push({ x, y, a, b, turn, floors, old });
    for (let u = -a / 2; u <= a / 2; u += 12) for (let v = -b / 2; v <= b / 2; v += 12) put(x + u, y + v, HOUSE);
  }
  for (const p of data.places) if (p.size) for (let u = -0.52; u <= 0.52; u += 0.04) for (let v = -0.5; v <= 0.36; v += 0.04) put(p.x + u * p.size, p.y + v * p.size, MARK);

  // ---- what stands ----------------------------------------------------------------------------------------------
  const items = []; // {y: ground, sx, sy, r: reach, draw(kit, scale)}
  const seed = [...data.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) | 0, 7), rnd = random(seed);
  const pick = (list) => list[(rnd() * list.length) | 0];
  const add = (x, y, r, draw, near = 0) => { if (!hidden(x, y)) items.push({ y: y + near, sx: x, sy: Y(x, y), r, draw }); };

  const zoneOf = (x, y) => style.zones?.find((z) => Math.hypot(x - z.x * W, y - z.y * H) < z.r * W && rnd() < z.share);
  for (const h of houses) {
    const look = (h.old && zoneOf(h.x, h.y)) || (h.old ? style.old : style.new);
    const wall = pick(look.walls), roof = look.tiled && rnd() < look.tiled ? pick(look.tiles) : null;
    const side = Math.min(h.a, h.b), storeys = h.floors || 1 + ((rnd() * (h.old ? 2.4 : 1.8)) | 0);
    const tall = Math.min(side * 0.3 * Math.min(storeys, 4) + Math.max(0, storeys - 4) * 3.2, 95), extra = rnd();
    add(h.x, h.y, Math.max(h.a, h.b) + tall, (k, s) => drawHouse(k, s, h, wall, roof, tall, Math.min(storeys, 9), extra, look));
  }

  for (const l of data.walls) {
    const p = pairs(l), color = style.wall || "#c98f5d";
    let since = 90;
    for (let i = 1; i < p.length; i++) {
      const [x0, y0] = p[i - 1], [x1, y1] = p[i], n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 24));
      for (let j = 0; j < n; j++) {
        const ax = x0 + ((x1 - x0) * j) / n, ay = y0 + ((y1 - y0) * j) / n, bx = x0 + ((x1 - x0) * (j + 1)) / n, by = y0 + ((y1 - y0) * (j + 1)) / n;
        if (data.places.some((m) => m.size && Math.hypot(ax - m.x, ay - m.y) < m.size * 0.8)) continue; // the landmark has walls of its own
        add((ax + bx) / 2, (ay + by) / 2, 50, (k) => drawWall(k, ax, ay, bx, by, color));
        since += Math.hypot(bx - ax, by - ay);
        if (since > 125) { since = 0; add(bx, by, 60, (k) => k.tower(bx, Y(bx, by) + 5, 30, 42, color, { merlons: true }), 9); }
      }
    }
  }

  for (const p of data.places) if (p.size) {
    const u = p.size / 100, foot = p.y + p.size * 0.14;
    items.push({ y: foot, sx: p.x, sy: Y(p.x, p.y) + p.size * 0.14 * TILT, r: p.size * 1.3, mark: p, draw: (k) => {
      const c = k.ctx;
      c.save(); c.translate(p.x, Y(p.x, p.y) + p.size * 0.14 * TILT); c.scale(u, u);
      const line = k.line; k.line = line / u;
      drawLandmark(k, p.art, style, p.id);
      k.line = line; c.restore();
    } });
  }

  // Ghats: where the land meets a broad river on its near side, steps go down to the water, with parasols and people on them.
  if (style.ghats) {
    const bank = [];
    for (let i = 0; i < cx; i++) for (let j = 6; j < cy - 9; j++) if (kind[j * cx + i] === WATER && [1, 3, 5, 8].every((d) => kind[(j + d) * cx + i] === WATER) && kind[(j - 1) * cx + i] !== WATER) { bank.push([(i + 0.5) * CELL, j * CELL]); break; }
    for (let i = 1; i < bank.length; i++) {
      const [ax, ay] = bank[i - 1], [bx, by] = bank[i], n = 6;
      if (Math.abs(by - ay) > 90) continue;
      const c0 = shade(style.ghats, i % 9 < 4 ? 0 : i % 9 < 6 ? 0.14 : -0.08);
      add((ax + bx) / 2, Math.min(ay, by) - 26, 90, (k) => { // each stretch: six steps, light tops and dark risers
        for (let s = 0; s < n; s++) { const u = -34 + s * 11, ya = Y(ax, ay) + u, yb = Y(bx, by) + u; k.poly([ax - 0.5, ya, bx + 0.5, yb, bx + 0.5, yb + 7, ax - 0.5, ya + 7], shade(c0, 0.2), false); k.poly([ax - 0.5, ya + 7, bx + 0.5, yb + 7, bx + 0.5, yb + 11.5, ax - 0.5, ya + 11.5], shade(c0, -0.16), false); }
        k.stroke([ax, Y(ax, ay) + 32, bx, Y(bx, by) + 32], k.ink, 0.8);
      });
      if (i % 5 === 2) { const v = rnd(), x = bx, y = by; add(x, y - 4, 60, (k) => { const sy = Y(x, y) + 2; if (v < 0.5) { k.stroke([x, sy, x, sy - 26], k.ink, 1); k.ctx.beginPath(); k.ctx.ellipse(x, sy - 22, 17, 9, 0, Math.PI, 0); k.ctx.closePath(); k.finish("#e8b56a"); } k.person(x + 12, sy + 8, 24, ["#e4574c", "#f2902b", "#f6ead0", "#3fa7a0"][(v * 97) & 3]); }); }
    }
  }

  // Trees: thick in parks and woods, a few wherever nothing else is.
  const treeR = style.treeSize ?? 15;
  const spots = [];
  for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) { const v = kind[j * cx + i]; if (v === FREE || v === GREEN || v === WOOD) spots.push([i, j, v]); }
  const share = (style.trees ?? 420) / Math.max(1, spots.filter((s) => s[2] === FREE).length);
  for (const [i, j, v] of spots) {
    if (rnd() > (v === FREE ? Math.min(0.2, share) : v === GREEN ? 0.2 : 0.1)) continue;
    const x = (i + rnd()) * CELL, y = (j + rnd()) * CELL, r = treeR * (0.75 + rnd() * 0.5), t = pick(style.treeKinds), fill = pick(style.leaves);
    if (is(x, y + 10) === ROAD) continue;
    add(x, y, r * 3, (k) => (t === "palm" ? k.palm(x, Y(x, y), r * 2.7, fill, fill.charCodeAt(2) % 2 ? 0.14 : -0.12) : t === "cypress" ? k.cypress(x, Y(x, y), r * 2.4, fill) : t === "cactus" ? k.cactus(x, Y(x, y), r * 1.7) : k.tree(x, Y(x, y), r, fill)));
  }

  // Life: on the roads, in the open and on the water. Counted, so that a large map is not emptier than a small one.
  const place = (list, n, size, draw, gap = 160) => {
    const got = [];
    for (let tries = 0; got.length < n && tries < n * 60 && list.length; tries++) {
      const [x, y] = pick(list);
      if (x < 60 || y < 60 || x > W - 60 || y > H - 60 || got.some((g) => Math.hypot(g[0] - x, g[1] - y) < gap)) continue;
      got.push([x, y]);
      const v = rnd();
      add(x, y, size * 2, (k) => draw(k, x, Y(x, y), size, v), 4);
    }
  };
  const onRoad = [], open = [], wet = [];
  const nearRoad = (x, y) => [40, 80, 130].some((d) => [[d, 0], [-d, 0], [0, d], [0, -d]].some(([a, b]) => is(x + a, y + b) === ROAD));
  for (const l of [...data.main, ...data.through]) along(l, 60, (x, y) => { if (is(x, y) === ROAD) onRoad.push([x, y]); });
  for (let j = 2; j < cy - 2; j++) for (let i = 2; i < cx - 2; i++) {
    const v = kind[j * cx + i], x = (i + 0.5) * CELL, y = (j + 0.5) * CELL;
    if (v === FREE && kind[j * cx + i + 2] === FREE && kind[j * cx + i - 2] === FREE && kind[(j - 1) * cx + i] === FREE && toneAt(x, y) === -1 && nearRoad(x, y)) open.push([x, y]);
    if (v === WATER && [-2, -1, 1, 2].every((d) => kind[j * cx + i + d] === WATER) && [-2, 2].every((d) => kind[(j + d) * cx + i] === WATER)) wet.push([x, y]);
  }
  const life = style.life || {}, at = { road: onRoad, open, water: wet };
  for (const [name, [n, size, where, gap]] of Object.entries(life)) {
    const draw = LIFE[name];
    place(at[where], n, size, draw, gap);
  }
  for (const l of data.rail) { // one train on a long line; a truss where the line crosses water
    const len = pairs(l).reduce((s, p, i, a) => (i ? s + Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) : 0), 0);
    if (len > 1500 && !items.train) { items.train = true; let n = 0; along(l, 46, (x, y, dx, dy) => { n++; if (n > 16 && n < 25) add(x, y, 60, (k) => drawCar(k, x, y, dx, dy, n), 6); }); }
    along(l, 40, (x, y, dx, dy) => { if (is(x, y) === WATER || [[0, 40], [0, -40]].filter(([a, b]) => is(x + a, y + b) === WATER).length === 2) add(x, y, 60, (k) => drawTruss(k, x, y, dx, dy), 7); });
  }
  items.sort((a, b) => a.y - b.y);

  // ---- drawing --------------------------------------------------------------------------------------------------
  function drawHouse(k, s, h, wall, tiles, tall, storeys, extra, look) {
    const c = k.ctx, t = (h.turn * Math.PI) / 180, co = Math.cos(t), si = Math.sin(t), sy = Y(h.x, h.y);
    const at = (u, v) => [h.x + (u * co - v * si), sy + (u * si + v * co) * TILT];
    const q = [at(-h.a / 2, -h.b / 2), at(h.a / 2, -h.b / 2), at(h.a / 2, h.b / 2), at(-h.a / 2, h.b / 2)];
    const fine = Math.min(h.a, h.b) * s > 6;
    for (let i = 0; i < 4; i++) {
      const [x0, y0] = q[i], [x1, y1] = q[(i + 1) % 4];
      if (x1 >= x0) continue; // turned away: the corners go round clockwise, so a front runs to the left
      const len = x0 - x1, slope = (y1 - y0) / (x1 - x0), dark = slope > 0.05 ? -0.05 : slope < -0.05 ? -0.2 : -0.08;
      k.poly([x0, y0, x1, y1, x1, y1 - tall, x0, y0 - tall], shade(wall, dark));
      if (!fine) continue;
      const n = Math.max(1, Math.round(len / 9)), m = Math.max(1, storeys), fh = tall / m, ww = (len / n) * 0.36, wh = fh * 0.42;
      c.beginPath();
      for (let a = 0; a < n; a++) for (let b = 0; b < m; b++) {
        const wx = x1 + ((a + 0.5) / n) * len - ww / 2, wy = y1 + (wx - x1) * slope - b * fh - fh * 0.26;
        const door = b === 0 && a === (n >> 1);
        c.moveTo(wx, wy + (door ? fh * 0.26 : 0)); c.lineTo(wx, wy - wh); c.lineTo(wx + ww, wy + ww * slope - wh); c.lineTo(wx + ww, wy + ww * slope + (door ? fh * 0.26 : 0)); c.closePath();
      }
      c.fillStyle = look.window || shade(wall, -0.55); c.fill();
    }
    const r = q.map(([x, y]) => [x, y - tall]);
    if (tiles) {
      const long = h.a >= h.b, e = Math.min(h.a, h.b), hip = Math.max(0.12, 0.5 - (e / Math.max(h.a, h.b)) * 0.36), up = e * 0.34;
      const grow = r.map(([x, y]) => [h.x + (x - h.x) * 1.1, sy - tall + (y - sy + tall) * 1.1]);
      const mid = (a, b) => [(grow[a][0] + grow[b][0]) / 2, (grow[a][1] + grow[b][1]) / 2];
      const [e1, e2] = long ? [mid(0, 3), mid(1, 2)] : [mid(0, 1), mid(3, 2)];
      const p1 = [e1[0] + (e2[0] - e1[0]) * hip, e1[1] + (e2[1] - e1[1]) * hip - up], p2 = [e2[0] + (e1[0] - e2[0]) * hip, e2[1] + (e1[1] - e2[1]) * hip - up];
      const f = long ? [[0, 1, p2, p1], [0, 3, p1], [1, 2, p2], [3, 2, p2, p1]] : [[0, 1, p1], [0, 3, p2, p1], [1, 2, p2, p1], [3, 2, p2]];
      f.map((g) => ({ pts: g.map((v) => (typeof v === "number" ? grow[v] : v)), y: (grow[g[0]][1] + grow[g[1]][1]) / 2, x: (grow[g[0]][0] + grow[g[1]][0]) / 2 }))
        .sort((a, b) => a.y - b.y).forEach((g) => k.poly(g.pts.flat(), shade(tiles, g.x < h.x - 2 ? 0.12 : g.x > h.x + 2 ? -0.14 : 0)));
      return;
    }
    k.poly(r.flat(), shade(wall, look.roof ?? 0.3));
    if (!fine) return;
    const inset = (f) => r.flatMap(([x, y]) => [h.x + (x - h.x) * f, sy - tall + (y - sy + tall) * f]);
    k.poly(inset(0.78), shade(wall, (look.roof ?? 0.3) + 0.16), false);
    const rx = h.x - h.a * 0.14, ry = sy - tall;
    if (extra < 0.2) k.box(h.x - h.a * (extra * 2), ry + 1, h.a * 0.26, h.a * 0.16, shade(wall, 0.16), h.a * 0.12); // the stairs' hut
    else if (extra < 0.3) { k.rect(rx, ry + 2, h.a * 0.2, h.a * 0.2, "#3f4b57"); k.oval(rx + h.a * 0.1, ry + 2 - h.a * 0.2, h.a * 0.1, h.a * 0.04, "#5c6a77"); } // a water tank
    else if (extra < 0.4) { const w = h.a * 0.5; k.stroke([h.x - w / 2, ry, h.x - w / 2, ry - 6, h.x + w / 2, ry - 6, h.x + w / 2, ry], k.ink, 0.8); ["#e4574c", "#f2b134", "#4f7ec0", "#ffffff"].forEach((col, i) => k.rect(h.x - w / 2 + 1 + (i * w) / 4, ry - 2, w / 5, 4, col, false)); } // the washing
  }
  function drawWall(k, ax, ay, bx, by, color) {
    if (bx < ax) [ax, ay, bx, by] = [bx, by, ax, ay];
    const h = 24, a = Y(ax, ay), b = Y(bx, by), across = bx - ax > Math.abs(b - a) * 0.4;
    if (!across) { const t = 7; k.poly([ax - t, a, ax + t, a, bx + t, b, bx - t, b].map((v, i) => (i % 2 ? v - h : v)), shade(color, 0.25)); const low = a > b ? [ax, a] : [bx, b]; k.rect(low[0] - t, low[1], t * 2, h, shade(color, -0.1)); return; }
    k.poly([ax, a, bx, b, bx, b - h, ax, a - h], color, false);
    k.stroke([ax, a, bx, b], k.ink, 0.8); k.stroke([ax, a - h, bx, b - h], k.ink, 0.8);
    const c = k.ctx, n = 3; c.beginPath();
    for (let i = 0; i < n; i++) { const u = (i + 0.2) / n, v = (i + 0.8) / n, x0 = ax + (bx - ax) * u, x1 = ax + (bx - ax) * v, y0 = a + (b - a) * u - h, y1 = a + (b - a) * v - h; c.moveTo(x0, y0); c.lineTo(x0, y0 - 5); c.lineTo((x0 + x1) / 2, (y0 + y1) / 2 - 8); c.lineTo(x1, y1 - 5); c.lineTo(x1, y1); c.closePath(); }
    k.finish(color, true, 0.6);
  }
  function drawCar(k, x, y, dx, dy, n) {
    const sy = Y(x, y), ex = dx * 21, ey = dy * 21 * TILT, c = style.train || ["#2f5f9e", "#f2d27a"];
    const a = [x - ex, sy - ey], b = [x + ex, sy + ey], w = Math.abs(dx) < 0.35 ? 9 : 0, up = 17;
    if (w) { k.poly([a[0] - w, a[1] - up, a[0] + w, a[1] - up, b[0] + w, b[1] - up, b[0] - w, b[1] - up], shade(c[0], 0.3)); return; }
    k.poly([a[0], a[1], b[0], b[1], b[0], b[1] - up, a[0], a[1] - up], c[0]);
    k.stroke([a[0], a[1] - up * 0.58, b[0], b[1] - up * 0.58], c[1], 4);
    k.poly([a[0], a[1] - up, b[0], b[1] - up, b[0], b[1] - up - 7, a[0], a[1] - up - 7], shade(c[0], 0.45));
  }
  function drawTruss(k, x, y, dx, dy) {
    const sy = Y(x, y), ax = x - dx * 20, ay = sy - dy * 20 * TILT, bx = x + dx * 20, by = sy + dy * 20 * TILT, h = 34, c = "#a3492f";
    k.rect(x - 5, sy + 26, 10, 26, "#d8c6a4");
    k.poly([ax, ay, bx, by, bx, by - 6, ax, ay - 6], c);
    k.stroke([ax, ay - 6, ax, ay - h, bx, by - h, bx, by - 6], c, 2.6); k.stroke([ax, ay - 6, bx, by - h], c, 1.8); k.stroke([ax, ay - h, bx, by - 6], c, 1.8);
  }

  function ground(k, s, view) {
    const c = k.ctx, land = style.land;
    // the sky, and far hills on the horizon
    const sky = c.createLinearGradient(0, top, 0, Math.max(...[0, W / 2, W].map((x) => Y(x, 0))));
    sky.addColorStop(0, style.skyTop || "#bcd9e4"); sky.addColorStop(1, style.skyLow || "#fbeccb");
    c.fillStyle = sky; c.fillRect(-50, top - 50, W + 100, bottom - top + 100);
    if (style.far) for (const [n, col, rise] of style.far) {
      const r = random(n * 97); c.beginPath(); c.moveTo(-60, 200);
      for (let x = -60; x <= W + 160; x += W / 22) c.lineTo(x, Y(Math.min(W, Math.max(0, x)), 0) - rise * W * (0.35 + r() * 0.65));
      c.lineTo(W + 160, 200); c.closePath(); c.fillStyle = col; c.fill();
    }
    // the land, in strips from far to near, darker or lighter by its slope
    c.beginPath(); c.moveTo(-50, bottom + 50);
    for (let x = 0; x <= W; x += step / 2) { if (!x) c.lineTo(-50, Y(0, 0)); c.lineTo(x, Y(x, 0)); }
    c.lineTo(W + 50, Y(W, 0)); c.lineTo(W + 50, bottom + 50); c.closePath(); c.fillStyle = land; c.fill();
    k.stroke(Array.from({ length: nx * 2 - 1 }, (_, i) => [(i * step) / 2, Y((i * step) / 2, 0)]).flat(), shade(land, -0.35), 1);
    const g = Math.min(25, W / 200), tones = style.tones || [0.2, 0.13, 0.06, 0, -0.07, -0.14, -0.21, -0.28];
    for (let y = 0; y < H; y += g) for (let x = 0; x < W; ) {
      const v = toneAt(x, y);
      let to = x + g;
      while (to < W && toneAt(to, y) === v) to += g; // neighbours of one tone are one shape
      const x0 = Math.max(x, view.x0 - g), x1 = Math.min(to, view.x1 + g), at = Y((x0 + x1) / 2, y);
      x = to;
      if (v === -1 || x0 >= x1 || at < view.y0 - 400 || at > view.y1 + 400) continue;
      c.fillStyle = c.strokeStyle = shade(style.rock || land, tones[v]); c.lineWidth = 1.2; c.beginPath();
      const p = []; for (let u = x0; u < x1; u += g) p.push(u); p.push(x1);
      p.forEach((u, i) => c[i ? "lineTo" : "moveTo"](u, Y(u, y))); for (const u of p.reverse()) c.lineTo(u, Y(u, y + g));
      c.closePath(); c.fill(); c.stroke();
    }
    const r = random(5);
    for (let y = 20; y < H; y += 46) for (let x = 20; x < W; x += 46) { // cracks and boulders on the steep sides
      const px = x + r() * 40, py = y + r() * 40, z = heightAt(px, py), sl = Math.hypot(heightAt(px + 40, py) - z, heightAt(px, py + 40) - z) / 40, q = r();
      if (sl < 0.13 || q > sl * 3 || hidden(px, py) || is(px, py) === HOUSE || is(px, py) === WATER) continue;
      const sy = Y(px, py), u = 9 + q * 26, col = shade(style.rock || land, -0.42);
      if (q < 0.3) k.stroke([px - u, sy, px - u * 0.5, sy - u * 0.7, px + u * 0.3, sy - u * 0.8, px + u, sy - u * 0.1], col, 1);
      else k.stroke([px, sy - u, px + u * 0.2, sy - u * 0.3, px - u * 0.1, sy + u * 0.4], col, 0.9);
    }
  }
  const area = (c, rings, dy = 0) => { c.beginPath(); for (const ring of rings) { for (let i = 0; i < ring.length; i += 2) c[i ? "lineTo" : "moveTo"](ring[i], Y(ring[i], ring[i + 1]) + dy); c.closePath(); } };
  const lines = (c, list) => {
    c.beginPath();
    for (const l of list) {
      let pen = false;
      const go = (x, y) => { if (hidden(x, y)) { pen = false; return; } c[pen ? "lineTo" : "moveTo"](x, Y(x, y)); pen = true; };
      go(l[0], l[1]);
      for (let i = 2; i < l.length; i += 2) { const n = Math.max(1, Math.ceil(Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]) / 90)); for (let j = 1; j <= n; j++) go(l[i - 2] + ((l[i] - l[i - 2]) * j) / n, l[i - 1] + ((l[i + 1] - l[i - 1]) * j) / n); }
    }
  };
  function plan(k) {
    const c = k.ctx, water = style.water || "#7fb6cf", shore = style.shore || "#f3e3bd";
    c.lineJoin = c.lineCap = "round";
    for (const [list, col] of [[data.woods, style.wood || shade(style.land, -0.07)], [data.greens, style.green || "#bcc98a"]]) for (const a of list) { area(c, a); c.fillStyle = col; c.fill("evenodd"); }
    const wide = (list, w, col) => { lines(c, list); c.lineWidth = w; c.strokeStyle = col; c.stroke(); };
    wide(data.streams, 16, shade(water, -0.25)); wide(data.streams, 12, water);
    for (const a of data.water) { area(c, a); c.lineWidth = 16; c.strokeStyle = shore; c.stroke(); }
    for (const a of data.water) { // the bank throws a line of shade on the water
      area(c, a); c.fillStyle = water; c.fill("evenodd"); c.save(); c.clip("evenodd");
      area(c, a, 5); c.lineWidth = 12; c.strokeStyle = shade(water, -0.16); c.stroke(); c.restore();
      area(c, a); c.lineWidth = k.line * 1.2; c.strokeStyle = k.ink; c.stroke();
    }
    const r = random(9); c.beginPath();
    for (const [x, y] of wet) { if (r() > 0.05) continue; const sy = Y(x, y), u = 12 + r() * 16; c.moveTo(x - u, sy); c.quadraticCurveTo(x - u / 2, sy - 6, x, sy); c.quadraticCurveTo(x + u / 2, sy + 6, x + u, sy); }
    c.strokeStyle = shade(water, 0.45); c.lineWidth = 2.6; c.stroke();
    const road = style.road || "#f7ecd2", edge = shade(style.land, -0.3);
    wide(data.main, 27, edge); wide(data.through, 20, edge); wide(data.lanes, 12, shade(style.land, -0.18));
    wide(data.lanes, 9, road); wide(data.through, 16, road); wide(data.main, 23, road);
    wide(data.rail, 11, "#8b7763"); c.setLineDash([5, 9]); c.lineCap = "butt"; wide(data.rail, 16, "#6d5a49"); c.setLineDash([]); wide(data.rail, 5, "#e9dcc3");
  }
  function skyLife(k) {
    const r = random(seed + 21), n = style.kites ?? 0;
    for (let i = 0; i < n; i++) k.kite(W * (0.42 + r() * 0.55), top + W * 0.02 + r() * W * 0.06, 13 + r() * 8, ["#e4574c", "#f2b134", "#4f7ec0", "#6fae5a", "#e889a8"][i % 5]);
    for (let i = 0; i < 9; i++) k.bird(W * (0.4 + r() * 0.55), top + W * 0.015 + r() * W * 0.07, 16);
  }

  // The city's name in the sky, in English and in the language of its state, and a compass: some of these maps are turned.
  function title(k) {
    const c = k.ctx, u = W * 0.034, x = W * 0.025, y = top + W * 0.047;
    c.save(); c.textBaseline = "alphabetic"; c.lineJoin = "round";
    const word = (text, font, size, wx, wy, fill) => {
      c.font = `${font} ${size}px Georgia, "Noto Serif", "Noto Serif Devanagari", "Kohinoor Devanagari", "Nirmala UI", "Noto Sans", serif`;
      c.lineWidth = size * 0.16; c.strokeStyle = "#fff6e2"; c.strokeText(text, wx, wy); c.fillStyle = fill; c.fillText(text, wx, wy);
      return c.measureText(text).width;
    };
    const wide = word(data.en, "700", u * 1.15, x, y, style.title || "#8a3b22");
    const second = lang() === "hi" ? data.hi : secondName(data);
    if (second) word(second, "700", u * 0.8, x + wide + u * 0.5, y, k.ink);
    const cx0 = W * 0.965, cy0 = top + W * 0.032, r = W * 0.02;
    c.translate(cx0, cy0); k.oval(0, 0, r, r, "#fff6e2"); c.rotate((-data.up * Math.PI) / 180);
    for (let i = 0; i < 4; i++) { const l = r * (i ? 0.62 : 0.9); k.poly([0, -l, r * 0.17, -r * 0.17, 0, 0], i ? "#d8b985" : "#c8443c"); k.poly([0, -l, -r * 0.17, -r * 0.17, 0, 0], i ? "#fbeccb" : "#e4776c"); c.rotate(Math.PI / 2); }
    c.translate(0, -r * 1.02); c.rotate((data.up * Math.PI) / 180); c.textAlign = "center"; c.textBaseline = "middle"; word("N", "700", r * 0.62, 0, 0, k.ink);
    c.restore();
  }

  return {
    data, W, top, bottom, height: bottom - top, items, is, project: (x, y) => [x, Y(x, y)],
    /** Draws the part of the picture that starts at (x0, y0) metres, `scale` pixels to the metre. */
    draw(ctx, { x0, y0, scale, width, height }) {
      const k = createKit(ctx, { ink: style.ink || "#3b2a1e", line: Math.max(1.3, 0.62 / scale) }), view = { x0, y0, x1: x0 + width / scale, y1: y0 + height / scale };
      ctx.save(); ctx.scale(scale, scale); ctx.translate(-x0, -y0);
      ctx.beginPath(); ctx.rect(0, top, W, bottom - top); ctx.clip();
      ground(k, scale, view); plan(k); skyLife(k); title(k);
      ctx.lineJoin = "round";
      for (const it of items) if (it.sx + it.r > view.x0 && it.sx - it.r < view.x1 && it.sy + it.r > view.y0 && it.sy - it.r * 1.4 < view.y1) it.draw(k, scale);
      ctx.restore();
    },
  };
}

const LIFE = {
  auto: (k, x, y, s, v) => k.auto(x, y + 4, s, v < 0.5 ? "#f0c02c" : "#5f9a54"),
  taxi: (k, x, y, s) => k.auto(x, y + 4, s, "#f0c02c"),
  cab: (k, x, y, s) => k.cab(x, y + 4, s),
  tram: (k, x, y, s, v) => k.tram(x, y + 6, s, v < 0.5 ? "#e9dfca" : "#f2d27a"),
  bus: (k, x, y, s, v) => k.bus(x, y + 6, s, v < 0.5 ? "#c8443c" : "#3f7f8f"),
  camel: (k, x, y, s, v) => k.camel(x, y, s, v < 0.5 ? "#d29a58" : "#c08a4e"),
  cow: (k, x, y, s, v) => k.cow(x, y, s, v < 0.5 ? "#efe6d6" : "#b98c66"),
  elephant: (k, x, y, s) => k.elephant(x, y, s),
  people: (k, x, y, s, v) => ["#e4574c", "#f2b134", "#4f7ec0"].forEach((c, i) => k.turban(x + (i - 1) * s * 0.5, y + (i % 2) * s * 0.14, s, v < 0.5 ? c : "#f6efe0", v < 0.5 ? "#f6efe0" : c)),
  women: (k, x, y, s, v) => ["#d8433b", "#e889a8", "#f2b134", "#3fa7a0"].forEach((c, i) => k.person(x + (i - 1.5) * s * 0.45, y + (i % 2) * s * 0.14, s, v < 0.5 ? c : ["#4f7ec0", "#d8433b", "#6fae5a", "#e07b39"][i])),
  rowboat: (k, x, y, s, v) => k.boat(x, y, s, v < 0.5 ? "#a9683c" : "#4f7ec0", { people: 3 }),
  shikara: (k, x, y, s, v) => k.boat(x, y, s, "#7a4a2c", { roof: v < 0.5 ? "#e4574c" : "#f2b134" }),
  sail: (k, x, y, s, v) => k.boat(x, y, s, "#6b4630", { sail: v < 0.5 ? "#fbf3df" : "#e9a24a" }),
  ship: (k, x, y, s) => k.ship(x, y, s),
};
