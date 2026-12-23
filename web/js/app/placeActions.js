// What a panel can do with its place: what is there and near it, rank its districts, a page to print, a citation.
import { openBrief } from "../ui/brief.js";
import { districtFacts, peersOf, stateFacts } from "../ui/facts.js";
import { inDistrict, nearby } from "./around.js";
import { citation, citySources, districtSources, stateSources } from "./cite.js";
import { entriesFrom } from "./searchIndex.js";
import { copyText } from "./share.js";

const ESTIMATED = (d) => `This district was made or changed after 2011. ${d.people_match === "counted" ? "Its population is the census's count of the sub-districts in it" : "Its population is an estimate, because a sub-district was divided (≈)"}; its other census figures are estimates, apportioned from the 2011 districts (≈).`;

// Where the figures and the place of a card come from: its map layer's sources (sources.json ids).
const LAYER_SOURCES = {
  heritage: ["wikidata_heritage"], capitals: ["capitals"], towns: ["geonames_cities"], peaks: ["wikidata_mountains"], stations: ["wikidata_stations"],
  harbours: ["osm_transport"], lakes: ["hydrolakes"], dams: ["dams"], falls: ["osm_canals_falls"], wildlife: ["osm_nature"], zoos: ["osm_nature"],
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
  const nearPlaces = (x, y, self) => allPlaces().then((list) => nearby(list, x, y, { self }));
  function rankDistricts() {
    const abbr = w.raw.states[state.selectedState]?.abbr;
    if (abbr) app().setMode("advisor", { id: "explorer", level: "districts", state: abbr, cols: ["population", "literacy", "mpi_poor", "tap_water", "sanitation"] });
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
      if (d.method === "estimate") notes.unshift(ESTIMATED(d));
      openBrief({ ...base, kind: "district", name: c.name, state: stateName(idx), facts: districtFacts(d, app().data.counties.fields, { state: states[idx], india: nation.nation, peers: peersOf(app().data.counties, w.raw.states[idx].abbr) }), places: inDistrict(places, c.name, w.raw.states[idx].name), notes });
    } else openBrief({ ...base, kind: "state", name: stateName(idx), facts: stateFacts(states[idx], nation.nation), places: [], notes });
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
    const sources = app().data.sources || [], by = (id) => sources.find((s) => s.id === id);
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
    const lenses = [state.lens, state.lens2].filter(Boolean); // two with "Two lenses side by side"
    for (const l of lenses) { parts.push(`${l.name}, ${l.unit || "map"}`); ids.add(l.source); }
    flushUrl();
    const live = lenses.filter((l) => l.source_label).map((l) => ({ title: l.source_label }));
    const text = citation({ what: parts.join("; ") || "Map of India", sources: [...[...ids].map(by).filter(Boolean), ...live], url: location.href });
    toast(await copyText(text) ? "Citation copied" : text);
  }
  return { allPlaces, nearPlaces, rankDistricts, showBrief, citeView };
}
