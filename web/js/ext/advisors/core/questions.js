// Ready-made questions for the Explorer (issue 43): each sets the level, the chart, the filters and the order of the table. One with `x` is
// answered by the chart's own words (relation.js), one with `top` by the first places of the table. No DOM: Node tests it.
import { pick } from "../../../i18n/index.js";

// s: the size of the dots, c: their colour; cols: the table; filters: [column, comparison, value]; top: the order, [column, "desc" or "asc"]
export const QUESTIONS = [
  { id: "school", en: "Is there less poverty where more people can read?", hi: "जहां ज़्यादा लोग पढ़ सकते हैं, क्या वहां ग़रीबी कम है?", level: "districts", x: "literacy", y: "mpi_poor", s: "population", c: "urban" },
  { id: "income", en: "Do richer states have fewer stunted children?", hi: "क्या अमीर राज्यों में नाटे बच्चे कम हैं?", level: "states", x: "pc_nsdp", y: "stunting", s: "population", c: "literacy" },
  { id: "towns", en: "Are there fewer women where more people live in towns?", hi: "जहां ज़्यादा लोग शहरों में रहते हैं, क्या वहां महिलाएं कम हैं?", level: "districts", x: "urban", y: "sex_ratio", s: "population", c: "decadal_growth" },
  { id: "latrine", en: "Are children taller where homes have a latrine?", hi: "जहां घरों में शौचालय है, क्या वहां नाटे बच्चे कम हैं?", level: "districts", x: "latrine", y: "stunting", s: "population", c: "mpi_poor" },
  { id: "fuel", en: "Does clean cooking fuel go with living in town?", hi: "क्या रसोई का साफ़ ईंधन शहरों में ज़्यादा है?", level: "districts", x: "urban", y: "clean_fuel", s: "population", c: "mpi_poor" },
  { id: "crowded", en: "Which districts are the most crowded?", hi: "सबसे घने बसे ज़िले कौन-से हैं?", level: "districts", cols: ["state", "density", "population", "urban"], top: ["density", "desc"] },
  { id: "women", en: "Which big cities have the fewest women?", hi: "किन बड़े शहरों में महिलाएं सबसे कम हैं?", level: "cities", cols: ["states", "sex_ratio", "population"], filters: [["population", "≥", 1e6]], top: ["sex_ratio", "asc"] },
  { id: "growth", en: "Which states are growing fastest?", hi: "किन राज्यों की आबादी सबसे तेज़ बढ़ रही है?", level: "states", cols: ["growth", "population", "population_2026"], top: ["growth", "desc"] },
  { id: "business", en: "Rich, growing, urban districts (for a business)", hi: "अमीर, बढ़ते, शहरी ज़िले (कारोबार के लिए)", level: "districts", cols: ["state", "strength", "car", "decadal_growth", "urban", "population"],
    filters: [["car", "≥", 0.05], ["decadal_growth", "≥", 0.17], ["urban", "≥", 0.4]], top: ["strength", "asc"], metros: true,
    note: ["Districts above about India's average in homes with a car (2010), growth of people (2001–11) and people in towns (2011), in the order of their places in all three added up. No income is published for districts, so cars stand for rich. The figures are old: check a place before you decide.",
      "वे ज़िले जो कार वाले घरों (2010), आबादी की वृद्धि (2001–11) और शहरी लोगों (2011) में भारत के औसत से लगभग ऊपर हैं, तीनों में उनके स्थान जोड़कर बने क्रम में। ज़िलों की आय प्रकाशित नहीं होती, इसलिए अमीरी की जगह कारें ली गई हैं। आंकड़े पुराने हैं: फ़ैसले से पहले जगह को जांच लें।"] },
];

/** A filter's value that stands for a list: the districts of the eight cities with the most people. */
export const BIG_METROS = "the 8 biggest metros";
export const bigMetros = (cities, n = 8) => [...cities].sort((a, b) => (b.v.population || 0) - (a.v.population || 0)).slice(0, n).map((r) => r.name);

const THREE = ["car", "decadal_growth", "urban"];
/** The combined rank: each district's place (1 = most) in the three figures added up, and the sums put in order. One without a figure has none. */
export function strengthOf(rows) {
  const have = rows.filter((r) => THREE.every((k) => Number.isFinite(r.v[k])));
  const place = (of, sign) => { const s = have.map((r) => sign * of(r)).sort((a, b) => a - b); return (r) => s.indexOf(sign * of(r)) + 1; };
  const places = THREE.map((k) => place((r) => r.v[k], -1)), sums = new Map(have.map((r) => [r, places.reduce((a, p) => a + p(r), 0)]));
  const last = place((r) => sums.get(r), 1);
  return new Map(have.map((r) => [r, last(r)]));
}
/** … as a column of the districts, once. */
export function addStrength({ districts }) {
  if (!districts || districts.field("strength") || !THREE.every((k) => districts.field(k))) return;
  const all = strengthOf(districts.rows);
  for (const r of districts.rows) r.v.strength = all.get(r) ?? null;
  districts.addFields([{ key: "strength", label: "Place in cars, growth and towns together", format: "int", unit: `of ${all.size} districts, 1 = first`, higher_is: "neutral", source: "census2011_pca", lens: null, group: "Prosperity", derived: true,
    description: "The district's place in homes with a car (2010), growth of people (2001–11) and people in towns (2011), the three places added up and put in order. Worked out here: no income is published for districts." }]);
}

/** Those whose level and columns are here. has(level, column) */
export const questionsFor = (levels, has) => QUESTIONS.filter((q) => levels.includes(q.level) && [q.x, q.y, ...(q.cols || []), q.top?.[0]].filter(Boolean).every((k) => has(q.level, k)));
export const questionText = (q) => pick(q.en, q.hi);

/** The first places of an order: [{name, value}]. rows: [{name, v}] that pass the question's filters. */
export function firstOf(rows, [key, dir], n = 5) {
  const s = dir === "asc" ? 1 : -1;
  return rows.filter((r) => Number.isFinite(r.v[key])).sort((a, b) => s * (a.v[key] - b.v[key])).slice(0, n).map((r) => ({ name: r.name, value: r.v[key] }));
}
