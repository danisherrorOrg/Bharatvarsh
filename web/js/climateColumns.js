// The climate lenses are hex by hex and counties.json has no column of them. These add one for each to the districts as they load: the mean of
// the district's hexes, the same sum as the lens's own table (ui/facts.js lensInDistrict), so that the Explorer, Compare and the CSV have them.
import { lensInDistrict } from "./ui/facts.js";

/** lens id → the years its figures describe. */
export const CLIMATE_YEARS = { rainfall: "1961–90", rainfall_recent: "1991–2020", rainfall_change: "1961–90 to 1991–2020", monsoon: "1961–90", temperature: "1961–90", temperature_recent: "1991–2020",
  warming: "1961–90 to 1991–2020", hottest: "1961–90", coldest: "1961–90" };
const LABEL = { rainfall: "Rain in a year, 1961–90 (mm)", rainfall_recent: "Rain in a year, 1991–2020 (mm)", rainfall_change: "Rain change", monsoon: "Monsoon share of the rain", temperature: "Mean temperature, 1961–90 (°C)", temperature_recent: "Mean temperature, 1991–2020 (°C)",
  warming: "Warming (°C)", hottest: "Hottest month, by day (°C)", coldest: "Coldest month, by night (°C)" };
const ORDER = ["rainfall_recent", "rainfall", "rainfall_change", "monsoon", "temperature_recent", "temperature", "warming", "hottest", "coldest"];
const DIGITS = { int: 0, float: 1, pct: 3, signed: 3 };
const ABOUT = "The mean of the district's hexes, from a coarse grid between weather stations.";

/** counties: counties.json; lenses: the lenses by id (a Map); raw: world.json. */
export function withClimateColumns(counties, lenses, raw) {
  const list = ORDER.map((id) => lenses.get(id)).filter((l) => l && Array.isArray(l.values));
  if (!counties?.rows || !list.length || counties.columns.includes(list[0].id)) return counties;
  const cells = counties.rows.map(() => []), at = counties.columns.indexOf("cell");
  raw.county.forEach((k, i) => { if (k >= 0) cells[k]?.push(i); });
  const own = (k) => (cells[k].length ? cells[k] : Number.isInteger(counties.rows[k][at]) ? [counties.rows[k][at]] : []);
  const round = (l, v) => (v == null ? null : +v.toFixed(DIGITS[l.format] ?? 2));
  const field = (l) => ({ key: l.id, label: LABEL[l.id] || l.name, format: l.format, unit: l.unit, higher_is: "neutral", source: l.source, group: "Climate", lens: l.id, description: `${String(l.description || "").split(/(?<=\.) /)[0]} ${ABOUT}` });
  return { ...counties, columns: [...counties.columns, ...list.map((l) => l.id)], fields: [...counties.fields, ...list.map(field)],
    rows: counties.rows.map((r, k) => [...r, ...list.map((l) => round(l, lensInDistrict(l, null, own(k), null)?.value ?? null))]) };
}
