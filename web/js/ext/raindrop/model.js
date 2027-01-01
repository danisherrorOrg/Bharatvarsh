// Where a drop of rain goes: over the ground to the nearest river below, and from river to river to the sea, the border, a lake without an
// outflow or the sand. Decodes raindrop.json (docs/DATA_CONTRACTS.md) against the rivers of waters.json. No drawing and no DOM, so
// tests/test_raindrop_js.py runs it in Node.
//
//   createRain(data, rivers) → {drop(x, y)}       rivers: ext/waters/model.js createWaters().rivers, in the order of the file
//   drop(x, y) → null outside India, else
//     {course: {pts, cum, length} (as ext/waters/course.js), wet: km at which it meets a river (= length: it never does),
//      legs: [{name (null: no name on the map), from, to, onward: the river before goes on under this name}] the rivers, in km of the course; end: {kind, name}; arm: it turned into the arm of a river}
//     end.kind: sea, lake, rann, sand, out (name: the country's letters), dry (the map does not know the way on)
//   stopsOf(journey, cities, chosen) → the stops of the boat: where one river joins the next, and the greatest cities
const STEP = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
const ABROAD = { P: "PK", C: "CN", N: "NP", T: "BT", B: "BD", M: "MM" };
const STOP = { l: "lake", k: "rann", d: "sand" };
const SEA = { s: "Bay of Bengal", a: "Arabian Sea", g: "Gulf of Mannar", i: "Andaman Sea" };
const SHORT_KM = 120; // a name that the line has for so short a way, and then the old one again, is another name for the same river
// Spellings of one river in OpenStreetMap that nameKey() does not bring together.
const SAME = { Seonath: "Shivnath", Swarnrekha: "Subarnarekha", Swarnarekha: "Subarnarekha", Mahakali: "Sharda", Penner: "Penna", Pinakini: "Penna", Naag: "Nag", Khan: "Kanh", Thamirabharani: "Thamirabarani" };
/** What is left of a name when spellings differ: Sutluj and Sutlej, Pranahita and Pranhita. */
const nameKey = (n) => { const k = n.toLowerCase().replace(/[aeiouyh\s]/g, "").replace(/(.)\1/g, "$1"); return k.length >= 3 ? k : n; };
// Below the mouth of the Kishanganga OpenStreetMap's line has that name; the river there is the Jhelum. https://en.wikipedia.org/wiki/Jhelum_River
const AFTER = { Jhelum: { Kishanganga: "Jhelum" } };
const sameRiver = (a, b) => a === b || (a != null && b != null && (nameKey(SAME[a] || a) === nameKey(SAME[b] || b)));

/** The corners of a way over squares cut off, twice: water does not turn by 45 degrees. */
export function smooth(pts) {
  for (let n = 0; n < 2 && pts.length > 2; n++) {
    const out = [pts[0]];
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      if (i) out.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25]);
      if (i + 2 < pts.length) out.push([ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
    }
    out.push(pts.at(-1));
    pts = out;
  }
  return pts;
}

/** One river under two names, or through a stretch without one, is one leg: [{name, from, to}] with such pieces taken in. */
export function tidyLegs(legs) {
  let out = legs.filter((l) => l.to > l.from);
  const join = () => { out = out.reduce((a, l) => { const p = a.at(-1); p && sameRiver(p.name, l.name) ? ((p.name = l.to - l.from > p.to - p.from ? l.name : p.name), (p.to = l.to)) : a.push({ ...l }); return a; }, []); };
  join();
  for (let i = 1; i + 1 < out.length; i++) {
    const [a, b, c] = [out[i - 1], out[i], out[i + 1]];
    if (a.name && sameRiver(a.name, c.name) && (!b.name || b.to - b.from < SHORT_KM)) { a.to = c.to; out.splice(i, 2); i = Math.max(0, i - 2); }
  }
  // Names of a few km between two others are the mouth of one or an arm of the other: the next river takes them.
  for (let i = out.length - 2; i > 0; i--) if (out[i].to - out[i].from < 2) { out[i + 1].from = out[i].from; out.splice(i, 1); }
  join();
  return out;
}

export function createRain(data, rivers) {
  const { step_km: step, unit } = data, rows = [];
  let n = 0;
  for (const runs of data.india) { // [first cell, how many, its place in `flow`]
    const row = [];
    for (let k = 0; k < runs.length; k += 2) { row.push([runs[k], runs[k + 1], n]); n += runs[k + 1]; }
    rows.push(row);
  }
  const at = (j, i) => { for (const [a, k, from] of rows[i] || []) if (j >= a && j < a + k) return data.flow[from + j - a]; return null; };
  const within = (x, y) => at(Math.floor(x / step), Math.floor(y / step)) != null;
  const parts = rivers.flatMap((r) => r.parts.map((pts) => ({ name: r.name, pts })));
  const arms = new Map(data.arms.map(([q, v, p, u]) => [q, { v, to: [p, u] }]));

  /** The nearest river line within `pad` km: {q: its part, v: the next point downstream, x, y} or null. */
  function nearest(x, y, pad) {
    let best = null, bestD = pad;
    parts.forEach(({ pts }, q) => {
      if (!data.joins[q]) return;
      for (let k = 0; k + 3 < pts.length; k += 2) {
        const ax = pts[k], ay = pts[k + 1], bx = pts[k + 2], by = pts[k + 3];
        if (Math.min(ax, bx) > x + bestD || Math.max(ax, bx) < x - bestD || Math.min(ay, by) > y + bestD || Math.max(ay, by) < y - bestD) continue;
        const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
        const px = ax + t * dx, py = ay + t * dy, d = Math.hypot(px - x, py - y);
        if (d < bestD) { bestD = d; best = { q, v: k / 2 + 1, x: px, y: py }; }
      }
    });
    return best;
  }

  function drop(x, y) {
    let j = Math.floor(x / step), i = Math.floor(y / step), c = at(j, i);
    if (c == null) return null;
    let ground = [[x, y]], end = null;
    for (let k = 0; c in STEP && k < 4000; k++) {
      j += STEP[c][0]; i += STEP[c][1];
      c = at(j, i);
      ground.push([(j + 0.5) * step, (i + 0.5) * step]);
    }
    const river = c === "r" ? nearest(...ground.at(-1), step * 2) : null;
    if (!river) end = { kind: SEA[c] ? "sea" : ABROAD[c] ? "out" : STOP[c] || "dry", name: SEA[c] || ABROAD[c] || null };
    else { if (ground.length > 1) ground.pop(); ground.push([river.x, river.y]); } // from the square before straight to the bank
    ground = smooth(ground);

    const pts = [], cum = [];
    let km = 0;
    const add = (px, py) => {
      const m = pts.length, d = m ? Math.hypot(px - pts[m - 2], py - pts[m - 1]) : 0;
      if (m && d < 1e-6) return;
      km += d;
      pts.push(px, py);
      cum.push(km);
    };
    for (const p of ground) add(...p);
    const wet = km, legs = [];
    let arm = false;
    for (let to = river && [river.q, river.v], seen = new Set(); to && !seen.has(to[0]);) {
      const [q, v] = to, { name, pts: line } = parts[q], from = km, turn = arms.get(q), join = data.joins[q];
      seen.add(q);
      const aside = turn && v <= turn.v, last = aside ? turn.v : line.length / 2 - 1;
      for (let k = v; k <= last; k++) add(line[k * 2], line[k * 2 + 1]);
      if (aside) { arm = true; to = turn.to; } else if (join[0] < 0) {
        const [kind, more] = data.ends[-1 - join[0]].split(":");
        end = { kind, name: more || null };
        to = null;
      } else to = join;
      const gap = aside ? null : join.find(Array.isArray);
      for (let k = 0; gap && k < gap.length; k += 2) add(gap[k] * unit, gap[k + 1] * unit);
      // Entered where its line begins, and no other piece of the same river ends there: not a mouth, the river before goes on under this name.
      const onward = v === 0 && !parts.some((p, k) => k !== q && p.name === name && Math.hypot(p.pts.at(-2) - line[0], p.pts.at(-1) - line[1]) < 1);
      legs.push({ name: AFTER[legs.at(-1)?.name]?.[name] || name, from, to: km, onward });
    }
    end ??= { kind: "dry", name: null };
    // Abroad the journey is over: cut where it leaves India for good.
    if (end.kind === "out") {
      let m = cum.length - 1;
      while (m > 1 && !within(pts[m * 2], pts[m * 2 + 1])) m--;
      pts.length = (m + 1) * 2; cum.length = m + 1;
      km = cum[m];
    }
    if (cum.length < 2) { pts.push(pts[0] + 0.01, pts[1]); cum.push(km += 0.01); }
    return { course: { pts, cum, length: km }, wet: river ? Math.min(wet, km) : km, legs: tidyLegs(legs.map((l) => ({ ...l, to: Math.min(l.to, km) }))), end, arm };
  }
  return { drop };
}

/** chosen: chooseStops() of the course (ext/waters/course.js). Every join of two named rivers, and of the cities the greatest eight; the two near each other are one stop. */
export function stopsOf({ legs, wet, course }, chosen, pointAt, cities = 8) {
  const joins = [];
  legs.forEach((l, i) => {
    const before = legs.slice(0, i).findLast((b) => b.name);
    if (i && l.name && before && l.from > 3) joins.push({ into: l.name, from: before.name, at: l.from, onward: l.onward });
  });
  const near = Math.min(12, 2 + course.length / 100);
  const stops = joins.map((a) => { const [x, y] = pointAt(course, a.at); return { ...a, city: { x, y }, off: 0, town: false, also: [], join: true }; });
  const big = chosen.filter((s) => !s.town && s.at >= wet).sort((a, b) => b.city.population - a.city.population).slice(0, cities);
  for (const s of big) {
    const by = stops.filter((o) => o.join && !o.place).find((o) => Math.abs(o.at - s.at) < near);
    by ? (by.place = s.city) : stops.push(s);
  }
  return stops.sort((a, b) => a.at - b.at);
}
