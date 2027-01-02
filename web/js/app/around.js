// What lies in a district and what is near a point, from the search entries (app/searchIndex.js entriesFrom). No DOM: tested
// in Node. Distances are straight lines on the map, not by road.
import { nameless as unnamed, withNames } from "./nameless.js";
import { placeOf } from "../i18n/index.js";
import { unproject } from "../ext/live/model.js";
import { once } from "../ui/placesHere.js";

const FAITH = ["temple", "mosque", "dargah", "gurdwara", "church", "buddhist", "ashram", "shared", "jain", "synagogue", "place"];
const PARKS = ["national_park", "wonder_park", "tiger_reserve", "wildlife_sanctuary"];
// [name of the group, its kinds, how many are named in a district, and near a place when that is not two]
// World Heritage Sites that the search file holds once, as the fort or the tomb of the same name (pipeline/build/search_index.py SAME_KM).
export const LISTED_AS = new Set("Q184427 Q189616 Q171857 Q9141 Q179046 Q649384".split(" ")); // Ajanta Caves, Ellora Caves, Agra Fort, Taj Mahal, Fatehpur Sikri, Elephanta Caves
export const GROUPS = [
  ["World Heritage Sites", ["world_heritage"], 3], ["Temples and other sacred places", FAITH, 4, 4], ["Forts, palaces and monuments", ["fort", "palace", "tomb", "monument", "museum"], 4, 4],
  ["Parks and sanctuaries", PARKS, 3, 3], ["Waterfalls", ["waterfall"], 3], ["Rivers", ["river"], 3, 3], ["Lakes and reservoirs", ["lake", "lagoon", "reservoir"], 3], ["Dams", ["dam"], 3],
  ["Railway stations", ["station"], 3], ["Airports", ["airport"], 2], ["Cities and towns", ["city", "town"], 8, 3],
];
// Named in a district's card and brief only, not among what is near a place.
const AT_WORK = [["Mines", ["coal_mine", "iron", "bauxite", "manganese", "lead_zinc", "copper", "chromite", "gold", "uranium", "oil", "gas"].map((k) => `r:${k}`), 6],
  ["Power stations", ["nuclear", "coal_plant", "gas_plant", "hydro", "solar", "wind"].map((k) => `r:${k}`), 5],
  ["Big industry", ["refinery", "steel", "car", "cement", "textile"].map((k) => `r:${k}`), 5]];

// The name to show: in Hindi where names_hi.json has one. A station's code stays: "नई दिल्ली (NDLS)".
const named = (e) => {
  const tail = e.kind === "station" && e.code ? ` (${e.code})` : "", plain = tail && e.name.endsWith(tail) ? e.name.slice(0, -tail.length) : e.name;
  const said = placeOf(e.id, plain);
  return said === plain ? e : { ...e, name: said + tail };
};
const byWeight = (a, b) => b.weight - a.weight;
const SEEN = [...FAITH, "fort", "palace", "tomb", "monument"];
// What the Survey lists by what it is, not by a name: never named as a place to see while others are there.
const nameless = (e) => SEEN.includes(e.kind) && unnamed(e.name);
/** [{group, total, items}] of the entries whose own place is in district `name` of `state` (its best known first). */
export function inDistrict(entries, name, state) {
  const here = entries.filter((e) => e.district === name && e.state === state && e.x != null);
  return [...GROUPS, ...AT_WORK].map(([group, kinds, n]) => {
    const all = here.filter((e) => kinds.includes(e.kind)).sort((a, b) => nameless(a) - nameless(b) || byWeight(a, b));
    const known = all.filter((e) => !nameless(e));
    const list = (known.length ? known : all).map(named);
    return { group, total: all.length, items: list.slice(0, n), all: known.length < all.length && known.length ? [...list, ...all.filter((e) => nameless(e)).map(named)] : list };
  }).filter((g) => g.total);
}

const far = (e) => (e.km + 2) / Math.max(0.25, e.weight || 0) ** 2;
/** [{group, items: [entry + km]}]: the nearest few of each group, well-known ones first in line, within `max` km of (x, y); `self` (an id) is left out. */
export function nearby(entries, x, y, { max = 100, self = null, each = 2 } = {}) {
  const near = entries.filter((e) => e.x != null && Math.abs(e.x - x) <= max && Math.abs(e.y - y) <= max && String(e.id) !== String(self))
    .map((e) => ({ ...e, km: e.km ?? Math.hypot(e.x - x, e.y - y) })).filter((e) => e.km <= max);
  return GROUPS.map(([group, kinds, , more]) => {
    const seen = new Set();
    // The famous before the merely nearest: Mahakaleshwar, not the shrine round the corner from it. What everybody knows counts as up to sixteen times as near.
    const of = near.filter((e) => (LISTED_AS.has(String(e.id)) ? kinds[0] === "world_heritage" : kinds.includes(e.kind)));
    const items = (kinds === FAITH || kinds.includes("fort") ? withNames(of) : of).sort((a, b) => far(a) - far(b)).filter((e) => !seen.has(e.name) && seen.add(e.name)).slice(0, more || each).map(named)
      .sort((a, b) => a.km - b.km);
    return { group, items };
  }).filter((g) => g.items.length);
}

// World Heritage Sites that are a whole town or many places of a region: its own sights say more on a city's card.
const WHOLE = /^(Hill Forts of|Sacred Ensembles of|Jaipur City|Victorian Gothic)/;
// Known to everybody, but with an item in Wikidata that few languages link to, so that its weight is low.
const FAMOUS = new Set(["Golconda Fort"]);
const SEE = ["world_heritage", "fort", "palace", "tomb", "monument", ...FAITH];
/** What everybody comes to a city to see: the best known sights within `max` km of (x, y), the best first, not the nearest. [entry + km] */
export function worthSeeing(entries, x, y, { max = 35, n = 6, city = "" } = {}) {
  const near = entries.filter((e) => e.x != null && SEE.includes(e.kind) && !NAMELESS.test(e.name) && !WHOLE.test(e.name) && e.name !== city).map((e) => ({ ...e, km: Math.hypot(e.x - x, e.y - y) })).filter((e) => e.km <= max);
  // A site with a sentence of its own here (`noted`) is one of the famous. What lies outside the city has to be better known to come before what is in it.
  const worth = (e) => e.weight + (FAMOUS.has(e.name) ? 0.7 : e.noted ? 0.25 : e.kind === "world_heritage" ? 0.22 : 0) - (0.1 * e.km) / max;
  const best = once(near.sort((a, b) => worth(b) - worth(a)));
  return best.filter((e, k) => k < 4 || worth(e) > 0.45).slice(0, n).map(named);
}

/** The middle of a state or district (index into world.json): the mean of its hexes, {x, y} in map km, or null when it has none. */
export function middleOf(w, kind, index) {
  const own = kind === "state" ? w.raw.owner : w.raw.county;
  let x = 0, y = 0, n = 0;
  for (let i = 0; i < own.length; i++) if (own[i] === index) { x += w.grid.cx(i); y += w.grid.cy(i); n++; }
  return n ? { x: x / n, y: y / n } : null;
}

export const kmText = (km) => (km < 1 ? "under 1 km" : km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`);

/** A link that opens the point in Google Maps, the app or the site (https://developers.google.com/maps/documentation/urls/get-started). */
export function mapsUrl(projection, x, y) {
  const { lon, lat } = unproject(projection, x, y);
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(5)},${lon.toFixed(5)}`;
}
