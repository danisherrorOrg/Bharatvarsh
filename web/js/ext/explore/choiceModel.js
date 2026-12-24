// The quiz's questions with answers to choose from ("Which state is outlined?", "Which is higher?", "Which animal am I?"), a round
// of any kind, and the places missed before as questions again. No DOM, so tests/test_explore_js.py runs it in Node.
import { bigRivers, dailyQuestions, NEEDS, questions, shuffled } from "./quizModel.js";
import { FACTS } from "./animalFacts.js";

/** What a kind of question is made of: base: the places (quizModel.js), or the figure two of them are compared by. */
export const CHOICES = {
  name_states: { type: "name", base: "states" }, name_districts: { type: "name", base: "districts" }, name_rivers: { type: "name", base: "rivers" },
  // gap: two values nearer to each other than this share are not asked: a survey or a year more could turn them round.
  people_states: { type: "more", of: "states", gap: 0.1 }, literacy_states: { type: "more", of: "states", gap: 0.03 }, area_states: { type: "more", of: "states", gap: 0.1 },
  higher_peaks: { type: "more", of: "peaks", gap: 0.03 }, longer_rivers: { type: "more", of: "rivers", gap: 0.05 },
  whoami: { type: "animal" },
};
const FIND = ["states", "cities", "districts", "rivers", "peaks", "passes", "parks", "ports", "steel", "minerals", "animals"];
/** The kinds the study log knows of the quiz: the easy rivers are rivers, the districts of one state are districts. */
export const logKind = (kind) => kind.split(":")[0].replace(/_easy$/, "");
export const LOGGED = [...FIND, ...Object.keys(CHOICES)];
/** The files of web/data that a kind needs beside world.json, cities.json and states.json. */
export function filesFor(kind) {
  const c = CHOICES[kind];
  if (!c) return NEEDS[kind] ? [NEEDS[kind]] : [];
  if (kind === "area_states") return ["counties"];
  if (kind === "whoami") return ["nature"];
  const of = c.base || c.of;
  return NEEDS[of] ? [NEEDS[of]] : [];
}

const mid = (w, q) => [w.grid.cx, w.grid.cy].map((f) => q.cells.reduce((s, c) => s + f.call(w.grid, c), 0) / q.cells.length);
/** How far apart two places are: their middles, and for rivers (long, and of any shape) their nearest points. */
function apart(w, a, b) {
  if (!a.lines) return Math.hypot(mid(w, a)[0] - mid(w, b)[0], mid(w, a)[1] - mid(w, b)[1]);
  const thin = (q) => q.lines.flatMap((l) => l.filter((_, i) => i % 10 === 0));
  const pb = thin(b);
  return Math.min(...thin(a).map(([x, y]) => Math.min(...pb.map(([u, v]) => Math.hypot(x - u, y - v)))));
}
/** A question with three neighbours of the place as wrong answers, from the five nearest (a district's own state first). */
function named(w, kind, q, all, rnd) {
  const names = new Set([q.name]), rest = [];
  const others = all.filter((x) => x !== q).map((x) => [apart(w, q, x) + (q.state !== x.state ? 1e4 : 0), x]).sort((a, b) => a[0] - b[0]);
  for (const [, x] of others) if (!names.has(x.name)) { names.add(x.name); rest.push(x); if (rest.length === 5) break; }
  const options = shuffled([q, ...shuffled(rest, rnd).slice(0, 3)], rnd);
  return { ...q, kind, type: "name", options, right: options.indexOf(q) };
}

/** What "Which is more?" compares: [{…the place's question, value}]. env: as for round(). */
export function measured(kind, { w, cities, states, files }) {
  const of = CHOICES[kind].of;
  if (of === "states") {
    const area = new Map();
    if (kind === "area_states") {
      const f = files.counties, at = (k) => f.columns.indexOf(k);
      for (const r of f.rows) if (r[at("land_km2")] != null) area.set(r[at("state")], (area.get(r[at("state")]) || 0) + r[at("land_km2")]);
    }
    const value = (s) => (kind === "people_states" ? s.population : kind === "literacy_states" ? s.literacy : area.get(s.abbr)) ?? null;
    const by = new Map(states.map((s) => [s.code, s]));
    return questions(w, cities, "states", 1e4).map((q) => ({ ...q, value: by.has(q.ref) ? value(by.get(q.ref)) : null })).filter((q) => q.value != null);
  }
  if (of === "peaks") {
    const by = new Map(files.mountains.peaks.map((p) => [p.id, p.elev_m]));
    return questions(w, cities, "peaks", 1e4, Math.random, files.mountains).map((q) => ({ ...q, value: by.get(q.site[1]) ?? null })).filter((q) => q.value != null);
  }
  const full = new Map(files.waters.rivers.filter((r) => r.full_km).map((r) => [r.name, r.full_km]));
  const file = { ...files.waters, rivers: files.waters.rivers.filter((r) => full.has(r.name)) };
  return questions(w, cities, "rivers", 1e4, Math.random, { ...file, min: 0 }).map((q) => ({ ...q, value: full.get(q.name) }));
}
const pair = (kind, a, b, rnd) => {
  const options = rnd() < 0.5 ? [a, b] : [b, a], right = options[0].value > options[1].value ? 0 : 1;
  return { ...options[right], kind, type: "more", options, right, cells: [...a.cells, ...b.cells], cell: null, lines: a.lines && [...a.lines, ...b.lines], ref: [a.ref, b.ref].sort().join("|"), name: `${options[0].name} / ${options[1].name}` };
};
const fair = (kind, a, b) => Math.abs(a.value - b.value) >= CHOICES[kind].gap * Math.max(a.value, b.value);
/** Pairs of places not far apart in rank, so that it takes some thought; every place comes once before any comes again. */
function pairs(kind, items, rnd) {
  const sorted = [...items].sort((a, b) => b.value - a.value), out = [], seen = new Set();
  for (let turn = 0; turn < 3; turn++) {
    const free = new Set(sorted);
    for (const a of shuffled(sorted, rnd)) {
      if (!free.has(a)) continue;
      const i = sorted.indexOf(a), b = shuffled([...free].filter((x) => x !== a && Math.abs(sorted.indexOf(x) - i) <= 8 && fair(kind, a, x)), rnd)[0];
      if (!b) continue;
      free.delete(a);
      free.delete(b);
      const q = pair(kind, a, b, rnd);
      if (!seen.has(q.ref)) { seen.add(q.ref); out.push(q); }
    }
  }
  return out;
}

// Animals that a clue fits as well (they all hunt deer): never beside each other.
const HUNTERS = ["tiger", "lion", "leopard", "snow_leopard", "dhole", "clouded_leopard"];
const OWN_NAME = { tiger: /\btiger/i, lion: /\blions?\b/i };
const cut = (s) => s.split(/(?<=[.।])\s+(?=[A-Z\u0900-\u097F])/);
/** The fact of an animal (animalFacts.js) as a riddle, [English, Hindi]: without the sentence that has its name. */
export function clue(id) {
  const [en, hi] = FACTS[id].fact.map(cut), out = en.map((s) => OWN_NAME[id]?.test(s));
  return [en, hi].map((l) => l.filter((_, i) => !out[i]).join(" "));
}
function animals({ w, cities, files }, rnd) {
  const all = files.nature.animals.filter((a) => FACTS[a.id]);
  const spots = new Map(questions(w, cities, "animals", 1e4, rnd, { ...files.nature, wide: Infinity }).map((q) => [q.id, q]));
  return shuffled(all, rnd).filter((a) => spots.has(a.id)).map((a) => {
    const other = shuffled(all.filter((x) => x !== a && !(HUNTERS.includes(a.id) && HUNTERS.includes(x.id))), rnd).slice(0, 3);
    const options = shuffled([a, ...other], rnd).map((x) => ({ name: x.name, sign: x.sign, id: x.id }));
    return { ...spots.get(a.id), kind: "whoami", type: "animal", ref: a.id, clue: clue(a.id), options, right: options.findIndex((o) => o.id === a.id) };
  });
}

/** All the questions of a kind in a chance order, the names without their options (they take long to make for 700 districts). */
function pool(kind, env, rnd) {
  const c = CHOICES[kind];
  if (!c) return questions(env.w, env.cities, kind, 1e4, rnd, env.files[NEEDS[kind]] || null);
  if (c.type === "animal") return animals(env, rnd);
  if (c.type === "more") return pairs(kind, measured(kind, env), rnd);
  return questions(env.w, env.cities, c.base, 1e4, rnd, env.files[NEEDS[c.base]] || null);
}
const whole = (kind, env, all, rnd) => (q) => (CHOICES[kind]?.type === "name" ? named(env.w, kind, q, all, rnd) : q);

/**
 * n questions of a kind. env: {w, cities, states (states.json), files: {name: a file of web/data, as filesFor(kind) names them}}.
 * used: a Set of the refs asked before, which this adds to: the next round asks others, until there are none left.
 */
export function round(kind, env, n, { rnd = Math.random, used = new Set() } = {}) {
  if (kind === "mixed") return dailyQuestions(env.w, env.cities, n, String(rnd()));
  const all = pool(kind, env, rnd), fresh = all.filter((q) => !used.has(q.ref));
  if (fresh.length < n) used.clear();
  const list = [...fresh, ...all.filter((q) => !fresh.includes(q))].slice(0, n);
  for (const q of list) used.add(q.ref);
  return list.map(whole(kind, env, all, rnd));
}

/** The question of a place that was missed ({kind, key} of the study log), or null when the map no longer has it. */
export function again({ kind, key }, env, rnd = Math.random) {
  const c = CHOICES[kind];
  if (c?.type === "more") {
    const items = measured(kind, env), [a, b] = key.split("|").map((r) => items.find((x) => x.ref === r));
    return a && b ? pair(kind, a, b, rnd) : null;
  }
  if (kind === "cities") { // the easy round asks some beyond the 60 biggest
    const x = env.cities.find((q) => q.id === key);
    return x ? questions(env.w, [x], "cities", 1)[0] : null;
  }
  const all = pool(kind, env, rnd), q = all.find((x) => x.ref === key);
  return q ? whole(kind, env, all, rnd)(q) : null;
}
