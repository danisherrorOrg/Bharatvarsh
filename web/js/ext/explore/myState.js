// "My state": one state's place on every measure in one table, with the highest, the average and the lowest state beside it, and each
// measure's whole list a press away. The state chosen once is kept in the browser and marked in every other ranking (app/myState.js).
//   #ranks=KL            the table of a state          #ranks=KL,literacy   the list of one measure, with that state marked
import { esc } from "../../format.js";
import { refocus } from "../../ui/infoPanel.js";
import { lang, pick, placeName } from "../../i18n/index.js";
import { markMyState, myState, setMyState } from "../../app/myState.js";
import { ends, extremes, isLast, ordered, standing, standings } from "./myStateModel.js";
import { rankWords } from "../../app/rankWords.js";
import { closeButton, frameBox } from "./touch.js";

const SORTS = [["topic", "By topic", "विषय के हिसाब से"], ["high", "Highest places first", "सबसे ऊपर के स्थान पहले"], ["low", "Lowest places first", "सबसे नीचे के स्थान पहले"]];

export function setup(app, { opened }) {
  const states = app.w.raw.states, known = (a) => states.some((s) => s.abbr === a);
  markMyState(states);
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = new URL("../../../css/mystate.css", import.meta.url).href;
  document.head.append(css);

  const el = document.createElement("section");
  el.className = "panel ms-panel";
  el.hidden = true;
  el.tabIndex = -1;
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", pick("A state's rank on everything", "हर बात में राज्य का स्थान"));
  el.innerHTML = `${closeButton(["Close", "बंद करें"], "ms-close")}<h2>${pick("Where a state stands", "राज्य कहां खड़ा है")}</h2><p class="sr-only" role="status"></p>
    <div class="ms-head"></div><div class="ms-body" tabindex="0" role="region" aria-label="${pick("The ranks", "स्थान")}"></div>`;
  document.body.append(el);
  const head = el.querySelector(".ms-head"), body = el.querySelector(".ms-body"), status = el.querySelector("[role=status]");
  let isOpen = false, shown = null, measure = null, sort = "topic"; // shown: the state's code; measure: the key of the open list, or null
  let data = null, kit = null, prov = null, gdpYear = null, restore = null, top = 0, lit = null;

  async function load() {
    if (data) return;
    const [m, f, p] = await Promise.all([import("../advisors/core/data.js"), import("../advisors/core/fmt.js"), import("../advisors/core/provenance.js"), app.loadCounties()]);
    if (data) return;
    const all = m.buildData(app);
    [kit, prov, gdpYear, data] = [f, p, all.nat.gdp_year, standings(all.levels)];
  }
  const nameOf = (abbr) => placeName(states.find((s) => s.abbr === abbr).name);
  const text = (f, v) => esc(kit.fmtValue(f.unit === "MW" ? "mw" : f.format, v, f.unit));
  const labelOf = (f) => `<span>${esc(f.label.replace(/ ≈$/, ""))}</span>`;
  const approx = (f) => (f.label.endsWith("≈") ? "≈ " : "");
  /** The year of a measure, for one state where the years differ (the crops, a late GSDP). */
  const yearOf = (f, row) => (f.added && f.source === "des_apy" ? (row && data.years.get(row.key)) || "2017–23" : prov.yearOf(f, row, gdpYear));
  const names = (list) => `${esc(placeName(list[0].row.name))}${list.length > 1 ? pick(` and ${list.length - 1} more`, ` और ${list.length - 1} दूसरे`) : ""}`;
  const placeText = (m, x) => pick(`${x.n} of ${m.list.length}`, `${m.list.length} में ${x.n}`);
  /** "worst of 36", "3rd best of 36": for the measures of which one end is the good one. */
  const standsText = (m, x) => (["good", "bad"].includes(m.f.higher_is) ? rankWords(x.value, m.list.map((s) => s.value), { better: m.f.higher_is, change: m.f.key.endsWith("_change"), what: "states" }) : "");
  const shared = (x) => (x.tied ? `<small>${pick(`shared with ${x.tied}`, `${x.tied} के साथ बराबर`)}</small>` : "");

  function render() {
    const sorted = states.map((s) => [s.abbr, placeName(s.name)]).sort((a, b) => a[1].localeCompare(b[1], lang())), mine = known(myState()) ? myState() : null;
    head.innerHTML = `<label class="ms-pick"><span>${pick("State or territory", "राज्य या केंद्र शासित प्रदेश")}</span><select>${shown ? "" : `<option value="">${pick("Choose your state…", "अपना राज्य चुनें…")}</option>`}${
      sorted.map(([a, n]) => `<option value="${a}"${a === shown ? " selected" : ""}>${a === mine ? "★ " : ""}${esc(n)}</option>`).join("")}</select></label>${
      !shown ? "" : shown === mine ? `<p class="ms-mine"><span><b>★ ${pick("My state", "मेरा राज्य")}</b> ${pick("It is marked in the other rankings on this site.", "इस साइट की दूसरी सूचियों में इस पर निशान है।")}</span> <button type="button" class="btn" data-mine="">${pick("Forget it", "भूल जाएं")}</button></p>`
        : `<p class="ms-mine"><button type="button" class="btn" data-mine="${shown}">★ ${pick(`Make ${esc(nameOf(shown))} my state`, `${esc(nameOf(shown))} को मेरा राज्य बनाएं`)}</button>${
          mine ? ` <button type="button" class="btn" data-see="${mine}">${pick(`Back to ${esc(nameOf(mine))}`, `वापस ${esc(nameOf(mine))}`)}</button>` : ""}</p>`}`;
    if (!shown) {
      body.innerHTML = `<p>${pick("Choose your state once. You then see its rank on every measure in one table, and it is marked in the other rankings on this site. The choice stays in this browser.",
        "अपना राज्य एक बार चुनें। फिर एक ही तालिका में हर बात में उसका स्थान दिखेगा, और इस साइट की दूसरी सूचियों में उस पर निशान रहेगा। यह चुनाव इसी ब्राउज़र में रहता है।")}</p>`;
    } else if (data) body.innerHTML = measure ? listHtml(data.all.find((m) => m.key === measure)) : tableHtml();
  }

  function summary() {
    const { first, last } = extremes(data.all, shown), n = esc(nameOf(shown));
    // The highest figure is not always good news: "Multidimensionally poor (the worst)".
    const end = (m, top) => (m.f.higher_is === "good" || m.f.higher_is === "bad" ? ` (${top === (m.f.higher_is === "good") ? pick("the best", "सबसे अच्छा") : pick("the worst", "सबसे पीछे")})` : "");
    const say = (list, top) => `${list.slice(0, 6).map((m) => labelOf(m.f) + end(m, top)).join(", ")}${list.length > 6 ? pick(` and ${list.length - 6} more`, ` और ${list.length - 6} दूसरे`) : ""}`;
    const line = (list, en, hi) => (list.length ? `<p class="ms-say"><b>${pick(`${n} has the ${en} figure of all in ${list.length}:`, `${list.length} बातों में ${n} का आंकड़ा ${hi} है:`)}</b> ${say(list, list === first)}</p>` : "");
    return line(first, "highest", "सबसे ऊंचा") + line(last, "lowest", "सबसे नीचा");
  }

  function tableHtml() {
    const list = ordered(data.all, shown, sort), heads = [pick("Measure", "माप"), pick("Rank", "स्थान"), esc(nameOf(shown)), pick("Highest", "सबसे ऊंचा"), pick("Average", "औसत"), pick("Lowest", "सबसे नीचा")];
    const row = (m) => {
      const x = standing(m, shown), { f } = m, hi = ends(m), lo = ends(m, true), year = yearOf(f, x?.row);
      const end = (l, k) => `<td role="cell" class="ms-end" data-h="${heads[k]}"><b>${approx(f)}${text(f, l[0].value)}</b> <small>${names(l)}</small></td>`;
      return `<tr role="row"${x?.n === 1 ? ' class="first"' : x && isLast(m, x) ? ' class="last"' : ""}><th role="rowheader" scope="row"><button type="button" data-measure="${m.key}" title="${esc(f.description)}">${labelOf(f)}</button>${
        year && !f.label.includes(year) ? ` <small>${esc(year)}</small>` : ""}${f.higher_is === "bad" ? ` <small>${pick("lower is better", "कम होना अच्छा")}</small>` : ""}</th>${
        x ? `<td role="cell" class="ms-rank"><b>${placeText(m, x)}</b>${standsText(m, x) ? `<small class="ms-side">${esc(standsText(m, x))}</small>` : ""}${shared(x)}</td><td role="cell" class="ms-val"><b>${approx(f)}${text(f, x.value)}</b></td>`
          : `<td role="cell" class="ms-rank">–</td><td role="cell" class="ms-val"><small>${pick("no figure", "आंकड़ा नहीं")}</small></td>`}${
        end(hi, 3)}<td role="cell" class="ms-end" data-h="${heads[4]}"><b>${approx(f)}${text(f, m.mean)}</b></td>${end(lo, 5)}</tr>`;
    };
    const groups = sort === "topic" ? [...new Set(list.map((m) => m.group))] : [null];
    return `${summary()}<div class="ms-sorts" role="group" aria-label="${pick("Order of the measures", "मापों का क्रम")}">${SORTS.map(([id, en, hi]) => `<button type="button" class="chip" data-sort="${id}" aria-pressed="${id === sort}">${pick(en, hi)}</button>`).join("")}</div>
      <p class="muted">${pick("Press a measure to see all the states in order.", "सभी राज्यों का क्रम देखने के लिए माप को दबाएं।")}</p>
      <table role="table"><caption class="sr-only">${esc(nameOf(shown))}</caption><thead role="rowgroup"><tr role="row">${heads.map((h) => `<th role="columnheader" scope="col">${h}</th>`).join("")}</tr></thead>${
      groups.map((g) => `<tbody role="rowgroup">${g ? `<tr role="row" class="ms-g"><th role="rowheader" colspan="6" scope="colgroup"><span>${esc(g)}</span></th></tr>` : ""}${list.filter((m) => !g || m.group === g).map(row).join("")}</tbody>`).join("")}</table>${foot(list)}`;
  }

  function foot(list) {
    const ids = [...new Set(list.map((m) => m.f.source).filter(Boolean))], title = (id) => (app.data.sources || []).find((s) => s.id === id)?.title || (id === "cea_installed" ? "Central Electricity Authority: installed capacity by state and fuel" : id);
    return `<p class="muted">${pick("1 is the highest figure, not always the best. States with the same figure share a place, and a state without a figure is not counted. The average counts every state once, big or small, so it is not India's own figure. ≈ marks an estimate or projection.",
      "1 सबसे ऊंचा आंकड़ा है, हमेशा सबसे अच्छा नहीं। बराबर आंकड़े वाले राज्यों का स्थान एक ही है, और जिस राज्य का आंकड़ा नहीं है वह गिना नहीं गया। औसत में हर राज्य, बड़ा हो या छोटा, एक बार गिना गया है, इसलिए वह भारत का अपना आंकड़ा नहीं है। ≈ अनुमान है।")}</p>
      <p class="muted ms-src"><b>${pick("Sources", "स्रोत")}:</b> ${ids.map((id) => `<span>${esc(title(id))}</span>`).join("; ")}.</p>`;
  }

  function listHtml(m) {
    const { f } = m, mine = myState(), max = Math.max(...m.list.map((x) => Math.abs(x.value))) || 1, x = standing(m, shown);
    const width = (v) => `<i class="${v < 0 ? "neg" : ""}" style="width:${((Math.abs(v) / max) * 100).toFixed(1)}%"></i>`;
    const at = m.list.findIndex((s) => s.value < m.mean), one = new Set(m.list.map((s) => yearOf(f, s.row))).size === 1;
    const row = (s) => `<li><button type="button" class="ms-row${s.row.key === shown ? " on" : ""}" data-see="${s.row.key}"${s.row.key === shown ? ' aria-current="true"' : ""}><span class="n">${s.n}</span><span class="s">${s.row.key === mine ? "★ " : ""}${esc(placeName(s.row.name))}${
      one ? "" : ` <small>${esc(yearOf(f, s.row))}</small>`}</span><b>${approx(f)}${text(f, s.value)}</b><span class="t">${width(s.value)}</span></button></li>`;
    const mean = `<li class="ms-mean"><span class="n"></span><span class="s">${pick("Average of the states", "राज्यों का औसत")}</span><b>${approx(f)}${text(f, m.mean)}</b><span class="t">${width(m.mean)}</span></li>`;
    const lens = f.lens && app.lensById.get(f.lens), year = one ? yearOf(f, m.list[0].row) : "";
    return `<p><button type="button" class="btn" data-back>‹ ${pick("All measures", "सभी माप")}</button>${lens ? ` <button type="button" class="btn" data-lens="${lens.id}">${pick("Colour the map by it", "नक्शे को इससे रंगें")}</button>` : ""}</p>
      <h3 tabindex="-1">${labelOf(f)}${year && !f.label.includes(year) ? ` <small>${esc(year)}</small>` : ""}</h3>
      <p class="ms-say"><b>${x ? pick(`${esc(nameOf(shown))}: ${placeText(m, x)}`, `${esc(nameOf(shown))}: ${placeText(m, x)}`) : pick(`${esc(nameOf(shown))}: no figure`, `${esc(nameOf(shown))}: आंकड़ा नहीं`)}</b>${x?.tied ? `, ${shared(x)}` : ""}${f.higher_is === "bad" ? ` · ${pick("lower is better", "कम होना अच्छा")}` : ""}</p>
      <p class="muted"><span>${esc(f.description)}</span>${f.added ? ` ${pick("Added up from the state's districts.", "राज्य के ज़िलों से जोड़ा गया।")}` : ""}</p>
      <ol class="ms-list">${m.list.slice(0, at).map(row).join("")}${mean}${m.list.slice(at).map(row).join("")}</ol>
      ${m.none.length ? `<p class="muted">${pick("No figure:", "आंकड़ा नहीं:")} ${m.none.map((r) => esc(placeName(r.name))).join(", ")}</p>` : ""}${foot([m])}`;
  }

  /** The state outlined on the map, clear of the panel. */
  function onMap(fly) {
    if (app.state.highlight === lit) app.setHighlight(null);
    lit = null;
    if (!isOpen || !shown) return;
    const idx = states.findIndex((s) => s.abbr === shown);
    app.setHighlight((lit = { states: new Set([idx]), color: "#6fd0ff", label: nameOf(shown) }));
    const b = fly && app.highlightBounds(lit);
    if (b) frameBox(app, el, [b.x0 - 60, b.y0 - 60, b.x1 + 60, b.y1 + 60], { maxScale: 1.6, ...(app.isMobile() ? {} : { padRight: innerWidth - el.getBoundingClientRect().left + 24 }) });
  }
  function say() {
    const x = measure && data && standing(data.all.find((m) => m.key === measure), shown);
    status.textContent = "";
    setTimeout(() => { if (shown) status.textContent = `${nameOf(shown)}${x ? `: ${placeText(data.all.find((m) => m.key === measure), x)}` : ""}`; }, 60);
  }
  /** Show a state and, with a key, the list of one measure. */
  function go(abbr, key = null, { fly = abbr !== shown } = {}) {
    if (!measure && key) top = body.scrollTop; // where the table stood, for the way back
    const back = measure && !key ? measure : null;
    shown = abbr;
    measure = key && (!data || data.all.some((m) => m.key === key)) ? key : null;
    render();
    body.scrollTop = measure || !back ? 0 : top;
    if (measure) {
      const row = body.querySelector(".ms-row.on");
      if (row && row.offsetTop + row.offsetHeight > body.clientHeight) body.scrollTop = row.offsetTop - body.clientHeight / 2;
    }
    onMap(fly);
    app.hash.update();
    say();
    return back;
  }
  head.addEventListener("change", (e) => {
    if (!e.target.value) return;
    if (!known(myState())) setMyState(e.target.value, states); // the first choice is the lasting one
    go(e.target.value, measure);
    head.querySelector("select").focus({ preventScroll: true });
  });
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button"), d = b?.dataset;
    if (!b) return;
    if ("close" in d) return close();
    if ("mine" in d) {
      setMyState(d.mine, states);
      const at = body.scrollTop;
      render();
      body.scrollTop = at;
      head.querySelector("button").focus({ preventScroll: true });
    } else if ("sort" in d) {
      sort = d.sort;
      render();
      body.querySelector(`[data-sort="${sort}"]`).focus({ preventScroll: true });
    } else if (d.measure) {
      go(shown, d.measure);
      body.querySelector("h3").focus({ preventScroll: true });
    } else if ("back" in d) {
      const from = go(shown);
      body.querySelector(`[data-measure="${from}"]`)?.focus({ preventScroll: true });
    } else if (d.see) {
      go(d.see); // its own table
      head.querySelector("select").focus({ preventScroll: true });
    } else if (d.lens) app.setLens(d.lens);
  });
  // A letter typed in the panel is not a shortcut of the map; Esc still closes the panel.
  el.addEventListener("keydown", (e) => { if (e.key !== "Escape" && !e.ctrlKey && !e.metaKey && !e.altKey) e.stopPropagation(); });

  async function open(abbr = known(myState()) ? myState() : null, key = null, { focus = true } = {}) {
    opened();
    if (!isOpen) {
      const from = document.activeElement;
      restore = from && from !== document.body && from.getClientRects().length ? from : document.getElementById("btn-explore");
    }
    isOpen = true;
    app.clearSelection();
    el.hidden = false;
    document.body.classList.add("ms-on");
    shown = abbr;
    measure = key;
    render();
    if (shown && !data) body.innerHTML = `<p class="muted">${pick("Loading the figures…", "आंकड़े लोड हो रहे हैं…")}</p>`;
    if (focus || document.activeElement === document.body) el.focus({ preventScroll: true });
    await load();
    if (isOpen) go(shown, measure, { fly: true }); // what was chosen while the figures came
  }
  function close() {
    if (!isOpen) return;
    isOpen = false;
    const had = el.contains(document.activeElement);
    el.hidden = true;
    document.body.classList.remove("ms-on");
    onMap();
    if (had) refocus(restore);
    app.hash.update();
  }
  const link = () => [shown, measure].filter(Boolean).join(",");
  app.hash.register("ranks", {
    get: () => (isOpen ? link() || null : null),
    set: (v) => {
      if (!v) return close();
      if (isOpen && link() === v) return;
      const [a, k] = v.split(",");
      if (!known(a)) app.ui.toast?.(pick("This link names a state the map does not know.", "इस लिंक का राज्य नक्शे पर नहीं है।"));
      open(known(a) ? a : undefined, k || null, { focus: false });
    },
  });
  return {
    /** The table of my state; before one is chosen, of the state whose card is open. */
    open: () => open(known(myState()) ? myState() : states[app.state.selectedState]?.abbr ?? null),
    /** The table of this state ("KL"). */
    show: (abbr) => open(abbr),
    close,
    get isOpen() { return isOpen; },
  };
}
