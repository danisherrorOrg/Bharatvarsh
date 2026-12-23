// The outline map of the classroom pack, from the hexes of world.json. No DOM, so tests/test_explore_js.py runs it in Node.
const NAMED = 45; // a state of at least this many hexes has room for its name; a smaller one gets a number and a line in the key

/**
 * The states of India, or (`state`: an index into world.json states) the districts of one state, which are all numbered.
 * → {outline, borders (SVG paths, km), box [x, y, w, h], places: [{name, x, y, cells, number (null: named on the map)}],
 *    left (names of districts too small to have a hex)}
 */
export function outlineMap(w, state = null) {
  const g = w.grid, { states, counties, county } = w.raw;
  const owner = state == null ? w.raw.owner : w.raw.owner.map((o, i) => (o === state ? county[i] : -1)), names = state == null ? states : counties;
  let outline = "", borders = "";
  const box = [Infinity, Infinity, -Infinity, -Infinity], of = new Map();
  const at = (i, k) => `${(g.cx(i) + g.corners[k % 6][0]).toFixed(1)} ${(g.cy(i) + g.corners[k % 6][1]).toFixed(1)}`;
  owner.forEach((o, i) => {
    if (!(o >= 0)) return;
    of.has(o) ? of.get(o).push(i) : of.set(o, [i]);
    box[0] = Math.min(box[0], g.cx(i)); box[1] = Math.min(box[1], g.cy(i)); box[2] = Math.max(box[2], g.cx(i)); box[3] = Math.max(box[3], g.cy(i));
    for (let d = 0; d < 6; d++) {
      const n = g.neighbour(i, d), other = n < 0 ? -1 : owner[n];
      if (!(other >= 0)) outline += `M${at(i, d)}L${at(i, d + 1)}`;
      else if (other !== o && d < 3) borders += `M${at(i, d)}L${at(i, d + 1)}`; // each inner border once
    }
  });
  let number = 0;
  const places = [...of].map(([k, cells]) => {
    const mx = cells.reduce((s, i) => s + g.cx(i), 0) / cells.length, my = cells.reduce((s, i) => s + g.cy(i), 0) / cells.length;
    // The name goes where the state is widest: the hex the most steps from its border, of those the nearest to its middle.
    const depth = new Map();
    let edge = cells.filter((i) => [0, 1, 2, 3, 4, 5].some((d) => owner[g.neighbour(i, d)] !== k));
    for (let step = 0; edge.length; step++) {
      edge.forEach((i) => depth.set(i, step));
      edge = [...new Set(edge.flatMap((i) => [0, 1, 2, 3, 4, 5].map((d) => g.neighbour(i, d))))].filter((i) => owner[i] === k && !depth.has(i));
    }
    const far = (i) => Math.hypot(g.cx(i) - mx, g.cy(i) - my);
    const near = cells.reduce((a, b) => ((depth.get(b) - depth.get(a) || far(a) - far(b)) > 0 ? b : a));
    return { name: names[k].name, x: g.cx(near), y: g.cy(near), cells: cells.length };
  }).sort((a, b) => a.name.localeCompare(b.name)).map((p) => ({ ...p, number: state == null && p.cells >= NAMED ? null : ++number }));
  const pad = 2 * g.R;
  const left = state == null ? [] : counties.filter((c, k) => c.state === states[state].code && !of.has(k)).map((c) => c.name).sort();
  return { outline, borders, box: [box[0] - pad, box[1] - pad, box[2] - box[0] + 2 * pad, box[3] - box[1] + 2 * pad], places, left };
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
 * far enough; min: km of river that a page must show for it to be drawn; max: how many at most, the longest here. → {path (SVG), marks: [{name, x, y, number}]}, longest first.
 */
export function riverMap(rivers, inside, { taken = [], gap = 120, min = 60, max = Infinity } = {}) {
  const found = [];
  for (const r of rivers) {
    let km = 0, path = "";
    const points = [];
    for (const line of r.parts) {
      let last = null;
      line.forEach(([x, y], k) => {
        if (last && k < line.length - 1 && Math.hypot(x - last[0], y - last[1]) < 4) return; // km: finer than the paper shows
        const now = [x, y, inside(x, y)];
        if (now[2]) {
          path += `${last?.[2] ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
          if (last?.[2]) km += Math.hypot(x - last[0], y - last[1]);
          points.push([x, y]);
        }
        last = now;
      });
    }
    if (km >= min) found.push({ name: r.name, km, points, path });
  }
  const marks = [], shown = found.sort((a, b) => b.km - a.km).slice(0, max);
  for (const r of shown) {
    const others = [...taken, ...marks], n = r.points.length;
    // Far from the others first (as far as `gap`), then near the middle of its course.
    const worth = ([x, y], i) => Math.min(gap, ...others.map((o) => Math.hypot(o.x - x, o.y - y))) - gap * 0.2 * Math.abs(i / n - 0.5);
    const at = r.points.reduce((m, p, i) => { const v = worth(p, i); return v > m.v ? { v, p } : m; }, { v: -Infinity, p: null }).p;
    marks.push({ name: r.name, x: at[0], y: at[1], number: marks.length + 1 });
  }
  return { path: shown.map((r) => r.path).join(""), marks };
}
