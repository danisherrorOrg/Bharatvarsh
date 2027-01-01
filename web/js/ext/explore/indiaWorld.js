// "India in the world": India's rank, figure and share on ten measures, with the highest, the average and the lowest country beside it, and
// every country in order a press away. The look is that of "My state's ranks" (myState.js, css/mystate.css).
//   #world=all            the table          #world=gdp   every country on one measure
import { esc, pct } from "../../format.js";
import { refocus } from "../../ui/infoPanel.js";
import { pick } from "../../i18n/index.js";
import { ends } from "./myStateModel.js";
import { headlines, measures, textOf } from "./indiaWorldModel.js";
import { closeButton } from "./touch.js";

export function setup(app, { opened }) {
  const el = document.createElement("section");
  el.className = "panel ms-panel iw-panel"; // css/mystate.css comes with myState.js
  el.hidden = true;
  el.tabIndex = -1;
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", pick("India in the world", "दुनिया में भारत"));
  el.innerHTML = `${closeButton(["Close", "बंद करें"], "ms-close")}<h2>${pick("India in the world", "दुनिया में भारत")}</h2>
    <div class="ms-body" tabindex="0" role="region" aria-label="${pick("The ranks", "स्थान")}"></div>`;
  document.body.append(el);
  const body = el.querySelector(".ms-body");
  let isOpen = false, key = null, all = null, vintage = "", restore = null, top = 0; // key: the measure whose list is open, or null

  const place = (m) => pick(`${m.india.n} of ${m.list.length}`, `${m.list.length} में ${m.india.n}`);
  const shareText = (m) => { const s = pct(m.share, m.share < 0.1 ? 1 : 0); return pick(`${s} of the world`, `दुनिया का ${s}`); };
  /** India's part of the world's total; for a figure that cannot be added up, the world's own. */
  const beside = (m) => (m.share != null ? shareText(m) : pick(`world: ${textOf(m, m.world)}`, `दुनिया: ${textOf(m, m.world)}`));
  const names = (l) => `${esc(l[0].row.name)}${l.length > 1 ? pick(` and ${l.length - 1} more`, ` और ${l.length - 1} दूसरे`) : ""}`;

  const foot = () => `<p class="muted">${pick("1 is the highest figure, not always the best. All countries are compared in the same year, the newest one that enough of them have reported. The average counts every country once, big or small. Countries are those of the World Bank's list, with territories such as Hong Kong and Greenland; it has no figures for Taiwan. For India, the year of the GDP, exports and imports ends on 31 March.",
      "1 सबसे ऊंचा आंकड़ा है, हमेशा सबसे अच्छा नहीं। सभी देशों की तुलना एक ही साल में है: सबसे नया साल जिसके आंकड़े काफ़ी देशों ने दिए हैं। औसत में हर देश, बड़ा हो या छोटा, एक बार गिना गया है। देश विश्व बैंक की सूची के हैं, हांगकांग और ग्रीनलैंड जैसे क्षेत्रों समेत; ताइवान के आंकड़े उसमें नहीं हैं। भारत के GDP, निर्यात और आयात का साल 31 मार्च को ख़त्म होता है।")}</p>
    <p class="muted ms-src"><b>${pick("Source", "स्रोत")}:</b> <a href="https://datacatalog.worldbank.org/search/dataset/0037712" target="_blank" rel="noopener">${pick("World Bank, World Development Indicators", "विश्व बैंक, विश्व विकास संकेतक")}</a>, CC BY 4.0${/\d{4}-\d\d-\d\d/.test(vintage) ? pick(`, as of ${vintage.match(/\d{4}-\d\d-\d\d/)[0]}`, `, ${vintage.match(/\d{4}-\d\d-\d\d/)[0]} तक`) : ""}.</p>`;

  function tableHtml() {
    const heads = [pick("Measure", "माप"), pick("Rank", "स्थान"), pick("India", "भारत"), pick("Highest", "सबसे ऊंचा"), pick("Average", "औसत"), pick("Lowest", "सबसे नीचा")];
    const { top: first, low } = headlines(all), list = (l) => l.map((m) => `${esc(m.name)} (${m.india.n})`).join(", ");
    const end = (m, l, k) => `<td role="cell" class="ms-end" data-h="${heads[k]}"><b>${textOf(m, l[0].value)}</b> <small>${names(l)}</small></td>`;
    const row = (m) => `<tr role="row"${m.india.n === 1 ? ' class="first"' : ""}><th role="rowheader" scope="row"><button type="button" data-measure="${m.key}" title="${esc(m.about)}">${esc(m.name)}</button> <small>${m.year}</small></th>
      <td role="cell" class="ms-rank"><b>${place(m)}</b></td><td role="cell" class="ms-val"><b>${textOf(m, m.india.value)}</b> <small>${beside(m)}</small></td>${
      end(m, ends(m), 3)}<td role="cell" class="ms-end" data-h="${heads[4]}"><b>${textOf(m, m.mean)}</b></td>${end(m, ends(m, true), 5)}</tr>`;
    return `<p class="ms-say"><b>${pick("India is among the first ten in:", "भारत इनमें पहले दस में है:")}</b> ${list(first)}</p>
      ${low.length ? `<p class="ms-say"><b>${pick("More than half of the countries are above India in:", "इनमें आधे से ज़्यादा देश भारत से ऊपर हैं:")}</b> ${list(low)}</p>` : ""}
      <p class="muted">${pick("Press a measure to see all the countries in order.", "सभी देशों का क्रम देखने के लिए माप को दबाएं।")}</p>
      <table role="table"><caption class="sr-only">${pick("India in the world", "दुनिया में भारत")}</caption><thead role="rowgroup"><tr role="row">${heads.map((h) => `<th role="columnheader" scope="col">${h}</th>`).join("")}</tr></thead>
      <tbody role="rowgroup">${all.map(row).join("")}</tbody></table>${foot()}`;
  }

  function listHtml(m) {
    const max = m.list[0].value, bar = (v) => `<span class="t"><i style="width:${((v / max) * 100).toFixed(1)}%"></i></span>`;
    const row = (x) => `<li class="ms-row iw-row${x === m.india ? " on" : ""}"${x === m.india ? ' aria-current="true"' : ""}><span class="n">${x.n}</span><span class="s">${esc(x.row.name)}</span><b>${textOf(m, x.value)}</b>${bar(x.value)}</li>`;
    const at = m.list.findIndex((x) => x.value < m.mean);
    const mean = `<li class="ms-mean"><span class="n"></span><span class="s">${pick("Average of the countries", "देशों का औसत")}</span><b>${textOf(m, m.mean)}</b>${bar(m.mean)}</li>`;
    return `<p><button type="button" class="btn" data-back>‹ ${pick("All measures", "सभी माप")}</button></p>
      <h3 tabindex="-1">${esc(m.name)} <small>${m.year}</small></h3>
      <p class="ms-say"><b>${pick("India", "भारत")}: ${place(m)}</b> · ${textOf(m, m.india.value)} · ${beside(m)}</p><p class="muted">${esc(m.about)}</p>
      <ol class="ms-list">${m.list.slice(0, at).map(row).join("")}${mean}${m.list.slice(at).map(row).join("")}</ol>
      ${m.none.length ? `<p class="muted">${pick(`No figure for ${m.year}:`, `${m.year} का आंकड़ा नहीं:`)} ${m.none.map((r) => esc(r.name)).join(", ")}</p>` : ""}${foot()}`;
  }

  /** Show the table, or the list of one measure with India in sight. */
  function go(to) {
    if (!key && to) top = body.scrollTop; // where the table stood, for the way back
    const m = all?.find((x) => x.key === to);
    key = all && !m ? null : to;
    body.innerHTML = !all ? `<p class="muted">${pick("Loading the figures…", "आंकड़े लोड हो रहे हैं…")}</p>` : m ? listHtml(m) : tableHtml();
    const row = m && body.querySelector(".on");
    body.scrollTop = !m ? top : row.offsetTop + row.offsetHeight > body.clientHeight ? row.offsetTop - body.clientHeight / 2 : 0;
    app.hash.update();
  }
  async function open(to = null, { focus = true } = {}) {
    opened();
    if (!isOpen) {
      const from = document.activeElement;
      restore = from && from !== document.body && from.getClientRects().length ? from : document.getElementById("btn-explore");
    }
    isOpen = true;
    app.clearSelection();
    el.hidden = false;
    document.body.classList.add("ms-on");
    top = 0;
    go(to);
    if (focus || document.activeElement === document.body) el.focus({ preventScroll: true });
    if (all) return;
    const file = await app.loadData("india_world");
    if (file) [all, vintage] = [measures(file), file.vintage];
    if (!isOpen) return;
    if (all) go(key);
    else body.innerHTML = `<p>${pick("The figures could not be loaded.", "आंकड़े लोड नहीं हो सके।")}</p>`;
  }
  function close() {
    if (!isOpen) return;
    isOpen = false;
    const had = el.contains(document.activeElement);
    el.hidden = true;
    document.body.classList.remove("ms-on");
    if (had) refocus(restore);
    app.hash.update();
  }
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button"), d = b?.dataset;
    if (!b) return;
    if ("close" in d) close();
    else if (d.measure) {
      go(d.measure);
      body.querySelector("h3").focus({ preventScroll: true });
    } else if ("back" in d) {
      const from = key;
      go(null);
      body.querySelector(`[data-measure="${from}"]`)?.focus({ preventScroll: true });
    }
  });
  // A letter typed in the panel is not a shortcut of the map; Esc still closes the panel.
  el.addEventListener("keydown", (e) => { if (e.key !== "Escape" && !e.ctrlKey && !e.metaKey && !e.altKey) e.stopPropagation(); });
  app.hash.register("world", {
    get: () => (isOpen ? key || "all" : null),
    set: (v) => {
      if (!v) return close();
      const to = v === "all" ? null : v;
      if (!isOpen) open(to, { focus: false });
      else if (to !== key) go(to);
    },
  });
  return { /** The table, or the list of one measure ("gdp"). */ open: (to) => open(to || null), close, get isOpen() { return isOpen; } };
}
