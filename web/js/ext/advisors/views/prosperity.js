// Prosperity & Homes advisor: multidimensional poverty (NITI Aayog), what homes have (Census 2011, NFHS-5) and state
// income (RBI). India publishes no district or city figures for household income, rents or house prices.
import { esc, fin, colorScale, RAMPS } from "../core/util.js";
import { money, moneyCell, pct, count3, fmtShort } from "../core/fmt.js";
import { barList, histogram, rampLegend } from "../core/charts.js";
import { createTable } from "../core/table.js";
import { createScatter } from "../core/scatter.js";
import { section, tiles, selectBox, lensButton, sourcesHtml, topBy, selectionInfo } from "../core/view.js";
import { rowsHighlight, weightedMean } from "../core/data.js";
import { otherYear } from "../core/provenance.js";
import { pick } from "../../../i18n/index.js";

// District columns about homes: [key, what its share is weighted by to give India's figure].
const HOME = [
  ["electricity", "households"], ["banking", "households"], ["phone", "households"], ["tv", "households"], ["latrine", "households"],
  ["tap_water", "households"], ["two_wheeler", "households"], ["computer", "households"], ["car", "households"], ["no_assets", "households"],
  ["clean_fuel", "households"], ["sanitation", "population"],
];
const NFHS = new Set(["clean_fuel", "sanitation"]);

export function mount(ctx) {
  const { app, data, el, link } = ctx;
  const n = data.nat;
  const { states, districts } = data.levels;
  const year = n.gdp_year || "";
  const rich = topBy(states.rows, (r) => r.v.pc_nsdp, { n: 1 })[0], poor = topBy(states.rows, (r) => r.v.pc_nsdp, { n: 1, asc: true })[0];
  const natPoor = n.mpi_poor ?? null; // NITI Aayog's own

  el.insertAdjacentHTML("beforeend", tiles([
    { label: "Poor (MPI)", value: pct(natPoor), sub: "of people, 2019–21" },
    { label: "Richest state", value: moneyCell(rich?.v), sub: rich ? `${rich.r.name}, per person` : "" },
    { label: "Poorest state", value: moneyCell(poor?.v), sub: poor ? `${poor.r.name}, per person` : "" },
  ]));

  let povHist = null, scatter = null, clearSel = () => {};
  if (districts) {
    const field = (k) => districts.field(k);
    const homes = HOME.filter(([k]) => field(k));
    const label = (k) => `${field(k).label}${NFHS.has(k) ? " (2019–21)" : ""}`;

    // --- poverty --------------------------------------------------------------------------------------------------
    const pBody = section(el, { title: "Poverty", note: "Districts by the share of people who are multidimensionally poor: their home is deprived in at least a third of 12 weighted measures of health, schooling and living standards. Hover a bar to outline those districts." });
    const pCtl = document.createElement("div");
    pCtl.className = "cn-row";
    pBody.appendChild(pCtl);
    const lb = lensButton(app, "mpi_poor", "Poverty lens");
    if (lb) pCtl.appendChild(lb);
    const withPov = districts.rows.filter((r) => fin(r.v.mpi_poor));
    povHist = histogram(pBody, {
      values: withPov.map((r) => ({ key: r.key, v: r.v.mpi_poor })), bins: 30, domain: [0, 0.6], height: 120,
      fmt: (v) => fmtShort("pct", v), unitLabel: "districts", label: "Histogram of district poverty",
      colorOf: (_, t) => colorScale({ type: "seq", domain: [0, 1], ramp: RAMPS.heat })(t),
      markers: fin(natPoor) ? [{ v: natPoor, label: `India ${pct(natPoor)}` }] : [],
      onHover: (bin) => link.hover(bin ? rowsHighlight(districts, bin.keys.map((k) => districts.byKey.get(k)), { dim: true }) : null),
    });
    createTable(pBody, {
      caption: "District poverty", rank: true, maxHeight: 240, rows: withPov, search: "Search districts",
      columns: [
        { key: "name", label: "District", align: "l", value: (r) => r.name, html: (r) => `${esc(r.name)} <span class="sub">${esc(r.sub)}</span>` },
        { key: "population", label: "People", value: (r) => r.v.population, text: (r) => count3(r.v.population) },
        { key: "mpi_poor", label: "Poor", value: (r) => r.v.mpi_poor, text: (r) => pct(r.v.mpi_poor), bar: { max: 0.6, color: "rgba(232,119,74,.4)" } },
        { key: "literacy", label: "Literacy", value: (r) => r.v.literacy, text: (r) => pct(r.v.literacy) },
      ],
      sort: { key: "mpi_poor", dir: "desc" },
      onHover: (r) => link.hover(r ? rowsHighlight(districts, [r]) : null),
      onClick: (r) => districts.focus(r),
    });

    // --- what a home has ------------------------------------------------------------------------------------------
    const hBody = section(el, { title: "What a home has", kicker: "India, share of households", note: "Census 2011 unless marked 2019–21. Hover to light up the 40 districts with the lowest share; click to plot it below." });
    const natHome = new Map(homes.map(([k, w]) => [k, weightedMean(districts.rows, k, w)]));
    const homeBars = barList(hBody, {
      max: 1, ariaLabel: "Share of households with each amenity",
      rows: homes.map(([k]) => ({ key: k, label: label(k), value: natHome.get(k), text: `${NFHS.has(k) ? "≈ " : ""}${pct(natHome.get(k))}`, tone: k === "no_assets" ? "bad" : undefined })).sort((a, b) => b.value - a.value),
      onHover: (r) => {
        if (!r) return link.hover(null);
        const low = topBy(districts.rows, (x) => x.v[r.key], { n: 40, asc: r.key !== "no_assets" }).map((x) => x.r);
        link.hover({ ...rowsHighlight(districts, low, { dim: true }), label: "" });
      },
      onClick: (r) => { setAmenity(r.key); aBody.scrollIntoView({ behavior: "smooth", block: "start" }); },
    });

    // --- amenity against poverty ----------------------------------------------------------------------------------
    const aBody = section(el, { title: "Homes and poverty", note: "Each dot is a district: the chosen share across, poverty up, size = population. Drag a rectangle to select districts; hover the map to find one here." });
    const aCtl = document.createElement("div");
    aCtl.className = "cn-row";
    aBody.appendChild(aCtl);
    let amenity = "clean_fuel";
    const sel = selectBox(aCtl, { label: "Across", value: amenity, options: homes.map(([k]) => ({ value: k, label: label(k) })), onChange: (v) => setAmenity(v) });
    const lensSlot = document.createElement("span");
    aCtl.appendChild(lensSlot);
    const litDom = [0.4, 0.95];
    const litColor = colorScale({ type: "seq", domain: litDom, ramp: RAMPS.seq });
    clearSel = () => { scatter.setSelected(null); link.base(null); selInfo.hide(); };
    scatter = createScatter(aBody, {
      height: 310, points: [],
      x: { label: "", fmt: (v) => fmtShort("pct", v) },
      y: { label: "Multidimensionally poor", fmt: (v) => fmtShort("pct", v) },
      size: { label: "Population", fmt: count3, max: 13, min: 1.6 },
      color: (c) => litColor(c), colorLabel: "Literacy", colorFmt: (v) => pct(v),
      labels: topBy(withPov, (r) => r.v.population, { n: 6 }).map((x) => x.r.key),
      onHover: (p) => link.hover(p ? rowsHighlight(districts, [p.row]) : null),
      onClick: (p) => districts.focus(p.row),
      onBrush: (set) => {
        const rows = set ? districts.rows.filter((r) => set.has(r.key)) : [];
        link.base(rows.length ? rowsHighlight(districts, rows, { dim: true }) : null, { frame: rows.length > 1 });
        selInfo.show(rows, "districts");
      },
    });
    aBody.insertAdjacentHTML("beforeend", rampLegend({ ramp: RAMPS.seq, domain: litDom, fmt: (v) => fmtShort("pct", v), label: "Colour: literacy, 2011" }));
    const selInfo = selectionInfo(aBody, () => clearSel());
    function setAmenity(k) {
      amenity = k;
      sel.set(k);
      homeBars.setSelected(k);
      clearSel();
      lensSlot.innerHTML = "";
      const b = field(k).lens ? lensButton(app, field(k).lens) : null;
      if (b) lensSlot.appendChild(b);
      scatter.update({
        x: { label: `${label(k)}, ${field(k).unit || ""}`, fmt: (v) => fmtShort("pct", v) },
        points: withPov.map((r) => ({ key: r.key, x: r.v[k], y: r.v.mpi_poor, s: r.v.population, c: r.v.literacy, label: r.name, sub: r.sub, row: r })),
      });
    }
    setAmenity(amenity);
  }

  // --- state income ---------------------------------------------------------------------------------------------
  const iBody = section(el, { title: "Income by state", note: `Per capita Net State Domestic Product, ${esc(year)}, current prices: the output of a state per resident, before any sharing-out between its people.` });
  const withInc = [...states.rows].filter((r) => fin(r.v.pc_nsdp)).sort((a, b) => b.v.pc_nsdp - a.v.pc_nsdp);
  const incBars = barList(iBody, {
    rank: true, compact: true, ariaLabel: "Income per person by state",
    rows: withInc.map((r) => ({ key: r.key, label: r.name, sub: otherYear(states.field("pc_nsdp"), r, year).trim(), value: r.v.pc_nsdp, text: money(r.v.pc_nsdp), color: "#c9a45c", row: r })),
    onHover: (r) => link.hover(r ? rowsHighlight(states, [r.row]) : null),
    onClick: (r) => states.focus(r.row),
  });

  el.insertAdjacentHTML("beforeend", sourcesHtml(data, ["niti_mpi", "nfhs5_districts", "census2011_hl", "census2011_pca", "rbi_gsdp"], [
    "Poverty here is not about money: it counts what homes lack. NITI Aayog's index comes from the NFHS-5 sample survey (2019–21).",
    pick("The figures for India and the states are NITI Aayog's own (India 14.96%, ", "भारत और राज्यों के आंकड़े नीति आयोग के अपने हैं (भारत 14.96%, ") + `<a href="https://www.pib.gov.in/PressReleasePage.aspx?PRID=1940125" target="_blank" rel="noopener">${pick("PIB, 17 July 2023", "PIB, 17 जुलाई 2023")}</a>)${pick(".", "।")}`,
    "Most of the home figures are from the 2010 houselisting census. Electricity, phones, toilets and bank accounts have spread a long way since.",
    "India publishes no household income, rent or house price by district or city, so there is none here.",
    ...data.districtNotes,
  ]));

  return {
    onMapHover(h) {
      const s = h.cell >= 0 ? states.rowAtCell(h.cell) : null;
      incBars.setHot(s ? s.key : null);
      if (!districts) return;
      const d = h.cell >= 0 ? districts.rowAtCell(h.cell) : null;
      scatter.setHot(d ? d.key : null);
      povHist.setHot(d ? povHist.binOf(d.v.mpi_poor)?.i ?? null : null);
    },
    onEscape() {
      if (scatter?.selected) { clearSel(); return true; }
      return false;
    },
  };
}
