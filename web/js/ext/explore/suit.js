// "Where would suit you?": a slider for each thing that may matter, the map in the colours of the match, and the ten districts that match best,
// numbered on the map. It stands where the legend of a lens does. Address: #suit=summer3,rain-2. The sums and the words are in suitModel.js.
import { esc, pct } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { formatLensValue } from "../../ui/lenses.js";
import { pick, placeName } from "../../i18n/index.js";
import { formatWants, GROUPS, LEVELS, MEASURES, parseWants, START, suitLens, suitModel, wishOf } from "./suitModel.js";

const FIGURES = 4; // so many of a district's figures stand in the list; all of them under the pointer
const DRAG_MS = 120; // while a slider moves the map follows at most this often

export function setup(app, { opened }) {
  const { state, w } = app;
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = new URL("../../../css/suit.css", import.meta.url).href;
  document.head.appendChild(css);

  let model = null;
  let wants = null; // what is asked for, while it is on or on its way
  let last = START; // what the next opening starts with
  let lens = null, result = null; // the match as a lens, while it is on
  let had = null; // the lens of before, which closing brings back
  let root = null; // the panel, made once: a slider that is being moved must stay
  let timer = 0;

  async function show(next) {
    const first = !wants;
    wants = { ...next };
    if (!app.data.counties) await app.loadData("counties");
    if (!wants || lens) return; // closed while it loaded, or shown by a second call
    if (!app.data.counties) { wants = null; return void app.ui.toast?.(pick("The districts' figures did not load", "ज़िलों के आंकड़े नहीं आ पाए")); }
    if (app.explore?.split.isOpen) app.explore.split.close();
    model ||= suitModel({ lenses: app.lensById, counties: app.data.counties, world: w.raw, grid: w.grid, cities: app.data.cities });
    if (first) had = state.lens?.pair ? null : state.lens;
    paint();
    // On a phone the panel takes the lower half: the country moves up into what is left, unless a link says where to look.
    if (first && app.isMobile() && !app.hash.value("at")) {
      const on = model.middles.filter(Boolean), xs = on.map((p) => p[0]), ys = on.map((p) => p[1]);
      app.fitBounds(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), { padLeft: 8, padRight: 8, padTop: 14, padBottom: document.getElementById("legend").offsetHeight + 14 });
    }
  }
  /** The match of what is asked for now, on the map and in the panel. */
  function paint() {
    clearTimeout(timer);
    timer = 0;
    result = model.match(wants);
    lens = Object.assign(suitLens(wants, result, app.lensById, w.raw.county), { legend });
    app.setLens(lens, { remember: false });
    app.hash.update();
  }
  function forget() {
    clearTimeout(timer);
    timer = 0;
    if (wants) last = wants;
    wants = lens = result = had = null;
    app.hash.update();
  }
  function close() {
    if (!wants) return;
    const was = lens, back = had;
    forget();
    if (was && state.lens === was) app.setLens(back, { remember: false });
  }
  app.on("lens", (l) => { if (lens && l !== lens) forget(); }); // another lens was chosen, or none

  // ---- the panel (ui/lenses.js gives it the legend's place) ----
  const slider = (m) => `<div class="suit-row" data-m="${m.id}"><span class="suit-name">${m.other ? `<button type="button" data-flip title="${pick("Ask for the opposite", "उल्टा चुनें")}"><span></span> ⇄</button>` : `<span>${esc(m.name)}</span>`}</span>
      <input type="range" min="0" max="3" step="1" data-id="${m.id}"><output></output></div>`;
  function build() {
    const here = MEASURES.filter((m) => model.has(m));
    root = document.createElement("div");
    root.className = "suit";
    root.innerHTML = `<div class="lg-head"><span class="lg-ic">${icon("sliders", "≡", { size: 18 })}</span><span class="title">${pick("Where would suit you?", "आपके लिए कौन सी जगह?")}</span>
        <button type="button" class="icon-btn" data-close aria-label="${pick("Close, back to the map of before", "बंद करें, पहले वाले नक्शे पर लौटें")}">${icon("close", "✕", { size: 11 })}</button></div>
      <div class="suit-key"><span></span><i aria-hidden="true"></i><span></span></div>
      <div class="suit-tabs" role="group"><button type="button" class="btn" data-tab="ask">${pick("What matters", "क्या ज़रूरी है")}</button><button type="button" class="btn" data-tab="top">${pick("Top ten", "दस सबसे अच्छे")}</button></div>
      <div class="suit-ask"><p class="suit-lead">${pick("How much does each matter to you?", "आपके लिए क्या कितना ज़रूरी है?")} <button type="button" data-clear>${pick("Set all to zero", "सब शून्य करें")}</button></p>
        ${GROUPS.map(([id, name]) => `<fieldset><legend>${esc(name)}</legend>${here.filter((m) => m.group === id).map(slider).join("")}</fieldset>`).join("")}</div>
      <div class="suit-top"><h4>${pick("The ten best matches", "दस सबसे अच्छे मेल")}</h4><ol></ol></div>
      <p class="suit-not">${pick("Not advice. Rents, jobs, safety, air and schools are not covered, and some figures are old.", "यह सलाह नहीं है। किराया, नौकरी, सुरक्षा, हवा और स्कूल इसमें नहीं हैं, और कुछ आंकड़े पुराने हैं।")}</p>
      <details><summary>${pick("How it is worked out", "यह कैसे निकाला गया")}</summary>
        <p>${pick("Each district gets points for each thing by its place among all districts: 100 for the best, 0 for the last. The match is the mean of these points, and a thing that matters more weighs more. A missing figure is left out, never counted as zero. Grey: figures are missing for more than a third of what you chose. In districts made after 2011 many census figures are estimates.",
    "हर बात पर ज़िले को सब ज़िलों में उसके स्थान के हिसाब से अंक मिलते हैं: सबसे अच्छे को 100, आख़िरी को 0। मेल इन अंकों का औसत है, और ज़्यादा ज़रूरी बात का वज़न ज़्यादा है। जो आंकड़ा नहीं है वह छोड़ा जाता है, शून्य नहीं गिना जाता। धूसर: आपकी चुनी बातों में से एक तिहाई से ज़्यादा के आंकड़े नहीं हैं। 2011 के बाद बने ज़िलों में जनगणना के कई आंकड़े अनुमान हैं।")}</p>
        <ul>${here.map((m) => `<li><b>${esc(m.name)}</b>: ${esc(m.note)}</li>`).join("")}</ul>
        <p>${pick("Religion, caste and language are left out on purpose.", "धर्म, जाति और भाषा जानबूझकर नहीं रखे गए हैं।")}</p></details>`;
    tab("ask");
    root.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if ("close" in b.dataset) { close(); document.getElementById("map")?.focus({ preventScroll: true }); }
      else if ("clear" in b.dataset) { wants = {}; paint(); }
      else if ("tab" in b.dataset) tab(b.dataset.tab);
      else if ("flip" in b.dataset) { const { m } = b.closest("[data-m]").dataset; flipped.has(m) ? flipped.delete(m) : flipped.add(m); ask(m); paint(); }
      else if (b.dataset.d) app.selectState(w.raw.states.findIndex((s) => s.code === w.raw.counties[+b.dataset.d].state), { district: +b.dataset.d, fly: true });
    });
    root.addEventListener("input", (e) => { if (e.target.dataset.id) { ask(e.target.dataset.id); label(e.target.dataset.id); timer ||= setTimeout(paint, DRAG_MS); } });
  }
  const flipped = new Set(); // the measures that ask for the opposite, also while their slider is at 0
  const row = (id) => root.querySelector(`[data-m="${id}"]`);
  function ask(id) {
    const n = +row(id).querySelector("input").value;
    n ? (wants[id] = flipped.has(id) ? -n : n) : delete wants[id];
  }
  function label(id) {
    const r = row(id), input = r.querySelector("input"), m = MEASURES.find((x) => x.id === id), name = wishOf(m, flipped.has(id) ? -1 : 1), says = LEVELS[input.value];
    if (m.other) r.querySelector("[data-flip] span").textContent = name;
    r.querySelector("output").textContent = says;
    r.classList.toggle("on", +input.value > 0);
    input.setAttribute("aria-label", name);
    input.setAttribute("aria-valuetext", says);
  }
  function tab(id) {
    root.dataset.tab = id;
    for (const b of root.querySelectorAll("[data-tab]")) b.setAttribute("aria-pressed", String(b.dataset.tab === id));
  }

  const stateOf = (k) => placeName(w.raw.states.find((s) => s.code === w.raw.counties[k].state)?.name || "");
  const countText = (k) => pick(`${result.known[k]} of ${result.asked.length} figures`, `${result.asked.length} में से ${result.known[k]} आंकड़े`);
  /** "41 °C in the hot season · 82% can read and write · no figure: Tap water": what matters most first. */
  const why = (k, most = Infinity) => {
    const said = result.asked.map((m) => model.say(m, k)).filter(Boolean).slice(0, most), none = result.asked.filter((m) => model.say(m, k) == null).map((m) => wishOf(m, wants[m.id]));
    return [...said, none.length && pick(`no figure: ${none.join(", ")}`, `आंकड़ा नहीं: ${none.join(", ")}`)].filter(Boolean).join(" · ");
  };
  function legend(el) {
    if (!root) build();
    if (root.parentElement !== el) el.replaceChildren(root);
    for (const m of MEASURES) {
      const r = row(m.id), n = wants[m.id];
      if (!r) continue;
      if (n) n < 0 ? flipped.add(m.id) : flipped.delete(m.id);
      r.querySelector("input").value = Math.abs(n || 0);
      label(m.id);
    }
    const key = root.querySelector(".suit-key"), any = result.top.length > 0;
    key.hidden = !any;
    key.children[0].textContent = pick(`${formatLensValue(lens, lens.domain[0])} match`, `${formatLensValue(lens, lens.domain[0])} मेल`);
    key.children[1].style.background = `linear-gradient(90deg, ${lens.ramp.join(",")})`;
    key.children[2].textContent = formatLensValue(lens, lens.domain[1]);
    root.querySelector(".suit-top ol").innerHTML = any ? result.top.map((k, i) => `<li><button type="button" data-d="${k}"><b class="suit-n">${i + 1}</b><span><span class="suit-place">${esc(placeName(w.raw.counties[k].name))} <small>${esc(stateOf(k))}</small></span>
        <small>${esc(why(k, FIGURES))}</small></span><span class="suit-pct"><b>${pct(result.of[k], 0)}</b><small>${countText(k)}</small></span></button></li>`).join("")
      : `<li class="suit-none">${pick("Move a slider to say what matters to you.", "कोई स्लाइडर खिसकाकर बताएं कि आपके लिए क्या ज़रूरी है।")}</li>`;
  }

  // ---- on the map: the ten, numbered, the best on top ----
  app.registerOverlay({
    id: "suit", z: 110, /* over the plates of the cities */ space: "screen",
    draw(ctx, cam) {
      if (!lens || state.lens !== lens || state.clean) return;
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "bold 13px system-ui, sans-serif";
      for (let i = result.top.length - 1; i >= 0; i--) {
        const [x, y] = cam.toScreen(...model.middles[result.top[i]]);
        ctx.beginPath();
        ctx.arc(x, y, 11, 0, Math.PI * 2);
        ctx.fillStyle = "#14110b";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#ffcf4d";
        ctx.stroke();
        ctx.fillStyle = "#fff3cf";
        ctx.fillText(String(i + 1), x, y + 0.5);
      }
      ctx.restore();
    },
  });
  // Under the pointer: the match is the lens's own line, and this is what it is made of.
  app.registerCellInfo({
    id: "suit",
    tooltip: (cell) => {
      const k = lens ? w.raw.county[cell] : -1;
      return k >= 0 && w.raw.owner[cell] >= 0 && result.known[k] ? `${countText(k)}<br>${esc(why(k)).replaceAll(" · ", "<br>")}` : "";
    },
  });
  app.hash.register("suit", {
    oneEntry: true, // the sliders make no history of their own: Back closes the panel
    // While the figures load the lens of before is still on: the address stays as it is, or it would name both and take two entries.
    get: () => (lens ? formatWants(wants) : wants && app.hash.value("suit")),
    set: (v) => {
      if (!v) return close();
      const next = parseWants(v);
      if (!next) { close(); app.ui.toast?.(pick("This link names nothing that can be chosen here", "इस लिंक में ऐसा कुछ नहीं जो यहां चुना जा सके")); }
      else if (!lens) return void show(next); // show() is async: nothing to wait for here
      else if (formatWants(next) !== formatWants(wants)) { wants = next; paint(); }
    },
  });
  return {
    async open() {
      opened();
      if (!wants) await show(last);
      root?.querySelector("input")?.focus({ preventScroll: true });
    },
    close, get isOpen() { return Boolean(wants); },
  };
}
