// Shared building blocks for the city and state panels (both render into #city-panel).
import { compact, esc, int, money, pct, yieldCounts, yieldValue } from "../format.js";
import { pick } from "../i18n/index.js";
import { icon, glyph } from "./icon.js";

// Industry → a "district" glyph: SVG icons i-<key> from icons.js; these emoji are only the fallback.
export const DISTRICT_ICON = {
  // Census of India 2011 B-04 industry groups (nation.json industries)
  mining: "⛏️", construction: "🏗️", manufacturing: "🏭", utilities: "⚡", information: "📡", accommodation: "🍽️",
  cultivators: "🌾", agri_labourers: "🧑‍🌾", plantation: "🌳", trade: "🛍️", transport: "🚚",
  finance_professional: "🏦", admin_public: "🏛️", education_health: "🎓", other_services: "🎭",
};

const panelEl = () => document.getElementById("city-panel");

// Yield tiles; `ranks` (optional) adds "#3 of 36" under each.
export function yieldGrid(nation, yields, ranks = null, rankOfAll = 0, rankOfGold = rankOfAll, goldEstimated = false) {
  return nation.yields
    .map((y) => {
      const rankOf = y.key === "gold" ? rankOfGold : rankOfAll;
      const v = yields?.[y.key];
      const r = ranks?.[y.key];
      const label = y.key === "gold" ? "GSDP" : y.label;
      return `<div class="yield-tile" title="${esc(y.label)}${y.key === "gold" ? " (GSDP)" : ""}: ${esc(y.description || "")}">
        <div class="ico" style="color:${esc(y.color)}">${glyph(y, 20)}</div>
        <div class="val" style="color:${esc(y.color)}">${goldEstimated && y.key === "gold" && v != null ? "≈" : ""}${yieldValue(y, v)}</div>
        <div class="lbl">${esc(label)}</div>
        <div class="what">${esc(yieldCounts(y.key))}</div>
        ${r ? `<div class="rank" title="Rank among the ${rankOf} mapped states (1 = largest)">#${r} of ${rankOf}</div>` : ""}</div>`;
    })
    .join("");
}

// One "value ▲ India value" row. higherIsGood: true / false / null (neutral).
export function statRow(ic, fallback, label, v, nv, fmt, higherIsGood) {
  let cmp = "";
  if (v != null && nv != null && nv !== 0) {
    const ratio = v / nv;
    // The same means the same: within half a point of a share (and a twentieth of a small one), else within half a per cent (921 females per 1,000 males is not India's 943).
    const same = Math.abs(v) <= 1 && Math.abs(nv) <= 1 ? Math.abs(v - nv) < 0.005 && Math.abs(ratio - 1) < 0.05 : Math.abs(ratio - 1) < 0.005;
    const cls = same || higherIsGood == null ? "" : (higherIsGood ? ratio >= 1 : ratio <= 1) ? "good" : "bad";
    // Then it is said in words, no arrow and no colour (the colour uses the same band).
    const arrow = ratio > 1 ? "▲" : "▼";
    // ("≈" is kept for estimates, so a level value is said in words)
    cmp = `<span class="cmp ${cls}">${same ? `about the same as India (${fmt(nv)})` : `<span aria-hidden="true">${arrow}</span><span class="sr-only">${ratio > 1 ? pick("higher than", "ज़्यादा; तुलना में") : pick("lower than", "कम; तुलना में")}</span> <span>${pick("India", "भारत")} ${fmt(nv)}</span>`}</span>`;
  }
  return `<div class="stat-row"><span class="sl">${icon(ic, fallback, { size: 14 })}${esc(label)}</span><span><b>${fmt(v)}</b>${cmp}</span></div>`;
}

/** The key facts at the head of a card, two by two: [{label, value, beside}]; those without a value are left out. */
export const keyFacts = (list) => `<div class="cp-facts" data-en>${list.filter((f) => f && f.value != null && f.value !== "–").map((f) => `<div><small>${esc(f.label)}</small><b>${esc(f.value)}</b>${f.beside ? `<small>${esc(f.beside)}</small>` : ""}</div>`).join("")}</div>`;

// Census-of-India profile rows (people, not money): literacy, sex ratio, urban share, SC/ST, projected population.
export function people(o, n, castes = false) { // castes: only these two (a city's card, folded)
  const ratio = (x) => (x == null ? "–" : Math.round(x).toLocaleString("en-IN"));
  if (castes) return o.sc_share == null && o.st_share == null ? "" : statRow("l-sc", "🪪", "Scheduled Castes", o.sc_share, n.sc_share, (x) => pct(x), null) + statRow("l-st", "🪪", "Scheduled Tribes", o.st_share, n.st_share, (x) => pct(x), null);
  const rows = [
    statRow("l-literacy", "📖", "Literacy (age 7+)", o.literacy, n.literacy, (x) => pct(x), true),
    statRow("l-sex-ratio", "⚖️", "Females per 1,000 males", o.sex_ratio, n.sex_ratio, ratio, null),
    o.urban_share != null ? statRow("l-developed", "🏙️", "Urban share", o.urban_share, n.urban_share, (x) => pct(x), null) : "",
    statRow("l-sc", "🪪", "Scheduled Castes", o.sc_share, n.sc_share, (x) => pct(x), null),
    statRow("l-st", "🪪", "Scheduled Tribes", o.st_share, n.st_share, (x) => pct(x), null),
  ];
  // Not for a city: its 2026 figure is only the count of 2011 with the state's growth, and cities grow otherwise (Bengaluru: +49% in 2001–11, its state +16%).
  if (o.population_2026 != null && !o.kind) {
    rows.push(statRow("pop", "👥", "Population 2026 ≈ (projected)", o.population_2026, null, int, null));
  }
  if (o.pc_nsdp != null) {
    rows.push(statRow("y-gold", "💰", `Income per person (NSDP${o.gdp_year ? `, ${o.gdp_year}` : ""})`, o.pc_nsdp, null, money, true));
  }
  return rows.join("");
}

// Workforce by industry with location quotients vs. the nation ("specialisation"). limit = max rows (0 = all).
export function industries(o, nation, limit = 0) {
  const n = nation.nation;
  const total = o.employed || 1;
  const nTotal = n.employed || 1;
  let rows = Object.entries(o.jobs || {})
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);
  if (limit) rows = rows.slice(0, limit);
  if (!rows.length) return `<p class="muted">No industry data.</p>`;
  const maxShare = rows[0][1] / total;
  return rows
    .map(([k, v]) => {
      const share = v / total;
      const nShare = (n.jobs?.[k] || 0) / nTotal;
      const lq = nShare > 0 ? share / nShare : 1;
      const lqs = lq < 0.1 ? "<0.1" : lq.toFixed(1); // "×0.0" would read as "none"
      const tip = `Share of jobs is ${lqs}× India's share`;
      const badge = lq >= 1.3 ? `<span class="lq hi" title="${esc(tip)}">×${esc(lqs)} <small>all India</small></span>`
        : lq <= 0.6 ? `<span class="lq lo" title="${esc(tip)}">×${esc(lqs)} <small>all India</small></span>` : "";
      return `<div class="ind"><span aria-hidden="true">${icon(`i-${k}`, DISTRICT_ICON[k] || "•")}</span>
        <span>${esc(nation.industries?.[k] || k)}${badge}</span><span class="n">${compact(v)} · ${pct(share, 0)}</span>
        <div class="bar"><i style="width:${(share / maxShare) * 100}%;background:${lq >= 1.3 ? "#9fd76a" : "#c9a45c"}"></i></div></div>`;
    })
    .join("");
}

// GDP (Gold). `gdp_estimated` (a district's or city's share of its state's GSDP) is marked ≈.
export const gdpRow = (o) =>
  o.gdp != null
    ? `<div class="stat-row"><span class="sl">${icon("y-gold", "💰", { size: 14 })}${o.gdp_estimated ? "GSDP ≈ (state share)" : "GSDP"}${
        o.gdp_year ? ` (${o.gdp_year})` : ""}</span><span><b>${o.gdp_estimated ? "≈ " : ""}${money(o.gdp)}</b></span></div>`
    : "";

// "≈ +17.6% by 2026, projected" from growth / growth_years (states and the nation; projections), compared with India.
// Empty when growth is missing (null means "not measured", never zero).
export function growthSpan(o, n = null) {
  if (!Number.isFinite(o?.growth)) return "";
  const yrs = Array.isArray(o.growth_years) && o.growth_years.length === 2 ? o.growth_years : null;
  const p = (g) => `${g >= 0 ? "+" : "−"}${Math.abs(g * 100).toFixed(1)}%`;
  const period = yrs ? `${yrs[0]}–${yrs[1]}` : "the last few years";
  const india = Number.isFinite(n?.growth) ? ` (India ${p(n.growth)})` : "";
  const tip = `≈ Projected population change ${period} (NCP/MoHFW projections): ${p(o.growth)}${india}`;
  const cls = o.growth >= 0 ? "good" : "bad";
  return `<span class="growth ${cls}" title="${esc(tip)}">≈ ${p(o.growth)} <span class="since">${
    yrs ? pick(`by ${yrs[1]}, projected`, `${yrs[1]} तक, अनुमानित`) : pick("projected", "अनुमानित")}</span></span>`;
}

export const popLine = (o, extra = "") =>
  `<div class="cp-pop">${icon("pop", "👥", { size: 16 })} <b>${int(o.population)}</b> <span>people${o.census_year ? ` (${o.census_year})` : ""}</span><span>${int(o.employed)} main workers</span>${extra}</div>`; // no dots between: one would be left at the end of a line

/**
 * Fill and show the panel.
 * spec: {kind: "city"|"state", stripe, title, sub, headExtra, sections: [{title, html, fold: true to stand closed under its heading}], foot, onClose, onPedia, wire(panel)}
 */
export function showPanel(spec) {
  const panel = panelEl();
  panel.dataset.kind = spec.kind;
  const had = !panel.hidden && panel !== document.activeElement && panel.contains(document.activeElement); // its button goes with the old contents
  panel.setAttribute("aria-label", `${spec.kindLabel || (spec.kind === "state" ? "State" : "City")}: ${spec.title}`);
  panel.innerHTML = `
    <div class="sheet-grip" aria-hidden="true"></div>
    <div class="cp-bar"><span class="cp-bar-name" aria-hidden="true">${esc(spec.title)}</span><button class="icon-btn cp-close" aria-label="Close panel (Esc)">${icon("close", "✕", { size: 13 })}</button></div>
    <div class="cp-head">
      <div class="stripe" style="background:${spec.stripe}"></div>
      <div class="cp-kind">${esc(spec.kindLabel || (spec.kind === "state" ? "State" : "City"))}</div>
      <h2 class="cp-name">${spec.titleHtml ?? esc(spec.title)}</h2>
      ${spec.sub ? `<div class="cp-full">${spec.sub}</div>` : ""}
      ${spec.headExtra || ""}
    </div>
    ${spec.sections.filter(Boolean).map((s) => (s.fold ? `<details class="cp-section cp-fold"${unfolded.has(s.title) ? " open" : ""} data-fold="${esc(s.title)}"><summary><h3>${s.title}</h3></summary>${s.html}</details>`
      : s.bare ? `<section class="cp-section">${s.html}</section>` : `<section class="cp-section"><h3>${s.title}</h3>${s.html}</section>`)).join("")}
    <div class="cp-foot">${spec.foot || ""} <a href="#" data-pedia>Almanac ›</a></div>`;
  panel.querySelectorAll("[data-fold]").forEach((d) => d.addEventListener("toggle", () => (d.open ? unfolded.add(d.dataset.fold) : unfolded.delete(d.dataset.fold))));
  if (panel.hidden) opener = document.activeElement;
  panel.hidden = false;
  panel.scrollTo({ top: 0, behavior: "instant" });
  // Scrolled, the bar with the close button gets a ground and the name, so it covers no figure.
  panel.onscroll = () => panel.classList.toggle("scrolled", panel.scrollTop > 30);
  panel.classList.remove("scrolled");
  panel.classList.remove("dragging-sheet");
  panel.style.transform = "";
  document.body.classList.add("panel-open");
  panel.querySelector(".cp-close").onclick = spec.onClose;
  panel.querySelector("[data-pedia]").onclick = (e) => {
    e.preventDefault();
    spec.onPedia?.();
  };
  spec.wire?.(panel);
  if (had) {
    panel.tabIndex = -1;
    panel.focus({ preventScroll: true });
  }
}

const unfolded = new Set(); // the headings the visitor opened stay open on the next card
let opener = null; // what had the focus when the panel opened

export function hidePanel() {
  const panel = panelEl();
  const had = panel.contains(document.activeElement);
  panel.hidden = true;
  panel.innerHTML = "";
  delete panel.dataset.kind;
  document.body.classList.remove("panel-open");
  if (had) refocus(opener);
}

/** Focus goes back to what opened a closed card, or else to the map: never to nothing. */
export function refocus(el) {
  const back = el && el !== document.body && document.contains(el) && el.getClientRects().length ? el : document.getElementById("map");
  back?.focus({ preventScroll: true });
}

// Bottom-sheet swipe-down to close (mobile). Installed once.
export function installSheetSwipe(onClose) {
  const panel = panelEl();
  let start = null;
  panel.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" || !matchMedia("(max-width: 700px)").matches) return;
    // Only from the grip/head, or anywhere while the sheet is scrolled to the top.
    const fromHead = e.target.closest(".sheet-grip, .cp-head");
    if (!fromHead && panel.scrollTop > 0) return;
    if (e.target.closest("button, a, input")) return;
    start = { y: e.clientY, id: e.pointerId, dy: 0, head: !!fromHead };
  });
  panel.addEventListener("pointermove", (e) => {
    if (!start || e.pointerId !== start.id) return;
    start.dy = Math.max(0, e.clientY - start.y);
    if (start.dy > 6 && (start.head || panel.scrollTop <= 0)) {
      panel.classList.add("dragging-sheet");
      panel.style.transform = `translateY(${start.dy}px)`;
    }
  });
  const end = (e) => {
    if (!start || e.pointerId !== start.id) return;
    const dy = start.dy;
    start = null;
    panel.classList.remove("dragging-sheet");
    panel.style.transform = "";
    if (dy > 80) onClose();
  };
  panel.addEventListener("pointerup", end);
  panel.addEventListener("pointercancel", end);
}
