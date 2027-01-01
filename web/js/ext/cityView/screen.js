// The city screen: a docked dashboard (a bottom sheet on phones) with the header (and its city-type badge),
// Citizens (figure rows from citizens.json), Districts (districts.json), Economy, Workforce,
// Resources and Compare. Plain HTML strings + inline SVG charts; render(el, model, handlers) fills `el`. The
// citizens and districts files load on demand (h.loadData) and fill their sections when they arrive.
import { esc, int, pct, yieldCounts } from "../../format.js";
import { compact, money, popShort, yieldValue } from "./fmt.js";
import { icon, glyph } from "../../ui/icon.js";
import { css } from "../../color.js";
import { isCapital } from "../../world.js";
import { meter, bar } from "./charts.js";
import { rankCount, resourceValue, LAND } from "./model.js";
import { citizensHtml, mountCitizens } from "./citizens.js";
import { badgeHtml, cityDistricts, districtsHtml } from "./districts.js";
import { cityTitle } from "../../app/placeTitles.js";

const TABS = [
  ["citizens", "Citizens", "pop"],
  ["districts", "Industry", "l-developed"],
  ["economy", "Yields", "y-gold"],
  ["workforce", "Workforce", "y-production"],
  ["resources", "Resources", "resources"],
  ["compare", "Compare", "layers"],
];

const signed = (g, d = 1) => (g == null ? "–" : `${g >= 0 ? "+" : "−"}${Math.abs(g * 100).toFixed(d)}%`);
const rankCache = new WeakMap();
function countOf(cities, key) {
  let m = rankCache.get(cities);
  if (!m) rankCache.set(cities, (m = new Map()));
  if (!m.has(key)) m.set(key, rankCount(cities, key));
  return m.get(key);
}

function rankBadge(rank, of, label, tip) {
  if (rank == null) return "";
  const tier = rank <= 10 ? "gold" : rank <= 50 ? "silver" : "bronze";
  return `<div class="cv-rank ${tier}" title="${esc(tip || `${label}: #${rank} of ${of} cities (1 = highest)`)}">
    <span class="cv-medal">#${rank}</span><span class="cv-rank-l">${esc(label)}</span></div>`;
}

function lqBadge(lq) {
  if (lq == null) return "";
  const tip = `Location quotient: this share is ${lq.toFixed(2)}× India's share`;
  const cls = lq >= 1.25 ? "hi" : lq <= 0.75 ? "lo" : "mid";
  return `<span class="cv-lq ${cls}" title="${esc(tip)}">×${lq.toFixed(1)} <small>all India</small></span>`;
}

function medallion(id, fallback, bg, size = 18) {
  return `<span class="cv-med" style="--bg:${esc(bg)}">${icon(id, fallback, { size })}</span>`;
}

// --- header --------------------------------------------------------------------------------------------------------
function header(m) {
  const c = m.city;
  const cities = m.cityList;
  const col = css(m.stateRGB);
  const chips = m.states.map((s) => (s.index >= 0
    ? `<button class="chip" data-state="${s.index}" title="Open ${esc(s.name)}">${esc(s.abbr)}</button>`
    : `<span class="chip">${esc(s.abbr)}</span>`)).join("");
  const r = c.ranks || {};
  const N = (k) => countOf(cities, k);
  return `
  <div class="sheet-grip cv-grip" aria-hidden="true"></div>
  <header class="cv-head" style="--sc:${col}">
    <div class="cv-ribbon" aria-hidden="true"></div>
    <button class="icon-btn cv-close" data-close aria-label="Close the City View (Esc)" title="Back to the map (Esc)">${icon("close", "✕", { size: 13 })}</button>
    <div class="cv-kind">City View · ${c.kind === "town" ? "Town" : "Urban agglomeration"}</div>
    <div class="cv-title">
      <div class="cv-crest" aria-hidden="true"><span>${esc(popShort(c.population))}</span></div>
      <div class="cv-tt">
        <h2 class="cv-name" tabindex="-1">${isCapital(c) ? `<span class="cv-cap" title="National capital">★</span> ` : ""}${esc(c.name)}</h2>
        <div class="cv-full">${esc(c.full || "")}</div>
        <div class="cv-typeslot" data-ctype></div>
        ${chips ? `<div class="chips">${chips}</div>` : ""}
      </div>
    </div>
    <div class="cv-headline">
      <div class="cv-big"><span class="lbl">${icon("pop", "👥", { size: 13 })} Population</span><b>${int(c.population)}</b><span class="cv-sub">${c.census_year ? `Census ${c.census_year}` : ""}${
        c.population_2026 != null ? ` · ≈ ${popShort(c.population_2026)} in 2026` : ""}</span></div>
      <div class="cv-big"><span class="lbl">${icon("y-production", "⚙️", { size: 13 })} Main workers</span><b>${int(c.employed)}</b>${
        c.employed != null && c.population ? `<span class="cv-sub">${pct(c.employed / c.population)} of residents</span>` : ""}</div>
    </div>
    <div class="cv-ranks" aria-label="Ranks among ${cities.length} cities">
      ${rankBadge(r.population, N("population"), "Population")}
      ${rankBadge(r.production, N("production"), "Industry", r.production != null ? `Production workers ≈: #${r.production} of ${N("production")} cities` : "")}
      ${rankBadge(r.science, N("science"), "Science", r.science != null ? `Science workers ≈: #${r.science} of ${N("science")} cities` : "")}
      ${rankBadge(r.culture, N("culture"), "Culture", r.culture != null ? `Culture workers ≈: #${r.culture} of ${N("culture")} cities` : "")}
    </div>
  </header>
  <nav class="cv-tabs" aria-label="City View sections">
    ${TABS.map(([id, label, ic]) => `<button type="button" data-tab="${id}">${icon(ic, "•", { size: 14 })}<span>${label}</span></button>`).join("")}
  </nav>`;
}

// --- citizens ------------------------------------------------------------------------------------------------------
function citizens(m) {
  const c = m.city, n = m.nation.nation;
  // tick and the small text: India's value, for scale.
  const row = (ic, fb, label, v, india, fmt, better, max) => `
    <div class="cv-stat">
      <div class="cv-stat-top"><span class="sl">${icon(ic, fb, { size: 14 })}${esc(label)}</span>
        <span class="sv"><b>${v == null ? "–" : fmt(v)}</b>${india != null ? `<small>India ${fmt(india)}</small>` : ""}</span></div>
      ${meter(v, india, max ?? Math.max(v || 0, india || 0) * 1.35, better)}
    </div>`;
  const share = (o) => (o.employed != null && o.population > 0 ? o.employed / o.population : null);
  const tilesNote = m.tiles.length > 1
    ? `On the map each hex of the city shows <b>≈ residents</b> (district population density × hex area, an estimate) and its
       <b>main land use</b> (share of the hex's land)${m.residentsSum > 0
        ? `. Together the ${m.tiles.length} hexes hold about ${compact(m.residentsSum)} people by that estimate` : ""}.`
    : `This city fits inside one map hex (about ${compact(m.hexArea)} km²).`;
  const towns = c.towns?.length > 1
    ? `<h4 class="cv-h4">Member towns <span class="muted">(${c.towns.length})</span></h4>
    <p class="cv-note">${esc(c.towns.slice(0, 12).join(", "))}${c.towns.length > 12 ? ` and ${c.towns.length - 12} more` : ""}</p>` : "";
  return `
  <section class="cv-sec" id="cv-citizens" data-sec="citizens" aria-labelledby="cv-h-citizens">
    <h3 id="cv-h-citizens">${icon("pop", "👥", { size: 15 })}Citizens</h3>
    <div class="cv-citizens" data-citizens>${citizensHtml(m, undefined)}</div>
    <h4 class="cv-h4">Beside India <span class="muted">Census 2011, tick = India</span></h4>
    <div class="cv-stats">
      ${row("l-literacy", "📖", "Literacy (age 7+)", c.literacy, n.literacy, (x) => pct(x), "high", 1)}
      ${row("pop", "👥", "Females per 1,000 males", c.sex_ratio, n.sex_ratio, int, null)}
      ${row("y-production", "⚙️", "Main workers ÷ residents", share(c), share(n), (x) => pct(x), null)}
      ${row("pop", "👥", "Scheduled Castes", c.sc_share, n.sc_share, (x) => pct(x), null)}
      ${row("pop", "👥", "Scheduled Tribes", c.st_share, n.st_share, (x) => pct(x), null)}
    </div>
    ${towns}
    <div class="cv-legend-tiles">${tileLegend(m)}<p>${tilesNote}</p></div>
    <h4 class="cv-h4">On the map it stands in${(c.counties || []).length === 1 ? "" : ` <span class="muted">(${(c.counties || []).length})</span>`}</h4>
    <div class="cv-counties" data-member-districts><p class="muted cv-note">Loading districts…</p></div>
  </section>`;
}

function tileLegend(m) {
  const counts = new Map();
  for (const t of m.tiles) if (t.land) counts.set(t.land.key, (counts.get(t.land.key) || 0) + 1);
  return `<div class="cv-tl">${LAND.filter((g) => counts.has(g.key)).map((g) =>
    `<span class="cv-tl-i"><i style="background:${esc(m.landColor(g.key))}"></i>${esc(g.label)} <small>${counts.get(g.key)}</small></span>`).join("")}</div>`;
}

/** The districts the city's hexes lie in, from counties.json (the district file). */
export function memberDistricts(m, data) {
  if (!Array.isArray(data?.rows)) return `<p class="muted cv-note">District table not available.</p>`;
  const col = Object.fromEntries(data.columns.map((k, j) => [k, j]));
  const want = new Set(m.city.counties || []);
  const rows = data.rows.filter((r) => want.has(r[col.code])).sort((a, b) => (b[col.population] || 0) - (a[col.population] || 0));
  if (!rows.length) return `<p class="muted cv-note">No district rows for this city.</p>`;
  const maxPop = rows[0][col.population] || 1;
  const show = rows.slice(0, 8);
  return `<div class="cv-ctable" role="table" aria-label="Districts of the city">
    <div class="cv-cr cv-cr-h" role="row"><span role="columnheader">District</span><span role="columnheader">People</span><span role="columnheader">/km²</span><span role="columnheader">Literacy</span></div>
    ${show.map((r) => `<div class="cv-cr" role="row">
      <span role="cell" class="cv-cn">${esc(r[col.name])} <small>${esc(r[col.state])}</small>${bar(r[col.population] / maxPop, "var(--sc, #c9a45c)")}</span>
      <span role="cell">${r[col.people_match] === "estimate" ? "≈" : ""}${compact(r[col.population])}</span><span role="cell">${int(r[col.density])}</span>
      <span role="cell">${pct(r[col.literacy], 0)}</span></div>`).join("")}
    ${rows.length > show.length ? `<p class="muted cv-note">and ${rows.length - show.length} more.</p>` : ""}
    <p class="cv-note">Districts under the city's hexes, whole, villages included (Census 2011 on 2021 borders; ≈ where a sub-district was divided).</p>
  </div>`;
}

// --- districts -----------------------------------------------------------------------------------------------------
function districts(m) {
  return `
  <section class="cv-sec" id="cv-districts" data-sec="districts" aria-labelledby="cv-h-districts">
    <h3 id="cv-h-districts">${icon("l-developed", "🏙", { size: 15 })}Industry districts</h3>
    <div data-districts>${districtsHtml(m, undefined)}</div>
  </section>`;
}

// --- economy -------------------------------------------------------------------------------------------------------
function economy(m) {
  const c = m.city, nat = m.nation;
  const r = c.ranks || {};
  const cities = m.cityList;
  const yields = nat.yields.map((y) => {
    const v = c.yields?.[y.key];
    const rk = y.key === "gold" ? null : r[y.key]; // Gold follows the state's GSDP, so a rank would rank states
    return `<div class="cv-yield" style="--yc:${esc(y.color)}" title="${esc(y.label)}: ${esc(y.description || "")}">
      <div class="ico">${glyph(y, 20)}</div><div class="val">${y.key === "food" || v == null ? "" : "≈"}${yieldValue(y, v)}</div>
      <div class="lbl">${esc(y.key === "gold" ? "GSDP" : y.label)}</div><div class="what">${esc(yieldCounts(y.key))}</div>
      ${rk != null ? `<div class="rk">#${rk} <small>of ${countOf(cities, y.key)}</small></div>` : ""}</div>`;
  }).join("");
  const st = m.states[0];
  const pc = m.statePcNsdp;
  return `
  <section class="cv-sec" id="cv-economy" data-sec="economy" aria-labelledby="cv-h-economy">
    <h3 id="cv-h-economy">${icon("y-gold", "💰", { size: 15 })}Yields</h3>
    <div class="cv-yields">${yields}</div>
    <p class="cv-note">Food, Production, Science and Culture are main workers of 2011, with their rank among the ${cities.length} cities.</p>
    <div class="cv-gdp">
      <div><span class="lbl">GSDP ≈${c.gdp_year ? ` (${esc(c.gdp_year)})` : ""}</span><b>${c.gdp != null ? "≈ " : ""}${money(c.gdp)}</b><small>its share of the state's, by people</small></div>
      <div><span class="lbl">Income per person, ${esc(st?.name || "state")}</span><b>${money(pc)}</b><small>the whole state's, NSDP</small></div>
    </div>
    <p class="cv-note">${c.gdp != null
    ? "No GDP is published for Indian cities. This figure is the state's GSDP × the city's share of the state's people: it gives every city of a state the same amount per person, so big cities are certainly understated."
    : "RBI publishes no GSDP for this state or union territory."}${nat.gdp_vintage ? ` ${esc(nat.gdp_vintage)}.` : ""}</p>
  </section>`;
}

// --- workforce -----------------------------------------------------------------------------------------------------
function workforce(m) {
  const cards = m.inds.map((d) => {
    const spec = d.lq != null && d.lq >= 1.25;
    return `<div class="cv-bld${spec ? " spec" : ""}" title="${esc(d.label)}: ≈ ${int(d.jobs)} main workers (${pct(d.share)}; India ${pct(d.natShare)})">
      ${medallion(d.icon, "•", d.color, 17)}
      <div class="cv-bld-t"><span class="cv-bld-n">${esc(d.short)}</span>
        <span class="cv-bld-v">${compact(d.jobs)} <small>${pct(d.share, 1)}</small></span></div>
      ${lqBadge(d.lq)}
    </div>`;
  }).join("");
  return `
  <section class="cv-sec" id="cv-workforce" data-sec="workforce" aria-labelledby="cv-h-workforce">
    <h3 id="cv-h-workforce">${icon("y-production", "⚙️", { size: 15 })}Workforce</h3>
    <p class="cv-lead">What the city's ${int(m.city.employed)} main workers do, by industry. <span class="cv-lq hi">×N all India</span> compares an industry's share of workers with its share in all India, villages included.</p>
    <div class="cv-blds">${cards || `<p class="muted cv-note">No industry data.</p>`}</div>
    <p class="cv-note">Farmers and farm labour: ${esc(m.nation.vintage)}. The other industries (≈) split the city's remaining main workers like its district's urban workers (Census 2011 table B-04). Workers are counted where they live. The industry districts compare with urban India only, so their ×N are smaller for city trades.</p>
  </section>`;
}

// --- resources -----------------------------------------------------------------------------------------------------
function resources(m) {
  const list = m.sites.map((s, k) => {
    const t = s.type;
    const val = resourceValue(s.item, t, compact);
    return `<button type="button" class="cv-site" data-site="${k}" title="Fly to ${esc(s.item.name)}">
      <span class="cv-med" style="--bg:${esc(t?.color || "#3a4a5e")}">${glyph(t, 16)}</span>
      <span class="cv-site-t"><b>${esc(s.item.name)}</b><small>${esc(t?.name || s.item.type)}${s.item.state ? ` · ${esc(s.item.state)}` : ""}</small>
        ${s.item.detail ? `<small class="cv-site-d">${esc(s.item.detail)}</small>` : ""}</span>
      <span class="cv-site-v">${esc(val)}<i aria-hidden="true">›</i></span>
    </button>`;
  }).join("");
  const cats = {};
  for (const s of m.sites) cats[s.type?.category || "other"] = (cats[s.type?.category || "other"] || 0) + 1;
  const mw = m.sites.filter((s) => s.type?.unit === "MW").reduce((a, s) => a + (s.item.value || 0), 0);
  const summary = m.sites.length
    ? `<p class="cv-lead">${m.sites.length} mapped site${m.sites.length === 1 ? "" : "s"}${
      mw ? ` · ${mw >= 1000 ? `${(mw / 1000).toFixed(1)} GW` : `${Math.round(mw)} MW`} of mapped generating capacity` : ""}. Click one to fly there.</p>`
    : `<p class="muted cv-note">No mapped resource sites in this city. Only large sites are mapped (each type has a size threshold).</p>`;
  return `
  <section class="cv-sec" id="cv-resources" data-sec="resources" aria-labelledby="cv-h-resources">
    <h3 id="cv-h-resources">${icon("resources", "⛏️", { size: 15 })}Resources</h3>
    ${summary}
    <div class="cv-sites">${list}</div>
    ${m.sites.length ? `<p class="cv-note">Sites in the city's districts. Mapped sites only, not the full capacity.</p>` : ""}
  </section>`;
}

// --- compare -------------------------------------------------------------------------------------------------------
const jobShare = (...keys) => (c) => {
  const v = keys.map((k) => c.jobs?.[k]).filter(Number.isFinite);
  return v.length && c.employed ? v.reduce((a, b) => a + b, 0) / c.employed : null;
};
const COMPARE = {
  people: [
    ["Population", (c) => c.population, (v) => popShort(v)],
    ["Literacy", (c) => c.literacy, (v) => pct(v, 0)],
    ["Sex ratio", (c) => c.sex_ratio, int],
    ["Workers", (c) => (c.employed != null && c.population ? c.employed / c.population : null), (v) => pct(v, 0)],
  ],
  work: [
    ["Making", jobShare("manufacturing"), (v) => pct(v, 0)],
    ["Trade", jobShare("trade"), (v) => pct(v, 0)],
    ["IT & finance", jobShare("information", "finance_professional"), (v) => pct(v, 0)],
    ["Govt & admin", jobShare("admin_public"), (v) => pct(v, 0)],
  ],
};

export function compareTable(m, set = "people") {
  const rows = [m.city, ...m.peers];
  const cols = COMPARE[set] || COMPARE.people;
  const max = cols.map(([, f]) => Math.max(...rows.map((c) => Math.abs(f(c) ?? 0))) || 1);
  return `<div class="cv-cmp" role="table" aria-label="${esc(m.city.name)} and its peers">
    <div class="cv-cmp-r cv-cmp-h" role="row"><span role="columnheader">City</span>${cols.map(([l]) => `<span role="columnheader">${esc(l)}</span>`).join("")}</div>
    ${rows.map((c, k) => `<div class="cv-cmp-r${k === 0 ? " me" : ""}" role="row">
      <span role="cell">${k === 0 ? `<b class="cv-cmp-n">${esc(c.name)}</b>` : `<button type="button" class="cv-cmp-n" data-peer="${esc(c.id)}" title="Open ${esc(c.full || c.name)} in the City View">${esc(c.name)}</button>`}<small>${esc((c.states || []).join("–"))}</small></span>
      ${cols.map(([, f, fmt], j) => {
        const v = f(c);
        const col = v != null && v < 0 ? "#f08a6a" : k === 0 ? "#ecd08e" : "#8fa6bd";
        return `<span role="cell"><em>${v == null ? "–" : esc(fmt(v))}</em>${bar(v == null ? 0 : Math.abs(v) / max[j], col)}</span>`;
      }).join("")}
    </div>`).join("")}
  </div>`;
}

function compare(m) {
  return `
  <section class="cv-sec" id="cv-compare" data-sec="compare" aria-labelledby="cv-h-compare">
    <h3 id="cv-h-compare">${icon("layers", "⚖️", { size: 15 })}Compare</h3>
    <p class="cv-lead">The ${m.peers.length} cities closest in population. Click one to open it.</p>
    <div class="cv-seg" role="group" aria-label="Metrics">
      <button type="button" data-set="people" aria-pressed="true">People</button>
      <button type="button" data-set="work" aria-pressed="false">Work ≈</button>
    </div>
    <div data-compare>${compareTable(m, "people")}</div>
  </section>`;
}

function footer(m) {
  const nat = m.nation;
  return `<div class="cv-foot">Sources: ${esc(nat.vintage)}; industries: Census 2011 table B-04${nat.gdp_vintage ? `; GSDP: ${esc(nat.gdp_vintage)}` : ""};
    power plants (WRI), coalfields (Coal Directory) and oil and gas areas (PPAC). Ranks are among the ${m.cityList.length} cities on the map.
    <a href="#" data-pedia>Almanac ›</a></div>`;
}

/**
 * Fill the dock. handlers: {onClose, onState(idx), onPeer(id), onSite(site), onSiteHover(site|null), onPedia,
 * loadCounties() → Promise<counties.json|null>, loadData(name) → Promise<data|null>, onDistricts(list)} (the
 * city's industry districts once districts.json is in, for the map plaques).
 */
/**
 * Scrolls the dock to a section (its tab id, e.g. "districts"). Citizens and districts arrive later and change the
 * heights above, so the section is re-aligned as they do, for up to 4 s or until the user scrolls themselves.
 */
export function goToSection(el, id) {
  const sec = el?.querySelector(`[data-sec="${id}"]`);
  if (!sec) return false;
  const align = () => {
    const nav = el.querySelector(".cv-tabs");
    el.scrollTop = Math.max(0, sec.offsetTop - (nav?.offsetHeight || 0) - 4);
    el.onscroll?.(); // the tab spy (a scroll event is not always sent for a programmatic jump)
  };
  align();
  let ro = null;
  const stop = () => {
    ro?.disconnect();
    ro = null;
    for (const t of ["wheel", "touchstart", "keydown", "pointerdown"]) el.removeEventListener(t, stop);
  };
  for (const t of ["wheel", "touchstart", "keydown", "pointerdown"]) el.addEventListener(t, stop, { passive: true });
  if (typeof ResizeObserver === "function") {
    ro = new ResizeObserver(() => { if (sec.isConnected) align(); else stop(); });
    for (const c of el.children) ro.observe(c);
  }
  setTimeout(stop, 4000);
  return true;
}

export function render(el, m, h) {
  el.classList.add("cv-dock");
  el.style.setProperty("--sc", css(m.stateRGB));
  el.innerHTML = header(m) + citizens(m) + districts(m) + economy(m) + workforce(m) + resources(m) + compare(m) + footer(m);
  el.scrollTop = 0;

  el.querySelector("[data-close]").onclick = () => h.onClose();
  el.querySelectorAll("[data-state]").forEach((b) => (b.onclick = () => h.onState(+b.dataset.state)));
  el.querySelector("[data-pedia]").onclick = (e) => { e.preventDefault(); h.onPedia(); };

  // Sites: hover lights the hex on the map, click flies there.
  el.querySelectorAll("[data-site]").forEach((b) => {
    const s = m.sites[+b.dataset.site];
    b.onclick = () => h.onSite(s);
    b.onmouseenter = b.onfocus = () => h.onSiteHover(s);
    b.onmouseleave = b.onblur = () => h.onSiteHover(null);
  });

  // Compare: metric sets and peer links (delegated, the table is re-rendered).
  const cmp = el.querySelector("[data-compare]");
  el.querySelectorAll("[data-set]").forEach((b) => (b.onclick = () => {
    el.querySelectorAll("[data-set]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    cmp.innerHTML = compareTable(m, b.dataset.set);
  }));
  cmp.addEventListener("click", (e) => {
    const b = e.target.closest("[data-peer]");
    if (b) h.onPeer(b.dataset.peer);
  });

  // Tabs scroll to their section; the active tab follows the scroll position.
  const nav = el.querySelector(".cv-tabs");
  const tabs = [...el.querySelectorAll("[data-tab]")];
  const secs = tabs.map((t) => el.querySelector(`[data-sec="${t.dataset.tab}"]`));
  tabs.forEach((t, k) => (t.onclick = () => {
    const top = secs[k].offsetTop - nav.offsetHeight - 4;
    el.scrollTo({ top, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }));
  const spy = () => {
    const y = el.scrollTop + nav.offsetHeight + 24;
    let k = 0;
    secs.forEach((s, j) => { if (s.offsetTop <= y) k = j; });
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 4) k = secs.length - 1;
    tabs.forEach((t, j) => t.classList.toggle("on", j === k));
  };
  el.onscroll = spy;
  spy();

  // Citizens and districts arrive with their files (each loaded once, on demand).
  const czHost = el.querySelector("[data-citizens]");
  Promise.resolve(h.loadData?.("citizens")).then((data) => {
    if (!czHost.isConnected) return;
    czHost.innerHTML = citizensHtml(m, data ?? null);
    mountCitizens(czHost, m, data);
  }, () => { if (czHost.isConnected) czHost.innerHTML = citizensHtml(m, null); });
  const dHost = el.querySelector("[data-districts]");
  const typeSlot = el.querySelector("[data-ctype]");
  Promise.resolve(h.loadData?.("districts")).then((dd) => {
    if (!dHost.isConnected) return;
    dHost.innerHTML = districtsHtml(m, dd ?? null);
    const known = cityTitle(m.city); // what it is known for, before the badge from its workers
    typeSlot.innerHTML = (known ? `<span class="cv-type" data-en title="${esc(known.url)}">${esc(known.text)}</span> ` : "") + badgeHtml(m, dd ?? null);
    h.onDistricts?.(dd ? cityDistricts(dd, m.city.id) : []);
  }, () => { if (dHost.isConnected) dHost.innerHTML = districtsHtml(m, null); });

  // The city's districts arrive with counties.json (loaded once, on demand).
  const host = el.querySelector("[data-member-districts]");
  Promise.resolve(h.loadCounties()).then((data) => {
    if (host.isConnected) host.innerHTML = memberDistricts(m, data);
  }, () => { if (host.isConnected) host.innerHTML = `<p class="muted cv-note">District table not available.</p>`; });
}
