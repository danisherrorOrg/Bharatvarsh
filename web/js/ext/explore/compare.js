// Two to four places side by side: any states, districts or cities, over every figure one of them has. The figures and their
// notes are the advisors' (ext/advisors/core/data.js), so a number here is the same number there.
import { esc } from "../../format.js";
import { refocus } from "../../ui/infoPanel.js";
import { lang, pick, placeName, toHindi } from "../../i18n/index.js";
import { norm } from "../../app/search.js";
import { saveFile } from "../../app/share.js";
import { bars, beside, compareCsv, findPlaces, known, MAX, mostlyEmpty, neighbour, neighbours, rowsOf, sharedOut, startFrom, stateFromDistricts, twice } from "./compareModel.js";
import { NOT_TOGETHER } from "../../newer.js";
import { printPage } from "../../ui/brief.js";
import { AS_ON, CEA, FUELS, installedIn } from "../advisors/core/installed.js";
import { closeButton, frameBox, frameIndia, isTouch } from "./touch.js";

const LEVEL = { s: "states", d: "districts", c: "cities" };
const COLORS = ["#ffcf4d", "#6fd0ff", "#ff8fb8", "#8fe388"];
const NTH = [["First place", "पहली जगह"], ["Second place", "दूसरी जगह"], ["Third place", "तीसरी जगह"], ["Fourth place", "चौथी जगह"]];
// What a first visit compares: the two biggest cities; and what stands beside a state that was open.
const CITIES = ["Delhi", "Mumbai"], STATES = ["s:MH", "s:TN"];
const DISTRICT = "the mix of work of the district the city is in";
const ITS_STATE = "its state's figure", ADDED = "added up from its districts";
// What people ask of a city first, above the rest of its figures.
const CITY_FIRST = ["population", "decadal_growth", "top_languages", "pc_nsdp", "it", "finance", "maker", "trader", "graduates_25", "literacy", "airport"];
// Figures a city has none of its own of: those of the district it is in, in a group that says so.
const ITS_DISTRICT = "Its district (the city has no figure of its own)";
const HOME = [["car", "Homes with a car"], ["internet_home", "Homes with internet"], ["mpi_poor", "Multidimensionally poor"]];
const GROUPS = ["At a glance", ITS_DISTRICT, "People", "Health", "Knowledge", "Economy", "Prosperity", "Homes", "Farming", "Land", "Climate", "Energy", "Hazards", "Religion", "Language", "Other"];

// The buttons over the table: [name, its groups, which stand one after the other].
const SECTIONS = [[pick("Health and schooling", "स्वास्थ्य और शिक्षा"), ["Health", "Knowledge"]], [pick("Money and work", "पैसा और काम"), ["Economy", "Prosperity"]], [pick("Homes", "घर"), ["Homes", ITS_DISTRICT]], [pick("Farming", "खेती"), ["Farming"]],
  [pick("Land and climate", "ज़मीन और जलवायु"), ["Land", "Climate"]], [pick("Power", "बिजली"), ["Energy"]], [pick("Religion and language", "धर्म और भाषा"), ["Religion", "Language"]]];

const listed = (a) => `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`;

export function setup(app, { opened }) {
  const el = document.createElement("section");
  el.className = "panel cmp-panel";
  el.hidden = true;
  el.tabIndex = -1;
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", "Compare places");
  el.innerHTML = `${closeButton(["Close", "बंद करें"], "cmp-close")}<h2>Compare places</h2><p class="sr-only" role="status"></p>
    <div class="cmp-head"></div><div class="cmp-body" tabindex="0" role="region" aria-label="The figures"></div>`;
  document.body.appendChild(el);
  const head = el.querySelector(".cmp-head"), body = el.querySelector(".cmp-body"), status = el.querySelector("[role=status]");
  let isOpen = false, data = null, prov = null, kit = null, places = null, refs = [], restore = null;
  let wanted = null; // what a link or the menu asked for, until the figures are here
  let byCode = new Map(); // the districts of counties.json by their code
  let recent = [], fresh = false; // the places looked at, newest first; fresh: one was since the panel was last used
  let lost = []; // what a link names and the map does not have
  let again = []; // … and what it names twice
  let adding = false; // an empty box for one more place is open

  async function load() {
    if (data) return;
    const [m, f, p] = await Promise.all([import("../advisors/core/data.js"), import("../advisors/core/fmt.js"), import("../advisors/core/provenance.js"), app.loadCounties(), app.loadData("citizens"),
      app.loadData("infrastructure"), app.loadData("built_up"), lang() === "hi" ? app.loadData("names_hi") : null]);
    if (data) return; // opened twice while loading
    kit = f;
    prov = p;
    places = [];
    const model = m.buildData(app);
    await m.extendData(model, ["city_growth"]);
    const file = app.data.counties, districts = (file?.rows || []).map((x) => Object.fromEntries(file.columns.map((c, i) => [c, x[i]])));
    byCode = new Map(districts.map((d) => [d.code, d]));
    for (const [kind, id] of Object.entries(LEVEL)) {
      for (const r of model.levels[id]?.rows || []) {
        const names = [r.name, placeName(r.name)].map(norm);
        const more = kind === "s" ? stateFromDistricts(districts.filter((d) => d.state === r.key)) : { values: kind === "d" && r.v.population > 0 && r.v.employed != null ? { work_rate: r.v.employed / r.v.population } : {} };
        places.push({ more: more.values, cropYears: more.cropYears, ref: `${kind}:${r.key}`, kind, level: model.levels[id], row: r, names, n: ` ${norm(`${r.name} ${placeName(r.name)} ${r.also || ""}`)}`, pop: r.v.population || 0, rank: "scd".indexOf(kind) });
      }
    }
    data = model;
  }
  const at = (ref) => places?.find((p) => p.ref === ref) || null;
  const nameOf = (p) => placeName(p.row.name);
  /** "Vidisha (City, MP)"; in Hindi the state by its name: "विदिशा (शहर, मध्य प्रदेश)". */
  function label(p) {
    const states = String(p.row.sub || "").split("–");
    const kind = p.kind === "s" ? (lang() === "hi" ? toHindi(p.row.v.type) || p.row.v.type : p.row.v.type)
      : `${p.kind === "c" ? pick("City", "शहर") : pick("District", "ज़िला")}, ${lang() === "hi" ? states.map((a) => placeName(app.w.raw.states.find((s) => s.abbr === a)?.name || a)).join("–") : p.row.sub}`;
    return `${nameOf(p)} (${kind})`;
  }
  const start = () => CITIES.map((n) => places.find((p) => p.kind === "c" && p.row.name === n)?.ref).filter(Boolean);
  /** Two to four places from what was asked for: names that are not on the map go, and one alone gets a partner of its kind. */
  function complete(next) {
    const good = known(next, at);
    if (good.length > 1) return good;
    if (!good.length) return start();
    const [ref] = good, p = at(ref), same = places.filter((x) => x.kind === p.kind && x.ref !== ref);
    if (p.kind === "s") return [ref, STATES.find((r) => r !== ref)];
    if (p.kind === "d") { // the district next to it, else its state
      const { raw, grid } = app.w, k = raw.counties.findIndex((c) => `d:${c.code}` === ref);
      const next = at(`d:${raw.counties[neighbour(grid, raw.county, k, (j) => raw.counties[j].state === raw.counties[k].state)]?.code}`);
      return [ref, (next?.pop ? next : stateOf(p) || same[0]).ref];
    }
    return [ref, same.reduce((m, x) => (x.pop > m.pop ? x : m)).ref];
  }

  /** The state whose figure stands in for a city's or a district's. */
  const stateOf = (p) => places.find((x) => x.kind === "s" && x.ref === `s:${p.kind === "c" ? p.row.o.states?.[0] : p.row.v.state}`);
  const jobs = (p) => (p.kind === "d" ? null : p.row.o?.jobs), working = (p) => p.row.v.employed;
  /** Rows made here, of what the levels do not hold. */
  function moreRows(list) {
    const people = app.data.citizens?.cities || {}, one = (p) => (p.kind === "c" ? people[p.ref.slice(2)] : null) || {};
    const port = (p) => {
      if (p.kind !== "c") return null;
      const c = p.row.o, km = (x) => Math.hypot(x.x - c.x, x.y - c.y);
      const best = (app.data.infrastructure?.airports || []).filter((x) => x.passengers != null && km(x) <= 60).sort((x, y) => y.passengers - x.passengers)[0];
      return best ? { value: best.passengers, note: `${placeName(best.name)}, ${Math.max(1, Math.round(km(best)))} ${pick("km", "किमी")}` } : null;
    };
    // cell(place) → the value, or {value, year, why, note: words that stand by it, lent: it is not the place's own}
    const own = (key, label, group, format, source, cell, description, year = "2011", unit = null) => {
      const cells = list.map((p) => { const c = cell(p); return c && typeof c === "object" ? c : { value: c ?? null }; });
      return { key, f: { own: true, key, label, group, format, source, unit, description }, cells: cells.map((c) => ({ year, why: null, ...c })), values: cells.map((c) => c.value ?? null) };
    };
    const share = (...keys) => (p) => {
      const j = jobs(p), sum = keys.reduce((a, k) => a + (j?.[k] || 0), 0);
      return j && working(p) > 0 && sum > 0 ? { value: sum / working(p), why: p.kind === "c" ? DISTRICT : null } : null;
    };
    const income = (p) => {
      const s = p.kind === "s" ? p : stateOf(p), value = s?.row.v.pc_nsdp ?? null;
      return { value, year: s?.row.o.gdp_year || "", ...(p.kind === "s" || value == null ? {} : { why: ITS_STATE, lent: true, note: pick(`all of ${nameOf(s)}`, `पूरा ${nameOf(s)}`) }) };
    };
    const spoken = (p) => {
      const d = p.kind === "d" ? p.row.v : p.kind === "c" ? byCode.get(p.row.o.district ?? p.row.o.counties?.[0]) : null;
      return d?.top_languages ? { value: d.top_languages, ...(p.kind === "c" ? { why: "its district's", note: pick(`${placeName(d.name)} district`, `${placeName(d.name)} ज़िला`) } : {}) } : null;
    };
    const cea = (part) => (p) => {
      const c = p.kind === "s" ? installedIn(p.row.key) : null;
      return c ? { value: part ? c.parts[part] : c.total, note: c.withLadakh ? pick("with Ladakh", "लद्दाख सहित") : "" } : null;
    };
    // Only among cities: beside a district its own figure stands in the row.
    const home = (key) => (p) => {
      const d = byCode.get(p.row.o.counties?.[0]), r = d && data.levels.districts?.byKey.get(d.code), f = r && data.levels.districts.field(key);
      return d?.[key] == null ? null : { value: d[key], year: f ? prov.yearOf(f, r, null) : "", why: "its district's", note: p.row.o.counties.length > 1 ? pick(`${placeName(d.name)} district, one of several it covers`, `${placeName(d.name)} ज़िला, उसके कई ज़िलों में से एक`) : pick(`${placeName(d.name)} district`, `${placeName(d.name)} ज़िला`) };
    };
    const field = (key) => data.levels.districts?.field(key);
    // What the state cards take from the lenses: one figure a state; anaemia has the districts' own, too.
    const ofLens = (id, group, label, year) => {
      const lens = app.lensById.get(id);
      if (!lens || !list.some((p) => p.kind === "s")) return [];
      return [own(id, label, group, lens.format, lens.source, (p) => {
        if (p.kind === "d") return p.row.v[id] ?? null;
        const r = p.kind === "s" ? app.explore?.table.ofState(lens, app.w.raw.states.findIndex((s) => s.abbr === p.row.key)) : null;
        return r ? { value: r.value, why: lens.states ? null : ADDED } : null;
      }, String(lens.description || "").split(/(?<=\.) /)[0], year, lens.unit)];
    };
    const built = (of) => (p) => { const b = p.kind === "c" && app.data.built_up?.cities?.[p.ref.slice(2)]?.built_km2; return b?.[0] > 0 ? of(b[0], b.at(-1)) : null; };
    return [
      ...(list.every((p) => p.kind === "c") ? HOME.filter(([key]) => field(key)).map(([key, label]) => own(`home_${key}`, label, ITS_DISTRICT, "pct", field(key).source, home(key), field(key).description)) : []),
      ...ofLens("infant_deaths", "Health", "Babies who die in their first year, of 1,000", "2024"), ...ofLens("life_expectancy", "Health", "Life expectancy", "2019–23"), ...ofLens("anaemia_women", "Health", "Women with anaemia", "2019–21"),
      // Among states the crops are added up from the districts: no district stands in the table to bring the rows.
      ...(list.every((p) => p.kind === "s") ? (data.levels.districts?.fields || []).filter((f) => /^crop_/.test(f.key)).map((f) => own(f.key, f.label, "Farming", f.format, f.source, (p) => (p.more[f.key] == null ? null : { value: p.more[f.key], why: ADDED, year: p.cropYears }), f.description, "", f.unit)) : []),
      own("built_1975", "Ground under buildings", "Land", "float", "built_up", built((a) => a), "Seen by satellite around the city's middle (Cities growing since 1975). It is the ground that buildings stand on, not the whole of the town", "1975", "km²"),
      own("built_2020", "Ground under buildings", "Land", "float", "built_up", built((a, b) => b), "The same area, 45 years later", "2020", "km²"),
      own("built_times", "Growth of the built-up ground", "Land", "signed", "built_up", built((a, b) => b / a - 1), "How much more ground is under buildings than in 1975", "1975–2020"),
      own("top_languages", "Biggest languages", "Language", "text", "census2011_c16", spoken, "The languages with the most speakers, by mother tongue"),
      own("pc_nsdp", "State income per person", "Prosperity", "money", "rbi_gsdp", income, "Net State Domestic Product per person, current prices. An average of output, not what a typical person earns. A city or district has no figure of its own"),
      own("median_age", "Median age", "People", "float", "census2011_cities", (p) => one(p).age?.median, "Half of the people are younger than this"),
      own("young", "Aged 15 to 29", "People", "pct", "census2011_cities", (p) => one(p).age?.shares?.young, "Share of the people"),
      own("graduates_25", "Graduates (25+)", "Knowledge", "pct", "census2011_cities", (p) => one(p).education?.graduates, "Share of the people of 25 and over with a degree"),
      own("it", "IT and communication (share of workers)", "Economy", "pct", "census2011_b04", share("information"), "Software, IT services, telecoms, publishing and broadcasting"),
      own("finance", "Finance, property and professional work (share of workers)", "Economy", "pct", "census2011_b04", share("finance_professional"), "Banks, insurance, property, law, accounts, engineering and science"),
      own("maker", "Factories, workshops and mines (share of workers)", "Economy", "pct", "census2011_b04", share("manufacturing", "mining"), "Household industry counts, too"),
      own("trader", "Trade (share of workers)", "Economy", "pct", "census2011_b04", share("trade"), "Shops, wholesale and repair"),
      own("airport", "Airport passengers a year", "Economy", "int", "aai_airports", port, "The busiest airport within 60 km of the city; the distance is a straight line from the city's centre", app.data.infrastructure?.airports?.[0]?.year || ""),
      own("cea_total", "Power capacity the state can draw on", "Energy", "mw", CEA.id, cea(null), "All plants in it, and its share of the central ones elsewhere", AS_ON, "MW"),
      ...FUELS.map((f) => own(`cea_${f.key}`, `… of it ${f.label.toLowerCase()}`, "Energy", "mw", CEA.id, cea(f.key), "Part of the capacity above", AS_ON, "MW")),
    ];
  }
  /** Every figure one of the places has, in the order of the table: [{key, f, values, cells: [{value, year, why, note, lent}]}]. */
  function figures(list) {
    const made = moreRows(list), keys = new Set(made.map((r) => r.key));
    // GSDP is published for states: for a city or a district it would only be the state's, shared out by people. The years stand by the crops.
    const rows = rowsOf(list).filter((r) => !keys.has(r.key) && r.key !== "crops_year" && !/^cea/.test(r.key) && !NOT_TOGETHER.keys.includes(r.key)).map((r) => {
      const cells = r.values.map((value, k) => {
        const p = list[k], f = r.fields[k];
        if (r.key === "population_2026" && p.kind === "c") return { value: null, year: "", why: null }; // only its state's growth: no figure of the city's (ui/cityPanel.js)
        if (value == null || (r.key === "gdp" && p.kind !== "s")) return { value: null, year: "", why: null };
        return f ? { value, year: prov.yearOf(f, p.row, data.nat.gdp_year), why: prov.approxOf(f, p.row) }
          : { value, year: r.f.source === "des_apy" ? p.cropYears : prov.yearOf(r.f, null, null), why: p.kind === "s" ? ADDED : null };
      });
      const f = r.key === "energy_mw" ? { ...r.f, label: "Power plants on the map" }
        : r.key === "y_production" ? { ...r.f, group: "Economy", label: "Industry workers, with construction" } // beside "Factories, workshops and mines", which leaves it out
        : r.key === "population_2026" ? r.fields.find((x, k) => x && list[k].kind === "d") || r.f // it says that the state's growth stands in
        : r.f.group === "Yields" ? { ...r.f, group: "Economy" } : r.f;
      return { key: r.key, f, cells, values: cells.map((c) => c.value) };
    });
    const all = [...rows, ...made].filter((r) => r.values.some(Boolean)); // a row of dashes and zeros says nothing
    const first = list.every((p) => p.kind === "c") ? CITY_FIRST : [];
    for (const r of all) if (first.includes(r.key)) r.f = { ...r.f, group: GROUPS[0] };
    const order = (r) => { const k = GROUPS.indexOf(r.f.group); return (k < 0 ? GROUPS.length : k) * 100 + first.indexOf(r.key) + 1; };
    return all.sort((x, y) => order(x) - order(y)); // stable: the fields keep their order in a group
  }
  const sourcesOf = (rows) => [...new Set(rows.map((r) => r.f.source).filter(Boolean))];
  const sourceTitle = (id) => (app.data.sources || []).find((s) => s.id === id)?.title || (id === CEA.id ? `${CEA.publisher}: ${CEA.title.replace(/^./, (c) => c.toLowerCase())}, ${CEA.vintage}` : id);
  const shown = () => refs.map(at).filter(Boolean);

  /** A value in words; each language or crop of a list is a text of its own, so that it is translated. */
  const text = (f, v) => (f.format === "text" ? String(v).split("; ").map((t) => `<span>${esc(t)}</span>`).join("; ") : esc(kit.fmtValue(f.format, v, f.unit)));
  function table(list, rows) {
    const line = ({ f, values, cells }) => {
      const years = cells.filter((c) => c.value != null).map((c) => c.year), one = years.every((y) => y === years[0]) ? years[0] : ""; // years that differ stand by each value
      const width = bars(f, values, list.map((p) => p.row));
      const about = [f.unit, f.description].filter(Boolean).join(". ");
      return `<tr title="${esc(about)}"><th scope="row" class="cmp-l"><span>${esc(f.label.replace(/ ≈$/, ""))}</span>${one && !f.label.includes(one) ? ` <small>${esc(one)}</small>` : ""}${about ? `<small class="cmp-d">${esc(about)}</small>` : ""}</th>${
        cells.map((c, k) => (c.value == null ? `<td class="cmp-v none"><span aria-label="${pick("no figure", "आंकड़ा नहीं")}">–</span></td>`
          : `<td class="cmp-v" style="--c:${COLORS[k]}"${c.why ? ` title="≈ ${esc(c.why)}"` : ""}><span>${c.why && !c.lent ? "≈ " : ""}${text(f, c.value)}</span>${
            !one && c.year ? ` <small>${esc(c.year)}</small>` : ""}${c.note ? `<small class="cmp-share">${esc(c.note)}</small>` : ""}${c.why ? `<small class="cmp-d">≈ ${esc(c.why)}</small>` : ""}${
            width[k] == null ? "" : `<i style="width:${(width[k] * 100).toFixed(1)}%"></i>`}</td>`)).join("")}</tr>`;
    };
    const groups = [...new Set(rows.map((r) => r.f.group))];
    return `<table style="--n:${list.length}"><caption class="sr-only">${esc(list.map(nameOf).join(", "))}</caption><thead><tr><td class="cmp-l"></td>${list.map((p, k) => `<th scope="col" style="--c:${COLORS[k]}">${esc(nameOf(p))}</th>`).join("")}</tr></thead>${
      groups.map((g) => `<tbody data-g="${esc(g)}"><tr class="cmp-g"><th colspan="${list.length + 1}" scope="colgroup"><span>${esc(g)}</span></th></tr>${rows.filter((r) => r.f.group === g).map(line).join("")}</tbody>`).join("")}</table>`;
  }

  /** The cities next door that have figures of their own: "Chandigarh" here is not the tricity. */
  function besideNote(list) {
    const parts = list.filter((p) => p.kind === "c").map((p) => [p, beside(p.row.o, app.data.cities || [])]).filter(([, near]) => near.length)
      .map(([p, near]) => { const names = near.map((c) => placeName(c.name)).join(", "); return pick(`${names} (beside ${nameOf(p)})`, `${names} (${nameOf(p)} के पास)`); });
    return parts.length ? `<p class="muted cmp-near">${pick("Cities of their own here, not in these figures:", "यहां अलग शहर, इन आंकड़ों में शामिल नहीं:")} ${esc(parts.join("; "))}${pick(".", "।")}</p>` : "";
  }

  /** The district a city lies in, as a place; a district itself; null for a state. */
  const districtOf = (p) => (p.kind === "d" ? p : p.kind === "c" ? at(`d:${p.row.o.district ?? p.row.o.counties?.[0]}`) : null);
  /** Cities have few figures of their own, and a city beside a district fewer still in common: one press makes districts of them. */
  function asDistricts(list, rows) {
    const to = list.map(districtOf);
    if (!list.some((p) => p.kind === "c") || to.some((p) => !p) || new Set(to).size < to.length) {
      return mostlyEmpty(rows) && new Set(list.map((p) => p.kind)).size > 1 ? `<p class="cmp-hint">${pick("Many dashes: these places are of different kinds, and few figures exist for both. Two states, two districts or two cities have more in common.", "कई डैश हैं: ये जगहें अलग-अलग तरह की हैं, और कम आंकड़े दोनों के हैं। दो राज्य, दो ज़िले या दो शहर चुनने पर ज़्यादा आंकड़े मिलेंगे।")}</p>` : "";
    }
    const mixed = list.some((p) => p.kind === "d");
    return `<p class="cmp-hint">${mixed ? pick("A city beside a district: few figures exist for both, hence the dashes.", "एक शहर और एक ज़िला: कम आंकड़े दोनों के हैं, इसलिए इतने डैश।") : pick("Districts have more figures than cities: health, homes, farming.", "शहरों से ज़्यादा आंकड़े ज़िलों के हैं: स्वास्थ्य, घर, खेती।")} <button type="button" class="btn" data-districts="${esc(to.map((p) => p.ref).join(","))}">${list.length > 2 ? pick("Compare all as districts", "सबकी ज़िलों के रूप में तुलना करें") : pick("Compare both as districts", "दोनों की ज़िलों के रूप में तुलना करें")}</button></p>`;
  }
  /** The districts that share a border with the first of two, the one with most people first: refs. */
  function doors(p) {
    const { raw, grid } = app.w, k = raw.counties.findIndex((c) => `d:${c.code}` === p.ref);
    return k < 0 ? [] : neighbours(grid, raw.county, k).map((j) => at(`d:${raw.counties[j].code}`)).filter((x) => x?.pop).sort((a, b) => b.pop - a.pop);
  }
  function nextDoor(list) {
    if (list.length !== 2 || list.some((p) => p.kind !== "d")) return "";
    const near = doors(list[0]), rest = near.filter((p) => p !== list[1]);
    if (!near.includes(list[1]) || !rest.length) return "";
    return `<div class="cmp-doors"><span>${pick(`Other neighbours of ${esc(nameOf(list[0]))}:`, `${esc(nameOf(list[0]))} के दूसरे पड़ोसी:`)}</span> ${rest.map((p) => `<button type="button" class="chip" data-door="${esc(p.ref)}">${esc(nameOf(p))}</button>`).join("")}</div>`;
  }

  let what = false; // each row says what it measures, in words that everybody can reach: a tooltip needs a mouse
  function render() {
    const list = shown();
    el.classList.remove("cmp-typing"); // the figures are these places' now
    el.style.setProperty("--n", Math.max(2, list.length));
    document.body.style.setProperty("--cmp-n", Math.max(2, list.length)); // the toolbar keeps clear of the panel, whatever its width
    const box = (k, p) => `<div class="cmp-side" style="--c:${COLORS[k]}"><input type="search" data-k="${k}" value="${p ? esc(label(p)) : ""}" autocomplete="off" spellcheck="false"
      role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="cmp-list-${k}" aria-label="${pick(...NTH[k])}"${p ? "" : ` placeholder="${pick("State, district or city", "राज्य, ज़िला या शहर")}"`}>
      ${k > 1 ? `<button type="button" class="icon-btn cmp-x" data-remove="${k}" aria-label="${p ? pick(`Remove ${esc(nameOf(p))}`, `${esc(nameOf(p))} हटाएं`) : pick("Remove the empty box", "खाली खाना हटाएं")}">×</button>` : ""}
      <div class="cmp-list panel" id="cmp-list-${k}" role="listbox" hidden></div></div>`;
    const boxes = list.map((p, k) => box(k, p)).join(""), more = lost.length ? pick(`This link names ${lost.length === 1 ? "a place" : `${lost.length} places`} the map does not know (${lost.join(", ")}).`, `इस लिंक की ${lost.length} जगह नक्शे पर नहीं मिली (${lost.join(", ")})।`) : "";
    const warn = more ? `<p class="cmp-lost" role="alert">${esc(more)} ${list.length < 2 ? pick("Type a state, district or city in the empty box.", "खाली खाने में राज्य, ज़िला या शहर लिखें।") : ""}</p>` : "";
    const same = again.length ? `<p class="cmp-lost" role="alert">${pick(`This link names ${esc(again.map((r) => nameOf(at(r))).join(", "))} twice.`, `इस लिंक में ${esc(again.map((r) => nameOf(at(r))).join(", "))} दो बार है।`)} ${
      list.length < 2 ? pick("Type a second place in the empty box.", "खाली खाने में दूसरी जगह लिखें।") : ""}</p>` : "";
    if (list.length < 2) { // nothing to compare yet: a link with a wrong name, or an emptied panel
      head.innerHTML = warn + same + boxes + (list.length ? box(1, null) : box(0, null) + box(1, null));
      body.innerHTML = "";
      head.querySelectorAll("input").forEach((i) => wire(i));
      return;
    }
    head.innerHTML = warn + same + boxes + (adding && list.length < MAX ? box(list.length, null) : "")
      + (list.length < MAX && !adding ? `<button type="button" class="btn cmp-add" data-add>+ ${pick("Add a place", "एक जगह जोड़ें")}</button>` : "")
      + `<button type="button" class="btn cmp-add cmp-what" data-what aria-pressed="${what}">? ${pick("What the rows mean", "पंक्तियों का मतलब")}</button>`;
    const rows = figures(list), top = body.scrollTop;
    const shared = rows.some((r) => list.some((p, k) => r.values[k] != null && sharedOut(r.f, p.row)));
    const parts = SECTIONS.map(([name, groups], i) => [name, i, groups.some((g) => rows.some((r) => r.f.group === g))]).filter(([, , has]) => has);
    body.innerHTML = `${asDistricts(list, rows)}${nextDoor(list)}<div class="cmp-secs" role="group" aria-label="${pick("Parts of the table", "तालिका के हिस्से")}">${parts.map(([name, i]) => `<button type="button" class="chip" data-sec="${i}">${name}</button>`).join("")}</div>${besideNote(list)}${table(list, rows)}
      <p class="muted">${pick("Bars compare the values of a row with each other. ≈ marks an estimate. The small year is when it was measured.", "पट्टियां एक पंक्ति के मानों की आपस में तुलना करती हैं। ≈ अनुमान है। छोटा साल बताता है कि माप कब का है।")} ${
        isTouch() ? pick("Tap a row for what it measures, or “What the rows mean” for all.", "क्या मापा गया, यह जानने के लिए पंक्ति पर टैप करें, या सबके लिए “पंक्तियों का मतलब”।") : pick("Point at a row for what it measures, or press “What the rows mean” for all.", "क्या मापा गया, यह जानने के लिए माउस पंक्ति पर ले जाएं, या सबके लिए “पंक्तियों का मतलब” दबाएं।")}${
        rows.some((r) => r.key.startsWith("near_")) ? pick(" Distances are straight lines, averaged over all the land of the district, not from its main town.", " दूरियां सीधी रेखा में हैं, ज़िले की पूरी ज़मीन का औसत, उसके मुख्य शहर से नहीं।") : ""}${
        rows.some((r) => r.key === "airport") ? pick(" The km beside an airport are a straight line from the city's centre.", " हवाई अड्डे के पास लिखे किमी शहर के केंद्र से सीधी रेखा में हैं।") : ""}${
        shared ? pick(" No income is published for a city or a district: the figure is its whole state's, so it has no bar.", " शहर या ज़िले की आय प्रकाशित नहीं होती: यह पूरे राज्य का आंकड़ा है, इसलिए इसकी पट्टी नहीं है।") : ""}</p>
      <p class="sc-row"><button type="button" class="btn" data-print>${pick("Print the table", "तालिका छापें")}</button><button type="button" class="btn" data-csv>${pick("Download CSV", "CSV डाउनलोड करें")}</button>${list.some((p) => p.kind === "s") ? `<button type="button" class="btn" data-size>${pick("True size", "असली आकार")}</button>` : ""}</p>
      <p class="muted cmp-src"><b>${pick("Sources", "स्रोत")}:</b> ${sourcesOf(rows).map((id) => `<span>${esc(sourceTitle(id))}</span>`).join("; ")}.</p>`;
    body.scrollTop = top;
    head.querySelectorAll("input").forEach((i) => wire(i));
  }
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if ("close" in b.dataset) return close();
    if ("csv" in b.dataset) return download();
    if ("print" in b.dataset) return print();
    if ("size" in b.dataset) return app.explore.size.open(shown().filter((p) => p.kind === "s").slice(0, 2).map((p) => p.row.key).join("-")); // ext/trueSize
    if (b.dataset.sec) { const g = SECTIONS[+b.dataset.sec][1], to = [...body.querySelectorAll("tbody")].find((t) => g.includes(t.dataset.g)); if (to) body.scrollTop += to.getBoundingClientRect().top - body.getBoundingClientRect().top - (body.querySelector("thead")?.offsetHeight || 0); return; }
    if (b.dataset.districts) { adding = false; set(b.dataset.districts.split(",")); body.scrollTop = 0; return say(); }
    if (b.dataset.door) { set([refs[0], b.dataset.door]); return say(); }
    if ("what" in b.dataset) { what = !what; el.classList.toggle("cmp-explain", what); return b.setAttribute("aria-pressed", String(what)); }
    if ("add" in b.dataset) { adding = true; render(); head.querySelector(`input[data-k="${refs.length}"]`).focus(); }
    if (b.dataset.remove) {
      const k = +b.dataset.remove, gone = at(refs[k]);
      adding = false;
      set(refs.filter((_, i) => i !== k));
      (head.querySelector("[data-add]") || head.querySelector("input")).focus();
      if (gone) say(pick(`${nameOf(gone)} removed.`, `${nameOf(gone)} हटाया गया।`));
    }
  });
  // A letter typed anywhere in the panel is not a shortcut of the map (l, c, h, arrows …); Esc still closes the panel.
  el.addEventListener("keydown", (e) => { if (e.key !== "Escape" && !e.ctrlKey && !e.metaKey && !e.altKey) e.stopPropagation(); });

  function say(more = "") {
    const names = shown().map(nameOf);
    status.textContent = "";
    setTimeout(() => { status.textContent = `${more} ${pick(`Comparing ${names.join(", ")}.`, `${names.join(", ")} की तुलना।`)}`.trim(); }, 60);
  }
  function download() {
    const list = shown(), rows = figures(list);
    const csv = compareCsv(rows.map(({ f, cells }) => ({
      group: f.group, label: f.label.replace(/ ≈$/, ""), unit: f.format === "pct" || f.format === "signed" ? `share 0 to 1${f.unit ? `, ${f.unit}` : ""}` : f.unit, source: sourceTitle(f.source),
      cells: cells.map((c) => ({ ...c, why: c.why || c.note || null })),
    })), list.map((p) => `${p.row.name} (${p.kind === "s" ? p.row.v.type : `${p.kind === "c" ? "City" : "District"}, ${p.row.sub}`})`));
    saveFile(new Blob([csv], { type: "text/csv" }), "bharatvarsh-compare.csv");
    app.ui.toast?.(pick("CSV saved", "CSV सहेजी गई"));
  }

  /** The table alone on a page (ui/brief.js): all rows, up to four places. */
  function print() {
    const list = shown(), rows = figures(list), groups = [...new Set(rows.map((r) => r.f.group))];
    // Paper has no tooltip: why a figure is an estimate stands at the foot, by number.
    const whys = [...new Set(rows.flatMap((r) => r.cells.filter((c) => c.value != null && c.why && !c.lent).map((c) => c.why)))];
    const cell = (f, c) => (c.value == null ? "<td>–</td>" : `<td><b>${c.why && !c.lent ? `≈<sup>${whys.indexOf(c.why) + 1}</sup> ` : ""}${text(f, c.value)}</b>${[c.year, c.note].filter(Boolean).map((t) => ` <small>${esc(t)}</small>`).join("")}</td>`);
    printPage(pick("Comparison", "तुलना"), `<article class="br-page cmp-print"><header><h1>${esc(list.map(nameOf).join(pick(" and ", " और ")))}</h1></header>
      <table><thead><tr><td></td>${list.map((p) => `<th scope="col">${esc(label(p))}</th>`).join("")}</tr></thead>${groups.map((g) => `<tbody><tr><th class="g" scope="colgroup" colspan="${list.length + 1}">${esc(g)}</th></tr>${
        rows.filter((r) => r.f.group === g).map((r) => `<tr><th scope="row">${esc(r.f.label.replace(/ ≈$/, ""))}</th>${r.cells.map((c) => cell(r.f, c)).join("")}</tr>`).join("")}</tbody>`).join("")}</table>
      <footer><p>${pick("≈ marks an estimate; – means no figure. The small year is when it was measured.", "≈ अनुमान है; – यानी आंकड़ा नहीं। छोटा साल बताता है कि माप कब का है।")}</p>
      ${whys.length ? `<p>${whys.map((y, i) => `<sup>${i + 1}</sup> <span>${esc(y)}</span>`).join("; ")}${pick(".", "।")}</p>` : ""}
      <p>${pick("Sources", "स्रोत")}: ${sourcesOf(rows).map((id) => esc(sourceTitle(id))).join("; ")}.</p><p data-en>Bharatvarsh, ${esc(location.href)}</p></footer></article>`);
  }

  function wire(input) {
    const k = +input.dataset.k, list = input.parentElement.querySelector(".cmp-list");
    const own = () => (at(refs[k]) ? label(at(refs[k])) : "");
    // The kind of the other places: a name that is both a city's and a district's then means the like of them.
    const prefer = () => shown().filter((p) => p.ref !== refs[k])[0]?.kind || null;
    let hits = [], sel = 0, typed = false; // typed: the figures below are still the last place's
    const draw = () => {
      const none = !hits.length && typed;
      list.hidden = !hits.length && !none;
      input.setAttribute("aria-expanded", String(!list.hidden));
      hits.length ? input.setAttribute("aria-activedescendant", `cmp-o-${k}-${sel}`) : input.removeAttribute("aria-activedescendant");
      el.classList.toggle("cmp-typing", typed);
      list.innerHTML = none ? `<p class="muted">${/^(india|bharat|भारत)$/i.test(input.value.trim()) ? "India's own figures stand beside each state's in its panel. Pick a state, district or city here." : "No state, district or city has this name."}</p>` : hits.map((p, i) => `<div role="option" id="cmp-o-${k}-${i}" class="sr-item${i === sel ? " sel" : ""}" aria-selected="${i === sel}" data-i="${i}">${esc(label(p))}</div>`).join("");
    };
    const choose = (p) => {
      if (!p) return;
      const next = [...refs], twin = refs.indexOf(p.ref);
      if (twin >= 0 && twin !== k) { // already in another box: the two change places, and an empty box has nothing to give
        if (refs[k] == null) return void (input.value = "", hits = [], typed = false, draw());
        next[twin] = refs[k];
      }
      next[k] = p.ref;
      adding = false;
      lost = again = [];
      set(next.filter(Boolean));
      // The keyboard goes back to the box; on a phone its own keyboard would cover the table, so there the panel takes the focus.
      (isTouch() ? el : head.querySelector(`input[data-k="${k}"]`)).focus({ preventScroll: true });
      say();
    };
    input.addEventListener("focus", () => input.select());
    // The first box has the focus from the start: a click in it, too, marks the whole name, so that typing replaces it.
    input.addEventListener("mousedown", (e) => { if (input.value === own() && input.value) { e.preventDefault(); input.focus(); input.select(); } });
    input.addEventListener("input", () => { hits = findPlaces(places, norm(input.value), prefer()); sel = 0; typed = !!input.value.trim(); draw(); });
    input.addEventListener("keydown", (e) => {
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (step && hits.length) { e.preventDefault(); sel = (sel + step + hits.length) % hits.length; draw(); }
      if (e.key === "Enter") { e.preventDefault(); choose(hits[sel]); }
      if (e.key === "Escape" && !list.hidden) { e.stopPropagation(); hits = []; typed = false; draw(); input.value = own(); }
    });
    input.addEventListener("blur", () => setTimeout(() => { if (input.isConnected && document.activeElement !== input) { hits = []; typed = false; draw(); input.value = own(); } }, 150));
    list.addEventListener("pointerdown", (e) => { e.preventDefault(); const i = e.target.closest("[data-i]"); if (i) choose(hits[+i.dataset.i]); });
  }

  // The places outlined on the map, each in its column's colour.
  app.registerOverlay({
    id: "compare", z: 40, space: "world",
    draw(ctx, cam) {
      if (!isOpen || !data) return;
      const { grid } = app.w;
      refs.map(at).forEach((p, k) => {
        if (!p) return;
        const cells = new Set(p.level.cellsOf(p.row));
        ctx.beginPath();
        for (const c of cells) {
          const x = grid.cx(c), y = grid.cy(c), C = grid.corners;
          for (let d = 0; d < 6; d++) {
            const j = grid.neighbour(c, d);
            if (j >= 0 && cells.has(j)) continue;
            ctx.moveTo(x + C[d][0], y + C[d][1]);
            ctx.lineTo(x + C[(d + 1) % 6][0], y + C[(d + 1) % 6][1]);
          }
        }
        ctx.lineCap = "round";
        for (const [w, c] of [[6, "rgba(10,10,14,.75)"], [3, COLORS[k]]]) { ctx.lineWidth = w / cam.scale; ctx.strokeStyle = c; ctx.stroke(); }
      });
    },
  });
  let whole = false; // just opened, by hand and not from a state: all of India stays in view until a place is chosen
  function frame() {
    if (whole) return frameIndia(app, el, app.isMobile() ? {} : { padRight: Math.max(24, app.visibleArea().x1 - el.getBoundingClientRect().left + 24) });
    let b = null;
    const { grid } = app.w;
    for (const p of shown()) for (const c of p.level.cellsOf(p.row) || []) {
      const x = grid.cx(c), y = grid.cy(c);
      b = b ? [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)] : [x, y, x, y];
    }
    if (!b) return;
    const box = [b[0] - 60, b[1] - 60, b[2] + 60, b[3] + 60];
    if (app.isMobile()) return frameBox(app, el, box, { maxScale: 1.6 });
    // Clear of the panel, and of the minimap in the other corner: right of it or above it, whichever shows the places larger.
    const a = app.visibleArea(), mini = document.getElementById("minimap-wrap")?.getBoundingClientRect(), padRight = Math.max(24, a.x1 - el.getBoundingClientRect().left + 24);
    const pads = [mini?.width ? { padLeft: mini.right + 16 - a.x0, padBottom: 24 } : { padLeft: 24, padBottom: 24 }];
    if (mini?.width) pads.push({ padLeft: 24, padBottom: a.y1 - mini.top + 16 });
    const scale = (p) => Math.min((a.x1 - padRight - a.x0 - p.padLeft) / (box[2] - box[0]), (a.y1 - p.padBottom - a.y0 - 24) / (box[3] - box[1]));
    pads.sort((p, q) => scale(q) - scale(p));
    frameBox(app, el, box, { ...pads[0], padRight, maxScale: 1.6 });
  }
  function set(next) {
    refs = next;
    render();
    frame();
    app.hash.update();
    app.requestDraw();
  }
  async function open(next = refs, { focus = true, link: linked = false } = {}) {
    const framed = isOpen || app.state.selectedState != null;
    opened();
    if (!isOpen) {
      const from = document.activeElement;
      restore = from && from !== document.body && from.getClientRects().length ? from : document.getElementById("btn-explore");
    }
    isOpen = true;
    adding = false;
    wanted = next;
    app.clearSelection();
    el.hidden = false;
    document.body.classList.add("cmp-on");
    if (!data) body.innerHTML = `<p class="muted">Loading the figures…</p>`;
    // At once, so that what is typed while the figures load is not taken for the map's shortcuts.
    if (focus || document.activeElement === document.body) el.focus({ preventScroll: true });
    await load();
    if (!isOpen || wanted !== next) return; // closed, or asked for other places, while the figures came
    wanted = null;
    lost = linked ? next.filter((x) => x && !at(x)).map((x) => x.slice(0, 30)) : [];
    fresh = false;
    again = linked ? twice(next, at) : [];
    whole = !linked && !framed;
    set(lost.length || again.length ? known(next, at) : complete(next));
    whole = false;
    if (document.activeElement === el && focus && !isTouch()) head.querySelector("input").focus({ preventScroll: true });
    say();
  }
  function close() {
    if (!isOpen) return;
    isOpen = false;
    wanted = null;
    const had = el.contains(document.activeElement);
    el.hidden = true;
    document.body.classList.remove("cmp-on");
    if (had) refocus(restore);
    app.hash.update();
    app.requestDraw();
  }
  /** The open state, district or city as a ref, or null. */
  function viewing() {
    const s = app.state;
    return s.selectedCity ? `c:${s.selectedCity.id}` : s.selectedDistrict != null ? `d:${app.w.raw.counties[s.selectedDistrict].code}` : s.selectedState != null ? `s:${app.w.raw.states[s.selectedState].abbr}` : null;
  }
  app.on("viewed", () => {
    const r = viewing();
    if (!r) return;
    if (r !== recent[0]) recent = [r, ...recent.filter((x) => x !== r)].slice(0, 12);
    fresh = true;
  });
  const link = () => (wanted || refs).join(",");
  app.hash.register("compare", {
    get: () => (isOpen ? link() || null : null),
    set: (v) => { if (!v) close(); else if (!isOpen || link() !== v) open(v.split(","), { focus: false, link: true }); },
  });
  return {
    /** A district beside its neighbour with most people; the panel names the others. */
    async withNeighbour(code) { await load(); const p = at(`d:${code}`), best = p && doors(p)[0]; return open(best ? [p.ref, best.ref] : [`d:${code}`]); },
    /** These places, ["d:<code>", …]. */
    show: (list) => open(list),
    /** Start from what is open, else from the places looked at since the last time, else from the last comparison. */
    open: () => {
      const r = viewing();
      return open(!r && !fresh ? refs : refs.length > 1 && refs.includes(r) ? refs : startFrom(r, recent));
    },
    close,
    /** For "Cite this view": the places and the sources of every figure in the table; null when the panel is closed. */
    cite: () => (isOpen && data && shown().length > 1 ? {
      what: `Comparison of ${listed(shown().map((p) => `${p.row.name} (${p.kind === "s" ? p.row.v.type.toLowerCase() : `${p.kind === "c" ? "city" : "district"}, ${p.row.sub}`})`))}`,
      brief: `${listed(shown().map((p) => p.row.name))} compared`,
      sources: sourcesOf(figures(shown())),
    } : null),
    get isOpen() { return isOpen; },
  };
}
