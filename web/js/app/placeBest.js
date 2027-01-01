// The best rank of a city or a state, so that a small place has something to be proud of too (issue 43). A district's is its poster's
// (ext/picture/posterModel.js bestRanks). No DOM, so tests/test_places_js.py runs it in Node.
import { int, money, pct } from "../format.js";
import { pick, placeName } from "../i18n/index.js";

// [figure, label, in Hindi, format, year, source (sources.json), 1: the highest is best, -1: the lowest]. Nothing on religion or caste, and nothing that is only bad news.
const share = (key) => (c) => (c.employed && c.jobs?.[key] != null ? c.jobs[key] / c.employed : null);
const WORK = [["manufacturing", "factory and workshop workers", "कारख़ानों के कामगार और कारीगर"], ["trade", "shopkeepers and traders", "दुकानदार और व्यापारी"], ["transport", "transport workers", "परिवहन के कामगार"],
  ["information", "IT and communication workers", "आईटी और संचार के कामगार"], ["education_health", "teachers, doctors and nurses", "शिक्षक, डॉक्टर और नर्स"], ["accommodation", "hotel and restaurant workers", "होटल और रेस्तरां के कामगार"],
  ["construction", "builders", "निर्माण के कामगार"], ["finance_professional", "workers in finance and professional services", "वित्त और पेशेवर सेवाओं के कामगार"], ["cultivators", "farmers", "किसान"]];
const CITY = [
  [(c) => c.population, "Most people", "सबसे ज़्यादा लोग", int, "2011", 1], [(c) => c.literacy, "Highest literacy", "सबसे ज़्यादा साक्षरता", pct, "2011", 1],
  [(c) => c.sex_ratio, "Most females per 1,000 males", "प्रति 1,000 पुरुष सबसे ज़्यादा महिलाएं", int, "2011", 1],
  ...WORK.map(([key, en, hi]) => [share(key), `Largest share of ${en}`, `${hi}: सबसे बड़ा हिस्सा`, (v) => `≈ ${pct(v)}`, "2011", 1])];
const STATE = [
  ["population", "Most people", "सबसे ज़्यादा लोग", int, "2011", 1], ["literacy", "Highest literacy", "सबसे ज़्यादा साक्षरता", pct, "2011", 1], ["sex_ratio", "Most females per 1,000 males", "प्रति 1,000 पुरुष सबसे ज़्यादा महिलाएं", int, "2011", 1],
  ["tap_water", "Most homes with tap water", "नल के पानी वाले सबसे ज़्यादा घर", pct, "2010", 1], ["latrine", "Most homes with a latrine", "शौचालय वाले सबसे ज़्यादा घर", pct, "2010", 1],
  ["clean_fuel", "Most homes with clean cooking fuel", "रसोई के साफ़ ईंधन वाले सबसे ज़्यादा घर", pct, "2019–21", 1], ["sanitation", "Most people with improved sanitation", "बेहतर स्वच्छता वाले सबसे ज़्यादा लोग", pct, "2019–21", 1],
  ["institutional_births", "Most births in hospital", "अस्पताल में सबसे ज़्यादा जन्म", pct, "health", 1], ["stunting", "Fewest children too short for their age", "उम्र के हिसाब से नाटे बच्चे सबसे कम", pct, "health", -1],
  ["mpi_poor", "Fewest people in poverty (MPI)", "सबसे कम ग़रीब लोग (MPI)", pct, "2019–21", -1], ["pc_nsdp", "Highest income per person", "प्रति व्यक्ति सबसे ज़्यादा आय", money, "gdp", 1],
].map(([key, ...rest]) => [(s) => s[key], ...rest]);

function best(o, all, measures, yearOf = (y) => y) {
  const found = [];
  for (const [of, en, hi, format, year, sign] of measures) {
    const v = of(o);
    if (typeof v !== "number" || (sign > 0 && v <= 0)) continue;
    const values = all.map(of).filter((x) => typeof x === "number"), n = 1 + values.filter((x) => (x - v) * sign > 0).length;
    found.push({ label: pick(en, hi), value: format(v), year: yearOf(year), n, of: values.length, joint: values.filter((x) => x === v).length > 1 });
  }
  found.sort((a, b) => a.n / a.of - b.n / b.of); // the order of the measures decides between equals
  return found[0] && found[0].n <= found[0].of / 2 ? found[0] : null;
}
/** The best place of a city among the map's cities, or null: {label, value, year, n, of, joint}. */
export const cityBest = (c, cities) => best(c, cities, CITY);
/** … of a state or territory among those with a figure. */
export const stateBest = (s, states) => best(s, states, STATE, (y) => (y === "gdp" ? s.gdp_year : y === "health" ? s.health_year || "2019–21" : y));

const nth = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"}`;
const KIND = { district: ["districts", "ज़िलों"], city: ["cities on this map", "शहरों"], state: ["states and territories", "राज्यों और प्रदेशों"] };
/** "3rd of 734 districts", "joint 1st of 33 districts in Rajasthan". state: its name where the rank is within one. */
export const placeText = (kind, r, state = null) => pick(`${r.joint ? "joint " : ""}${nth(r.n)} of ${r.of} ${KIND[kind][0]}${state ? ` in ${state}` : ""}`,
  `${state ? placeName(state) : "भारत"} के ${r.of} ${KIND[kind][1]} में ${r.joint ? "संयुक्त " : ""}स्थान ${r.n}`);
