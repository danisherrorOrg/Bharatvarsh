// Guided stories (storyData.js): the list, the first page of a story with its whole way on the map, its steps, and a question at the end. A story
// can go on by itself ("Play") and be read aloud ("Listen"); a finger can wipe the card to the next step. How far each story was followed is kept
// in this browser. The address: #story=ganga (its first page), ganga.2 (the second step), ganga.end.
// The great lives (lives.js) are stories too, with dates, a slider and a traveller: #story=lives (their list), life-gandhi.3. Their file loads when asked for.
import { esc } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { refocus } from "../../ui/infoPanel.js";
import { canSpeak, hush, onVoices, speak } from "../../ui/voice.js";
import { lang, pick } from "../../i18n/index.js";
import { closeButton, onWipe } from "./touch.js";
import { keepMap, lensKey, showStep } from "./showStep.js";
import { boxOfStops, installRoute, stopsOf } from "./route.js";
import { GROUPS, STORIES, helpers } from "./storyData.js";
import { mixed } from "../study/cards.js";

export { STORIES, helpers };
export const SEEN = "bharatvarsh.stories"; // {story id: the furthest step seen, or "done"}
const seen = () => { try { return JSON.parse(localStorage.getItem(SEEN)) || {}; } catch { return {}; } };
const remember = (id, v) => { try { const all = seen(); if (all[id] !== "done") { all[id] = v === "done" ? v : Math.max(all[id] || 0, v); localStorage.setItem(SEEN, JSON.stringify(all)); } } catch { /* storage blocked */ } };

/** How long a step stands while the story plays by itself: the flight, and time to read the text without hurry. ms */
export const readingTime = (text) => 4000 + text.replace(/<[^>]+>/g, "").length * 58;

export function setup(app, { opened }) {
  const el = document.createElement("section");
  el.className = "panel guide story";
  el.hidden = true;
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", "Guided story");
  el.setAttribute("aria-live", "polite");
  document.body.appendChild(el);
  const h = helpers(app), say = (pair) => pair[lang() === "hi" ? 1 : 0], route = installRoute(app);
  const shut = closeButton(["Leave the story", "कहानी छोड़ें"]);
  const btn = (attrs, text, cls = "btn") => `<button type="button" class="${cls}" ${attrs}>${text}</button>`;
  const textOf = (s) => say(typeof s.text === "function" ? s.text(h) : s.text);
  let isOpen = false, page = "list", story = null, k = 0, before = null, token = 0;
  let lives = null; // lives.js once it is loaded
  const withLives = () => import("./lives.js").then((m) => (lives ??= m.createLives(app)));
  const find = (id) => STORIES.find((s) => s.id === id) || lives?.find(id) || null;
  let playing = false, listening = false, timer = 0, answers = null;

  const live = (me) => () => me === token && isOpen;
  const stopTimer = () => { clearTimeout(timer); timer = 0; };
  /** Fills the card. tall: a list, which takes all the height there is. */
  function fill(html, { tall = false, focus = null } = {}) {
    more(false);
    el.classList.toggle("tall", tall);
    el.classList.toggle("lf", !!story?.life);
    el.innerHTML = shut + html;
    el.scrollTop = 0;
    if (focus) el.querySelector(focus)?.focus({ preventScroll: true });
    app.hash.update();
  }

  // --- the list ----------------------------------------------------------------------------------------------------
  function list() {
    leaveStory("list");
    fill(`<div class="gd-kind">${pick("Guided stories", "कहानियां")}</div><h2>${pick("Pick a story", "एक कहानी चुनें")}</h2>
      ${btn("data-lives", `<span class="wl-ic">${icon("people", "•", { size: 18 })}</span><span class="gd-row"><b>${pick("Great lives", "महान जीवन")}</b><small>${pick("The Buddha, Lakshmibai, Gandhi and others, from place to place.", "बुद्ध, लक्ष्मीबाई, गांधी और दूसरे, एक जगह से दूसरी जगह।")}</small></span>`, "wl-step")}
      ${Object.entries(GROUPS).map(([g, t]) => `<h3>${esc(say(t))}</h3>${STORIES.filter((s) => s.group === g).map(row).join("")}`).join("")}`, { tall: true, focus: "[data-lives]" });
  }
  function leaveStory(to) {
    pause(); hush();
    story = null; page = to; token++;
    route.clear(); lives?.walker.clear();
  }
  async function livesList() {
    leaveStory("lives");
    const me = token;
    if (!lives) fill(`<h2>${pick("Great lives", "महान जीवन")}</h2><p class="muted">${pick("Loading…", "लोड हो रहा है…")}</p>`, { tall: true });
    await withLives();
    if (!live(me)()) return;
    fill(`<button type="button" class="st-back" data-list>‹ ${pick("All stories", "सभी कहानियां")}</button><h2>${pick("Great lives", "महान जीवन")}</h2>
      <p>${pick("Follow a person through the years, from stop to stop.", "किसी व्यक्ति के साथ सालों में चलें, एक पड़ाव से दूसरे पड़ाव तक।")}</p>
      ${lives.eras.map((e) => `<h3>${esc(say(e.t))}</h3>${e.stories.map(row).join("")}`).join("")}`, { tall: true, focus: "[data-story]" });
  }
  function row(s) {
      const done = seen();
      const d = done[s.id], n = s.steps.length;
      return `<button type="button" class="wl-step" data-story="${s.id}"><span class="wl-ic">${icon(s.icon, "•", { size: 18 })}</span><span class="gd-row"><b>${esc(say(s.t))}</b><small>${s.life ? `${lives.span(s)}. ` : ""}${esc(say(s.about))}</small></span>
        <span class="gd-seen">${d === "done" ? `<span aria-hidden="true">✓</span><span class="sr-only">${pick("followed to the end", "पूरी देखी")}</span>` : d ? `${d}/${n}<span class="sr-only"> ${pick("steps seen", "पड़ाव देखे")}</span>` : ""}</span></button>`;
  }

  // --- the first page: what it is about, and the whole way on the map ------------------------------------------------
  function intro({ focus = true } = {}) {
    page = "intro"; k = 0;
    const me = ++token, stops = stopsOf(story), box = boxOfStops(stops), n = story.steps.length, at = seen()[story.id];
    const minutes = Math.max(1, Math.round(story.steps.reduce((sum, s) => sum + readingTime(textOf(s)), 0) / 60000));
    route.show(story, -1); lives?.walker.clear();
    fill(`${story.life ? `<button type="button" class="st-back" data-lives>‹ ${pick("All lives", "सभी जीवन")}</button>` : `<button type="button" class="st-back" data-list>‹ ${pick("All stories", "सभी कहानियां")}</button>`}<h2>${esc(say(story.t))}</h2>${story.life ? `<p class="lf-when"><b>${esc(lives.span(story))}</b></p>` : ""}
      <p>${esc(say(story.about))} <span class="muted">${pick(`About ${minutes} min.`, `लगभग ${minutes} मिनट।`)}</span></p>
      ${story.when ? `<p class="gd-when"><b>${pick("Best months:", "सबसे अच्छे महीने:")}</b> ${esc(say(story.when))}</p>` : ""}${story.life?.note ? `<p class="gd-when">${esc(say(story.life.note))}</p>` : ""}
      <div class="sc-row">${at > 1 && at < n ? btn(`data-step="${at - 1}"`, pick(`Go on at step ${at}`, `पड़ाव ${at} से आगे`), "btn st-main") + btn('data-step="0"', pick("From the start", "शुरू से")) : btn('data-step="0"', pick("Start", "शुरू करें"), "btn st-main")}
        ${btn("data-play", `${icon("play", "▶", { size: 12 })}${pick("Play it for me", "अपने आप चलाएं")}`)}</div>
      <ol class="gd-list">${story.steps.map((s, i) => `<li>${btn(`data-step="${i}"`, `${esc(say(s.t))}${s.year != null ? ` <span class="lf-y">${esc(say(s.when))}</span>` : ""}`, "st-link")}</li>`).join("")}</ol>${story.life ? lives.links(story.life.src) : ""}`, { focus: focus && ".st-main" });
    const first = story.steps[0];
    showStep(app, el, box ? { layers: [], box } : { home: true, lens: first.lens, layers: first.layers }, live(me));
  }

  // --- a step ------------------------------------------------------------------------------------------------------
  function step(i, { focus = true } = {}) {
    stopTimer(); hush();
    page = "step";
    k = Math.max(0, Math.min(story.steps.length - 1, i));
    const s = story.steps[k], me = ++token, n = story.steps.length, text = textOf(s), onKey = document.activeElement?.dataset;
    const keep = onKey && ("play" in onKey ? "[data-play]" : "listen" in onKey ? "[data-listen]" : "year" in onKey ? "[data-year]" : null);
    remember(story.id, k + 1);
    route.show(story, k); if (story.life) lives.walker.go(story, k);
    fill(`<div class="gd-kind">${esc(say(story.t))} · ${k + 1} / ${n}</div>${s.site || s.stop ? `<canvas class="gd-where" aria-hidden="true"></canvas>` : ""}<h2>${esc(say(s.t))}</h2>${story.life ? lives.when(s) : ""}<p>${text}</p>${story.life ? lives.foot(s) : ""}${s.lens && !s.lens2 ? lensKey(app.lensById.get(s.lens)) : ""}
      ${s.site ? `<div class="sc-row gd-extra">${btn("data-more", pick("More about this place", "इस जगह के बारे में और"), "btn gd-more")}${s.see3d ? btn("data-3d", `${icon("hills", "▲", { size: 14 })}${pick("See it in 3D", "3D में देखें")}`) : ""}</div>` : ""}
      <nav class="gd-stops" aria-label="${pick("Steps", "पड़ाव")}">${story.steps.map((x, j) => `<button type="button" data-step="${j}" class="${j < k ? "past" : ""}" ${j === k ? 'aria-current="step"' : ""} title="${esc(say(x.t))}" aria-label="${j + 1}. ${esc(say(x.t))}">${j + 1}</button>`).join("")}</nav>${story.life ? lives.slider(story, k) : ""}
      <div class="gd-time" aria-hidden="true"><i></i></div>
      <div class="sc-row gd-nav">${btn('data-go="-1"', pick("Back", "पीछे"))}${btn('data-go="1"', k + 1 < n ? pick("Next", "आगे") : pick("Finish", "समाप्त"), "btn st-main")}
        ${btn("data-play", "")}${btn("data-listen", "")}</div>`, { focus: focus && (keep || '[data-go="1"]') });
    controls();
    const where = el.querySelector(".gd-where");
    if (where) route.paint(where);
    showStep(app, el, s, live(me));
    if (listening) read(); else if (playing) wait();
  }
  /** What the two buttons say now. */
  function controls() {
    const p = el.querySelector(".gd-nav [data-play]"), l = el.querySelector("[data-listen]");
    if (p) { p.innerHTML = playing ? `${icon("pause", "❚❚", { size: 12 })}${pick("Pause", "रोकें")}` : `${icon("play", "▶", { size: 12 })}${pick("Play", "चलाएं")}`; p.title = pick("Go from step to step without pressing", "बिना दबाए एक से दूसरे पड़ाव पर"); }
    if (l) { l.innerHTML = `${icon("listen", "♪", { size: 14 })}${pick("Listen", "सुनें")}`; l.hidden = !canSpeak(); l.setAttribute("aria-pressed", String(listening)); }
  }
  onVoices(controls);

  // --- by itself, and aloud ------------------------------------------------------------------------------------------
  const onward = () => { if (k + 1 < story.steps.length) step(k + 1); else end(); };
  function wait(ms = readingTime(textOf(story.steps[k]))) {
    stopTimer();
    const bar = el.querySelector(".gd-time i");
    if (bar) { bar.style.animation = "none"; bar.getBoundingClientRect(); bar.style.animation = `gd-time ${ms}ms linear forwards`; }
    timer = setTimeout(onward, ms);
  }
  function read() {
    const s = story.steps[k], me = token;
    stopTimer();
    speak(`${say(s.t)}. ${s.when ? `${say(s.when)}. ` : ""}${textOf(s).replace(/<[^>]+>/g, "")}`, (ok) => { if (live(me)() && page === "step" && playing) wait(ok ? 1500 : undefined); });
  }
  function play() {
    playing = true;
    if (page !== "step") return step(0);
    controls();
    if (!listening) wait();
    else read();
  }
  function pause() {
    if (!playing) return;
    playing = false;
    stopTimer();
    const bar = el.querySelector(".gd-time i");
    if (bar) bar.style.animation = "none";
    controls();
  }
  // Whoever takes hold of the map, or leaves the page, wants to look for themselves.
  const map = document.getElementById("map");
  for (const type of ["pointerdown", "wheel"]) map.addEventListener(type, pause, { passive: true });
  document.addEventListener("visibilitychange", () => { if (document.hidden) { pause(); hush(); } });

  // --- the card of the place, in the story's own place where the screen is too narrow for both --------------------------
  const siteEl = document.getElementById("site-card");
  function more(on) { document.body.classList.toggle("guide-more", on); }
  async function openMore() {
    pause(); hush();
    const me = token, s = story.steps[k];
    if (!app.siteCard.isOpen) await app.openSite(...s.site);
    if (live(me)() && app.siteCard.isOpen) { more(true); siteEl.querySelector(".sc-close")?.focus({ preventScroll: true }); }
  }
  new MutationObserver(() => {
    if (!siteEl.hidden || !document.body.classList.contains("guide-more")) return;
    more(false);
    if (isOpen) el.querySelector("[data-more]")?.focus({ preventScroll: true });
  }).observe(siteEl, { attributes: true, attributeFilter: ["hidden"] });
  async function open3d() {
    pause(); hush();
    const me = token, s = story.steps[k];
    if (!app.siteCard.isOpen) await app.openSite(...s.site);
    // The list of peaks with a 3D view may come a moment after the card.
    for (let i = 0; i < 40 && live(me)(); i++) {
      const a = app.siteCard.current?.info.actions?.find((x) => x.label === "See it in 3D");
      if (a) return a.run();
      await new Promise((r) => setTimeout(r, 100));
    }
  }

  // --- the end -------------------------------------------------------------------------------------------------------
  const nextStory = () => { const list = story.life ? lives.stories : STORIES, all = list.filter((s) => s !== story), done = seen(), at = list.indexOf(story); return all.find((s) => list.indexOf(s) > at && !done[s.id]) || all.find((s) => done[s.id] !== "done") || all[0]; };
  function end({ focus = true } = {}) {
    pause(); hush();
    page = "end";
    const me = ++token, box = boxOfStops(stopsOf(story)), next = nextStory();
    remember(story.id, "done");
    route.show(story, story.steps.length); lives?.walker.clear();
    answers = mixed(story.ask.a);
    fill(`<div class="gd-kind">${esc(say(story.t))} · ${pick("the end", "समाप्त")}</div><h2 tabindex="-1">${pick("One question", "एक सवाल")}</h2><p>${esc(say(story.ask.q))}</p>
      <div class="st-answers">${answers.map((a, i) => btn(`data-answer="${i}"`, esc(say(a.text)), "btn st-answer")).join("")}</div><div class="st-why" role="status"></div>
      <div class="sc-row gd-nav">${btn(`data-story="${next.id}"`, `${story.life ? pick("Next life", "अगला जीवन") : pick("Next story", "अगली कहानी")}: ${esc(say(next.t))}`, "btn st-main")}${story.life ? btn("data-lives", pick("All lives", "सभी जीवन")) : btn("data-list", pick("All stories", "सभी कहानियां"))}${btn('data-go="-1"', pick("Back", "पीछे"))}</div>`, { focus: focus && "h2" });
    if (box) showStep(app, el, { layers: [], box }, live(me));
  }
  function answer(i) {
    const ok = answers[i].right;
    el.querySelectorAll(".st-answer").forEach((b, j) => {
      b.disabled = true;
      if (answers[j].right) { b.classList.add("right"); b.insertAdjacentHTML("beforeend", ` <span aria-hidden="true">✓</span>`); } else if (j === i) { b.classList.add("wrong"); b.insertAdjacentHTML("beforeend", ` <span aria-hidden="true">✕</span>`); }
    });
    el.querySelector(".st-why").innerHTML = `<p><b>${ok ? pick("Right.", "सही।") : pick("Not quite.", "यह सही नहीं।")}</b> ${esc(say(story.ask.why))}</p>`;
    el.querySelector(".gd-nav .st-main").focus({ preventScroll: true });
  }

  const go = (d) => { if (page === "end") return d < 0 && step(story.steps.length - 1); if (page !== "step") return d > 0 && step(0); if (k + d < 0) return intro(); k + d < story.steps.length ? step(k + d) : end(); };
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if ("close" in d) close();
    else if ("list" in d) list();
    else if ("lives" in d) livesList();
    else if (d.story) { story = find(d.story); intro(); }
    else if (d.step) step(+d.step);
    else if (d.go) go(+d.go);
    else if (d.answer) answer(+d.answer);
    else if ("more" in d) openMore();
    else if ("3d" in d) open3d();
    else if ("play" in d) playing ? (pause(), hush()) : play();
    else if ("listen" in d) {
      listening = !listening;
      controls();
      if (listening) read(); else { hush(); if (playing) wait(); }
    }
  });
  el.addEventListener("keydown", (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (d && story) { e.preventDefault(); go(d); }
  });
  onWipe(el, (d) => { if (story && !sliding) go(d); });
  // The years of a life: while the slider is held only the map follows; let go, the card of that time opens.
  let sliding = false;
  el.addEventListener("touchstart", (e) => { sliding = e.target.type === "range"; }, { passive: true, capture: true });
  el.addEventListener("input", (e) => {
    if (!story?.life || e.target.type !== "range") return;
    pause(); hush();
    lives.slide(story, e.target);
    route.show(story, lives.walker.k);
  });
  el.addEventListener("change", (e) => { if (story?.life && e.target.type === "range") step(lives.stopFor(story, +e.target.value, k)); });

  function show() {
    opened();
    if (!isOpen) before = keepMap(app, { own: true });
    isOpen = true;
    el.hidden = false;
    document.body.classList.add("guide-on");
  }
  function open(id) { show(); app.clearSelection(); if (id === "lives") return livesList(); story = find(id); story ? intro() : list(); } // an open card would cover the list on a phone
  function close() {
    if (!isOpen) return;
    pause(); hush(); more(false);
    isOpen = false;
    token++;
    if (el.contains(document.activeElement)) refocus(document.getElementById("btn-explore"));
    el.hidden = true;
    story = null;
    route.clear(); lives?.walker.clear();
    document.body.classList.remove("guide-on");
    before();
  }
  let wanted = null; // the life of the address while its file loads
  const address = () => (wanted || (!isOpen ? null : page === "lives" ? "lives" : !story ? null : page === "step" ? `${story.id}.${k + 1}` : page === "end" ? `${story.id}.end` : story.id));
  function go1(id, n, v) {
    const s = find(id);
    if (!s && id !== "lives") { if (!v) close(); else app.ui.toast?.(pick("This link names a story that is not here. Explore has the list.", "इस लिंक की कहानी यहां नहीं है। सूची खोजबीन में है।")); return; }
    if (v === address()) return;
    const open1 = () => { // from a link, too, the keys go on from the card, unless they are busy elsewhere
      const focus = !document.activeElement || /^(BODY|CANVAS)$/.test(document.activeElement.tagName);
      show();
      if (!s) return livesList();
      story = s;
      n === "end" ? end({ focus }) : +n ? step(+n - 1, { focus }) : intro({ focus });
    };
    app.extensions ? open1() : app.on("extensions", () => { open1(); });
  }
  app.hash.register("story", {
    get: address,
    set: (v) => {
      const [id, n] = String(v || "").split(".");
      if (/^(lives$|life-)/.test(id) && !lives) { wanted = v; withLives().then(() => { if (wanted !== v) return; wanted = null; go1(id, n, v); }); return; }
      wanted = null;
      go1(id, n, v);
    },
  });
  return { open, close, get isOpen() { return isOpen; }, get inStory() { return isOpen && !!story; } };
}
