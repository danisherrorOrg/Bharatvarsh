import { css } from "../color.js";
import { compact, esc, int, money, pct, popShort, yieldCounts } from "../format.js";
import { isCapital } from "../world.js";
import { yieldGrid, people, industries, gdpRow, popLine, growthSpan, showPanel } from "./infoPanel.js";

// The clicked district's figures (a counties.json row object): yields, people, and how its census figures were made.
function districtSection(d, fields, nation, names2011) {
  const f = Object.fromEntries((fields || []).map((x) => [x.key, x]));
  const tip = (k) => esc(f[k]?.description || "");
  const approx = d.method === "estimate";
  const ap = approx ? "≈ " : "";
  const row = (k, label, v) =>
    `<div class="stat-row" title="${tip(k)}"><span class="sl">${esc(label)}</span><span><b>${v}</b></span></div>`;
  if (d.method == null) {
    return `<p class="muted"><b>${esc(d.name)}</b>: no census data (the Census of India could not count here).</p>`;
  }
  const yields = nation.yields.map((y) => {
    const v = d[y.key];
    const s = y.unit === "inr" ? money(v) : compact(v);
    return `<div class="yield-tile" title="${esc(y.label)}: ${tip(y.key)}"><div class="val" style="color:${esc(y.color)}">${
      v != null && (y.key === "gold" || approx) ? "≈" : ""}${s}</div><div class="lbl">${esc(y.key === "gold" ? "GSDP" : y.label)}</div><div class="what">${esc(yieldCounts(y.key))}</div></div>`;
  }).join("");
  const old = (d.census_2011 || "").split(";").map((c) => names2011?.[c] || c).filter(Boolean);
  const oldText = old.slice(0, 4).join(", ") + (old.length > 4 ? ` and ${old.length - 4} more` : "");
  const how = approx
    ? `Borders changed or drawn differently since 2011: figures apportioned from the 2011 district${old.length > 1 ? "s" : ""} ${esc(oldText)} (≈).`
    : `The census's own figures${oldText && oldText !== d.name ? ` (2011 district: ${esc(oldText)})` : ""}.`;
  return `<div class="cp-full"><b>${esc(d.name)}</b> district</div>
    <div class="yield-grid">${yields}</div>
    ${row("population", "People (2011)", ap + int(d.population))}
    ${row("population_2026", "People 2026 ≈ (projected)", int(d.population_2026))}
    ${row("density", "People per km²", int(d.density))}
    ${row("literacy", "Literacy (age 7+)", pct(d.literacy))}
    ${row("sex_ratio", "Females per 1,000 males", int(d.sex_ratio))}
    ${row("urban", "Urban share", pct(d.urban))}
    ${row("employed", "Main workers", ap + int(d.employed))}
    ${row("mpi_poor", "Multidimensionally poor (2019–21)", pct(d.mpi_poor))}
    ${d.top_languages ? row("top_languages", "Languages (mother tongue, 2011)", esc(d.top_languages.replaceAll("; ", ", "))) : ""}
    ${d.mother_tongue && !d.top_languages?.startsWith(d.mother_tongue.replace(/ (<1|\d+)%$/, "") + " ") ? row("mother_tongue", "Main mother tongue", esc(d.mother_tongue)) : ""}
    ${d.top_crops ? row("top_crops", `Biggest crops (${d.crops_year}${d.crops_match === "parent" ? ", parent district ≈" : ""})`, esc(d.top_crops.replaceAll("; ", ", "))) : ""}
    <p class="muted" title="${tip("method")}">${how}</p>`;
}

/**
 * Opens the panel for state `idx` (index into world.json states / states.json).
 * ctx: {w, nation, states (states.json or null), cities, onClose, onPedia, onCity(city),
 *       district (a counties.json row object or null), districtFields, districtLoading, districtNames2011 (2011 district code → name),
 *       smallDistricts [{k, name}] (districts too small to own a hex), onDistrict(k)}
 */
export function openStatePanel(idx, ctx) {
  const { w, nation } = ctx;
  const n = nation.nation;
  const geo = w.raw.states[idx] || {};
  // states.json is in the same order as world.json states; fall back to matching by code.
  let st = ctx.states?.[idx];
  if (st && geo.code && st.code && st.code !== geo.code) st = ctx.states.find((s) => s.code === geo.code);
  st = st || { ...geo };
  const name = st.name || geo.name || "State";
  const abbr = st.abbr || geo.abbr || "";
  const count = ctx.states?.length || w.raw.states.length;
  const gdpCount = (ctx.states || []).filter((s) => s.gdp != null).length;
  const kind = (st.type || geo.type) === "ut" ? "Union territory" : "State";

  const cities = (ctx.cities || []).filter((c) => (c.states || []).includes(abbr)).slice(0, 8);
  const cityRows = cities.length
    ? `<div class="city-list">${cities
        .map((c) => `<button class="city-row" data-city="${esc(c.id)}" title="${esc(c.full || c.name)}">
            <span class="cr-name">${isCapital(c) ? "★ " : ""}${esc(c.name)}</span>
            <span class="cr-pop">${popShort(c.population)}</span><span class="cr-go" aria-hidden="true">›</span></button>`)
        .join("")}</div>`
    : `<p class="muted">No city of 1 lakh people or more here (Census 2011).</p>`;

  const district = ctx.district
    ? districtSection(ctx.district, ctx.districtFields, nation, ctx.districtNames2011)
    : ctx.districtLoading ? `<p class="muted">Loading district figures…</p>` : "";
  const small = ctx.smallDistricts?.length
    ? `<p class="muted">Too small for a hex of their own on this map:</p><div class="city-list">${ctx.smallDistricts
        .map((s) => `<button class="city-row" data-district="${s.k}"><span class="cr-name">${esc(s.name)}</span>
            <span class="cr-go" aria-hidden="true">›</span></button>`).join("")}</div>`
    : "";
  const hasEcon = st.population != null || st.yields;
  showPanel({
    kind: "state",
    kindLabel: kind,
    stripe: css(w.stateColor[idx] || [190, 190, 190]),
    title: name,
    sub: esc(geo.code || st.code || abbr),
    headExtra: hasEcon ? popLine(st, growthSpan(st, n)) : "",
    sections: [
      district && { title: "District", html: district },
      small && { title: "Small districts", html: small },
      st.yields && { title: `Yields · rank among ${count} states &amp; UTs`, html: `<div class="yield-grid">${yieldGrid(nation, st.yields, st.ranks, count, gdpCount)}</div>` },
      hasEcon && { title: "People &amp; income", html: people(st, n) + gdpRow(st) },
      st.jobs && { title: "Top industries · main workers, 2011", html: industries(st, nation, 8) },
      { title: "Biggest cities", html: cityRows },
      !hasEcon && { title: "Data", html: `<p class="muted">State statistics are not in this data build (states.json is missing).</p>` },
    ],
    foot: `Source: ${esc(nation.vintage)} (on today's borders)${nation.gdp_vintage ? `; GSDP: ${esc(nation.gdp_vintage)}` : ""}${
      nation.projection_vintage ? `; projections: ${esc(nation.projection_vintage)}` : ""}. Production, Science and Culture: Census 2011 table B-04. Poverty: NITI Aayog, MPI 2023. Languages: Census 2011 table C-16. Crops: DES district crop statistics. Ranks are among the ${count} states and union territories (GSDP: the ${gdpCount} that report it; 1 = largest); – = not published.`,
    onClose: ctx.onClose,
    onPedia: ctx.onPedia,
    wire(panel) {
      panel.querySelectorAll("[data-district]").forEach((b) => { b.onclick = () => ctx.onDistrict(+b.dataset.district); });
      panel.querySelectorAll("[data-city]").forEach((b) => {
        b.onclick = () => {
          const c = ctx.cities.find((x) => x.id === b.dataset.city);
          if (c) ctx.onCity(c);
        };
      });
    },
  });
}
