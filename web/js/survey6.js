// data/nfhs6.json holds the newest health survey (NFHS-6, 2023–24, provisional). These put its two figures, stunting and births in a
// health facility, where the app expects them, in place of NFHS-5's, and add the change since. Without the file NFHS-5 stays.
const KEYS = ["stunting", "institutional_births"];

/** The lenses with the survey's in the place of their namesakes, each followed by its change. */
export function withSurvey6Lenses(lenses, survey) {
  const mine = survey?.lenses, by = (id) => mine.find((l) => l.id === id);
  if (!mine || !KEYS.every((k) => by(k) && lenses.some((l) => l.id === k)) || lenses.some((l) => l.id === `${KEYS[0]}_change`)) return lenses;
  return lenses.flatMap((l) => (KEYS.includes(l.id) ? [by(l.id), by(`${l.id}_change`)].filter(Boolean) : [l]));
}

/** counties.json with the survey's columns (its `rows` are in the order of the districts there). */
export function withSurvey6Columns(counties, survey) {
  const { columns, fields, rows } = survey || {};
  if (!counties?.rows || rows?.length !== counties.rows.length || counties.columns.includes("nfhs6_match")) return counties;
  const own = counties.columns.filter((c) => !columns.includes(c));
  // where each column of the new table comes from: [its name, is it the survey's]
  const order = counties.columns.flatMap((c) => (KEYS.includes(c) ? [[c, true], [`${c}_change`, true]] : [[c, false]]));
  order.splice(order.findIndex(([c]) => c === own.at(-1)) + 1, 0, ["nfhs6_match", true]);
  const at = order.map(([c, mine]) => [(mine ? columns : counties.columns).indexOf(c), mine]);
  const pickFrom = (theirs, ours) => at.map(([i, mine]) => (mine ? ours : theirs)[i]);
  return { ...counties, columns: order.map(([c]) => c), fields: pickFrom(counties.fields, fields), rows: counties.rows.map((r, k) => pickFrom(r, rows[k])) };
}

/** A state's row of states.json with the survey's own figures for it: none for Manipur, which was not surveyed. */
export function withSurvey6States(states, survey) {
  if (!Array.isArray(states) || !survey?.states) return states;
  const none = Object.fromEntries(KEYS.flatMap((k) => [[k, null], [`${k}_change`, null]]));
  return states.map((s) => ({ ...s, ...none, ...survey.states[s.abbr], health_year: survey.years }));
}

/** nation.json with India's own figures from the survey. */
export const withSurvey6Nation = (nation, survey) => (nation && survey?.nation ? { ...nation, nation: { ...nation.nation, ...survey.nation } } : nation);
