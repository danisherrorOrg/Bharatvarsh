// "Cyclones year by year": every cyclone of the Bay of Bengal and the Arabian Sea since 1990 moves over the map, year after year, at three
// speeds; the ways of the years before stay behind, faint. A press on a storm, on the map or in the list, plays it alone with its card.
// With reduced motion nothing plays by itself. The sums are in cyclonesModel.js. Address: #cyclones=1999, #cyclones=1999298N12099 (one storm).
import { esc, int } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { refocus } from "../../ui/infoPanel.js";
import { textScale } from "../../ui/bigText.js";
import { drawn, lang, pick, placeName } from "../../i18n/index.js";
import { LABEL_FONT } from "../../world.js";
import { byYear, clockOf, dateText, distanceTo, GRADES, gradeOf, kmh, nameOf, readStorms, spanText, stormAt, trackUntil } from "./cyclonesModel.js";
import { closeButton, comeHome, frameBox, onWipe } from "./touch.js";
import { keepMap } from "./showStep.js";

const SPEEDS = [1, 2, 5];
const HOURS_PER_SECOND = 36; // at 1×: a storm of five days takes some three seconds
const ALONE = 0.6; // a storm by itself goes slower
const SEAS = [200, 1150, 3560, 3700]; // map km: both seas with the coast of India
const INK = "#14110b";

/** The sign of a cyclone, its arms the way the winds turn north of the equator (against the clock). r: css px; turn: radians. */
function drawSign(ctx, x, y, r, color, turn) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-turn);
  for (const [stroke, w] of [[INK, r * 0.5 + 3], [color, r * 0.5]]) {
    ctx.strokeStyle = ctx.fillStyle = stroke;
    ctx.lineWidth = w;
    ctx.lineCap = "round";
    for (const a of [0, Math.PI]) {
      ctx.save(); ctx.rotate(a);
      ctx.beginPath(); ctx.arc(r * 0.35, 0, r * 0.95, Math.PI * 1.02, Math.PI * 1.62); ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath(); ctx.arc(0, 0, r * 0.62 + (stroke === INK ? 1.5 : 0), 0, Math.PI * 2); ctx.fill();
  }
  ctx.beginPath(); ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2); ctx.fillStyle = INK; ctx.fill();
  ctx.restore();
}

export function setup(app, { opened }) {
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = new URL("../../../css/cyclones.css", import.meta.url).href;
  document.head.appendChild(css);
  const el = document.createElement("section");
  el.className = "panel guide cyc";
  el.hidden = true;
  el.dataset.en = ""; // in both languages already
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", pick("Cyclones year by year", "साल-दर-साल चक्रवात"));
  document.body.appendChild(el);
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const L = lang() === "hi" ? 1 : 0, shut = closeButton(["Close the cyclones", "चक्रवात बंद करें"]);
  const btn = (attrs, text, cls = "btn") => `<button type="button" class="${cls}" ${attrs}>${text}</button>`;

  let storms = null, years = [], file = null;
  let isOpen = false, before = null, token = 0, wanted = null; // wanted: what the address asks for while the file loads
  let k = 0, alone = null, clock = null, hour = 0; // the year (its place in years), the storm shown by itself, and the hour on their clock
  let playing = false, speed = 1, rest = 0, raf = 0, last = 0;

  const shown = () => (alone ? [alone] : years[k].storms);
  const done = () => hour >= clock.hours;
  const now = () => (done() ? Infinity : clock.at(hour));

  // --- the panel ---------------------------------------------------------------------------------------------------
  const dot = (g) => `<i class="cy-dot" style="background:${GRADES[g].color}"></i>`;
  const wind = (kt) => `${int(kmh(kt))} ${pick("km/h", "किमी/घंटा")}`;
  function fill() {
    const focus = el.contains(document.activeElement) ? document.activeElement.dataset : null;
    const max = Math.max(...years.map((y) => y.storms.length)), kind = `<div class="gd-kind">${pick(`Cyclones, ${file.first_year}–${file.last_year}`, `चक्रवात, ${file.first_year}–${file.last_year}`)}</div>`;
    const play = btn("data-play", "", "btn st-main"), fast = `<span class="cy-speeds" role="group" aria-label="${pick("Speed", "गति")}">${SPEEDS.map((s) => btn(`data-speed="${s}" aria-pressed="${s === speed}"`, `${s}×`)).join("")}</span>`;
    const known = storms.filter((s) => s.note);
    el.innerHTML = shut + kind + (alone ? cardOf(alone) : `<h2><span class="cy-year">${years[k].year}</span> <small class="cy-date" aria-hidden="true"></small></h2>`)
      + (alone ? `<div class="sc-row gd-nav">${btn("data-year", pick(`All of ${alone.year}`, `${alone.year} के सभी`))}${play}${fast}</div>` : `
      <div class="cy-years"><div class="cy-bars" aria-hidden="true">${years.map((y, i) => `<b class="${i === k ? "on" : ""}">${y.storms.map((s) => s.grade).sort((a, b) => a - b).map((g) => `<i style="background:${GRADES[g].color};height:${100 / max}%"></i>`).join("")}</b>`).join("")}</div>
        <input type="range" min="0" max="${years.length - 1}" step="1" value="${k}" aria-label="${pick("Year", "साल")}" aria-valuetext="${years[k].year}"></div>
      <div class="sc-row gd-nav">${btn(`data-go="-1" ${k ? "" : "disabled"} aria-label="${pick("The year before", "पिछला साल")}"`, "‹")}${play}${btn(`data-go="1" ${k < years.length - 1 ? "" : "disabled"} aria-label="${pick("The next year", "अगला साल")}"`, "›")}${fast}</div>
      <p class="cy-count">${countText()}</p>
      <div class="cy-list">${years[k].storms.map((s) => `<button type="button" data-storm="${s.id}">${dot(s.grade)}<span><b>${esc(nameOf(s, L))}</b><small>${spanText(s, L)} · ${wind(s.peak_kt)}</small></span></button>`).join("")}</div>`)
      + `<label class="cy-known">${pick("Well known:", "जाने-माने:")} <select data-known><option value="">${pick("choose one", "एक चुनें")}</option>${known.map((s) => `<option value="${s.id}" ${s === alone ? "selected" : ""}>${esc(nameOf(s, L))}${/\d{4}/.test(nameOf(s, L)) ? "" : ` (${s.year})`}</option>`).join("")}</select></label>
      <details class="cy-key" ${keyOpen ? "open" : ""}><summary>${pick("The colours: how strong the wind was", "रंग: हवा कितनी तेज़ थी")}</summary>${GRADES.map((g, i) => `<div>${dot(i)}<span>${esc(g.name[L])}</span><small>${g.kmh ? `${g.kmh} ${pick("km/h", "किमी/घंटा")}` : ""}</small></div>`).join("")}
        <p class="muted">${pick("Every storm of both seas whose wind reached 62 km/h by the figures of the India Meteorological Department. The line is the way of its centre; rain and high seas reach much farther. Faint lines: the years before. Source: IBTrACS (NOAA), IMD.",
          "दोनों सागरों का हर तूफ़ान, जिसकी हवा भारत मौसम विज्ञान विभाग के आंकड़ों में 62 किमी/घंटा तक पहुंची। रेखा उसके केंद्र का रास्ता है; बारिश और ऊंची लहरें बहुत दूर तक जाती हैं। हल्की रेखाएं: पिछले साल। स्रोत: IBTrACS (NOAA), IMD।")}</p></details>`;
    tell();
    if (focus) { // the button that was pressed is a new element now
      const key = Object.keys(focus)[0];
      (key && el.querySelector(`[data-${key}="${CSS.escape(focus[key])}"]:not([disabled])`) || el.querySelector(years[k] && !key ? "input" : "[data-play]"))?.focus({ preventScroll: true });
    }
    app.hash.update();
    app.requestDraw();
  }
  let keyOpen = !app.isMobile();
  function countText() {
    const list = years[k].storms, n = list.length;
    if (!n) return pick("No cyclone in this year.", "इस साल कोई चक्रवात नहीं।");
    const sea = (id) => list.filter((s) => s.sea === id).length, parts = [[sea("bay"), "Bay of Bengal", "बंगाल की खाड़ी"], [sea("arabian"), "Arabian Sea", "अरब सागर"]].filter(([c]) => c);
    return `${pick(`${n} ${n === 1 ? "cyclone" : "cyclones"}`, `${n} चक्रवात`)}: ${parts.map(([c, en, hi]) => `${L ? hi : en} ${c}`).join(", ")}`;
  }
  function cardOf(s) {
    const states = s.over.map((a) => app.w.raw.states.find((x) => x.abbr === a)?.name).filter(Boolean).map(placeName);
    return `<h2>${esc(nameOf(s, L))}</h2><p class="cy-line">${spanText(s, L)} ${s.year} <small class="cy-date" aria-hidden="true"></small></p>
      <p>${dot(s.grade)} ${esc(GRADES[s.grade].name[L])}, ${pick(`strongest wind ${wind(s.peak_kt)}`, `सबसे तेज़ हवा ${wind(s.peak_kt)}`)}${states.length ? `<br><span class="muted">${pick("Its centre crossed, as a cyclone:", "चक्रवात रहते इसका केंद्र यहां से गुज़रा:")}</span> ${states.map(esc).join(", ")}` : ""}</p>
      ${s.note ? `<p>${esc(L ? s.note.hi : s.note.en)} <a href="${esc(s.note.url)}" target="_blank" rel="noopener">${pick("Read more", "और पढ़ें (अंग्रेज़ी में)")}</a></p>` : ""}${s.points.some((p) => p[1] < 0) ? `<p class="muted">${pick("Its way goes on west of this map, to where Arabia and Africa lie.", "इसका रास्ता इस नक्शे के पश्चिम में आगे जाता है, जहां अरब और अफ़्रीका हैं।")}</p>` : ""}`;
  }
  /** What changes from frame to frame: the button and the date. */
  let told = "";
  function tell() {
    const p = el.querySelector("[data-play]"), d = el.querySelector(".cy-date"), date = !done() && clock.hours ? dateText(clock.at(hour), L).replace(/ \d{4}$/, "") : "", state = playing ? "pause" : atEnd() ? "again" : "play";
    if (d && d.textContent !== date) d.textContent = date;
    if (p && (told !== state || !p.firstChild)) {
      told = state;
      p.innerHTML = state === "pause" ? `${icon("pause", "❚❚", { size: 12 })}${pick("Pause", "रोकें")}` : `${icon("play", "▶", { size: 12 })}${state === "again" ? pick("Again", "फिर से") : pick("Play", "चलाएं")}`;
    }
  }
  const atEnd = () => done() && (alone != null || k === years.length - 1);

  // --- the way through the years --------------------------------------------------------------------------------------
  /** Year i, from its start or (whole) with all its storms gone by. */
  function year(i, whole = false) {
    k = Math.max(0, Math.min(years.length - 1, i));
    alone = null;
    clock = clockOf(years[k].storms);
    hour = whole ? clock.hours : 0;
    rest = years[k].storms.length ? 0.8 : 1.2; // how long the whole year stays before the next one, s
    fill();
  }
  function tick(t) {
    raf = 0;
    if (!isOpen || !playing) return;
    const dt = Math.min(0.1, last ? (t - last) / 1000 : 1 / 60);
    last = t;
    hour = Math.min(clock.hours, hour + dt * HOURS_PER_SECOND * speed * (alone ? ALONE : 1));
    if (done()) {
      if (atEnd()) playing = false;
      else if ((rest -= dt * speed) <= 0) year(k + 1);
    }
    tell();
    app.requestDraw();
    if (playing) raf = requestAnimationFrame(tick);
  }
  function play() {
    if (atEnd()) alone ? (hour = 0) : year(0);
    else if (done()) year(k + 1); // a year that is shown whole: on with the next
    playing = true;
    last = 0;
    raf ||= requestAnimationFrame(tick);
    tell();
  }
  function pause() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0; playing = false;
    if (clock) tell();
  }
  /** One storm by itself: it plays at once, or lies there whole for those who want no motion. */
  function select(s, { run = true } = {}) {
    pause();
    alone = s;
    k = s.year - file.first_year;
    clock = clockOf([s]);
    hour = clock.hours;
    fill();
    el.scrollTop = 0;
    const xs = s.points.map((p) => p[1]), ys = s.points.map((p) => p[2]), pad = 260; // some go on beyond the map, to Oman and Somalia
    frameBox(app, el, [Math.max(-900, Math.min(...xs) - pad), Math.max(0, Math.min(...ys) - pad), Math.min(app.w.raw.width, Math.max(...xs) + pad), Math.min(app.w.raw.height, Math.max(...ys) + pad)], { maxScale: 1.1, ms: still.matches ? 1 : 900 });
    if (run && !still.matches) { hour = 0; play(); }
  }
  const frameSeas = () => { frameBox(app, el, SEAS, { maxScale: 1.4, ms: still.matches ? 1 : 1200 }); comeHome(app, el); };

  // --- on the map ------------------------------------------------------------------------------------------------------
  const past = []; // the year's place → a Path2D of its ways, map km
  function pastOf(i) {
    if (!past[i]) {
      past[i] = new Path2D();
      for (const s of years[i].storms) for (const leg of s.legs) leg.forEach((p, j) => past[i][j ? "lineTo" : "moveTo"](p[1], p[2]));
    }
    return past[i];
  }
  app.registerOverlay({
    id: "cyclones-past", z: 41, space: "world",
    draw(ctx, cam) {
      if (!isOpen || !storms) return;
      ctx.lineWidth = 1.3 / cam.scale;
      ctx.lineJoin = "round";
      ctx.strokeStyle = alone ? "rgba(255,255,255,.1)" : "rgba(255,255,255,.26)";
      for (let i = 0; i < k; i++) ctx.stroke(pastOf(i));
    },
  });
  app.registerOverlay({
    id: "cyclones-now", z: 108, space: "screen",
    draw(ctx, cam) {
      if (!isOpen || !storms) return;
      const ms = now(), z = textScale(), put = [], list = shown();
      ctx.lineJoin = ctx.lineCap = "round";
      const ways = list.map((s) => trackUntil(s, ms));
      const line = (pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => { const [a, b] = cam.toScreen(x, y); i ? ctx.lineTo(a, b) : ctx.moveTo(a, b); }); ctx.stroke(); };
      for (const way of ways) for (const r of way) { ctx.strokeStyle = "rgba(12,16,26,.75)"; ctx.lineWidth = GRADES[r.grade].width + 2.6; line(r.pts); }
      for (const way of ways) for (const r of way) { ctx.strokeStyle = GRADES[r.grade].color; ctx.lineWidth = GRADES[r.grade].width; line(r.pts); }
      // The storms that are alive carry the sign; those gone by are named where they were strongest.
      const signs = list.map((s) => ({ s, at: ms === Infinity ? null : stormAt(s, ms) })).filter(({ s, at }) => at || ms >= s.t1);
      for (const { s, at } of signs) if (at) {
        const [x, y] = cam.toScreen(at.x, at.y), g = gradeOf(at.kt), r = 7 + g * 2;
        drawSign(ctx, x, y, r, GRADES[g].color, ((ms - s.t0) / 3600e3) * 0.35);
        put.push([x - r - 4, y - r - 4, x + r + 4, y + r + 4]);
      }
      ctx.font = `600 ${13 * z}px ${LABEL_FONT}`;
      ctx.textBaseline = "middle";
      const size = 9 * z;
      for (const { s, at } of [...signs].sort((a, b) => !!b.at - !!a.at || b.s.peak_kt - a.s.peak_kt)) {
        const text = drawn(s.name ? nameOf(s, L) : spanText(s, L)), w = ctx.measureText(text).width, r = at ? 17 + gradeOf(at.kt) * 2 : 8;
        const [x, y] = at ? cam.toScreen(at.x, at.y) : cam.toScreen(s.top[1], s.top[2]);
        const free = [[x + r, y], [x - r - w, y], [x - w / 2, y - r - size], [x - w / 2, y + r + size]].find(([a, b]) => !put.some((p) => a < p[2] && a + w > p[0] && b - size < p[3] && b + size > p[1]));
        if (!free) continue;
        put.push([free[0] - 2, free[1] - size, free[0] + w + 2, free[1] + size]);
        ctx.lineWidth = 3.5; ctx.strokeStyle = "rgba(12,16,26,.85)"; ctx.strokeText(text, ...free);
        ctx.fillStyle = "#fff6df"; ctx.fillText(text, ...free);
      }
    },
  });
  // Pressing a way on the map.
  app.registerStaticLayer({
    id: "cyclones-hit", z: 1e3, draw() {},
    hit(x, y) {
      if (!isOpen || !storms) return null;
      const near = shown().filter((s) => s.t0 <= now()).map((s) => [distanceTo(s, x, y), s]).sort((a, b) => a[0] - b[0])[0];
      return near && near[0] * app.cam.scale < 11 ? near[1] : null;
    },
    tooltip: (s) => `<b>${esc(nameOf(s, L))}</b><br>${spanText(s, L)} · ${wind(s.peak_kt)}`,
    click(s) { if (s !== alone) select(s); return true; },
  });

  // --- what is pressed ---------------------------------------------------------------------------------------------------
  const stormBy = (id) => storms?.find((s) => s.id === id);
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if ("close" in d) close();
    else if (!storms) return;
    else if ("play" in d) playing ? pause() : play();
    else if (d.speed) { speed = +d.speed; el.querySelectorAll("[data-speed]").forEach((x) => x.setAttribute("aria-pressed", String(+x.dataset.speed === speed))); }
    else if (d.go) { pause(); year(k + +d.go, true); }
    else if (d.storm) select(stormBy(d.storm));
    else if ("year" in d) { pause(); year(k, true); frameSeas(); }
  });
  el.addEventListener("input", (e) => { if (storms && e.target.type === "range") { pause(); year(+e.target.value, true); } });
  el.addEventListener("change", (e) => { if (storms && e.target.matches("[data-known]") && e.target.value) select(stormBy(e.target.value)); });
  el.addEventListener("toggle", (e) => { if (e.target.matches(".cy-key")) keyOpen = e.target.open; }, true);
  let touching = false; // the slider: a finger on it does not turn the year
  el.addEventListener("touchstart", (e) => { touching = e.target.type === "range"; }, { passive: true, capture: true });
  onWipe(el, (d) => { if (storms && !touching && !alone && years[k + d]) { pause(); year(k + d, true); } });
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });

  // --- opening and closing -------------------------------------------------------------------------------------------------
  /** open() plays from the first year; open("1999") shows that year, open("1999298N12099") plays one storm. */
  async function open(where = "") {
    opened();
    if (!isOpen) {
      before = keepMap(app);
      isOpen = true;
      el.hidden = false;
      document.body.classList.add("guide-on", "cyclones-on");
    }
    app.clearSelection();
    app.siteCard.close();
    app.setLens(null, { remember: false });
    app.ui.setMapLayers([]);
    app.setShowResources(false);
    const me = ++token;
    pause();
    if (!storms) {
      wanted = String(where) || "1990";
      el.innerHTML = `${shut}<h2>${pick("Cyclones year by year", "साल-दर-साल चक्रवात")}</h2><p class="muted">${pick("Loading the cyclones…", "चक्रवात लोड हो रहे हैं…")}</p>`;
      const [d] = await Promise.all([app.loadData("cyclones").catch(() => null), css.sheet || new Promise((ok) => { css.onload = css.onerror = ok; setTimeout(ok, 3000); })]);
      if (me !== token || !isOpen) return;
      if (!d) return close(); // the page says what did not load
      file = d;
      storms = readStorms(d);
      years = byYear(storms, d.first_year, d.last_year);
    }
    wanted = null;
    const s = stormBy(String(where)), i = Number(where) - file.first_year;
    if (s) return select(s);
    year(years[i] ? i : 0, !!years[i]);
    frameSeas();
    if (!years[i] && !still.matches) play(); else if (!years[i]) year(0, true);
    el.querySelector("[data-play]").focus({ preventScroll: true });
  }
  function close() {
    if (!isOpen) return;
    pause();
    isOpen = false; wanted = null; alone = null;
    token++;
    if (el.contains(document.activeElement)) refocus(document.getElementById("btn-explore"));
    el.hidden = true;
    document.body.classList.remove("guide-on", "cyclones-on");
    before();
    app.requestDraw();
  }
  const address = () => (!isOpen ? null : wanted || (storms ? alone?.id || String(years[k].year) : null));
  app.hash.register("cyclones", {
    get: address,
    set(v) {
      if (!v) { if (address()) close(); return; }
      if (v === address()) return;
      app.extensions ? open(v) : app.on("extensions", () => { open(v); });
    },
  });
  return { open, close, get isOpen() { return isOpen; }, get now() { return storms && isOpen ? { year: years[k].year, alone: alone?.id || null, playing, hour, hours: clock.hours } : null; } };
}
