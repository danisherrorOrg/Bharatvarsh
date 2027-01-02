// "People since 1901": people per km² of every district in the twelve censuses from 1901 to 2011, played or by a slider, with the count of India,
// a state or a district beside it. It stands where the legend of a lens does; the same bars are on the cards of states and districts (card()).
// Address: #people=1951, #people=1951,RJ. The sums and the words are in peopleModel.js.
import { esc } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { pick, placeName } from "../../i18n/index.js";
import { changeText, countText, extremesText, formatView, formerText, noteText, parseView, peopleLens, seriesOf, sinceText } from "./peopleModel.js";

const STEP_MS = 1300; // how long a census stays while they play
const NO_LINK = pick("This link names nothing that can be shown here", "इस लिंक में ऐसा कुछ नहीं जो यहां दिखाया जा सके");
const TITLE = pick("People since 1901", "1901 से अब तक लोग");

export function setup(app, { opened }) {
  const { state, w } = app;
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = new URL("../../../css/people.css", import.meta.url).href;
  document.head.appendChild(css);
  const still = matchMedia("(prefers-reduced-motion: reduce)");

  let doc = null;
  let on = false; // while it is open or on its way
  let view = null; // {year, place}, once the figures are here
  let lens = null, had = null, root = null, timer = 0;
  const lenses = new Map(); // year → its lens
  const names2011 = () => app.data.counties?.census_2011_names || null;
  const series = (place) => seriesOf(doc, w.raw, place, names2011());
  const load = async () => (doc ||= await app.loadData("people_1901").catch(() => null));

  /** asked: a view, or the text of an address */
  async function show(asked, run = false) {
    on = true;
    await Promise.all([load(), app.loadData("counties").catch(() => null)]); // the counties: the names of 2011
    if (!on || lens) return; // closed while it loaded, or shown by a second call
    if (!doc || !app.data.counties) { on = false; return void app.ui.toast?.(pick("The census figures did not load", "जनगणना के आंकड़े नहीं आ पाए")); }
    view = typeof asked === "string" ? parseView(asked, doc, w.raw) : asked;
    if (!view || !series(view.place)) { on = false; view = null; app.ui.toast?.(NO_LINK); return void app.hash.update(); }
    if (app.explore?.split.isOpen) app.explore.split.close();
    had = state.lens?.pair ? null : state.lens;
    paint();
    if (run && !still.matches) play();
  }
  function paint() {
    const y = view.year;
    if (!lenses.has(y)) lenses.set(y, Object.assign(peopleLens(y, doc, app.lensById.get("density"), w.raw.county, app.data.counties), { legend }));
    lens = lenses.get(y);
    if (state.lens === lens) legend(root.parentElement); // another place, the same map
    else app.setLens(lens, { remember: false });
    app.hash.update();
  }
  const change = (part) => { view = { ...view, ...part }; paint(); };
  const index = () => doc.years.indexOf(view.year);
  const go = (i) => { stop(); if (doc.years[i]) change({ year: doc.years[i] }); };
  function stop() {
    if (!timer) return;
    clearInterval(timer);
    timer = 0;
    if (root) playing();
  }
  function play() {
    if (timer) return stop();
    if (index() === doc.years.length - 1) change({ year: doc.years[0] });
    timer = setInterval(() => {
      change({ year: doc.years[index() + 1] });
      if (index() === doc.years.length - 1) stop();
    }, STEP_MS);
    playing();
  }
  function playing() {
    root.querySelector("[data-play]").innerHTML = `${icon(timer ? "pause" : "play", timer ? "❚❚" : "▶", { size: 12 })}${timer ? pick("Pause", "रोकें") : pick("Play", "चलाएं")}`;
  }
  function forget() {
    stop();
    on = false;
    view = lens = had = null;
    app.hash.update();
  }
  function close() {
    if (!on) return;
    const was = lens, back = had;
    forget();
    if (was && state.lens === was) app.setLens(back, { remember: false });
  }
  app.on("lens", (l) => { if (lens && l !== lens) forget(); }); // another lens was chosen, or none
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });

  // ---- the bars, here and on the cards ----
  const bars = (s, at = -1) => {
    const top = Math.max(...s.people.filter((p) => p != null));
    return s.people.map((p, i) => `<i data-i="${i}" class="${[i === at && "on", p == null && "none", s.estimated.includes(i) && "about"].filter(Boolean).join(" ")}" title="${esc(`${doc.years[i]}: ${countText(s, i)}`)}"><b style="height:${p == null ? 0 : Math.max(2, (p / top) * 100).toFixed(1)}%"></b></i>`).join("");
  };

  // ---- the panel (ui/lenses.js gives it the legend's place) ----
  function build() {
    root = document.createElement("div");
    root.className = "ppl";
    const btn = (attrs, text) => `<button type="button" class="btn" ${attrs}>${text}</button>`;
    root.innerHTML = `<div class="lg-head"><span class="lg-ic">${icon("l-people", "👥", { size: 18 })}</span><span class="title">${TITLE}</span>
        <button type="button" class="icon-btn" data-close aria-label="${pick("Close, back to the map of before", "बंद करें, पहले वाले नक्शे पर लौटें")}">${icon("close", "✕", { size: 11 })}</button></div>
      <p class="ppl-now"><b class="ppl-year"></b> <span class="ppl-count"></span><small></small></p>
      <div class="ppl-bars" aria-hidden="true"></div>
      <input type="range" min="0" max="${doc.years.length - 1}" step="1" aria-label="${pick("Census", "जनगणना")}">
      <div class="ppl-nav">${btn(`data-go="-1" aria-label="${pick("The census before", "पिछली जनगणना")}"`, "‹")}${btn("data-play", "")}${btn(`data-go="1" aria-label="${pick("The next census", "अगली जनगणना")}"`, "›")}
        <select aria-label="${pick("Whose people", "कहां के लोग")}"></select></div>
      <div class="ppl-key"><span></span><i></i><span></span><em>${pick("people / km²", "लोग / वर्ग किमी")}</em></div>
      <p class="ppl-note"></p><p class="ppl-most"></p>
      <p class="ppl-tip">${pick("Press the map to see one district.", "किसी ज़िले के लिए नक्शे पर दबाएं।")}</p>
      <details><summary>${pick("Where the figures come from", "आंकड़े कहां से हैं")}</summary>
        <p>${pick("The Census of India worked the older counts out again on the borders of 2011, so each district and state is the same land in every year. Counts since 2011 are not in it: the next census is due in 2027.",
    "भारत की जनगणना ने पुरानी गिनती को 2011 की सीमाओं पर फिर से निकाला है, इसलिए हर ज़िला और राज्य हर साल वही इलाक़ा है। 2011 के बाद की गिनती इसमें नहीं है: अगली जनगणना 2027 में होनी है।")}</p>
        <p>${pick("≈ and paler bars: in some early censuses 48 districts, among them those of Delhi, Manipur, Mizoram and Sikkim, have no count of their own, nor have Assam's in 1981. We shared out what their state's count leaves, as the people were spread in the next census. Grey on the map: no count at all.",
    "≈ और हल्के स्तंभ: कुछ शुरुआती जनगणनाओं में 48 ज़िलों की, जिनमें दिल्ली, मणिपुर, मिज़ोरम और सिक्किम के ज़िले हैं, अलग गिनती नहीं है, और 1981 में असम के ज़िलों की भी नहीं। राज्य की गिनती में जो बचता है उसे हमने अगली जनगणना के अनुपात में बांटा है। नक्शे पर स्लेटी: कोई गिनती नहीं।")}</p>
        <p>${pick("Inside a district the map spreads the people as in 2011. A district made since 2011 is taken to have grown like the one it was part of.", "ज़िले के भीतर नक्शा लोगों को 2011 की तरह फैलाता है। 2011 के बाद बने ज़िले को उसके पुराने ज़िले जितना ही बढ़ा माना गया है।")}</p>
        <p data-en>${pick("Data:", "आंकड़े:")} <a href="https://censusindia.gov.in/nada/index.php/catalog/43333" target="_blank" rel="noopener">Census of India, table A-2</a>, ${pick("from the copy of", "इस परियोजना की प्रति से:")} <a href="https://github.com/0xanto/india-civ" target="_blank" rel="noopener">India Civ</a></p></details>`;
    root.addEventListener("click", (e) => {
      const b = e.target.closest("button"), bar = e.target.closest("[data-i]");
      if (bar) return go(+bar.dataset.i);
      if (!b) return;
      if ("close" in b.dataset) { close(); document.getElementById("map")?.focus({ preventScroll: true }); }
      else if ("play" in b.dataset) play();
      else if (b.dataset.go) go(index() + +b.dataset.go);
    });
    root.querySelector("input").addEventListener("input", (e) => go(+e.target.value));
    root.querySelector("select").addEventListener("change", (e) => change({ place: e.target.value || null }));
    const states = Object.keys(doc.states).map((a) => [a, series(a).name]).sort((a, b) => a[1].localeCompare(b[1]));
    root.querySelector("select").innerHTML = `<option value="">${pick("All of India", "पूरा भारत")}</option><option value="-" hidden></option>${states.map(([a, n]) => `<option value="${a}">${esc(n)}</option>`).join("")}`;
    playing();
  }
  function legend(el) {
    if (!root) build();
    if (root.parentElement !== el) el.replaceChildren(root);
    const $ = (q) => root.querySelector(q), i = index(), s = series(view.place);
    $(".ppl-year").textContent = view.year;
    $(".ppl-count").textContent = s.people[i] == null ? countText(s, i) : pick(`${countText(s, i)} people`, `${countText(s, i)} लोग`);
    $(".ppl-now small").textContent = changeText(s, i, doc.years);
    $(".ppl-bars").innerHTML = bars(s, i);
    const range = $("input");
    range.value = i;
    range.setAttribute("aria-valuetext", `${view.year}: ${countText(s, i)}`);
    $('[data-go="-1"]').disabled = !i;
    $('[data-go="1"]').disabled = i === doc.years.length - 1;
    const key = $(".ppl-key");
    key.children[0].textContent = `≤ ${Math.round(lens.domain[0])}`;
    key.children[1].style.background = `linear-gradient(90deg, ${lens.ramp.join(",")})`;
    key.children[2].textContent = `≥ ${lens.domain[1].toLocaleString("en-IN")}`;
    const select = $("select"), district = s.kind === "district";
    select.options[1].textContent = district ? s.name : "";
    select.value = district ? "-" : view.place || "";
    $(".ppl-note").textContent = [noteText(s, i, doc.years, view.place), formerText(s)].filter(Boolean).join(" ");
    $(".ppl-most").textContent = s.kind === "india" ? extremesText(doc, w.raw, i) : "";
  }

  // A press on the map chooses the district for this panel; the place's own card stays closed.
  app.on("mapclick", (ev) => {
    if (!lens || ev.cell < 0 || w.raw.owner[ev.cell] < 0) return false;
    const id = w.raw.counties[w.raw.county[ev.cell]]?.code;
    if (!id || !series(id)) return false;
    change({ place: id });
    return true;
  });
  app.hash.register("people", {
    oneEntry: true, // the years that play make no history of their own: Back closes it
    get: () => (lens ? formatView(view) : on ? app.hash.value("people") : null), // while the figures load the address stays as it is
    set: (v) => {
      if (!v) return close();
      if (!lens) return void show(v);
      const next = parseView(v, doc, w.raw);
      if (!next) app.ui.toast?.(NO_LINK);
      else if (formatView(next) !== formatView(view)) { stop(); view = next; paint(); }
    },
  });
  async function open(place = null) {
    opened();
    if (!on) await show({ year: 1901, place }, true);
    root?.querySelector("[data-play]")?.focus({ preventScroll: true });
  }
  return {
    open, close, get isOpen() { return on; },
    /** The bars of a state ("RJ") or a district (its code) on its own card. */
    async card(el, place) {
      await Promise.all([load(), app.loadData("counties").catch(() => null)]);
      const s = doc && el.isConnected ? series(place) : null;
      if (!s) return void (el.isConnected && el.remove());
      const more = [s.estimated.length && pick("≈ and paler bars: estimates.", "≈ और हल्के स्तंभ: अनुमान।"), formerText(s)].filter(Boolean).join(" ");
      el.innerHTML = `<div class="ppl-bars" aria-hidden="true">${bars(s)}</div><div class="ppl-ends" aria-hidden="true"><span>${doc.years[0]}</span><span>${doc.years.at(-1)}</span></div>
        <p>${esc(sinceText(s, doc.years))}</p>${more ? `<p class="muted">${esc(more)}</p>` : ""}
        <div class="city-list"><button type="button" class="city-row"><span class="cr-name">${pick("Watch it on the map", "नक्शे पर देखें")}</span><span class="cr-go" aria-hidden="true">›</span></button></div>`;
      el.querySelector("button").onclick = () => { app.clearSelection(); open(place); };
    },
  };
}
