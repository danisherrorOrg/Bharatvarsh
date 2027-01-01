// The places somebody has been to ("My India"). They are kept in this browser only (localStorage) and never sent anywhere.
// No DOM, and the storage is handed in, so tests/test_my_india_js.py runs it in Node.
//
// A mark is what the place's card knew when it was marked, {k, n, s, x, y, w}: its key ("heritage:Q9141", "city:27-501300000",
// "state:MH", "district:<code>", "tiger:Corbett"), its English name, its state's two letters, its place (map km), and w: 1 for a
// part of a World Heritage Site. What follows from it (the state, the site it is a part of) is worked out anew each time.
import { tigerReserveOf } from "../nature/tigerReserves.js";

export const STORE = "bharatvarsh.been";
const num = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : undefined);

/** One mark with whatever is not as it should be left out, or null. */
function clean(m) {
  if (!m || typeof m.k !== "string" || !/^[a-zA-Z0-9]+:./.test(m.k)) return null;
  const out = { k: m.k, n: typeof m.n === "string" && m.n ? m.n : m.k.replace(/^\w+:/, "") };
  if (typeof m.s === "string" && /^[A-Z]{2}$/.test(m.s)) out.s = m.s;
  if (num(m.x) != null && num(m.y) != null) Object.assign(out, { x: num(m.x), y: num(m.y) });
  if (m.w) out.w = 1;
  return out;
}
function read(text) {
  let d = null;
  try { d = JSON.parse(text || "null"); } catch { /* broken: begin again */ }
  const seen = new Set();
  return d?.v === 1 && Array.isArray(d.been) ? d.been.map(clean).filter((m) => m && !seen.has(m.k) && seen.add(m.k)) : [];
}

/** storage: () → {getItem, setItem, removeItem}; it may throw (reading window.localStorage itself can). Then the marks last for the visit. */
export function createMarks(storage) {
  let list = null, kept = true;
  const load = () => { try { return read(storage().getItem(STORE)); } catch { kept = false; return null; } };
  const get = () => (list ??= load() ?? []);
  /** Another tab may have marked something since: its list is the one to change. */
  const change = (fn) => {
    list = fn((kept && load()) || get());
    try { list.length ? storage().setItem(STORE, JSON.stringify({ v: 1, been: list })) : storage().removeItem(STORE); kept = true; } catch { kept = false; }
  };
  return {
    list: get,
    add: (m) => { const c = clean(m); if (c) change((l) => [...l.filter((x) => x.k !== c.k), c]); },
    remove: (keys) => change((l) => l.filter((x) => !keys.includes(x.k))),
    clear: () => change(() => []),
    reload: () => { list = null; },
    /** false: this browser keeps nothing, and the marks are gone with the page. */
    get kept() { return kept; },
  };
}

// --- one place on several cards ----------------------------------------------------------------------------------------

/** A name as two lists may both have it: "Kaziranga National Park" and "Kaziranga", "New Delhi" and "Delhi". */
export const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\b(national parks?|wildlife sanctuary|wls|tiger reserve)\b|^new /g, "").replace(/[^a-z0-9]+/g, " ").trim();
const layerOf = (k) => k.slice(0, k.indexOf(":"));
const SAME_KM = 15, PARK_KM = 60; // a city's point and its star are not at one spot; a park's two points can be far apart
/** The same place in two lists: one name, close together. Two things of one list are two places, whatever they are called. */
function same(m, p) {
  if (m.k === p.k) return true;
  if (m.x == null || p.x == null || layerOf(m.k) === layerOf(p.k) || plain(m.n) !== plain(p.n)) return false;
  return Math.hypot(m.x - p.x, m.y - p.y) <= (/national park|wildlife/i.test(m.n + p.n) ? PARK_KM : SAME_KM);
}

// World Heritage Sites of several places, and those whose point on the map lies away from them: the cards, by name, that are a part.
// The parts of each: https://whc.unesco.org/en/list/<number>/maps/
const PARTS = {
  "whc-232": ["Afsarwala Tomb"],
  "whc-247": ["Amber Fort", "Chittorgarh Fort", "Kumbhalgarh", "Ranthambore Fort", "Gagron Fort", "Jaisalmer Fort"],
  "whc-249": ["Varaha Cave Temple"],
  "whc-250": ["Brihadeeswarar Temple, Thanjavur", "Airavatesvara Temple", "Gangaikonda Cholapuram Temple"],
  "whc-335": ["Nanda Devi National Park", "Valley of Flowers National Park"],
  "whc-337": ["Kaziranga National Park"],
  "whc-338": ["Manas National Park", "Manas Tiger Reserve"],
  "whc-927": ["Dhamek Stupa"],
  "whc-944": ["Kalka–Shimla Railway", "Nilgiri Mountain Railway"],
  "whc-945": ["Chhatrapati Shivaji Terminus"],
  "whc-1342": ["Periyar National Park", "Periyar National Park & Tiger Reserve", "Shendurney Wildlife Sanctuary", "Neyyar Wildlife Sanctuary", "Peppara Wildlife Sanctuary", "Eravikulam National Park",
    "Silent Valley National Park", "Aralam Wildlife Sanctuary", "Pushpagiri Wildlife Sanctuary", "Brahmagiri Wildlife Sanctuary", "Talakaveri Wildlife Sanctuary", "Kudremukh National Park",
    "Someshwara Wildlife Sanctuary", "Mukurthi National Park", "Koyna Wildlife Sanctuary", "Chandoli National Park", "Radhanagari Wildlife Sanctuary"],
  "whc-1406": ["Great Himalayan National Park", "Sainj Wildlife Sanctuary", "Tirthan WLS"],
  "whc-1513": ["Khangchendzonga National Park"],
  "whc-1670": ["Chennakesava Temple", "Hoysaleswara Temple"],
  "whc-1739": ["Salher", "Shivneri Fort", "Lohagad", "Raigad Fort", "Rajgad Fort", "Pratapgad", "Panhala Fort", "Vijaydurg Fort", "Gingee Fort"],
};
export const PART_NAMES = PARTS;
const SITE_OF = new Map(Object.entries(PARTS).flatMap(([id, names]) => names.map((n) => [n, id])));
// A card marked as World Heritage is a part of the site it stands in. Fatehpur Sikri's point on the map is 16 km from its gates, and Champaner lies below Pavagadh.
const NEAR_KM = 6, FAR = { "whc-255": 20, "whc-1101": 15 };
const NOT_LISTED = new Set(["Jantar Mantar|DL"]); // Wikidata says so, but the site is the one of Jaipur: https://whc.unesco.org/en/list/1338

/** What a mark is a part of: the keys of a tiger reserve and of a World Heritage Site. wonders: wonders.json's list. */
export function partOf(m, wonders = []) {
  const layer = layerOf(m.k), out = [], reserve = layer === "wildlife" && reserveOf(m.n);
  if (reserve) out.push(`tiger:${reserve}`);
  if (SITE_OF.has(m.n) && ["heritage", "wildlife", "stations", "regions"].includes(layer)) out.push(`wonders:${SITE_OF.get(m.n)}`);
  else if (m.w && layer === "heritage" && m.x != null && !NOT_LISTED.has(`${m.n}|${m.s}`)) {
    let best = null;
    for (const s of wonders) {
      if (s.rule !== "world_heritage" || s.state !== m.s) continue;
      const km = Math.hypot(s.x - m.x, s.y - m.y);
      if (km <= (FAR[s.id] || NEAR_KM) && (!best || km < best.km)) best = { km, id: s.id };
    }
    if (best) out.push(`wonders:${best.id}`);
  }
  return out;
}
/** The tiger reserve (tigerReserves.js) that a protected area's card speaks of, or null. */
const reserveOf = (name) => tigerReserveOf(name)?.[0] ?? { "Manas Tiger Reserve": "Manas", "Periyar National Park & Tiger Reserve": "Periyar" }[name] ?? null;

/** What the marks come to: look(place) → {own: the marks of the place itself, via: those that count for it}; states: Map(letters → marks). */
export function reckon(marks, wonders) {
  const states = new Map(), parts = new Map();
  const put = (map, k, m) => (map.has(k) ? map.get(k).push(m) : map.set(k, [m]));
  for (const m of marks) {
    if (m.s) put(states, m.s, m);
    for (const k of partOf(m, wonders)) put(parts, k, m);
  }
  return {
    marks, states,
    look(p) {
      const own = marks.filter((m) => same(m, p));
      const via = ((p.k.startsWith("state:") ? states.get(p.k.slice(6)) : parts.get(p.k)) || []).filter((m) => !own.includes(m));
      return { own, via };
    },
    count(items) { let n = 0; for (const p of items) { const { own, via } = this.look(p); if (own.length || via.length) n++; } return n; },
  };
}
