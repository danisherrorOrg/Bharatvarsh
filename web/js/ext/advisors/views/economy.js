// Economy advisor: what India's workers do (Census 2011 B-04), state GSDP and income (RBI), which cities specialise in
// what, and how a state's income goes with its mix of work. No open source splits GSDP by industry for every state in
// one table we use, and none gives GDP for cities, so industries are measured in workers and money by state.
import { esc, fin, ratio, colorScale, robustDomain, RAMPS } from "../core/util.js";
import { money, moneyCell, pct, count3, signedPct, fmtShort } from "../core/fmt.js";
import { barList, rampLegend, sizeLegend } from "../core/charts.js";
import { createTable } from "../core/table.js";
import { createScatter } from "../core/scatter.js";
import { section, tiles, selectBox, sourcesHtml, selectionInfo } from "../core/view.js";
import { rowsHighlight } from "../core/data.js";
import { otherYear } from "../core/provenance.js";
import { icon } from "../../../ui/icon.js";
import { hasIcon } from "../../../icons.js";
import { DISTRICT_ICON } from "../../../ui/infoPanel.js";

const CITY_MIN = 250000;
const short = (s) => String(s || "").replace(/\s*\(.*\)\s*$/, "");
const indIcon = (k) => icon(hasIcon(`i-${k}`) ? `i-${k}` : null, DISTRICT_ICON[k] || "•", { size: 14 });

export function mount(ctx) {
  const { app, data, el, link, params } = ctx;
  const nation = data.nation;
  const n = data.nat;
  const { states, cities } = data.levels;
  const industries = Object.keys(nation.industries || {}).filter((k) => fin(n.jobs?.[k]));
  const indName = (k) => short(nation.industries[k]);
  const year = n.gdp_year || "";
  const share = (r, k) => ratio(r.o.jobs?.[k], r.o.employed);
  const nShare = (k) => ratio(n.jobs?.[k], n.employed);
  const lq = (r, k) => ratio(share(r, k), nShare(k));
  const lqText = (v) => (fin(v) ? `×${v.toFixed(2)}` : "–");

  // --- headline -------------------------------------------------------------------------------------------------
  const farm = ratio((n.jobs?.cultivators || 0) + (n.jobs?.agri_labourers || 0), n.employed);
  el.insertAdjacentHTML("beforeend", tiles([
    { label: `GSDP ${year}`, value: moneyCell(n.gdp), sub: fin(n.gdp_states) ? `sum of ${n.gdp_states} states/UTs` : "current prices" },
    { label: "Main workers", value: count3(n.employed), sub: "2011" },
    { label: "Work the land", value: pct(farm, 0), sub: "of main workers, 2011" },
  ]));

  // --- workers by industry --------------------------------------------------------------------------------------
  const indBody = section(el, { title: "What India does", kicker: "Main workers, 2011", note: "Hover an industry to light up the states where it takes the largest share of workers; click it to rank the cities that specialise in it." });
  const indBars = barList(indBody, {
    ariaLabel: "Main workers by industry",
    rows: industries.map((k) => ({ key: k, label: indName(k), full: nation.industries[k], value: n.jobs[k], text: count3(n.jobs[k]), sub: pct(nShare(k)), icon: indIcon(k) })).sort((a, b) => b.value - a.value),
    onHover: (r) => {
      if (!r) return link.hover(null);
      const top = states.rows.map((s) => ({ s, v: share(s, r.key) })).filter((x) => fin(x.v)).sort((a, b) => b.v - a.v).slice(0, 8);
      link.hover({ ...rowsHighlight(states, top.map((x) => x.s), { dim: true }), label: "" });
    },
    onClick: (r) => { setIndustry(r.key); specBody.scrollIntoView({ behavior: "smooth", block: "start" }); },
  });

  // --- states: GSDP on the map and in a table -------------------------------------------------------------------
  const withGdp = states.rows.filter((r) => fin(r.v.gdp) && r.o.label);
  const none = states.rows.filter((r) => !fin(r.v.gdp)).map((r) => r.name);
  const sBody = section(el, { title: "State economies", note: `Each circle is a state or UT: its area is the GSDP of ${esc(year)}, its colour the income per person (per capita NSDP). Click one to open it.` });
  const incDomain = robustDomain(withGdp.map((r) => r.v.pc_nsdp), 0.03, true) || [5e4, 5e5];
  const incColor = colorScale({ type: "seq", domain: incDomain, ramp: RAMPS.gold });
  const gMax = Math.max(...withGdp.map((r) => r.v.gdp));
  const bubbles = ctx.bubbles("gsdp", {
    rMax: 34, minR: 2, alpha: 0.6,
    tip: (b) => `<b>${esc(b.row.name)}</b><br>GSDP <b>${money(b.row.v.gdp)}</b><br>Income per person <b>${money(b.row.v.pc_nsdp)}</b>`,
    onHover: (b) => { table.setHot(b ? b.key : null); scatter.setHot(b ? b.key : null); link.hover(b ? rowsHighlight(states, [b.row]) : null); },
    onClick: (b) => states.focus(b.row),
  });
  const bubbleItems = withGdp.map((r) => ({ key: r.key, x: r.o.label.x, y: r.o.label.y, value: r.v.gdp, color: incColor(r.v.pc_nsdp), row: r }));
  bubbles.set(bubbleItems, { vMax: gMax });
  const showBubbles = document.createElement("label");
  showBubbles.className = "cn-check";
  showBubbles.innerHTML = `<input type="checkbox" checked> Show GSDP circles`;
  showBubbles.querySelector("input").addEventListener("change", (e) => bubbles.set(e.target.checked ? bubbleItems : [], { vMax: gMax }));
  sBody.appendChild(showBubbles);
  sBody.insertAdjacentHTML("beforeend", rampLegend({ ramp: RAMPS.gold, domain: incDomain, fmt: moneyCell, label: "Income per person" })
    + sizeLegend([1e12, 1e13, 4e13].filter((v) => v <= gMax), (v) => 34 * Math.sqrt(v / gMax), moneyCell, "Circle area = GSDP (at the home zoom)"));
  const table = createTable(sBody, {
    caption: "States and union territories by GSDP", rank: true, maxHeight: 300, rows: states.rows, sort: { key: "gdp", dir: "desc" },
    columns: [
      { key: "name", label: "State/UT", align: "l", value: (r) => r.name, text: (r) => r.name },
      { key: "gdp", label: "GSDP", value: (r) => r.v.gdp, text: (r) => moneyCell(r.v.gdp) + otherYear(states.field("gdp"), r, year), tip: (r) => money(r.v.gdp), bar: { max: gMax, color: "rgba(224,181,76,.35)" } },
      { key: "pc", label: "Income per person", value: (r) => r.v.pc_nsdp, text: (r) => moneyCell(r.v.pc_nsdp) + otherYear(states.field("pc_nsdp"), r, year), tip: (r) => money(r.v.pc_nsdp) },
      { key: "growth", label: "People 2011–26 ≈", value: (r) => r.v.growth, text: (r) => signedPct(r.v.growth) },
    ],
    onHover: (r) => { link.hover(r ? rowsHighlight(states, [r]) : null); bubbles.setHot(r ? r.key : null); scatter.setHot(r ? r.key : null); },
    onClick: (r) => states.focus(r),
  });
  if (none.length) sBody.insertAdjacentHTML("beforeend", `<p class="cn-note">RBI publishes no GSDP for: ${esc(none.join("; "))}.</p>`);

  // --- specialisation -------------------------------------------------------------------------------------------
  const specBody = section(el, { title: "Who specialises in what", note: `Location quotient (LQ): the industry's share of a city's main workers ÷ its share of India's. ×2 means twice as concentrated as the country. Cities of ${count3(CITY_MIN)}+ people; the 15 most specialised are outlined on the map.` });
  let industry = industries.includes(params.industry) ? params.industry : "manufacturing";
  const indSel = selectBox(specBody, { label: "Industry", value: industry, options: industries.map((k) => ({ value: k, label: indName(k) })), onChange: (v) => setIndustry(v) });
  const specInfo = document.createElement("p");
  specInfo.className = "cn-note";
  specBody.appendChild(specInfo);
  const big = cities.rows.filter((r) => (r.v.population || 0) >= CITY_MIN);
  const specCols = (maxLq) => [
    { key: "name", label: "City", align: "l", value: (r) => r.name, html: (r) => `${esc(r.name)} <span class="sub">${esc(r.sub)}</span>` },
    { key: "share", label: "Share ≈", value: (r) => share(r, industry), text: (r) => pct(share(r, industry)) },
    { key: "lq", label: "LQ", value: (r) => lq(r, industry), text: (r) => lqText(lq(r, industry)), bar: { max: maxLq, color: "rgba(74,134,214,.45)" } },
    { key: "workers", label: "Workers ≈", value: (r) => r.o.jobs?.[industry], text: (r) => count3(r.o.jobs?.[industry]) },
  ];
  const specTable = createTable(specBody, {
    caption: "Most specialised cities", rank: true, maxHeight: 260, rows: [], columns: specCols(1), sort: { key: "lq", dir: "desc" },
    onHover: (r) => link.hover(r ? rowsHighlight(cities, [r]) : null),
    onClick: (r) => cities.focus(r),
  });

  // --- income against work --------------------------------------------------------------------------------------
  const scBody = section(el, { title: "Income and work", note: `Each dot is a state or UT: income per person across, the share of its workers in the chosen industry up, size = population. Try “Agricultural labourers” against “Finance”. Drag a rectangle to select states.` });
  const scSel = selectBox(scBody, { label: "Industry", value: industry, options: industries.map((k) => ({ value: k, label: indName(k) })), onChange: (v) => setIndustry(v) });
  const scatter = createScatter(scBody, {
    points: [], height: 300,
    x: { label: "Income per person (NSDP)", fmt: moneyCell, log: true },
    y: { label: "Share of main workers", fmt: (v) => fmtShort("pct", v) },
    size: { label: "Population", fmt: count3, max: 15, min: 2.5 },
    onHover: (p) => { link.hover(p ? rowsHighlight(states, [p.row]) : null); bubbles.setHot(p ? p.key : null); table.setHot(p ? p.key : null, false); },
    onClick: (p) => states.focus(p.row),
    onBrush: (set) => {
      const sel = set ? states.rows.filter((r) => set.has(r.key)) : [];
      link.base(sel.length ? rowsHighlight(states, sel, { dim: true }) : specHighlight(), { frame: sel.length > 1 });
      bubbles.setSelected(set);
      selInfo.show(sel, "states and UTs");
    },
  });
  const clearSel = () => { scatter.setSelected(null); link.base(specHighlight()); bubbles.setSelected(null); selInfo.hide(); };
  const selInfo = selectionInfo(scBody, clearSel);

  let specTop = [];
  const specHighlight = () => (specTop.length ? rowsHighlight(cities, specTop, { ringMax: 15 }) : null);
  function setIndustry(k) {
    industry = k;
    indSel.set(k);
    scSel.set(k);
    const list = big.filter((r) => fin(lq(r, k))).sort((a, b) => lq(b, k) - lq(a, k));
    specTop = list.slice(0, 15);
    specTable.setColumns(specCols(Math.max(1, ...list.slice(0, 40).map((r) => lq(r, k)))), { key: "lq", dir: "desc" });
    specTable.setRows(list);
    specInfo.innerHTML = `India: <b>${pct(nShare(k))}</b> of main workers (${count3(n.jobs?.[k])}), in: ${esc(nation.industries[k])}.`;
    if (!scatter.selected) link.base(specHighlight());
    indBars.setSelected(k);
    scatter.update({
      points: states.rows.filter((r) => fin(r.v.pc_nsdp) && fin(share(r, k))).map((r) => ({ key: r.key, x: r.v.pc_nsdp, y: share(r, k), s: r.v.population, label: r.name, sub: "", row: r })),
      labels: [...states.rows].sort((a, b) => b.v.population - a.v.population).slice(0, 8).map((r) => r.key),
      refY: [{ v: nShare(k), label: `India ${pct(nShare(k))}` }],
    });
  }
  setIndustry(industry);

  el.insertAdjacentHTML("beforeend", sourcesHtml(data, ["rbi_gsdp", "census2011_b04", "census2011_pca", "population_projections"], [
    `Money is of ${esc(year)}; workers are of 2011, counted where they live. The two are thirteen years apart: read the last chart as a pattern, not a cause.`,
    `Main workers worked six months or more in the year before the census. People with less work (marginal workers) are left out${fin(n.workers) ? `: ${pct(1 - n.employed / n.workers, 0)} of all workers` : ""}.`,
    "Income per person is Net State Domestic Product ÷ people: output per head, not what a typical household earns.",
    "A city's industry mix is its 2011 district's urban mix (≈): the Census did not tabulate industries for each city. No GDP is published for cities, so none is ranked here.",
  ]));

  return {
    onMapHover(h) {
      const s = h.cell >= 0 ? states.rowAtCell(h.cell) : null, c = h.cell >= 0 ? cities.rowAtCell(h.cell) : null;
      scatter.setHot(s ? s.key : null);
      specTable.setHot(c ? c.key : null);
    },
    onEscape() {
      if (scatter.selected) { clearSel(); return true; }
      return false;
    },
  };
}
