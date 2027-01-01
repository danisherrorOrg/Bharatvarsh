// data/nearest.json holds how far the nearest railway station, airport, seaport and hospital are. These add its lenses, in a group of their
// own, and its columns to the districts, and write the card's section. Without the file there is simply none of it.
import { esc, int } from "./format.js";
import { pick, placeName } from "./i18n/index.js";

/** The lenses' file with the distances before the group "farming" (at the end when there is none). */
export function withNearestLenses(file, near) {
  if (!near?.lenses || file.groups.some((g) => g.id === near.group.id)) return file;
  const put = (list, at, more) => (at < 0 ? [...list, ...more] : [...list.slice(0, at), ...more, ...list.slice(at)]);
  return { ...file, groups: put(file.groups, file.groups.findIndex((g) => g.id === "farming"), [near.group]),
    lenses: put(file.lenses, file.lenses.findIndex((l) => l.group === "farming"), near.lenses) };
}

/** counties.json with the distances as its last columns (nearest.json `rows` are in the order of its rows). */
export function withNearestColumns(counties, near) {
  const { columns, fields, rows } = near || {};
  if (!counties?.rows || rows?.length !== counties.rows.length || counties.columns.includes(columns[0])) return counties;
  return { ...counties, columns: [...counties.columns, ...columns], fields: [...counties.fields, ...fields], rows: counties.rows.map((r, i) => [...r, ...rows[i]]) };
}

export const km = (v) => (v == null ? "–" : `${v < 10 ? v : int(v)} ${pick("km", "किमी")}`);

const KINDS = [["near_hospital", "🏥", "Hospital", "अस्पताल"], ["near_station", "🚉", "Railway station", "रेलवे स्टेशन"], ["near_airport", "✈️", "Airport", "हवाई अड्डा"], ["near_port", "⚓", "Seaport", "समुद्री बंदरगाह"]];
const NO_RAIL = ["AN", "LD"]; // islands: the nearest station is over the sea
export const NEAREST_TITLE = pick("How far to the nearest", "सबसे पास कितनी दूर");

/** The section of a district's card (d: its row of counties.json), or "". */
export function nearestHtml(d) {
  const rows = KINDS.filter(([key]) => d[key] != null).map(([key, emoji, en, hi]) => {
    const none = key === "near_station" && NO_RAIL.includes(d.state), name = d[`${key}_name`];
    return `<div class="stat-row"><span class="sl"><span aria-hidden="true">${emoji}</span> ${pick(en, hi)}${name ? ` <small class="yr">${esc(placeName(name))}</small>` : ""}</span><span><b>${
      none ? pick("no railway on the islands", "द्वीपों पर रेल नहीं") : km(d[key])}</b></span></div>`;
  });
  return rows.length ? `${rows.join("")}<p class="muted">${pick("The average over the district's land, in a straight line. By road it is farther, in the hills much farther.",
    "ज़िले की ज़मीन का औसत, सीधी रेखा में। सड़क से दूरी ज़्यादा है, पहाड़ों में बहुत ज़्यादा।")}</p>` : "";
}
