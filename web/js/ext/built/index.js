// "Cities growing since 1975": the ground under buildings in steps of five years, for all India on the map (a panel where the legend of a lens stands)
// and for a city as a picture of its own, in which each spot has the colour of the years it was built over in. Both play by a button.
// Address: #growing=india,1990, #growing=07-500100000 (a city of cities.json). The words and the sums are in model.js.
// For other features: app.explore.grow.open(city id).
import { esc } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { LABEL_FONT } from "../../world.js";
import { drawn, pick, placeName } from "../../i18n/index.js";
import { emblem, saveFile, siteLabel } from "../../app/share.js";
import { DIM, frame, GOLD, ground, linesOf, rule, SANS, SERIF, SHAPES, write as put } from "../picture/shapes.js";
import { frameIndia } from "../explore/touch.js";
import { barKm, builtLens, COLORS, formatView, grown, km2, listOf, paintSteps, parseView, SINCE, spreadMost, timesText } from "./model.js";

const STEP_MS = 900; // how long each step stays while it plays
const TITLE = pick("Cities growing since 1975", "1975 से बढ़ते शहर");

export function setup(app, { opened }) {
  const { state, w } = app;
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = new URL("../../../css/built.css", import.meta.url).href;
  document.head.appendChild(css);

  let doc = null, list = null;
  let on = false; // while it is open or on its way
  let view = null; // {place: city id or null, step}, once the figures are here
  let from = null; // the city whose card opened this
  let lens = null, had = null, root = null, box = null, timer = 0;
  const last = () => doc.years.length - 1;

  /** asked: a city id, null for India, or {address} */
  async function show(asked) {
    on = true;
    const d = await app.loadData("built_up");
    if (!on || view) return; // closed while it loaded, or shown by a second call
    if (!d || !app.data.cities) { on = false; return void app.ui.toast?.(pick("The figures of built-up ground did not load", "निर्मित ज़मीन के आंकड़े नहीं आ पाए")); }
    doc = d;
    list ||= listOf(doc, app.data.cities);
    const to = asked?.address !== undefined ? parseView(asked.address, doc) : { place: doc.cities[asked] ? asked : null, step: last() };
    if (!to) {
      on = false;
      app.ui.toast?.(pick("This link names nothing that can be shown here", "इस लिंक में ऐसा कुछ नहीं जो यहां दिखाया जा सके"));
      return void app.hash.update();
    }
    go(to);
    if (!to.place && !app.hash.value("at")) frameIndia(app, document.getElementById("legend"));
  }
  function go(to) {
    const moved = !view || view.place !== to.place;
    if (moved) stop();
    view = { place: to.place, step: to.step };
    if (view.place) city(moved); else { box?.close(); india(); }
    app.hash.update();
    if (moved && view.place && !to.dated && !matchMedia("(prefers-reduced-motion: reduce)").matches) play();
  }
  const step = (k) => go({ ...view, step: k });

  // ---- playing ----
  function stop() { clearInterval(timer); timer = 0; said(); }
  function play() {
    if (timer) return stop();
    if (view.step === last()) step(0);
    timer = setInterval(() => { step(view.step + 1); if (view.step >= last()) stop(); }, STEP_MS);
    said();
  }
  function said() {
    const says = timer ? pick("Stop", "रोकें") : pick("Play from 1975 to 2020", "1975 से 2020 तक चलाएं");
    for (const b of document.querySelectorAll("[data-built-play]")) {
      b.innerHTML = `${icon(timer ? "pause" : "play", timer ? "❚❚" : "▶", { size: 14 })}`;
      b.title = says;
      b.setAttribute("aria-label", says);
    }
  }

  // ---- the ten bars: how much stood in each year, and the key to the colours ----
  const bars = () => `<div class="bu-row"><button type="button" class="btn bu-play" data-built-play></button>
    <div class="bu-bars" role="group" aria-label="${pick("Year", "साल")}">${doc.years.map((y, i) => `<button type="button" data-step="${i}"><i></i><span>${y}</span></button>`).join("")}</div></div>`;
  function setBars(el, series) {
    for (const b of el.querySelectorAll("[data-step]")) {
      const i = +b.dataset.step;
      b.setAttribute("aria-pressed", String(i === view.step));
      b.setAttribute("aria-label", `${doc.years[i]}: ${km2(series[i])}`);
      b.title = km2(series[i]);
      b.classList.toggle("later", i > view.step);
      b.firstChild.style.height = `${Math.max(2, (series[i] / series.at(-1)) * 44)}px`;
      if (el !== root) b.firstChild.style.background = COLORS[i]; // the map has its own colours
    }
  }
  function pressed(e) {
    const b = e.target.closest("button");
    if (!b) return null;
    if ("builtPlay" in b.dataset) play();
    else if (b.dataset.step) { stop(); step(+b.dataset.step); }
    else if (b.dataset.city) go({ place: b.dataset.city, step: last() });
    return b;
  }
  const choose = (el) => `<select ${el} aria-label="${pick("Choose a city", "शहर चुनें")}"><option value="">${pick("Choose a city…", "शहर चुनें…")}</option>${list.map(([id, name]) => `<option value="${esc(id)}">${esc(name)}</option>`).join("")}</select>`;
  const how = () => `<details><summary>${pick("How it is worked out", "यह कैसे निकाला गया")}</summary>
    <p>${pick("Satellites saw the ground around 1975, 1990, 2000, 2014 and 2018. The years between, and 2020, were worked out from these, not seen. The pictures of 1975 are the coarsest, so small places can be missing in them, and then a city seems to have grown more than it did. Those of 2018 are the sharpest, which may be a part of the last step.",
    "उपग्रहों ने ज़मीन को 1975, 1990, 2000, 2014 और 2018 के आसपास देखा। बीच के साल और 2020 इनसे निकाले गए हैं, देखे नहीं गए। 1975 की तस्वीरें सबसे मोटी हैं, इसलिए उनमें छोटी बस्तियां छूट सकती हैं, और तब शहर असल से ज़्यादा बढ़ा हुआ लगता है। 2018 की तस्वीरें सबसे साफ़ हैं, जो आख़िरी बढ़त का एक कारण हो सकता है।")}</p>
    <p>${pick("“Under buildings” is the ground the walls stand around, without roads, yards and parks. The data takes it that ground once built over stays so, so what was torn down is not seen.",
    "“इमारतों के नीचे” वह ज़मीन है जो दीवारों से घिरी है; सड़कें, आंगन और बाग़ इसमें नहीं। आंकड़े मानते हैं कि एक बार बनी ज़मीन बनी रहती है, इसलिए जो गिराया गया वह नहीं दिखता।")}</p>
    <p>${pick(`In a city's picture a spot of about 93 m has a colour once a tenth of it is under buildings. The figure is for all the ground in the dashed circle, with the towns and villages in it. The circle is wider for cities with more people.`,
    `शहर के चित्र में लगभग 93 मी का टुकड़ा तब रंगता है जब उसका दसवां हिस्सा इमारतों के नीचे हो। आंकड़ा टूटी रेखा वाले घेरे की सारी ज़मीन का है, उसके क़स्बों और गांवों समेत। ज़्यादा लोगों वाले शहरों का घेरा बड़ा है।`)}</p>
    <p data-en>${pick("Data:", "आंकड़े:")} <a href="https://registry.opendata.aws/ghs-built-s/" target="_blank" rel="noopener">GHS-BUILT-S R2023A, European Commission, JRC</a> (CC BY 4.0)</p></details>`;

  // ---- all India, on the map ----
  function india() {
    if (!lens) {
      if (app.explore?.split.isOpen) app.explore.split.close();
      had = state.lens?.pair ? null : state.lens;
    }
    lens = Object.assign(builtLens(doc, view.step, w.raw), { legend, picks: true });
    app.setLens(lens, { remember: false });
  }
  function legend(el) {
    if (!root) {
      root = document.createElement("div");
      root.className = "bu";
      root.dataset.en = ""; // in both languages already
      root.innerHTML = `<div class="lg-head"><span class="lg-ic">${icon("l-developed", "🏙️", { size: 18 })}</span><span class="title">${TITLE}</span>
          <button type="button" class="icon-btn" data-close aria-label="${pick("Close, back to the map of before", "बंद करें, पहले वाले नक्शे पर लौटें")}">${icon("close", "✕", { size: 11 })}</button></div>
        <p class="bu-says" aria-live="polite"></p>${bars()}
        <div class="bu-key"><span>≤ 0.1%</span><i aria-hidden="true"></i><span>≥ 10%</span></div><p class="bu-unit"></p>
        ${choose("data-pick")}<p class="bu-hint">${pick("Or press a city on the map to see it grow.", "या नक्शे पर किसी शहर को दबाएं और उसे बढ़ते देखें।")}</p>
        <h4>${pick(`Large cities that spread most, ${SINCE} to 2020`, `सबसे ज़्यादा फैले बड़े शहर, ${SINCE} से 2020`)}</h4>
        <div class="bu-most">${spreadMost(doc, app.data.cities).map(([c, x]) => `<button type="button" class="chip" data-city="${esc(c.id)}">${esc(placeName(c.name))} <b>${timesText(x)}</b></button>`).join("")}</div>${how()}`;
      root.addEventListener("click", (e) => {
        const b = pressed(e);
        if (b && "close" in b.dataset) { close(); document.getElementById("map")?.focus({ preventScroll: true }); }
      });
      root.querySelector("select").addEventListener("change", (e) => { if (e.target.value) go({ place: e.target.value, step: last() }); e.target.value = ""; });
      root.querySelector(".bu-key i").style.background = `linear-gradient(90deg, ${lens.ramp.join(",")})`;
      root.querySelector(".bu-unit").textContent = lens.unit;
    }
    if (root.parentElement !== el) { el.replaceChildren(root); said(); }
    const s = Math.min(view.place ? last() : view.step, last());
    root.querySelector(".bu-says").innerHTML = `<b>${doc.years[s]}</b> ${esc(pick("India:", "भारत:"))} ${esc(grown(doc.india_km2, s, doc.years))}.`;
    if (!view.place) setBars(root, doc.india_km2);
  }

  // ---- a city, as a picture ----
  function city(moved) {
    if (!box) box = makeBox();
    if (moved) box.load(view.place);
    box.paint();
  }
  function makeBox() {
    const el = document.createElement("section"), back = document.activeElement;
    el.className = "panel bu-city";
    el.dataset.en = "";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.innerHTML = `<header class="p3-head"><div><h2></h2><div class="muted">${TITLE}</div></div>${choose("data-pick")}
        <button type="button" class="icon-btn" data-close aria-label="${pick("Close", "बंद करें")}">${icon("close", "✕", { size: 12 })}</button></header>
      <div class="bu-stage"><canvas role="img"></canvas><b class="bu-year" aria-hidden="true"></b><span class="bu-wait muted"></span></div>
      ${bars()}<p class="bu-says" aria-live="polite"></p>
      <div class="bu-foot"><button type="button" class="chip" data-save>${icon("share", "↓", { size: 13 })} ${pick("Save a picture", "चित्र सहेजें")}</button> <button type="button" class="chip" data-india>${pick("All India on the map", "नक्शे पर पूरा भारत")}</button></div>${how()}`;
    document.body.appendChild(el);
    const canvas = el.querySelector("canvas"), ctx = canvas.getContext("2d"), wait = el.querySelector(".bu-wait"), stage = el.querySelector(".bu-stage");
    let grey = null, sheet = null, id = null;
    const ends = () => { el.remove(); box = null; ro.disconnect(); document.removeEventListener("keydown", key, true); };
    const key = (e) => { // Escape closes this, and not the card behind it
      if (e.key !== "Escape" || document.getElementById("picture")) return; // "Make a picture" stands over it
      e.preventDefault();
      e.stopPropagation();
      leave();
    };
    /** Back to India, when that was open before; else to the map. */
    const leave = () => {
      if (from) { // opened on a city's card: back to it
        const c = from;
        close();
        if (state.selectedCity !== c) app.selectCity(c, { fly: false });
        return void (document.querySelector("#city-panel .bu-open") || back)?.focus?.({ preventScroll: true });
      }
      if (lens) go({ place: null, step: last() }); else close();
      back?.isConnected && back.focus?.({ preventScroll: true });
    };
    document.addEventListener("keydown", key, true);
    el.addEventListener("click", (e) => {
      const b = pressed(e);
      if (b && "close" in b.dataset) leave();
      else if (b && "save" in b.dataset) save();
      else if (b && "india" in b.dataset) go({ place: null, step: last() });
    });
    el.querySelector("select").addEventListener("change", (e) => e.target.value && go({ place: e.target.value, step: last() }));
    el.querySelector("[data-close]").focus({ preventScroll: true });

    function load(to) {
      id = to;
      grey = sheet = null;
      const name = placeName(app.data.cities.find((c) => c.id === id).name), { km } = doc.cities[id];
      el.querySelector("h2").textContent = name;
      el.setAttribute("aria-label", `${name}: ${TITLE}`);
      canvas.setAttribute("aria-label", pick(`The built-up ground within ${km} km of ${name}, coloured by when it was built over`, `${name} के ${km} किमी के भीतर की निर्मित ज़मीन, किस रंग में कब बनी`));
      el.querySelector("select").value = id;
      wait.textContent = pick("Loading the picture…", "चित्र आ रहा है…");
      const img = new Image();
      img.onload = () => {
        if (id !== to || !el.isConnected) return;
        sheet = document.createElement("canvas");
        sheet.width = img.naturalWidth;
        sheet.height = img.naturalHeight;
        const c = sheet.getContext("2d", { willReadFrequently: true });
        c.drawImage(img, 0, 0);
        grey = c.getImageData(0, 0, sheet.width, sheet.height);
        wait.textContent = "";
        paint();
      };
      img.onerror = () => { if (id === to) wait.textContent = pick("The picture could not be loaded. Check your connection and try again.", "चित्र नहीं आ सका। इंटरनेट देखकर फिर कोशिश करें।"); };
      img.src = new URL(`../../../data/built/${encodeURIComponent(to)}.png`, import.meta.url).href;
      said();
    }
    function paint() {
      const c = doc.cities[id];
      el.querySelector(".bu-year").textContent = doc.years[view.step];
      el.querySelector(".bu-says").textContent = `${pick(`Within ${c.km} km of the middle:`, `केंद्र से ${c.km} किमी के भीतर:`)} ${grown(c.built_km2, view.step, doc.years)}.`;
      setBars(el, c.built_km2);
      if (!grey) return ctx.clearRect(0, 0, canvas.width, canvas.height);
      const px = sheet.getContext("2d"), image = px.createImageData(sheet.width, sheet.height);
      paintSteps(grey.data, view.step, image.data);
      px.putImageData(image, 0, 0);
      const size = Math.min(stage.clientWidth, stage.clientHeight), k = Math.min(2, devicePixelRatio || 1);
      if (size < 20) return;
      canvas.width = canvas.height = Math.round(size * k);
      canvas.style.width = canvas.style.height = `${size}px`;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      draw(ctx, size);
    }
    /** The picture of the city as it is now, size × size px from the corner of ctx. */
    function draw(ctx, size) {
      const c = doc.cities[id];
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(sheet, 0, 0, size, size); // the picture's pixels are narrower than high, as degrees are
      const mid = size / 2, per = mid / c.km;
      ctx.strokeStyle = "rgba(255,255,255,.5)";
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.arc(mid, mid, mid - 1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = `600 12px ${LABEL_FONT}`;
      ctx.textAlign = "center";
      ctx.lineJoin = "round";
      const write = (text, x, y) => { ctx.lineWidth = 3.5; ctx.strokeStyle = "rgba(8,12,18,.85)"; ctx.strokeText(text, x, y); ctx.fillStyle = "#fff"; ctx.fillText(text, x, y); };
      const taken = []; // the larger cities come first; a name that would lie on another is left out
      for (const [o, dx, dy] of c.near) {
        const text = drawn(placeName(app.data.cities.find((x) => x.id === o).name)), half = ctx.measureText(text).width / 2;
        const x = Math.min(size - half - 4, Math.max(half + 4, mid + dx * per)), y = Math.max(34, mid + dy * per - 6);
        if ((y < 48 && x - half < 110) || (y > size - 30 && x + half > size - 130) || taken.some(([a, b, h]) => Math.abs(a - x) < h + half + 4 && Math.abs(b - y) < 15)) continue;
        taken.push([x, y, half]);
        write(text, x, y);
      }
      const bar = barKm(c.km), long = bar * per;
      ctx.fillStyle = "rgba(8,12,18,.7)";
      ctx.fillRect(size - long - 18, size - 30, long + 12, 24);
      ctx.fillStyle = "#fff";
      ctx.fillRect(size - long - 12, size - 12, long, 2);
      ctx.fillText(pick(`${bar} km`, `${bar} किमी`), size - 12 - long / 2, size - 16);
    }
    /** The open view as a picture to keep, in one of the shapes of ext/picture; null until the city's file is here. */
    function picture(shape = "square") {
      if (!grey) return null;
      const [W, H] = SHAPES[shape] || SHAPES.square, M = 48, wide = W > H, cv = document.createElement("canvas"), g = cv.getContext("2d"), c = doc.cities[id], year = doc.years[view.step];
      cv.width = W; cv.height = H;
      ground(g, 0, 0, W, H);
      const name = placeName(app.data.cities.find((x) => x.id === id).name), head = H > W ? 230 : 128, foot = 96;
      put(g, pick(`${name}: growth to ${year}`, `${name}: ${year} तक का फैलाव`), M, head / 2 + 2, { size: 46, max: W - 2 * M });
      put(g, TITLE, M, head / 2 + 44, { size: 25, font: SANS, color: DIM, max: W - 2 * M });
      rule(g, 0, head - 4, W);
      // The city, and beside it (below it, where the picture is no wider than high) the ten bars with the colours.
      const room = H - head - foot, side = wide ? room - 24 : Math.min(W - 2 * M, room - 245), x = wide ? M : (W - side) / 2, y = head + 12 + (wide ? 0 : Math.max(0, (room - 245 - side) / 2));
      g.save();
      g.translate(x, y);
      g.fillStyle = "#131c27";
      g.fillRect(0, 0, side, side);
      g.beginPath(); g.rect(0, 0, side, side); g.clip();
      g.scale(side / 480, side / 480);
      draw(g, 480);
      g.restore();
      const bx = wide ? x + side + 44 : M, bw = W - M - bx, base = wide ? head + room - 150 : y + side + 118, high = wide ? 300 : 92, each = bw / doc.years.length, most = c.built_km2.at(-1);
      doc.years.forEach((yr, i) => {
        const h = Math.max(3, (c.built_km2[i] / most) * high);
        g.globalAlpha = i > view.step ? 0.3 : 1;
        g.fillStyle = COLORS[i];
        g.fillRect(bx + i * each + 4, base - h, each - 8, h);
        g.globalAlpha = 1;
        put(g, String(yr), bx + (i + 0.5) * each, base + 28, { size: 20, font: SANS, color: i === view.step ? GOLD : DIM, align: "center", max: each });
      });
      const says = `${pick(`Within ${c.km} km of the middle:`, `केंद्र से ${c.km} किमी के भीतर:`)} ${grown(c.built_km2, view.step, doc.years)}.`;
      g.font = `25px ${SANS}`;
      linesOf(g, says, bw).slice(0, 3).forEach((l, i) => put(g, l, bx, base + 64 + i * 32, { size: 25, font: SANS, max: bw }));
      rule(g, 0, H - foot, W);
      emblem(g, M + 20, H - foot + 42, 20);
      put(g, siteLabel(), M + 52, H - foot + 50, { size: 28, weight: "bold", color: GOLD, font: SERIF });
      put(g, `${pick("Data:", "आंकड़े:")} GHS-BUILT-S R2023A, European Commission, JRC (CC BY 4.0)`, M, H - 18, { size: 18, font: SANS, color: DIM, max: W - 2 * M });
      frame(g, W, H);
      return cv;
    }
    function save() {
      picture()?.toBlob((blob) => {
        if (!blob) return app.ui.toast?.(pick("The picture could not be made on this device.", "इस डिवाइस पर चित्र नहीं बन सका।"));
        saveFile(blob, `bharatvarsh-growth-${formatView(view, doc.years).replace(/[^\w-]+/g, "-")}.png`);
        app.ui.toast?.(pick("Picture saved", "चित्र सेव हो गया"));
      }, "image/png");
    }
    const ro = new ResizeObserver(() => { if (view?.place && id) paint(); });
    ro.observe(stage);
    return { load, paint, picture, close: ends };
  }

  function forget() {
    stop();
    box?.close();
    on = false;
    view = lens = had = from = null;
    app.hash.update();
  }
  function close() {
    if (!on) return;
    const was = lens, back = had;
    forget();
    if (was && state.lens === was) app.setLens(back, { remember: false });
  }
  app.on("lens", (l) => { // another lens was chosen, or none
    if (!lens || l === lens) return;
    if (view.place) lens = had = null; else forget();
  });
  app.on("mapclick", (ev) => {
    if (!lens || view.place || !ev.city || !doc.cities[ev.city.id]) return false;
    go({ place: ev.city.id, step: last() });
    return true;
  });
  app.hash.register("growing", {
    oneEntry: true, // what is pressed in it makes no history of its own: Back closes it
    get: () => (view ? formatView(view, doc.years) : on ? app.hash.value("growing") : null), // while the figures load the address stays as it is
    set: (v) => {
      if (!v) return close();
      if (!view) return void show({ address: v });
      const next = parseView(v, doc);
      if (next && formatView(next, doc.years) !== formatView(view, doc.years)) { stop(); go(next); }
    },
  });
  async function open(place = null) {
    opened();
    if (view) return go({ place, step: last() });
    if (!on) await show(place);
    if (!place) root?.querySelector("select")?.focus({ preventScroll: true });
  }

  // ---- the button on a city's card and in the City View ----
  function addButton(head, place) {
    if (!head || head.querySelector(".bu-open")) return;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "cv-open bu-open second";
    b.dataset.en = "";
    b.innerHTML = `<span class="cv-open-ic" aria-hidden="true">${icon("l-developed", "▦", { size: 15 })}</span><span>${pick("Growth since 1975", "1975 से बढ़त")}</span><span class="cv-open-go" aria-hidden="true">›</span>`;
    b.title = pick("Watch the city spread, seen by satellites", "उपग्रहों की नज़र से शहर को फैलते देखें");
    b.onclick = () => { const c = app.data.cities.find((x) => x.id === place); open(place); from = c; };
    const map = head.querySelector(":scope > .cv-open") || head.querySelector(".cm-entry");
    map ? map.after(b) : head.append(b);
  }
  const onCard = (c) => { const card = app.panels.element; if (card && !card.hidden && card.dataset.kind === "city") addButton(card.querySelector(".cp-head"), c.id); };
  const { city: card } = app.panels;
  app.panels.city = (c, ctx) => { const r = card(c, ctx); onCard(c); return r; };
  app.on("cityview", ({ city: c, head }) => addButton(head, c.id));
  if (state.selectedCity) { // a link opened a card before this file was here
    onCard(state.selectedCity);
    addButton(document.querySelector(".cv-head"), state.selectedCity.id);
  }
  return { open, close, get isOpen() { return on; }, /** The open city as a picture (ext/picture), or null. */ picture: (shape) => (view?.place && box?.picture(shape)) || null };
}
