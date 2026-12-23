// The outline map of the classroom pack, from the hexes of world.json. No DOM, so tests/test_explore_js.py runs it in Node.
const NAMED = 45; // a state of at least this many hexes has room for its name; a smaller one gets a number and a line in the key

/** {outline, borders (SVG paths, km), box [x, y, w, h], places: [{name, x, y, cells, number (null: named on the map)}]} */
export function outlineMap(w) {
  const { owner, states } = w.raw, g = w.grid;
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
    return { name: states[k].name, x: g.cx(near), y: g.cy(near), cells: cells.length };
  }).sort((a, b) => a.name.localeCompare(b.name)).map((p) => ({ ...p, number: p.cells >= NAMED ? null : ++number }));
  const pad = 2 * g.R;
  return { outline, borders, box: [box[0] - pad, box[1] - pad, box[2] - box[0] + 2 * pad, box[3] - box[1] + 2 * pad], places };
}
