// The search box itself (web/js/app/search.js) over the built data, for tests/test_search_js.py: what a query finds first.
import { readFileSync } from "node:fs";

const el = () => ({ addEventListener() {}, setAttribute() {}, removeAttribute() {}, getBoundingClientRect: () => ({}), style: {}, hidden: true, value: "", blur() {}, focus() {}, select() {}, innerHTML: "", querySelectorAll: () => [] });
const els = { "search-input": el(), "search-results": el() };
globalThis.document = { getElementById: (id) => els[id] || null, activeElement: els["search-input"], createElement: el };
globalThis.window = { addEventListener() {}, innerWidth: 1000 };
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });

const { initSearch } = await import("../../web/js/app/search.js");
const { entriesFrom } = await import("../../web/js/app/searchIndex.js");
const { middleOf } = await import("../../web/js/app/around.js");
const { makeGrid } = await import("../../web/js/hex.js");
const read = (f) => JSON.parse(readFileSync(new URL(`../../web/data/${f}.json`, import.meta.url)));
const w = read("world"), states = read("states"), resources = read("resources");
const names = new Map(w.states.map((s) => [s.code, s.name])), types = new Map(resources.types.map((t) => [t.id, t]));
const search = initSearch({
  cities: read("cities"), lenses: [...read("lenses").lenses, ...read("more_lenses").lenses],
  states: w.states.map((s, i) => ({ name: s.name, abbr: s.abbr, population: states[i]?.population })),
  districts: w.counties.map((d) => ({ name: d.name, state: names.get(d.state) })),
  loadNames: async () => read("names_hi"),
  distance: (e) => Math.hypot(e.x - 2790, e.y - 1415), // the map is over the Khasi Hills
  placeAt: (e) => (e.kind === "city" ? e.city : e.kind === "place" ? (e.place.x != null && !e.place.box ? e.place : null) : e.index != null ? middleOf({ raw: w, grid: makeGrid(w.grid) }, e.kind, e.index) : null),
  loadPlaces: async () => entriesFrom(read("search"), { stateName: (a) => w.states.find((s) => s.abbr === a)?.name || a, resourceType: (id) => types.get(id) || null, districtName: (k) => w.counties[k]?.name || "" }),
  onPick() {},
});
const { topicEntries } = await import("../../web/js/app/topics.js");
search.add(topicEntries(w.projection));
els["search-input"].value = "विदिशा";
search.loadPlaces();
search.loadNames();
await new Promise((r) => setTimeout(r, 50));
const first = (q, n = 3) => search.query(q).slice(0, n).map((e) => `${e.kind === "place" ? e.place.kind : e.kind}:${e.name}`);
const ask = process.argv.slice(2);
console.log(JSON.stringify(Object.fromEntries(ask.map((q) => [q, first(q)]))));
