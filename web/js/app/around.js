// What lies in a district and what is near a point, from the search entries (app/searchIndex.js entriesFrom). No DOM: tested
// in Node. Distances are straight lines on the map, not by road.
import { placeOf } from "../i18n/index.js";
import { unproject } from "../ext/live/model.js";

const FAITH = ["temple", "mosque", "dargah", "gurdwara", "church", "buddhist", "ashram", "shared", "jain", "synagogue", "place"];
const PARKS = ["national_park", "wonder_park", "tiger_reserve", "wildlife_sanctuary"];
// [name of the group, its kinds, how many are named]
export const GROUPS = [
  ["World Heritage Sites", ["world_heritage"], 3], ["Temples and other sacred places", FAITH, 4], ["Forts, palaces and monuments", ["fort", "palace", "tomb", "monument"], 4],
  ["Parks and sanctuaries", PARKS, 3], ["Waterfalls", ["waterfall"], 3], ["Lakes and reservoirs", ["lake", "lagoon", "reservoir"], 3], ["Dams", ["dam"], 3],
  ["Railway stations", ["station"], 3], ["Airports", ["airport"], 2], ["Towns", ["town"], 3],
];

// The name to show: in Hindi where names_hi.json has one. A station's code stays: "नई दिल्ली (NDLS)".
const named = (e) => {
  const tail = e.kind === "station" && e.code ? ` (${e.code})` : "", plain = tail && e.name.endsWith(tail) ? e.name.slice(0, -tail.length) : e.name;
  const said = placeOf(e.id, plain);
  return said === plain ? e : { ...e, name: said + tail };
};
const byWeight = (a, b) => b.weight - a.weight;
/** [{group, total, items}] of the entries whose own place is in district `name` of `state` (its best known first). */
export function inDistrict(entries, name, state) {
  const here = entries.filter((e) => e.district === name && e.state === state && e.x != null);
  return GROUPS.map(([group, kinds, n]) => {
    const all = here.filter((e) => kinds.includes(e.kind)).sort(byWeight);
    return { group, total: all.length, items: all.slice(0, n).map(named) };
  }).filter((g) => g.total);
}

/** [{group, items: [entry + km]}]: the nearest few of each group within `max` km of (x, y); `self` (an id) is left out. */
export function nearby(entries, x, y, { max = 100, self = null, each = 2 } = {}) {
  const near = entries.filter((e) => e.x != null && Math.abs(e.x - x) <= max && Math.abs(e.y - y) <= max && String(e.id) !== String(self))
    .map((e) => ({ ...e, km: Math.hypot(e.x - x, e.y - y) })).filter((e) => e.km <= max);
  return GROUPS.map(([group, kinds]) => {
    const seen = new Set();
    const items = near.filter((e) => kinds.includes(e.kind)).sort((a, b) => a.km - b.km)
      .filter((e) => !seen.has(e.name) && seen.add(e.name)).slice(0, each).map(named);
    return { group, items };
  }).filter((g) => g.items.length);
}

export const kmText = (km) => (km < 1 ? "under 1 km" : km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`);

/** A link that opens the point in Google Maps, the app or the site (https://developers.google.com/maps/documentation/urls/get-started). */
export function mapsUrl(projection, x, y) {
  const { lon, lat } = unproject(projection, x, y);
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(5)},${lon.toFixed(5)}`;
}
