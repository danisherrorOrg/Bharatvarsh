// "Age pyramid": how many men and women there are of each age in India, a state or a district, with India's own pyramid drawn over it as a line
// (issue 25). Census of 2011, data/ages.json; the sums are in pyramidModel.js.   #ages=IN, ages=KL, ages=32-…
import { esc, int, pct } from "../../format.js";
import { refocus } from "../../ui/infoPanel.js";
import { lang, pick, placeName } from "../../i18n/index.js";
import { pyramids, reach } from "./pyramidModel.js";
import { closeButton } from "./touch.js";

const W = 460, ROW = 19, TOP = 24, MID = 46; // the drawing: width, height of an age group, room for the names, width of the column of ages
const TITLE = pick("Age pyramid", "आयु पिरामिड");

export function setup(app, { opened }) {
  const { state, w } = app;
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = new URL("../../../css/pyramid.css", import.meta.url).href;
  document.head.append(css);

  const el = document.createElement("section");
  el.className = "panel ms-panel ap-panel"; // css/mystate.css comes with myState.js
  el.hidden = true;
  el.tabIndex = -1;
  el.dataset.en = ""; // every text here is written in the language of the page
  el.lang = lang();
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", TITLE);
  el.innerHTML = `${closeButton(["Close", "बंद करें"], "ms-close")}<h2>${TITLE}</h2>
    <div class="ap-pick"><select data-ap="state" aria-label="${pick("India or a state", "भारत या राज्य")}"></select><select data-ap="district" aria-label="${pick("District", "ज़िला")}"></select></div>
    <div class="ms-body" tabindex="0" role="region" aria-label="${pick("The pyramid", "पिरामिड")}"></div>`;
  document.body.append(el);
  const body = el.querySelector(".ms-body"), [stateBox, districtBox] = el.querySelectorAll("select");
  const collator = new Intl.Collator(lang());
  let isOpen = false, doc = null, all = null, id = "IN", restore = null;

  const stateName = (abbr) => placeName(w.raw.states.find((s) => s.abbr === abbr)?.name || abbr);
  const nameOf = (p) => (p.kind === "india" ? pick("India", "भारत") : p.kind === "state" ? stateName(p.id) : placeName(p.name));
  const old = (p) => p.parents.map((c) => placeName(app.data.counties.census_2011_names[c])).join(pick(" and ", " और "));

  function chart(p, india) {
    const n = p.men.length, half = (W - MID) / 2, end = reach(p, india), x = (v) => (v / end) * half, H = TOP + n * ROW + 20;
    const y = (i) => TOP + (n - 1 - i) * ROW, left = half, right = half + MID;
    const outline = (from, sign, base) => Array.from({ length: n }, (_, k) => n - 1 - k).map((i) => { const at = (base + sign * x(india.share[from + i])).toFixed(1); return `${at},${y(i)} ${at},${y(i) + ROW}`; }).join(" ");
    const ticks = Array.from({ length: Math.round(end * 100) }, (_, i) => (i + 1) / 100).filter((v) => end <= 0.06 || Math.round(v * 100) % 2 === 0);
    return `<svg class="ap-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(says(p))}">
      <text class="ap-side" x="${left - 4}" y="14" text-anchor="end">${pick("Men", "पुरुष")}</text><text class="ap-side" x="${right + 4}" y="14">${pick("Women", "महिलाएं")}</text>
      ${ticks.flatMap((v) => [left - x(v), right + x(v)]).map((at) => `<line class="grid" x1="${at.toFixed(1)}" x2="${at.toFixed(1)}" y1="${TOP}" y2="${TOP + n * ROW}"/>`).join("")}
      ${doc.groups.map((g, i) => `<g data-i="${i}"><rect class="hit" x="0" y="${y(i)}" width="${W}" height="${ROW}"/>
        <rect class="men" x="${(left - x(p.share[i])).toFixed(1)}" y="${y(i) + 1}" width="${x(p.share[i]).toFixed(1)}" height="${ROW - 2}"/><rect class="women" x="${right}" y="${y(i) + 1}" width="${x(p.share[n + i]).toFixed(1)}" height="${ROW - 2}"/>
        <text x="${W / 2}" y="${y(i) + ROW / 2 + 4}" text-anchor="middle">${g}</text></g>`).join("")}
      ${p === india ? "" : `<polyline class="india" points="${outline(0, -1, left)}"/><polyline class="india" points="${outline(n, 1, right)}"/>`}
      ${ticks.flatMap((v) => [[left - x(v), v], [right + x(v), v]]).filter(([at]) => at > 8 && at < W - 8).map(([at, v]) => `<text x="${at.toFixed(1)}" y="${H - 5}" text-anchor="middle">${Math.round(v * 100)}%</text>`).join("")}</svg>`;
  }
  /** The pyramid in words. */
  const says = (p) => `${pick(`Half of the people of ${nameOf(p)} were under ${Math.round(p.median)} in 2011.`, `2011 में ${nameOf(p)} के आधे लोग ${Math.round(p.median)} साल से छोटे थे।`)} ${{
    narrow: pick("There were fewer children under 5 than of 10 to 14: fewer were being born than before.", "5 साल से छोटे बच्चे 10 से 14 वालों से कम थे: पहले से कम बच्चे पैदा हो रहे थे।"),
    wide: pick("There were more children under 5 than of 10 to 14: more were being born than before.", "5 साल से छोटे बच्चे 10 से 14 वालों से ज़्यादा थे: पहले से ज़्यादा बच्चे पैदा हो रहे थे।"),
    even: pick("There were about as many children under 5 as of 10 to 14: births were steady.", "5 साल से छोटे और 10 से 14 साल के बच्चे लगभग बराबर थे: जन्म लगभग एक जैसे थे।"),
  }[p.foot]}`;
  const hint = () => pick("Point at a bar, or press it, to read its figures.", "आंकड़े पढ़ने के लिए किसी पट्टी पर जाएं या उसे दबाएं।");

  function read(i) {
    const p = all.get(id), n = p.men.length, india = all.get("IN");
    for (const g of body.querySelectorAll("g[data-i]")) g.classList.toggle("on", +g.dataset.i === i);
    const line = (who, k) => `${who} ${int((k < n ? p.men : p.women)[i])} (${pct(p.share[k])}${id === "IN" ? "" : pick(`, India ${pct(india.share[k])}`, `, भारत ${pct(india.share[k])}`)})`;
    body.querySelector(".ap-read").innerHTML = `<b>${pick(`Age ${doc.groups[i]}`, `उम्र ${doc.groups[i]}`)}</b>: ${line(pick("men", "पुरुष"), i)}, ${line(pick("women", "महिलाएं"), n + i)}`;
  }
  function paint() {
    const p = all.get(id), india = all.get("IN"), here = p.kind === "district" ? p.state : id, n = p.men.length;
    stateBox.innerHTML = `<option value="IN">${pick("India", "भारत")}</option>${w.raw.states.map((s) => s.abbr).sort((a, b) => collator.compare(stateName(a), stateName(b))).map((a) => `<option value="${a}">${esc(stateName(a))}</option>`).join("")}`;
    stateBox.value = here;
    const list = districts().filter((d) => d.state === here && all.known(d.code)).sort((a, b) => collator.compare(placeName(a.name), placeName(b.name)));
    districtBox.innerHTML = `<option value="">${here === "IN" ? pick("Choose a state first", "पहले राज्य चुनें") : pick("The whole state", "पूरा राज्य")}</option>${list.map((d) => `<option value="${d.code}">${esc(placeName(d.name))}</option>`).join("")}`;
    districtBox.value = p.kind === "district" ? id : "";
    districtBox.disabled = here === "IN";
    const part = (v, name, of) => `<div><b>${v}</b><small>${name}${id === "IN" ? "" : pick(`<br>India ${of}`, `<br>भारत ${of}`)}</small></div>`, year = (v) => pick(`${v.toFixed(0)} years`, `${v.toFixed(0)} साल`);
    body.innerHTML = `<p class="ap-say">${esc(says(p))}</p>
      ${p.kind === "district" && !p.whole ? `<p class="muted">≈ ${esc(pick(`${nameOf(p)} was made or changed after 2011. This is the pyramid of ${old(p)}, as it was then.`, `${nameOf(p)} 2011 के बाद बना या बदला। यह उस समय के ${old(p)} का पिरामिड है।`))}</p>` : ""}
      <div class="ap-parts">${part(pct(p.young, 0), pick("under 15", "15 से कम"), pct(india.young, 0))}${part(pct(p.middle, 0), pick("15 to 59", "15 से 59"), pct(india.middle, 0))}${part(pct(p.old, 0), pick("60 and over", "60 और अधिक"), pct(india.old, 0))}${part(year(p.median), pick("middle age", "बीच की उम्र"), year(india.median))}</div>
      ${chart(p, india)}
      <p class="ap-read">${hint()}</p>
      ${id === "IN" ? "" : `<p class="muted"><i class="ap-key" aria-hidden="true"></i>${pick("The line is India's pyramid.", "यह रेखा भारत का पिरामिड है।")}</p>`}
      <p class="muted">${pick("Each bar is a share of all the people of the place. Many people gave an age that ends in 0 or 5, so some bars stand out. People whose age is not known are left out. These are the people of 2011, 15 years younger than they are now.",
    "हर पट्टी उस जगह के सभी लोगों का हिस्सा है। कई लोगों ने 0 या 5 पर ख़त्म होने वाली उम्र बताई, इसलिए कुछ पट्टियां बड़ी हैं। जिनकी उम्र पता नहीं, वे शामिल नहीं। ये 2011 के लोग हैं, आज से लगभग 15 साल छोटे।")}</p>
      <details><summary>${pick("The figures as a table", "आंकड़े तालिका में")}</summary><table><thead><tr>${[pick("Age", "उम्र"), pick("Men", "पुरुष"), pick("Women", "महिलाएं")].map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead>
        <tbody>${doc.groups.map((g, i) => `<tr><th scope="row">${g}</th><td>${int(p.men[i])} <small>${pct(p.share[i])}</small></td><td>${int(p.women[i])} <small>${pct(p.share[n + i])}</small></td></tr>`).join("")}</tbody></table></details>
      <p class="muted ms-src"><b>${pick("Source", "स्रोत")}:</b> ${pick("Census of India 2011, table C-14, from a", "भारत की जनगणना 2011, तालिका C-14,")} <a href="https://github.com/mihirs16/Census-of-India-2011-Dataset" target="_blank" rel="noopener">${pick("copy on GitHub", "GitHub पर रखी प्रति से")}</a></p>`;
    body.scrollTop = 0;
  }
  const districts = () => { const { columns, rows } = app.data.counties; return (districts.list ??= rows.map((r) => Object.fromEntries(["code", "name", "state", "census_2011", "method"].map((k) => [k, r[columns.indexOf(k)]])))); };

  /** to: "IN", a state's letters, a district's code, or nothing: the place that is open on the map. */
  async function open(to = null, { focus = true } = {}) {
    const k = state.selectedDistrict, own = k != null ? w.raw.counties[k].code : w.raw.states[state.selectedState]?.abbr; // before the card closes
    opened();
    if (!isOpen) {
      const from = document.activeElement;
      restore = from && from !== document.body && from.getClientRects().length ? from : document.getElementById("btn-explore");
    }
    isOpen = true;
    id = to || own || id;
    app.clearSelection();
    el.hidden = false;
    document.body.classList.add("ap-on");
    if (!all) body.innerHTML = `<p class="muted">${pick("Loading the figures…", "आंकड़े लोड हो रहे हैं…")}</p>`;
    app.hash.update();
    if (focus || document.activeElement === document.body) el.focus({ preventScroll: true });
    const [file] = await Promise.all([app.loadData("ages"), app.loadCounties()]);
    if (!isOpen) return;
    if (!file || !app.data.counties) return void (body.innerHTML = `<p>${pick("The figures could not be loaded.", "आंकड़े लोड नहीं हो सके।")}</p>`);
    doc = file;
    all ??= pyramids(doc, districts());
    go(id);
  }
  function go(to) {
    if (!all.known(to)) { app.ui.toast?.(pick("There are no figures of 2011 for this place", "इस जगह के 2011 के आंकड़े नहीं हैं")); to = "IN"; }
    id = to;
    paint();
    app.hash.update();
  }
  function close() {
    if (!isOpen) return;
    isOpen = false;
    const had = el.contains(document.activeElement);
    el.hidden = true;
    document.body.classList.remove("ap-on");
    if (had) refocus(restore);
    app.hash.update();
  }
  el.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) close(); });
  stateBox.addEventListener("change", () => all && go(stateBox.value));
  districtBox.addEventListener("change", () => all && go(districtBox.value || stateBox.value));
  for (const type of ["pointerover", "click"]) body.addEventListener(type, (e) => { const g = e.target.closest("g[data-i]"); if (g) read(+g.dataset.i); });
  // A letter typed in the panel is not a shortcut of the map; Esc still closes the panel.
  el.addEventListener("keydown", (e) => { if (e.key !== "Escape" && !e.ctrlKey && !e.metaKey && !e.altKey) e.stopPropagation(); });
  app.hash.register("ages", {
    get: () => (isOpen ? id : null),
    set: (v) => {
      if (!v) return close();
      if (!isOpen) open(v, { focus: false });
      else if (v !== id && all) go(v);
    },
  });
  return { open: (to) => open(typeof to === "string" ? to : null), close, get isOpen() { return isOpen; } };
}
