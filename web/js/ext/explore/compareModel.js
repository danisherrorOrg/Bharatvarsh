// The comparison without its panel: which places a name finds, how long the bars are, and the table as CSV. No DOM, so
// tests/test_explore_js.py runs it in Node.
import { csvCell } from "../advisors/core/provenance.js";

export const MAX = 4;

/** Is this figure the state's, only shared out by people (the GSDP of a city or a district)? Its length says nothing about the place. */
export const sharedOut = (field, row) => row.level !== "states" && field.source === "rbi_gsdp";

/** The length of each place's bar, 0..1, or null: a bar needs another to be compared with, and a figure of the place's own. */
export function bars(field, values, rows) {
  const ok = values.map((v, i) => field.format !== "text" && Number.isFinite(v) && !sharedOut(field, rows[i]));
  const max = Math.max(0, ...values.filter((_, i) => ok[i]).map(Math.abs));
  return values.map((v, i) => (ok[i] && max > 0 && ok.filter(Boolean).length > 1 ? Math.abs(v) / max : null));
}

/**
 * The places a typed text finds, best first. places: [{names: [normalised names], n (all of them in one text), kind, pop, rank}];
 * t: the normalised text; prefer: the kind of the other places ("s", "d" or "c"), which wins where a name is both a city's and a district's.
 */
export function findPlaces(places, t, prefer = null, max = 7) {
  if (!t) return [];
  const score = (p) => (p.names.includes(t) ? 0 : p.names.some((n) => n.startsWith(t)) ? 1 : p.n.includes(` ${t}`) ? 2 : 3);
  return places.filter((p) => p.n.includes(t)).map((p) => [score(p), p.kind === prefer ? 0 : 1, p])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2].rank - b[2].rank || b[2].pop - a[2].pop).slice(0, max).map((x) => x[2]);
}

/** The links' refs ("c:27-501400000") that name a place, each once, at most four. */
export const known = (refs, has) => [...new Set(refs)].filter(has).slice(0, MAX);

/** rows: [{group, label, unit, source, cells: [{value, year, why (it is an estimate), shared}]}]; places: their names. A row a figure. */
export function compareCsv(rows, places) {
  const head = ["Group", "Figure", "Unit", ...places.flatMap((p) => [p, `${p}: year`, `${p}: estimate`]), "Source"];
  const line = (r) => [r.group, r.label, r.unit, ...r.cells.flatMap((c) => (c.value == null ? [null, null, null] : [c.value, c.year, c.why])), r.source];
  return `\ufeff${[head, ...rows.map(line)].map((l) => l.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
