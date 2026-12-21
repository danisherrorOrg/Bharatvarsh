// Knowledge advisor: literacy, graduates in the cities and the Science yield (Census of India 2011).
import { esc, fin, ratio, colorScale, robustDomain, RAMPS } from "../core/util.js";
import { pct, count3, fmtShort } from "../core/fmt.js";
import { barList, histogram, rampLegend } from "../core/charts.js";
import { createTable } from "../core/table.js";
import { createScatter } from "../core/scatter.js";
import { section, tiles, segmented, mapPicker, sourcesHtml, topBy, selectionInfo } from "../core/view.js";
import { rowsHighlight, extendData } from "../core/data.js";
import { scienceLens } from "../core/lenses.js";

const CITY_MIN = 250000;

export async function mount(ctx) {
  const { data, el, link } = ctx;
  const { citizens } = await extendData(data, ["citizens"]); // graduates of the cities
  const graduates = citizens?.national?.education?.shares?.graduate ?? null;
  const n = data.nat;
  const { states, cities, districts } = data.levels;
  const sci = data.nation.yields?.find((y) => y.key === "science");
  const natSci = n.yields?.science;
  const natShare = ratio(natSci, n.employed);

  el.insertAdjacentHTML("beforeend", tiles([
    { label: "Literacy", value: pct(n.literacy), sub: "of people aged 7+, 2011" },
    { label: "Graduates in cities", value: pct(graduates), sub: "of people 25+, 2011" },
    { label: "Science workers", value: count3(natSci), sub: `${pct(natShare)} of main workers`, color: sci?.color },
  ]));

  // --- the map: literacy by default, or the Science yield's share by city ---------------------------------------
  const mapRow = document.createElement("div");
  mapRow.className = "adv-sec adv-mapsec";
  el.appendChild(mapRow);
  const picker = mapPicker(ctx, mapRow, {
    value: "literacy",
    options: [
      { value: "literacy", label: "Literacy", lens: () => "literacy" },
      { value: "science", label: "Science jobs", lens: () => scienceLens(data) },
      { value: "terrain", label: "Terrain", lens: () => null },
    ],
  });

  // --- literacy -------------------------------------------------------------------------------------------------
  let hist = null, scatter = null, clearSel = () => {}, lv = () => null;
  if (districts) {
    const known = districts.rows.filter((r) => fin(r.v.literacy));
    const lBody = section(el, { title: "Who can read and write", note: "Districts by literacy (people aged 7 and over). Hover a bar to outline those districts." });
    hist = histogram(lBody, {
      values: known.map((r) => ({ key: r.key, v: r.v.literacy })), bins: 30, domain: [0.35, 1], height: 120,
      fmt: (v) => fmtShort("pct", v), unitLabel: "districts", label: "Histogram of district literacy",
      colorOf: (_, t) => colorScale({ type: "seq", domain: [0, 1], ramp: RAMPS.seq })(t),
      markers: [{ v: n.literacy, label: `India ${pct(n.literacy)}` }],
      onHover: (bin) => link.hover(bin ? rowsHighlight(districts, bin.keys.map((k) => districts.byKey.get(k)), { dim: true }) : null),
    });
    createTable(lBody, {
      caption: "District literacy", rank: true, maxHeight: 240, search: "Search districts", rows: known,
      columns: [
        { key: "name", label: "District", align: "l", value: (r) => r.name, html: (r) => `${esc(r.name)} <span class="sub">${esc(r.sub)}</span>` },
        { key: "population", label: "People", value: (r) => r.v.population, text: (r) => count3(r.v.population) },
        { key: "literacy", label: "Literacy", value: (r) => r.v.literacy, text: (r) => pct(r.v.literacy), bar: { max: 1, color: "rgba(74,134,214,.4)" } },
        { key: "urban", label: "In towns", value: (r) => r.v.urban, text: (r) => pct(r.v.urban, 0) },
      ],
      sort: { key: "literacy", dir: "asc" },
      onHover: (r) => link.hover(r ? rowsHighlight(districts, [r]) : null),
      onClick: (r) => districts.focus(r),
    });

    // --- literacy vs poverty ------------------------------------------------------------------------------------
    const dBody = section(el, { title: "Literacy and poverty", note: "Literacy in 2011 across, people multidimensionally poor in 2019–21 up; colour = share of people in towns. Drag to select; hover the map to find a place." });
    let level = "districts";
    segmented(dBody, { label: "Places", value: level, options: [{ value: "districts", label: "Districts" }, { value: "states", label: "States" }], onChange: (v) => { level = v; draw(); } });
    lv = () => data.levels[level];
    const urban = (r) => (level === "states" ? r.v.urban_share : r.v.urban);
    const uDom = robustDomain(known.map((r) => r.v.urban), 0.02) || [0, 1];
    const uColor = colorScale({ type: "seq", domain: uDom, ramp: RAMPS.seq });
    clearSel = () => { scatter.setSelected(null); link.base(null); selInfo.hide(); };
    scatter = createScatter(dBody, {
      height: 300, points: [],
      x: { label: "Literacy, 2011", fmt: (v) => fmtShort("pct", v) },
      y: { label: "Multidimensionally poor, 2019–21", fmt: (v) => fmtShort("pct", v) },
      size: { label: "Population", fmt: count3, max: 13, min: 1.6 },
      color: (c) => uColor(c), colorLabel: "In towns", colorFmt: (v) => pct(v),
      onHover: (p) => link.hover(p ? rowsHighlight(lv(), [p.row]) : null),
      onClick: (p) => lv().focus(p.row),
      onBrush: (set) => {
        const sel = set ? lv().rows.filter((r) => set.has(r.key)) : [];
        link.base(sel.length ? rowsHighlight(lv(), sel, { dim: true }) : null, { frame: sel.length > 1 });
        selInfo.show(sel, level === "states" ? "states and UTs" : "districts");
      },
    });
    dBody.insertAdjacentHTML("beforeend", rampLegend({ ramp: RAMPS.seq, domain: uDom, fmt: (v) => fmtShort("pct", v), label: "People in towns" }));
    const selInfo = selectionInfo(dBody, () => clearSel());
    function draw() {
      clearSel();
      const rows = lv().rows;
      scatter.update({
        points: rows.map((r) => ({ key: r.key, x: r.v.literacy, y: r.v.mpi_poor, s: r.v.population, c: urban(r), label: r.name, sub: level === "states" ? "" : r.sub, row: r })),
        labels: topBy(rows, (r) => r.v.population, { n: 6 }).map((x) => x.r.key),
      });
    }
    draw();
  }

  // --- the cities: graduates and the Science yield --------------------------------------------------------------
  const share = (r) => ratio(r.v.y_science, r.v.employed);
  const MODES = {
    graduates: { label: "Graduates", note: "People aged 25 and over with a degree, 2011.", f: (r) => r.v.cz_degree, min: CITY_MIN, text: (v) => pct(v), sub: () => "" },
    share: { label: "Science share ≈", note: `${sci?.description || "Science workers"} Share of the city's main workers.`, f: share, min: CITY_MIN, text: (v) => pct(v), sub: (r) => `×${(share(r) / natShare).toFixed(1)} India` },
    abs: { label: "Science workers ≈", note: sci?.description || "", f: (r) => r.v.y_science, min: 0, text: count3, sub: (r) => pct(share(r)) },
  };
  if (!cities.rows.some((r) => fin(r.v.cz_degree))) delete MODES.graduates;
  const cBody = section(el, { title: "Cities of learning" });
  let mode = Object.keys(MODES)[0];
  segmented(cBody, { label: "Rank by", value: mode, options: Object.entries(MODES).map(([value, m]) => ({ value, label: m.label })), onChange: (v) => { mode = v; drawCities(); } });
  const cHost = document.createElement("div");
  cBody.appendChild(cHost);
  function drawCities() {
    const m = MODES[mode];
    cHost.innerHTML = `<p class="adv-note">${esc(m.note)}${m.min ? ` Cities of ${count3(m.min)}+ people.` : ""}</p>`;
    barList(cHost, {
      rank: true, ariaLabel: m.label,
      rows: topBy(cities.rows, m.f, { n: 12, min: m.min }).map((x) => ({ key: x.r.key, label: x.r.name, sub: [x.r.sub, m.sub(x.r)].filter(Boolean).join(" · "), value: x.v, text: m.text(x.v), color: sci?.color, row: x.r })),
      onHover: (r) => link.hover(r ? rowsHighlight(cities, [r.row]) : null),
      onClick: (r) => cities.focus(r.row),
    });
    if (mode !== "graduates") {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "adv-mini";
      b.textContent = "Colour the map by science jobs";
      b.addEventListener("click", () => picker.set("science"));
      cHost.appendChild(b);
    }
  }
  drawCities();

  el.insertAdjacentHTML("beforeend", sourcesHtml(data, ["census2011_pca", "census2011_cities", "census2011_b04", "niti_mpi"], [
    "Literate means able to read and write with understanding in any language, as told to the census enumerator; no test is given and no schooling is needed.",
    "Science workers cover whole industries (IT, finance, real estate, professional services): a law firm's receptionist counts, a hospital's researcher does not. A city's figure is its district's urban mix applied to its own workers (≈).",
    "Graduates are known only for the cities with a Census table of their own (towns of 1 lakh or more).",
    ...data.districtNotes,
  ]));

  return {
    onMapHover(h) {
      if (!districts) return;
      const r = h.cell >= 0 ? lv().rowAtCell(h.cell) : null;
      scatter.setHot(r ? r.key : null);
      const d = h.cell >= 0 ? districts.rowAtCell(h.cell) : null;
      hist.setHot(d ? hist.binOf(d.v.literacy)?.i ?? null : null);
    },
    onEscape() {
      if (scatter?.selected) { clearSel(); return true; }
      return false;
    },
  };
}
