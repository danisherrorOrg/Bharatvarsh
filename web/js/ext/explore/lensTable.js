// Any lens as a table, on the map itself: every district (or state) with its figure, sorted, searched and saved as CSV (issue 43). It also
// writes into the legend: India's figure marked on the colours, the three highest and lowest places, and the button that opens the table.
//   #lens=literacy&list=1
import { countText, canTable, endsOf, highestState, indiaOf, isCategory, lensCsv, lensRows, nameOfLens, placeOn, placesOf, sorted } from "../../app/lensTable.js";
import { saveFile } from "../../app/share.js";
import { esc, int } from "../../format.js";
import { drawn, lang, pick, placeName } from "../../i18n/index.js";
import { formatLensValue } from "../../ui/lenses.js";
import { icon } from "../../ui/icon.js";
import { peersOf } from "../../ui/facts.js";
import { refocus } from "../../ui/infoPanel.js";
import { closeButton } from "./touch.js";

export function setup(app, { opened }) {
  const { raw } = app.w, abbrIndex = new Map(raw.states.map((s, i) => [s.abbr, i])), stateName = (a) => raw.states[abbrIndex.get(a)]?.name || "";
  const el = document.createElement("section");
  el.className = "panel lt-panel";
  el.hidden = true;
  el.tabIndex = -1;
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", pick("The lens as a table", "लेंस की तालिका"));
  document.body.append(el);
  let isOpen = false, restore = null, sort = { key: "value", down: true }, query = "", only = "", shown = null, left = null;
  const known = new Map(); // lens id → what it says, made once

  /** What a lens says of every place, or null while the districts' file is on its way. */
  function madeOf(lens) {
    const file = app.data.counties;
    if (!file && !lens.states) return null;
    if (known.has(lens.id)) return known.get(lens.id);
    const districts = peersOf(file, null), rows = lensRows(lens, { districts, fields: file?.fields || [], cells: (k) => app.districtCells(k), states: raw.states });
    const people = Object.fromEntries((app.data.states || []).map((s) => [s.abbr, s.population_2026 ?? s.population]));
    const got = { rows, india: indiaOf(lens, rows, { nation: app.data.nation.nation, districts, people, owner: raw.owner }) };
    known.set(lens.id, got);
    return got;
  }
  // A figure short enough for a list: a long unit stands in the legend and above the table.
  const say = (lens) => (v) => {
    if (v == null) return "–";
    const bare = ["int", "float"].includes(lens.format) && lens.unit?.length > 4 && !lens.unit.startsWith("people / km") ? { ...lens, unit: null } : lens;
    if (lens.format === "float" && Math.abs(v) >= 10) return `${v.toFixed(1)}${bare.unit ? ` ${bare.unit}` : ""}`;
    return drawn(formatLensValue(bare, v));
  };
  const indiaText = (lens, india) => `${india.own ? "" : "≈ "}${say(lens)(india.value)}`;
  const openPlace = (lens, r) => {
    if (app.isMobile() || isOpen) close();
    lens.states ? app.selectState(r.k, { fly: true }) : app.selectState(abbrIndex.get(r.state), { district: r.k, fly: true });
  };

  // ---- the legend ------------------------------------------------------------------------------------------------
  function legend(box, lens) {
    if (!canTable(lens)) return;
    const more = box.querySelector(".lg-more"), b = document.createElement("button");
    b.type = "button";
    b.className = "icon-btn lg-table";
    b.title = pick("This lens as a table, with a CSV to download", "इस लेंस की तालिका, CSV डाउनलोड के साथ");
    b.setAttribute("aria-label", b.title);
    b.setAttribute("aria-expanded", String(isOpen));
    b.innerHTML = icon("table", "▦", { size: 13 });
    b.onclick = () => (isOpen ? close() : open());
    more?.before(b);
    const made = madeOf(lens);
    if (!made) return app.loadCounties().then(() => { if (app.state.lens === lens && box.contains(b)) { b.remove(); legend(box, lens); } });
    const { rows, india } = made, ends = endsOf(lens, rows, say(lens));
    if (india && box.querySelector(".lg-scale .ramp")) {
      const at = placeOn(lens, india.value) * 100;
      box.querySelector(".lg-scale .ramp").insertAdjacentHTML("beforeend", `<i class="lg-avg" style="left:${at.toFixed(1)}%" aria-hidden="true"></i>`);
    }
    if (!ends && !india) return;
    const list = (e, k) => `<div class="lg-end" data-en lang="${lang()}"><span>${lens.states ? (k ? pick("Lowest states", "सबसे नीचे के राज्य") : pick("Highest states", "सबसे ऊपर के राज्य")) : k ? pick("Lowest districts", "सबसे नीचे के ज़िले") : pick("Highest districts", "सबसे ऊपर के ज़िले")}</span><span>${e.rows.map((r) => `<button type="button" data-k="${r.k}">${esc(placeName(r.name))}${
      e.more ? "" : ` <b>${esc(say(lens)(r.value))}</b>`}</button>`).join(", ")}${e.more ? ` ${pick(`and ${int(e.more)} more`, `और ${int(e.more)} दूसरे`)} <b>${esc(say(lens)(e.rows[0].value))}</b>` : ""}</span></div>`;
    const top = highestState(lens, app.data.states || []);
    const state = top ? `<div class="lg-end" data-en lang="${lang()}"><span>${pick("Highest state", "सबसे ऊपर का राज्य")}</span><span><button type="button" data-s="${esc(top.abbr)}">${esc(placeName(top.name))} <b>${esc(say(lens)(top.value))}</b></button></span></div>` : "";
    const div = document.createElement("div");
    div.className = "lg-ends";
    div.innerHTML = `${india ? `<div class="lg-india" data-en lang="${lang()}"><i aria-hidden="true"></i><span>${pick("India", "भारत")} <b>${esc(indiaText(lens, india))}</b>${india.own ? "" : ` <small>${esc(india.how)}</small>`}</span></div>` : ""}${state}${ends ? list(ends.high, 0) + list(ends.low, 1) : ""}`;
    div.onclick = (e) => { const s = e.target.closest("[data-s]")?.dataset.s; if (s) { if (isOpen) close(); return app.selectState(s, { fly: true }); } const k = e.target.closest("[data-k]")?.dataset.k; if (k != null) openPlace(lens, rows.find((r) => r.k === +k)); };
    (box.querySelector(".lg-nodata") || box.querySelector(".lg-unit") || box.querySelector(".lg-meta"))?.before(div);
  }
  app.onLegend = legend;

  // ---- the table -------------------------------------------------------------------------------------------------
  const heads = (lens) => [["name", lens.states ? pick("State or territory", "राज्य या प्रदेश") : pick("District", "ज़िला")], ...(lens.states ? [] : [["state", pick("State", "राज्य")]]), ["value", nameOfLens(lens)]];
  function visible(lens, rows) {
    const q = query.trim().toLowerCase(), has = (s) => s.toLowerCase().includes(q) || placeName(s).toLowerCase().includes(q);
    const text = { name: (r) => placeName(r.name), state: (r) => placeName(stateName(r.state)), value: (r) => (isCategory(lens) && r.value != null ? drawn(lens.categories[r.value]?.name || "") : r.value) };
    return sorted(rows.filter((r) => (!only || r.state === only) && (!q || has(r.name) || (!lens.states && has(stateName(r.state))))), sort, text, lang());
  }
  function rowsHtml(lens, rows, places) {
    const cat = isCategory(lens), words = say(lens), list = visible(lens, rows);
    return [list, list.map((r) => `<tr><td class="n">${cat || r.value == null ? "" : places.get(r.value)}</td><th scope="row"><button type="button" data-k="${r.k}">${esc(placeName(r.name))}</button></th>${lens.states ? "" : `<td>${esc(placeName(stateName(r.state)))}</td>`}<td class="v"${
      r.approx ? ` title="≈ ${esc(drawn(r.approx))}"` : ""}>${r.value == null ? `<small>${pick("no data", "आंकड़ा नहीं")}</small>` : `${r.approx ? "≈ " : ""}${esc(words(r.value))}`}</td></tr>`).join("")];
  }
  function render() {
    const lens = app.state.lens, made = canTable(lens) && madeOf(lens);
    if (!made) return;
    shown = lens;
    const { rows, india } = made, states = [...new Set(rows.map((r) => r.state))].map((a) => [a, placeName(stateName(a))]).sort((a, b) => a[1].localeCompare(b[1], lang())), src = (app.data.sources || []).find((s) => s.id === lens.source);
    el.innerHTML = `${closeButton(["Close the table", "तालिका बंद करें"], "lt-close")}<h2 data-en lang="${lang()}">${esc(nameOfLens(lens))}</h2>
      <p class="muted" data-en lang="${lang()}">${esc([lens.unit && drawn(lens.unit), countText(lens, rows)].filter(Boolean).join(" · "))}${india ? ` · ${pick("India", "भारत")} <b>${esc(indiaText(lens, india))}</b>${india.own ? "" : ` (${esc(india.how)})`}` : ""}</p>
      <div class="lt-tools"><input type="search" data-q placeholder="${pick("Find a place", "जगह खोजें")}" aria-label="${pick("Find a place in the table", "तालिका में जगह खोजें")}" value="${esc(query)}">${
        lens.states ? "" : `<select data-state aria-label="${pick("State or territory", "राज्य या केंद्र शासित प्रदेश")}"><option value="">${pick("All of India", "पूरा भारत")}</option>${states.map(([a, n]) => `<option value="${a}"${a === only ? " selected" : ""}>${esc(n)}</option>`).join("")}</select>`}
      <button type="button" class="btn" data-csv>${pick("Download CSV", "CSV डाउनलोड करें")}</button></div><p class="sr-only" role="status"></p>
      <div class="lt-body" tabindex="0" role="region" aria-label="${pick("The table", "तालिका")}"><table data-en lang="${lang()}"><thead><tr><th scope="col" class="n">${isCategory(lens) ? "" : "#"}</th>${heads(lens).map(([k, h]) =>
        `<th scope="col" class="${k === "value" ? "v" : ""}" aria-sort="${sort.key === k ? (sort.down ? "descending" : "ascending") : "none"}"><button type="button" data-sort="${k}">${esc(h)} <span aria-hidden="true">${sort.key === k ? (sort.down ? "▼" : "▲") : ""}</span></button></th>`).join("")}</tr></thead><tbody></tbody></table>
      <p class="muted">${isCategory(lens) ? "" : lens.id === "landslides" ? pick("1 is the most exposed district. ", "1 सबसे ज़्यादा ख़तरे वाला ज़िला है। ") : pick("1 is the highest figure, not always the best. ", "1 सबसे ऊंचा आंकड़ा है, हमेशा सबसे अच्छा नहीं। ")}${pick("≈ marks an estimate; point at it to read why.", "≈ अनुमान है; कारण पढ़ने के लिए उस पर माउस ले जाएं।")} ${src ? `${pick("Source", "स्रोत")}: <a href="${esc(src.homepage)}" target="_blank" rel="noopener">${esc(src.title)}</a>` : ""}</p></div>`;
    fill();
  }
  function fill() {
    const { rows } = madeOf(shown), [list, html] = rowsHtml(shown, rows, placesOf(rows, shown));
    el.querySelector("tbody").innerHTML = html || `<tr><td></td><td colspan="3">${pick("No place has this name.", "इस नाम की कोई जगह नहीं।")}</td></tr>`;
    const say2 = el.querySelector("[role=status]");
    clearTimeout(left);
    left = setTimeout(() => { say2.textContent = pick(`${list.length} places in the table`, `तालिका में ${list.length} जगहें`); }, 400);
  }
  el.addEventListener("input", (e) => {
    if ("q" in e.target.dataset) query = e.target.value;
    else if ("state" in e.target.dataset) only = e.target.value;
    else return;
    fill();
  });
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button"), d = b?.dataset;
    if (!b) return;
    if ("close" in d) close();
    else if (d.sort) {
      sort = { key: d.sort, down: sort.key === d.sort ? !sort.down : d.sort === "value" && !isCategory(shown) };
      render();
      el.querySelector(`[data-sort="${d.sort}"]`).focus();
    } else if (d.k) openPlace(shown, madeOf(shown).rows.find((r) => r.k === +d.k));
    else if ("csv" in d) {
      const { rows, india } = madeOf(shown), src = (app.data.sources || []).find((s) => s.id === shown.source);
      const names = { name: (r) => r.name, state: (r) => stateName(r.state), value: (r) => r.value };
      saveFile(new Blob([lensCsv(shown, sorted(rows, sort, names), { stateName, code: (r) => (shown.states ? r.state : raw.counties[r.k].code), source: src?.title || shown.source, india })], { type: "text/csv;charset=utf-8" }), `bharatvarsh-${shown.id}.csv`);
    }
  });
  // A letter typed here is not a shortcut of the map; Esc still closes the panel.
  el.addEventListener("keydown", (e) => { if (e.key !== "Escape" && !e.ctrlKey && !e.metaKey && !e.altKey) e.stopPropagation(); });

  const marks = () => document.querySelector(".lg-table")?.setAttribute("aria-expanded", String(isOpen));
  async function open() {
    opened();
    if (!canTable(app.state.lens)) app.setLens("literacy");
    if (!isOpen) {
      const from = document.activeElement;
      restore = from && from !== document.body && from.getClientRects().length && !from.closest("#legend") ? from : null;
      query = only = "";
    }
    isOpen = true;
    app.clearSelection();
    el.hidden = false;
    document.body.classList.add("lt-on");
    el.innerHTML = `<p class="muted">${pick("Loading the figures…", "आंकड़े लोड हो रहे हैं…")}</p>`;
    marks();
    app.hash.update();
    await app.loadCounties();
    if (!isOpen) return;
    render();
    el.focus({ preventScroll: true });
  }
  function close() {
    if (!isOpen) return;
    isOpen = false;
    const had = el.contains(document.activeElement);
    el.hidden = true;
    document.body.classList.remove("lt-on");
    marks();
    if (had) refocus(restore || document.querySelector(".lg-table") || document.getElementById("btn-explore"));
    app.hash.update();
  }
  app.on("lens", (lens) => { if (isOpen) canTable(lens) ? render() : close(); });
  app.hash.register("list", { get: () => (isOpen ? "1" : null), set: (v) => { if (!v) close(); else if (!isOpen) open(); } });
  if (app.state.lens) app.redrawLegend();
  return { open, close, get isOpen() { return isOpen; } };
}
