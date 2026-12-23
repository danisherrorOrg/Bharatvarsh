// Two to four places side by side: any states, districts or cities, over every figure all of them have. The figures and their
// notes are the advisors' (ext/advisors/core/data.js), so a number here is the same number there.
import { esc } from "../../format.js";
import { refocus } from "../../ui/infoPanel.js";
import { lang, pick, placeName, toHindi } from "../../i18n/index.js";
import { norm } from "../../app/search.js";
import { saveFile } from "../../app/share.js";
import { bars, compareCsv, findPlaces, known, MAX, sharedOut } from "./compareModel.js";
import { closeButton, frameBox, isTouch } from "./touch.js";

const LEVEL = { s: "states", d: "districts", c: "cities" };
const COLORS = ["#ffcf4d", "#6fd0ff", "#ff8fb8", "#8fe388"];
const NTH = [["First place", "पहली जगह"], ["Second place", "दूसरी जगह"], ["Third place", "तीसरी जगह"], ["Fourth place", "चौथी जगह"]];
// What a first visit compares: the two biggest cities; and what stands beside a state that was open.
const CITIES = ["Delhi", "Mumbai"], STATES = ["s:MH", "s:TN"];
const DISTRICT = "the mix of work of the district the city is in";
const SHARED = "the state's, shared out by people";
const GROUPS = ["People", "Economy", "Prosperity", "Knowledge", "Homes", "Health", "Farming", "Land", "Energy", "Hazards", "Religion", "Language", "Other"];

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
  let adding = false; // an empty box for one more place is open

  async function load() {
    if (data) return;
    const [m, f, p] = await Promise.all([import("../advisors/core/data.js"), import("../advisors/core/fmt.js"), import("../advisors/core/provenance.js"), app.loadCounties(), app.loadData("citizens"),
      app.loadData("infrastructure"), lang() === "hi" ? app.loadData("names_hi") : null]);
    if (data) return; // opened twice while loading
    kit = f;
    prov = p;
    places = [];
    const model = m.buildData(app);
    for (const [kind, id] of Object.entries(LEVEL)) {
      for (const r of model.levels[id]?.rows || []) {
        const names = [r.name, placeName(r.name)].map(norm);
        places.push({ ref: `${kind}:${r.key}`, kind, level: model.levels[id], row: r, names, n: ` ${norm(`${r.name} ${placeName(r.name)} ${r.also || ""}`)}`, pop: r.v.population || 0, rank: "scd".indexOf(kind) });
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
    const near = p.kind === "d" ? same.filter((x) => x.row.v.state === p.row.v.state) : [];
    return [ref, (near.length ? near : same).reduce((m, x) => (x.pop > m.pop ? x : m)).ref];
  }

  const yearOf = (f, row) => (f.own ? f.year : prov.yearOf(f, row, data.nat.gdp_year));
  const whyOf = (f, row) => (f.own ? f.why : sharedOut(f, row) ? SHARED : prov.approxOf(f, row));
  /** What only cities have: the age, schooling and work of their people (citizens.json), and the airport near them. */
  function cityRows(list) {
    const people = app.data.citizens?.cities || {}, one = (p) => people[p.ref.slice(2)] || {};
    const port = (p) => {
      const c = app.data.cities.find((x) => x.id === p.ref.slice(2));
      return (app.data.infrastructure?.airports || []).filter((x) => x.passengers != null && Math.hypot(x.x - c.x, x.y - c.y) <= 60).sort((x, y) => y.passengers - x.passengers)[0]?.passengers ?? null;
    };
    const own = (key, label, group, format, source, get, description, year = "2011", why = null) => ({ f: { own: true, why, key, label, group, format, source, unit: null, description, year }, values: list.map((p) => get(p) ?? null) });
    const job = (k) => (p) => one(p).workforce?.shares?.[k];
    return [
      own("median_age", "Median age", "People", "float", "census2011_cities", (p) => one(p).age?.median, "Half of the people are younger than this"),
      own("young", "Aged 15 to 29", "People", "pct", "census2011_cities", (p) => one(p).age?.shares?.young, "Share of the people"),
      own("graduates", "Graduates", "Knowledge", "pct", "census2011_cities", (p) => one(p).education?.graduates, "Share of the people of 25 and over with a degree"),
      own("office", "Work in offices, IT and finance", "Economy", "pct", "census2011_b04", job("office"), "Share of the workers", "2011", DISTRICT),
      own("maker", "Work in factories and workshops", "Economy", "pct", "census2011_b04", job("maker"), "Share of the workers", "2011", DISTRICT),
      own("trader", "Work in trade", "Economy", "pct", "census2011_b04", job("trader"), "Share of the workers", "2011", DISTRICT),
      own("airport", "Airport passengers a year", "Economy", "int", "aai_airports", port, "The busiest airport within 60 km of the city", app.data.infrastructure?.airports?.[0]?.year || ""),
    ].filter((r) => r.values.some((v) => v != null));
  }
  /** The figures all the places have, in the order of the table: [{f, values}]. */
  function figures(list) {
    const has = (v) => v != null && v !== "";
    const rows = list[0].level.fields.filter((f) => f.group !== "Name" && list.every((p) => p.level.field(f.key)))
      .map((f) => ({ f, values: list.map((p) => p.level.value(p.row, f.key)) }))
      .filter((r) => r.values.some(has) && (r.f.group !== "Energy" || r.values.some(Boolean))); // no power plant in any place says nothing
    if (list.every((p) => p.kind === "c")) rows.push(...cityRows(list));
    const order = (g) => { const k = GROUPS.indexOf(g); return k < 0 ? GROUPS.length : k; };
    return rows.sort((x, y) => order(x.f.group) - order(y.f.group)); // stable: the fields keep their order in a group
  }
  const sourcesOf = (rows) => [...new Set(rows.map((r) => r.f.source).filter(Boolean))];
  const sourceTitle = (id) => (app.data.sources || []).find((s) => s.id === id)?.title || id;
  const shown = () => refs.map(at).filter(Boolean);

  function table(list, rows) {
    const line = ({ f, values }) => {
      const years = list.map((p) => yearOf(f, p.row)), one = years.every((y) => y === years[0]) ? years[0] : ""; // years that differ stand by each value
      const width = bars(f, values, list.map((p) => p.row));
      return `<tr title="${esc([f.unit, f.description].filter(Boolean).join(". "))}"><th scope="row" class="cmp-l"><span>${esc(f.label.replace(/ ≈$/, ""))}</span>${one && !f.label.includes(one) ? ` <small>${esc(one)}</small>` : ""}</th>${
        values.map((v, k) => {
          const why = v == null ? null : whyOf(f, list[k].row);
          return `<td class="cmp-v${v == null ? " none" : ""}" style="--c:${COLORS[k]}"${why ? ` title="≈ ${esc(why)}"` : ""}><span>${why ? "≈ " : ""}${esc(kit.fmtValue(f.format, v, f.unit))}</span>${
            !one && years[k] && v != null ? ` <small>${esc(years[k])}</small>` : ""}${v != null && sharedOut(f, list[k].row) ? `<small class="cmp-share">${pick("state's, shared out", "राज्य का, बांटा हुआ")}</small>` : ""}${
            width[k] == null ? "" : `<i style="width:${(width[k] * 100).toFixed(1)}%"></i>`}</td>`;
        }).join("")}</tr>`;
    };
    const groups = [...new Set(rows.map((r) => r.f.group))];
    return `<table style="--n:${list.length}"><caption class="sr-only">${esc(list.map(nameOf).join(", "))}</caption><thead><tr><td class="cmp-l"></td>${list.map((p, k) => `<th scope="col" style="--c:${COLORS[k]}">${esc(nameOf(p))}</th>`).join("")}</tr></thead>${
      groups.map((g) => `<tbody><tr class="cmp-g"><th colspan="${list.length + 1}" scope="colgroup"><span>${esc(g)}</span></th></tr>${rows.filter((r) => r.f.group === g).map(line).join("")}</tbody>`).join("")}</table>`;
  }

  function render() {
    const list = shown();
    if (list.length < 2) return;
    el.classList.remove("cmp-typing"); // the figures are these places' now
    el.style.setProperty("--n", list.length);
    const box = (k, p) => `<div class="cmp-side" style="--c:${COLORS[k]}"><input type="search" data-k="${k}" value="${p ? esc(label(p)) : ""}" autocomplete="off" spellcheck="false"
      role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="cmp-list-${k}" aria-label="${pick(...NTH[k])}"${p ? "" : ` placeholder="${pick("State, district or city", "राज्य, ज़िला या शहर")}"`}>
      ${k > 1 ? `<button type="button" class="icon-btn cmp-x" data-remove="${k}" aria-label="${p ? pick(`Remove ${esc(nameOf(p))}`, `${esc(nameOf(p))} हटाएं`) : pick("Remove the empty box", "खाली खाना हटाएं")}">×</button>` : ""}
      <div class="cmp-list panel" id="cmp-list-${k}" role="listbox" hidden></div></div>`;
    head.innerHTML = list.map((p, k) => box(k, p)).join("") + (adding && list.length < MAX ? box(list.length, null) : "")
      + (list.length < MAX && !adding ? `<button type="button" class="btn cmp-add" data-add>+ ${pick("Add a place", "एक जगह जोड़ें")}</button>` : "");
    const rows = figures(list), top = body.scrollTop;
    const shared = rows.some((r) => list.some((p, k) => r.values[k] != null && sharedOut(r.f, p.row)));
    body.innerHTML = `${table(list, rows)}
      <p class="muted">${pick("Bars compare the values of a row with each other. ≈ marks an estimate. The small year is when it was measured.", "पट्टियां एक पंक्ति के मानों की आपस में तुलना करती हैं। ≈ अनुमान है। छोटा साल बताता है कि माप कब का है।")} ${
        isTouch() ? pick("Tap a row for what it measures.", "क्या मापा गया, यह जानने के लिए पंक्ति पर टैप करें।") : pick("Point at a row for what it measures.", "क्या मापा गया, यह जानने के लिए माउस पंक्ति पर ले जाएं।")}${
        shared ? pick(" A city's or district's GSDP is its state's, shared out by people: it says nothing about the place, so it has no bar.", " शहर या ज़िले का GSDP उसके राज्य का है, लोगों के हिसाब से बांटा हुआ: यह उस जगह के बारे में कुछ नहीं बताता, इसलिए इसकी पट्टी नहीं है।") : ""}</p>
      <p><button type="button" class="btn" data-csv>${pick("Download CSV", "CSV डाउनलोड करें")}</button></p>
      <p class="muted cmp-src"><b>${pick("Sources", "स्रोत")}:</b> ${sourcesOf(rows).map((id) => `<span>${esc(sourceTitle(id))}</span>`).join("; ")}.</p>`;
    body.scrollTop = top;
    head.querySelectorAll("input").forEach((i) => wire(i));
  }
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if ("close" in b.dataset) return close();
    if ("csv" in b.dataset) return download();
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
    const csv = compareCsv(rows.map(({ f, values }) => ({
      group: f.group, label: f.label.replace(/ ≈$/, ""), unit: f.format === "pct" || f.format === "signed" ? `share 0 to 1${f.unit ? `, ${f.unit}` : ""}` : f.unit, source: sourceTitle(f.source),
      cells: values.map((value, k) => ({ value, year: yearOf(f, list[k].row), why: whyOf(f, list[k].row) })),
    })), list.map((p) => `${p.row.name} (${p.kind === "s" ? p.row.v.type : `${p.kind === "c" ? "City" : "District"}, ${p.row.sub}`})`));
    saveFile(new Blob([csv], { type: "text/csv" }), "bharatvarsh-compare.csv");
    app.ui.toast?.(pick("CSV saved", "CSV सहेजी गई"));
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
      set(next);
      // The keyboard goes back to the box; on a phone its own keyboard would cover the table, so there the panel takes the focus.
      (isTouch() ? el : head.querySelector(`input[data-k="${k}"]`)).focus({ preventScroll: true });
      say();
    };
    input.addEventListener("focus", () => input.select());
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
  function frame() {
    let b = null;
    const { grid } = app.w;
    for (const p of shown()) for (const c of p.level.cellsOf(p.row) || []) {
      const x = grid.cx(c), y = grid.cy(c);
      b = b ? [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)] : [x, y, x, y];
    }
    if (b) frameBox(app, el, [b[0] - 60, b[1] - 60, b[2] + 60, b[3] + 60], { padRight: app.isMobile() ? 24 : el.offsetWidth + 40, maxScale: 1.6 });
  }
  function set(next) {
    refs = next;
    render();
    frame();
    app.hash.update();
    app.requestDraw();
  }
  async function open(next = refs, { focus = true } = {}) {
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
    set(complete(next));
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
  const link = () => (wanted || refs).join(",");
  app.hash.register("compare", {
    get: () => (isOpen ? link() || null : null),
    set: (v) => { if (!v) close(); else if (!isOpen || link() !== v) open(v.split(","), { focus: false }); },
  });
  return {
    open: () => {
      // Start from what is open: a state, district or city beside others of its kind.
      const s = app.state, r = s.selectedCity ? `c:${s.selectedCity.id}` : s.selectedDistrict != null ? `d:${app.w.raw.counties[s.selectedDistrict].code}`
        : s.selectedState != null ? `s:${app.w.raw.states[s.selectedState].abbr}` : null;
      return open(!r || refs.includes(r) ? refs : [r, ...refs.slice(1).filter((x) => x[0] === r[0])]); // the last partners stay only if they are of the same kind
    },
    close,
    /** For "Cite this view": the places and the sources of every figure in the table; null when the panel is closed. */
    cite: () => (isOpen && data && shown().length > 1 ? {
      what: `Comparison of ${listed(shown().map((p) => `${p.row.name} (${p.kind === "s" ? p.row.v.type.toLowerCase() : `${p.kind === "c" ? "city" : "district"}, ${p.row.sub}`})`))}`,
      sources: sourcesOf(figures(shown())),
    } : null),
    get isOpen() { return isOpen; },
  };
}
