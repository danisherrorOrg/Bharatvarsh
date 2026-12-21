// Map colourings the advisors add beside the built-in lenses (lenses.json has no growth or science-jobs lens).
// Each is an ordinary lens object ({id, name, ramp, domain, scale, format, values: per cell}) that app.setLens()
// accepts; they are built once per data model and cached, so the lens dock's histogram cache stays valid.
import { fin, quantile } from "./util.js";

// Diverging: shrinking (brick) ← no change (parchment) → growing (teal). Dark ends so the extremes read on the map.
const GROWTH_RAMP = ["#7a1f2b", "#c2463d", "#e8a07a", "#efe6d2", "#8fcbb8", "#2e9c8a", "#0f5e57"];
const SCIENCE_RAMP = ["#0a1a33", "#173a6b", "#2f63a8", "#4f93d6", "#8cc2ee", "#e4f3ff"];

const cache = new WeakMap();

function memo(data, key, make) {
  let m = cache.get(data);
  if (!m) cache.set(data, (m = new Map()));
  if (!m.has(key)) m.set(key, make());
  return m.get(key);
}

const symDomain = (vals, q = 0.03) => {
  const s = vals.filter(fin).map(Math.abs).sort((a, b) => a - b);
  const d = s.length ? quantile(s, 1 - q) : 0.05;
  const r = Math.max(0.005, Math.round(d * 200) / 200); // to half a percent
  return [-r, r];
};
const robust = (vals, q = 0.02) => {
  const s = vals.filter(fin).sort((a, b) => a - b);
  return s.length ? [quantile(s, q), quantile(s, 1 - q)] : [0, 1];
};

/** Projected population growth per hex, by state (districts' counted 2001–11 growth is the decadal_growth lens). */
export function growthLens(data) {
  return memo(data, "growth", () => {
    const yrs = (data.nat.growth_years || []).join("–");
    const rows = data.levels.states.rows;
    return {
      ...stateLens(data, "growth", (abbr) => data.levels.states.byKey.get(abbr)?.v.growth ?? null, {
        name: "Projected growth", icon: "l-people", emoji: "📈", unit: "population change", format: "signed",
        domain: symDomain(rows.map((r) => r.v.growth)), ramp: GROWTH_RAMP, source: "population_projections",
        description: `Projected population change ${yrs} by state (NCP/MoHFW population projections).`,
      }),
    };
  });
}

/** Science-yield workers as a share of employed residents, per city (other hexes grey). */
export function scienceLens(data) {
  return memo(data, "science", () => {
    const { app, cellCity } = data;
    const n = app.w.grid.size, owner = app.w.raw.owner;
    const values = new Array(n).fill(null);
    const share = (c) => (fin(c.yields?.science) && c.employed > 0 ? c.yields.science / c.employed : null);
    for (const [cell, city] of cellCity) if (owner[cell] >= 0) values[cell] = share(city);
    const sci = app.data.nation?.yields?.find((y) => y.key === "science");
    return {
      id: "adv-science-share", group: "knowledge", name: "Science jobs",
      icon: "l-degrees", emoji: "🔬", unit: "of main workers", format: "pct", scale: "linear",
      domain: robust(data.levels.cities.rows.map((r) => share(r.ref))), ramp: SCIENCE_RAMP, higher_is: "neutral", source: "census2011_b04",
      description: `${sci?.label || "Science"} workers as a share of main workers, by city, 2011 (Census B-04, counted where they live). Grey hexes lie outside the cities.`,
      values,
    };
  });
}

/** A per-state value as a map lens. valueOf(abbr) → number | null. opts: {name, ramp, format, unit, description,
 *  source, emoji, icon, group, domain, higher_is, note}. */
export function stateLens(data, id, valueOf, opts = {}) {
  return memo(data, `state-${id}`, () => {
    const app = data.app;
    const n = app.w.grid.size, owner = app.w.raw.owner;
    const rows = data.levels.states.rows;
    const byIdx = rows.map((r) => valueOf(r.key));
    const values = new Array(n).fill(null);
    for (let i = 0; i < n; i++) if (owner[i] >= 0 && fin(byIdx[owner[i]])) values[i] = byIdx[owner[i]];
    return {
      id: `adv-state-${id}`, group: opts.group || "people", name: opts.name || id, icon: opts.icon || "layers", emoji: opts.emoji || "🗺️",
      unit: opts.unit || "", format: opts.format || "float", scale: "linear", domain: opts.domain || robust(byIdx, 0),
      ramp: opts.ramp || SCIENCE_RAMP, higher_is: opts.higher_is || "neutral", source: opts.source || "", description: opts.description || "",
      ...(opts.note ? { note: opts.note } : {}),
      values,
    };
  });
}
