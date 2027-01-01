// "From Gondwana to the Himalaya": a globe to turn, on which India leaves Gondwana, crosses the ocean and meets Asia, in nine steps (story.js).
// app.explore.drift.open(66): Explore, the search box and Study open it at an age in million years. Address: #drift=66. The last step leads to
// the 3D model of today's Himalaya. The positions come from gondwana.json (model.js), the drawing is draw.js.
import { esc } from "../../format.js";
import { pick } from "../../i18n/index.js";
import { closeButton } from "../explore/touch.js";
import { drawGlobe } from "./draw.js";
import { ageOf, indiaAt, readDrift, stepAt } from "./model.js";
import { ageText, latText, STEPS } from "./story.js";

const say = (pair) => pick(pair[0], pair[1]);
const START = STEPS[0].age, PLAY = 14; // million years a second, when it plays from the beginning to today
const TURN = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] };

export function setup(app, { opened }) {
  let el = null, drift = null, age = START, k = 0, goal = null, speed = 0, playing = false, frame = 0, last = 0, off = [0, 0], restore = null, behind = [], sized = null;
  const $ = (s) => el.querySelector(s), still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  function draw() {
    const cv = $("canvas"), w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
    if (!drift || !w || !h) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const ctx = cv.getContext("2d"), [lon, lat] = indiaAt(drift, age);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGlobe(ctx, w, h, drift, { age, lon: lon + off[0], lat: Math.max(-89, Math.min(89, lat * 0.65 + off[1])), mark: goal === null || playing ? STEPS[k].mark : "" });
    $(".gw-age").textContent = say(ageText(age));
    $(".gw-lat").textContent = say(latText(lat));
    const range = $("[type=range]");
    range.value = START - age;
    range.setAttribute("aria-valuetext", say(ageText(age)));
  }
  /** The words of step k. */
  function tell() {
    const s = STEPS[k];
    $(".gw-nr").textContent = `${k + 1} / ${STEPS.length}`;
    $(".gw-t").textContent = say(s.t);
    $(".gw-text").textContent = say(s.text);
    $(".gw-src").innerHTML = `${pick("Read more", "और पढ़ें (अंग्रेज़ी में)")}: ${s.src.map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener" data-en>${esc(u.includes("wikipedia.org") ? decodeURIComponent(u.split("/").pop()).replace(/_/g, " ") : new URL(u).hostname.replace(/^www\./, ""))}</a>`).join(", ")}`;
    $("[data-go='-1']").disabled = !k;
    $("[data-go='1']").hidden = Boolean(s.last);
    $("[data-3d]").hidden = !s.last || !app.india3d;
    $(".gw-words").scrollTop = 0;
  }
  const showPlay = () => { const b = $("[data-play]"); b.textContent = playing ? pick("Pause", "रोकें") : pick("Play all", "पूरा चलाएं"); b.setAttribute("aria-pressed", String(playing)); };
  function halt() { cancelAnimationFrame(frame); frame = 0; goal = null; playing = false; showPlay(); }
  function arrive() { halt(); draw(); app.hash.update(); }
  function run(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    age += Math.sign(goal - age) * Math.min(Math.abs(goal - age), speed * dt);
    if (playing) { const n = stepAt(STEPS, age); if (n !== k) { k = n; tell(); } }
    if (age === goal) return arrive();
    draw();
    frame = requestAnimationFrame(run);
  }
  function moveTo(to, play = false) {
    halt();
    if (still() && !play) { age = to; return arrive(); }
    goal = to; playing = play; speed = play ? PLAY : Math.max(12, Math.abs(to - age) / 3); // a step takes three seconds at most
    showPlay();
    last = performance.now();
    frame = requestAnimationFrame(run);
  }
  function go(n) {
    k = Math.max(0, Math.min(STEPS.length - 1, n));
    tell();
    moveTo(STEPS[k].age);
  }
  function play() {
    if (playing) return arrive();
    if (age === 0) age = START;
    k = stepAt(STEPS, age);
    tell();
    moveTo(0, true);
  }
  function turn(dx, dy) {
    off = [((off[0] + dx + 540) % 360) - 180, Math.max(-120, Math.min(120, off[1] + dy))];
    $("[data-back]").hidden = false;
    draw();
  }

  function build() {
    if (!document.getElementById("gondwana-css")) {
      const l = document.createElement("link");
      l.id = "gondwana-css"; l.rel = "stylesheet"; l.href = new URL("../../../css/gondwana.css", import.meta.url).href;
      document.head.append(l);
    }
    el = document.createElement("div");
    el.id = "gondwana";
    el.className = "gw";
    el.dataset.en = ""; // every text here is in both languages already
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", pick("From Gondwana to the Himalaya", "गोंडवाना से हिमालय तक"));
    const btn = (attrs, text, cls = "btn") => `<button type="button" class="${cls}" ${attrs}>${text}</button>`;
    el.innerHTML = `<div class="panel gw-box">
      <header><h2 tabindex="-1">${pick("From Gondwana to the Himalaya", "गोंडवाना से हिमालय तक")}</h2>${closeButton(["Close", "बंद करें"], "")}</header>
      <div class="gw-globe"><canvas tabindex="0" role="application" aria-label="${pick("A globe with India and the other continents. The arrow keys turn it.", "ग्लोब, जिस पर भारत और दूसरे महाद्वीप हैं। तीर वाली कुंजियां इसे घुमाती हैं।")}"></canvas>
        <div class="gw-now"><b class="gw-age"></b><span class="gw-lat"></span></div><span class="gw-about">${pick("Approximate; today's coastlines", "अनुमान; तट आज के")}</span>${btn("data-back hidden", pick("Back to India", "भारत पर लौटें"))}</div>
      <div class="gw-side">
        <div class="gw-words" tabindex="0"><div class="gd-kind gw-nr"></div><h3 class="gw-t" aria-live="polite">${pick("Loading the globe…", "ग्लोब लोड हो रहा है…")}</h3><p class="gw-text"></p><p class="gw-src"></p>
          <p class="gw-key"><i style="background:#ffcf4d"></i>${pick("India, in today's outline", "भारत, आज की सीमा में")} <i style="background:#b79a5c"></i>${pick("other land of the Indian plate", "भारतीय प्लेट की बाक़ी ज़मीन")}</p>
          <p class="gw-note">${pick("An estimate. The coastlines are today's, so that you can recognise them; those of old had other shapes. India is drawn in one piece, but its far north was pressed together and raised. How far north or south a land lay is known better than how far east or west.",
            "यह अनुमान है। तट आज के हैं ताकि आप उन्हें पहचान सकें; पुराने तटों का आकार अलग था। भारत को एक ही टुकड़े में दिखाया गया है, पर उसका सुदूर उत्तर दबकर ऊपर उठा है। कोई ज़मीन कितनी उत्तर या दक्षिण में थी, यह बेहतर पता है; कितनी पूरब या पश्चिम में, यह कम।")}</p>
          <p class="gw-note">${pick("Plate model, simplified", "प्लेट मॉडल, सरल किया हुआ")}: <a href="https://doi.org/10.1016/j.earscirev.2020.103477" target="_blank" rel="noopener" data-en>Merdith et al. 2021</a>, <a href="https://www.earthbyte.org/?p=10100" target="_blank" rel="noopener" data-en>EarthByte Group</a>, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener" data-en>CC BY 3.0</a></p></div>
        <input type="range" min="0" max="${START}" step="1" value="0" aria-label="${pick("Time", "समय")}">
        <div class="gw-ends"><span>${pick("30 crore years ago", "30 करोड़ साल पहले")}</span><span>${pick("Today", "आज")}</span></div>
        <div class="gw-nav">${btn('data-go="-1" disabled', pick("Back", "पीछे"))}${btn('data-play aria-pressed="false"', pick("Play all", "पूरा चलाएं"))}${btn('data-go="1"', pick("Next", "आगे"), "btn gw-main")}${btn("data-3d hidden", pick("The Himalaya in 3D", "3D में हिमालय"), "btn gw-main")}</div>
      </div></div>`;
    document.body.append(el);
    behind = [...document.body.children].filter((c) => c !== el && c.id !== "toast" && c.id !== "announce" && !c.inert);
    for (const c of behind) c.inert = true;
    el.addEventListener("click", (e) => {
      const d = e.target.closest("button")?.dataset;
      if (e.target === el || (d && "close" in d)) return close();
      if (!d || !drift) return;
      if (d.go) { go(k + +d.go); if (e.target.closest("button").hidden || e.target.closest("button").disabled) $("h2").focus({ preventScroll: true }); }
      else if ("play" in d) play();
      else if ("back" in d) { off = [0, 0]; $("[data-back]").hidden = true; $("canvas").focus({ preventScroll: true }); draw(); }
      else if ("3d" in d) { close(); app.india3d.open({ mode: "land", look: "himalaya" }); }
    });
    $("[type=range]").addEventListener("input", (e) => {
      if (!drift) return;
      halt();
      age = START - e.target.value;
      const n = stepAt(STEPS, age);
      if (n !== k) { k = n; tell(); }
      draw();
      app.hash.soon();
    });
    el.addEventListener("keydown", (e) => {
      e.stopPropagation(); // the map's keys rest
      if (e.key === "Escape") return close();
      if (TURN[e.key] && e.target.matches("canvas") && drift) { e.preventDefault(); turn(...TURN[e.key]); }
    });
    const cv = $("canvas");
    let from = null;
    cv.addEventListener("pointerdown", (e) => { if (!drift || from || e.button) return; from = { id: e.pointerId, x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener("pointermove", (e) => { if (from?.id !== e.pointerId) return; const s = 110 / Math.min(cv.clientWidth, cv.clientHeight); turn((from.x - e.clientX) * s, (e.clientY - from.y) * s); from.x = e.clientX; from.y = e.clientY; });
    for (const type of ["pointerup", "pointercancel"]) cv.addEventListener(type, (e) => { if (from?.id === e.pointerId) from = null; });
    sized = new ResizeObserver(draw);
    sized.observe(cv);
  }

  /** want: an age in million years (a number or "66"), or nothing: from the beginning. */
  async function open(want) {
    const to = ageOf(String(want ?? ""), START) ?? START;
    if (!el) {
      if (!app.explore?.study?.isOpen) opened(); // over a lesson, which is there again afterwards
      restore = document.activeElement;
      age = to; off = [0, 0];
      build();
      $("h2").focus({ preventScroll: true });
    }
    halt();
    age = to;
    app.hash.update();
    const doc = drift || await app.loadData("gondwana");
    if (!el) return;
    if (!doc) return void ($(".gw-t").textContent = pick("The globe could not be loaded. Try again.", "ग्लोब लोड नहीं हो सका। फिर कोशिश करें।"));
    drift ??= readDrift(doc);
    k = stepAt(STEPS, age);
    tell();
    draw();
  }
  function close() {
    if (!el) return;
    halt();
    sized.disconnect();
    el.remove();
    el = null;
    for (const c of behind) c.inert = false;
    behind = [];
    if (restore && document.contains(restore)) restore.focus({ preventScroll: true });
    app.hash.update();
  }
  app.hash.register("drift", {
    get: () => (el ? String(Math.round(goal !== null && !playing ? goal : age)) : null),
    set: (v) => { if (!v) close(); else if (app.extensions) open(v); else app.on("extensions", () => { open(v); }); },
  });
  return { open, close, get isOpen() { return Boolean(el); } };
}
