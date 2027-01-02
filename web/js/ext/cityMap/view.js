// The screen of the illustrated city maps (index.js opens it): the picture to move and zoom, its numbered places and what they are.
//
// The whole picture is drawn once and kept. While the reader moves, that copy is shown; closer than its own sharpness, the part on
// the screen is drawn again as soon as the hand rests. Nothing is drawn while nothing changes.
import { lang, pick, placeName } from "../../i18n/index.js";
import { aliasOf, hindiAliasOf } from "../../app/aliases.js";
import { esc } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { cityFigures } from "./about.js";
import { cityOf, findCities, KIND_NAMES } from "./content.js";
import { makePoster } from "./poster.js";
import { styleOf } from "./regions.js";
import { createScene, TILT } from "./scene.js";

const FINEST = 3.4; // px to the metre: the closest look
const REST_MS = 140;
const nameOf = (x) => pick(x.en, x.hi || x.en);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const files = new Map(); // slug → its scene: the last few, kept while the page is open
let index = null; // the list of the cities, once loaded

async function listOf() {
  if (!index) {
    const r = await fetch(new URL("../../../data/citymaps.json", import.meta.url));
    if (!r.ok) throw new Error(`citymaps.json: ${r.status}`);
    index = (await r.json()).cities;
  }
  return index;
}

async function sceneOf(slug) {
  if (!files.has(slug)) {
    const r = await fetch(new URL(`../../../data/citymaps/${slug}.json`, import.meta.url));
    if (!r.ok) throw new Error(`citymaps/${slug}.json: ${r.status}`);
    const data = await r.json();
    files.set(slug, createScene(data, styleOf(data)));
    if (files.size > 6) files.delete(files.keys().next().value);
  }
  return files.get(slug);
}

/** Where each place's number stands: under its drawing, or on the spot where nothing is drawn. */
export function spotsOf(scene) {
  return scene.data.places.map((place) => {
    const [x, y] = scene.project(place.x, place.y);
    return { place, x, y: y + place.size * (0.14 * TILT + 0.1), top: y - place.size * 0.6 };
  });
}

export function createView(app, { onClose, onChange }) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches, opener = document.activeElement;
  const state = { slug: null, place: null };
  const at = { x: 0, y: 0, s: 1 }; // the middle of the free part of the screen, in metres of the picture; px to the metre
  let scene = null, spots = [], whole = null, sharp = null, alive = true, turn = 0, raf = 0, flight = null, rest = 0, W = 1, H = 1, dpr = 1, dirty = false;

  // ---------------------------------------------------------------- the page
  const el = document.createElement("section");
  el.id = "citymap";
  el.className = "cm";
  el.dataset.en = ""; // every text here is in both languages already
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-label", pick("Illustrated city maps", "चित्रों वाले शहर के नक्शे"));
  el.innerHTML = `
    <canvas class="cm-map" tabindex="0" role="application" aria-label="${pick("The picture map. Arrow keys move it, plus and minus zoom. The places are buttons and a list.", "चित्रों वाला नक्शा। तीर वाली कुंजियां इसे खिसकाती हैं, + और − से पास-दूर होता है। जगहें बटन और सूची में हैं।")}"></canvas>
    <div class="cm-pins"></div>
    <header class="cm-head">
      <h2 tabindex="-1">${pick("City maps", "शहरों के नक्शे")}</h2>
      <button type="button" class="cm-pick" aria-expanded="false" aria-controls="cm-picker" title="${pick("Choose another city (/)", "दूसरा शहर चुनें (/)")}"><b>${pick("Choose a city", "शहर चुनें")}</b><i aria-hidden="true">▾</i></button>
      <nav class="cm-cities" aria-label="${pick("Cities whose landmarks are drawn one by one", "शहर जिनकी मशहूर जगहें एक-एक करके बनाई गई हैं")}"></nav>
      <button type="button" class="icon-btn cm-close" aria-label="${pick("Close the city map", "शहर का नक्शा बंद करें")}" title="${pick("Back to the map (Esc)", "नक्शे पर वापस (Esc)")}">${icon("close", "✕", { size: 13 })}</button>
    </header>
    <div id="cm-picker" class="panel" role="group" aria-label="${pick("Choose a city", "शहर चुनें")}" hidden>
      <input type="search" autocomplete="off" spellcheck="false" aria-label="${pick("Find a city or a state", "शहर या राज्य खोजें")}" placeholder="${pick("Find a city or a state", "शहर या राज्य खोजें")}">
      <div class="cm-found"></div>
    </div>
    <aside class="cm-side panel" aria-label="${pick("Places on this map", "इस नक्शे की जगहें")}">
      <button type="button" class="cm-fold" aria-expanded="false" aria-controls="cm-body"><b></b><i aria-hidden="true">▴</i></button>
      <div id="cm-body"><p class="cm-about"></p><h3>${pick("Places", "जगहें")}</h3><ol class="cm-list"></ol>
      <h3>${pick("About the city", "शहर के बारे में")}</h3><p class="cm-fact"></p><ul class="cm-figures"></ul>
      <p class="cm-note"></p></div>
    </aside>
    <article class="cm-card panel" hidden aria-live="polite"></article>
    <div class="cm-tools" role="group" aria-label="${pick("The view", "दृश्य")}">
      <button type="button" data-do="in" aria-label="${pick("Closer", "पास")}" title="${pick("Closer (+)", "पास (+)")}">+</button>
      <button type="button" data-do="out" aria-label="${pick("Farther", "दूर")}" title="${pick("Farther (−)", "दूर (−)")}">−</button>
      <button type="button" data-do="home" aria-label="${pick("The whole map", "पूरा नक्शा")}" title="${pick("The whole map (H)", "पूरा नक्शा (H)")}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button>
      <button type="button" data-do="save" aria-label="${pick("Save as a picture", "तस्वीर सेव करें")}" title="${pick("Save as a picture, with the list of places", "जगहों की सूची के साथ तस्वीर सेव करें")}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg></button>
    </div>
    <p class="cm-wait" role="status"></p>
    <p class="cm-credit">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>, <a href="https://docs.overturemaps.org/attribution/" target="_blank" rel="noopener">Overture Maps Foundation</a> · ${pick("Heights", "ऊंचाई")}: Terrain Tiles · ${pick("Not to scale", "पैमाने पर नहीं")}</p>`;
  const $ = (s) => el.querySelector(s), canvas = $(".cm-map"), ctx = canvas.getContext("2d"), pins = $(".cm-pins"), card = $(".cm-card"), side = $(".cm-side"), wait = $(".cm-wait");
  document.body.append(el);
  document.body.classList.add("cm-on");
  const behind = [...document.body.children].filter((c) => c !== el && c.id !== "toast" && c.id !== "announce" && !c.inert);
  for (const c of behind) c.inert = true;
  $(".cm-head h2").focus({ preventScroll: true });
  const phone = () => matchMedia("(max-width: 700px), (max-width: 1000px) and (orientation: portrait)").matches;
  const say = (text) => { wait.hidden = !text; wait.textContent = text || ""; };

  // ---------------------------------------------------------------- the camera
  /** The part of the screen that no panel covers. */
  function free() {
    const top = $(".cm-head").offsetHeight;
    return phone() ? { l: 0, r: W, t: top, b: covered?.t ?? H - 58 } : { l: side.offsetLeft + side.offsetWidth + 10, r: covered?.l ?? W, t: top, b: H - 22 };
  }
  // The open card takes its part of the screen, as the list does: on a phone the lower one. On a wide screen it
  // is small, and the picture goes on beside it: only where a place cannot be moved from under it in another way is the whole right side kept free. What is in the middle stays where it is.
  let covered = null; // {t} or {l}
  const wide = () => card.offsetLeft - 8 > side.offsetLeft + side.offsetWidth + 260;
  function cover(right = false) {
    const was = corner();
    covered = card.hidden ? null : phone() ? { t: Math.max($(".cm-head").offsetHeight + 120, card.offsetTop - 8) } : right && wide() ? { l: card.offsetLeft - 8 } : null;
    const f = free();
    at.x = was.x0 + (f.l + f.r) / 2 / at.s;
    at.y = was.y0 + (f.t + f.b) / 2 / at.s;
  }
  /** Does the card lie on a place's drawing or on its name? */
  function underCard(s, m, v = at) {
    if (card.hidden) return false;
    const { x0, y0 } = corner(v), x = (s.x - x0) * v.s, y = (s.y - y0) * v.s, half = Math.max((s.place.size * v.s) / 2, m?.w || 40), c = card;
    return x + half > c.offsetLeft - 6 && x - half < c.offsetLeft + c.offsetWidth + 6 && y + 18 > c.offsetTop - 6 && y - (s.y - s.top) * v.s < c.offsetTop + c.offsetHeight + 6;
  }
  const least = () => { const f = free(); return Math.min((f.r - f.l) / scene.W, (f.b - f.t) / scene.height); };
  /** The usual view: the whole picture, or a little closer where that fills the screen; on a tall phone the whole height, on the first place. */
  function home() {
    const f = free(), fills = Math.max((f.r - f.l) / scene.W, (f.b - f.t) / scene.height), s = phone() ? fills : Math.min(fills, least() * 1.14), first = spots[0];
    return { x: phone() ? first.x : scene.W / 2, y: scene.top, s };
  }
  /** Keeps the picture on the screen: as far as it is larger than the free part it can move, else it stays in the middle. */
  function limit(v) {
    const f = free();
    v.s = clamp(v.s, least(), FINEST);
    const hw = (f.r - f.l) / 2 / v.s, hh = (f.b - f.t) / 2 / v.s, mid = scene.top + scene.height / 2;
    v.x = hw * 2 >= scene.W ? scene.W / 2 : clamp(v.x, hw, scene.W - hw);
    v.y = hh * 2 >= scene.height ? mid : clamp(v.y, scene.top + hh, scene.bottom - hh);
    return v;
  }
  const corner = (v = at) => { const f = free(); return { x0: v.x - (f.l + f.r) / 2 / v.s, y0: v.y - (f.t + f.b) / 2 / v.s }; };
  const toMap = (px, py) => { const c = corner(); return [c.x0 + px / at.s, c.y0 + py / at.s]; };
  function zoomAt(px, py, k) {
    const f = free(), [mx, my] = toMap(px, py), s = clamp(at.s * k, least(), FINEST);
    Object.assign(at, limit({ s, x: mx - (px - (f.l + f.r) / 2) / s, y: my - (py - (f.t + f.b) / 2) / s }));
    moved();
  }
  function fly(to, ms = 650) {
    limit(to);
    if (reduce || !ms) { flight = null; Object.assign(at, to); return moved(); }
    flight = { from: { ...at }, to, t0: performance.now(), ms };
    request();
  }

  // ---------------------------------------------------------------- the picture
  const request = () => { if (!raf && alive) raf = requestAnimationFrame(frame); };
  function moved() { dirty = true; clearTimeout(rest); request(); }
  function frame(now) {
    raf = 0;
    if (!scene || !whole) return;
    if (flight) {
      const t = clamp((now - flight.t0) / flight.ms, 0, 1), e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2, a = flight.from, b = flight.to;
      at.s = a.s * (b.s / a.s) ** e; at.x = a.x + (b.x - a.x) * e; at.y = a.y + (b.y - a.y) * e;
      dirty = true;
      if (t < 1) request(); else flight = null;
    }
    if (dirty) { dirty = false; clearTimeout(rest); if (!flight) rest = setTimeout(sharpen, REST_MS); }
    paint();
  }
  function paint() {
    const { x0, y0 } = corner(), k = at.s * dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#17202a"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    const put = (b) => ctx.drawImage(b.c, (b.x0 - x0) * k, (b.y0 - y0) * k, (b.c.width / b.k) * k, (b.c.height / b.k) * k);
    put(whole);
    if (sharp && sharp.k > whole.k) put(sharp);
    placePins(x0, y0);
  }
  function drawn(x0, y0, k, width, height) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(width)); c.height = Math.max(1, Math.round(height));
    scene.draw(c.getContext("2d"), { x0, y0, scale: k, width: c.width, height: c.height });
    return { c, x0, y0, k };
  }
  /** Draws what is on the screen as sharp as the screen can show it, if the kept picture is not. */
  function sharpen() {
    if (!alive || !scene || at.s * dpr <= whole.k * 1.12) return;
    const { x0, y0 } = corner(), k = at.s * dpr, x = Math.max(0, x0), y = Math.max(scene.top, y0);
    sharp = drawn(x, y, k, Math.min(canvas.width, (scene.W - x) * k), Math.min(canvas.height, (scene.bottom - y) * k));
    request();
  }

  // ---------------------------------------------------------------- the numbers on the picture
  let marks = [];
  function makePins() {
    pins.innerHTML = spots.map((s, i) => `<button type="button" class="cm-pin" data-place="${s.place.id}" aria-label="${i + 1}. ${esc(nameOf(s.place))}"><i>${i + 1}</i><span>${esc(nameOf(s.place))}</span></button>`).join("");
    marks = [...pins.children].map((n) => ({ n, w: n.offsetWidth, on: null }));
  }
  function placePins(x0, y0) {
    const taken = [], order = spots.map((s, i) => i).sort((a, b) => (spots[b].place.id === state.place) - (spots[a].place.id === state.place) || a - b);
    const boxes = spots.map((s) => { const x = (s.x - x0) * at.s, y = (s.y - y0) * at.s; return [x - 13, y - 13, x + 13, y + 13]; });
    const hits = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
    const box = { l: card.offsetLeft - 4, r: card.offsetLeft + card.offsetWidth + 4, t: card.offsetTop - 4, b: card.offsetTop + card.offsetHeight + 4 };
    for (const i of order) { // a name shows, to the right or else to the left, where it covers no other name or number
      const m = marks[i], [l, t, r, b] = boxes[i];
      const clear = (box) => box[0] > 0 && box[2] < W && !taken.some((o) => hits(box, o)) && !boxes.some((o, j) => j !== i && hits(box, o));
      const right = [l, t, l + m.w, b], left = [r - m.w, t, r, b], on = clear(right) ? "right" : clear(left) ? "left" : "bare";
      if (on !== "bare") taken.push(on === "left" ? left : right);
      if (m.on !== on) { m.on = on; m.n.classList.toggle("bare", on === "bare"); }
      m.n.classList.toggle("left", on === "left" || (on === "bare" && l + m.w > W && r - m.w > 0)); // also where the map only moved
      m.n.style.transform = m.n.classList.contains("left") ? `translate(${r.toFixed(1)}px, ${t.toFixed(1)}px) translateX(-100%)` : `translate(${l.toFixed(1)}px, ${t.toFixed(1)}px)`;
      // No number or name half under the card.
      const ends = m.n.classList.contains("left") ? [r - m.w, r] : [l, l + (on === "bare" ? 26 : m.w)], behind = !card.hidden && ends[1] > box.l && ends[0] < box.r && b > box.t && t < box.b;
      m.n.style.visibility = behind || l < -m.w || l > W || t < -30 || t > H ? "hidden" : "";
    }
  }

  // ---------------------------------------------------------------- the list and the card
  function fillSide() {
    const d = scene.data, name = nameOf(d), own = index.find((c) => c.slug === d.id)?.own;
    $(".cm-fold b").textContent = `${name}: ${pick(`${spots.length} places`, `${spots.length} जगहें`)}`;
    $(".cm-about").textContent = d.about_en ? pick(d.about_en, d.about_hi) : "";
    $(".cm-fact").innerHTML = d.fact_en ? `${esc(pick(d.fact_en, d.fact_hi))} <a href="${esc(d.source)}" target="_blank" rel="noopener">${pick("Wikipedia", "विकिपीडिया")} ↗</a>` : "";
    $(".cm-figures").innerHTML = cityFigures(app, d).map((t) => `<li>${esc(t)}</li>`).join("");
    $(".cm-note").textContent = `${pick("Streets, water, hills and walls are real. Only some of the houses are drawn, and the places are much larger than they are.", "सड़कें, पानी, पहाड़ियां और दीवारें असली हैं। कुछ ही घर बनाए गए हैं, और जगहें असल से बहुत बड़ी हैं।")} ${own ? "" : pick("In this city each drawing shows what kind of place it is, not what the building itself looks like. The places were chosen by rule from open maps.", "इस शहर में हर चित्र बताता है कि जगह किस तरह की है, यह नहीं कि इमारत असल में कैसी दिखती है। जगहें खुले नक्शों से नियम के अनुसार चुनी गई हैं।")}`;
    $("#cm-body").scrollTop = 0;
    $(".cm-pick b").textContent = name;
    $(".cm-list").innerHTML = spots.map((s, i) => `<li><button type="button" data-place="${s.place.id}"><i aria-hidden="true">${i + 1}</i><span>${esc(nameOf(s.place))}</span></button></li>`).join("");
    el.querySelectorAll("[data-city]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.city === state.slug)));
    $(`.cm-cities [data-city="${state.slug}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  // ---------------------------------------------------------------- choosing a city
  const picker = $("#cm-picker"), field = $("#cm-picker input"), found = $(".cm-found");
  const stateOf = (abbr) => { const name = app.w.raw.states.find((x) => x.abbr === abbr)?.name || abbr; return pick(name, placeName(name)); };
  const words = (c) => `${aliasOf(c.en, stateOf(c.state))} ${hindiAliasOf(c.en)} ${app.cityById?.get(c.city)?.full || ""} ${app.w.raw.states.find((x) => x.abbr === c.state)?.name || ""} ${stateOf(c.state)}`;
  const chip = (c) => `<button type="button" class="chip" data-city="${c.slug}" aria-pressed="${c.slug === state.slug}">${esc(nameOf(c))}</button>`;
  /** The quick row: this city and the one before it, the four nearest, then those drawn one by one. */
  function fillCities(c) {
    if (!c) return void ($(".cm-cities").innerHTML = index.filter((x) => x.own).map(chip).join(""));
    const spot = (x) => app.cityById?.get(x.city), here = spot(c), km = (x) => { const p = spot(x); return p ? Math.hypot(p.x - here.x, p.y - here.y) : Infinity; };
    const near = here ? index.filter((x) => x !== c).map((x) => [km(x), x]).sort((a, b) => a[0] - b[0]).slice(0, 4).map(([, x]) => x) : [];
    const before = c !== came ? came : null;
    $(".cm-cities").innerHTML = [...new Set([c, before, ...near, ...index.filter((x) => x.own)].filter(Boolean))].map(chip).join("");
    came = c;
  }
  let came = null;
  function fillPicker() {
    const typed = field.value.trim(), got = findCities(index, typed, words);
    if (typed) found.innerHTML = got.length ? `<p>${pick(`${got.length} of ${index.length} cities`, `${index.length} में से ${got.length} शहर`)}</p><div>${got.slice(0, 60).map(chip).join("")}</div>` : `<p>${pick("No city on this list has that name.", "इस सूची में इस नाम का कोई शहर नहीं है।")}</p>`;
    else {
      const by = new Map();
      for (const c of index) { const name = stateOf(c.state); by.has(name) ? by.get(name).push(c) : by.set(name, [c]); }
      found.innerHTML = [...by].sort((a, b) => a[0].localeCompare(b[0], lang())).map(([name, list]) => `<h3>${esc(name)} <small>${list.length}</small></h3><div>${list.sort((a, b) => nameOf(a).localeCompare(nameOf(b), lang())).map(chip).join("")}</div>`).join("");
    }
    found.scrollTop = 0;
  }
  function choosing(open) {
    if (open === !picker.hidden || (open && !index)) return;
    picker.hidden = !open;
    $(".cm-pick").setAttribute("aria-expanded", String(open));
    if (open) { fold(false); field.value = ""; fillPicker(); field.focus({ preventScroll: true }); } else if (picker.contains(document.activeElement)) $(".cm-pick").focus({ preventScroll: true });
  }
  field.addEventListener("input", fillPicker);
  field.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); found.querySelector("[data-city]")?.click(); } }); // else the same key would press the button that gets the focus
  function fold(open) { side.classList.toggle("open", open); $(".cm-fold").setAttribute("aria-expanded", String(open)); }
  function choose(id, { move = true, focus = false } = {}) {
    const i = spots.findIndex((s) => s.place.id === id), s = spots[i];
    state.place = s ? id : null;
    el.classList.toggle("cm-picked", Boolean(s));
    el.querySelectorAll("[data-place]").forEach((b) => { const on = b.dataset.place === state.place; b.classList.toggle("on", on); on ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current"); });
    card.hidden = !s;
    onChange();
    request();
    if (!s) {
      if (covered) { cover(); if (scene && whole) fly({ ...at }, 300); }
      return;
    }
    fold(false);
    const p = s.place, from = !p.source ? "" : /wikipedia\.org/.test(p.source) ? pick("Wikipedia", "विकिपीडिया") : /wikidata\.org/.test(p.source) ? pick("Wikidata", "विकिडेटा") : pick("Source", "स्रोत");
    const kind = KIND_NAMES[p.kind], text = [kind && `${pick(...kind)}.`, p.fact_en && pick(p.fact_en, p.fact_hi)].filter(Boolean).join(" ");
    card.innerHTML = `<button type="button" class="icon-btn cm-x" aria-label="${pick("Close this card", "यह कार्ड बंद करें")}">${icon("close", "✕", { size: 12 })}</button>
      <h3 tabindex="-1"><i aria-hidden="true">${i + 1}</i>${esc(nameOf(p))}</h3>${p.hi ? `<p class="cm-other" lang="${lang() === "hi" ? "en" : "hi"}">${esc(pick(p.hi, p.en))}</p>` : ""}
      ${text ? `<p>${esc(text)}</p>` : ""}
      <div class="cm-row">${p.source ? `<a href="${esc(p.source)}" target="_blank" rel="noopener">${from} ↗</a>` : "<span></span>"}
        <span><button type="button" class="btn" data-step="-1" aria-label="${pick("Previous place", "पिछली जगह")}">‹</button> <button type="button" class="btn" data-step="1" aria-label="${pick("Next place", "अगली जगह")}">›</button></span></div>`;
    if (focus) card.querySelector("h3").focus({ preventScroll: true });
    cover();
    if (move || underCard(s, marks[i])) {
      const s1 = Math.max(at.s, Math.min(FINEST, (phone() ? 150 : 230) / Math.max(150, p.size)));
      const to = { x: s.x, y: (s.top + s.y) / 2, s: move ? s1 : at.s };
      if (!phone() && wide() && underCard(s, marks[i], limit({ ...to }))) { // beside the card, else with the right side kept free
        // (a little closer, where the picture ends and can be moved no further)
        const f = free(), beside = [1, 1.25, 1.5, 1.9, 2.4].map((k) => ({ x: s.x + (f.r - card.offsetLeft) / 2 / (to.s * k), y: to.y, s: to.s * k })).find((v) => v.s <= FINEST && !underCard(s, marks[i], limit({ ...v })));
        beside ? Object.assign(to, beside) : cover(true);
      }
      fly(to);
    }
  }
  const step = (n) => { const i = spots.findIndex((s) => s.place.id === state.place); choose(spots[(i + n + spots.length) % spots.length].place.id, { focus: false }); };

  // ---------------------------------------------------------------- opening a city
  async function show(slug, place = null) {
    const mine = ++turn;
    choosing(false);
    let c;
    try { c = cityOf(await listOf(), slug); } catch (err) {
      console.error("citymap", err);
      if (mine === turn && alive) say(pick("The list of cities could not be loaded. Check your connection and open it again.", "शहरों की सूची लोड नहीं हो सकी। इंटरनेट देखकर फिर खोलें।"));
      return;
    }
    if (mine !== turn || !alive) return;
    if (!$(".cm-cities").childElementCount) fillCities(c);
    if (!c) { say(pick("There is no illustrated map with this address. Choose a city above.", "इस पते का कोई चित्रों वाला नक्शा नहीं है। ऊपर से शहर चुनें।")); return choosing(true); }
    slug = c.slug;
    if (slug === state.slug && scene) { if (place !== state.place) choose(place); return; }
    state.slug = slug; state.place = place;
    scene = null; whole = sharp = null; flight = null;
    pins.innerHTML = ""; card.hidden = true; covered = null; marks = [];
    fillCities(c);
    el.classList.remove("cm-ready", "cm-picked");
    say(pick(`Drawing ${c.en}…`, `${nameOf(c)} का चित्र बन रहा है…`));
    onChange();
    await new Promise((r) => setTimeout(r, 30)); // the words above come first: the drawing holds the page for a moment
    let got;
    try { got = await sceneOf(slug); } catch (err) {
      console.error("citymap", err);
      if (mine === turn && alive) { state.slug = null; say(pick("This map could not be loaded. Check your connection and choose the city again.", "यह नक्शा लोड नहीं हो सका। इंटरनेट देखकर शहर फिर चुनें।")); }
      return;
    }
    if (mine !== turn || !alive) return;
    scene = got;
    spots = spotsOf(scene);
    fillSide();
    makePins();
    resize(false);
    Object.assign(at, limit(home()));
    const k = Math.min(Math.max(at.s, least() * 1.25) * dpr, 2600 / scene.W);
    whole = drawn(0, scene.top, k, scene.W * k, scene.height * k);
    say(null);
    el.classList.add("cm-ready");
    moved();
    if (state.place) choose(state.place, { move: true });
  }
  function resize(again = true) {
    W = el.clientWidth; H = el.clientHeight; dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr;
    for (const m of marks) { m.n.classList.remove("bare"); m.w = m.n.offsetWidth; m.on = null; }
    if (again && scene && whole) { cover(Boolean(covered?.l)); Object.assign(at, limit({ ...at })); sharp = null; moved(); }
  }

  function save() {
    if (!scene) return;
    say(pick("Making the picture…", "तस्वीर बन रही है…"));
    setTimeout(() => makePoster(scene, spots).toBlob((blob) => {
      say(null);
      if (!blob) return app.ui.toast(pick("The picture could not be made on this device.", "इस डिवाइस पर तस्वीर नहीं बन सकी।"));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `bharatvarsh-${state.slug}.jpg`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 20000);
    }, "image/jpeg", 0.92), 30);
  }

  // ---------------------------------------------------------------- hands and keys
  const middle = () => { const f = free(); return [(f.l + f.r) / 2, (f.t + f.b) / 2]; };
  const ACTS = { in: () => zoomAt(...middle(), 1.5), out: () => zoomAt(...middle(), 1 / 1.5), home: () => fly(home()), save };
  const hands = new Map();
  let drag = null;
  canvas.addEventListener("pointerdown", (e) => {
    if (!scene || (e.pointerType === "mouse" && e.button)) return;
    canvas.setPointerCapture(e.pointerId);
    hands.set(e.pointerId, [e.clientX, e.clientY]);
    flight = null;
    drag = hands.size === 1 ? { x: e.clientX, y: e.clientY, far: false } : null;
  });
  canvas.addEventListener("pointermove", (e) => {
    const was = hands.get(e.pointerId);
    if (!was || !scene) return;
    const to = [e.clientX, e.clientY];
    if (hands.size === 1) {
      if (drag && Math.hypot(to[0] - drag.x, to[1] - drag.y) > 5) drag.far = true;
      Object.assign(at, limit({ s: at.s, x: at.x - (to[0] - was[0]) / at.s, y: at.y - (to[1] - was[1]) / at.s }));
      moved();
    } else if (hands.size === 2) {
      const other = [...hands].find(([id]) => id !== e.pointerId)[1], a = Math.hypot(was[0] - other[0], was[1] - other[1]), b = Math.hypot(to[0] - other[0], to[1] - other[1]);
      at.x -= (to[0] - was[0]) / 2 / at.s; at.y -= (to[1] - was[1]) / 2 / at.s;
      if (a > 10 && b > 10) zoomAt((to[0] + other[0]) / 2, (to[1] + other[1]) / 2, b / a);
    }
    hands.set(e.pointerId, to);
  });
  const up = (e) => {
    if (!hands.delete(e.pointerId)) return;
    if (e.type === "pointerup" && drag && !drag.far && scene) { // a tap on a drawing is a tap on its number
      const [x, y] = toMap(e.clientX, e.clientY);
      const hit = spots.filter((s) => s.place.size && Math.abs(x - s.x) < s.place.size * 0.48 && y > s.top && y < s.y).sort((a, b) => Math.abs(x - a.x) - Math.abs(x - b.x))[0];
      if (hit) choose(hit.place.id, { move: false }); else if (state.place) choose(null);
    }
    drag = null;
  };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  el.addEventListener("wheel", (e) => {
    if (e.target.closest(".cm-side, .cm-card, .cm-head, #cm-picker")) return;
    e.preventDefault();
    if (scene && whole) { flight = null; zoomAt(e.clientX, e.clientY, Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * (e.ctrlKey ? 0.01 : 0.0022))); }
  }, { passive: false });
  canvas.addEventListener("dblclick", (e) => scene && zoomAt(e.clientX, e.clientY, 1.8));

  function onKey(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      if (!picker.hidden) choosing(false);
      else if (state.place) { choose(null); canvas.focus({ preventScroll: true }); }
      else if (side.classList.contains("open")) fold(false);
      else close();
    } else if (e.key === "Tab") return; // what is behind is inert
    else if (e.key === "/" && e.target !== field) { e.preventDefault(); choosing(true); }
    else if (scene && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest?.("a, #cm-picker")) {
      const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (by && !e.target.closest?.(".cm-side, .cm-head")) { e.preventDefault(); flight = null; Object.assign(at, limit({ s: at.s, x: at.x + (by[0] * 90) / at.s, y: at.y + (by[1] * 90) / at.s })); moved(); }
      else if (e.key === "+" || e.key === "=") ACTS.in();
      else if (e.key === "-" || e.key === "_") ACTS.out();
      else if (e.key === "h" || e.key === "H") ACTS.home();
    }
    e.stopPropagation(); // the map behind has keys of its own
  }
  el.addEventListener("keydown", onKey);
  const onPage = (e) => { if (e.target === document.body) onKey(e); }; // after a click on what is no control
  document.addEventListener("keydown", onPage, true);
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!picker.hidden && !e.target.closest("#cm-picker, .cm-pick")) choosing(false);
    if (!b) return;
    const d = b.dataset;
    if (b.matches(".cm-close")) close();
    else if (b.matches(".cm-pick")) choosing(picker.hidden);
    else if (b.matches(".cm-fold")) fold(!side.classList.contains("open"));
    else if (b.matches(".cm-x")) { choose(null); canvas.focus({ preventScroll: true }); }
    else if (d.city) show(d.city);
    else if (d.place) choose(d.place, { move: !b.matches(".cm-pin"), focus: true });
    else if (d.step) { step(+d.step); card.querySelector(`[data-step="${d.step}"]`)?.focus({ preventScroll: true }); }
    else if (d.do && scene) ACTS[d.do]();
  });

  const watch = new ResizeObserver(() => resize());
  watch.observe(el);
  function close() {
    if (!alive) return;
    alive = false;
    cancelAnimationFrame(raf);
    clearTimeout(rest);
    watch.disconnect();
    document.removeEventListener("keydown", onPage, true);
    for (const c of behind) c.inert = false;
    document.body.classList.remove("cm-on");
    el.remove();
    (opener?.isConnected && opener !== document.body ? opener : document.getElementById("map"))?.focus({ preventScroll: true });
    onClose();
  }
  return { show, close, state };
}
