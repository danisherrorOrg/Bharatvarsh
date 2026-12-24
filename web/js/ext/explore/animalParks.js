// The parks of an animal for its page (animals.js). No DOM, so tests/test_explore_js.py runs it in Node.
import { TIGER_RESERVES } from "../nature/tigerReserves.js";

/** "Manas National Park", "Manas Tiger Reserve" → "manas". */
const base = (name) => name.replace(/\b(National Park|NP|Wildlife Sanctuary|WLS|Tiger Reserve)\b|\(.*?\)|\//gi, " ").replace(/\s+/g, " ").trim().toLowerCase();
const PAIR_KM = 60; // the middles of a park and of the reserve around it
const near = (a, b) => a.state === b.state && Math.hypot(a.x - b.x, a.y - b.y) <= PAIR_KM;
/** Is `park` the same place as `other` under its better-known name: a part of that reserve, or the national park inside that sanctuary? */
function standsFor(park, other) {
  if (park === other || !near(park, other)) return false;
  const reserve = other.kind === "tiger_reserve", b = base(other.name);
  if (reserve && park.kind === "tiger_reserve") return false;
  if (reserve) return base(park.name) === b || (TIGER_RESERVES[park.name]?.[0] || "").toLowerCase().startsWith(b);
  return park.kind === "national_park" && other.kind !== "national_park" && base(park.name) === b;
}
/**
 * A place that the map holds twice (a national park and the tiger reserve or the sanctuary around it) comes once, by its best-known name;
 * the parks known for the animal (`homes`, nature/homes.js, in their order) come first, then the national parks, then the rest, each as they came.
 * list, homes: [{id, name, kind, state, x, y}]
 */
export function mergeParks(list, homes = []) {
  const once = list.filter((p) => !list.some((q) => standsFor(q, p)));
  const rank = (p) => { const k = homes.findIndex((h) => h.id === p.id); return k >= 0 ? k : p.kind === "national_park" || /National Park/i.test(p.name) ? 100 : 200; };
  return once.map((p, i) => [rank(p), i, p]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
}
