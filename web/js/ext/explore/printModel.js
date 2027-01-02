// The outline map of the classroom pack, from the border lines of outlines.json. No DOM, so tests/test_explore_js.py runs it in Node.
const NAMED = 45; // a state of at least this many hexes has room for its name; a smaller one gets a number and a line in the key
export const MARK = 26; // the radius of a numbered circle, in units of the page's scale k

/** The lines of outlines.json as [{a, b, points: [[x, y], …]}] in map km; a and b: the districts on either side, b -1: the outside. */
export function readLines(file) {
  return file.lines.map(([a, b, flat]) => {
    const points = [];
    for (let i = 0, x = 0, y = 0; i < flat.length; i += 2) points.push([(x += flat[i]) * file.unit_km, (y += flat[i + 1]) * file.unit_km]);
    return { a, b, points };
  });
}

/**
 * The states of India, or (`state`: an index into world.json states) the districts of one state, which are all numbered.
 * → {outline, borders (SVG paths, km), box [x, y, w, h], k (the size of the marks: 1 for India), inside(x, y, near) → bool,
 *    places: [{name, x, y, room (km to the nearest border), at: [x, y] (the place itself, when its number had to move aside), number (null: named on the map)}]}
 */
export function outlineMap(w, file, state = null) {
  const { states, counties, owner } = w.raw, code = state == null ? null : states[state].code;
  const stateOf = (k) => (k < 0 ? null : counties[k].state), here = (k) => k >= 0 && (code == null || stateOf(k) === code);
  let borders = "", outline = "";
  const edge = [], box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { a, b, points } of file.read ??= readLines(file)) {
    if (!here(a) && !here(b)) continue;
    const path = `M${points.map(([x, y]) => `${+x.toFixed(2)} ${+y.toFixed(2)}`).join("L")}`;
    if (here(a) !== here(b)) {
      outline += path;
      edge.push(points);
      for (const [x, y] of points) { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
    } else if (code != null || stateOf(a) !== stateOf(b)) borders += path;
  }
  const size = Math.max(box[2] - box[0], box[3] - box[1]), k = code == null ? 1 : Math.min(0.56, size / 1800), pad = (code == null ? 32 : 40) * k;
  const cells = states.map(() => 0);
  for (const o of owner) if (o >= 0) cells[o]++;
  let number = 0;
  const places = (code == null ? states.map((s, i) => [s.name, file.states[i], cells[i]]) : counties.flatMap((c, i) => (c.state === code ? [[c.name, file.districts[i], 0]] : [])))
    .map(([name, [x, y, room], n]) => ({ name, x, y, room, cells: n })).sort((a, b) => a.name.localeCompare(b.name))
    .map((p) => ({ ...p, number: code == null && p.cells >= NAMED ? null : ++number }));
  spread(places.filter((p) => p.number != null), 2.15 * MARK * k);
  for (const p of places) { box[0] = Math.min(box[0], p.x); box[1] = Math.min(box[1], p.y); box[2] = Math.max(box[2], p.x); box[3] = Math.max(box[3], p.y); }
  return { outline, borders, k, places, inside: insideOf(edge), box: [box[0] - pad, box[1] - pad, box[2] - box[0] + 2 * pad, box[3] - box[1] + 2 * pad] };
}

/** Moves marks that lie closer together than `gap` apart, each as little as it can; one that moved keeps its place in `at`. */
function spread(marks, gap) {
  const from = marks.map((p) => [p.x, p.y]);
  for (let step = 0, moved = true; moved && step < 300; step++) {
    moved = false;
    marks.forEach((p, i) => {
      for (const q of marks.slice(i + 1)) {
        const dx = q.x - p.x || 1e-6, dy = q.y - p.y, d = Math.hypot(dx, dy);
        if (d >= gap * 0.999) continue;
        const by = (gap - d) / 2 / d;
        p.x -= dx * by; p.y -= dy * by; q.x += dx * by; q.y += dy * by;
        moved = true;
      }
    });
  }
  marks.forEach((p, i) => { if (Math.hypot(p.x - from[i][0], p.y - from[i][1]) > gap * 0.3) p.at = from[i]; });
}

/** Whether a point lies in the area the lines enclose, or no more than about `near` km outside: a river is often the border itself. */
function insideOf(lines) {
  const BAND = 10, bands = new Map(); // km: the edges by the bands of y they cross
  for (const l of lines) for (let i = 1; i < l.length; i++) {
    const e = [...l[i - 1], ...l[i]];
    for (let b = Math.floor(Math.min(e[1], e[3]) / BAND); b <= Math.floor(Math.max(e[1], e[3]) / BAND); b++) bands.has(b) ? bands.get(b).push(e) : bands.set(b, [e]);
  }
  const holds = (x, y) => {
    let n = false;
    for (const [x0, y0, x1, y1] of bands.get(Math.floor(y / BAND)) ?? []) if ((y0 > y) !== (y1 > y) && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0) n = !n;
    return n;
  };
  return (x, y, near = 0) => holds(x, y) || (near > 0 && (holds(x - near, y) || holds(x + near, y) || holds(x, y - near) || holds(x, y + near)));
}

/** The states that can be printed on a page of their own: two districts on the map, or more. [index into world.json states] */
export function printable(w) {
  const { owner, county, states } = w.raw, seen = states.map(() => new Set());
  owner.forEach((o, i) => { if (o >= 0 && county[i] >= 0) seen[o].add(county[i]); });
  return states.map((_, k) => k).filter((k) => seen[k].size > 1);
}

/**
 * The stretches of long rivers inside the page's land, and where each river's number stands: on its line, away from the other
 * numbers and names. rivers: [{name, parts}] (quizModel.js bigRivers); inside(x, y) → bool; taken: [{x, y}]; gap: km that count as
 * far enough; min: km of river that a page must show for it to be drawn; max: how many at most, the longest here; step: km, finer than the paper shows; first: names that
 * come before all others, however short. → {path (SVG), marks: [{name, x, y, number}]}, longest first.
 */
export function riverMap(rivers, inside, { taken = [], gap = 120, min = 60, max = Infinity, step = 4, first = [] } = {}) {
  const found = [];
  for (const r of rivers) {
    let km = 0, path = "";
    const points = [];
    for (const line of r.parts) {
      let last = null;
      line.forEach(([x, y], k) => {
        if (last && k < line.length - 1 && Math.hypot(x - last[0], y - last[1]) < step) return;
        const now = [x, y, inside(x, y)];
        if (now[2]) {
          path += `${last?.[2] ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
          if (last?.[2]) km += Math.hypot(x - last[0], y - last[1]);
          points.push([x, y]);
        }
        last = now;
      });
    }
    if (km >= min || (km > 0 && first.includes(r.name))) found.push({ name: r.name, km, points, path });
  }
  const marks = [], shown = found.sort((a, b) => first.includes(b.name) - first.includes(a.name) || b.km - a.km).slice(0, max);
  for (const r of shown) {
    const others = [...taken, ...marks], n = r.points.length;
    // Far from the others first (as far as `gap`), then near the middle of its course.
    const worth = ([x, y], i) => Math.min(gap, ...others.map((o) => Math.hypot(o.x - x, o.y - y))) - gap * 0.2 * Math.abs(i / n - 0.5);
    const at = r.points.reduce((m, p, i) => { const v = worth(p, i); return v > m.v ? { v, p } : m; }, { v: -Infinity, p: null }).p;
    marks.push({ name: r.name, x: at[0], y: at[1], number: marks.length + 1 });
  }
  return { path: shown.map((r) => r.path).join(""), marks };
}
