// The quiz's questions and how an answer is judged. No DOM, so tests/test_explore_js.py runs it in Node.
import { decodeLine } from "../waters/model.js";
import { HOMES } from "../nature/homes.js";

const CITY_KM = 75; // a click this near a city finds it
const EASY_KM = 120; // … in the easy round
const RIVER_KM = 45; // … and this near any stretch of a river
const MIN_CELLS = 3; // a state or district of fewer hexes is too small to click fairly

export function shuffled(list, rnd) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** The file of web/data a kind's places are in (the others are in world.json and cities.json). */
export const NEEDS = { rivers_easy: "waters", peaks: "mountains", passes: "mountains", rivers: "waters", parks: "nature", ports: "infrastructure", steel: "resources", animals: "nature", minerals: "resources" };
// The easy rounds: names every child in India hears at school. The peaks and passes are the best-known ones, by the names of
// mountains.json (which has hundreds of others that few people could place).
export const EASY = {
  rivers_easy: ["Ganga", "Yamuna", "Brahmaputra", "Narmada", "Godavari", "Krishna", "Kaveri", "Mahanadi", "Tapi", "Indus", "Chambal", "Sutlej"],
  cities_easy: ["Delhi", "Mumbai", "Kolkata", "Chennai", "Bengaluru", "Hyderabad", "Ahmedabad", "Jaipur", "Lucknow", "Patna", "Bhopal", "Srinagar", "Guwahati", "Kochi", "Bhubaneswar"],
  peaks: ["K2", "Kanchenjunga", "Nanga Parbat", "Nanda Devi", "Kamet", "Trisul", "Shivling", "Stok Kangri", "Mount Saramati", "Sandakpu", "Guru Shikhar", "Girnar", "Kalsubai", "Dhupgarh", "Mullayanagiri", "Doddabetta", "Anamudi", "Agastya Mala"],
  passes: ["Karakoram Pass", "Khardung La", "Zojila Pass", "Banihal Pass", "Rohtang Pass", "Bara-lacha la", "Shipki La", "Lipulekh Pass", "Mana Pass", "Nathu La", "Sela Pass", "Bum La Pass", "Pangsau Pass", "Haldighati", "Bhor Ghat", "Palakkad Gap Pass"],
};
const RIVER_MIN = 500, PARK_MIN = 150; // km, km²: the names a class would know

const WIDE = 75; // an animal seen at more places than this is nearly everywhere: no question
const MINERALS = ["coal_mine", "iron", "manganese", "copper", "gold", "uranium", "bauxite", "chromite", "lead_zinc", "oil", "gas"];

/** [{name, x, y} or {name, points}] of a kind that has a file of its own. */
function placesOf(kind, file) {
  if (kind === "peaks" || kind === "passes") return EASY[kind].map((n) => file[kind].find((p) => p.name === n)).filter(Boolean).map((p) => ({ name: p.name, x: p.x, y: p.y, site: ["peaks", p.id] }));
  if (kind === "ports") return file.ports.map((p) => ({ name: p.name, x: p.x, y: p.y, site: ["hubs", p.id] }));
  if (kind === "steel") return file.items.filter((r) => r.type === "steel").map((r) => ({ name: r.name, x: r.x, y: r.y, site: ["resources", file.items.indexOf(r)] }));
  if (kind === "minerals") {
    return file.types.filter((t) => MINERALS.includes(t.id)).map((t) => ({ name: t.name, points: file.items.filter((r) => r.type === t.id).map((r) => [r.x, r.y]), spots: file.items.filter((r) => r.type === t.id).map((r) => ({ name: r.name, state: r.state, value: r.value || 0, x: r.x, y: r.y, id: file.items.indexOf(r) })) })).filter((p) => p.points.length);
  }
  if (kind === "animals") { // where people have reported it, and the parks known for it
    const at = Object.fromEntries(file.area_columns.map((c, i) => [c, i]));
    return file.animals.filter((a) => a.cells.length <= (file.wide ?? WIDE)).map((a) => ({ name: a.name, id: a.id, sign: a.sign,
      points: [...a.cells.map((c) => [c[0], c[1]]), ...file.areas.filter((r) => HOMES[a.id]?.includes(r[at.name])).map((r) => [r[at.x], r[at.y]])] }));
  }
  if (kind === "parks") {
    const at = Object.fromEntries(file.area_columns.map((c, i) => [c, i]));
    return file.areas.filter((a) => a[at.kind] === "national_park" && a[at.area_km2] >= PARK_MIN).map((a) => ({ name: a[at.name], x: a[at.x], y: a[at.y], site: ["wildlife", a[at.id]] }));
  }
  return bigRivers(file, file.min ?? RIVER_MIN).filter((r) => kind !== "rivers_easy" || EASY.rivers_easy.includes(r.name)).map(({ name, parts }) => ({ name, points: parts.flat(), lines: parts, site: ["lakes", `river:${name}`] }));
}

const JOIN_KM = 70; // the pieces of one river are at most a long reservoir apart; a namesake is much farther away
/** The long rivers: [{name, parts: [[[x, y], …], …]}]. Small rivers elsewhere that share a name (four Kaveris in Gujarat) are not part of it. */
export function bigRivers(file, min = RIVER_MIN, also = []) { // also: names taken at any length
  const named = new Map();
  for (const r of file.rivers) if (r.name) named.has(r.name) ? named.get(r.name).push(r) : named.set(r.name, [r]);
  const lines = (r) => r.parts.map((a) => { const p = decodeLine(a, file.unit), out = []; for (let i = 0; i < p.length; i += 2) out.push([p[i], p[i + 1]]); return out; });
  return [...named].filter(([name, l]) => also.includes(name) || l.some((r) => r.length_km >= min)).map(([name, l]) => {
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

/** The states whose districts can be a round of their own: [index into world.json states]. */
export function districtRounds(w) {
  const n = w.raw.states.map((s, k) => questions(w, [], `districts:${k}`, 99).length);
  return n.map((_, k) => k).filter((k) => n[k] >= 5);
}

/** n different questions of a kind ("districts:7": of state 7 alone; many: any of several places is right): [{kind, name, cells, state (the state a district is asked in, or null), lines (a river's course, else null), ref (its lasting name in the study log),
 * site ([layer, id] of its card, null for a state, a city or a district)}]. `file`: the data NEEDS names. */
export function questions(w, cities, kind, n, rnd = Math.random, file = null) {
  const { owner, county, counties, states } = w.raw;
  if (NEEDS[kind]) {
    return shuffled(placesOf(kind, file), rnd).map((p) => {
      const cells = [...new Set((p.points || [[p.x, p.y]]).map(([x, y]) => w.grid.cellAt(x, y)))].filter((c) => c >= 0 && (!p.points || owner[c] >= 0));
      return { kind, name: p.name, cells, cell: cells[0], state: null, lines: p.lines || null, id: p.id, ref: p.id || p.name, site: p.site || null, sign: p.sign, spots: p.spots || null, many: Boolean(p.points && !p.lines) };
    }).filter((q) => q.cells.length).slice(0, n);
  }
  if (kind === "cities" || kind === "cities_easy") {
    const list = kind === "cities" ? cities.slice(0, 60) : cities.slice(0, 200).filter((c) => EASY.cities_easy.includes(c.name));
    return shuffled(list, rnd).slice(0, n).map((c) => ({ kind, name: c.name, cells: c.footprint?.length ? c.footprint : [c.cell], cell: c.cell, state: null, ref: c.id, site: null }));
  }
  const [level, only] = kind.split(":");
  const cells = new Map(), of = kind === "states" ? owner : county;
  of.forEach((k, i) => { if (k >= 0 && owner[i] >= 0) cells.has(k) ? cells.get(k).push(i) : cells.set(k, [i]); });
  const all = [...cells].filter(([, c]) => c.length >= MIN_CELLS).map(([k, c]) => {
    if (kind === "states") return { kind, key: k, name: states[k].name, cells: c, state: null, ref: states[k].code, site: null };
    return { kind: level, key: k, ref: counties[k].code, site: null, name: counties[k].name, cells: c, state: states.findIndex((s) => s.code === counties[k].state) };
  }).filter((q) => (only == null || q.state === +only) && !/no district data/.test(q.name));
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

const WAYS = [["east", "पूर्व"], ["south-east", "दक्षिण-पूर्व"], ["south", "दक्षिण"], ["south-west", "दक्षिण-पश्चिम"], ["west", "पश्चिम"], ["north-west", "उत्तर-पश्चिम"], ["north", "उत्तर"], ["north-east", "उत्तर-पूर्व"]];
/** The way (dx, dy) km on the map lies, whose y grows to the south: [English, Hindi]. */
export const way = (dx, dy) => WAYS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];

/** "a coalfield", "an iron ore mine", "a uranium mine". */
export const article = (name) => (/^([aeio]|u(?!ra|ni))/i.test(name) ? "an" : "a");

/** The mines of a question nearest to (x, y), or without a point its biggest ones; at most n, each name once. */
export function spotsNear(q, at, n = 1) {
  const far = (s) => Math.hypot(s.x - at[0], s.y - at[1]);
  return [...(q.spots || [])].sort((a, b) => (at ? far(a) - far(b) : b.value - a.value)).filter((s, i, l) => l.findIndex((x) => x.name === s.name) === i).slice(0, n);
}

/** A click on hex `cell`: {ok, to (the hex of the place nearest to the click), km (to the place's nearest hex, null: not on Indian land), clicked (the name of what was hit)}. */
export function judge(w, q, cell) {
  const { owner, county, counties, states } = w.raw, g = w.grid;
  if (!(cell >= 0)) return { ok: false, km: null, clicked: null };
  const city = q.kind === "cities" || q.kind === "cities_easy";
  let km = Infinity, to = null;
  for (const c of city ? [q.cell] : q.cells) { const d = Math.hypot(g.cx(c) - g.cx(cell), g.cy(c) - g.cy(cell)); if (d < km) { km = d; to = c; } }
  const near = q.kind.startsWith("rivers") ? RIVER_KM : q.kind === "cities_easy" ? EASY_KM : CITY_KM;
  // A harbour is on the coast: a click on the sea beside it is right, too.
  if (!(owner[cell] >= 0)) return NEEDS[q.kind] && km <= near ? { ok: true, km, to, clicked: null } : { ok: false, km: null, clicked: null };
  const state = states[owner[cell]].name, district = counties[county[cell]]?.name;
  if (city || NEEDS[q.kind]) return { ok: km <= near, km, to, clicked: district ? `${district}, ${state}` : state };
  const hit = q.kind === "states" ? owner[cell] === q.key : county[cell] === q.key;
  return { ok: hit, km: hit ? 0 : km, to, clicked: q.kind === "states" ? state : district || state };
}
