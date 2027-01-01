// "My India": mark the places you have been to. A button "I have been here" stands on the card of every place, city, district
// and state; the page (Explore > My India, address #mine=1) colours the states, counts them and the cities, and has sets to
// complete. The marks stay in this browser (model.js) and an address never holds them.
import { esc, int } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { refocus } from "../../ui/infoPanel.js";
import { lang, pick, placeName, placeOf } from "../../i18n/index.js";
import { closeButton, frameIndia } from "../explore/touch.js";
import { keepMap } from "../explore/showStep.js";
import { createMarks, reckon, STORE } from "./model.js";
import { buildSets, FILES } from "./sets.js";

const MANY = 45; // a longer list gets a box to filter it
const TICK = `<i class="mi-box" aria-hidden="true">${icon("check", "✓", { size: 12 })}</i>`;
const mobileCard = () => innerWidth <= 1000; // explore.css hides the card of a place behind a panel there

export function setup(app, { opened }) {
  if (!document.getElementById("mine-css")) {
    const l = document.createElement("link");
    l.id = "mine-css";
    l.rel = "stylesheet";
    l.href = new URL("../../../css/myindia.css", import.meta.url).href;
    document.head.appendChild(l);
  }
  const { w } = app, raw = w.raw;
  const marks = createMarks(() => globalThis.localStorage);
  const el = document.createElement("section");
  el.className = "panel guide mine";
  el.hidden = true;
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", pick("My India", "मेरा भारत"));
  document.body.appendChild(el);

  let isOpen = false, sets = [], places = new Map(), now = null, before = () => {}, pictureUrl = null, token = 0;
  const reckoned = () => (now ??= reckon(marks.list(), app.data.wonders?.wonders));
  const stateName = (abbr) => placeName(raw.states.find((s) => s.abbr === abbr)?.name || abbr);
  const nameOf = (p) => (lang() === "hi" && p.hi) || placeOf(p.id ?? p.k.slice(p.k.indexOf(":") + 1), p.n);
  const viaText = (via) => `${via.slice(0, 2).map(nameOf).join(", ")}${via.length > 2 ? pick(` and ${via.length - 2} more`, ` और ${via.length - 2}`) : ""}`;

  // --- marking ----------------------------------------------------------------------------------------------------
  function toggle(p) {
    const { own } = reckoned().look(p);
    own.length ? marks.remove(own.map((m) => m.k)) : marks.add(p);
    changed();
    return !own.length;
  }
  function changed() {
    now = null;
    for (const b of document.querySelectorAll(".mi-been")) b.sync?.();
    if (isOpen) update();
    app.requestDraw();
  }
  window.addEventListener("storage", (e) => { if (e.key === STORE || e.key == null) { marks.reload(); changed(); } });

  /** The button of a card, with a line under it when other marks count for the place already. */
  function beenButton(p, cls) {
    const box = document.createElement("span");
    box.className = `mi-been ${cls}`;
    box.innerHTML = `<button type="button" class="btn sc-btn">${TICK}<span>${pick("I have been here", "यहां हो आए")}</span></button><small class="muted" hidden></small>`;
    const b = box.firstChild, small = box.lastChild;
    box.sync = () => {
      const { own, via } = reckoned().look(p);
      b.setAttribute("aria-pressed", String(own.length > 0));
      small.hidden = own.length > 0 || !via.length;
      small.textContent = small.hidden ? "" : pick(`Counted already: ${viaText(via)}`, `पहले से गिना गया: ${viaText(via)}`);
    };
    b.onclick = () => {
      const on = toggle(p), r = reckoned();
      if (on) app.ui.toast(!marks.kept ? pick("Marked for this visit only: this browser keeps nothing.", "केवल इस बार के लिए: यह ब्राउज़र कुछ सहेजता नहीं।")
        : pick(`Marked. ${int(r.states.size)} of ${raw.states.length} states so far: see My India in Explore.`, `दर्ज हुआ। अब तक ${raw.states.length} में से ${int(r.states.size)} राज्य: एक्सप्लोर में मेरा भारत देखें।`));
    };
    box.sync();
    return box;
  }

  const abbrAt = (x, y, district) => {
    const code = district != null && raw.counties[district]?.state, o = raw.owner[w.grid.cellAt(x, y)];
    return raw.states.find((s) => s.code === code)?.abbr ?? raw.states[o]?.abbr;
  };
  /** What the open card of a place is, as a mark; null for a circuit, which is a set of places. */
  function ofCard({ layer, item, info, name }) {
    if (layer === "circuits") return null;
    const d = item.data || item, ring = info.ring;
    // A river, a range or a region of many states colours none of them.
    const wide = ["river", "canal"].includes(item.kind) || layer === "ranges" || (ring && info.district == null && (ring.line || ring.r > 6));
    return { k: `${layer}:${info.id}`, n: d.name || name, ...(!wide && { s: abbrAt(info.x, info.y, info.district), x: info.x, y: info.y }), w: layer === "heritage" && d.whs ? 1 : undefined };
  }
  const onCard = () => {
    const c = app.siteCard?.current, p = c && ofCard(c), row = document.querySelector("#site-card .sc-row:not(.sc-main)");
    if (p && row && !row.querySelector(".mi-been")) row.prepend(beenButton(p, "mi-site"));
  };
  app.on("site", () => { onCard(); });
  const ofCity = (c) => ({ k: `city:${c.id}`, n: c.name, s: c.states?.[0], x: c.x, y: c.y });
  const ofState = (i) => ({ k: `state:${raw.states[i].abbr}`, n: raw.states[i].name, s: raw.states[i].abbr });
  const onPanel = (p) => {
    const panel = app.panels.element, head = panel && !panel.hidden && panel.querySelector(".cp-head");
    if (head && !head.querySelector(".mi-been")) head.append(beenButton(p, "mi-head"));
  };
  const { city, state, district } = app.panels;
  app.panels.city = (c, ctx) => { const r = city(c, ctx); if (app.panels.element?.dataset.kind === "city") onPanel(ofCity(c)); return r; };
  app.panels.state = (i, ctx) => { const r = state(i, ctx); onPanel(ofState(i)); return r; };
  app.panels.district = (d, ctx) => { const r = district(d, ctx); onPanel({ k: `district:${d.code}`, n: d.name, s: raw.states[ctx.stateIdx]?.abbr }); return r; };
  app.on("cityview", ({ city: c, head }) => { head?.append(beenButton(ofCity(c), "mi-head")); });
  // A link opened a card before this file was here.
  const open0 = app.state, k0 = open0.selectedDistrict;
  onCard();
  if (open0.selectedCity) {
    onPanel(ofCity(open0.selectedCity));
    const head = document.querySelector(".cv-head");
    if (head && !head.querySelector(".mi-been")) head.append(beenButton(ofCity(open0.selectedCity), "mi-head"));
  } else if (k0 != null) onPanel({ k: `district:${raw.counties[k0].code}`, n: raw.counties[k0].name, s: raw.states[open0.selectedState]?.abbr });
  else if (open0.selectedState != null) onPanel(ofState(open0.selectedState));

  // --- the map while the page is open: the states in colour, the others dark, a dot at each place ------------------------
  let paths = null;
  /** One Path2D for each state's hexes. */
  const statePaths = () => {
    if (paths) return paths;
    const g = w.grid;
    paths = raw.states.map(() => new Path2D());
    raw.owner.forEach((o, i) => {
      if (o < 0) return;
      g.corners.forEach(([x, y], k) => paths[o][k ? "lineTo" : "moveTo"](g.cx(i) + x * 1.02, g.cy(i) + y * 1.02)); // a little over, so no seam shows
      paths[o].closePath();
    });
    return paths;
  };
  app.registerStaticLayer({
    id: "mine", z: 46, snapshot: false, visible: () => isOpen, sig: () => [...reckoned().states.keys()].sort().join(""),
    draw(ctx) {
      statePaths().forEach((p, i) => {
        const on = reckoned().states.has(raw.states[i].abbr);
        ctx.fillStyle = on ? `rgba(${w.stateColor[i].map((v) => v | 0).join(",")},.82)` : "rgba(20,28,38,.62)";
        ctx.fill(p);
      });
    },
  });
  app.registerOverlay({
    id: "mine-dots", z: 58, space: "screen",
    draw(ctx, cam) {
      if (!isOpen) return;
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#2a1a06";
      ctx.fillStyle = "#ffcf4d";
      for (const m of marks.list()) {
        if (m.x == null) continue;
        const [x, y] = cam.toScreen(m.x, m.y);
        if (x < -9 || y < -9 || x > cam.w + 9 || y > cam.h + 9) continue;
        ctx.beginPath();
        ctx.arc(x, y, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    },
  });

  // --- the page ----------------------------------------------------------------------------------------------------
  const head = closeButton(["Close", "बंद करें"]);
  const subOf = (p) => (p.sub || (p.s && !p.k.startsWith("state:") ? [p.s] : [])).map(stateName).join(", ");
  function row(p) {
    places.set(p.k, p);
    return `<li data-row="${esc(p.k)}"><button type="button" class="mi-tick" aria-pressed="false">${TICK}<span><b>${esc(nameOf(p))}</b><small>${esc(subOf(p))}</small></span></button><button type="button" class="icon-btn mi-go" title="${pick("Show on the map", "नक्शे पर देखें")}" aria-label="${esc(pick(`Show ${nameOf(p)} on the map`, `${nameOf(p)} नक्शे पर देखें`))}">${icon("search", "›", { size: 14 })}</button></li>`;
  }
  const setHtml = (s) => `<details class="mi-set" data-set="${s.id}"><summary><b>${esc(s.name)}</b><span class="mi-n"></span><i class="mi-bar"><i></i></i></summary><div class="mi-list"></div></details>`;
  /** The list of a set is written when it is opened. */
  function fillSet(d) {
    const s = sets.find((x) => x.id === d.dataset.set), box = d.querySelector(".mi-list");
    if (!s?.items || box.firstChild) return;
    box.innerHTML = `${s.note ? `<p class="muted">${esc(s.note)}</p>` : ""}${s.items.length > MANY ? `<input type="search" class="mi-find" placeholder="${pick("Find in this list", "इस सूची में खोजें")}" aria-label="${pick("Find in this list", "इस सूची में खोजें")}">` : ""}<ul>${s.items.map(row).join("")}</ul>`;
    tick(box);
  }
  function tick(root) {
    const r = reckoned();
    for (const li of root.querySelectorAll("[data-row]")) {
      const { own, via } = r.look(places.get(li.dataset.row)), b = li.firstChild, small = b.querySelector("small"), p = places.get(li.dataset.row);
      b.setAttribute("aria-pressed", String(own.length > 0));
      li.classList.toggle("via", !own.length && via.length > 0);
      small.textContent = !own.length && via.length ? pick(`Counted: ${viaText(via)}`, `गिना गया: ${viaText(via)}`) : subOf(p);
    }
  }
  const tally = (s) => (s.items ? [reckoned().count(s.items), s.items.length] : null);
  function update() {
    const r = reckoned(), list = marks.list(), byId = (id) => tally(sets.find((s) => s.id === id));
    const big = (n, of, text) => `<div><b>${int(n)}</b>${of ? `<small>/ ${int(of)}</small>` : ""}<span>${text}</span></div>`;
    el.querySelector(".mi-top").innerHTML = big(...byId("states"), pick("states and UTs", "राज्य और यूटी")) + big(...byId("cities"), pick("cities", "शहर")) + big(list.length, 0, pick(list.length === 1 ? "mark" : "marks", "निशान"));
    el.querySelector(".mi-start").hidden = list.length > 0;
    for (const d of el.querySelectorAll("[data-set]")) {
      const t = tally(sets.find((s) => s.id === d.dataset.set));
      d.querySelector(".mi-n").textContent = t ? `${int(t[0])} / ${int(t[1])}` : "…";
      d.querySelector(".mi-bar i").style.width = t && t[1] ? `${(100 * t[0]) / t[1]}%` : 0;
      d.classList.toggle("full", Boolean(t && t[1] && t[0] === t[1]));
    }
    tick(el);
    const all = el.querySelector(".mi-all");
    all.hidden = !list.length;
    all.querySelector(".mi-n").textContent = int(list.length);
    all.querySelector("ul").innerHTML = [...list].reverse().map((m) => `<li><span><b>${esc(nameOf(places.get(m.k) || m))}</b><small>${esc(m.s && !m.k.startsWith("state:") ? stateName(m.s) : "")}</small></span><button type="button" class="icon-btn mi-off" data-off="${esc(m.k)}" aria-label="${esc(pick(`Take ${m.n} off`, `${nameOf(m)} हटाएं`))}">${icon("close", "✕", { size: 11 })}</button></li>`).join("");
    el.querySelector(".mi-do").hidden = !list.length;
    el.querySelector(".mi-sure").hidden = true;
    el.querySelector(".mi-note").textContent = marks.kept
      ? pick("Your marks are kept in this browser only and are never sent anywhere. Clearing the browser's data deletes them.", "आपके निशान केवल इसी ब्राउज़र में रहते हैं और कहीं भेजे नहीं जाते। ब्राउज़र का डेटा मिटाने पर ये भी मिट जाते हैं।")
      : pick("This browser does not let the page keep anything: your marks will be gone when you leave.", "यह ब्राउज़र कुछ सहेजने नहीं देता: पेज छोड़ते ही निशान मिट जाएंगे।");
  }
  function render() {
    places = new Map();
    el.innerHTML = `${head}<h2 tabindex="-1">${pick("My India", "मेरा भारत")}</h2><div class="mi-top"></div>
      <p class="mi-start">${pick("Press “I have been here” on the card of any place, or tick the places in these lists. The map fills with colour as you go.", "किसी भी जगह के कार्ड पर “यहां हो आए” दबाएं, या इन सूचियों में जगहें चुनें। नक्शे में रंग भरते जाएंगे।")}</p>
      <div class="sc-row mi-do"><button type="button" class="btn st-main" data-picture>${icon("share", "•", { size: 14 })}${pick("Make a picture", "तस्वीर बनाएं")}</button></div>
      <div class="mi-pic" hidden></div>
      ${sets.map(setHtml).join("")}
      <details class="mi-set mi-all"><summary><b>${pick("Everything you marked", "आपके सारे निशान")}</b><span class="mi-n"></span></summary><div class="mi-list"><ul></ul>
        <div class="sc-row"><button type="button" class="btn sc-btn" data-forget>${pick("Forget everything", "सब मिटाएं")}</button></div>
        <div class="sc-row mi-sure" hidden><span>${pick("Delete all your marks?", "सारे निशान मिटाएं?")}</span><button type="button" class="btn sc-btn" data-yes>${pick("Yes, delete", "हां, मिटाएं")}</button><button type="button" class="btn sc-btn" data-no>${pick("Keep them", "रहने दें")}</button></div></div></details>
      <p class="muted mi-note"></p>`;
    for (const d of el.querySelectorAll("[data-set]")) d.addEventListener("toggle", () => { if (d.open) fillSet(d); });
    update();
  }
  /** Go to a place of a list, and open its card. */
  function go(p) {
    if (mobileCard()) close();
    const [layer, id] = p.go || [p.k.slice(0, p.k.indexOf(":")), p.k.slice(p.k.indexOf(":") + 1)];
    if (layer === "city") app.selectCity(id, { fly: true });
    else if (layer === "state") app.selectState(id, { fly: true });
    else app.openSite(layer, id, { fly: true, focus: true });
  }
  async function picture() {
    const box = el.querySelector(".mi-pic");
    box.hidden = false;
    box.innerHTML = `<p role="status">${pick("Drawing the picture…", "तस्वीर बन रही है…")}</p>`;
    try {
      const [m, outlines] = await Promise.all([import("./picture.js"), app.loadData("outlines")]);
      if (!outlines) throw new Error("no outlines.json");
      const { url, blob, name } = await m.makePicture({ w, outlines, states: new Set(reckoned().states.keys()), dots: marks.list(), rows: sets.map((s) => [s.name, ...(tally(s) || [null, null])]) });
      if (!isOpen || !box.isConnected) return URL.revokeObjectURL(url);
      dropPicture();
      pictureUrl = url;
      const file = new File([blob], name, { type: "image/png" }), can = navigator.canShare?.({ files: [file] });
      box.innerHTML = `<img src="${url}" alt="${esc(pick("Your picture: the map of India with your states in colour, and your counts", "आपकी तस्वीर: भारत का नक्शा, आपके राज्य रंगीन, और आपकी गिनती"))}">
        <div class="sc-row"><a class="btn sc-btn" href="${url}" download="${name}">${pick("Save the picture", "तस्वीर सहेजें")}</a>${can ? `<button type="button" class="btn sc-btn" data-send>${pick("Share", "साझा करें")}</button>` : ""}<button type="button" class="btn sc-btn" data-unpic>${pick("Close", "बंद करें")}</button></div>`;
      const send = box.querySelector("[data-send]");
      if (send) send.onclick = () => navigator.share({ files: [file], title: pick("My India", "मेरा भारत") }).catch((err) => { if (err.name !== "AbortError") app.ui.toast(pick("Sharing did not work here. Save the picture instead.", "यहां साझा नहीं हो सका। तस्वीर सहेज लें।")); });
      box.scrollIntoView({ block: "nearest" });
    } catch (err) {
      console.warn(err);
      box.innerHTML = `<p role="status">${pick("The picture could not be made. Try again.", "तस्वीर नहीं बन सकी। फिर कोशिश करें।")}</p>`;
    }
  }
  const dropPicture = () => { if (pictureUrl) URL.revokeObjectURL(pictureUrl); pictureUrl = null; };

  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset, p = places.get(b.closest("[data-row]")?.dataset.row);
    if ("close" in d) close();
    else if (b.classList.contains("mi-tick")) toggle(p);
    else if (b.classList.contains("mi-go")) go(p);
    else if (d.off) { marks.remove([d.off]); changed(); el.querySelector(".mi-all summary").focus(); }
    else if ("picture" in d) picture();
    else if ("unpic" in d) { dropPicture(); const box = el.querySelector(".mi-pic"); box.hidden = true; box.innerHTML = ""; el.querySelector("[data-picture]").focus(); }
    else if ("forget" in d) { el.querySelector(".mi-sure").hidden = false; el.querySelector("[data-no]").focus(); }
    else if ("no" in d) { el.querySelector(".mi-sure").hidden = true; el.querySelector("[data-forget]").focus(); }
    else if ("yes" in d) { marks.clear(); changed(); el.querySelector("h2").focus(); }
  });
  el.addEventListener("input", (e) => {
    if (!e.target.matches(".mi-find")) return;
    const q = e.target.value.trim().toLowerCase();
    for (const li of e.target.parentElement.querySelectorAll("[data-row]")) {
      const p = places.get(li.dataset.row);
      li.hidden = Boolean(q) && !`${p.n} ${nameOf(p)} ${subOf(p)}`.toLowerCase().includes(q);
    }
  });

  async function open() {
    if (isOpen) return;
    opened();
    isOpen = true;
    const t = ++token;
    app.setMode(null);
    app.clearSelection();
    app.siteCard?.close();
    before = keepMap(app);
    app.setLens(null, { remember: false });
    app.ui.setMapLayers([]); // the colours and the dots are what is looked at; closing gives the rest back
    app.setShowResources(false);
    app.state.lessonNames = app.isMobile(); // on a phone the plates of the cities would cover the states
    await app.loadData("wonders"); // on its way since the first frame
    if (t !== token) return;
    now = null;
    sets = buildSets(app.data, raw.projection);
    render();
    el.hidden = false;
    document.body.classList.add("guide-on", "mine-on");
    el.querySelector("h2").focus({ preventScroll: true });
    frameIndia(app, el);
    app.hash.update();
    app.requestDraw();
    await Promise.all(FILES.map((f) => app.loadData(f)));
    if (t !== token) return;
    sets = buildSets(app.data, raw.projection);
    for (const d of el.querySelectorAll("[data-set][open]")) fillSet(d);
    update();
  }
  function close() {
    if (!isOpen) return;
    isOpen = false;
    token++;
    dropPicture();
    app.state.lessonNames = false;
    if (el.contains(document.activeElement)) refocus(document.getElementById("btn-explore"));
    el.hidden = true;
    document.body.classList.remove("guide-on", "mine-on");
    before();
    app.hash.update();
    app.requestDraw();
  }
  app.hash.register("mine", {
    get: () => (isOpen ? "1" : null),
    set: (v) => { if (!v) close(); else app.extensions ? open() : app.on("extensions", () => { open(); }); },
  });
  return { open, close, marks, get isOpen() { return isOpen; } };
}
