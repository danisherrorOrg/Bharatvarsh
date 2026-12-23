// The quiz's questions and how an answer is judged. No DOM, so tests/test_explore_js.py runs it in Node.
import { decodeLine } from "../waters/model.js";

const CITY_KM = 75; // a click this near a city finds it
const RIVER_KM = 45; // … and this near any stretch of a river
const MIN_CELLS = 3; // a state or district of fewer hexes is too small to click fairly

function shuffled(list, rnd) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** The file of web/data a kind's places are in (the others are in world.json and cities.json). */
export const NEEDS = { rivers: "waters", parks: "nature", ports: "infrastructure", steel: "resources" };
const RIVER_MIN = 500, PARK_MIN = 150; // km, km²: the names a class would know

/** [{name, x, y} or {name, points}] of a kind that has a file of its own. */
function placesOf(kind, file) {
  if (kind === "ports") return file.ports.map((p) => ({ name: p.name, x: p.x, y: p.y }));
  if (kind === "steel") return file.items.filter((r) => r.type === "steel").map((r) => ({ name: r.name, x: r.x, y: r.y }));
  if (kind === "parks") {
    const at = Object.fromEntries(file.area_columns.map((c, i) => [c, i]));
    return file.areas.filter((a) => a[at.kind] === "national_park" && a[at.area_km2] >= PARK_MIN).map((a) => ({ name: a[at.name], x: a[at.x], y: a[at.y] }));
  }
  return bigRivers(file).map(({ name, parts }) => ({ name, points: parts.flat() }));
}

const JOIN_KM = 70; // the pieces of one river are at most a long reservoir apart; a namesake is much farther away
/** The long rivers: [{name, parts: [[[x, y], …], …]}]. Small rivers elsewhere that share a name (four Kaveris in Gujarat) are not part of it. */
export function bigRivers(file) {
  const named = new Map();
  for (const r of file.rivers) if (r.name) named.has(r.name) ? named.get(r.name).push(r) : named.set(r.name, [r]);
  const lines = (r) => r.parts.map((a) => { const p = decodeLine(a, file.unit), out = []; for (let i = 0; i < p.length; i += 2) out.push([p[i], p[i + 1]]); return out; });
  return [...named].filter(([, l]) => l.some((r) => r.length_km >= RIVER_MIN)).map(([name, l]) => {
    const [main, ...rest] = [...l].sort((a, b) => (b.length_km || 0) - (a.length_km || 0)).map(lines);
    const parts = [...main];
    const thin = (list) => list.flatMap((p) => p.filter((_, i) => i % 4 === 0 || i === p.length - 1));
    for (let left = rest, before = -1; left.length !== before;) {
      before = left.length;
      const have = thin(parts);
      left = left.filter((r) => {
        const near = thin(r).some(([x, y]) => have.some(([a, b]) => Math.hypot(a - x, b - y) <= JOIN_KM));
        if (near) parts.push(...r);
        return !near;
      });
    }
    return { name, parts };
  });
}

/** n different questions of a kind: [{kind, name, cells, state (the state a district is asked in, or null)}]. `file`: the data NEEDS names. */
export function questions(w, cities, kind, n, rnd = Math.random, file = null) {
  const { owner, county, counties, states } = w.raw;
  if (NEEDS[kind]) {
    return shuffled(placesOf(kind, file), rnd).map((p) => {
      const cells = [...new Set((p.points || [[p.x, p.y]]).map(([x, y]) => w.grid.cellAt(x, y)))].filter((c) => c >= 0 && (!p.points || owner[c] >= 0));
      return { kind, name: p.name, cells, cell: cells[0], state: null };
    }).filter((q) => q.cells.length).slice(0, n);
  }
  if (kind === "cities") {
    return shuffled(cities.slice(0, 60), rnd).slice(0, n).map((c) => ({ kind, name: c.name, cells: c.footprint?.length ? c.footprint : [c.cell], cell: c.cell, state: null }));
  }
  const cells = new Map(), of = kind === "states" ? owner : county;
  of.forEach((k, i) => { if (k >= 0 && owner[i] >= 0) cells.has(k) ? cells.get(k).push(i) : cells.set(k, [i]); });
  const all = [...cells].filter(([, c]) => c.length >= MIN_CELLS).map(([k, c]) => {
    if (kind === "states") return { kind, key: k, name: states[k].name, cells: c, state: null };
    return { kind, key: k, name: counties[k].name, cells: c, state: states.findIndex((s) => s.code === counties[k].state) };
  }).filter((q) => !/no district data/.test(q.name));
  return shuffled(all, rnd).slice(0, n);
}

/** A random() that gives the same numbers for the same text (mulberry32 on a hash of it). */
export function seeded(text) {
  let a = 2166136261;
  for (const c of text) a = Math.imul(a ^ c.codePointAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** The questions of a day ("2026-12-23"): four states, four cities and two districts, the same for everybody. */
export function dailyQuestions(w, cities, n, day) {
  const rnd = seeded(day), d = Math.round(n / 5), c = Math.floor((n - d) / 2);
  return [...questions(w, cities, "states", n - d - c, rnd), ...questions(w, cities, "cities", c, rnd), ...questions(w, cities, "districts", d, rnd)];
}

/** A click on hex `cell`: {ok, km (to the place's nearest hex, null: not on Indian land), clicked (the name of what was hit)}. */
export function judge(w, q, cell) {
  const { owner, county, counties, states } = w.raw, g = w.grid;
  if (!(cell >= 0)) return { ok: false, km: null, clicked: null };
  const km = Math.min(...(q.kind === "cities" ? [q.cell] : q.cells).map((c) => Math.hypot(g.cx(c) - g.cx(cell), g.cy(c) - g.cy(cell))));
  const near = q.kind === "rivers" ? RIVER_KM : CITY_KM;
  // A harbour is on the coast: a click on the sea beside it is right, too.
  if (!(owner[cell] >= 0)) return NEEDS[q.kind] && km <= near ? { ok: true, km, clicked: null } : { ok: false, km: null, clicked: null };
  const state = states[owner[cell]].name, district = counties[county[cell]]?.name;
  if (q.kind === "cities" || NEEDS[q.kind]) return { ok: km <= near, km, clicked: district ? `${district}, ${state}` : state };
  const hit = q.kind === "states" ? owner[cell] === q.key : county[cell] === q.key;
  return { ok: hit, km: hit ? 0 : km, clicked: q.kind === "states" ? state : district || state };
}
