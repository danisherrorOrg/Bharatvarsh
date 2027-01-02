// data/more_lenses.json holds the lenses of issue 25, and their figures for the districts, apart from the rest (pipeline/build/more_lenses.py).
// These put them where the app expects them; without the file the app has the lenses it had.

/** Column of a district's figure → its lens: both have one name (ext/advisors/core/provenance.js DISTRICT_LENS). */
export const MORE_COLUMNS = Object.fromEntries(["age_under15", "age_over60", "household_size", "women_school10", "women_internet", "vaccinated",
  "health_insurance", "anaemia_women", "one_room", "rented", "internet_home", "night_lights"].map((k) => [k, k]));
/** The year of each source's figures, and its name on a shared picture (app/share.js). */
export const MORE_YEARS = { nfhs6_more: "2023–24", nfhs5_anaemia: "2019–21", census2011_houses: "2010", night_lights: "2024" };
export const MORE_CREDITS = { nfhs6_more: "NFHS-6, 2023–24, provisional (IIPS)", nfhs6_women_paid: "NFHS-6, 2023–24, provisional (IIPS)", nfhs5_anaemia: "NFHS-5, 2019–21 (IIPS)",
  census2011_houses: "Census of India 2011", night_lights: "VIIRS night lights 2024 (Earth Observation Group)", rbi_social: "RBI Handbook of Statistics on Indian States", tourist_visits: "RBI Handbook of Statistics on Indian States, from the Ministry of Tourism", rbi_gsdp: "RBI Handbook of Statistics on Indian States" };

/** lenses.json with these lenses and their groups. raw: world.json. The file has the figures of India's hexes only, in the order of the
 *  hexes, and for a lens with one figure for a state the states' figures; here each gets its value for every hex. */
export function withMoreLenses(file, more, raw) {
  if (!more?.lenses || file.lenses.some((l) => l.id === more.lenses[0].id)) return file;
  const abbr = raw.states.map((s) => s.abbr ?? s.code);
  const full = ({ land, ...lens }) => {
    let n = 0;
    return { ...lens, values: raw.owner.map((o) => (o < 0 ? null : (land ? land[n++] : lens.states[abbr[o]]) ?? null)) };
  };
  const groups = [...file.groups];
  for (const { after, ...g } of more.groups) if (!groups.some((x) => x.id === g.id)) groups.splice(groups.findIndex((x) => x.id === after) + 1 || groups.length, 0, g);
  return { ...file, groups, lenses: [...file.lenses, ...more.lenses.map(full)] };
}

/** counties.json with these columns at the end (the file's `rows` are in the order of the districts there). */
export function withMoreColumns(counties, more) {
  const { columns, fields, rows } = more || {};
  if (!counties?.rows || rows?.length !== counties.rows.length || counties.columns.includes(columns[0])) return counties;
  return { ...counties, columns: [...counties.columns, ...columns], fields: [...counties.fields, ...fields], rows: counties.rows.map((r, k) => [...r, ...rows[k]]) };
}
