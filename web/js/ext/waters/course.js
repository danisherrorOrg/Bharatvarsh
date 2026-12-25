// The way of a boat down a river: the pieces of its line joined into one course that runs downstream, cut to the part in India, and the
// cities it passes. No drawing and no DOM, so tests/test_river_sail_js.py runs it in Node.
//
//   courseOf(river, inIndia) → {pts: [x0, y0, …] (map km), cum: [km from the start, per point], length} or null
//   stopsAlong(course, cities) → [{city, at (km from the start), off (km from the line)}], in the order the boat meets them
//   chooseStops(course, cities, towns) → the same with `town`: true on the towns, which fill the stretches without a city, and `also`: [smaller places at the same bend]
//   pointAt(course, km) → [x, y, dx, dy]: the place, and the direction there (a unit vector)
const JOIN_KM = 60; // two pieces of one river this near each other are one course: the line is broken at reservoirs and where names change
const TOUCH_KM = 8; // … and these simply go on: they come first, so that no jump leaves out a piece between
export const MIN_KM = 60; // a shorter course is no journey

/** The nearest point of a line to (x, y): [index of the point, km]. */
function nearestVertex(p, x, y) {
  let best = 0, bestD = Infinity;
  for (let k = 0; k < p.length; k += 2) {
    const d = Math.hypot(p[k] - x, p[k + 1] - y);
    if (d < bestD) { bestD = d; best = k / 2; }
  }
  return [best, bestD];
}
function lengthOf(p, from = 0, to = p.length / 2 - 1) {
  let n = 0;
  for (let i = from + 1; i <= to; i++) n += Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]);
  return n;
}

/** The pieces (each runs downstream) as one line: from the longest one, on and back by whichever near piece leads farthest. */
export function joinParts(parts) {
  if (!parts.length) return [];
  const left = new Set(parts);
  const take = (p) => (left.delete(p), p);
  let line = take(parts.reduce((a, b) => (lengthOf(b) > lengthOf(a) ? b : a))).slice();
  for (const down of [true, false]) {
    for (;;) {
      const x = down ? line.at(-2) : line[0], y = down ? line.at(-1) : line[1];
      let best = null;
      for (const p of left) {
        const [i, gap] = nearestVertex(p, x, y), more = (down ? lengthOf(p, i) : lengthOf(p, 0, i)) - gap, touches = gap <= TOUCH_KM;
        if (gap > JOIN_KM || more <= 0) continue;
        if (!best || (touches !== best.touches ? touches : more > best.more)) best = { p, i, more, touches };
      }
      if (!best) break;
      const { p, i } = best;
      take(p);
      line = down ? line.concat(p.slice(i * 2)) : p.slice(0, i * 2 + 2).concat(line);
    }
  }
  return line;
}

/** river: as ext/waters/model.js riverById() gives it. inIndia(x, y) → bool. */
export function courseOf(river, inIndia = () => true) {
  let line = joinParts(river.parts);
  // An arm with a name of its own (the Hooghly of the Ganga) is the way to the sea inside India: the boat turns into it where it leaves the river.
  if (river.arm?.length) {
    const arm = joinParts(river.arm), [i, gap] = nearestVertex(line, arm[0], arm[1]);
    if (gap <= JOIN_KM) line = line.slice(0, i * 2 + 2).concat(arm);
  }
  let a = 0, b = line.length / 2 - 1;
  while (a < b && !inIndia(line[a * 2], line[a * 2 + 1])) a++;
  while (b > a && !inIndia(line[b * 2], line[b * 2 + 1])) b--;
  const pts = [], cum = [];
  let km = 0;
  for (let i = a; i <= b; i++) {
    const x = line[i * 2], y = line[i * 2 + 1], n = pts.length;
    const d = n ? Math.hypot(x - pts[n - 2], y - pts[n - 1]) : 0;
    if (n && d < 1e-6) continue;
    km += d;
    pts.push(x, y);
    cum.push(km);
  }
  return km >= MIN_KM ? { pts, cum, length: km } : null;
}

/** The last point of the course at or before `km`. */
function before(cum, km) {
  let lo = 0, hi = cum.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (cum[m] <= km) lo = m; else hi = m - 1;
  }
  return lo;
}
export function pointAt({ pts, cum, length }, km) {
  km = Math.max(0, Math.min(length, km));
  const i = Math.min(before(cum, km), cum.length - 2), d = cum[i + 1] - cum[i], t = (km - cum[i]) / d;
  const x = pts[i * 2], y = pts[i * 2 + 1], ux = pts[i * 2 + 2] - x, uy = pts[i * 2 + 3] - y;
  return [x + ux * t, y + uy * t, ux / d, uy / d];
}
/** The points of the course from one km to another, for drawing: [[x, y], …]. */
export function stretch(course, from, to) {
  if (to <= from) return [];
  const out = [pointAt(course, from).slice(0, 2)];
  for (let i = before(course.cum, from) + 1; i < course.cum.length && course.cum[i] < to; i++) out.push([course.pts[i * 2], course.pts[i * 2 + 1]]);
  out.push(pointAt(course, to).slice(0, 2));
  return out;
}

/** How far from its middle a city still reaches the river, km: a great city is wide, a small one is not. */
const cityReach = (population) => Math.min(14, 5 + Math.sqrt((population || 0) / 1e6) * 3);
export function stopsAlong(course, cities, reachOf = cityReach) {
  const { pts, cum } = course, out = [];
  for (const city of cities) {
    const reach = reachOf(city.population);
    let off = Infinity, at = 0;
    for (let i = 0; i + 1 < cum.length; i++) {
      const x = pts[i * 2], y = pts[i * 2 + 1], ux = pts[i * 2 + 2] - x, uy = pts[i * 2 + 3] - y, q = ux * ux + uy * uy;
      const t = Math.max(0, Math.min(1, ((city.x - x) * ux + (city.y - y) * uy) / q)), d = Math.hypot(x + ux * t - city.x, y + uy * t - city.y);
      if (d < off) { off = d; at = cum[i] + t * (cum[i + 1] - cum[i]); }
    }
    if (off <= reach) out.push({ city, at, off });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Where the boat stops: every city, and between them the bigger towns, so that no long stretch is without a name. */
export function chooseStops(course, cities, towns = []) {
  const near = Math.min(14, 2 + course.length / 60), stops = [];
  const bySize = (a, b) => (b.city.population || 0) - (a.city.population || 0);
  for (const s of stopsAlong(course, cities).sort(bySize)) {
    const by = stops.find((o) => Math.abs(o.at - s.at) < near);
    by ? by.also.push(s.city) : stops.push({ ...s, town: false, also: [] });
  }
  const apart = Math.max(18, Math.min(90, course.length / 12));
  const by = stopsAlong(course, towns, () => 9).sort(bySize);
  // A town is small: it counts where the river runs right by it, and a little farther off only where nothing else is for a long way (Leh).
  for (const [off, room] of [[4, apart], [9, 150]]) {
    for (const s of by) if (s.off <= off && stops.every((o) => Math.abs(o.at - s.at) >= room)) stops.push({ ...s, town: true, also: [] });
  }
  return stops.sort((a, b) => a.at - b.at);
}
