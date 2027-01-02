// What a panel can do with its place: what is there and near it, rank its districts, a page to print, a citation.
import { openBrief } from "../ui/brief.js";
import { borderNote, districtFacts, peersOf, projectionNote, stateFacts } from "../ui/facts.js";
import { inDistrict, nearby } from "./around.js";
import { int, pct } from "../format.js";
import { pick } from "../i18n/index.js";
import { CEA } from "../ext/advisors/core/installed.js";
import { citation, citySources, districtSources, shortCitation, showCitation, stateSources } from "./cite.js";
import { entriesFrom } from "./searchIndex.js";
import { copyText } from "./share.js";

const ESTIMATED = (d) => `This district was made or changed after 2011. ${d.people_match === "counted" ? "Its population is the census's count of the sub-districts in it" : "Its population is an estimate, because a sub-district was divided (≈)"}; its other census figures are estimates, apportioned from the 2011 districts (≈).`;

// Where the figures and the place of a card come from: its map layer's sources (sources.json ids).
const LAYER_SOURCES = {
  heritage: ["wikidata_heritage"], capitals: ["capitals"], towns: ["geonames_cities"], peaks: ["wikidata_mountains"], stations: ["wikidata_stations"],
  harbours: ["osm_transport"], lakes: ["hydrolakes"], dams: ["dams"], falls: ["osm_canals_falls"], canals: ["osm_canals_falls"], metro: ["osm_transport"], forests: ["osm_nature"], ranges: ["natural_earth_regions"], wildlife: ["osm_nature"], zoos: ["osm_nature"],
};
export function siteSources({ layer, item }, data = {}) {
  if (item?.kind === "river") return ["osm_rivers"];
  if (layer === "hubs") return [item.kind === "port" ? "mopsw_ports" : "aai_airports"];
  if (layer === "wonders") return [{ university: "nirf" }[item.kind] || (item.rule === "national_parks" ? "national_parks" : "unesco_whc")];
  if (layer === "resources") return [data.resources?.types.find((t) => t.id === item.type)?.source].filter(Boolean);
  return LAYER_SOURCES[layer] || [];
}

/** main.js's own parts; `app()` because the app object is made after these. */
export function createPlaceActions({ app, w, state, states, nation, resources, flushUrl, loadData, stateName, districtRow, toast }) {
  // Every place of the map's lists as search entries (loaded once, for the search box, a district's card and "near here").
  let placesP = null;
  function allPlaces() {
    return (placesP ??= (async () => {
      const names = new Map(w.raw.states.map((s) => [s.abbr, s.name])), types = new Map((resources?.types || []).map((t) => [t.id, t]));
      const index = await loadData("search");
      if (!index) { placesP = null; return []; } // failed: the next caller asks again
      return entriesFrom(index, { stateName: (a) => names.get(a) || a, resourceType: (id) => types.get(id) || null, districtName: (k) => w.raw.counties[k]?.name || "" });
    })());
  }
  // The lists have neither the cities (they are drawn by the map itself) nor how near a river's line comes.
  const nearPlaces = (x, y, self) => allPlaces().then(async (list) => {
    if (self != null && !app().waters) await Promise.resolve(app().ensure?.("waters")).catch(() => {}); // somebody pressed the button; a city's card that is only scrolled past does not load 5 MB
    const cities = (app().data.cities || []).filter((c) => c.x !== x || c.y !== y).map((c) => ({ kind: "city", id: c.id, name: c.name, sub: "City", x: c.x, y: c.y, weight: 1 + Math.max(0, Math.log10((c.population || 1e5) / 1e5) / 3), pick: (a) => a.selectCity(c, { fly: true }) }));
    const rivers = (app().waters?.riversNear(x, y, 40) || []).filter((r) => r.river.id !== self)
      .map(({ river: r, km }) => ({ kind: "river", id: r.id, name: r.name, sub: "River", x, y, km, box: r.bbox, layer: "lakes", toggle: "waters", weight: Math.min(1, Math.log1p(r.full || r.length || 1) / Math.log1p(1500)) }));
    return nearby([...list.filter((e) => e.kind !== "river"), ...cities, ...rivers], x, y, { self });
  });
  function rankDistricts() {
    const abbr = w.raw.states[state.selectedState]?.abbr;
    if (abbr) app().setMode("advisor", { id: "explorer", level: "districts", state: abbr, mark: state.selectedDistrict == null ? null : w.raw.counties[state.selectedDistrict]?.code, cols: ["population", "literacy", "mpi_poor", "tap_water", "sanitation"] });
  }
  // The districts that share the longest borders with district k, on the hex map, and their main figures beside its own.
  function neighboursOf(k) {
    const own = w.raw.county, touch = new Map();
    for (let i = 0; i < own.length; i++) {
      if (own[i] !== k) continue;
      for (let e = 0; e < 6; e++) { const j = w.grid.neighbour(i, e); if (j >= 0 && own[j] >= 0 && own[j] !== k) touch.set(own[j], (touch.get(own[j]) || 0) + 1); }
    }
    const near = [...touch].sort((a, b) => b[1] - a[1]).map(([j]) => j).filter((j) => districtRow(j)?.population != null);
    const cols = [["population", pick("People", "लोग"), int], ["literacy", pick("Literacy", "साक्षरता"), pct], ["mpi_poor", pick("Poor (MPI)", "ग़रीब (MPI)"), pct], ["tap_water", pick("Tap water", "नल का पानी"), pct],
      ["latrine", pick("Latrine", "शौचालय"), pct], ["stunting", pick("Stunting", "नाटे बच्चे"), pct]];
    return { heads: cols.map((c) => c[1]), rows: [k, ...near].map((j) => { const d = districtRow(j); return { name: w.raw.counties[j].name, cells: cols.map(([key, , f]) => (d[key] == null ? "–" : f(d[key]))) }; }) };
  }
  async function showBrief() {
    const k = state.selectedDistrict, idx = state.selectedState;
    if (idx == null) return;
    flushUrl();
    const base = { url: location.href.replace(/#.*/, "") + (k != null ? `#state=${w.raw.states[idx].code}&district=${w.raw.counties[k].code}` : `#state=${w.raw.states[idx].code}`) };
    const notes = ["≈ marks an estimate or a projection. Census 2011 is India's newest census. Districts and states are drawn as they were in 2021."];
    if (k != null) {
      const d = districtRow(k), c = w.raw.counties[k];
      const [places] = await Promise.all([allPlaces()]);
      const all = peersOf(app().data.counties, null);
      if (projectionNote(w.raw.states[idx].abbr)) notes.push(projectionNote(w.raw.states[idx].abbr));
      if (d.method === "estimate") notes.unshift(ESTIMATED(d));
      openBrief({ ...base, kind: "district", name: c.name, state: stateName(idx), facts: districtFacts(d, app().data.counties.fields, { state: states[idx], india: nation.nation, peers: peersOf(app().data.counties, w.raw.states[idx].abbr), all }), neighbours: neighboursOf(k), places: inDistrict(places, c.name, w.raw.states[idx].name), notes });
    } else openBrief({ ...base, kind: "state", name: stateName(idx), facts: stateFacts(states[idx], nation.nation), places: [], notes: [...notes, projectionNote(w.raw.states[idx].abbr), borderNote(w.raw.states[idx].abbr)].filter(Boolean) });
  }
  /** The sources of every figure on the card of the selected place (sources.json ids). */
  function cardSources() {
    if (state.selectedCity) return citySources(state.selectedCity); // first: the district looked at before stays selected
    if (state.selectedDistrict != null) {
      const d = districtRow(state.selectedDistrict);
      if (d?.method == null) return ["india_boundaries"]; // no census data: the card shows none
      return districtSources(d, app().data.counties.fields);
    }
    if (state.selectedState != null) return stateSources(states?.[state.selectedState] || {});
    return [];
  }
  async function citeView() {
    const sources = app().data.sources || [], by = (id) => sources.find((s) => s.id === id) || (id === CEA.id ? CEA : undefined);
    const parts = [], ids = new Set(), site = app().siteCard?.current, table = app().advisors?.cite?.() || app().explore?.compare?.cite?.();
    if (site) {
      parts.push(site.name);
      for (const id of siteSources(site, app().data)) ids.add(id);
    }
    if (table) {
      parts.push(table.what);
      for (const id of table.sources) ids.add(id);
    }
    if (parts.length) { /* the card or the table in front is what is cited */ } else if (state.selectedCity) parts.push(state.selectedCity.name);
    else if (state.selectedDistrict != null) parts.push(`${w.raw.counties[state.selectedDistrict].name} district, ${stateName(state.selectedState)}`);
    else if (state.selectedState != null) parts.push(stateName(state.selectedState));
    if (!site && !table) for (const id of cardSources()) ids.add(id);
    if (state.selectedDistrict != null && !state.selectedCity && !site && !table && districtRow(state.selectedDistrict)?.method === "estimate") parts[0] += ` (${ESTIMATED(districtRow(state.selectedDistrict)).replace(/\.$/, "")})`;
    const lenses = [state.lens, state.lens2].filter(Boolean).flatMap((l) => l.pair || l); // two with "Two lenses side by side" or "Two measures in one map"
    const names = lenses.map((l) => `${l.name}, ${l.unit || "map"}`), card = new Set(ids);
    // A lens on view is what is cited, with its own source alone; the open card then says where. Without one a card is cited by the figures
    // at its head. The sources of everything else on the card stand behind "All sources".
    const first = lenses.length && !table ? lenses.map((l) => l.source) : site || table ? [...card] : ["census2011_pca", "population_projections"].filter((id) => card.has(id));
    parts[table ? "push" : "unshift"](...names);
    for (const l of lenses) ids.add(l.source);
    if (table) first.push(...lenses.map((l) => l.source));
    flushUrl();
    const live = lenses.filter((l) => l.source_label).map((l) => ({ title: l.source_label }));
    const where = parts.filter((x) => !names.includes(x));
    const view = { what: parts.join("; ") || "Map of India", brief: [...lenses.map((l) => l.name), table?.brief || where[0]].filter(Boolean).join(", ") || null, sources: [...[...new Set(first)].map(by).filter(Boolean), ...live], url: location.href };
    const all = [...new Set([...first, ...ids])].map(by).filter(Boolean);
    showCitation(citation(view), shortCitation(view), { copy: copyText, toast, all: all.length + live.length > view.sources.length ? citation({ ...view, sources: [...all, ...live] }) : null, count: all.length + live.length });
  }
  return { allPlaces, nearPlaces, rankDistricts, showBrief, citeView };
}
