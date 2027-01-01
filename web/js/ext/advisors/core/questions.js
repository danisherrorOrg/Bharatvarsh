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
];
/** Those whose level and columns are here. has(level, column) */
export const questionsFor = (levels, has) => QUESTIONS.filter((q) => levels.includes(q.level) && [q.x, q.y, ...(q.cols || []), q.top?.[0]].filter(Boolean).every((k) => has(q.level, k)));
export const questionText = (q) => pick(q.en, q.hi);

/** The first places of an order: [{name, value}]. rows: [{name, v}] that pass the question's filters. */
export function firstOf(rows, [key, dir], n = 5) {
  const s = dir === "asc" ? 1 : -1;
  return rows.filter((r) => Number.isFinite(r.v[key])).sort((a, b) => s * (a.v[key] - b.v[key])).slice(0, n).map((r) => ({ name: r.name, value: r.v[key] }));
}
