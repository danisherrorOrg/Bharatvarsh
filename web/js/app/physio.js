// The "Physical divisions" lens: the six parts into which geography books divide India (https://en.wikipedia.org/wiki/Geography_of_India,
// "Physiographic regions"). No open data set has their edges, and the divisions have no surveyed ones: each hex is put in one here by its place,
// its height and its distance from the sea, along lines drawn by eye. The lens says so. No DOM: tests/test_study_js.py runs it in Node.
import { geo } from "../regions.js";

export const DIVISIONS = [
  { id: "mountains", name: "Northern mountains", hi: "उत्तरी पर्वत", color: "#a9745c" },
  { id: "plains", name: "Northern plains", hi: "उत्तरी मैदान", color: "#7fb551" },
  { id: "plateau", name: "Peninsular plateau", hi: "प्रायद्वीपीय पठार", color: "#d9a441" },
  { id: "desert", name: "Indian desert", hi: "भारतीय मरुस्थल", color: "#f0dc9a" },
  { id: "coast", name: "Coastal plains", hi: "तटीय मैदान", color: "#3fa7a0" },
  { id: "islands", name: "Islands", hi: "द्वीप समूह", color: "#d55e7a" },
];
const at = Object.fromEntries(DIVISIONS.map((d, i) => [d.id, i]));

/** Piecewise-linear y at x along [[x, y], …] sorted by x. */
const along = (line, x) => {
  if (x <= line[0][0]) return line[0][1];
  for (let k = 1; k < line.length; k++) if (x <= line[k][0]) {
    const [x0, y0] = line[k - 1], [x1, y1] = line[k];
    return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return line.at(-1)[1];
};
const FOOT = [[73.5, 33.0], [75.5, 32.3], [77.5, 30.5], [80, 29.0], [84, 27.4], [88, 26.8], [92, 26.9], [95.5, 27.9], [97.5, 27.6]]; // lon → lat: the foot of the Himalaya
const PLAIN_SOUTH = [[73.5, 28.4], [75.5, 28.2], [77.5, 26.8], [80, 25.4], [82, 24.9], [84, 24.7], [86, 24.5], [87.2, 23.4], [87.4, 21.9], [92, 21.4]]; // lon → lat: the edge of the plateau
const ARAVALLI = [[24.0, 71.6], [25, 72.6], [26.5, 74.2], [28, 75.6], [29.5, 75.0], [30.2, 73.9]]; // lat → lon: the desert's east side

/** The division of every hex (an index into DIVISIONS), null outside India. w: the prepared world. */
export function divisions(w) {
  const { owner, elev } = w.raw, { grid, water } = w, n = grid.size, out = new Array(n).fill(null);
  // Hexes from the sea (water 1 and 2 are the ocean and its shelf), as far as 4.
  const sea = new Int8Array(n).fill(9);
  let ring = [];
  for (let i = 0; i < n; i++) if (water[i] === 1 || water[i] === 2) { sea[i] = 0; ring.push(i); }
  for (let d = 1; d <= 4; d++) {
    const next = [];
    for (const i of ring) for (let k = 0; k < 6; k++) { const j = grid.neighbour(i, k); if (j >= 0 && sea[j] > d) { sea[j] = d; next.push(j); } }
    ring = next;
  }
  for (let i = 0; i < n; i++) {
    if (owner[i] < 0) continue;
    const t = geo(w, i);
    if (!t) return out;
    const lon = t.lon[i], lat = t.lat[i], h = elev[i];
    out[i] = at[(() => {
      if ((lon > 91.5 && lat < 15) || (lon < 74 && lat < 13)) return "islands";
      if (lat > along(FOOT, lon)) return h < 250 && lon > 88 ? "plains" : "mountains";
      if (lon > 89.5) { // the north-east: the Meghalaya plateau is a piece of the peninsula; the hills beside Myanmar go with the mountains
        if (lat > 25.1 && lat < 26.05 && lon < 92.6 && h > 150) return "plateau";
        return h > 180 ? "mountains" : "plains";
      }
      if (lat > along(PLAIN_SOUTH, lon) && lon > along(ARAVALLI, lat) && (h < 400 || lat > 29.5)) return h < 400 ? "plains" : "mountains"; // Punjab's edge: the Shivalik
      if (lat > 24.4 && lon < along(ARAVALLI, lat)) return "desert";
      if (lat < 24.6 && (lon < 71.4 ? h < 40 : lon < 73.3 && h < 75)) return "coast"; // Kutch, the rim of Saurashtra and the plain of Gujarat
      if (lat < 22.6 && (lon > 77.4 ? sea[i] <= 4 && h < 110 : sea[i] <= 2 && h < 130)) return "coast";
      return "plateau";
    })()];
  }
  return out;
}

/** Hexes that show a region better than a ring does (app/regionCards.js), by its name in the lists there, or null. */
export function cellsOf(w, name) {
  const want = { "Indo-Gangetic Plain": "plains", "Thar Desert": "desert", Himalayas: "mountains" }[name];
  if (!want) return null;
  const d = (w.divisions ??= divisions(w)), out = [];
  for (let i = 0; i < d.length; i++) if (d[i] === at[want]) {
    const t = geo(w, i); // the Himalaya is the northern mountains without the Karakoram and the hills beside Myanmar
    if (want !== "mountains" || (t.lat[i] > along(FOOT, t.lon[i]) && t.lat[i] < 34.8 - Math.max(0, t.lon[i] - 75) * 0.35)) out.push(i);
  }
  return out;
}

/** lenses.json's list with this lens before the other lenses of the land. */
export function withDivisions(lenses, w) {
  if (lenses.some((l) => l.id === "divisions") || !lenses.length) return lenses;
  const values = (w.divisions ??= divisions(w));
  if (!values.some((v) => v != null)) return lenses; // a world without a projection
  const lens = { id: "divisions", group: "land", name: "Physical divisions", icon: "hills", emoji: "⛰️", unit: "part of the country", format: "category", scale: "linear", higher_is: "neutral",
    categories: DIVISIONS.map(({ id, name, color }) => ({ id, name, color })), ramp: DIVISIONS.map((d) => d.color), domain: [0, DIVISIONS.length - 1], source: "terrain_tiles", source_label: "Worked out by this map from height and position",
    note: "The edges are rough: the divisions have no surveyed borders.",
    description: "The six physical divisions of India that geography books teach. Each hex is put in one by its height, its place and its distance from the sea, along lines drawn by eye, so the edges are rough. The Meghalaya plateau counts with the peninsular plateau, and the hills beside Myanmar with the northern mountains.", values };
  const k = lenses.findIndex((l) => l.group === "land");
  return k < 0 ? [...lenses, lens] : [...lenses.slice(0, k), lens, ...lenses.slice(k)];
}
