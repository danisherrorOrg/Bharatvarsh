// People advisor: population, growth, density, the sex ratio and the age of cities (Census of India 2011, projections).
import { fin, colorScale, robustDomain, RAMPS } from "../core/util.js";
import { int, signedPct, count3, fmtShort, fmtValue } from "../core/fmt.js";
import { barList, histogram, rampLegend } from "../core/charts.js";
import { createScatter } from "../core/scatter.js";
import { section, tiles, segmented, mapPicker, sourcesHtml, topBy, selectionInfo } from "../core/view.js";
import { rowsHighlight, extendData } from "../core/data.js";
import { pick } from "../../../i18n/index.js";
import { growthLens } from "../core/lenses.js";

const DISTRICT_MIN = 100000, AGE_CITY_MIN = 500000;

export async function mount(ctx) {
  const { data, el, link } = ctx;
  await extendData(data, ["citizens"]); // median ages of the cities
  const n = data.nat;
  const { states, cities, districts } = data.levels;
  const yrs = (n.growth_years || []).join("–");

  el.insertAdjacentHTML("beforeend", tiles([
    { label: "Residents, 2011", value: count3(n.population), sub: "the newest census" },
    { label: "In 2026 ≈", value: count3(n.population_2026), sub: `${signedPct(n.growth)} since 2011, projected` },
    { label: "Cities of 1 lakh+", value: int(cities.rows.length), sub: districts ? `${int(districts.rows.length)} districts` : "" },
  ]));

  // --- the map: growth by default, so the map tells the same story as the first chart ---------------------------
  const mapRow = document.createElement("div");
  mapRow.className = "cn-sec cn-mapsec";
  el.appendChild(mapRow);
  let gLevel = districts ? "districts" : "states";
  const picker = mapPicker(ctx, mapRow, {
    value: "growth",
    options: [
      { value: "growth", label: "Growth", lens: () => (gLevel === "districts" ? "decadal_growth" : growthLens(data)) },
      { value: "density", label: "Density", lens: () => "density" },
      { value: "sex_ratio", label: "Sex ratio", lens: () => "sex_ratio" },
      { value: "urban", label: "Urban", lens: () => "urban" },
      { value: "terrain", label: "Terrain", lens: () => null },
    ],
  });

  // --- growth ---------------------------------------------------------------------------------------------------
  const gBody = section(el, { title: "Who is growing, who is shrinking", note: `Districts: people counted in 2001 and in 2011 (districts of ${count3(DISTRICT_MIN)}+ people). States: the official projection for ${yrs}, not a count.` });
  const gHost = document.createElement("div");
  segmented(gBody, {
    label: "Areas", value: gLevel,
    options: [...(districts ? [{ value: "districts", label: "Districts 2001–11" }] : []), { value: "states", label: `States ${yrs} ≈` }],
    onChange: (v) => { gLevel = v; drawGrowth(); if (picker.value === "growth") picker.refresh(); },
  });
  gBody.appendChild(gHost);
  function drawGrowth() {
    gHost.innerHTML = "";
    const lv = data.levels[gLevel];
    const f = gLevel === "districts" ? (r) => r.v.decadal_growth : (r) => r.v.growth;
    const min = gLevel === "districts" ? DISTRICT_MIN : 0;
    const fast = topBy(lv.rows, f, { n: 8, min }), slow = topBy(lv.rows, f, { n: 8, min, asc: true });
    const max = Math.max(...[...fast, ...slow].map((x) => Math.abs(x.v)));
    const mk = (list) => list.map((x) => ({ key: x.r.key, label: x.r.name, sub: gLevel === "states" ? "" : x.r.sub, value: x.v, text: `${x.r.v.method === "estimate" ? "≈ " : ""}${signedPct(x.v)}`, tone: x.v >= 0 ? "good" : "bad", row: x.r }));
    const opts = { diverging: true, max, onHover: (r) => link.hover(r ? rowsHighlight(lv, [r.row]) : null), onClick: (r) => lv.focus(r.row) };
    gHost.insertAdjacentHTML("beforeend", `<h4 class="cn-h4">Fastest growing</h4>`);
    barList(gHost, { ...opts, rows: mk(fast), ariaLabel: "Fastest growing" });
    gHost.insertAdjacentHTML("beforeend", `<h4 class="cn-h4">${slow.every((x) => x.v < 0) ? "Shrinking" : "Slowest growing"}</h4>`);
    barList(gHost, { ...opts, rows: mk(slow), ariaLabel: "Slowest growing" });
  }
  drawGrowth();

  // --- age of cities --------------------------------------------------------------------------------------------
  const aged = cities.rows.filter((r) => fin(r.v.cz_median_age));
  if (aged.length) {
    const aBody = section(el, { title: "Young cities, old cities", note: `Median age in 2011, cities of ${count3(AGE_CITY_MIN)}+ people. Half the city is younger than this.` });
    const old = topBy(aged, (r) => r.v.cz_median_age, { n: 7, min: AGE_CITY_MIN }), young = topBy(aged, (r) => r.v.cz_median_age, { n: 7, min: AGE_CITY_MIN, asc: true });
    const mk = (list) => list.map((x) => ({ key: x.r.key, label: x.r.name, sub: x.r.sub, value: x.v, text: fmtValue("years", x.v), row: x.r }));
    const opts = { max: 40, onHover: (r) => link.hover(r ? rowsHighlight(cities, [r.row]) : null), onClick: (r) => cities.focus(r.row) };
    aBody.insertAdjacentHTML("beforeend", `<h4 class="cn-h4">Oldest</h4>`);
    barList(aBody, { ...opts, rows: mk(old), ariaLabel: "Oldest cities" });
    aBody.insertAdjacentHTML("beforeend", `<h4 class="cn-h4">Youngest</h4>`);
    barList(aBody, { ...opts, rows: mk(young), ariaLabel: "Youngest cities" });
  }

  const caveats = [
    "The 2011 census is the newest: the next one's results are not out yet. Anything for 2026 is a projection made in 2020 from the 2011 count.",
    ...data.districtNotes,
  ];
  const sources = ["census2011_pca", "census2011_a02", "population_projections", "census2011_cities"];
  if (!districts) {
    el.insertAdjacentHTML("beforeend", `<p class="cn-empty pad">The district file is not built, so the district charts are missing.</p>${sourcesHtml(data, sources, caveats)}`);
    return {};
  }

  // --- density --------------------------------------------------------------------------------------------------
  const dBody = section(el, { title: "How crowded", note: pick("Districts by residents per km² (log scale). Switch to <i>people</i> to weight each district by its population. Hover a bar to see those districts; click to keep them outlined.",
    "प्रति वर्ग किमी लोगों के हिसाब से ज़िले (लघुगणकीय पैमाना)। हर ज़िले को उसकी आबादी का भार देने के लिए <i>लोग</i> चुनें। ज़िले देखने के लिए पट्टी पर जाएं; उन्हें घेरे रखने के लिए क्लिक करें।") });
  const dCtl = document.createElement("div");
  dCtl.className = "cn-row";
  dBody.appendChild(dCtl);
  let weighted = false, pinnedBin = null, hist = null;
  segmented(dCtl, { label: "Count", value: "districts", options: [{ value: "districts", label: "Districts" }, { value: "people", label: "People" }], onChange: (v) => { weighted = v === "people"; drawHist(); } });
  const histHost = document.createElement("div");
  dBody.appendChild(histHost);
  const clearBin = () => { pinnedBin = null; link.base(null); binInfo.hide(); };
  const binInfo = selectionInfo(dBody, clearBin);
  const counted = districts.rows.filter((r) => fin(r.v.density));
  const natDensity = counted.reduce((a, r) => a + r.v.population, 0) / counted.reduce((a, r) => a + r.v.land_km2, 0);
  const rowsOf = (bin) => bin.keys.map((k) => districts.byKey.get(k));
  function drawHist() {
    histHost.innerHTML = "";
    hist = histogram(histHost, {
      values: counted.map((r) => ({ key: r.key, v: r.v.density, w: r.v.population })), log: true, bins: 30, domain: [1, 60000], weighted, height: 130,
      fmt: (v) => fmtShort("float", v), unitLabel: "districts", weightFmt: (w) => `${count3(w)} people`,
      label: "Histogram of district population density",
      colorOf: (_, t) => colorScale({ type: "seq", domain: [0, 1], ramp: RAMPS.heat })(t),
      markers: [{ v: natDensity, label: `India ${int(natDensity)}` }],
      onHover: (bin) => link.hover(bin ? rowsHighlight(districts, rowsOf(bin), { dim: true }) : null),
      onClick: (bin) => {
        if (pinnedBin === bin.i || !bin.keys.length) return clearBin();
        pinnedBin = bin.i;
        const rows = rowsOf(bin);
        link.base(rowsHighlight(districts, rows, { dim: true }), { frame: rows.length > 1 });
        binInfo.show(rows, `districts of ${fmtShort("float", bin.x0)}–${fmtShort("float", bin.x1)} people/km²`);
      },
    });
  }
  drawHist();

  // --- towns and the sex ratio ----------------------------------------------------------------------------------
  const xBody = section(el, { title: "Towns, villages and the sex ratio", note: "Each dot is a district: the share of its people in towns across, females per 1,000 males up, size = population, colour = density. Drag a rectangle to select districts; hover the map to find a district here." });
  const dDom = robustDomain(counted.map((r) => r.v.density), 0.02, true) || [1, 2000];
  const dColor = colorScale({ type: "seq", domain: dDom, log: true, ramp: RAMPS.heat });
  const clearSel = () => { scatter.setSelected(null); link.base(null); selInfo.hide(); };
  const scatter = createScatter(xBody, {
    height: 310,
    points: counted.map((r) => ({ key: r.key, x: r.v.urban, y: r.v.sex_ratio, s: r.v.population, c: r.v.density, label: r.name, sub: r.sub, row: r })),
    x: { label: "People in towns", fmt: (v) => fmtShort("pct", v) },
    y: { label: "Females per 1,000 males", fmt: (v) => int(v) },
    size: { label: "Population", fmt: count3, max: 13, min: 1.6 },
    color: (c) => dColor(c), colorLabel: "Density", colorFmt: (v) => `${fmtValue("float", v)} /km²`,
    labels: topBy(counted, (r) => r.v.population, { n: 6 }).map((x) => x.r.key),
    refY: [{ v: n.sex_ratio, label: `India ${int(n.sex_ratio)}` }],
    onHover: (p) => link.hover(p ? rowsHighlight(districts, [p.row]) : null),
    onClick: (p) => districts.focus(p.row),
    onBrush: (set) => {
      const sel = set ? districts.rows.filter((r) => set.has(r.key)) : [];
      link.base(sel.length ? rowsHighlight(districts, sel, { dim: true }) : null, { frame: sel.length > 1 });
      selInfo.show(sel, "districts");
    },
  });
  xBody.insertAdjacentHTML("beforeend", rampLegend({ ramp: RAMPS.heat, domain: dDom, log: true, fmt: (v) => fmtShort("float", v), label: "People per km²" }));
  const selInfo = selectionInfo(xBody, clearSel);

  el.insertAdjacentHTML("beforeend", sourcesHtml(data, sources, caveats));

  return {
    onMapHover(h) {
      const r = h.cell >= 0 ? districts.rowAtCell(h.cell) : null;
      scatter.setHot(r ? r.key : null);
      hist?.setHot(r ? hist.binOf(r.v.density)?.i ?? null : null);
    },
    onEscape() {
      if (scatter.selected || pinnedBin != null) { clearBin(); clearSel(); return true; }
      return false;
    },
  };
}
