// What a lens says of every district and every state, for the prisms. A district's figure is its own where the lens draws a district column, else the
// mean of its hexes, as on its card; a state's is its own (states.json), else worked out from its districts, else the mean of its hexes. No DOM.
import { lensInDistrict } from "../../ui/facts.js";
import { DISTRICT_LENS, yearOf } from "../advisors/core/provenance.js";
import { stateFromDistricts } from "../explore/compareModel.js";

const COLUMN = Object.fromEntries(Object.entries(DISTRICT_LENS).map(([col, lens]) => [lens, col]));
// Where states.json has the lens's figure under another name.
const STATE_KEY = { urban: "urban_share", sc: "sc_share", st: "st_share" }, STATE_LAND = { forest: "forest", farmland: "crop", developed: "developed" };
const HOMES = ["electricity", "banking", "phone", "two_wheeler", "no_assets"]; // shares of households, not of people

/** Can the lens stand as prisms? Its values must be numbers, not kinds. */
export const isFigure = (lens) => Boolean(lens && lens.format !== "category" && Array.isArray(lens.domain) && !lens.live);

/** Everything the figures need, once: w: the world; counties, states: the files. → {of(lens, level) → {values, how (null: its own figure; "districts"; "hexes"), year}} */
export function createFigures(w, counties, states) {
  const { county, owner, counties: places, states: lands } = w.raw;
  const row = new Map(counties.rows.map((r) => { const o = Object.fromEntries(counties.columns.map((c, i) => [c, r[i]])); return [o.code, o]; }));
  const rows = places.map((c) => row.get(c.code) || null), stateOf = places.map((c) => lands.findIndex((s) => s.code === c.state));
  const cells = places.map(() => []), stateCells = lands.map(() => []);
  county.forEach((k, i) => { if (k >= 0) cells[k].push(i); });
  owner.forEach((s, i) => { if (s >= 0) stateCells[s].push(i); });
  rows.forEach((r, k) => { if (!cells[k].length && r?.cell != null) cells[k].push(r.cell); }); // too small for a hex of its own
  const mine = lands.map((_, s) => rows.filter((r, k) => r && stateOf[k] === s)), own = lands.map((s) => states?.find((o) => o.code === s.code) || null);
  const mean = (list, key, by) => { let a = 0, n = 0; for (const r of list) if (r[key] != null && r[by] > 0) { a += r[key] * r[by]; n += r[by]; } return n ? a / n : null; };
  const sums = new Map(), added = (s) => { if (!sums.has(s)) sums.set(s, stateFromDistricts(mine[s])); return sums.get(s).values; };

  function ofState(lens, s) {
    const o = own[s], col = COLUMN[lens.id], key = STATE_KEY[lens.id] || lens.id, land = o?.land?.[STATE_LAND[lens.id]];
    if (typeof o?.[key] === "number") return [o[key], null];
    if (typeof land === "number") return [land, null];
    if (lens.id === "density") {
      const l = mine[s].filter((r) => r.population != null && r.land_km2 > 0), km = l.reduce((a, r) => a + r.land_km2, 0);
      return [km ? l.reduce((a, r) => a + r.population, 0) / km : null, null];
    }
    if (typeof added(s)[lens.id] === "number") return [added(s)[lens.id], "districts"];
    if (col && col in (mine[s][0] || {})) return [mean(mine[s], col, HOMES.includes(col) ? "households" : "population"), "districts"];
    const v = lensInDistrict(lens, null, stateCells[s], null)?.value ?? null;
    return [v, v == null ? null : "hexes"];
  }
  function of(lens, level) {
    const list = level === "states" ? lands.map((_, s) => ofState(lens, s))
      : rows.map((r, k) => {
        // A district without the column has no figure: its hexes hold some of its neighbours' only.
        if (COLUMN[lens.id] && r && COLUMN[lens.id] in r) return [r[COLUMN[lens.id]], null];
        const v = lensInDistrict(lens, r, cells[k], null);
        return v ? [v.value, "hexes"] : [null, null];
      });
    const field = { source: lens.source, key: lens.id };
    return { values: list.map((v) => v[0]), how: list.map((v) => v[1]), year: (k) => yearOf(field, level === "districts" && rows[k] ? { v: rows[k] } : null) || { cru_cl2: "1961–90" }[lens.source] || "" };
  }
  /** The districts that no census or survey could count: their state's figure does not speak of them. */
  const uncounted = (lens, k) => rows[k]?.method == null && Boolean(COLUMN[lens.id]);
  return { of, stateOf, rows, uncounted };
}
