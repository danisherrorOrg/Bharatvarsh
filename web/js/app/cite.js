// "Cite this": one line that names what is shown, whose figures they are, and where it was seen. No DOM: tested in Node.
import { districtFacts, stateFacts } from "../ui/facts.js";

/** sources: [{title, publisher, vintage}] of sources.json; date: a Date; url: the address of the view. */
export function citation({ what, sources = [], url, date = new Date() }) {
  const day = date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const from = sources.map((s) => [s.publisher, s.title, s.vintage && !s.title.includes(s.vintage) ? s.vintage : null].filter(Boolean).join(", "));
  return `${what}. ${from.length ? `Data: ${from.join("; ")}. ` : ""}Shown by Bharatvarsh, ${url} (seen ${day}).`;
}

// Which sources (sources.json ids) the figures of a card come from: read off the same rows as the card draws (ui/facts.js), and
// the yields and industries below them. A figure that is missing (null) names no source.
const unique = (ids) => [...new Set(ids.filter(Boolean))];
const JOBS = ["production", "science", "culture"]; // the counts of workers by industry, census table B-04

export function districtSources(d, fields) {
  const facts = districtFacts(d, fields).flatMap((g) => g.rows.map((r) => r.source));
  return unique([...facts, JOBS.some((k) => d[k] != null) && "census2011_b04", d.gold != null && "rbi_gsdp"]);
}
export function stateSources(s) {
  const facts = stateFacts(s).flatMap((g) => g.rows.map((r) => r.source));
  return unique([...facts, s.growth != null && "population_projections", (s.jobs || s.yields) && "census2011_b04", s.capitals?.length && "capitals"]);
}
export function citySources(c) {
  return unique(["census2011_pca", (c.population_2026 != null || c.growth != null) && "population_projections", (c.jobs || c.yields) && "census2011_b04", c.gdp != null && "rbi_gsdp"]);
}
