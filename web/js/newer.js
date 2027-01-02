// data/newer.json holds figures newer than the census of 2011 (issue 17, pipeline/build/newer.py): the people of 2025 and the work survey of 2025.
// It is shaped like more_lenses.json, so moreLenses.js puts in its lenses and columns; these add the states' and India's own figures.
// Without the file the map has what it had.
import { pick } from "./i18n/index.js";

/** Column of a district's figure → the lens that shows it. */
export const NEWER_COLUMNS = { density_2025: "density_2025", population_2025: "density_2025" };
export const NEWER_YEARS = { ghs_pop: "2025", plfs_2025: "2025" };
export const NEWER_CREDITS = { ghs_pop: "GHS-POP R2023A, 2025 (European Commission, JRC)", plfs_2025: "PLFS 2025 (National Statistics Office)" };
/** The work figures of a state: states.json's keys once withNewerStates has run, and the ids of their lenses. */
export const WORK = ["at_work", "women_at_work", "unemployment", "youth_unemployment", "farm_workers", "graduates"];

const workLenses = (newer) => (newer?.lenses || []).filter((l) => WORK.includes(l.id));

export function withNewerStates(states, newer) {
  const lenses = workLenses(newer);
  return !Array.isArray(states) || !lenses.length ? states : states.map((s) => ({ ...s, ...Object.fromEntries(lenses.map((l) => [l.id, l.states[s.abbr] ?? null])) }));
}
export const withNewerNation = (nation, newer) => (nation && newer?.nation ? { ...nation, nation: { ...nation.nation, ...newer.nation } } : nation);

/** The states' fields of the Explorer, Compare and the ranks. F: the maker of a field there; lensById: the map's lenses. */
export const workFields = (F, lensById) => WORK.map((id) => lensById?.get(id)).filter((l) => l?.states).map((l) => F(l.id, l.name, "pct",
  { unit: l.unit, higher_is: l.higher_is, source: l.source, lens: l.id, group: "Economy", description: l.description }));
/** Rows of a state's card: [key, label, year]. */
export const WORK_ROWS = [["at_work", "People at work, age 15+"], ["women_at_work", "Women at work, age 15+"], ["unemployment", "Unemployment"], ["youth_unemployment", "Unemployment, ages 15–29"], ["farm_workers", "Workers on farms"], ["graduates", "Graduates, age 15+"]]
  .map(([key, label]) => [key, label, NEWER_YEARS.plfs_2025]);

/** The state card's section on work: a row of each figure beside India's. statRow, pct: the card's own. */
export const WORK_TITLE = pick("Work and degrees in 2025", "2025 में काम और डिग्री");
const ROW_LOOKS = { at_work: ["i-construction", null], women_at_work: ["i-construction", null], unemployment: ["unemployment", false], youth_unemployment: ["unemployment", false], farm_workers: ["y-food", null], graduates: ["l-degrees", true] };
export const workHtml = (s, india, statRow, pct) => WORK_ROWS.filter(([key]) => s[key] != null).map(([key, label]) => statRow(ROW_LOOKS[key][0], "", label, s[key], india?.[key], pct, ROW_LOOKS[key][1])).join("")
  + `<p class="muted">${pick("A sample survey, uncertain in small states: PLFS 2025, National Statistics Office.", "नमूना सर्वेक्षण, जो छोटे राज्यों में अनिश्चित है: PLFS 2025, राष्ट्रीय सांख्यिकी कार्यालय।")}</p>`;

/** What a high and a low third is called in "Two measures in one map" (ext/explore/twoWords.js). */
export const NEWER_WORDS = {
  density_2025: [["crowded in 2025", "thinly peopled in 2025"], ["2025 में घनी आबादी", "2025 में विरल आबादी"]],
  unemployment: [["more unemployment", "less unemployment"], ["बेरोज़गारी ज़्यादा", "बेरोज़गारी कम"]],
  youth_unemployment: [["more young people without work", "fewer young people without work"], ["बेरोज़गार युवा ज़्यादा", "बेरोज़गार युवा कम"]],
  at_work: [["more people at work", "fewer people at work"], ["काम करने वाले ज़्यादा", "काम करने वाले कम"]],
  women_at_work: [["more women at work", "fewer women at work"], ["काम करने वाली महिलाएं ज़्यादा", "काम करने वाली महिलाएं कम"]],
  farm_workers: [["more workers on farms", "fewer workers on farms"], ["खेतों में काम करने वाले ज़्यादा", "खेतों में काम करने वाले कम"]],
  graduates: [["more graduates", "fewer graduates"], ["स्नातक ज़्यादा", "स्नातक कम"]],
};
/** The short names of the buttons on a phone (ui/lenses.js). */
export const NEWER_SHORT = { density_2025: ["2025", "2025"], unemployment: ["Jobless", "बेरोज़गार"], youth_unemployment: ["Youth", "युवा"], at_work: ["Work", "काम"], women_at_work: ["Women", "महिलाएं"], farm_workers: ["Farms", "खेती"], graduates: ["Degrees", "स्नातक"] };
/** Why the people of 2025 are marked ≈. */
export const NOT_TOGETHER = {
  keys: ["population_2025", "density_2025"],
  text: () => pick("People of 2025 and of 2026 come from two different methods: a model that shares people out over the buildings satellites see, and the official projection of each state. Do not compare them: a lower figure for 2026 does not mean that a place shrank.",
    "2025 और 2026 के लोग दो अलग तरीक़ों से निकाले गए हैं: एक मॉडल, जो लोगों को सैटेलाइट से दिखने वाली इमारतों पर बांटता है, और हर राज्य का सरकारी अनुमान। दोनों की तुलना न करें: 2026 का कम आंकड़ा यह नहीं कहता कि जगह की आबादी घटी।"),
};
