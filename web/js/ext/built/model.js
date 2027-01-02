// "Cities growing since 1975": the address, the sums and the words. No DOM, so tests/test_built_up.py runs it in Node.
// The figures are built_up.json (pipeline/build/built_up.py): the ground under buildings, in steps of five years.
import { pick, placeName } from "../../i18n/index.js";
import { int } from "../../format.js";

// One colour for each step, from what was there first to what came last.
export const COLORS = ["#6478c4", "#7a5fc0", "#9a52b8", "#b64aa3", "#cf5186", "#e25f69", "#f0764f", "#f7933f", "#fbb638", "#fde85a"];
export const GROUND = "#131c27";
export const BIG = 1e6; // the list of cities that spread most has those of ten lakh people and more
const INDIA = "india";

// ---- the address: #growing=india,1990 or #growing=07-500100000,1990 (a city of cities.json); without a year it is the last ----
export const formatView = (v, years) => [v.place || INDIA, v.step === years.length - 1 ? null : years[v.step]].filter(Boolean).join(",");
/** → {place: a city id or null for India, step, dated: whether a year is named}, or null when the text is none. */
export function parseView(text, doc) {
  const [place, year] = String(text || "").split(","), step = year === undefined ? doc.years.length - 1 : doc.years.indexOf(+year);
  if (step < 0 || (place !== INDIA && !Object.hasOwn(doc.cities, place))) return null;
  return { place: place === INDIA ? null : place, step, dated: year !== undefined };
}

const round = (v) => (v < 10 ? v.toFixed(1) : int(Math.round(v)));
export const km2 = (v) => pick(`${round(v)} km²`, `${round(v)} वर्ग किमी`);
const times = (v) => v.toFixed(1).replace(/\.0$/, "");

/** What stood in a year, and how much more that is than at the start. series: km², one for each step. */
export function grown(series, step, years) {
  const now = km2(series[step]), x = series[step] / series[0];
  if (!step) return pick(`${now} under buildings in ${years[0]}`, `${years[0]} में ${now} पर इमारतें`);
  return pick(`${now} under buildings in ${years[step]}, ${times(x)} times as much as in ${years[0]}`, `${years[step]} में ${now} पर इमारतें, ${years[0]} से ${times(x)} गुना`);
}

export const SINCE = 1990; // the list compares with this year: small places are missing in the coarse pictures of 1975, so the first years overstate
/** The large cities whose ground under buildings grew most since then, as [city, times]. */
export function spreadMost(doc, cities, n = 8) {
  const from = doc.years.indexOf(SINCE);
  return cities.filter((c) => c.population >= BIG && doc.cities[c.id]).map((c) => { const s = doc.cities[c.id].built_km2; return [c, s.at(-1) / s[from]]; })
    .sort((a, b) => b[1] - a[1]).slice(0, n);
}
export const timesText = (x) => pick(`${times(x)}×`, `${times(x)} गुना`);

/** India in one year as a lens: the share of each hex that stands under buildings. `pair` names the source, and keeps it out of `lens=`. */
export function builtLens(doc, step, world) {
  const area = 1.5 * Math.sqrt(3) * world.grid.radius ** 2 * 100, name = pick(`Ground under buildings, ${doc.years[step]}`, `इमारतों के नीचे की ज़मीन, ${doc.years[step]}`); // area: in the file's hundredths of a km²
  const unit = pick("of each hexagon is under buildings", "हर षट्कोण का इतना हिस्सा इमारतों के नीचे");
  return {
    id: `growing-${doc.years[step]}`, name, icon: "l-developed", emoji: "🏙️", format: "pct", scale: "log", domain: [0.001, 0.1], higher_is: "neutral", unit, description: "",
    ramp: ["#1b2430", "#35346b", "#7b3f8c", "#c94f7c", "#f5874f", "#fde85a"], source: "built_up", pair: [{ id: "growing", name, unit, source: "built_up" }],
    values: world.owner.map((o, i) => (o >= 0 ? (doc.hexes[i]?.[step] ?? 0) / area : null)),
  };
}

/** Everyone in the list to choose from: [id, name], by name. */
export const listOf = (doc, cities) => cities.filter((c) => doc.cities[c.id]).map((c) => [c.id, placeName(c.name)]).sort((a, b) => a[1].localeCompare(b[1]));

/** The picture's pixels (RGBA, grey, 17 for each step) in the colours of the steps up to `step`. out: RGBA of the same size. */
export function paintSteps(grey, step, out) {
  const rgb = [GROUND, ...COLORS].map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
  for (let i = 0; i < grey.length; i += 4) {
    const s = Math.round(grey[i] / 17), c = rgb[s <= step + 1 ? s : 0];
    out[i] = c[0]; out[i + 1] = c[1]; out[i + 2] = c[2]; out[i + 3] = 255;
  }
  return out;
}

/** A round length for the scale bar, about a fifth of the picture's width. */
export const barKm = (km) => [1, 2, 5, 10, 20].findLast((v) => v <= (2 * km) / 4) ?? 1;
