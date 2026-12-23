// Energy & Resources advisor: the mapped power sites, coalfields, mines and oil & gas fields.
import { esc, fin } from "../core/util.js";
import { fmtValue, mw, int, count3 } from "../core/fmt.js";
import { barList, shareBar, stackedBars, sizeLegend } from "../core/charts.js";
import { createTable } from "../core/table.js";
import { section, tiles, chips, sourcesHtml } from "../core/view.js";
import { frameBox, focusPoint } from "../core/frame.js";
import { CEA, FUELS, AS_ON, INDIA, installedIn } from "../core/installed.js";
import { csvOf } from "../core/provenance.js";
import { pick } from "../../../i18n/index.js";
import { unproject } from "../../live/model.js";
import { glyph } from "../../../ui/icon.js";

const GROUPS = [
  { id: "thermal", label: "Power plants", types: ["nuclear", "coal_plant", "gas_plant"] },
  { id: "water", label: "Hydro", types: ["hydro"] },
  { id: "renew", label: "Wind & solar", types: ["wind", "solar"] },
  { id: "mines", label: "Coal & metal mines", types: ["coal_mine", "iron", "bauxite", "manganese", "lead_zinc", "copper", "chromite", "gold", "uranium"] },
  { id: "fields", label: "Oil & gas fields", types: ["oil", "gas"] },
];

// The whole country's installed capacity, GW, beside the older database behind the mapped sites. Renewables, large hydro and
// nuclear on 30 November 2026: MNRE's figures at https://www.saurenergy.com/solar-energy-news/india-adds-30-gw-solar-capacity-in-8-months-of-fy27-re-additions-reach-35-gw-12897635
// (biomass there: 9.82 + 1.05 from waste). Coal with lignite, and gas with diesel: the CEA's of core/installed.js, as in the table by state.
export const INSTALLED = [
  { id: "coal_plant", label: "Coal and lignite", gw: INDIA.parts.coal / 1000, when: "Aug 2026" }, { id: "solar", label: "Solar", gw: 180.54, when: "Nov 2026" },
  { id: "wind", label: "Wind", gw: 59.77, when: "Nov 2026" }, { id: "hydro", label: "Hydro, large and small", gw: 57.5, when: "Nov 2026" },
  { id: "gas_plant", label: "Gas and diesel", gw: INDIA.parts.gas / 1000, when: "Aug 2026" }, { id: null, label: "Biomass and waste", gw: 10.87, when: "Nov 2026", color: "#9bbf5a" },
  { id: "nuclear", label: "Nuclear", gw: 8.78, when: "Nov 2026" },
];

// The Type column is narrow: the short word there, the whole name in its tooltip and in the filter.
const TYPE = { coal_plant: "Coal", gas_plant: "Gas plant", hydro: "Hydro", nuclear: "Nuclear", solar: "Solar", wind: "Wind" };

// The year that a site's size is of (sources.json, the vintages): the plants 2019, the coal in the ground, the oil and gas of a year, the refineries' capacity.
const SIZE_YEAR = { wri_gppd: "2019", coal_directory: "2025", ppac_oil_gas: "2025-26", ppac_refineries: "2026" };

/** The filter as text for the link: types (none: all) | least MW | state. "" when nothing is filtered. */
export function writeFilter({ on, min, state }, all) {
  const types = on.size === all.length ? "" : all.filter((t) => on.has(t)).join(",") || "none";
  return [types, min || "", state || ""].join("|").replace(/\|+$/, "");
}
/** Its reverse; what this version does not know is left out. */
export function readFilter(text, all, states) {
  const [types = "", min = "", state = ""] = String(text || "").split("|"), list = types.split(",").filter((t) => all.includes(t)), least = Number(min);
  return { on: new Set(types === "none" ? [] : list.length ? list : all), min: least > 0 && least <= 3000 ? least : 0, state: states.includes(state) ? state : null };
}

export function mount(ctx) {
  const { app, data, el, link } = ctx;
  const res = app.data.resources;
  if (!res) {
    el.innerHTML = `<p class="cn-empty pad">resources.json is not built, so there is nothing to show here.</p>`;
    return {};
  }
  const types = res.types;
  const typeById = new Map(types.map((t) => [t.id, t]));
  const items = res.items.map((it, i) => ({ ...it, idx: i, key: String(i), sub: it.state }));
  const nat = res.summary?.national || {};
  const isMW = (t) => typeById.get(t)?.unit === "MW";
  const mwTypes = types.filter((t) => t.unit === "MW");
  const states = app.data.states || [];
  const stateIdx = new Map(states.map((s, i) => [s.abbr, i]));
  // Draw groups in GROUPS order, plus any type the groups do not list.
  const listed = new Set(GROUPS.flatMap((g) => g.types));
  const groups = GROUPS.map((g) => ({ ...g, types: g.types.filter((t) => typeById.has(t)) })).filter((g) => g.types.length);
  const extra = types.filter((t) => !listed.has(t.id)).map((t) => t.id);
  if (extra.length) groups.push({ id: "other", label: "Other", types: extra });

  const typeIds = types.map((t) => t.id), abbrs = states.map((s) => s.abbr);
  const st = readFilter(ctx.params.setup, typeIds, abbrs);
  const phone = matchMedia("(max-width: 700px)").matches;
  const R_MAX = phone ? 9 : 24;
  if (phone && app.state.cities) { // the map is a small strip above the sheet: the circles alone fill it
    const cities = app.state.cities;
    app.state.cities = [];
    ctx.cleanup(() => { app.state.cities = cities; app.requestDraw(); });
  }
  ctx.setShowResources(true);

  // --- headline -------------------------------------------------------------------------------------------------
  const totalMW = mwTypes.reduce((a, t) => a + (nat[t.id]?.value || 0), 0);
  const sites = mwTypes.reduce((a, t) => a + (nat[t.id]?.count || 0), 0);
  const top = el.appendChild(document.createElement("div"));
  top.innerHTML = tiles([
    { label: "Mapped power", value: mw(totalMW), sub: `${int(sites)} sites, about 2019` },
    { label: "Mines", value: int(groups.find((g) => g.id === "mines")?.types.reduce((a, t) => a + (nat[t]?.count || 0), 0) || 0), sub: "coalfields and major metal mines" },
    { label: "Oil & gas", value: int((nat.oil?.count || 0) + (nat.gas?.count || 0)), sub: "producing areas" },
  ]) + `<p class="cn-callout">${esc(res.summary?.note || "Totals of the mapped sites only.")}</p>`;

  // --- the country today ------------------------------------------------------------------------------------------
  const nowBody = section(el, { title: "Installed capacity today", kicker: "The whole country, 2026", note: "Every power plant, small ones and rooftop solar too. The sites on the map below come from an older list (about 2019), so solar and wind there are far smaller." });
  const nowTotal = INSTALLED.reduce((a, r) => a + r.gw, 0);
  barList(nowBody, {
    rows: INSTALLED.map((r) => ({ key: r.label, label: r.label, value: r.gw, color: r.color || typeById.get(r.id)?.color, text: `${r.gw.toFixed(1)} GW`, sub: `${Math.round((r.gw / nowTotal) * 100)}% · ${r.when}` })),
    ariaLabel: "Installed capacity by type, 2026",
  });
  nowBody.insertAdjacentHTML("beforeend", `<p class="cn-note">Sources: Ministry of New and Renewable Energy, 30 November 2026; coal and gas: Central Electricity Authority, 31 August 2026. The table by state below is all of August, so its total is a little smaller.</p>`);

  // --- the states today -------------------------------------------------------------------------------------------
  const capBody = section(el, { title: "Installed capacity by state", kicker: AS_ON, note: "What each state can draw on, in MW, by fuel: its own and private plants, and its share of the central ones, wherever they stand. Click a heading to sort, a state to go there." });
  const capRows = states.map((s) => ({ key: s.abbr, name: s.name, sub: s.abbr, level: "states", cap: installedIn(s.abbr) })).filter((r) => r.cap);
  createTable(capBody, {
    caption: "Installed capacity by state and fuel", search: "Search states", rank: true, maxHeight: 300, rows: capRows,
    total: { name: "All India", text: (c) => int(c.key === "total" ? INDIA.total : INDIA.parts[c.key]) },
    csv: (rows) => ({ name: "bharatvarsh-power-by-state.csv", text: csvOf(["State or union territory", "All fuels", ...FUELS.map((f) => f.label)],
      [...rows.map((r) => [r.name, r.cap.total, ...FUELS.map((f) => r.cap.parts[f.key])]), ["All India", INDIA.total, ...FUELS.map((f) => INDIA.parts[f.key])]],
      [["Unit", "MW"], ["Date", CEA.vintage], ["Source", `${CEA.publisher}: ${CEA.homepage}`], ["Note", "Own and private plants and the share of the central ones. Jammu and Kashmir includes Ladakh. All India also has 14,463 MW that is in no state's share."]]) }), sort: { key: "total", dir: "desc" },
    columns: [
      { key: "name", label: "State/UT", align: "l", width: "minmax(104px,1.5fr)", value: (r) => r.name, text: (r) => r.name },
      { key: "total", label: "All fuels", width: "62px", value: (r) => r.cap.total, text: (r) => int(r.cap.total) },
      ...[FUELS.at(-1), ...FUELS.slice(0, -1)].map((f) => ({ key: f.key, label: f.label, short: f.key === "renewable" ? "Solar, wind, other" : null, width: "76px", value: (r) => r.cap.parts[f.key], text: (r) => int(r.cap.parts[f.key]),
        bar: { max: Math.max(...capRows.map((r) => r.cap.parts[f.key])), color: `${typeById.get(f.type)?.color || "#c9a45c"}40` } })),
    ],
    onHover: (r) => link.hover(r ? { states: new Set([stateIdx.get(r.key)]), dimOthers: true, label: r.name } : null),
    onClick: (r) => setState(st.state === r.key ? null : r.key, true),
  });
  capBody.insertAdjacentHTML("beforeend", `<p class="cn-note">Jammu and Kashmir includes Ladakh. The source gives solar, wind, biomass and small hydro as one figure. 14,463 MW is in no state's share.</p>
    <p class="cn-note">Source: <a href="https://cea.nic.in/wp-content/uploads/installed/2026/08/IC_Aug_2026.pdf" target="_blank" rel="noopener">Central Electricity Authority, installed capacity on 31 August 2026</a></p>`);

  // --- national mix ---------------------------------------------------------------------------------------------
  const mixBody = section(el, { title: "Power sites on the map", kicker: "Mapped sites above thresholds, about 2019", note: pick("Capacity of the power sites on the map, by type. Small plants are not mapped, so this is <b>not</b> the country's total generating capacity: it shows where the large sites are and what they run on.",
    "नक्शे के बिजलीघरों की क्षमता, प्रकार के अनुसार। छोटे बिजलीघर नक्शे में नहीं हैं, इसलिए यह देश की कुल क्षमता <b>नहीं</b> है: यह दिखाता है कि बड़े बिजलीघर कहां हैं और किससे चलते हैं।") });
  const mixParts = mwTypes.map((t) => ({ key: t.id, label: t.name, value: nat[t.id]?.value || 0, color: t.color, text: mw(nat[t.id]?.value), icon: glyph(t, 14) })).sort((a, b) => b.value - a.value);
  const mixHover = (p) => {
    if (!p) { link.hover(null); bubbles.setSelected(null); return; }
    const set = new Set(visible().filter((it) => it.type === p.key).map((it) => it.idx));
    link.hover({ resources: set, dimOthers: true });
    bubbles.setSelected(new Set(visible().filter((it) => it.type === p.key).map((it) => it.key)));
  };
  const solo = (typeId) => {
    const only = st.on.size === 1 && st.on.has(typeId);
    st.on = only ? new Set(types.map((t) => t.id)) : new Set([typeId]);
    typeChips.set(st.on);
    apply();
  };
  shareBar(mixBody, { parts: mixParts, legend: false, onHover: mixHover, onClick: (p) => solo(p.key) });
  const mixBars = barList(mixBody, {
    rows: mixParts.map((p) => ({ ...p, sub: `${int(nat[p.key]?.count || 0)} sites` })),
    onHover: mixHover, onClick: (p) => solo(p.key), ariaLabel: "Mapped capacity by type",
  });

  // --- filters --------------------------------------------------------------------------------------------------
  const fBody = section(el, { title: "Filter the map", note: "Toggle types (Alt-click to show only one). The map dims the terrain and draws each power site as a circle sized by its capacity." });
  const typeChips = chips(fBody, {
    label: "Resource types",
    items: groups.flatMap((g) => g.types.map((t) => {
      const ty = typeById.get(t);
      return { key: t, label: ty.name, color: ty.color, icon: glyph(ty, 13), count: nat[t]?.count ?? null };
    })),
    onChange: (on) => { st.on = on; apply(); },
  });
  const quick = document.createElement("div");
  quick.className = "cn-row";
  quick.innerHTML = groups.map((g) => `<button type="button" class="cn-mini" data-g="${g.id}">${esc(g.label)}</button>`).join("") +
    `<button type="button" class="cn-mini" data-g="all">All</button><button type="button" class="cn-mini" data-g="none">None</button>`;
  fBody.appendChild(quick);
  quick.addEventListener("click", (e) => {
    const g = e.target.closest("[data-g]")?.dataset.g;
    if (!g) return;
    st.on = g === "all" ? new Set(types.map((t) => t.id)) : g === "none" ? new Set() : new Set(groups.find((x) => x.id === g).types);
    typeChips.set(st.on);
    apply();
  });
  const slider = document.createElement("div");
  slider.className = "cn-slider";
  slider.innerHTML = `<label><span>Minimum size</span><input type="range" min="0" max="3000" step="100" value="${st.min}" aria-label="Minimum power-site capacity in MW"><b>Any size</b></label>
    <p class="cn-note cn-min-note" hidden>Mines and oil &amp; gas fields are hidden while a minimum is set: they are not measured in MW.</p>`;
  fBody.appendChild(slider);
  const range = slider.querySelector("input");
  const showMin = () => {
    range.value = st.min;
    slider.querySelector("b").textContent = st.min ? `≥ ${int(st.min)} MW` : "Any size";
    slider.querySelector(".cn-min-note").hidden = !st.min;
  };
  range.addEventListener("input", () => { st.min = +range.value; showMin(); apply(); });
  typeChips.set(st.on);
  showMin();
  const stateChip = document.createElement("div");
  stateChip.className = "cn-row cn-filterbar";
  fBody.appendChild(stateChip);
  stateChip.addEventListener("click", (e) => { if (e.target.closest("[data-clear-state]")) setState(null); });
  const legendBox = document.createElement("div");
  fBody.appendChild(legendBox);

  // --- top sites ------------------------------------------------------------------------------------------------
  const tBody = section(el, { title: "Sites", note: "Every mapped site that passes the filters. Click one to go there and open its card." });
  const sizeSort = (r) => (isMW(r.type) && fin(r.value) ? r.value : null);
  const table = createTable(tBody, {
    caption: "Mapped resource sites",
    search: "Search sites and states",
    searchText: (r) => `${r.name} ${states[stateIdx.get(r.state)]?.name || ""} ${app.w.raw.counties[r.district]?.name || ""} ${r.detail || ""} ${typeById.get(r.type)?.name || ""}`,
    rank: true,
    columns: [
      { key: "name", label: "Site", align: "l", width: "minmax(0,1.7fr)", value: (r) => r.name, html: (r) => `<span class="ic">${glyph(typeById.get(r.type), 13)}</span>${esc(r.name)}` },
      { key: "type", label: "Type", align: "l", width: "minmax(64px,.75fr)", value: (r) => typeById.get(r.type)?.name, text: (r) => TYPE[r.type] || typeById.get(r.type)?.name || r.type, tip: (r) => typeById.get(r.type)?.name },
      { key: "state", label: "State", align: "l", width: "46px", value: (r) => r.state, text: (r) => r.state || "–" },
      { key: "value", label: "Size", width: "minmax(0,.95fr)", value: sizeSort, text: (r) => sizeText(r), title: "Sort by capacity (MW; other units sort last)" },
    ],
    rows: [],
    sort: { key: "value", dir: "desc" },
    maxHeight: 300,
    csv: (rows) => ({ name: "bharatvarsh-sites.csv", text: csvOf(["Site", "Type", "State", "District", "Size", "Unit", "Year of size", "Average start year", "Latitude", "Longitude", "Details", "Source"],
      rows.map((r) => {
        const t = typeById.get(r.type) || {}, g = app.w.grid, sized = fin(r.value);
        // A site whose point lies off the coast of the map stands at the middle of its hex: that is no position to give.
        const at = Math.abs(r.x - g.cx(r.cell)) < 0.2 && Math.abs(r.y - g.cy(r.cell)) < 0.2 ? null : unproject(app.w.raw.projection, r.x, r.y);
        return [r.name, t.name, states[stateIdx.get(r.state)]?.name, app.w.raw.counties[r.district]?.name, r.value, sized ? t.unit : null, sized ? SIZE_YEAR[t.source] : null,
          /^started (\d{4})/.exec(r.detail || "")?.[1], at?.lat.toFixed(3), at?.lon.toFixed(3), r.detail, data.source(t.source)?.title || t.source];
      }),
      [["Note", "Only sites above each type's threshold. Power plants are as of 2019. A solar or wind site of many projects is placed at their middle. No latitude and longitude: the map knows only the hex (about 28 km across) that the site is in."]]) }),
    onHover: (r) => {
      link.hover(r ? { resources: new Set([r.idx]), dimOthers: true, label: r.name } : null);
      bubbles.setHot(r ? r.key : null);
    },
    onClick: (r) => openCard(r),
  });
  function sizeText(r) {
    const t = typeById.get(r.type);
    if (!fin(r.value)) return "–";
    if (t?.unit === "MW") return `${int(r.value)} MW`; // one unit all down the column
    if (r.type === "coal_mine") return `${count3(r.value)} Mt`; // resources in the ground, million tonnes
    return t?.unit ? `${count3(r.value)} ${t.unit}` : fmtValue("float", r.value);
  }
  function openCard(r) {
    link.hover({ resources: new Set([r.idx]), dimOthers: true, noBeacon: true }); // the card's own pin marks it
    flyTo(r);
    app.openSite?.("resources", String(r.idx));
  }
  function flyTo(r) {
    focusPoint(app, r.x, r.y, Math.min(app.cam.maxScale, Math.max(app.cam.scale, (app.cam.fitScale || 1) * 3.2)));
  }

  // --- per state ------------------------------------------------------------------------------------------------
  const sBody = section(el, { title: "Power sites by state", note: "Mapped capacity per state or UT, by type; it follows the filters above. Click a state to filter everything to it; click it again to clear." });
  const stackBox = sBody.appendChild(document.createElement("div"));
  let stacks = null, stackKey = "";
  // The sites that pass the type and size filters, summed by state: the chart follows the filters, not the chosen state.
  function drawStates() {
    const keys = mwTypes.filter((t) => st.on.has(t.id)), key = `${keys.map((t) => t.id)}|${st.min}`;
    if (key !== stackKey) {
      stackKey = key;
      const sums = new Map();
      for (const it of items) {
        if (!isMW(it.type) || !st.on.has(it.type) || !fin(it.value) || it.value < st.min || !it.state) continue;
        const p = sums.get(it.state) || sums.set(it.state, {}).get(it.state);
        p[it.type] = (p[it.type] || 0) + it.value;
      }
      const rows = states.map((s, i) => { const parts = sums.get(s.abbr) || {}, total = Object.values(parts).reduce((x, y) => x + y, 0); return { key: s.abbr, label: s.name, idx: i, parts, total, text: mw(total) }; })
        .filter((r) => r.total > 0).sort((x, y) => y.total - x.total);
      const none = states.filter((s) => !sums.has(s.abbr)).map((s) => s.abbr);
      stackBox.innerHTML = `<p class="cn-note cn-shown">${esc(keys.length === mwTypes.length ? "All fuels" : keys.length ? `Showing: ${keys.map((t) => t.name).join(", ")}` : "No power type is chosen in the filter above.")}</p>`;
      stacks = !keys.length ? null : stackedBars(stackBox, {
        rows, keys: keys.map((t) => ({ key: t.id, label: t.name, color: t.color })), fmt: (v) => mw(v),
        ariaLabel: "Mapped power capacity by state",
        onHover: (x) => {
          if (!x) return link.hover(null);
          const set = x.part ? new Set(visible().filter((it) => it.state === x.row.key && it.type === x.part).map((it) => it.idx)) : undefined;
          link.hover({ states: new Set([x.row.idx]), resources: set, dimOthers: true, label: x.part ? `${x.row.label}: ${typeById.get(x.part)?.name || x.part}` : x.row.label });
        },
        onClick: (x) => setState(st.state === x.row.key ? null : x.row.key, true),
      });
      if (keys.length && none.length) stackBox.insertAdjacentHTML("beforeend", `<p class="cn-note">${esc(`No mapped site of these: ${none.join(", ")}.`)}</p>`);
    }
    stacks?.setSelected(st.state);
  }

  // --- explainer ------------------------------------------------------------------------------------------------
  const eBody = section(el, { title: "What the symbols mean", note: "Each resource type, the threshold a site must pass to be mapped, and where the data comes from." });
  eBody.innerHTML = groups.map((g) => `<h4 class="cn-h4">${esc(g.label)}</h4>${g.types.map((t) => {
    const ty = typeById.get(t);
    const s = nat[t] || {};
    const src = data.source(ty.source);
    const total = fin(s.value) ? (ty.unit === "MW" ? mw(s.value) : `${count3(s.value)} ${ty.unit}`) : "";
    return `<div class="cn-explain" style="--cc:${esc(ty.color)}"><span class="ic">${glyph(ty, 22)}</span><div>
      <b>${esc(ty.name)}</b> <span class="sub">${int(s.count || 0)} mapped${total ? ` · ${esc(total)}` : ""}${ty.unit ? ` · measured in ${esc(ty.unit)}` : " · no figure"}</span>
      <p>${esc(ty.description)}</p><span class="src"><span>Source:</span> <span>${esc(src ? src.title : ty.source)}</span>${src ? ` (<span>${esc(src.vintage || src.publisher)}</span>)` : ""}</span></div></div>`;
  }).join("")}`).join("");

  el.insertAdjacentHTML("beforeend", sourcesHtml(data, ["wri_gppd", "coal_directory", "metal_mines", "ppac_oil_gas"], [
    pick("Only sites above each type's threshold are mapped (e.g. coal plants of 1,000 MW or more, solar parks of 200 MW or more), so totals are <b>not</b> state or national capacity.",
      "नक्शे पर हर प्रकार के केवल बड़े स्थल हैं (जैसे 1,000 MW या बड़े कोयला बिजलीघर, 200 MW या बड़े सौर पार्क), इसलिए जोड़ राज्य या देश की कुल क्षमता <b>नहीं</b> है।"),
    "Capacity is installed capacity (MW), not how much electricity a site produces: a 1,000 MW solar farm generates far less in a year than a 1,000 MW nuclear plant.",
    "Power plants are as WRI's database lists them, with capacities of about 2019: solar and wind have grown several times over since.",
    "Coalfields are sized by the coal in the ground (Coal Directory of India), not by output; oil and gas areas by yearly production (PPAC). These units cannot be added to MW. Metal mines are a hand-placed list with no figures.",
    "A site counts in the state its source files it under, else the state whose official outline holds it; a few border and offshore sites sit in a hex another state owns.",
  ]));

  // --- map ------------------------------------------------------------------------------------------------------
  const bubbles = ctx.bubbles("sites", {
    rMax: R_MAX, minR: phone ? 1.6 : 2.5,
    tip: (b) => {
      const it = b.it, t = typeById.get(it.type);
      return `<b>${esc(it.name)}</b><br>${esc(t.name)} · <b>${esc(mw(it.value))}</b>${it.state ? ` · ${esc(it.state)}` : ""}${it.detail ? `<br><span class="sub">${esc(it.detail)}</span>` : ""}`;
    },
    onHover: (b) => table.setHot(b ? b.key : null),
    onClick: (b) => { table.setHot(b.key); openCard(b.it); },
  });

  function visible() {
    return items.filter((it) => st.on.has(it.type) && (!st.min || (isMW(it.type) && fin(it.value) && it.value >= st.min)) && (!st.state || it.state === st.state));
  }

  function setState(abbr, fly = false) {
    st.state = abbr;
    apply();
    if (abbr && fly) {
      const b = app.highlightBounds({ states: new Set([stateIdx.get(abbr)]) });
      if (b) frameBox(app, b, { pad: 30, maxScale: 2.6 });
    }
  }

  function apply() {
    app.hash.update();
    const typesOn = st.min ? new Set([...st.on].filter(isMW)) : st.on;
    const all = typesOn.size === types.length && !st.min;
    ctx.setResourceFilter(all ? null : { types: new Set(typesOn), minValue: st.min || undefined });
    drawStates();
    const vis = visible();
    table.setRows(vis);
    const mwVis = vis.filter((it) => isMW(it.type) && fin(it.value));
    const vMax = Math.max(1, ...items.filter((it) => isMW(it.type) && fin(it.value)).map((it) => it.value));
    bubbles.set(mwVis.map((it) => ({ key: it.key, x: it.x, y: it.y, value: it.value, color: typeById.get(it.type).color, it })), { vMax });
    const sIdx = st.state ? stateIdx.get(st.state) : null;
    link.base({ dimOthers: true, states: sIdx != null ? new Set([sIdx]) : undefined });
    stateChip.innerHTML = st.state
      ? `<span class="cn-fchip"><span>State</span>: <b>${esc(states[sIdx]?.name || st.state)}</b> · ${int(vis.length)} sites<button type="button" data-clear-state aria-label="Clear the state filter">✕</button></span>`
      : "";
    const r = (v) => R_MAX * Math.sqrt(v / vMax);
    legendBox.innerHTML = sizeLegend([250, 1000, 4000].filter((v) => v <= vMax * 1.2), r, (v) => `${int(v)} MW`, "Circle area = capacity");
    mixBars.setSelected(st.on.size === 1 ? [...st.on][0] : null);
  }
  apply();

  const setup = () => writeFilter(st, typeIds);
  return {
    setup,
    applySetup(text) {
      if (text === setup()) return;
      Object.assign(st, readFilter(text, typeIds, abbrs));
      typeChips.set(st.on);
      showMin();
      apply();
    },
    onMapHover(h) {
      if (h.resource) {
        const it = items[res.items.indexOf(h.resource)];
        if (it) table.setHot(it.key);
      }
    },
    onEscape() {
      if (st.state) { setState(null); return true; }
      return false;
    },
    destroy() {},
  };
}
