// One fact about a place, for the pages that ask about places (the quiz): the first of what its card would say (place_facts.json, else
// what placeFacts.js works out), and for a state, a city or a district a line from the census.
import { compact } from "../format.js";
import { lang, pick, placeName, toHindi } from "../i18n/index.js";
import { placeFacts, rankOf } from "./placeFacts.js";

/** What placeFacts() needs of the app (ui/siteCard.js uses it, too). */
export const factContext = (app) => ({
  state: (abbr) => app.w.raw.states.find((s) => s.abbr === abbr)?.name || "", cities: app.data.cities, projection: app.w.raw.projection, year: new Date().getFullYear(),
  data: app.data, waters: app.waters, canals: app.canals, mountains: app.mountains, heritage: app.heritage, transport: app.transport, nature: app.nature, towns: app.towns,
  infrastructure: app.data.infrastructure, resources: app.data.resources, wonders: app.data.wonders });

const LAYER_FILE = { peaks: "mountains", lakes: "waters", dams: "waters", falls: "waters", canals: "waters", wildlife: "nature", forests: "nature", zoos: "nature", heritage: "heritage", stations: "transport", metro: "transport", harbours: "transport", towns: "towns", hubs: "infrastructure", wonders: "wonders" };
/** Load what a fact about things of these layers needs. */
export const loadFacts = (app, layers = []) => Promise.all([app.loadData("place_facts"), ...new Set(layers.map((l) => LAYER_FILE[l]).filter(Boolean).map((f) => (app.lazy?.has(f) ? app.ensure(f) : app.loadData(f))))]);

/** The fact of the thing `id` of a map layer, as plain text, or null: {text, url (where it was read, or null)}. */
export function factOf(app, layer, id) {
  const w = app.data.place_facts?.facts?.[`${layer}:${id}`];
  if (w) return { text: pick(w.en, w.hi)[0], url: w.url };
  const item = layer === "resources" ? app.data.resources?.items?.[+id] : app.staticLayers().find((l) => l.id === layer)?.find?.(id);
  const text = item && placeFacts(layer, item, factContext(app))[0];
  return text ? { text, url: null } : null;
}

const nth = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"}`;
const and = (l) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} ${pick("and", "और")} ${l.at(-1)}`);
/** … of a state (a row of states.json). */
export function stateFact(states, s) {
  const caps = s.capitals.filter((c) => c.role === "capital"), named = and((caps.length ? caps : s.capitals).map((c) => placeName(c.name))), many = !caps.length && s.capitals.length > 1;
  const r = rankOf(states, (x) => x.population, s);
  const people = r && pick(`${compact(s.population)} people lived here in 2011, the ${r.n === 1 ? "most" : `${nth(r.n)} most`} of the ${r.of} states and union territories.`,
    `2011 में यहां ${compact(s.population)} लोग रहते थे: ${r.of} राज्यों और केंद्र शासित प्रदेशों में आबादी में ${r.n === 1 ? "सबसे आगे" : `स्थान ${r.n}`}।`);
  return { text: [named && (many ? pick(`Its capitals are ${named}, by season.`, `इसकी राजधानियां मौसम के अनुसार ${named} हैं।`) : pick(`Its capital is ${named}.`, `इसकी राजधानी ${named} है।`)), people].filter(Boolean).join(" "), url: null };
}
/** … of a city (a row of cities.json). */
export function cityFact(cities, c) {
  const r = c.population == null ? null : rankOf(cities, (x) => x.population, c);
  return r && { text: pick(`${compact(c.population)} people lived here in 2011: ${r.n === 1 ? "the biggest" : `the ${nth(r.n)} biggest`} of the ${r.of} cities on this map.`,
    `2011 में यहां ${compact(c.population)} लोग रहते थे: इस नक्शे के ${r.of} शहरों में ${r.n === 1 ? "सबसे बड़ा" : `आबादी में स्थान ${r.n}`}।`), url: null };
}
/** … of a district (index into world.json counties), from counties.json, or null while that is not here. */
export function districtFact(file, k) {
  const at = file?.columns?.indexOf("top_languages") ?? -1, l = at >= 0 ? file.rows[k]?.[at] : null;
  if (!l) return null;
  const list = l.split("; ").map((t) => (lang() === "hi" ? toHindi(t) || t : t)).join(", ");
  return { text: pick(`The languages most people speak at home here: ${list} (census of 2011).`, `यहां सबसे ज़्यादा लोगों की मातृभाषाएं: ${list} (2011 की जनगणना)।`), url: null };
}
