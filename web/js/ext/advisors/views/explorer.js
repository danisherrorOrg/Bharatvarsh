// Explorer: the generic slice-and-dice. Pick a level, any columns, filter, sort, plot any X / Y / size / colour,
// brush points onto the map, and show a column as a map lens where one exists.
import { esc, fin, colorScale, robustDomain, extent, RAMPS, stateList, stateName, statesMatching, inStates } from "../core/util.js";
import { fmtValue, fmtShort, fmtCell, parseNum, count3, int } from "../core/fmt.js";
import { rampLegend, swatchLegend } from "../core/charts.js";
import { createTable } from "../core/table.js";
import { createScatter } from "../core/scatter.js";
import { section, segmented, selectBox, sourcesHtml, frameBtn } from "../core/view.js";
import { rowsHighlight, extendData } from "../core/data.js";
import { PROVISIONAL, approxOf, otherYear, yearOf, toCsv } from "../core/provenance.js";
import { relation, relationText } from "../core/relation.js";
import { addStrength, bigMetros, BIG_METROS, firstOf, questionsFor, questionText } from "../core/questions.js";
import { saveFile } from "../../../app/share.js";
import { NOT_TOGETHER } from "../../../newer.js";
import { drawn, lang, pick, placeName } from "../../../i18n/index.js";

const DEFAULT_COLS = {
  states: ["population", "growth", "gdp", "pc_nsdp", "literacy"],
  cities: ["states", "population", "literacy", "sex_ratio", "employed"],
  districts: ["state", "population", "density", "literacy", "urban"],
};
const DEFAULT_XY = {
  states: { x: "pc_nsdp", y: "mpi_poor", s: "population", c: "literacy" },
  cities: { x: "literacy", y: "sex_ratio", s: "population", c: "cz_degree" },
  districts: { x: "literacy", y: "decadal_growth", s: "population", c: "density" },
};
// Table headers: short enough for a ~60 px column (they wrap to two lines; &shy; marks where a long word may break).
const SHORT = {
  population: "People", population_2026: "People 2026 ≈", households: "House&shy;holds", pc_nsdp: "Income per person", growth: "Growth 2011–26 ≈",
  decadal_growth: "Growth 2001–11", work_rate: "Workers ÷ people", sc_share: "SC share", st_share: "ST share", sc: "SC share", st: "ST share",
  cea_total: "All power, MW", cea_coal: "Coal, MW", cea_gas: "Gas, MW", cea_nuclear: "Nuclear, MW", cea_hydro: "Large hydro, MW", cea_renewable: "Solar, wind, other, MW",
  energy_mw: "Mapped power", institutional_births: "Births in hospital", clean_fuel: "Clean fuel", sanitation: "Sani&shy;tation",
  strength: "Place, all three",
  electricity: "Electri&shy;city", mpi_poor: "Poor (MPI)", flood_severity: "Flood severity", religion: "Largest religion", no_assets: "No assets",
  // industry districts, citizens
  city_type: "City type", n_districts: "Industry districts", b04_workers: "Workers (B-04)", top_industry: "Top industry", top_lq: "Top LQ",
  cz_median_age: "Median age", cz_degree: "Graduates", cz_specialist: "Top citizen",
};
const OPS = { num: [">", "≥", "<", "≤", "="], text: ["=", "contains", "≠"] };

// Remember the explorer's setup per viewer (a convenience; the page works without it).
const STORE = "bharatvarsh.explorer.v2";
const load = () => { try { return JSON.parse(localStorage.getItem(STORE) || "null"); } catch { return null; } };
const save = (s) => { try { localStorage.setItem(STORE, JSON.stringify(s)); } catch { /* private mode */ } };

// The table as it was left, while the page is open: another advisor, or the map, and back again finds the same rows.
let left = null; // {level, filters, sort, query, kept}

// The table's setup as text, for the link: level | columns | filters (key~op~value) | sort (key~dir) | search.
const OP_CODE = { ">": "gt", "≥": "ge", "<": "lt", "≤": "le", "=": "eq", contains: "has", "≠": "ne" }, OP_OF = Object.fromEntries(Object.entries(OP_CODE).map(([a, b]) => [b, a]));
const safe = (s) => encodeURIComponent(s).replaceAll("~", "%7E");
export function writeSetup({ level, cols, filters, sort, query }) {
  const f = filters.map((x) => [x.key, OP_CODE[x.op], safe(x.value)].join("~")).join(",");
  return [level, cols.join(","), f, sort ? `${sort.key}~${sort.dir}` : "", safe(query || "")].join("|").replace(/\|+$/, "");
}
/** The setup in a link's text; what this version does not know (hasField) is left out. null: not a setup at all. */
export function readSetup(text, levels, hasField, isNumber) {
  const [level, cols, filters, sort, query] = String(text || "").split("|");
  if (!levels.includes(level)) return null;
  const plain = (s) => { try { return decodeURIComponent(s || ""); } catch { return ""; } };
  const list = (cols || "").split(",").filter((k) => k && k !== "name" && hasField(level, k)), [sk, sd] = (sort || "").split("~");
  return {
    level, cols: [...new Set(list)].slice(0, 30), query: plain(query),
    filters: (filters || "").split(",").map((x) => x.split("~")).filter(([k, o, v]) => hasField(level, k) && OP_OF[o] && v).map(([key, o, v]) => {
      const num = isNumber(level, key);
      return { key, op: OP_OF[o], value: num ? Number(plain(v)) : plain(v) };
    }).filter((f) => typeof f.value !== "number" || Number.isFinite(f.value)),
    sort: sk && (sk === "name" || hasField(level, sk)) ? { key: sk, dir: sd === "asc" ? "asc" : "desc" } : null,
  };
}

export async function mount(ctx) {
  const { app, data, el, link } = ctx;
  // Columns from the optional files (industry districts, citizen mixes): loaded on demand,
  // only when the Explorer opens, and added to the levels once.
  await extendData(data, ["districts", "citizens", "city_growth"]);
  addStrength(data.levels);
  const avail = ["states", "cities", "districts"].filter((k) => data.levels[k]);
  const saved = load() || {};
  const st = {
    level: avail.includes(ctx.params.level) ? ctx.params.level : avail.includes(saved.level) ? saved.level : "districts",
    cols: { ...DEFAULT_COLS, ...(saved.cols || {}) },
    xy: { ...DEFAULT_XY, ...(saved.xy || {}) },
    filters: ctx.params.state ? [{ key: "state", op: "=", value: ctx.params.state }] : [],
    onlySel: false,
    sel: null,
    kept: {}, // the filters, the order and the search of the tabs that are not open
  };
  const metros = new Set(bigMetros(data.levels.cities?.rows || []));
  const fromLink = (text) => {
    const x = readSetup(text, avail, (l, k) => !!data.levels[l].field(k), (l, k) => data.levels[l].field(k).format !== "text");
    if (!x) return false;
    st.level = x.level;
    if (x.cols.length) st.cols = { ...st.cols, [x.level]: x.cols };
    Object.assign(st, { filters: x.filters, sort: x.sort, query: x.query, sel: null });
    return true;
  };
  const marked = ctx.params.mark ? new Set([ctx.params.mark]) : null;
  if (ctx.params.setup) fromLink(ctx.params.setup);
  else if (left && avail.includes(left.level) && !ctx.params.state && !marked && !ctx.params.cols && (!ctx.params.level || ctx.params.level === left.level)) Object.assign(st, left, { filters: left.filters.map((f) => ({ ...f })) });
  ctx.cleanup(() => { if (table) left = { level: st.level, filters: st.filters, sort: table.sort, query: st.query, kept: st.kept }; });
  if (ctx.params.cols) st.cols = { ...st.cols, [st.level]: ctx.params.cols };
  const persist = () => save({ level: st.level, cols: st.cols, xy: st.xy });
  const L = () => data.levels[st.level];

  // --- controls -------------------------------------------------------------------------------------------------
  const top = section(el, { title: "Explore the data", note: "Choose what to compare, filter it, sort the table, and plot any two columns. Point at or tap a row or a dot to see it on the map; draw a box on the chart to select a group." });
  const lvRow = document.createElement("div");
  lvRow.className = "cn-row";
  top.appendChild(lvRow);
  const levelBox = segmented(lvRow, {
    label: "Level", value: st.level,
    options: avail.map((k) => ({ value: k, label: data.levels[k].label })),
    onChange: (v) => { // each tab keeps its own filters, order and search; a tab opened for the first time takes the filters it has a column for
      const was = { filters: st.filters, sort: table?.sort || null, query: st.query || "" };
      st.kept = { ...st.kept, [st.level]: was };
      st.level = v;
      const mine = st.kept[v] || { filters: was.filters.filter((f) => L().field(f.key)), sort: null, query: "" };
      Object.assign(st, mine, { filters: mine.filters.map((f) => ({ ...f })), sel: null, onlySel: false });
      persist();
      rebuild();
    },
  });
  const colsBox = document.createElement("details");
  colsBox.className = "cn-cols";
  lvRow.appendChild(colsBox);

  // The table over the whole window, the map behind it: for those who came for the figures.
  if (!app.isMobile()) {
    const wide = document.createElement("button");
    wide.type = "button";
    wide.className = "cn-mini cn-widebtn";
    const say = () => { const on = document.body.classList.contains("cn-wide"); wide.textContent = on ? pick("Show the map", "नक्शा दिखाएं") : pick("Wide table", "चौड़ी तालिका"); wide.setAttribute("aria-pressed", String(on)); };
    wide.addEventListener("click", () => { document.body.classList.toggle("cn-wide"); say(); });
    say();
    lvRow.appendChild(wide);
    ctx.cleanup(() => document.body.classList.remove("cn-wide"));
  }

  const fRow = document.createElement("div");
  fRow.className = "cn-fbuild";
  top.appendChild(fRow);
  const chipsRow = document.createElement("div");
  chipsRow.className = "cn-row cn-filterbar";
  top.appendChild(chipsRow);
  const summary = document.createElement("p");
  summary.className = "cn-note cn-summary";
  top.appendChild(summary);

  // --- ready-made questions (core/questions.js) -----------------------------------------------------------------
  const askBox = document.createElement("div");
  askBox.className = "cn-ask";
  askBox.dataset.en = "";
  askBox.lang = lang();
  lvRow.before(askBox);
  const asks = questionsFor(avail, (l, k) => !!data.levels[l].field(k));
  askBox.innerHTML = `<p class="cn-note">${pick("Press a question, or ask your own below.", "कोई सवाल दबाएं, या नीचे अपना सवाल बनाएं।")}</p><div class="cn-asks">${asks.map((q) => `<button type="button" class="cn-mini" data-ask="${q.id}" aria-pressed="false">${esc(questionText(q))}</button>`).join("")}</div><div class="cn-answer" role="status"></div>`;
  let asked = null;
  askBox.addEventListener("change", (e) => {
    if (!e.target.matches("[data-metros]") || !asked) return;
    const q = asked;
    st.filters = st.filters.filter((f) => f.value !== BIG_METROS);
    if (e.target.checked) st.filters.push({ key: "city", op: "≠", value: BIG_METROS });
    refresh();
    asked = q; // the chart's own words took its place
    answer();
    askBox.querySelector("[data-metros]")?.focus();
  });
  askBox.addEventListener("click", (e) => {
    const q = asks.find((x) => x.id === e.target.closest("[data-ask]")?.dataset.ask);
    if (!q) return;
    Object.assign(st, { level: q.level, sel: null, query: "", sort: q.top ? { key: q.top[0], dir: q.top[1] } : null, filters: (q.filters || []).map(([key, op, value]) => ({ key, op, value })) });
    if (q.cols || q.x) st.cols = { ...st.cols, [q.level]: q.cols || [...new Set([q.level === "states" ? null : q.level === "cities" ? "states" : "state", q.x, q.y, "population"].filter(Boolean))] };
    if (q.x) st.xy = { ...st.xy, [q.level]: { x: q.x, y: q.y, s: q.s, c: q.c } };
    levelBox.set(q.level);
    asked = null;
    rebuild();
    asked = q;
    answer();
  });
  // The answer stands under the questions until the chart or the table asks something else.
  function answer(words = null) {
    const box = askBox.querySelector(".cn-answer");
    askBox.querySelectorAll("[data-ask]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.ask === asked?.id)));
    if (!asked) return box.replaceChildren();
    if (asked.top) {
      const f = L().field(asked.top[0]);
      box.innerHTML = `<p><b>${esc(drawn(f.label))}:</b> ${firstOf(filtered(), asked.top).map((r) => `${esc(placeName(r.name))} (${esc(fmtF(f, r.value))})`).join(", ")}.</p>${asked.metros ? `<label class="cn-check"><input type="checkbox" data-metros${st.filters.some((f) => f.value === BIG_METROS) ? " checked" : ""}> ${pick("Leave out the eight biggest metros", "आठ सबसे बड़े महानगर छोड़ दें")}</label>` : ""}${asked.note ? `<p class="cn-note">${esc(pick(...asked.note))}</p>` : ""}<p class="cn-note">${pick("The table below has all of them in this order.", "नीचे की तालिका में सभी इसी क्रम में हैं।")}</p>`;
    } else box.innerHTML = relationHtml(words || related());
  }
  const relationHtml = (w) => `<p><b>${esc(w.head)}</b> ${esc(w.text)}</p>${w.note ? `<p class="cn-note">${esc(w.note)}</p>` : ""}`;

  // --- table ----------------------------------------------------------------------------------------------------
  const tBody = section(el, { title: "Table" });
  const selRow = document.createElement("div");
  selRow.className = "cn-row";
  tBody.appendChild(selRow);
  const tableHost = document.createElement("div"), tableNote = document.createElement("div");
  tBody.append(tableHost, tableNote);
  let table = null;
  const csvBtn = document.createElement("button");
  csvBtn.type = "button";
  csvBtn.className = "cn-mini cn-csv";
  csvBtn.textContent = "Download as CSV";
  csvBtn.title = "The rows and columns shown, with the year, the source and which values are estimates";
  csvBtn.addEventListener("click", () => {
    const keys = st.cols[st.level].filter((k) => L().field(k));
    const text = toCsv(L(), table.rows, keys, { gdpYear: data.nat.gdp_year, stateName, sourceTitle: (id) => data.source(id)?.title || id });
    saveFile(new Blob([text], { type: "text/csv;charset=utf-8" }), `bharatvarsh-${st.level}.csv`);
  });
  tBody.appendChild(csvBtn);

  // --- chart ----------------------------------------------------------------------------------------------------
  const cBody = section(el, { title: "Chart" });
  const axes = document.createElement("div");
  axes.className = "cn-axes";
  cBody.appendChild(axes);
  const scatterHost = document.createElement("div");
  cBody.appendChild(scatterHost);
  const linkEl = document.createElement("div"); // how strong the link between the axes is, in words
  linkEl.className = "cn-rel";
  linkEl.dataset.en = "";
  linkEl.lang = lang();
  cBody.appendChild(linkEl);
  const shotRow = document.createElement("div");
  shotRow.className = "cn-row";
  shotRow.innerHTML = `<button type="button" class="cn-mini" data-shot>${pick("Save the chart as a picture", "चार्ट का चित्र सेव करें")}</button>`;
  shotRow.firstChild.addEventListener("click", () => chartPicture().toBlob((b) => b && saveFile(b, `bharatvarsh-chart-${st.level}.png`), "image/png"));
  const legendEl = document.createElement("div");
  cBody.appendChild(legendEl);
  cBody.appendChild(shotRow);
  const lensRow = document.createElement("div");
  lensRow.className = "cn-row";
  cBody.appendChild(lensRow);
  const fieldInfo = document.createElement("div");
  fieldInfo.className = "cn-fieldinfo";
  cBody.appendChild(fieldInfo);
  const scatter = createScatter(scatterHost, {
    height: 320, points: [],
    onHover: (p) => { link.hover(p ? rowsHighlight(L(), [p.row]) : null); table?.setHot(p ? p.key : null, false); },
    onClick: (p) => L().focus(p.row),
    onBrush: (set) => { st.sel = set; applySelection(); },
  });
  const srcEl = document.createElement("div");
  el.appendChild(srcEl);

  // --- logic ----------------------------------------------------------------------------------------------------
  const fieldOpts = (withNone = false, numeric = true) => {
    const fs = L().fields.filter((f) => (numeric ? f.format !== "text" : f.key !== "name"));
    return [...(withNone ? [{ value: "", label: "None" }] : []), ...fs.map((f) => ({ value: f.key, label: f.label, group: f.group }))];
  };
  const numeric = (f) => f && f.format !== "text";
  const twoMethods = (fields) => fields.some((f) => f && NOT_TOGETHER.keys.includes(f.key));
  const isState = (k) => k === "state" || k === "states"; // a code in the row; the reader picks or types a name
  const val = (r, k) => r.v[k] ?? null;
  const fmtF = (f, v) => fmtValue(f.format, v, f.unit);
  const year = (f, r = null) => yearOf(f, r, data.nat.gdp_year);
  const withYear = (f) => { const y = year(f); return y && !f.label.includes(y) ? `${f.label}, ${y}` : f.label; };
  // "≈" before a value that is not the place's own figure; a column that is an estimate throughout says so in its name.
  const rowMark = (f, r) => (!f.label.endsWith("≈") && approxOf(f, r) ? "≈ " : "");
  const tipF = (f, r) => {
    const why = approxOf(f, r), y = year(f, r);
    return `${rowMark(f, r)}${fmtF(f, val(r, f.key))}${y ? ` (${y})` : ""}${why ? `. ≈ ${why}` : ""}`;
  };

  function passes(r) {
    for (const f of st.filters) {
      const fd = L().field(f.key);
      if (!fd) continue;
      const v = val(r, f.key);
      if (numeric(fd)) {
        if (!fin(v)) return false;
        const t = f.value;
        if (f.op === ">" && !(v > t)) return false;
        if (f.op === "≥" && !(v >= t)) return false;
        if (f.op === "<" && !(v < t)) return false;
        if (f.op === "≤" && !(v <= t)) return false;
        if (f.op === "=" && !(Math.abs(v - t) <= Math.abs(t) * 0.005 + 1e-9)) return false;
      } else {
        if (isState(f.key)) {
          const has = inStates(statesMatching(f.value), v);
          if (f.op === "≠" ? has : !has) return false;
          continue;
        }
        if (f.value === BIG_METROS) { if (metros.has(v) === (f.op === "≠")) return false; continue; }
        const s = String(v ?? "").toLowerCase(), t = String(f.value).toLowerCase();
        if (f.op === "=" && s !== t) return false;
        if (f.op === "≠" && s === t) return false;
        if (f.op === "contains" && !s.includes(t)) return false;
      }
    }
    return true;
  }
  const filtered = () => L().rows.filter(passes);

  function renderCols() {
    const on = new Set(st.cols[st.level]);
    const groups = new Map();
    for (const f of L().fields) {
      if (f.key === "name") continue;
      if (!groups.has(f.group)) groups.set(f.group, []);
      groups.get(f.group).push(f);
    }
    colsBox.innerHTML = `<summary class="cn-mini">Columns (${on.size})</summary><div class="cn-cols-pop">${[...groups].map(([g, list]) => `<fieldset><legend>${esc(g)}</legend>${list.map((f) => `<label title="${esc(f.description)}"><input type="checkbox" value="${esc(f.key)}"${on.has(f.key) ? " checked" : ""}> ${esc(f.label)}</label>`).join("")}</fieldset>`).join("")}</div>`;
  }
  colsBox.addEventListener("change", (e) => {
    const k = e.target.value;
    const list = st.cols[st.level].filter((x) => x !== k);
    if (e.target.checked) list.push(k);
    st.cols = { ...st.cols, [st.level]: list };
    colsBox.querySelector("summary").textContent = `Columns (${list.length})`;
    persist();
    buildTable();
    if (e.target.checked) table.showColumn(k);
    app.hash.update();
  });
  // Escape closes the chooser, not the whole advisor; so does a click anywhere else.
  colsBox.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !colsBox.open) return;
    e.stopPropagation();
    colsBox.open = false;
    colsBox.querySelector("summary").focus();
  });
  // Opened near the right edge, the list moves left until it is whole inside the panel.
  colsBox.addEventListener("toggle", () => {
    const pop = colsBox.querySelector(".cn-cols-pop");
    if (!colsBox.open || !pop) return;
    pop.style.left = "0px";
    const r = pop.getBoundingClientRect(), box = el.getBoundingClientRect(), k = r.width / pop.offsetWidth || 1; // k: the zoom of "Bigger text"
    pop.style.left = `${Math.min(0, Math.max(box.left + 8 - r.left, box.right - 10 - r.right) / k)}px`;
  });
  const outside = (e) => { if (colsBox.open && !colsBox.contains(e.target)) colsBox.open = false; };
  document.addEventListener("pointerdown", outside);
  ctx.cleanup(() => document.removeEventListener("pointerdown", outside));

  function renderFilterBuilder() {
    fRow.innerHTML = "";
    const fs = L().fields;
    const fsel = selectBox(fRow, { label: "Filter", value: fs.find((f) => f.key === "population")?.key || fs[0].key, options: fs.map((f) => ({ value: f.key, label: f.label, group: f.group })) });
    const ops = document.createElement("select");
    ops.setAttribute("aria-label", "Comparison");
    const valIn = document.createElement("input");
    valIn.type = "text";
    valIn.placeholder = "e.g. 10 lakh, 25%";
    valIn.setAttribute("aria-label", "Value");
    const add = document.createElement("button");
    add.type = "button";
    add.className = "cn-mini";
    add.textContent = "Add";
    const syncOps = () => {
      const f = L().field(fsel.value);
      ops.innerHTML = (numeric(f) ? OPS.num : OPS.text).map((o) => `<option>${esc(o)}</option>`).join("");
      valIn.placeholder = numeric(f) ? (f.format === "pct" || f.format === "signed" ? "e.g. 25%" : f.format === "points" ? "e.g. -5" : "e.g. 2 lakh") : isState(f.key) ? "e.g. Bihar" : "text";
      if (isState(f.key)) valIn.setAttribute("list", "cn-states");
      else valIn.removeAttribute("list");
    };
    fsel.select.addEventListener("change", syncOps);
    syncOps();
    const submit = () => {
      const f = L().field(fsel.value);
      if (!f || !valIn.value.trim()) return;
      const v = numeric(f) ? parseNum(valIn.value, f.format) : valIn.value.trim();
      if (isState(f.key) && !statesMatching(v).length) { valIn.setCustomValidity("No state or territory has this name"); valIn.reportValidity(); return; }
      if (v == null) { valIn.setCustomValidity("Not a number"); valIn.reportValidity(); return; }
      valIn.setCustomValidity("");
      st.filters.push({ key: f.key, op: ops.value, value: v });
      valIn.value = "";
      refresh();
    };
    add.addEventListener("click", submit);
    valIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } });
    const list = document.createElement("datalist");
    list.id = "cn-states";
    list.innerHTML = stateList().map((s) => `<option value="${esc(s.name)}">`).join("");
    fRow.append(ops, valIn, add, list);
    // quick presets
    const presets = document.createElement("span");
    presets.className = "cn-presets";
    const P = [["population", "≥", 1e6, "10 lakh+ people"], ["population", "≥", 1e5, "1 lakh+"]];
    presets.innerHTML = P.map((p, i) => `<button type="button" class="cn-mini" data-preset="${i}">${esc(p[3])}</button>`).join("");
    presets.addEventListener("click", (e) => {
      const i = e.target.closest("[data-preset]")?.dataset.preset;
      if (i == null) return;
      const [key, op, value] = P[+i];
      st.filters = st.filters.filter((f) => f.key !== key);
      st.filters.push({ key, op, value });
      refresh();
    });
    fRow.appendChild(presets);
  }

  function renderChips() {
    chipsRow.innerHTML = st.filters.map((f, i) => {
      const fd = L().field(f.key);
      const txt = `${fd?.label || f.key} ${f.op} ${numeric(fd) ? fmtShort(fd.format, f.value) : isState(f.key) && statesMatching(f.value).length === 1 ? stateName(statesMatching(f.value)[0]) : f.value}`;
      return `<span class="cn-fchip">${esc(txt)}<button type="button" data-rm="${i}" aria-label="Remove filter ${esc(txt)}">✕</button></span>`;
    }).join("") + (st.filters.length > 1 ? `<button type="button" class="cn-mini" data-rm="all">Clear all</button>` : "") + (st.filters.length && filterHighlight() ? frameBtn() : "");
  }
  chipsRow.addEventListener("click", (e) => {
    const i = e.target.closest("[data-rm]")?.dataset.rm;
    if (i == null) return;
    if (i === "all") st.filters = [];
    else st.filters.splice(+i, 1);
    refresh();
  });

  function buildTable() {
    const lv = L();
    const keys = st.cols[st.level].filter((k) => lv.field(k));
    const sort = st.sort && (st.sort.key === "name" || keys.includes(st.sort.key)) ? st.sort : null;
    const sortKey = sort ? sort.key : keys.includes("population") ? "population" : keys[0] || "name";
    const maxOf = (k) => { const e = extent(lv.rows.map((r) => val(r, k))); return e ? Math.max(Math.abs(e[0]), Math.abs(e[1])) : 1; };
    // A column is as wide as its longest figure: a population cut off after five digits reads as another number.
    const wide = (f, k) => Math.max(56, ...lv.rows.map((r) => 7.2 * (rowMark(f, r) + fmtCell(f.format, val(r, k), f.unit) + otherYear(f, r, data.nat.gdp_year)).length + 6));
    const cols = [
      { key: "name", label: lv.field("name")?.label || "Name", align: "l", width: "minmax(92px,1.7fr)", value: (r) => r.name, html: (r) => `${esc(r.name)}${st.level !== "states" && r.sub ? ` <span class="sub">${esc(r.sub)}</span>` : ""}` },
      ...keys.map((k) => {
        const f = lv.field(k);
        const title = `${withYear(f)}${f.unit ? ` (${f.unit})` : ""}. Click to sort.`;
        const y = year(f), name = SHORT[k] || (k.startsWith("y_") ? esc(f.label.replace(/ workers$/, "")) : esc(y ? f.label.replace(`, ${y}`, "") : f.label));
        const short = `${name}${y && !isState(k) && !name.includes(y) ? `<small>${esc(y)}</small>` : ""}`; // each column says its year
        // The name column already carries the state as a suffix, so a state column goes first when space is short.
        return numeric(f)
          ? { key: k, label: f.label, short, title, width: `minmax(${Math.ceil(wide(f, k))}px,1fr)`, value: (r) => val(r, k), text: (r) => rowMark(f, r) + fmtCell(f.format, val(r, k), f.unit) + otherYear(f, r, data.nat.gdp_year), tip: (r) => tipF(f, r), bar: k === sortKey ? { max: maxOf(k), color: "rgba(154,123,201,.32)" } : null }
          : { key: k, label: f.label, short, title, align: "l", width: isState(k) ? "minmax(0,.55fr)" : "minmax(0,.8fr)", hideBelow: isState(k) ? 480 : 0, value: (r) => val(r, k), text: (r) => val(r, k) ?? "–", tip: isState(k) ? (r) => String(val(r, k) ?? "–").split("–").map(stateName).join(", ") : null };
      }),
    ];
    if (!table) {
      table = createTable(tableHost, {
        caption: `${lv.label} table`, columns: cols, rows: [], sort: sort || { key: sortKey, dir: "desc" }, rank: true, maxHeight: 360,
        search: `Search ${lv.label.toLowerCase()}`,
        onHover: (r) => { link.hover(r ? rowsHighlight(L(), [r]) : null); scatter.setHot(r ? r.key : null); },
        onClick: (r) => L().focus(r),
        onSort: (s) => { st.sort = s; app.hash.update(); },
        onQuery: (q) => { st.query = q; app.hash.update(); },
      });
      if (st.query) table.setQuery(st.query);
    } else table.setColumns(cols, sort || { key: sortKey, dir: "desc" });
    refreshRows();
  }

  function axisSelects() {
    axes.innerHTML = "";
    const xy = st.xy[st.level];
    const fix = (k, fallback) => (L().field(k) && numeric(L().field(k)) ? k : fallback);
    xy.x = fix(xy.x, "population");
    xy.y = fix(xy.y, "population");
    xy.s = xy.s && L().field(xy.s) ? xy.s : "";
    xy.c = xy.c && L().field(xy.c) ? xy.c : "";
    const mk = (key, label, none) => selectBox(axes, {
      label, value: xy[key], options: fieldOpts(none, key !== "c"),
      onChange: (v) => { xy[key] = v; if (key === "x" || key === "y") delete xy[`log${key}`]; persist(); drawScatter(); },
    });
    mk("x", "X", false);
    mk("y", "Y", false);
    mk("s", "Size", true);
    mk("c", "Colour", true);
    const logs = document.createElement("span");
    logs.className = "cn-logs";
    logs.innerHTML = `<label class="cn-check"><input type="checkbox" data-log="x"> log X</label><label class="cn-check"><input type="checkbox" data-log="y"> log Y</label>`;
    axes.appendChild(logs);
    logs.addEventListener("change", (e) => {
      const a = e.target.dataset.log;
      xy[`log${a}`] = e.target.checked;
      persist();
      drawScatter();
    });
  }
  // A skewed, positive column reads better on a log axis.
  const autoLog = (k, rows) => {
    const e = extent(rows.map((r) => val(r, k)), true);
    const all = rows.map((r) => val(r, k)).filter(fin);
    return !!e && all.every((v) => v > 0) && e[1] / e[0] > 60;
  };

  function related() {
    const { x, y } = st.xy[st.level], lv = L();
    return relationText(relation(filtered().map((r) => [val(r, x), val(r, y)])), drawn(lv.field(x).label), drawn(lv.field(y).label), st.level === "states" ? "states and territories" : st.level, x === y);
  }

  function drawScatter() {
    asked = null;
    const words = related();
    linkEl.innerHTML = relationHtml(words);
    answer();
    const lv = L();
    const xy = st.xy[st.level];
    const rows = filtered();
    const fx = lv.field(xy.x), fy = lv.field(xy.y), fs = xy.s ? lv.field(xy.s) : null, fc = xy.c ? lv.field(xy.c) : null;
    const lx = xy.logx ?? autoLog(xy.x, rows), ly = xy.logy ?? autoLog(xy.y, rows);
    axes.querySelector('[data-log="x"]').checked = lx;
    axes.querySelector('[data-log="y"]').checked = ly;
    let color = null;
    legendEl.innerHTML = "";
    if (fc) {
      if (numeric(fc)) {
        const signed = fc.format === "signed" || fc.format === "points";
        const cl = autoLog(fc.key, rows);
        const dom = robustDomain(rows.map((r) => val(r, fc.key)), 0.03, cl) || [0, 1];
        const spec = signed ? { type: "div", domain: dom, mid: 0 } : { type: "seq", domain: dom, log: cl, ramp: fc.higher_is === "bad" ? RAMPS.heat : RAMPS.seq };
        const cs = colorScale(spec);
        color = (c) => cs(c);
        legendEl.innerHTML = rampLegend({ ramp: spec.ramp || RAMPS.div, domain: signed ? [-Math.max(...dom.map(Math.abs)), Math.max(...dom.map(Math.abs))] : dom, log: cl, fmt: (v) => fmtShort(fc.format, v), label: fc.label, mid: signed ? 0 : null });
      } else {
        const cats = [...new Set(rows.map((r) => val(r, fc.key)))].slice(0, 12);
        const pal = ["#e0b54c", "#4a86d6", "#3f9c82", "#c46a4f", "#9a7bc9", "#6e9a3c", "#d98a2b", "#5fbfbf", "#c9a0c0", "#a3a3c2", "#e8774a", "#b9b06a"];
        const m = new Map(cats.map((c, i) => [c, pal[i]]));
        color = (c) => m.get(c) || "#8b8070";
        const more = new Set(rows.map((r) => val(r, fc.key))).size > cats.length;
        legendEl.innerHTML = swatchLegend([...cats.map((c) => ({ label: c ?? "–", color: m.get(c) })), ...(more ? [{ label: "others", color: "#8b8070" }] : [])], fc.label);
      }
    }
    const big = [...rows].sort((a, b) => (val(b, "population") || 0) - (val(a, "population") || 0)).slice(0, st.level === "states" ? 10 : 6).map((r) => r.key);
    scatter.update({
      points: rows.map((r) => ({ key: r.key, x: val(r, xy.x), y: val(r, xy.y), s: fs ? val(r, xy.s) : null, c: fc ? val(r, xy.c) : null, label: r.name, sub: r.sub, row: r })),
      x: { label: withYear(fx), fmt: (v) => fmtShort(fx.format, v), log: lx, mark: (p) => rowMark(fx, p.row) },
      y: { label: withYear(fy), fmt: (v) => fmtShort(fy.format, v), log: ly, mark: (p) => rowMark(fy, p.row) },
      hollow: (p) => !!(rowMark(fx, p.row) || rowMark(fy, p.row)),
      size: fs && numeric(fs) ? { label: fs.label, fmt: (v) => fmtF(fs, v), max: st.level === "districts" ? 13 : 15, min: 1.6 } : null,
      radius: st.level === "districts" ? 2.2 : 3.5,
      color, colorLabel: fc?.label, colorFmt: (v) => (fc && numeric(fc) ? fmtF(fc, v) : String(v)),
      labels: big,
      refLines: [], refX: [], refY: [],
    });
    if (st.sel) scatter.setSelected(st.sel);
    if (rows.some((r) => rowMark(fx, r) || rowMark(fy, r))) legendEl.insertAdjacentHTML("beforeend", `<p class="cn-note">○ An open ring is an estimate: borders changed since 2011, or the figure is the parent district's.</p>`);
    // Lens buttons for the plotted columns that have a matching map lens.
    lensRow.innerHTML = "";
    const lensFields = [fc, fy, fx].filter((f, i, a) => f && f.lens && a.findIndex((g) => g && g.lens === f.lens) === i);
    for (const f of lensFields) {
      const lens = app.lensById.get(f.lens);
      if (!lens) continue;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cn-lensbtn";
      const on = app.state.lens?.id === lens.id;
      b.setAttribute("aria-pressed", String(on));
      b.textContent = on ? `Showing the ${lens.name} lens` : `Show ${f.label} on the map as a lens`;
      b.addEventListener("click", () => { app.setLens(app.state.lens?.id === lens.id ? null : lens.id); drawScatter(); });
      lensRow.appendChild(b);
    }
    if (!lensFields.length) lensRow.innerHTML = `<span class="cn-note">No map lens for these columns: point at a dot, or draw a box round several, to see them on the map.</span>`;
    fieldInfo.innerHTML = (twoMethods([fx, fy, fs, fc]) ? methodNote() : "") + ([fx, fy, fs, fc].some(isFar) ? farNote() : "") + [fx, fy, fs, fc].filter((f, i, a) => f && a.indexOf(f) === i).map((f) => `<p><b>${esc(withYear(f))}</b>${f.unit ? ` <span class="sub">${esc(f.unit)}</span>` : ""}: ${esc(f.description || "")}</p>`).join("");
    const srcIds = [fx, fy, fs, fc].filter(Boolean).map((f) => f.source).filter(Boolean);
    srcEl.innerHTML = sourcesHtml(data, srcIds, [
      "Columns marked ≈ are estimates or projections; pick one to read how it is made.",
      "Columns are of different years: point at a column's heading or a value to see its year. Workers are counted where they live.",
      ...(st.level === "districts" ? data.districtNotes : []),
    ]);
  }

  /** The chart with its name, what it says and its sources, on one picture. */
  function chartPicture() {
    const { x, y, s, c } = st.xy[st.level], f = (k) => L().field(k), src = scatter.canvas, k = src.width / src.clientWidth, w = src.width, pad = 14 * k, cv = document.createElement("canvas"), g = cv.getContext("2d");
    const words = related(), text = (v) => drawn(v), more = [s && `${pick("Size", "आकार")}: ${text(withYear(f(s)))}`, c && `${pick("Colour", "रंग")}: ${text(withYear(f(c)))}`].filter(Boolean).join(" · ");
    const from = [...new Set([x, y, s, c].filter(Boolean).map((v) => f(v).source).filter(Boolean))].map((id) => `${data.source(id)?.title || id}${PROVISIONAL(id)}`);
    const wrap = (t, size, bold = "") => { g.font = `${bold} ${size * k}px system-ui, sans-serif`; const out = [""]; for (const word of t.split(" ")) { const next = `${out.at(-1)} ${word}`.trim(); g.measureText(next).width > w - 2 * pad && out.at(-1) ? out.push(word) : (out[out.length - 1] = next); } return out.map((l) => [l, size, bold]); };
    const head = [...wrap(`${text(withYear(f(y)))} × ${text(withYear(f(x)))}`, 15, "bold"), ...wrap(`${drawn(L().label)}, ${int(filtered().length)}. ${words.head} ${words.note}`, 11)];
    const foot = [...(more ? wrap(more, 11) : []), ...wrap(`${pick("Sources", "स्रोत")}: ${from.join("; ")}. Bharatvarsh, ${location.host}`, 10)], tall = (l) => l.reduce((a, [, size]) => a + size * 1.4 * k, 0);
    cv.width = w;
    cv.height = Math.round(tall(head) + src.height + tall(foot) + 3 * pad);
    g.fillStyle = "#14202c";
    g.fillRect(0, 0, cv.width, cv.height);
    let at = pad;
    const write = (l, color) => { for (const [t, size, bold] of l) { g.font = `${bold} ${size * k}px system-ui, sans-serif`; g.fillStyle = color; at += size * 1.4 * k; g.fillText(t, pad, at - size * 0.35 * k); } };
    write(head, "#f3e6c4");
    at += pad / 2;
    g.drawImage(src, 0, at);
    at += src.height;
    write(foot, "#c9bfa6");
    return cv;
  }

  function applySelection() {
    const lv = L();
    const sel = st.sel ? lv.rows.filter((r) => st.sel.has(r.key)) : [];
    link.base(sel.length ? rowsHighlight(lv, sel, { dim: true }) : filterHighlight(), { frame: sel.length > 1 || (!sel.length && st.filters.length > 0) });
    table?.setSelected(st.sel || marked);
    selRow.innerHTML = st.sel ? `<span class="cn-fchip">${int(st.sel.size)} selected on the chart<button type="button" data-clear-sel aria-label="Clear the selection">✕</button></span>${frameBtn()}
      <label class="cn-check"><input type="checkbox" data-only${st.onlySel ? " checked" : ""}> Only show the selection</label>` : `<span class="cn-note">Tip: draw a box on the chart below, with the mouse or a finger, to select a group of places.</span>`;
    refreshRows();
    updateSummary();
  }
  selRow.addEventListener("click", (e) => { if (e.target.closest("[data-clear-sel]")) { st.sel = null; st.onlySel = false; scatter.setSelected(null); applySelection(); } });
  selRow.addEventListener("change", (e) => { if (e.target.matches("[data-only]")) { st.onlySel = e.target.checked; refreshRows(); } });

  // With filters on, outline the rows that pass (when there are not too many to read).
  function filterHighlight() {
    if (!st.filters.length) return null;
    const rows = filtered();
    if (!rows.length || rows.length > (st.level === "districts" ? 1500 : 300)) return null;
    return rowsHighlight(L(), rows, { dim: true, ringMax: 12 });
  }

  // "45 km" to an airport is not the way from the town: say what was measured.
  const farNote = () => `<p class="cn-note" data-en lang="${lang()}">${pick("Distances are in kilometres (km), in a straight line, and are the average over all the land of the district, not from its main town: a town with an airport can have 30 km here. By road it is farther.",
    "दूरियां किलोमीटर (किमी) में, सीधी रेखा में हैं। यह ज़िले की पूरी ज़मीन का औसत है, उसके मुख्य शहर से दूरी नहीं: हवाई अड्डे वाले शहर के ज़िले में भी यहां 30 किमी हो सकता है। सड़क से दूरी ज़्यादा है।")}</p>`;
  const isFar = (f) => f?.key.startsWith("near_") && f.unit === "km";
  const methodNote = () => `<p class="cn-note" data-en lang="${lang()}">${esc(NOT_TOGETHER.text())}</p>`;
  function refreshRows() {
    if (!table) return;
    tableNote.innerHTML = twoMethods(st.cols[st.level].map((k) => L().field(k))) ? methodNote() : "";
    if (st.cols[st.level].some((k) => isFar(L().field(k)))) tableNote.innerHTML += farNote();
    let rows = filtered();
    if (st.onlySel && st.sel) rows = rows.filter((r) => st.sel.has(r.key));
    table.setRows(rows);
  }
  function updateSummary() {
    const rows = filtered();
    const pop = rows.reduce((a, r) => a + (val(r, "population") || 0), 0);
    summary.innerHTML = `<b>${int(rows.length)}</b> of ${int(L().rows.length)} ${esc(L().label.toLowerCase())} · ${count3(pop)} people${st.sel ? ` · <b>${int(st.sel.size)}</b> selected` : ""}`;
  }
  function refresh() {
    renderChips();
    st.sel = null;
    scatter.setSelected(null);
    refreshRows();
    drawScatter();
    applySelection();
    app.hash.update();
  }
  function rebuild() {
    if (table) { table.destroy(); table = null; }
    renderCols();
    renderFilterBuilder();
    axisSelects();
    buildTable();
    refresh();
  }
  rebuild();
  // "Rank the districts" of a district's card: its own row is marked, and the table comes to it.
  if (marked) requestAnimationFrame(() => { tableHost.scrollIntoView({ block: "center" }); table?.reveal(ctx.params.mark); });

  const hostRowAt = (cell) => (cell >= 0 ? L().rowAtCell(cell) : null);
  const setup = () => writeSetup({ level: st.level, cols: st.cols[st.level].filter((k) => L().field(k)), filters: st.filters, sort: table?.sort, query: st.query });
  return {
    setup,
    applySetup(text) { if (text !== setup() && fromLink(text)) { levelBox.set(st.level); rebuild(); } },
    /** What "Cite this view" says of the table: its name and its columns' sources. */
    cite() {
      const fs = st.cols[st.level].map((k) => L().field(k)).filter(Boolean);
      const cond = st.filters.map((f) => `${L().field(f.key)?.label || f.key} ${f.op} ${numeric(L().field(f.key)) ? fmtShort(L().field(f.key).format, f.value) : isState(f.key) ? statesMatching(f.value).map(stateName).join(", ") || f.value : f.value}`);
      const est = table.rows.some((r) => fs.some((f) => approxOf(f, r)));
      return { what: `${L().label}${cond.length ? ` with ${cond.join(" and ")}` : ""}: ${fs.map(withYear).join(", ")}${est ? " (some values are estimates, ≈)" : ""}`, brief: `table of ${L().label.toLowerCase()}`, sources: fs.map((f) => f.source).filter(Boolean) };
    },
    onMapHover(h) {
      const r = hostRowAt(h.cell);
      scatter.setHot(r ? r.key : null);
      table?.setHot(r ? r.key : null);
    },
    onEscape() {
      if (colsBox.open) { colsBox.open = false; return true; }
      if (st.sel) { st.sel = null; st.onlySel = false; scatter.setSelected(null); applySelection(); return true; }
      return false;
    },
  };
}
