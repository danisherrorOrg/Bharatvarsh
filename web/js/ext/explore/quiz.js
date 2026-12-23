// A quiz: "Find Keralam". Ten places to find on a map without names; a click answers. After each answer the map shows the
// right place, and how far off the click was.
import { esc, int } from "../../format.js";
import { refocus } from "../../ui/infoPanel.js";
import { lang, pick, placeName, toHindi } from "../../i18n/index.js";
import { FACTS } from "./animalFacts.js";
import { article, dailyQuestions, districtRounds, questions, judge, NEEDS, spotsNear, way } from "./quizModel.js";
import { closeButton, frameBox, frameIndia, isTouch } from "./touch.js";

const N = 10, BEST = "bharatvarsh.quizBest";
const KINDS = [
  { id: "rivers_easy", name: "Easy: the great rivers", text: "Ganga, Yamuna, Narmada and more; anywhere along the river counts" },
  { id: "cities_easy", name: "Easy: the famous cities", text: "Delhi, Mumbai, Kolkata and more; within 120 km counts" },
  { id: "animals", name: "Animals", text: "Find a place where people have seen the lion, the rhino and more" },
  { id: "states", name: "States", text: "All 28 states and the larger territories" },
  { id: "cities", name: "Cities", text: "The 60 biggest; within 75 km counts" },
  { id: "rivers", name: "Rivers", text: "The longest; anywhere along the river counts" },
  { id: "peaks", name: "Peaks", text: "The best-known ones; within 75 km counts" },
  { id: "passes", name: "Mountain passes", text: "The best-known ones; within 75 km counts" },
  { id: "parks", name: "National parks", text: "The larger ones; within 75 km counts" },
  { id: "ports", name: "Major ports", text: "The 13 big harbours; within 75 km counts" },
  { id: "steel", name: "Steel plants", text: "Where India makes its steel; within 75 km counts" },
  { id: "minerals", name: "Mines and oil", text: "Coal, iron, gold and more; within 75 km of any of them counts" },
  { id: "districts", name: "Districts", text: "The hard one: its state is given" },
];
const DAILY = "bharatvarsh.quizDaily";
/** The day in India: everybody gets the same ten questions until midnight there. */
const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
const daily = () => { try { const d = JSON.parse(localStorage.getItem(DAILY) || "{}"); return d.day === today() ? d.score : null; } catch { return null; } };
const best = () => { try { return JSON.parse(localStorage.getItem(BEST) || "{}"); } catch { return {}; } };
const saveBest = (b) => { try { localStorage.setItem(BEST, JSON.stringify(b)); } catch { /* storage blocked: this visit only */ } };

export function setup(app, { opened }) {
  const el = document.createElement("section");
  el.className = "panel guide quiz";
  el.hidden = true;
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", "Quiz");
  el.setAttribute("aria-live", "polite");
  document.body.appendChild(el);
  let isOpen = false, game = null, before = null, missedNow = [], river = null, guess = null; // river: the course of the river that is shown, a Path2D; guess: {from, to: [x, y] of the wrong answer and of the place, names}
  const head = (t) => `${closeButton(["Leave the quiz", "प्रश्नोत्तरी छोड़ें"])}<div class="gd-kind">${t}</div>`;
  /** The new heading takes the focus: what a screen reader reads next, and where the keys go on from. */
  const toHeading = () => { const h = el.querySelector("h2"); h.tabIndex = -1; h.focus({ preventScroll: true }); };
  // The search box finds any place at once: it is off while a question is open.
  const box = document.getElementById("search-input");
  let hint = null; // the box's own hint, while it is off
  function lockSearch(on) {
    if (!box || on === (hint != null)) return;
    if (on) { hint = box.placeholder; app.search?.close?.(); }
    box.disabled = on;
    box.placeholder = on ? pick("Off: it would give the answer away", "बंद: जवाब पता चल जाएगा") : hint;
    box.title = on ? pick("The search is off while a question is open", "सवाल के समय खोज बंद रहती है") : "";
    if (!on) hint = null;
  }
  /** Show where a place is: its hexes, and for a river its line. */
  function mark(q, color) {
    app.setHighlight({ cells: new Set(q.cells), color, dimOthers: true });
    river = guess = null;
    if (!q.lines) return;
    const { grid, raw } = app.w, inIndia = ([x, y]) => { const c = grid.cellAt(x, y); return c >= 0 && raw.owner[c] >= 0; };
    river = new Path2D();
    for (const line of q.lines) line.forEach(([x, y], i) => (i && inIndia(line[i - 1]) && inIndia([x, y]) ? river.lineTo(x, y) : river.moveTo(x, y)));
  }
  // A wrong answer and the right one, by name, with a line between them: the map itself has no names during the quiz.
  app.registerOverlay({
    id: "quiz-guess", z: 118, space: "screen",
    draw(ctx, cam) {
      if (!isOpen || !guess) return;
      const a = cam.toScreen(...guess.from), b = cam.toScreen(...guess.to);
      ctx.lineCap = "round";
      for (const [w, c] of [[5, "rgba(0,0,0,.6)"], [2.5, "#fff"]]) { ctx.beginPath(); ctx.setLineDash([2, 8]); ctx.moveTo(...a); ctx.lineTo(...b); ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); }
      ctx.setLineDash([]);
      ctx.font = "600 13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const above = a[1] <= b[1] ? -1 : 1; // the two names stand on the outer sides
      for (const [[x, y], name, color, side] of [[a, guess.names[0], "#ff9a5a", above], [b, guess.names[1], "#8ff07c", -above]]) {
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, 7);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#10141c";
        ctx.stroke();
        const wide = ctx.measureText(name).width + 14, left = Math.max(4, Math.min(ctx.canvas.clientWidth - wide - 4, x - wide / 2)), top = y + side * 22 - 11;
        ctx.fillStyle = "rgba(10,14,22,.88)";
        ctx.fillRect(left, top, wide, 22);
        ctx.fillStyle = color;
        ctx.fillText(name, left + wide / 2, top + 12);
      }
    },
  });
  const unmark = () => { river = guess = null; app.setHighlight(null); };
  app.registerOverlay({
    id: "quiz-river", z: 41, space: "world",
    draw(ctx, cam) {
      if (!isOpen || !river) return;
      ctx.lineCap = ctx.lineJoin = "round";
      for (const [w, c] of [[7, "rgba(4,16,40,.85)"], [4, "#7fd4ff"]]) { ctx.lineWidth = w / cam.scale; ctx.strokeStyle = c; ctx.stroke(river); }
    },
  });

  function menu() {
    game = null;
    lockSearch(false);
    unmark();
    const b = best();
    el.innerHTML = `${head(pick("Quiz", "प्रश्नोत्तरी"))}<h2>${pick("Find the place", "जगह खोजें")}</h2>
      <p>${isTouch() ? pick("The map loses its names, and you tap where you think each place is.", "नक्शे से नाम हट जाते हैं; आपको जहां लगे कि वह जगह है, वहां टैप करें।")
        : pick("The map loses its names, and you show where you think each place is.", "नक्शे से नाम हट जाते हैं; आपको जहां लगे कि वह जगह है, वह दिखाएं।")}</p>
      <button type="button" class="wl-step" data-kind="daily"><span><b>${pick("Today's ten", "आज के दस")}</b><small>${pick("The same for everyone in India until midnight", "आधी रात तक भारत में सबके लिए वही सवाल")}</small></span>${
        daily() != null ? `<span class="qz-best">${pick("Today", "आज")} ${daily()}/${N}</span>` : ""}</button>
      ${KINDS.map((k) => `<button type="button" class="wl-step" data-kind="${k.id}"><span><b>${k.name}</b><small>${k.text}</small></span>${
        b[k.id] != null ? `<span class="qz-best">${pick("Best", "सर्वश्रेष्ठ")} ${b[k.id]}/${N}</span>` : ""}</button>`).join("")}
      <label class="qz-state">${pick("Or the districts of one state:", "या एक राज्य के ज़िले:")} <select><option value="">${pick("Choose a state", "राज्य चुनें")}</option>${
        districtRounds(app.w).map((k) => [placeName(app.w.raw.states[k].name), k]).sort((x, y) => x[0].localeCompare(y[0])).map(([n, k]) => `<option value="districts:${k}">${esc(n)}</option>`).join("")}</select></label>`;
    toHeading();
  }
  async function start(kind) {
    if (NEEDS[kind] && !app.data[NEEDS[kind]]) el.querySelector("h2").textContent = pick("Loading…", "लोड हो रहा है…"); // the rivers are 5 MB
    const file = NEEDS[kind] ? await app.loadData(NEEDS[kind]) : null;
    if (!isOpen) return; // closed while the data came
    if (NEEDS[kind] && !file) { el.querySelector("p").textContent = pick("These places could not be loaded. Try again.", "ये जगहें लोड नहीं हुईं। फिर कोशिश करें।"); return; }
    game = { kind, list: kind === "daily" ? dailyQuestions(app.w, app.data.cities, N, today()) : questions(app.w, app.data.cities, kind, N, Math.random, file), i: 0, score: 0, answered: false, missed: [] };
    ask();
  }
  const title = (q) => `${q.sign ? `<span aria-hidden="true">${q.sign}</span> ` : ""}${esc(lang() === "hi" ? toHindi(q.name) || placeName(q.name) : q.name)}`;
  /** What to do, as the heading says it. */
  const seek = (q) => (q.kind === "animals" ? pick(`Where has the ${title(q)} been seen?`, `${title(q)} कहां देखा गया है?`)
    : q.many ? pick(`Find ${article(q.name)} ${title(q).toLowerCase()}`, `खोजें: ${title(q)}`) : `${pick("Find", "खोजें:")} ${title(q)}`);
  function ask() {
    const q = game.list[game.i];
    game.answered = false;
    lockSearch(true);
    unmark();
    if (q.state != null) {
      const cells = [];
      app.w.raw.owner.forEach((o, i) => { if (o === q.state) cells.push(i); });
      app.setHighlight({ cells: new Set(cells), dimOthers: true, color: "#ffe08a" });
    }
    const inState = q.state != null ? `<p>${pick("in", "राज्य:")} ${esc(placeName(app.w.raw.states[q.state].name))}</p>` : "";
    el.innerHTML = `${head(`${pick("Question", "प्रश्न")} ${game.i + 1} / ${game.list.length} · ${pick("Score", "अंक")} ${game.score}`)}
      <h2>${seek(q)}</h2>${inState}<p class="muted">${isTouch() ? pick("Tap it on the map. Move and pinch to look closer.", "नक्शे पर टैप करें। पास से देखने के लिए खिसकाएं और दो उंगलियों से फैलाएं।")
        : `${pick("Show it on the map. Mouse: click it; drag and scroll to look closer.", "नक्शे पर दिखाएं। माउस: क्लिक करें; पास से देखने के लिए खींचें और स्क्रॉल करें।")} ${pick("Keyboard: the arrows move the map, + and − zoom, Enter answers with the place under the cross.", "कीबोर्ड: तीर नक्शा खिसकाते हैं, + और − ज़ूम करते हैं, Enter निशान के नीचे की जगह को जवाब मानता है।")}`}</p><p class="qz-hint" role="alert"></p>
      <div class="sc-row"><button type="button" class="btn" data-skip>${pick("I don't know", "नहीं पता")}</button></div>`;
    toHeading();
    // The last answer may have zoomed in, and the next place can be anywhere. (After the text: a phone's map ends at the panel.)
    const b = q.state != null && app.highlightBounds();
    if (b) frameBox(app, el, [b.x0 - 20, b.y0 - 20, b.x1 + 20, b.y1 + 20]);
    else frameIndia(app, el);
  }
  /** After a question with several right places: what is shown, and for an animal a fact. */
  function about(q, off, near) {
    if (q.kind === "animals") {
      return `<span class="qz-animal"><span aria-hidden="true">${q.sign || ""}</span> <b>${esc(placeName(q.name))}</b></span>${off} ${pick("The places where people have reported it are outlined; it can live elsewhere, too.", "जहां लोगों ने इसकी सूचना दी, वे जगहें दिखाई गई हैं; यह और कहीं भी रह सकता है।")}</p><p>${FACTS[q.id] ? pick(...FACTS[q.id].fact) : ""}`;
    }
    const list = near.map((s) => `<b>${esc(placeName(s.name))}</b>, ${esc(placeName(app.w.raw.states.find((x) => x.abbr === s.state)?.name || s.state))}`).join("; ");
    const says = !list ? "" : near.length === 1 ? pick(`Nearest ${title(q).toLowerCase()}: ${list}.`, `सबसे पास ${title(q)}: ${list}।`) : pick(`${title(q)}s, the biggest here: ${list}.`, `${title(q)}, यहां सबसे बड़ी: ${list}।`);
    return `${off} ${says} ${pick("The places on this map are outlined.", "इस नक्शे की ऐसी जगहें दिखाई गई हैं।")}`;
  }
  function answer(cell) {
    if (!game || game.answered) return;
    const q = game.list[game.i], r = cell == null ? { ok: false, km: null } : judge(app.w, q, cell);
    if (cell != null && r.km == null) { // the sea or another country: not an answer
      const says = el.querySelector(".qz-hint");
      says.textContent = "";
      setTimeout(() => { says.textContent = pick("That is outside India, try again.", "यह भारत के बाहर है, फिर कोशिश करें।"); }, 60);
      return;
    }
    lockSearch(false);
    game.answered = true;
    if (r.ok) game.score++;
    else game.missed.push(q);
    mark(q, r.ok ? "#8ff07c" : "#ff9a5a");
    const last = game.i + 1 === game.list.length;
    const g = app.w.grid, xy = (c) => [g.cx(c), g.cy(c)], said = r.clicked && r.clicked.split(", ").map(placeName).join(", ");
    const spots = q.spots ? spotsNear(q, cell == null ? null : xy(cell), cell == null ? 3 : 1) : [];
    let off = "";
    if (r.km != null && !r.ok) {
      const from = xy(cell), to = xy(r.to), [en, hi] = way(to[0] - from[0], to[1] - from[1]), km = int(r.km);
      off = q.many ? pick(`That was ${esc(said)}. The nearest place is about ${km} km from there, to the ${en}.`, `वह ${esc(said)} था। सबसे पास की ऐसी जगह वहां से लगभग ${km} किमी ${hi} में है।`)
        : pick(`That was ${esc(said)}. ${title(q)} is about ${km} km from there, to the ${en}.`, `वह ${esc(said)} था। ${title(q)} वहां से लगभग ${km} किमी ${hi} में है।`);
      // A state or a district is outlined whole: its name stands in its middle, not at the edge nearest to the click.
      const mid = q.many || q.lines ? to : [0, 1].map((i) => q.cells.reduce((s, c) => s + xy(c)[i], 0) / q.cells.length);
      guess = { from, to: mid, names: [said, spots[0] ? placeName(spots[0].name) : lang() === "hi" ? toHindi(q.name) || placeName(q.name) : q.name] };
    }
    el.innerHTML = `${head(`${pick("Question", "प्रश्न")} ${game.i + 1} / ${game.list.length} · ${pick("Score", "अंक")} ${game.score}`)}
      <h2 class="${r.ok ? "good" : cell == null ? "" : "bad"}">${r.ok ? pick("Right!", "सही!") : cell == null ? pick("Here it is", "यह रही वह जगह") : pick("Not quite", "सही नहीं")}</h2>
      <p>${q.many ? about(q, off, spots) : r.ok ? pick(`That is ${title(q)}.`, `यही ${title(q)} है।`) : `${off} ${q.lines ? pick(`The blue line is the ${title(q)}.`, `नीली रेखा ${title(q)} है।`) : pick(`${title(q)} is outlined.`, `${title(q)} की सीमा दिखाई गई है।`)}`}</p>
      <div class="sc-row"><button type="button" class="btn" data-next>${last ? pick("See the score", "अंक देखें") : pick("Next", "आगे")}</button></div>`;
    el.querySelector("[data-next]").focus({ preventScroll: true });
    const b = app.highlightBounds();
    if (b && !r.ok) { // both places, with enough around them to know the part of India
      const box = guess ? [Math.min(b.x0, guess.from[0]), Math.min(b.y0, guess.from[1]), Math.max(b.x1, guess.from[0]), Math.max(b.y1, guess.from[1])] : [b.x0, b.y0, b.x1, b.y1];
      const pad = Math.max(250, (900 - Math.max(box[2] - box[0], box[3] - box[1])) / 2);
      frameBox(app, el, [box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad]);
    }
  }
  function finish() {
    const b = best(), { kind, score, list, missed } = game, record = score > (b[kind] ?? 0);
    if (kind === "daily" && daily() == null) try { localStorage.setItem(DAILY, JSON.stringify({ day: today(), score })); } catch { /* storage blocked */ }
    if (record) saveBest({ ...b, [kind]: score });
    unmark();
    const part = score / list.length, best_ = Math.min(b[kind] ?? 0, list.length);
    const word = part >= 0.8 ? pick("Excellent!", "बहुत बढ़िया!") : part >= 0.5 ? pick("Well done!", "शाबाश!") : score ? pick("A good start!", "अच्छी शुरुआत!") : pick("That was a hard round.", "यह दौर कठिन था।");
    const next = record ? pick("Your best so far.", "अब तक का आपका सर्वश्रेष्ठ।") : best_ > score ? `${pick("Your best is", "आपका सर्वश्रेष्ठ")} ${best_} / ${list.length}.` : score ? "" : pick("Look at the places below, then try again: you will know some of them.", "नीचे की जगहें देखें और फिर खेलें: कुछ अब पहचान में आएंगी।");
    el.innerHTML = `${head(pick("Quiz", "प्रश्नोत्तरी"))}<h2>${score} / ${list.length}</h2><p><b>${word}</b> ${next}</p>
      ${missed.length ? `<p><b>${pick("Look at the ones you missed:", "जो छूट गए, उन्हें देखें:")}</b></p><div class="qz-missed">${missed.map((q, i) => `<button type="button" class="chip" data-missed="${i}">${title(q)}</button>`).join("")}</div>` : `<p>${pick("All of them right!", "सब सही!")}</p>`}
      <div class="sc-row"><button type="button" class="btn" data-kind="${kind}">${pick("Play again", "फिर खेलें")}</button><button type="button" class="btn" data-menu>${pick("Another quiz", "दूसरी प्रश्नोत्तरी")}</button></div>`;
    game = null;
    missedNow = missed;
    toHeading();
    frameIndia(app, el);
  }
  function lookAt(q) {
    mark(q, "#ffcf4d");
    const b = app.highlightBounds();
    if (b) frameBox(app, el, [b.x0 - 200, b.y0 - 200, b.x1 + 200, b.y1 + 200]);
  }
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if ("close" in b.dataset) close();
    else if ("menu" in b.dataset) menu();
    else if (b.dataset.kind) start(b.dataset.kind);
    else if (b.dataset.missed) { lookAt(missedNow[+b.dataset.missed]); el.querySelectorAll("[data-missed]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); }
    else if ("skip" in b.dataset) answer(null);
    else if ("next" in b.dataset) { if (++game.i < game.list.length) ask(); else finish(); }
  });
  el.addEventListener("change", (e) => { if (e.target.value) start(e.target.value); });
  // The keyboard plays from the panel: the arrows already move the map, and Enter answers with what is under the cross.
  const middle = () => { const a = app.visibleArea(); return [(a.x0 + a.x1) / 2, (a.y0 + (app.isMobile() ? el.getBoundingClientRect().top : a.y1)) / 2]; };
  let keys = false; // the cross shows once a key has been used, until the mouse or a finger is
  const asking = () => isOpen && game && !game.answered;
  document.addEventListener("keydown", (e) => {
    if (!asking() || !(el.contains(document.activeElement) || document.activeElement === document.body)) return;
    if (/^Arrow|^[+=\-_]$|^Tab$/.test(e.key) && !keys) { keys = true; app.requestDraw(); }
    if (e.key === "Enter" && !e.target.closest?.("button")) { e.preventDefault(); keys = true; answer(app.cellAt(...middle())); }
  });
  document.addEventListener("pointerdown", () => { if (keys) { keys = false; app.requestDraw(); } });
  app.registerOverlay({
    id: "quiz-cross", z: 120, space: "screen",
    draw(ctx) {
      if (!keys || !asking()) return;
      const [x, y] = middle();
      ctx.beginPath();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(x + dx * 5, y + dy * 5); ctx.lineTo(x + dx * 16, y + dy * 16); }
      for (const [w, c] of [[5, "rgba(0,0,0,.8)"], [2, "#fff"]]) { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); }
    },
  });
  // Every click on the map is an answer (or nothing): no panel, card or City View opens during the quiz.
  const onClick = (ev) => { if (game) answer(ev.cell); };
  function open() {
    opened();
    if (isOpen) return;
    isOpen = true;
    app.setMode(null); // on a phone an open advisor or City View would cover the quiz
    app.clearSelection();
    app.siteCard?.close();
    before = { lens: app.state.lens?.id ?? null, clean: app.state.clean };
    app.setLens(null);
    app.setClean(true);
    app.state.quiet = true;
    app.state.onClick = onClick;
    el.hidden = false;
    document.body.classList.add("guide-on", "quiz-on");
    menu();
  }
  function close() {
    if (!isOpen) return;
    isOpen = false;
    game = null;
    lockSearch(false);
    if (el.contains(document.activeElement)) refocus(document.getElementById("btn-explore"));
    el.hidden = true;
    app.state.quiet = false;
    app.state.onClick = null;
    unmark();
    app.setClean(before.clean);
    if (before.lens) app.setLens(before.lens);
    document.body.classList.remove("guide-on", "quiz-on");
  }
  return { open, close, get isOpen() { return isOpen; } };
}
