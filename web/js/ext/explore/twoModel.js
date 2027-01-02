// Two lenses in one map: each cut into a low, a middle and a high third of the districts, which makes nine classes. No DOM, so
// tests/test_two_js.py runs it in Node. The result is a lens of nine categories, so the map, the patterns, the tooltip, the shared
// pictures and the band that shows only one class work on it as on any other.
import { DISTRICT_LENS } from "../advisors/core/provenance.js";
import { lensInDistrict } from "../../ui/facts.js";
import { drawn, pick } from "../../i18n/index.js";
import { WORDS } from "./twoWords.js";

/** The colour of class 3 * b + a: a (0 low, 1 middle, 2 high) turns it orange, b blue, both dark. Any two of them, and the grey of
 *  "no data", stay apart for the three kinds of colour blindness as well (the test measures it). */
export const NINE = ["#f3efe4", "#f5b969", "#e8871e", "#9cc3e6", "#a79a94", "#a8602f", "#3f86d0", "#41608f", "#2b2a3d"];
/** The corners, in the order they are said: both high, both low, then one of each. */
export const CORNERS = [8, 0, 2, 6];

/** The lenses that can be cut into thirds: a number for every place, and not filled while the map is open. */
export const canCut = (lens) => Boolean(lens) && lens.format !== "category" && !lens.live && Array.isArray(lens.values);

const COLUMN = new Map(Object.entries(DISTRICT_LENS).map(([column, id]) => [id, column]));
/** What a lens says of each district: its own figure where there is one, else the mean of its hexes; null for none.
 *  rows: counties.json as objects, cells(k): the hexes of district k. */
export const districtValues = (lens, rows, cells) => rows.map((r, k) => lensInDistrict(lens, r, cells(k), COLUMN.get(lens.id))?.value ?? null);

/** Cut values into thirds: {of: 0, 1, 2 or null for each, groups: three times {n, min, max} or null}. Equal values are never parted, so
 *  the groups can differ in size: where over a third have none of a crop, they are all low, and the rest is halved. */
export function thirds(values) {
  const sorted = values.filter((v) => v != null).sort((a, b) => a - b), n = sorted.length;
  const ends = []; // how many values lie up to each place where the value changes
  for (let i = 1; i < n; i++) if (sorted[i] !== sorted[i - 1]) ends.push(i);
  const near = (list, x) => list.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a), list[0]);
  const one = ends.length ? near(ends, n / 3) : n, rest = ends.filter((e) => e > one);
  const two = rest.length ? near(rest, (one + n) / 2) : one; // two different values only: low and high
  const group = (a, b) => (b > a ? { n: b - a, min: sorted[a], max: sorted[b - 1] } : null);
  const groups = [group(0, one), group(one, two), group(two, n)];
  return { of: values.map((v) => (v == null ? null : v <= sorted[one - 1] ? 0 : groups[1] && v <= groups[1].max ? 1 : 2)), groups };
}

/** The nine classes of two lists of values: {of: 0..8 or null for each district, counts, none: the districts without one of the two, a, b: thirds()}. */
export function nine(va, vb) {
  const a = thirds(va), b = thirds(vb), counts = new Array(9).fill(0);
  const of = va.map((_, k) => (a.of[k] == null || b.of[k] == null ? null : 3 * b.of[k] + a.of[k]));
  for (const k of of) if (k != null) counts[k]++;
  return { of, counts, none: of.filter((k) => k == null).length, a, b };
}

const said = (lens, third) => {
  const w = WORDS[lens.id], name = drawn(lens.name);
  if (third === 1) return pick(`${name} in the middle`, `${name} बीच में`);
  if (w) return pick(...w.map((l) => l[third === 2 ? 0 : 1]));
  return third === 2 ? pick(`${name} high`, `${name} ज़्यादा`) : pick(`${name} low`, `${name} कम`);
};
/** Class k in words: "High literacy, fewer women". */
export function classText(a, b, k) {
  const s = `${said(a, k % 3)}, ${said(b, Math.floor(k / 3))}`;
  return s[0].toUpperCase() + s.slice(1);
}
export const districtsText = (n) => pick(`${n} district${n === 1 ? "" : "s"}`, `${n} ${n === 1 ? "ज़िला" : "ज़िले"}`);

/** What to say where a measure is one figure for a whole state: its districts were not measured one by one. "" when both have districts' figures. */
export function statesNote(a, b) {
  const of = [a, b].filter((l) => l.states).map((l) => drawn(l.name));
  if (!of.length) return "";
  if (of.length === 2) return pick("Both measures have one figure for the whole state: each district is drawn and counted with its state's figures, though districts differ.", "दोनों आंकड़े पूरे राज्य के हैं: हर ज़िला अपने राज्य के आंकड़ों के साथ दिखाया और गिना गया है, हालांकि ज़िलों में फ़र्क होता है।");
  return pick(`${of[0]} is one figure for the whole state: each district is drawn and counted with its state's figure, though districts differ.`, `${of[0]}: यह पूरे राज्य का एक ही आंकड़ा है। हर ज़िला अपने राज्य के आंकड़े के साथ दिखाया और गिना गया है, हालांकि ज़िलों में फ़र्क होता है।`);
}

/** Only class k on the map, in the units of a lens's colours (app.setBand). */
export const bandOf = (k) => [k === 0 ? -Infinity : (k - 0.5) / 8, k === 8 ? Infinity : (k + 0.5) / 8];

/** The two as one lens. county: the district of each hex (world.json). `pair` marks it: its address is `two`, not `lens`;
 *  `ofDistrict` is what it says of a district (main.js lensOfDistrict). */
export function pairLens(a, b, classes, county) {
  return {
    id: `${a.id}-and-${b.id}`, pair: [a, b], ofDistrict: classes.of, classes,
    name: `${drawn(a.name)} × ${drawn(b.name)}`, icon: "nine", emoji: "▦", flat: true, format: "category", scale: "linear", domain: [0, 8], higher_is: "neutral",
    unit: pick("each in thirds of the districts", "हर एक ज़िलों की तिहाइयों में"), description: "", ramp: NINE,
    categories: NINE.map((color, k) => ({ id: String(k), name: classText(a, b, k), color })),
    values: county.map((d) => (d >= 0 ? classes.of[d] : null)),
  };
}
