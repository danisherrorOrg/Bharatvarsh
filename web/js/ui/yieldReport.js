// Top-bar reports: click a national stat (population, a yield, literacy) for a strategy-game dropdown with its
// definition, what makes it up, and state / city leaderboards.
//
// The first half is pure data (statDefs, buildReport): plain objects from nation.json, states.json, cities.json and
// lenses.json, no DOM, so it is easy to check from the console (`window.__app.reports`). The second half renders.
import { compact, count3, esc, int, millionsShown, money, moneyCell, pct, rupees, setMillions, setUsdShown, usd, usdShown, USD_RATE, yieldCounts } from "../format.js";
import { hasIcon } from "../icons.js";
import { icon, glyph } from "./icon.js";
import { DISTRICT_ICON } from "./infoPanel.js";
import { myState } from "../app/myState.js";
import { lang, pick } from "../i18n/index.js";

export const CITY_MIN = 250000; // cities in the specialisation and literacy rankings
const TOP = 8;
const GDP_ROWS = 8; // industries shown before "Show all"
// A related map lens for some reports (shown only when lenses.json has it). These are related measures, not the
// report's own total, and the button says so.
// Yield → the lenses.json lens that maps it best (Gold, GSDP, is per state and has no hex lens).
const LENS_FOR = { population: "density", food: "farmland", literacy: "literacy" };
// The advisor dashboard (ext/advisors) that explores each report further; `industry` preselects the Economy
// advisor's specialisation ranking. Buttons show only when the advisors extension is installed.
const ADVISOR_FOR = {
  population: [{ id: "people", label: "People" }],
  gold: [{ id: "economy", label: "Economy" }],
  food: [{ id: "land", label: "Land" }, { id: "economy", label: "Economy (farm labour)", industry: "agri_labourers" }],
  production: [{ id: "economy", label: "Economy (manufacturing)", industry: "manufacturing" }, { id: "energy", label: "Energy & Resources" }],
  science: [{ id: "knowledge", label: "Knowledge" }],
  culture: [{ id: "economy", label: "Economy (other services)", industry: "other_services" }],
  literacy: [{ id: "knowledge", label: "Knowledge" }],
};
// The measure of "India in the world" (ext/explore/indiaWorld.js) nearest to each report; the others open its table.
const WORLD_FOR = { population: "population", gold: "gdp", food: "cereals", science: "articles" };
const advisorApp = () => (typeof window !== "undefined" && window.__app?.hasMode?.("advisor") ? window.__app : null);

const fin = Number.isFinite;
const ratio = (a, b) => (fin(a) && fin(b) && b > 0 ? a / b : null);
export const signedPct = (g, d = 1) => (fin(g) ? `${g >= 0 ? "+" : "−"}${Math.abs(g * 100).toFixed(d)}%` : "–");

// Formats a value of a stat ("inr" → ₹, "rate" → %, anything else → compact count).
const isMoney = (def) => def.unit === "inr";
export function fmtStat(def, v) {
  if (!fin(v)) return "–";
  if (isMoney(def)) return moneyCell(v);
  if (def.unit === "rate") return pct(v);
  return compact(v);
}

// Every top-bar stat in display order: population, the yields from nation.json, literacy.
export function statDefs(nation) {
  const n = nation?.nation || {};
  const yields = (nation?.yields || []).map((y) => ({
    key: y.key,
    label: y.label,
    name: y.key === "gold" ? `${y.label} (GSDP)` : y.label,
    color: y.color,
    yield: y,
    unit: y.unit,
    description: y.description || "",
    source: y.key === "gold" ? nation.gdp_vintage || nation.vintage || "" : nation.vintage || "",
    value: y.key === "gold" ? n.gdp ?? n.yields?.gold ?? null : n.yields?.[y.key] ?? null,
  }));
  return [
    {
      key: "population", label: "Population", name: "Population", color: "#e8dcc0", iconId: "pop", emoji: "👥", unit: "people",
      description: "Residents counted on 1 March 2011, the newest census.", source: nation?.vintage || "", value: n.population ?? null,
    },
    ...yields,
    {
      key: "literacy", label: "Literacy", name: "Literacy", color: "#e8dcc0", iconId: "l-degrees", emoji: "📖",
      unit: "rate", description: "People aged 7 and over who can read and write in any language, 2011.", source: nation?.vintage || "", value: n.literacy ?? null,
    },
  ];
}

const industryLabel = (nation, k, gdp = false) => {
  const full = (gdp ? nation.gdp_industries?.[k] : null) || nation.industries?.[k] || k;
  return { label: full.replace(/\s*\(.*\)\s*$/, ""), full };
};
const industryIcon = (k) => (hasIcon(`i-${k}`) ? `i-${k}` : null);

// Areas the leaderboards rank: states (index into states.json = world.json states) and cities.
function areas(states, cities) {
  const st = (Array.isArray(states) ? states : [])
    .map((o, i) => (o ? { kind: "state", ref: i, name: o.name || o.abbr || "?", sub: o.abbr || "", o } : null))
    .filter(Boolean);
  const ct = (Array.isArray(cities) ? cities : [])
    .filter(Boolean)
    .map((c) => ({ kind: "city", ref: c.id, name: c.name, sub: (c.states || []).join("–"), o: c }));
  return { st, ct };
}

// Top TOP rows by valueOf(o), and my state's (app/myState.js) when it is not among them; null values are skipped. opts: {asc, min (population), fmt, exact (full-precision
// text for the row's tooltip), subOf}
function rank(list, valueOf, { asc = false, min = 0, fmt = count3, exact = int, subOf = null } = {}) {
  return list
    .filter((r) => !min || (r.o.population ?? 0) >= min)
    .map((r) => ({ r, v: valueOf(r.o) }))
    .filter((x) => fin(x.v))
    .sort((a, b) => (asc ? a.v - b.v : b.v - a.v))
    .map(({ r, v }, i) => ({ r, v, i })).filter(({ r, i }) => i < TOP || (r.kind === "state" && r.o.abbr === myState())) // the chosen state, too, at its own place
    .map(({ r, v, i }) => ({ rank: i + 1, kind: r.kind, ref: r.ref, name: r.name, sub: subOf ? subOf(r.o) : r.sub, value: v, text: fmt(v), exact: exact ? exact(v) : "" }));
}

// Sorted [{r, v}] of every area with a value (for extremes and medians).
function sorted(list, valueOf, min = 0) {
  return list
    .filter((r) => !min || (r.o.population ?? 0) >= min)
    .map((r) => ({ r, v: valueOf(r.o) }))
    .filter((x) => fin(x.v))
    .sort((a, b) => b.v - a.v);
}

/**
 * The report for one stat, as plain data:
 * {key, def, total, totalText, context: [str], definition, source,
 *  breakdown: {title, note, groups: [{title, rows: [{label, full, iconId, emoji, value, text, sub, tone, strong}]}],
 *              collapseAfter} | null,
 *  boards: {note, modes: [{id, label, hint, states: [row], cities: [row]}]},   row: {rank, kind, ref, name, sub, value, text}
 *  lens: {id, name} | null}
 */
export function buildReport(key, { nation, states, cities, lenses, lensVintage } = {}) {
  const def = statDefs(nation).find((d) => d.key === key);
  if (!def) return null;
  const n = nation.nation || {};
  const { st, ct } = areas(states, cities);
  const fmt = (v) => fmtStat(def, v);
  const rep = {
    key, def, total: def.value, totalText: fmt(def.value), context: [], definition: def.description, source: def.source,
    breakdown: null, boards: { note: "", modes: [] }, lens: null,
  };
  const lensId = LENS_FOR[key];
  const lens = lensId && Array.isArray(lenses) ? lenses.find((l) => l.id === lensId) : null;
  if (lens) {
    const vintage = lens.source && /^census2011/i.test(lens.source) ? "Census 2011" : "";
    rep.lens = { id: lens.id, name: lens.name || lens.id, unit: lens.unit || "", vintage };
  }

  if (key === "population") reportPopulation(rep, n, st, ct);
  else if (key === "literacy") reportLiteracy(rep, n, st, ct);
  else if (isMoney(def)) reportGold(rep, nation, n, st, ct);
  else reportJobs(rep, def, nation, n, st, ct);
  return rep;
}

function reportPopulation(rep, n, st, ct) {
  const yrs = Array.isArray(n.growth_years) && n.growth_years.length === 2 ? n.growth_years : null;
  const span = yrs ? `${yrs[0]}–${yrs[1]}` : "";
  if (fin(n.population_2026)) rep.context.push(`≈ ${compact(n.population_2026)} in 2026, projected${fin(n.growth) ? ` (${signedPct(n.growth)} since ${yrs?.[0] ?? 2011})` : ""}`);
  if (fin(n.urban_share)) rep.context.push(`${pct(n.urban_share)} live in towns`);
  const emp = ratio(n.employed, n.population);
  if (emp != null) rep.context.push(`${compact(n.employed)} main workers, ${pct(emp)} of residents`);

  const g = (o) => o.growth;
  const row = (x) => ({ label: x.r.name, value: x.v, text: signedPct(x.v), tone: x.v >= 0 ? "good" : "bad" });
  const groups = [];
  if (fin(n.growth)) groups.push({ rows: [{ label: "India", value: n.growth, text: signedPct(n.growth), tone: n.growth >= 0 ? "good" : "bad", strong: true }] });
  const list = sorted(st, g);
  if (list.length >= 6) {
    const bottom = list.slice(-3).reverse();
    groups.push({ title: "Fastest-growing states", rows: list.slice(0, 3).map(row) });
    groups.push({ title: bottom.every((x) => x.v < 0) ? "Shrinking states" : "Slowest-growing states", rows: bottom.map(row) });
  }
  if (groups.length) rep.breakdown = { title: `Projected change ${span} ≈`, note: "Official projections (NCP/MoHFW, 2020), not a count. There are none for cities.", groups };

  rep.boards.modes = [
    { id: "abs", label: "Largest", hint: "People counted in 2011.", states: rank(st, (o) => o.population), cities: rank(ct, (o) => o.population) },
    { id: "rel", label: "Fastest growing", hint: `Projected change ${span} ≈.`, states: rank(st, g, { fmt: signedPct, exact: (v) => signedPct(v, 2) }), cities: [],
      noCities: "there are no official projections for cities" },
  ];
}

function reportLiteracy(rep, n, st, ct) {
  const f = (o) => o.literacy;
  if (fin(n.literacy)) rep.context.push(`About 1 in ${Math.round(1 / (1 - n.literacy))} people aged 7 and over could not read and write`);
  const ss = sorted(st, f);
  if (ss.length >= 2) rep.context.push(`States and UTs range from ${pct(ss.at(-1).v)} to ${pct(ss[0].v)}`);

  const tone = (v) => (!fin(n.literacy) || Math.abs(v / n.literacy - 1) < 0.03 ? null : v < n.literacy ? "bad" : "good");
  const row = (label, x) => ({ label: `${label}: ${x.r.name}`, sub: x.r.kind === "city" ? x.r.sub : "", value: x.v, text: pct(x.v), tone: tone(x.v) });
  const spread = (list) => (list.length >= 3 ? [row("Highest", list[0]), row("Median", list[Math.floor(list.length / 2)]), row("Lowest", list.at(-1))] : []);
  const groups = [];
  if (fin(n.literacy)) groups.push({ rows: [{ label: "India", value: n.literacy, text: pct(n.literacy), strong: true }] });
  const sRows = spread(ss), cRows = spread(sorted(ct, f, CITY_MIN));
  if (sRows.length) groups.push({ title: "States & UTs", rows: sRows });
  if (cRows.length) groups.push({ title: `Cities of ${compact(CITY_MIN)}+`, rows: cRows });
  if (groups.length) rep.breakdown = { title: "Spread", groups };

  const cityHint = `Cities of ${compact(CITY_MIN)}+ people.`;
  const o = { fmt: pct, exact: (v) => pct(v, 2) };
  rep.boards.modes = [
    { id: "abs", label: "Highest", hint: "", cityHint, states: rank(st, f, o), cities: rank(ct, f, { ...o, min: CITY_MIN }) },
    { id: "rel", label: "Lowest", hint: "", cityHint, states: rank(st, f, { ...o, asc: true }), cities: rank(ct, f, { ...o, asc: true, min: CITY_MIN }) },
  ];
}

function reportGold(rep, nation, n, st, ct) {
  const gdp = (o) => o.gdp ?? o.yields?.gold ?? null;
  const year = n.gdp_year || "";
  // GSDP is for a recent year but the census count is 2011: per person uses the projected 2026 population when the
  // area has one, and says so.
  const residents = (o) => (fin(o.population_2026) ? o.population_2026 : o.population);
  const popYear = fin(n.population_2026) ? 2026 : fin(nation.year) ? nation.year : null;
  const years = year && popYear ? `${year} GSDP ÷ ${popYear} residents` : "GSDP ÷ residents";
  const pp = ratio(rep.total, residents(n));
  if (pp != null) rep.context.push(`${money(pp)} per person (${years})`);
  if (year) rep.context.push(`Year ${year}, current prices`);
  if (fin(n.gdp_states)) rep.context.push(`Sum of the ${n.gdp_states} states/UTs that report ${year || "GSDP"}`);

  const rows = Object.entries(n.gdp_by_industry || {})
    .filter(([, v]) => fin(v))
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => {
      const { label, full } = industryLabel(nation, k, true);
      const s = ratio(v, rep.total);
      return { label, full, iconId: industryIcon(k), emoji: DISTRICT_ICON[k] || "•", value: v, text: money(v), sub: s != null ? pct(s) : "" };
    });
  if (rows.length) rep.breakdown = { title: "GSDP by industry", groups: [{ rows }], collapseAfter: GDP_ROWS };

  // A city's Gold is its state's GSDP shared out by population (see the yield's description), so a city has no
  // figure of its own to rank: both rankings cover states only.
  const noCities = "no GDP is published for cities. A share of the state's figure by people would only rank them by size and by state";
  rep.boards.modes = [
    {
      id: "abs", label: "Largest GSDP", hint: "", noCities,
      states: rank(st, gdp, { fmt: money, exact: rupees }), cities: [],
    },
    {
      id: "rel", label: "Per person", hint: `Per capita Net State Domestic Product, current prices (RBI).`, noCities,
      states: rank(st, (o) => o.pc_nsdp ?? null, { fmt: money, exact: rupees }), cities: [],
    },
  ];
}

function reportJobs(rep, def, nation, n, st, ct) {
  const key = def.key;
  const nShare = ratio(rep.total, n.employed);
  if (nShare != null) rep.context.push(`${pct(nShare)} of the ${compact(n.employed)} main workers`);
  const per1k = ratio(rep.total, n.population);
  if (per1k != null) rep.context.push(`${Math.round(per1k * 1000)} per 1,000 residents`);

  const inds = Array.isArray(def.yield?.industries) ? def.yield.industries : [];
  const rows = inds
    .map((k) => {
      const v = n.jobs?.[k];
      if (!fin(v)) return null;
      const { label, full } = industryLabel(nation, k);
      const s = ratio(v, n.employed);
      const sub = s != null ? `${pct(s)} of main workers` : "";
      return { label, full, iconId: industryIcon(k), emoji: DISTRICT_ICON[k] || "•", value: v, text: compact(v), sub };
    })
    .filter(Boolean)
    .sort((a, b) => b.value - a.value);
  if (rows.length) rep.breakdown = { title: "Workers by industry", note: "Main workers in 2011, where they live.", groups: [{ rows }] };

  const y = (o) => o.yields?.[key];
  const lq = (o) => (nShare ? ratio(ratio(y(o), o.employed), nShare) : null);
  const shareSub = (o) => {
    const s = ratio(y(o), o.employed);
    return s != null ? `${pct(s)} of workers` : "";
  };
  const fmtLq = (v) => `×${v.toFixed(2)}`;
  const exactLq = (v) => `×${v.toFixed(3)}`;
  rep.boards.modes = [
    { id: "abs", label: "Most workers", states: rank(st, y), cities: rank(ct, y) },
    {
      id: "rel", label: "Specialisation",
      hint: `Share of the area's main workers in ${def.label} jobs ÷ India's share (${pct(nShare)}).`,
      cityHint: `Share of the area's main workers in ${def.label} jobs ÷ India's share (${pct(nShare)}); cities (≈) of ${compact(CITY_MIN)}+ people.`,
      states: rank(st, lq, { fmt: fmtLq, exact: exactLq, subOf: shareSub }), cities: rank(ct, lq, { fmt: fmtLq, exact: exactLq, subOf: shareSub, min: CITY_MIN }),
    },
  ];
}

// ---------------------------------------------------------------------------------------------------------------
// DOM

// A yield's report is titled by what its number counts, as under the button that opens it ("Farm workers", not "Food").
const titleOf = (def) => (!def.yield ? def.name : def.key === "gold" ? "GDP of the states" : yieldCounts(def.key).replace(/^./, (c) => c.toUpperCase()) || def.name);
const defIcon = (def, size) => (def.yield ? glyph(def.yield, size) : icon(def.iconId, def.emoji, { size }));

function barsHtml(bd, expanded) {
  const all = bd.groups.flatMap((g) => g.rows);
  const max = Math.max(0, ...all.map((r) => Math.abs(r.value)));
  let shown = 0;
  const limit = bd.collapseAfter && !expanded ? bd.collapseAfter : Infinity;
  const groups = bd.groups
    .map((g) => {
      const rows = g.rows
        .filter(() => shown++ < limit)
        .map((r) => {
          const w = max > 0 ? (Math.abs(r.value) / max) * 100 : 0;
          const ic = r.iconId || r.emoji ? `<span class="yr-bic" aria-hidden="true">${icon(r.iconId, r.emoji, { size: 15 })}</span>` : "";
          const tip = [r.full || r.label, r.sub, r.text].filter(Boolean).join(" · ");
          return `<div class="yr-bar${r.strong ? " strong" : ""}${ic ? "" : " noic"}" title="${esc(tip)}">
            ${ic}<span class="yr-bl">${esc(r.label)}${r.sub ? ` <span class="muted">${esc(r.sub)}</span>` : ""}</span>
            <span class="yr-bv${r.tone ? " " + r.tone : ""}">${esc(r.text)}</span>
            <span class="yr-track"><i class="${r.tone || ""}" style="width:${w.toFixed(1)}%"></i></span></div>`;
        })
        .join("");
      if (!rows) return "";
      return `${g.title ? `<h4>${esc(g.title)}</h4>` : ""}${rows}`;
    })
    .join("");
  const more = bd.collapseAfter && all.length > bd.collapseAfter
    ? `<button class="yr-more" data-more aria-expanded="${expanded}">${expanded ? "Show fewer" : `Show all ${all.length}`}</button>` : "";
  return groups + more;
}

function boardHtml(rows, why = "") {
  if (!rows?.length) return `<p class="muted yr-empty">No data${why ? `: ${esc(why)}` : ""}.</p>`;
  const max = Math.max(0, ...rows.map((r) => Math.abs(r.value)));
  return `<ol class="yr-list">${rows
    .map((r) => {
      const w = max > 0 ? (Math.abs(r.value) / max) * 100 : 0;
      const tip = `Open ${r.name}${r.exact && r.exact !== r.text ? ` (${r.exact})` : ""}`;
      return `<li><button class="yr-row" data-kind="${r.kind}" data-ref="${esc(r.ref)}" title="${esc(tip)}">
        <span class="yr-rk">${r.rank}</span>
        <span class="yr-nm">${esc(r.name)}${r.sub ? ` <span class="muted">${esc(r.sub)}</span>` : ""}</span>
        <span class="yr-v">${esc(r.text)}</span>
        <span class="yr-track"><i style="width:${w.toFixed(1)}%"></i></span></button></li>`;
    })
    .join("")}</ol>`;
}

/**
 * Wire the top-bar buttons (rendered by topbar.js with data-report="<key>") to the dropdown #yield-report.
 * opts: {nation, states, cities, lenses (array), lensVintage, onState(index), onCity(city), onLens(lensId), onUsd(reportKey)}
 */
export function initYieldReports(opts) {
  const bar = document.getElementById("yields");
  const pop = document.getElementById("yield-report");
  const none = { open() {}, close() {}, toggle() {}, get isOpen() { return false; }, build: () => null };
  if (!bar || !pop) return none;
  const data = { nation: opts.nation, states: opts.states, cities: opts.cities, lenses: opts.lenses, lensVintage: opts.lensVintage };
  const cityById = new Map((opts.cities || []).map((c) => [String(c.id), c]));
  const cache = new Map();
  const build = (key) => {
    const id = `${key} ${myState()}`;
    if (!cache.has(id)) cache.set(id, buildReport(key, data));
    return cache.get(id);
  };
  let current = null; // {key, btn, rep}
  let tab = opts.states?.length ? "states" : "cities"; // remembered across reports
  let mode = "abs";
  let expanded = false;

  const buttons = () => [...bar.querySelectorAll("[data-report]")];
  const isMobile = () => matchMedia("(max-width: 700px)").matches;

  function position() {
    if (!current) return;
    const top = document.getElementById("topbar")?.getBoundingClientRect().bottom ?? 40;
    pop.style.top = Math.round(top) + (isMobile() ? 0 : 6) + "px";
    if (isMobile()) {
      pop.style.left = "";
      return;
    }
    const r = current.btn.getBoundingClientRect();
    const w = pop.offsetWidth || 440;
    const left = Math.max(8, Math.min(innerWidth - w - 8, r.left - 14));
    pop.style.left = Math.round(left) + "px";
  }

  // A ranking with nothing in the open tab (a city has no GSDP per person of its own) is not offered there.
  const fitMode = (modes) => {
    if (!modes.find((x) => x.id === mode)?.[tab].length) mode = modes.find((x) => x[tab].length)?.id || mode;
  };

  function render() {
    const { rep } = current;
    const def = rep.def;
    const modes = rep.boards.modes;
    if (!modes.some((m) => m.id === mode)) mode = modes[0]?.id || "abs";
    const hasStates = modes.some((x) => x.states.length), hasCities = modes.some((x) => x.cities.length || x.noCities);
    if (tab === "states" && !hasStates && hasCities) tab = "cities";
    fitMode(modes);
    const m = modes.find((x) => x.id === mode);
    pop.style.setProperty("--yc", def.color || "var(--gold-bright)");
    pop.innerHTML = `
      <div class="yr-head">
        <span class="yr-ic" style="color:${esc(def.color)}">${defIcon(def, 26)}</span>
        <div class="yr-titles"><div class="yr-kind">${def.yield ? `National report · ${esc(def.name)}` : "National report"}</div><h2 id="yr-title">${esc(titleOf(def))}</h2></div>
        <button class="icon-btn yr-close" aria-label="Close report (Esc)" title="Close (Esc)">${icon("close", "✕", { size: 12 })}</button>
      </div>
      <div class="yr-total"><b style="color:${esc(def.color)}">${esc(rep.totalText)}${isMoney(def) && usdShown() && fin(rep.total) ? `<small>${esc(usd(rep.total))}</small>` : ""}</b>
        ${rep.context.length ? `<ul class="yr-ctx">${rep.context.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}</div>
      ${rep.definition ? `<p class="yr-def">${esc(rep.definition)}</p>` : ""}
      ${rep.source ? `<div class="yr-src">Source: ${esc(rep.source)}</div>` : ""}
      ${isMoney(def) ? usdSwitchHtml() : ""}${millionsHtml()}
      ${rep.breakdown ? `<section class="yr-sec"><h3>${esc(rep.breakdown.title)}</h3>
        ${rep.breakdown.note ? `<p class="yr-note">${esc(rep.breakdown.note)}</p>` : ""}
        <div class="yr-bars">${barsHtml(rep.breakdown, expanded)}</div></section>` : ""}
      ${modes.length ? `<section class="yr-sec"><h3>Leaderboards</h3>
        <div class="yr-controls">
          <div class="yr-tabs" role="tablist" aria-label="Areas">
            <button role="tab" id="yr-tab-states" data-tab="states" aria-controls="yr-board" aria-selected="${tab === "states"}" tabindex="${tab === "states" ? 0 : -1}" ${hasStates ? "" : "disabled"}>States &amp; UTs</button>
            <button role="tab" id="yr-tab-cities" data-tab="cities" aria-controls="yr-board" aria-selected="${tab === "cities"}" tabindex="${tab === "cities" ? 0 : -1}" ${hasCities ? "" : "disabled"}>Cities</button>
          </div>
          ${modes.length > 1 ? `<div class="yr-modes" role="group" aria-label="Ranking">${modes
            .map((x) => `<button data-mode="${x.id}" aria-pressed="${x.id === mode}"${x[tab].length ? "" : " hidden"}>${esc(x.label)}</button>`).join("")}</div>` : ""}
        </div>
        <p class="yr-note yr-hint">${esc(hintText(m))}</p>
        <div id="yr-board" role="tabpanel" aria-labelledby="yr-tab-${tab}">${boardHtml(m?.[tab], tab === "cities" ? m?.noCities : "")}</div></section>` : ""}
      ${rep.lens ? `<div class="yr-foot"><p class="yr-note yr-lens-note">Related measure, not this total: ${esc(rep.lens.unit || rep.lens.name)}${rep.lens.vintage ? ` (${esc(rep.lens.vintage)})` : ""}.</p>
        <button class="btn yr-lens" data-lens="${esc(rep.lens.id)}">${icon("layers", "🗺️", { size: 14 })}Related map: ${esc(rep.lens.name)} lens</button></div>` : ""}
      ${window.__app?.explore?.world ? `<div class="yr-foot"><button class="btn" data-world="${WORLD_FOR[rep.key] || ""}">${icon("globe", "", { size: 14 })}${pick("India in the world", "दुनिया में भारत")}</button></div>` : ""}
      ${advisorButtons(rep.key)}`;
  }

  // The US$ switch, with its dated rate beside it. Every panel formats its own money, so a change reloads the page
  // (the address bar keeps the view) and main.js opens this report again.
  const usdSwitchHtml = () => `<label class="yr-usd"><input type="checkbox" data-usd${usdShown() ? " checked" : ""}> <span>Show US$ beside ₹ in panels and reports
    <small>US$1 = ₹${USD_RATE.inr.toFixed(2)}, <a href="${esc(USD_RATE.url)}" target="_blank" rel="noopener">${esc(USD_RATE.source)}</a>, ${esc(USD_RATE.date)}. The same rate is used for every year. The top bar, map, tables and charts stay in ₹.</small></span></label>`;
  const millionsHtml = () => (lang() === "en" ? `<label class="yr-usd"><input type="checkbox" data-millions${millionsShown() ? " checked" : ""}> <span>Count in millions and billions, not lakh and crore
    <small>1 million = 10 lakh, 1 billion = 100 crore.</small></span></label>` : "");
  pop.addEventListener("change", (e) => {
    if (!e.target.matches("[data-usd], [data-millions]")) return;
    "usd" in e.target.dataset ? setUsdShown(e.target.checked) : setMillions(e.target.checked);
    opts.onUsd?.(current.key);
  });

  // "Open advisor" buttons (ext/advisors): a full dashboard on the report's subject.
  function advisorButtons(key) {
    const list = advisorApp() ? ADVISOR_FOR[key] || [] : [];
    if (!list.length) return "";
    return `<div class="yr-foot yr-councils">${list.map((a) => `<button class="btn yr-advisor" data-advisor="${esc(a.id)}"${a.industry ? ` data-industry="${esc(a.industry)}"` : ""}
      title="Open the ${esc(a.label.replace(/ \(.*\)$/, ""))} advisor: charts, tables and the map linked together">${icon("g-people", "👥", { size: 14 })}Open advisor: ${esc(a.label)}</button>`).join("")}</div>`;
  }

  // The ranking's hint.
  function hintText(m) {
    return (tab === "cities" && m?.cityHint) || m?.hint || "";
  }

  // Re-render the leaderboard only (keeps focus on the control that changed it).
  function renderBoard() {
    const modes = current.rep.boards.modes;
    fitMode(modes);
    const m = modes.find((x) => x.id === mode);
    pop.querySelectorAll("[data-tab]").forEach((b) => {
      const on = b.dataset.tab === tab;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
    });
    pop.querySelectorAll("[data-mode]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
      b.hidden = !modes.find((x) => x.id === b.dataset.mode)?.[tab].length;
    });
    const hint = pop.querySelector(".yr-hint");
    if (hint) hint.textContent = hintText(m);
    const board = pop.querySelector("#yr-board");
    if (board) {
      board.setAttribute("aria-labelledby", `yr-tab-${tab}`);
      board.innerHTML = boardHtml(m?.[tab], tab === "cities" ? m?.noCities : "");
    }
  }

  function open(key, btn) {
    const rep = build(key);
    if (!rep) return;
    if (current && current.btn !== btn) current.btn.setAttribute("aria-expanded", "false");
    if (!current || current.key !== key) {
      expanded = false;
      mode = "abs"; // each report opens on its main ranking; the States / Cities tab is remembered
    }
    current = { key, btn, rep };
    for (const b of buttons()) b.classList.toggle("open", b === btn);
    document.body.classList.add("report-open"); // on a phone the strip of figures shows now (style.css)
    btn.setAttribute("aria-expanded", "true");
    pop.setAttribute("aria-labelledby", "yr-title");
    render();
    pop.hidden = false;
    pop.scrollTop = 0;
    position();
    // Keep the anchor visible when the bar has scrolled (narrow screens).
    btn.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    pop.focus({ preventScroll: true });
  }

  function close(restoreFocus = true) {
    if (!current) return;
    const { btn } = current;
    btn.setAttribute("aria-expanded", "false");
    btn.classList.remove("open");
    document.body.classList.remove("report-open");
    current = null;
    pop.hidden = true;
    pop.innerHTML = "";
    if (restoreFocus) (btn.getClientRects().length ? btn : document.getElementById("btn-explore"))?.focus();
  }

  bar.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-report]");
    if (!btn) return;
    if (current?.btn === btn) close();
    else open(btn.dataset.report, btn);
  });

  pop.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t || !current) return;
    if (t.classList.contains("yr-close")) return close();
    if (t.dataset.tab) {
      tab = t.dataset.tab;
      return renderBoard();
    }
    if (t.dataset.mode) {
      mode = t.dataset.mode;
      return renderBoard();
    }
    if (t.hasAttribute("data-more")) {
      expanded = !expanded;
      const bars = pop.querySelector(".yr-bars");
      if (bars) bars.innerHTML = barsHtml(current.rep.breakdown, expanded);
      pop.querySelector("[data-more]")?.focus();
      return;
    }
    if (t.dataset.world != null) {
      close(false);
      return window.__app.explore.world.open(t.dataset.world);
    }
    if (t.dataset.advisor) {
      const app = advisorApp();
      const params = { id: t.dataset.advisor, ...(t.dataset.industry ? { industry: t.dataset.industry } : {}) };
      close(false);
      return app?.setMode("advisor", params);
    }
    if (t.dataset.lens) {
      const id = t.dataset.lens;
      close();
      return opts.onLens?.(id);
    }
    if (t.dataset.kind === "state") {
      close(false);
      return opts.onState?.(Number(t.dataset.ref));
    }
    if (t.dataset.kind === "city") {
      const city = cityById.get(t.dataset.ref);
      if (!city) return close();
      close(false);
      return opts.onCity?.(city);
    }
  });

  // The report is a non-modal popover that logically follows its stat button: Shift+Tab from its first control
  // goes back to the button, Tab past its last control closes it and moves on to whatever follows the button.
  const FOCUSABLE = "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";
  const visible = (el) => el.getClientRects().length > 0 && !el.closest("[hidden]");
  pop.addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || e.altKey || e.ctrlKey || e.metaKey || !current) return;
    const inside = [...pop.querySelectorAll(FOCUSABLE)].filter(visible);
    const first = inside[0], last = inside.at(-1);
    if (e.shiftKey && (e.target === pop || e.target === first)) {
      e.preventDefault();
      current.btn.focus();
    } else if (!e.shiftKey && (e.target === last || !inside.length)) {
      const all = [...document.querySelectorAll(FOCUSABLE)].filter((el) => visible(el) && !pop.contains(el));
      const next = all[all.indexOf(current.btn) + 1];
      e.preventDefault();
      close(!next);
      next?.focus();
    }
  });
  // From the button, Tab goes into the open report rather than to the next stat.
  bar.addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || !current || e.target !== current.btn) return;
    const first = [...pop.querySelectorAll(FOCUSABLE)].find(visible);
    if (!first) return;
    e.preventDefault();
    first.focus();
  });
  // Focus moving anywhere else (search via "/" or Cmd+K, the share button, Tab elsewhere) closes the report, so
  // only one popover is ever open.
  document.addEventListener("focusin", (e) => {
    if (current && !pop.contains(e.target) && e.target !== current.btn) close(false);
  });

  // Tabs: arrow keys move between them (WAI-ARIA tabs pattern).
  pop.addEventListener("keydown", (e) => {
    const t = e.target.closest?.("[role=tab]");
    if (!t || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    const tabs = [...pop.querySelectorAll("[role=tab]:not([disabled])")];
    let i = tabs.indexOf(t);
    if (i < 0 || tabs.length < 2) return;
    i = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    e.preventDefault();
    tab = tabs[i].dataset.tab;
    renderBoard();
    tabs[i].focus();
  });

  document.addEventListener("pointerdown", (e) => {
    if (current && !pop.contains(e.target) && !e.target.closest?.("[data-report]")) close(false);
  });
  window.addEventListener("resize", position);
  bar.addEventListener("scroll", position, { passive: true });
  document.getElementById("topbar")?.addEventListener("scroll", position, { passive: true });

  return {
    open(key) {
      const btn = buttons().find((b) => b.dataset.report === key);
      if (btn) open(key, btn);
    },
    close,
    toggle(key) {
      if (current?.key === key) close();
      else this.open(key);
    },
    build,
    get isOpen() { return !!current; },
    get key() { return current?.key ?? null; },
  };
}
