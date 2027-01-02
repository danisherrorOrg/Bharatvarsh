// "Your city in 2050": hot days, warm nights, the mean temperature and rain of every district in the past, now and around 2050, by two ways the
// world's emissions may go, and for a city or district the city that has such a climate today. It stands where the legend of a lens does.
// Address: #future=hot,rise,2050,33-500100000. The words and the sums are in futureModel.js.
import { saveFile } from "../../app/share.js";
import { esc } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { LABEL_FONT } from "../../world.js";
import { drawn, pick, placeName } from "../../i18n/index.js";
import { futureCsv, figure, fit, formatView, futureLens, MEASURES, measureOf, parseView, placesOf, rangeText, START, TIMES, TIME_NAMES, twinOf, WAYS, WAY_NAMES } from "./futureModel.js";

const STEP_MS = 1600; // how long each time stays while it plays
const FIRST = "07-500100000"; // Delhi, when nothing is open on the map
const NO_LINK = pick("This link names nothing that can be shown here", "इस लिंक में ऐसा कुछ नहीं जो यहां दिखाया जा सके");

export function setup(app, { opened }) {
  const { state, w } = app;
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = new URL("../../../css/future.css", import.meta.url).href;
  document.head.appendChild(css);

  let doc = null, places = null;
  let on = false; // while it is open or on its way
  let view = null; // {measure, way, time, place}, once the figures are here
  let last = START;
  let lens = null, had = null, root = null, timer = 0;

  /** asked: a view, or the text of an address */
  async function show(asked) {
    on = true;
    const d = await app.loadData("climate_2050");
    if (!on || lens) return; // closed while it loaded, or shown by a second call
    if (!d || !app.data.cities) { on = false; return void app.ui.toast?.(pick("The climate figures did not load", "जलवायु के आंकड़े नहीं आ पाए")); }
    doc = d;
    places ||= placesOf(doc, app.data.cities, w.raw);
    view = typeof asked === "string" ? parseView(asked, places.known) : fit(asked);
    if (!view) { on = false; app.ui.toast?.(NO_LINK); return void app.hash.update(); }
    view.place ||= start();
    if (app.explore?.split.isOpen) app.explore.split.close();
    had = state.lens?.pair ? null : state.lens;
    paint();
    if (!app.hash.value("at")) look();
  }
  /** The place to begin with: what is open on the map, or Delhi. */
  function start() {
    const open = state.selectedCity?.id || w.raw.counties[state.selectedDistrict]?.code;
    return [open, FIRST, places.list[0][0]].find((id) => id && places.known(id));
  }
  function paint() {
    lens = Object.assign(futureLens(view, doc, w.raw.county), { legend, picks: true });
    app.setLens(lens, { remember: false });
    app.hash.update();
  }
  const change = (part) => { view = fit({ ...view, ...part }); paint(); };
  function stop() {
    if (!timer) return;
    clearInterval(timer);
    timer = 0;
    playing();
  }
  function play() {
    if (timer) return stop();
    const times = TIMES.filter((t) => fit({ ...view, time: t }).time === t);
    change({ time: times[0] });
    timer = setInterval(() => {
      change({ time: times[times.indexOf(view.time) + 1] || "2050" });
      if (view.time === "2050") stop();
    }, STEP_MS);
    playing();
  }
  function playing() {
    const b = root.querySelector("[data-play]"), says = timer ? pick("Stop", "रोकें") : pick("Play from then to 2050", "तब से 2050 तक चलाएं");
    b.innerHTML = icon(timer ? "pause" : "play", timer ? "❚❚" : "▶", { size: 14 });
    b.title = says;
    b.setAttribute("aria-label", says);
  }
  function forget() {
    stop();
    if (view) last = view;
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

  // ---- where a place and its twin are ----
  function spot(p) {
    if (p.city) return [p.city.x, p.city.y];
    const hexes = w.raw.county.flatMap((d, i) => (d === p.district ? [i] : []));
    return hexes.length ? [w.grid.cx, w.grid.cy].map((f) => hexes.reduce((s, i) => s + f(i), 0) / hexes.length) : null;
  }
  const twin = (p) => twinOf(p.figures, view.way, p.name, (i) => placeName(places.cityOf(i).name), doc);
  let marks = []; // [{at: [x, y], name}]: the place, then its twin
  /** Both of them in what the panel leaves free. */
  function look() {
    if (!marks.length) return;
    const xs = marks.map((m) => m.at[0]), ys = marks.map((m) => m.at[1]), air = 260;
    const pad = app.isMobile() ? { padLeft: 8, padRight: 8, padTop: 14, padBottom: document.getElementById("legend").offsetHeight + 14 } : { padLeft: 20, padRight: 20, padTop: 20, padBottom: 20 };
    app.fitBounds(Math.min(...xs) - air, Math.min(...ys) - air, Math.max(...xs) + air, Math.max(...ys) + air, pad);
  }

  // ---- the panel (ui/lenses.js gives it the legend's place) ----
  const seg = (key, ids, names, more = "") => `<div class="fut-seg" role="group">${ids.map((id) => `<button type="button" class="btn" data-${key}="${id}">${esc(names(id))}</button>`).join("")}${more}</div>`;
  function build() {
    root = document.createElement("div");
    root.className = "fut";
    root.innerHTML = `<div class="lg-head"><span class="lg-ic">${icon("l-temperature", "🌡️", { size: 18 })}</span><span class="title">${pick("Your city in 2050", "2050 में आपका शहर")}</span>
        <button type="button" class="icon-btn" data-close aria-label="${pick("Close, back to the map of before", "बंद करें, पहले वाले नक्शे पर लौटें")}">${icon("close", "✕", { size: 11 })}</button></div>
      ${seg("measure", MEASURES.map((m) => m.id), (id) => measureOf(id).name)}
      ${seg("time", TIMES, (t) => TIME_NAMES[t], `<button type="button" class="btn" data-play></button>`)}
      ${seg("way", WAYS, (x) => WAY_NAMES[x])}
      <div class="fut-key"><span></span><i aria-hidden="true"></i><span></span></div><p class="fut-unit"></p>
      <div class="fut-pick"><select aria-label="${pick("Choose a city", "शहर चुनें")}"></select></div>
      <div class="fut-place" aria-live="polite"></div>
      <p class="fut-not fut-heat">${pick("The heat of streets and buildings is not in these figures: in the middle of a big city it is hotter, above all at night.", "सड़कों और इमारतों की गर्मी इन आंकड़ों में नहीं है: बड़े शहर के बीच में, ख़ासकर रात को, इससे ज़्यादा गर्मी होती है।")}</p>
      <p class="fut-not">${pick("Not a forecast: it is what climate models expect. The real figure can fall outside their range.", "यह भविष्यवाणी नहीं है: यह जलवायु मॉडलों का अनुमान है। असली आंकड़ा उनके दायरे से बाहर भी हो सकता है।")}</p>
      <p class="sc-row"><button type="button" class="btn" data-csv>${pick("Download CSV", "CSV डाउनलोड करें")}</button></p>
      <details><summary>${pick("How it is worked out", "यह कैसे निकाला गया")}</summary>
        <p>${pick(`Each figure is a mean of twenty years: 1995–2014, 2020–2039 (now, modelled) and 2040–2059 ("around 2050"). The large figure is the middle one of at least ${doc.models.rise} climate models. One model in ten is under the range below it, and one in ten over it.`,
    `हर आंकड़ा बीस साल का औसत है: 1995–2014, 2020–2039 (अभी, मॉडल से) और 2040–2059 ("2050 के आसपास")। बड़ा आंकड़ा कम से कम ${doc.models.rise} जलवायु मॉडलों के बीच का है। दस में से एक मॉडल नीचे लिखे दायरे से कम और एक उससे ज़्यादा बताता है।`)}</p>
        <p>${pick("The two ways are scenarios of the UN's climate panel. In one (SSP1-2.6) the world cuts its emissions fast, in the other (SSP3-7.0) they keep rising. Around 2050 they are still close to each other; later they part widely.",
    "दोनों राहें संयुक्त राष्ट्र के जलवायु पैनल के परिदृश्य हैं। एक में (एसएसपी 1-2.6) दुनिया उत्सर्जन तेज़ी से घटाती है, दूसरी में (एसएसपी 3-7.0) वह बढ़ता रहता है। 2050 के आसपास दोनों पास-पास हैं, उसके बाद बहुत अलग होती हैं।")}</p>
        <p>${pick("A figure is for a square of about 28 km, and for a district the mean of its squares. By the coast a square takes in the sea, and in the hills higher or lower land, so a city there can have more hot days than it says.",
    "हर आंकड़ा लगभग 28 किमी के चौकोर का है, और ज़िले के लिए उसके चौकोरों का औसत। तट पर चौकोर में समुद्र और पहाड़ों में ऊंची-नीची ज़मीन भी आती है, इसलिए वहां के शहर में गर्म दिन इससे ज़्यादा हो सकते हैं।")}</p>
        <p>${pick(`The twin is the city, at least ${doc.apart_km} km away, whose climate now is nearest to the place's around 2050: by the day and night temperatures and the rain of the four seasons, hot days and warm nights. How much each counts is our own choice. Rain is the least certain: for many places some models expect more of it and others less.`,
    `जुड़वां वह शहर है, कम से कम ${doc.apart_km} किमी दूर, जिसकी आज की जलवायु उस जगह की 2050 की जलवायु के सबसे पास है: चारों ऋतुओं के दिन-रात के तापमान और बारिश, गर्म दिनों और गर्म रातों से। किसका कितना वज़न हो, यह हमने चुना है। बारिश सबसे अनिश्चित है: कई जगहों के लिए कुछ मॉडल ज़्यादा और कुछ कम बताते हैं।`)}</p>
        <p data-en>${pick("Data:", "आंकड़े:")} <a href="https://datacatalog.worldbank.org/search/dataset/0042297" target="_blank" rel="noopener">World Bank, Climate Change Knowledge Portal</a> (CC BY 4.0), <a href="https://doi.org/10.1038/s41597-022-01393-4" target="_blank" rel="noopener">NASA NEX-GDDP-CMIP6</a></p></details>`;
    root.querySelector("select").innerHTML = `<option value="" hidden></option>${places.list.map(([id, name]) => `<option value="${esc(id)}">${esc(name)}</option>`).join("")}`;
    root.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if ("close" in b.dataset) { close(); document.getElementById("map")?.focus({ preventScroll: true }); }
      else if ("play" in b.dataset) play();
      else if ("csv" in b.dataset) { const p = places.get(view.place); saveFile(new Blob([futureCsv(p)], { type: "text/csv;charset=utf-8" }), `bharatvarsh-2050-${view.place}.csv`); }
      else {
        stop();
        change(b.dataset.way ? { way: b.dataset.way, time: "2050" } : b.dataset.time ? { time: b.dataset.time } : { measure: b.dataset.measure });
      }
    });
    root.querySelector("select").addEventListener("change", (e) => { change({ place: e.target.value }); look(); });
    playing();
  }
  function legend(el) {
    if (!root) build();
    if (root.parentElement !== el) el.replaceChildren(root);
    const m = measureOf(view.measure), p = places.get(view.place);
    for (const key of ["measure", "time", "way"]) for (const b of root.querySelectorAll(`[data-${key}]`)) b.setAttribute("aria-pressed", String(b.dataset[key] === view[key]));
    root.querySelector('[data-time="past"]').disabled = view.measure === "rain";
    const key = root.querySelector(".fut-key"), ends = m.domain.map((v) => m.say(Math.round(v / m.per)));
    key.children[0].textContent = m.domain[0] === 0 ? ends[0] : `≤ ${ends[0]}`;
    key.children[1].style.background = `linear-gradient(90deg, ${m.ramp.join(",")})`;
    key.children[2].textContent = `≥ ${ends[1]}`;
    root.querySelector(".fut-unit").textContent = m.unit;
    const select = root.querySelector("select");
    select.options[0].textContent = p.city ? "" : p.full; // a district was pressed on the map
    select.value = p.city ? view.place : "";
    const t = twin(p), cell = (x, time) => {
      const r = figure(p.figures, { measure: x.id, way: view.way, time });
      return `<td${x.id === view.measure && time === view.time ? ' class="on"' : ""}>${r ? `<b>${esc(x.say(r[1]))}</b><small>${esc(rangeText(x, r))}</small>` : `<small>${pick("the rain the others are compared with", "जिस बारिश से तुलना है")}</small>`}</td>`;
    };
    root.querySelector(".fut-place").innerHTML = `<p class="fut-twin">${esc(t.text)}</p><p class="fut-ends">${esc(t.ends)}</p>
      <table><thead><tr><th></th>${TIMES.map((x) => `<th scope="col">${esc(TIME_NAMES[x])}</th>`).join("")}</tr></thead>
      <tbody>${MEASURES.map((x) => `<tr><th scope="row">${esc(x.long)}</th>${TIMES.map((time) => cell(x, time)).join("")}</tr>`).join("")}</tbody></table>`;
    const here = spot(p), there = t.twin == null ? null : places.cityOf(t.twin);
    marks = here ? [{ at: here, name: p.name }] : [];
    if (here && there) marks.push({ at: [there.x, there.y], name: placeName(there.name), rough: t.near === "rough" });
  }

  // ---- on the map: the place, its twin, and a line between them ----
  app.registerOverlay({
    id: "future", z: 110, /* over the plates of the cities */ space: "screen",
    draw(ctx, cam) {
      if (!lens || state.lens !== lens || state.clean || !marks.length) return;
      const at = marks.map((m) => cam.toScreen(...m.at));
      ctx.save();
      ctx.lineCap = ctx.lineJoin = "round";
      if (at[1]) for (const [width, color] of [[5, "rgba(12,16,26,.8)"], [2.4, "#ffcf4d"]]) {
        const [[x0, y0], [x1, y1]] = at;
        ctx.beginPath();
        ctx.setLineDash(marks[1].rough ? [2, 7] : [9, 6]);
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo((x0 + x1) / 2 + (y1 - y0) * 0.18, (y0 + y1) / 2 - (x1 - x0) * 0.18, x1, y1);
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.font = `600 14px ${LABEL_FONT}`;
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      const up = at[1] && at[0][1] > at[1][1] ? [1, -1] : [-1, 1]; // the names stand away from each other
      marks.forEach((m, i) => {
        const [x, y] = at[i], text = drawn(i ? pick(`${m.name} today`, `${m.name}, आज`) : pick(`${m.name} around 2050`, `${m.name}, 2050`));
        const half = ctx.measureText(text).width / 2 + 7, ty = y + up[i] * 25;
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fillStyle = i ? "#14110b" : "#ffcf4d";
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = i ? "#ffcf4d" : "#14110b";
        ctx.stroke();
        ctx.fillStyle = "rgba(20,17,11,.9)";
        ctx.fillRect(x - half, ty - 11, half * 2, 22);
        ctx.fillStyle = "#fff3cf";
        ctx.fillText(text, x, ty + 0.5);
      });
      ctx.restore();
    },
  });
  // A press on the map chooses the place for this panel; the place's own card stays closed.
  app.on("mapclick", (ev) => {
    if (!lens) return false;
    const id = ev.city?.id || w.raw.counties[ev.cell >= 0 && w.raw.owner[ev.cell] >= 0 ? w.raw.county[ev.cell] : -1]?.code;
    if (!id || !places.known(id)) return false;
    change({ place: id });
    return true;
  });
  // Under the pointer: the middle is the lens's own line, and this is the range of the models.
  app.registerCellInfo({
    id: "future",
    tooltip: (cell) => {
      const k = lens ? w.raw.county[cell] : -1, r = k >= 0 && w.raw.owner[cell] >= 0 ? figure(doc.districts[k], view) : null;
      return r ? esc(pick(`The models: ${rangeText(measureOf(view.measure), r)}`, `मॉडल: ${rangeText(measureOf(view.measure), r)}`)) : "";
    },
  });
  app.hash.register("future", {
    oneEntry: true, // what is pressed in the panel makes no history of its own: Back closes it
    get: () => (lens ? formatView(view) : on ? app.hash.value("future") : null), // while the figures load the address stays as it is
    set: (v) => {
      if (!v) return close();
      if (!lens) return void show(v);
      const next = parseView(v, places.known);
      if (!next) app.ui.toast?.(NO_LINK);
      else if (formatView(next) !== formatView(view)) { view = { ...next, place: next.place || view.place }; paint(); }
    },
  });
  return {
    async open() {
      opened();
      if (!on) await show({ ...last, place: state.selectedCity || state.selectedDistrict != null ? null : last.place });
      root?.querySelector("select")?.focus({ preventScroll: true });
    },
    close, get isOpen() { return on; },
  };
}
