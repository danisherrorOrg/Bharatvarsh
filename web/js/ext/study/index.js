// "Study": the map as a school book. A list of chapters (chapters.js); in each a lesson step by step on the map, memory cards that come back
// when they are due (cards.js), five or so questions, and a page of notes to print. What was learnt is kept in this browser (app/studyLog.js).
// classPage.js: "Pick your class", the chapters of the school books with what the map has for each.
// The address: #study=physical (the chapter), physical.3 (the third step), physical.check, class9.
import { esc } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { printPage } from "../../ui/brief.js";
import { refocus } from "../../ui/infoPanel.js";
import { lang, pick, placeName } from "../../i18n/index.js";
import { unproject } from "../live/model.js";
import { canSpeak, hush, onVoices, speak } from "../../ui/voice.js";
import { studyLog } from "../../app/studyLog.js";
import { closeButton, onWipe } from "../explore/touch.js";
import { keepMap, lensKey, showStep } from "../explore/showStep.js";
import { helpers } from "../explore/storyData.js";
import { SEEN } from "../explore/stories.js";
import { cards, mixed } from "./cards.js";
import { CHAPTERS } from "./chapters.js";
import { classOf } from "./classes.js";
import { LISTS, asChapter, listOf, rowsOf } from "./lists.js";
import { classPage, myClass, nameOf, picker, thingAt } from "./classPage.js";

const READ = "bharatvarsh.read"; // {chapter id: the furthest step seen}
const say = (pair) => pair[lang() === "hi" ? 1 : 0];
const cardIds = (c) => c.terms.map((t, i) => `${c.id}.${t.id ?? i}`);
const logKind = (c) => `study:${c.id}`;
const reads = () => { try { return JSON.parse(localStorage.getItem(READ)) || {}; } catch { return {}; } };

// Where the right answer stands on the printed page: a fixed order that does not run A, B, C, D.
const PLACE = [2, 0, 3, 1, 0, 2, 1, 3];

/** What a source is called: the page of Wikipedia, or the site. */
const sourceName = (u) => (u.includes("wikipedia.org") ? decodeURIComponent(u.split("/").pop()).replace(/_/g, " ") : new URL(u).hostname.replace(/^www\./, ""));

export function setup(app, { opened }) {
  if (!document.getElementById("study-css")) {
    const l = Object.assign(document.createElement("link"), { id: "study-css", rel: "stylesheet", href: new URL("../../../css/study.css", import.meta.url).href });
    document.head.appendChild(l);
  }
  const el = document.createElement("section");
  el.className = "panel guide study";
  el.hidden = true;
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", pick("Study", "पढ़ाई"));
  document.body.appendChild(el);
  const h = helpers(app), shut = closeButton(["Close Study", "पढ़ाई बंद करें"]);
  let onStep = false; // a step of a lesson is on the map
  let isOpen = false, grade = null, chapter = null, page = "home", k = 0, restore = null, token = 0, run = null, showing = () => {}, listening = false;
  const textOf = (s) => say(typeof s.text === "function" ? s.text(h) : s.text);
  const btn = (attrs, text, cls = "btn") => `<button type="button" class="${cls}" ${attrs}>${text}</button>`;
  const back = (to, text) => `<button type="button" class="st-back" data-page="${to}">‹ ${esc(text)}</button>`;
  /** Fill the panel, and put the focus on its heading so that a screen reader begins there. */
  function fill(html, focus = "h2") {
    hush();
    if (page !== "step" && onStep) { // what the step opened and drew goes with it
      app.siteCard.close();
      app.regions?.mark(null);
      app.stepMarks?.();
    }
    onStep = page === "step";
    el.innerHTML = shut + html;
    el.scrollTop = 0;
    el.querySelector("h2")?.setAttribute("tabindex", "-1");
    el.querySelector(focus)?.focus({ preventScroll: true });
    app.hash.update();
  }

  // --- the list of chapters ----------------------------------------------------------------------------------------
  function home() {
    page = "home"; chapter = grade = null; token++;
    const all = CHAPTERS.flatMap(cardIds), wait = cards.waiting(all), miss = studyLog.misses().length, st = studyLog.stats(), read = reads();
    const row = (c) => {
      const n = c.steps.length, seen = Math.min(n, read[c.id] || 0), s = st.byKind[logKind(c)];
      const done = seen === n && s;
      return `<button type="button" class="wl-step st-ch" data-chapter="${c.id}"><span class="wl-ic">${icon(c.icon, "•", { size: 18 })}</span><span><b>${esc(say(c.t))}</b><small>${esc(say(c.about))}</small>
        <i class="st-bar" aria-hidden="true"><i style="width:${Math.round((seen / n) * 100)}%"></i></i></span><span class="st-state">${done ? `<span title="${pick("Read and checked", "पढ़ा और जांचा")}">✓</span>` : `${seen}/${n}`}<span class="sr-only"> ${pick("steps read", "क़दम पढ़े")}</span></span></button>`;
    };
    fill(`<div class="gd-kind">${pick("The map as a school book", "नक्शा, किताब की तरह")}</div><h2>${pick("Study", "पढ़ाई")}</h2>
      ${st.days || wait || miss ? `<div class="st-today">${st.days ? `<span><b>${st.days}</b> ${st.days === 1 ? pick("day of study", "दिन की पढ़ाई") : pick("days in a row", "दिन लगातार")}</span>` : ""}
        ${wait ? btn("data-cards", `${pick("Cards due today", "आज के कार्ड")}: <b>${wait}</b>`) : ""}${miss ? btn("data-mistakes", `${pick("My mistakes", "मेरी ग़लतियां")}: <b>${miss}</b>`) : ""}</div>` : ""}
      ${picker()}
      ${CHAPTERS.map(row).join("")}
      <button type="button" class="wl-step st-ch" data-lists><span class="wl-ic">${icon("pedia", "•", { size: 18 })}</span><span><b>${pick("Lists to remember", "याद रखने की सूचियां")}</b><small>${pick("National parks, peaks, rivers, dams, passes and tiger reserves, state by state.", "राष्ट्रीय उद्यान, चोटियां, नदियां, बांध, दर्रे और बाघ अभयारण्य, राज्य के अनुसार।")}</small></span></button>
      <button type="button" class="wl-step st-ch" data-drift><span class="wl-ic">${icon("drift", "•", { size: 18 })}</span><span><b>${pick("From Gondwana to the Himalaya", "गोंडवाना से हिमालय तक")}</b><small>${pick("A globe to turn: India crosses the ocean and meets Asia, in nine steps.", "घुमाने वाला ग्लोब: भारत समुद्र पार कर एशिया से मिलता है, नौ क़दमों में।")}</small></span></button>
      <p class="st-note muted">${pick("Your progress stays in this browser. Nothing is sent.", "आपकी प्रगति इसी ब्राउज़र में रहती है। कुछ भेजा नहीं जाता।")}${st.today || Object.keys(read).length || myClass.get() ? ` <button type="button" class="st-link" data-forget>${pick("Forget it", "मिटाएं")}</button>` : ""}</p>`);
  }

  // --- a class: the chapters of its school books -------------------------------------------------------------------
  function openClass(c) {
    grade = c; chapter = null; page = "class"; token++;
    myClass.set(c);
    fill(classPage(app, c, back("home", pick("All chapters", "सभी अध्याय"))));
  }
  function thing(b) {
    const x = thingAt(grade, b.dataset.thing);
    if (x.kind === "lesson") { chapter = CHAPTERS.find((c) => c.id === x.id); return x.step ? step(x.step - 1) : open1(chapter); }
    if (x.part === "moving") return app.explore.moving.trains.open();
    if (x.kind === "open") return x.part === "3d" ? app.india3d?.open({ mode: "land" }) : app.explore[x.part].open(x.what);
    const on = b.getAttribute("aria-pressed") !== "true", me = ++token; // a lens or layers: on, and off with a second press
    el.querySelectorAll("[data-thing][aria-pressed]").forEach((o) => o.setAttribute("aria-pressed", String(on && o === b)));
    el.querySelector(".st-colours")?.remove();
    if (on && x.kind === "lens") b.closest("li").insertAdjacentHTML("beforeend", lensKey(app.lensById.get(x.id)));
    el.querySelector(".st-colours")?.scrollIntoView({ block: "nearest" }); // a phone shows the colours here
    showing = () => showStep(app, el, { home: true, resources: false, ...(on && (x.kind === "lens" ? { lens: x.id } : { layers: x.layers })) }, () => me === token && isOpen);
    showing();
  }

  // --- lists to remember (lists.js): a list is a chapter without a lesson, made of the rows on the screen -----------------
  let list = null, region = "", all = [];
  const nameOfState = (abbr) => app.w.raw.states.find((s) => s.abbr === abbr)?.name || abbr;
  function lists() {
    page = "lists"; chapter = grade = list = null; token++;
    fill(`${back("home", pick("All chapters", "सभी अध्याय"))}<h2>${pick("Lists to remember", "याद रखने की सूचियां")}</h2><p>${pick("Choose a list, then a state. Press a row to see it on the map.", "सूची चुनें, फिर राज्य। नक्शे पर देखने के लिए पंक्ति दबाएं।")}</p>
      ${LISTS.map((l) => `<button type="button" class="wl-step st-ch" data-list="${l.id}"><span class="wl-ic">${icon(l.icon, "•", { size: 18 })}</span><span><b>${esc(say(l.t))}</b><small>${esc(say(l.about))}</small></span></button>`).join("")}`);
  }
  async function openList(l, state = "") {
    const me = ++token;
    page = "list"; grade = null; list = l; region = state; chapter = { id: l.id, t: l.t, list: l, terms: [], ask: [] };
    const file = await app.loadData(l.file).catch(() => null);
    if (me !== token || !isOpen) return;
    if (!file) return fill(`${back("lists", pick("All lists", "सभी सूचियां"))}<h2>${esc(say(l.t))}</h2><p>${pick("The list did not load. Check your connection and try again.", "सूची नहीं खुली। कनेक्शन देखकर फिर कोशिश करें।")}</p>${btn(`data-list="${l.id}"`, pick("Try again", "फिर कोशिश करें"))}`);
    all = l.rows(file);
    const states = [...new Set(all.flatMap((r) => r.states))].map((s) => [s, nameOfState(s)]).sort((a, b) => placeName(a[1]).localeCompare(placeName(b[1]), lang()));
    if (region && !states.some(([s]) => s === region)) region = "";
    const rows = rowsOf(l, all, region);
    chapter = asChapter(l, rows, all, nameOfState);
    fill(`${back("lists", pick("All lists", "सभी सूचियां"))}<h2>${esc(say(l.t))}</h2><label class="st-state-pick">${pick("State", "राज्य")} <select data-region><option value="">${pick("All of India", "पूरा भारत")}</option>${states.map(([s, n]) => `<option value="${s}"${s === region ? " selected" : ""}>${esc(placeName(n))}</option>`).join("")}</select></label>
      <div class="sc-row">${btn("data-check", pick("Ask me", "मुझसे पूछें"), "btn st-main")}${btn("data-cards", `${pick("Memory cards", "याद करने के कार्ड")} (${chapter.terms.length})`)}</div>
      ${l.fact ? `<p class="st-note">${esc(say(l.fact))}</p>` : ""}
      <ol class="st-list">${rows.map((r, i) => `<li><button type="button" class="st-row" data-row="${i}" ${r.x == null ? "disabled" : ""}><b>${esc(say(r.name))}</b>${r.value ? `<span>${esc(say(r.value))}</span>` : ""}<small>${[r.states.map((s) => esc(placeName(nameOfState(s)))).join(", "), r.note ? esc(say(r.note)) : ""].filter(Boolean).join(" · ")}</small></button></li>`).join("")}</ol>
      ${!region && l.first && all.length > rows.length ? `<p class="st-note muted">${pick(`The first ${rows.length} of ${all.length}. Choose a state for more.`, `${all.length} में से पहली ${rows.length}। और देखने के लिए राज्य चुनें।`)}</p>` : ""}
      <p class="st-src muted">${pick("Read more", "और पढ़ें (अंग्रेज़ी में)")}: ${l.src.map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener" data-en>${esc(sourceName(u))}</a>`).join(", ")}</p>`);
  }
  /** A row on the map: its place with its name on it, and the switch of its kind on. */
  function seeRow(b) {
    const r = rowsOf(list, all, region)[+b.dataset.row], me = ++token, { lon, lat } = unproject(app.w.raw.projection, r.x, r.y);
    el.querySelectorAll(".st-row[aria-current]").forEach((x) => x.removeAttribute("aria-current"));
    b.setAttribute("aria-current", "true");
    showing = () => showStep(app, el, { at: [r.x, r.y, list.id === "list-rivers" ? 0.9 : 2.2], layers: list.layers, names: [[...r.name, lon, lat, true]], resources: false }, () => me === token && isOpen);
    showing();
  }
  const upTo = () => (chapter?.list ? back("list", say(chapter.t)) : chapter ? back("chapter", say(chapter.t)) : back("home", pick("All chapters", "सभी अध्याय")));

  // --- a chapter ---------------------------------------------------------------------------------------------------
  function open1(c) {
    chapter = c; page = "chapter"; token++;
    const seen = Math.min(c.steps.length, reads()[c.id] || 0), s = studyLog.stats().byKind[logKind(c)], wait = cards.due(cardIds(c), 99).length;
    fill(`${grade ? back("class", nameOf(grade)) : back("home", pick("All chapters", "सभी अध्याय"))}<h2>${esc(say(c.t))}</h2><p>${esc(say(c.about))}</p>
      ${btn("data-learn", seen && seen < c.steps.length ? pick(`Go on with step ${seen + 1}`, `क़दम ${seen + 1} से आगे पढ़ें`) : pick("Start the lesson", "पाठ शुरू करें"), "btn st-main")}
      <ol class="st-toc">${c.steps.map((x, i) => `<li>${btn(`data-step="${i}"`, `${esc(say(x.t))}${i < seen ? ` <span class="st-ok" aria-hidden="true">✓</span><span class="sr-only">, ${pick("read", "पढ़ा")}</span>` : ""}`, "st-link")}</li>`).join("")}</ol>
      <div class="sc-row">${btn("data-cards", `${pick("Memory cards", "याद करने के कार्ड")} (${wait || c.terms.length})`)}${btn("data-check", pick("Check yourself", "ख़ुद को जांचें"))}${btn("data-print", pick("Notes to print", "छापने के नोट"))}${c.id === "rivers" ? btn("data-blank", pick("Print the blank river map", "नदियों का ख़ाली नक्शा छापें")) : ""}</div>
      ${s ? `<p class="st-note muted">${pick(`Answers so far: ${s.right} of ${s.seen} right.`, `अब तक के जवाब: ${s.seen} में से ${s.right} सही।`)}</p>` : ""}`);
  }

  // --- the lesson --------------------------------------------------------------------------------------------------
  function step(i) {
    page = "step";
    k = Math.max(0, Math.min(chapter.steps.length - 1, i));
    const s = chapter.steps[k], n = chapter.steps.length, me = ++token;
    try { const r = reads(); r[chapter.id] = Math.max(r[chapter.id] || 0, k + 1); localStorage.setItem(READ, JSON.stringify(r)); } catch { /* storage blocked */ }
    fill(`${back("chapter", say(chapter.t))}<div class="gd-kind">${k + 1} / ${n}</div><h2>${esc(say(s.t))}</h2><p>${textOf(s)}</p>${s.lens && !s.lens2 ? lensKey(app.lensById.get(s.lens)) : ""}
      ${s.keep?.length ? `<div class="st-keep"><b>${pick("Remember", "याद रखें")}</b><ul>${s.keep.map((x) => `<li>${esc(say(x))}</li>`).join("")}</ul></div>` : ""}
      <div class="sc-row st-nav">${btn(`data-go="-1" ${k ? "" : "disabled"}`, pick("Back", "पीछे"))}${k + 1 < n ? btn('data-go="1"', pick("Next", "आगे"), "btn st-main") : btn("data-check", pick("Check yourself", "ख़ुद को जांचें"), "btn st-main")}
        ${s.see3d && app.india3d ? btn("data-3d", pick("See it in 3D", "3D में देखें")) : ""}
        ${s.world ? btn("data-world", pick("India and other countries", "भारत और दूसरे देश")) : ""}
        ${s.drift !== undefined && app.explore.drift ? btn("data-drift", pick("Watch India drift", "भारत को खिसकते देखें")) : ""}
        ${s.era && app.explore.eras ? btn("data-era", pick("See this time on the map", "इस समय का नक़्शा देखें")) : ""}
        ${s.cyclone && app.explore.cyclones ? btn("data-cyclone", pick("Watch one move", "एक को चलते देखें")) : ""}
        ${btn(`data-listen ${canSpeak() ? "" : "hidden"}`, `${icon("listen", "♪", { size: 14 })}${pick("Listen", "सुनें")}`)}</div>
      ${s.src?.length ? `<p class="st-src muted">${pick("Read more", "और पढ़ें (अंग्रेज़ी में)")}: ${s.src.map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener" data-en>${esc(sourceName(u))}</a>`).join(", ")}</p>` : ""}`);
    showing = () => showStep(app, el, { resources: false, ...s }, () => me === token && isOpen);
    showing();
    if (listening) read();
  }
  /** The step aloud, and the next ones too until the button is pressed again. */
  function read() {
    const s = chapter.steps[k];
    el.querySelector("[data-listen]")?.setAttribute("aria-pressed", String(listening));
    if (listening) speak([say(s.t), textOf(s).replace(/<[^>]+>/g, ""), ...(s.keep || []).map(say)].join(". ")); else hush();
  }
  onVoices(() => { const b = el.querySelector("[data-listen]"); if (b) b.hidden = !canSpeak(); });

  // --- memory cards ------------------------------------------------------------------------------------------------
  function startCards(list) {
    const of = new Map(list.flatMap((c) => c.terms.map((t, i) => [`${c.id}.${t.id ?? i}`, { ...t, c }])));
    run = { of, queue: cards.due([...of.keys()], chapter ? 99 : 0), n: 0, knew: 0 };
    if (!run.queue.length) run.queue = [...of.keys()]; // none is due: all of them once more
    run.total = run.queue.length;
    page = "cards";
    card(false);
  }
  function card(turned) {
    const id = run.queue[0], c = run.of.get(id), out = upTo();
    if (!c) {
      return fill(`${out}<h2>${pick("Done for today", "आज के लिए बस")}</h2><p>${pick(`You knew ${run.knew} of ${run.total} at the first look. Those come back in some days; the others come back today.`,
        `${run.total} में से ${run.knew} आपको पहली बार में याद थे। वे कुछ दिन बाद लौटेंगे; बाक़ी आज ही।`)}</p><div class="sc-row">${btn(chapter?.list ? 'data-page="list"' : chapter ? 'data-page="chapter"' : 'data-page="home"', pick("Go on", "आगे"), "btn st-main")}</div>`);
    }
    fill(`${out}<div class="gd-kind">${pick("Memory cards", "याद करने के कार्ड")} · ${pick(`${run.queue.length} left`, `${run.queue.length} बाक़ी`)}</div>
      <div class="st-card${turned ? " turned" : ""}"><h2>${esc(say(c.t))}</h2>${turned ? `<p>${esc(say(c.d))}</p>` : `<p class="muted">${pick("What is it? Say it to yourself, then turn the card.", "यह क्या है? मन में बोलें, फिर कार्ड पलटें।")}</p>`}</div>
      <div class="sc-row st-nav">${turned ? btn('data-knew="0"', pick("Not yet", "अभी नहीं")) + btn('data-knew="1"', pick("I knew it", "मुझे याद था"), "btn st-main") : btn("data-turn", pick("Turn the card", "कार्ड पलटें"), "btn st-main")}</div>`, ".st-main");
  }
  function knew(ok) {
    const id = run.queue.shift();
    run.seen ??= new Set();
    if (!run.seen.has(id)) { cards.answer(id, ok); if (ok) run.knew++; } // only the first look counts
    run.seen.add(id);
    if (!ok) run.queue.splice(Math.min(3, run.queue.length), 0, id);
    card(false);
  }

  // --- the check ---------------------------------------------------------------------------------------------------
  function check() {
    page = "check"; token++;
    run = { at: 0, right: 0, wrong: [], list: chapter.ask.map((q, i) => ({ q, c: chapter, i })) };
    if (chapter.each) run.list = run.list.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).slice(0, chapter.each).map((x) => x[1]); // some of many, others next time
    ask();
  }
  /** The questions of the chapters that were answered wrongly; the places that were missed are the quiz's. */
  const missed = () => studyLog.misses().map((m) => { const [id, i] = m.key.split("."), c = m.kind.startsWith("study:") && CHAPTERS.find((x) => x.id === id); return c && c.ask[+i] ? { q: c.ask[+i], c, i: +i } : null; }).filter(Boolean);
  const places = () => studyLog.misses().filter((m) => !m.kind.startsWith("study:")).length;
  function mistakes() {
    const list = missed();
    if (!list.length) return app.explore.quiz.open("practice");
    chapter = null; page = "mistakes"; token++;
    run = { at: 0, right: 0, wrong: [], list };
    ask();
  }
  function ask() {
    const q = run.list[run.at]?.q, out = upTo();
    if (!q) {
      const n = run.list.length, next = chapter && !chapter.list && CHAPTERS[CHAPTERS.indexOf(chapter) + 1], left = places();
      return fill(`${out}<h2 class="${run.right === n ? "good" : ""}">${pick(`${run.right} of ${n} right`, `${n} में से ${run.right} सही`)}</h2>
        ${run.wrong.length ? `<p>${pick("Look at these again:", "इन्हें फिर देखें:")}</p><ul class="st-wrong">${run.wrong.map((x) => `<li>${esc(say(x.q))} <b>${esc(say(x.a[0]))}</b></li>`).join("")}</ul>` : `<p>${pick("All of them. Well done!", "सभी सही। शाबाश!")}</p>`}
        <div class="sc-row">${chapter ? btn("data-check", pick("Once more", "एक बार और")) : left ? btn("data-places", `${pick("Places I missed", "छूटी हुई जगहें")} (${left})`) : ""}${next ? btn(`data-chapter="${next.id}"`, `${pick("Next chapter", "अगला अध्याय")}: ${esc(say(next.t))}`, "btn st-main") : btn('data-page="home"', pick("All chapters", "सभी अध्याय"), "btn st-main")}</div>`);
    }
    run.answers = mixed(q.a);
    fill(`${out}<div class="gd-kind">${pick("Question", "सवाल")} ${run.at + 1} / ${run.list.length}</div><h2>${esc(say(q.q))}</h2>
      <div class="st-answers">${run.answers.map((a, i) => btn(`data-answer="${i}"`, esc(say(a.text)), "btn st-answer")).join("")}</div><div class="st-why" role="status"></div>`);
  }
  function answer(i) {
    const { q, c, i: nr } = run.list[run.at], ok = run.answers[i].right;
    ok ? run.right++ : run.wrong.push(q);
    if (!c.list) studyLog.record({ kind: logKind(c), key: `${c.id}.${nr}`, name: q.q[0], ok });
    el.querySelectorAll(".st-answer").forEach((b, j) => {
      b.disabled = true;
      if (run.answers[j].right) { b.classList.add("right"); b.insertAdjacentHTML("beforeend", ` <span aria-hidden="true">✓</span>`); } else if (j === i) { b.classList.add("wrong"); b.insertAdjacentHTML("beforeend", ` <span aria-hidden="true">✕</span>`); }
    });
    run.at++;
    el.querySelector(".st-why").innerHTML = `<p><b>${ok ? pick("Right.", "सही।") : pick("Not quite.", "यह सही नहीं।")}</b> ${esc(say(q.why))}</p>${btn("data-next", run.at < run.list.length ? pick("Next question", "अगला सवाल") : pick("See the result", "नतीजा देखें"), "btn st-main")}`;
    const next = el.querySelector("[data-next]");
    next.focus({ preventScroll: true });
    next.scrollIntoView({ block: "nearest" });
  }

  // --- notes to print ----------------------------------------------------------------------------------------------
  function print() {
    const c = chapter, letter = "ABCD", turn = (i) => { const a = c.ask[i].a.map((x, j) => ({ x, j })); const right = a.shift(); a.splice(PLACE[(i + c.id.length) % PLACE.length], 0, right); return a; };
    printPage(pick(`Notes: ${c.t[0]}`, `नोट: ${c.t[1]}`), `<article class="br-page st-page"><header><small>${pick("Bharatvarsh · Study notes", "भारतवर्ष · पढ़ाई के नोट")}</small><h1>${esc(say(c.t))}</h1></header>
      ${c.steps.map((s) => `<section><h2>${esc(say(s.t))}</h2><p>${textOf(s)}</p>${s.keep?.length ? `<ul>${s.keep.map((x) => `<li>${esc(say(x))}</li>`).join("")}</ul>` : ""}</section>`).join("")}
      <section><h2>${pick("Words to know", "ज़रूरी शब्द")}</h2><dl>${c.terms.map((t) => `<dt>${esc(say(t.t))}</dt><dd>${esc(say(t.d))}</dd>`).join("")}</dl></section>
      <section><h2>${pick("Questions", "सवाल")}</h2><ol>${c.ask.map((q, i) => `<li>${esc(say(q.q))}<br>${turn(i).map((a, j) => `<span class="st-opt">${letter[j]}. ${esc(say(a.x))}</span>`).join(" ")}</li>`).join("")}</ol></section>
      <section class="st-key"><h2>${pick("Answers, to cut off or fold back", "जवाब, काटने या मोड़ने के लिए")}</h2><p>${c.ask.map((_, i) => `${i + 1} ${letter[turn(i).findIndex((a) => a.j === 0)]}`).join(", ")}</p></section>
      <footer><p>${pick("Checked against", "इनसे मिलाया गया")}: <span data-en>${[...new Set(c.steps.flatMap((s) => s.src || []))].map((u) => esc(sourceName(u))).filter((x, i, all) => all.indexOf(x) === i).join(", ")}</span></p><p data-en>${esc(location.origin)}/#study=${c.id}</p></footer></article>`);
  }

  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if ("close" in d) close();
    else if (d.page) d.page === "home" ? home() : d.page === "lists" ? lists() : d.page === "list" ? openList(list, region) : d.page === "class" ? openClass(grade) : open1(chapter);
    else if (d.class) openClass(classOf(d.class));
    else if (d.thing) thing(b);
    else if (d.quiz) app.explore.quiz.open(d.quiz);
    else if ("run" in d) app.explore.kiosk.open(`class${grade.n}`);
    else if ("lists" in d) lists();
    else if (d.list) openList(listOf(d.list));
    else if (d.row) seeRow(b);
    else if (d.chapter) open1(CHAPTERS.find((c) => c.id === d.chapter));
    else if ("learn" in d) { const seen = reads()[chapter.id] || 0; step(seen < chapter.steps.length ? seen : 0); }
    else if (d.step) step(+d.step);
    else if (d.go) step(k + +d.go);
    else if ("listen" in d) { listening = !listening; read(); }
    else if ("drift" in d) app.explore.drift.open(chapter?.steps[k]?.drift);
    else if ("era" in d) app.explore.eras.open(chapter.steps[k].era);
    else if ("cyclone" in d) app.explore.cyclones.open(chapter.steps[k].cyclone);
    else if ("3d" in d) app.india3d.open(chapter.steps[k].see3d);
    else if ("world" in d) app.explore.world.open(chapter.steps[k].world);
    else if ("cards" in d) startCards(chapter ? [chapter] : CHAPTERS);
    else if ("turn" in d) card(true);
    else if (d.knew) knew(d.knew === "1");
    else if ("check" in d) { if (chapter.list) chapter = asChapter(list, rowsOf(list, all, region), all, nameOfState); check(); }
    else if (d.answer) answer(+d.answer);
    else if ("next" in d) ask();
    else if ("print" in d) print();
    else if ("blank" in d) app.explore.print.open("rivers");
    else if ("mistakes" in d) mistakes();
    else if ("places" in d) app.explore.quiz.open("practice");
    else if ("forget" in d) {
      if (!d.sure) { d.sure = "1"; b.textContent = pick("Press again to forget all progress", "सारी प्रगति मिटाने को फिर दबाएं"); return; }
      studyLog.clear(); cards.clear(); myClass.clear();
      try { localStorage.removeItem(READ); localStorage.removeItem(SEEN); } catch { /* storage blocked */ }
      home();
    }
  });
  el.addEventListener("change", (e) => { if (e.target.matches("[data-region]")) openList(list, e.target.value); });
  el.addEventListener("keydown", (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (d && page === "step") { e.preventDefault(); if (k + d >= 0 && k + d < chapter.steps.length) step(k + d); }
  });
  onWipe(el, (d) => { if (page === "step" && k + d >= 0 && k + d < chapter.steps.length) step(k + d); });

  function show() {
    opened();
    if (!isOpen) restore = keepMap(app, { own: true });
    isOpen = true;
    el.hidden = false;
    document.body.classList.add("guide-on", "study-on");
    app.clearSelection();
  }
  /** open() the list, open("physical") a chapter, open("physical.3") a step of it, open("physical.check") its questions, open("class9") a class. */
  function open(where = "") {
    const [id, n] = String(where).split("."), c = CHAPTERS.find((x) => x.id === id);
    show();
    if (id === "lists") return lists();
    if (listOf(id)) return openList(listOf(id), n && /^[A-Z]{2}$/.test(n) ? n : "");
    if (/^class/.test(id) && classOf(id)) return openClass(classOf(id));
    if (!c) return home();
    grade = null;
    chapter = c;
    n === "check" ? check() : +n ? step(+n - 1) : open1(c);
  }
  function close() {
    if (!isOpen) return;
    isOpen = false;
    hush();
    token++;
    const had = el.contains(document.activeElement);
    el.hidden = true;
    document.body.classList.remove("guide-on", "study-on");
    restore();
    if (had) refocus(document.getElementById("btn-study"));
  }
  const address = () => (!isOpen ? null : page === "class" ? `class${grade.n}` : page === "lists" ? "lists" : chapter?.list ? `${chapter.id}${region ? `.${region}` : ""}` : page === "home" || !chapter ? "all" : page === "step" ? `${chapter.id}.${k + 1}` : page === "check" ? `${chapter.id}.check` : chapter.id);
  app.hash.register("study", {
    get: address,
    set: (v) => {
      if (!v) return close();
      if (v === address()) return;
      app.extensions ? open(v) : app.on("extensions", () => { open(v); });
    },
  });
  return { open, close, get isOpen() { return isOpen; } };
}
