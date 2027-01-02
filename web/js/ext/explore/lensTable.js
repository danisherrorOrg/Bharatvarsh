// Any lens as a table, on the map itself: every district (or state) with its figure, sorted, searched and saved as CSV (issue 43). It also
// writes into the legend: India's figure marked on the colours, the three highest and lowest places, and the button that opens the table.
//   #lens=literacy&list=1          #lens=crop_rice&list=states   its states in order
import { areaText, countText, canTable, endsOf, highestState, indiaOf, isCategory, isCrop, lensCsv, lensRows, nameOfLens, placeOn, placesOf, sorted, stateRows, topSentence } from "../../app/lensTable.js";
import { leadingOilseeds } from "../../app/oilseeds.js";
import { copyText, saveFile } from "../../app/share.js";
import { count3, esc, int, pct } from "../../format.js";
import { drawn, lang, pick, placeName } from "../../i18n/index.js";
import { formatLensValue } from "../../ui/lenses.js";
import { icon } from "../../ui/icon.js";
import { peersOf } from "../../ui/facts.js";
import { refocus } from "../../ui/infoPanel.js";
import { yearOf } from "../advisors/core/provenance.js";
import { OLD_HOMES, oldText } from "../../app/oldFigures.js";
import { closeButton, isTouch } from "./touch.js";

export function setup(app, { opened }) {
  const { raw } = app.w, abbrIndex = new Map(raw.states.map((s, i) => [s.abbr, i])), stateName = (a) => raw.states[abbrIndex.get(a)]?.name || "";
  const el = document.createElement("section");
  el.className = "panel lt-panel";
  el.hidden = true;
  el.tabIndex = -1;
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", pick("The lens as a table", "लेंस की तालिका"));
  document.body.append(el);
  let isOpen = false, restore = null, sort = { key: "value", down: true }, query = "", only = "", by = "districts", shown = null, left = null;
  const known = new Map(); // lens id → what it says, made once

  /** What a lens says of every place, or null while the districts' file is on its way. */
  function madeOf(lens) {
    const file = app.data.counties;
    if (!file && !lens.states) return null;
    if (known.has(lens.id)) return known.get(lens.id);
    const districts = peersOf(file, null), rows = lensRows(lens, { districts, fields: file?.fields || [], cells: (k) => app.districtCells(k), states: raw.states });
    const people = Object.fromEntries((app.data.states || []).map((s) => [s.abbr, s.population_2026 ?? s.population]));
    const got = { rows, india: indiaOf(lens, rows, { nation: app.data.nation.nation, districts, people, owner: raw.owner }) };
    got.states = stateRows(lens, rows, { districts, states: raw.states, file: app.data.states || [] });
    known.set(lens.id, got);
    return got;
  }
  /** Is the table on the states now: always for a lens with one figure a state. */
  const onStates = (lens) => Boolean(lens.states) || (by === "states" && Boolean(madeOf(lens)?.states));
  const rowsNow = (lens) => { const m = madeOf(lens); return !lens.states && onStates(lens) ? m.states : m.rows; };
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
    onStates(lens) ? app.selectState(r.k, { fly: true }) : app.selectState(abbrIndex.get(r.state), { district: r.k, fly: true });
  };

  // ---- the legend ------------------------------------------------------------------------------------------------
  /** The year of a lens's figures, large beside its name; for the homes of the last census, in words too, since so much has been built since. */
  function legendYear(box, lens) {
    const title = box.querySelector(".lg-head .title"), year = lens && !lens.pair && !lens.live ? yearOf({ key: lens.id, source: lens.source }) : "";
    if (!title || !year || title.querySelector(".lg-year")) return;
    if (!String(nameOfLens(lens)).includes(year)) title.insertAdjacentHTML("beforeend", ` <span class="lg-year" data-en>${esc(year)}</span>`);
    if (!OLD_HOMES(lens)) return;
    box.querySelector(".lg-note")?.remove(); // says the same in more words
    (box.querySelector(".lg-scale") || title).insertAdjacentHTML("beforebegin", `<p class="lg-old" data-en lang="${lang()}">${oldText(year)}</p>`);
  }
  function legend(box, lens) {
    legendYear(box, lens);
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
    if (lens.id === "crop_oilseeds") div.insertAdjacentHTML("beforeend", oilseedHtml());
    div.onclick = (e) => { const s = e.target.closest("[data-s]")?.dataset.s; if (s) { if (isOpen) close(); return app.selectState(s, { fly: true }); } const k = e.target.closest("[data-k]")?.dataset.k; if (k != null) openPlace(lens, rows.find((r) => r.k === +k)); };
    (box.querySelector(".lg-nodata") || box.querySelector(".lg-unit") || box.querySelector(".lg-meta"))?.before(div);
  }
  /** The oilseeds are one lens; this says which of them leads where, as far as the districts' three biggest crops tell. */
  function oilseedHtml() {
    const lead = [...leadingOilseeds(peersOf(app.data.counties, null))];
    return lead.length ? `<p class="muted">${pick("Which oilseed is sown most:", "कौन सा तिलहन सबसे ज़्यादा बोया जाता है:")} ${lead.map(([n, codes]) => `<b>${esc(drawn(n))}</b> ${pick("in", "–")} ${codes.slice(0, 5).map((a) => esc(placeName(stateName(a)))).join(", ")}`).join("; ")}${pick(". Only where the three biggest crops of the districts settle it.", "। केवल वहां जहां ज़िलों की तीन सबसे बड़ी फ़सलों से यह तय होता है।")}</p>` : "";
  }
  app.onLegend = legend;

  // ---- the table -------------------------------------------------------------------------------------------------
  const heads = (lens) => {
    const st = onStates(lens), area = ["amount", pick("Area grown, hectares", "बोया क्षेत्र, हेक्टेयर")], value = ["value", isCrop(lens) ? pick("Share of crop area", "फ़सलों की ज़मीन में हिस्सा") : nameOfLens(lens)];
    return [["name", st ? pick("State or territory", "राज्य या प्रदेश") : pick("District", "ज़िला")], ...(st ? [] : [["state", pick("State", "राज्य")]]), ...(!isCrop(lens) ? [value] : st ? [area, value] : [value, area])];
  };
  /** Which figure the numbers in front follow: a crop's states by the area they grow. */
  const rankKey = (lens) => (isCrop(lens) && onStates(lens) ? "amount" : "value");
  function visible(lens, rows) {
    const q = query.trim().toLowerCase(), has = (s) => s.toLowerCase().includes(q) || placeName(s).toLowerCase().includes(q);
    const text = { name: (r) => placeName(r.name), state: (r) => placeName(stateName(r.state)), value: (r) => (isCategory(lens) && r.value != null ? drawn(lens.categories[r.value]?.name || "") : r.value) };
    return sorted(rows.filter((r) => (!only || r.state === only) && (!q || has(r.name) || (!onStates(lens) && has(stateName(r.state))))), sort, text, lang());
  }
  function rowsHtml(lens, rows, places, within) {
    const cat = isCategory(lens), words = say(lens), list = visible(lens, rows), st = onStates(lens), key = rankKey(lens);
    const area = (r) => (isCrop(lens) ? `<td class="v">${count3(r.amount)}${st && r.share != null ? ` <small>${r.share > 0 && r.share < 0.005 ? pick("under 1% of India's", "भारत का 1% से कम") : pick(`${pct(r.share, 0)} of India's`, `भारत का ${pct(r.share, 0)}`)}</small>` : ""}</td>` : "");
    return [list, list.map((r) => `<tr><td class="n">${cat || r[key] == null ? "" : within ? `${within.get(r[key])}<small title="${pick("Rank in India", "भारत में स्थान")}">${places.get(r[key])}</small>` : places.get(r[key])}</td><th scope="row"><button type="button" data-k="${r.k}">${esc(placeName(r.name))}</button></th>${st ? "" : `<td>${esc(placeName(stateName(r.state)))}</td>`}${st ? area(r) : ""}<td class="v"${
      r.approx ? ` title="≈ ${esc(drawn(r.approx))}"` : ""}>${r.value == null ? `<small>${pick("no data", "आंकड़ा नहीं")}</small>` : `${r.approx ? "≈ " : ""}${esc(words(r.value))}`}</td>${st ? "" : area(r)}</tr>`).join("")];
  }
  function render() {
    const lens = app.state.lens, made = canTable(lens) && madeOf(lens);
    if (!made) return;
    shown = lens;
    const { rows, india } = made, st = onStates(lens), states = [...new Set(rows.map((r) => r.state))].map((a) => [a, placeName(stateName(a))]).sort((a, b) => a[1].localeCompare(b[1], lang())), src = (app.data.sources || []).find((s) => s.id === lens.source);
    el.innerHTML = `${closeButton(["Close the table", "तालिका बंद करें"], "lt-close")}<h2 data-en lang="${lang()}">${esc(nameOfLens(lens))}</h2>
      <p class="muted" data-en lang="${lang()}">${esc([lens.unit && drawn(lens.unit), countText(lens, rowsNow(lens), st)].filter(Boolean).join(" · "))}${india ? ` · ${pick("India", "भारत")} <b>${esc(indiaText(lens, india))}</b>${india.own ? "" : ` (${esc(india.how)})`}` : ""}</p>
      ${lens.states || !made.states ? "" : `<div class="lt-by" role="group" aria-label="${pick("What the rows are", "पंक्तियां किसकी हैं")}">${[["districts", pick("Districts", "ज़िले")], ["states", pick("States", "राज्य")]].map(([id, t]) => `<button type="button" class="chip" data-by="${id}" aria-pressed="${(id === "states") === st}">${t}</button>`).join("")}</div>`}
      ${aboutHtml(lens, st)}
      <div class="lt-tools"><input type="search" data-q placeholder="${pick("Find a place", "जगह खोजें")}" aria-label="${pick("Find a place in the table", "तालिका में जगह खोजें")}" value="${esc(query)}">${
        st ? "" : `<select data-state aria-label="${pick("State or territory", "राज्य या केंद्र शासित प्रदेश")}"><option value="">${pick("All of India", "पूरा भारत")}</option>${states.map(([a, n]) => `<option value="${a}"${a === only ? " selected" : ""}>${esc(n)}</option>`).join("")}</select>`}
      <button type="button" class="btn" data-csv>${pick("Download CSV", "CSV डाउनलोड करें")}</button></div><p class="sr-only" role="status"></p>
      <div class="lt-body" tabindex="0" role="region" aria-label="${pick("The table", "तालिका")}"><table data-en lang="${lang()}"><thead><tr><th scope="col" class="n">${isCategory(lens) ? "" : only && !st ? `#<small>${pick("India", "भारत")}</small>` : "#"}</th>${heads(lens).map(([k, h]) =>
        `<th scope="col" class="${k === "value" || k === "amount" ? "v" : ""}" aria-sort="${sort.key === k ? (sort.down ? "descending" : "ascending") : "none"}"><button type="button" data-sort="${k}">${esc(h)} <span aria-hidden="true">${sort.key === k ? (sort.down ? "▼" : "▲") : ""}</span></button></th>`).join("")}</tr></thead><tbody></tbody></table>
      <p class="muted">${isCategory(lens) ? "" : lens.id === "landslides" ? pick("1 is the most exposed district. ", "1 सबसे ज़्यादा ख़तरे वाला ज़िला है। ") : pick("1 is the highest figure, not always the best. ", "1 सबसे ऊंचा आंकड़ा है, हमेशा सबसे अच्छा नहीं। ")}${isTouch() ? pick("≈ marks an estimate; the CSV says why.", "≈ अनुमान है; कारण CSV में लिखा है।") : pick("≈ marks an estimate; point at it to read why.", "≈ अनुमान है; कारण पढ़ने के लिए उस पर माउस ले जाएं।")} ${src ? `${pick("Source", "स्रोत")}: <a href="${esc(src.homepage)}" target="_blank" rel="noopener">${esc(src.title)}</a>` : ""}</p></div>`;
    fill();
  }
  /** What the order says and does not say, and the first five states as a sentence to copy. */
  function aboutHtml(lens, st) {
    if (st) {
      const text = topSentence(lens, rowsNow(lens), say(lens), COMMON_YEAR(lens));
      return `${isCrop(lens) ? `<p class="muted">${pick("States in the order of the land sown with it, all seasons added up. This is area, not harvest.", "राज्य इस क्रम में हैं कि कितनी ज़मीन पर यह बोई गई, सभी मौसम मिलाकर। यह क्षेत्र है, उपज नहीं।")}</p>` : ""}${
        text ? `<div class="lt-top" data-en lang="${lang()}"><span data-top tabindex="0">${esc(text)}</span><button type="button" class="btn" data-copy>${pick("Copy", "कॉपी करें")}</button></div>` : ""}`;
    }
    if (!isCrop(lens)) return "";
    const first = rowsNow(lens).filter((r) => r.value != null && r.ends).sort((a, b) => b.value - a.value)[0];
    return first ? `<p class="lt-note" data-en lang="${lang()}">${pick(`The share is not the amount. ${esc(placeName(first.name))} is first because ${esc(say(lens)(first.value))} of its crop land is ${esc(nameOfLens(lens).toLowerCase())}, yet that is only ${esc(areaText(first.amount))}. Press States to see who grows it on the most land.`,
      `हिस्सा मात्रा नहीं है। ${esc(placeName(first.name))} सबसे ऊपर है क्योंकि उसकी फ़सलों की ${esc(say(lens)(first.value))} ज़मीन पर ${esc(nameOfLens(lens))} है, पर वह केवल ${esc(areaText(first.amount))} है। सबसे ज़्यादा ज़मीन पर कौन उगाता है, यह देखने के लिए राज्य दबाएं।`)}</p>` : "";
  }
  const COMMON_YEAR = (lens) => { const years = [...new Set(madeOf(lens).rows.map((r) => r.year).filter(Boolean))]; return years.length === 1 ? years[0] : ""; };
  /** value → rank, among all and, when one state is chosen, within it. */
  const ranksOf = (lens) => { const rows = rowsNow(lens), key = rankKey(lens); return [placesOf(rows, lens, key), only && !onStates(lens) ? placesOf(rows.filter((r) => r.state === only), lens, key) : null]; };
  function fill() {
    const rows = rowsNow(shown), [list, html] = rowsHtml(shown, rows, ...ranksOf(shown));
    el.querySelector("tbody").innerHTML = html || `<tr><td></td><td colspan="4">${pick("No place has this name.", "इस नाम की कोई जगह नहीं।")}</td></tr>`;
    const say2 = el.querySelector("[role=status]");
    clearTimeout(left);
    left = setTimeout(() => { say2.textContent = pick(`${list.length} places in the table`, `तालिका में ${list.length} जगहें`); }, 400);
  }
  el.addEventListener("input", (e) => {
    if ("q" in e.target.dataset) query = e.target.value;
    else if ("state" in e.target.dataset) {
      only = e.target.value;
      render();
      return el.querySelector("[data-state]").focus();
    } else return;
    fill();
  });
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button"), d = b?.dataset;
    if (!b) return;
    if ("close" in d) close();
    else if (d.sort) {
      sort = { key: d.sort, down: sort.key === d.sort ? !sort.down : ["value", "amount"].includes(d.sort) && !isCategory(shown) };
      render();
      el.querySelector(`[data-sort="${d.sort}"]`).focus();
    } else if (d.by) {
      look(d.by);
      render();
      el.querySelector(`[data-by="${d.by}"]`).focus();
      app.hash.update();
    } else if ("copy" in d) {
      const p = el.querySelector("[data-top]");
      copyText(p.textContent).then((ok) => { ok ? (b.textContent = pick("Copied", "कॉपी हो गया")) : getSelection().selectAllChildren(p); });
    } else if (d.k) openPlace(shown, rowsNow(shown).find((r) => r.k === +d.k));
    else if ("csv" in d) {
      const { india } = madeOf(shown), st = onStates(shown), [places, within] = ranksOf(shown), src = (app.data.sources || []).find((s) => s.id === shown.source);
      saveFile(new Blob([lensCsv(shown, visible(shown, rowsNow(shown)), { stateName, states: st, places, within, code: (r) => (st ? r.state : raw.counties[r.k].code), source: src?.title || shown.source, india })], { type: "text/csv;charset=utf-8" }), `bharatvarsh-${shown.id}${st && !shown.states ? "-states" : only && !st ? `-${only}` : ""}.csv`);
    }
  });
  // A letter typed here is not a shortcut of the map; Esc still closes the panel.
  el.addEventListener("keydown", (e) => { if (e.key !== "Escape" && !e.ctrlKey && !e.metaKey && !e.altKey) e.stopPropagation(); });

  const marks = () => document.querySelector(".lg-table")?.setAttribute("aria-expanded", String(isOpen));
  /** Districts or states, in the order that answers "who has most of it". */
  const firstSort = (what) => ({ key: isCrop(app.state.lens || { id: "" }) && what === "states" ? "amount" : "value", down: true });
  const look = (what) => { by = what; only = query = ""; sort = firstSort(what); };
  /** opts.by: "states" for the states in order. */
  async function open({ by: what = null } = {}) {
    const was = app.state.lens; // what closes now (Study, a story) puts back the lens of before it: the table is asked of this one
    opened();
    if (canTable(was) && app.state.lens !== was) app.setLens(was);
    if (!canTable(app.state.lens)) app.setLens("literacy");
    if (what || !isOpen) look(what || "districts");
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
  app.on("lens", (lens) => { if (!isOpen) return; if (!canTable(lens)) return close(); sort = firstSort(by); render(); });
  app.hash.register("list", { get: () => (!isOpen ? null : by === "states" && !app.state.lens?.states ? "states" : "1"), set: (v) => { if (!v) close(); else if (!isOpen || (v === "states") !== (by === "states")) open({ by: v === "states" ? "states" : "districts" }); } });
  if (app.state.lens) app.redrawLegend();
  return {
    open, close, get isOpen() { return isOpen; },
    /** What the lens says of district k, with its state's and India's figure: {value, state, india, year, approx, say}, or null. */
    ofDistrict(lens, k, idx) {
      const m = canTable(lens) && madeOf(lens), r = m && !lens.states && m.rows[k];
      if (!r || r.value == null) return null;
      return { value: r.value, state: m.states?.[idx]?.value ?? null, india: m.india?.value ?? null, year: r.year, approx: r.approx, say: say(lens) };
    },
    /** What the lens says of a state, for the head of its card: {value, text, approx} or null. */
    ofState(lens, idx) {
      const m = canTable(lens) && madeOf(lens), r = m && (lens.states ? m.rows : m.states)?.[idx];
      if (!r || r.value == null) return null;
      return { value: r.value, india: m.india?.value ?? null, year: r.year, text: isCrop(lens) ? `${say(lens)(r.value)} · ${areaText(r.amount)}` : say(lens)(r.value), approx: r.approx };
    },
  };
}
