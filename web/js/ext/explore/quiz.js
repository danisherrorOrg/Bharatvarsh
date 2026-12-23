// A quiz: "Find Keralam". Ten places to find on a map without names; a click answers. After each answer the map shows the
// right place, and how far off the click was.
import { esc, int } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { refocus } from "../../ui/infoPanel.js";
import { pick, placeName } from "../../i18n/index.js";
import { dailyQuestions, questions, judge, NEEDS } from "./quizModel.js";

const N = 10, BEST = "bharatvarsh.quizBest";
const KINDS = [
  { id: "states", name: "States", text: "All 28 states and the larger territories" },
  { id: "cities", name: "Cities", text: "The 60 biggest; within 75 km counts" },
  { id: "rivers", name: "Rivers", text: "The longest; anywhere along the river counts" },
  { id: "parks", name: "National parks", text: "The larger ones; within 75 km counts" },
  { id: "ports", name: "Major ports", text: "The 13 big harbours; within 75 km counts" },
  { id: "steel", name: "Steel plants", text: "Where India makes its steel; within 75 km counts" },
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
  let isOpen = false, game = null, before = null, missedNow = [];
  const head = (t) => `<button type="button" class="icon-btn sc-close" data-close aria-label="Leave the quiz (Esc)">${icon("close", "✕", { size: 12 })}</button><div class="gd-kind">${t}</div>`;

  function menu() {
    game = null;
    app.setHighlight(null);
    const b = best();
    el.innerHTML = `${head(pick("Quiz", "प्रश्नोत्तरी"))}<h2>${pick("Find the place", "जगह खोजें")}</h2>
      <p>${pick("The map loses its names, and you click where you think each place is.", "नक्शे से नाम हट जाते हैं; आपको जहां लगे कि वह जगह है, वहां क्लिक करें।")}</p>
      <button type="button" class="wl-step" data-kind="daily"><span><b>${pick("Today's ten", "आज के दस")}</b><small>${pick("The same for everyone in India until midnight", "आधी रात तक भारत में सबके लिए वही सवाल")}</small></span>${
        daily() != null ? `<span class="qz-best">${pick("Today", "आज")} ${daily()}/${N}</span>` : ""}</button>
      ${KINDS.map((k) => `<button type="button" class="wl-step" data-kind="${k.id}"><span><b>${k.name}</b><small>${k.text}</small></span>${
        b[k.id] != null ? `<span class="qz-best">${pick("Best", "सर्वश्रेष्ठ")} ${b[k.id]}/${N}</span>` : ""}</button>`).join("")}`;
    el.querySelector("[data-kind]").focus({ preventScroll: true });
  }
  async function start(kind) {
    if (NEEDS[kind] && !app.data[NEEDS[kind]]) el.querySelector("h2").textContent = pick("Loading…", "लोड हो रहा है…"); // the rivers are 5 MB
    const file = NEEDS[kind] ? await app.loadData(NEEDS[kind]) : null;
    if (!isOpen) return; // closed while the data came
    if (NEEDS[kind] && !file) { el.querySelector("p").textContent = pick("These places could not be loaded. Try again.", "ये जगहें लोड नहीं हुईं। फिर कोशिश करें।"); return; }
    game = { kind, list: kind === "daily" ? dailyQuestions(app.w, app.data.cities, N, today()) : questions(app.w, app.data.cities, kind, N, Math.random, file), i: 0, score: 0, answered: false, missed: [] };
    ask();
  }
  const title = (q) => esc(placeName(q.name));
  function ask() {
    const q = game.list[game.i];
    game.answered = false;
    app.setHighlight(null);
    if (q.state == null) app.home(); // the last answer may have zoomed in: the next place can be anywhere
    if (q.state != null) {
      const cells = [];
      app.w.raw.owner.forEach((o, i) => { if (o === q.state) cells.push(i); });
      app.setHighlight({ cells: new Set(cells), dimOthers: true, color: "#ffe08a" });
      const b = app.highlightBounds();
      if (b) app.fitBounds(b.x0 - 20, b.y0 - 20, b.x1 + 20, b.y1 + 20);
    }
    const inState = q.state != null ? `<p>${pick("in", "राज्य:")} ${esc(placeName(app.w.raw.states[q.state].name))}</p>` : "";
    el.innerHTML = `${head(`${pick("Question", "प्रश्न")} ${game.i + 1} / ${game.list.length} · ${pick("Score", "अंक")} ${game.score}`)}
      <h2>${pick("Find", "खोजें:")} ${title(q)}</h2>${inState}<p class="muted">${pick("Click it on the map. Drag and scroll to look closer.", "नक्शे पर क्लिक करें। पास से देखने के लिए खींचें और स्क्रॉल करें।")}</p>
      <div class="sc-row"><button type="button" class="btn" data-skip>${pick("I don't know", "नहीं पता")}</button></div>`;
  }
  function answer(cell) {
    if (!game || game.answered) return;
    const q = game.list[game.i], r = cell == null ? { ok: false, km: null } : judge(app.w, q, cell);
    if (cell != null && r.km == null) return; // the sea or another country: not an answer
    game.answered = true;
    if (r.ok) game.score++;
    else game.missed.push(q);
    app.setHighlight({ cells: new Set(q.cells), color: r.ok ? "#8ff07c" : "#ff9a5a", dimOthers: true });
    const b = app.highlightBounds();
    if (b && !r.ok) app.fitBounds(b.x0 - 250, b.y0 - 250, b.x1 + 250, b.y1 + 250);
    const last = game.i + 1 === game.list.length;
    const off = r.km != null && !r.ok ? pick(`That was ${esc(r.clicked)}, about ${int(r.km)} km away.`, `वह ${esc(placeName(r.clicked))} था, लगभग ${int(r.km)} किमी दूर।`) : "";
    el.innerHTML = `${head(`${pick("Question", "प्रश्न")} ${game.i + 1} / ${game.list.length} · ${pick("Score", "अंक")} ${game.score}`)}
      <h2 class="${r.ok ? "good" : "bad"}">${r.ok ? pick("Right!", "सही!") : pick("Not quite", "सही नहीं")}</h2>
      <p>${r.ok ? pick(`That is ${title(q)}.`, `यही ${title(q)} है।`) : `${off} ${pick(`${title(q)} is outlined.`, `${title(q)} की सीमा दिखाई गई है।`)}`}</p>
      <div class="sc-row"><button type="button" class="btn" data-next>${last ? pick("See the score", "अंक देखें") : pick("Next", "आगे")}</button></div>`;
    el.querySelector("[data-next]").focus({ preventScroll: true });
  }
  function finish() {
    const b = best(), { kind, score, list, missed } = game, record = score > (b[kind] ?? 0);
    if (kind === "daily" && daily() == null) try { localStorage.setItem(DAILY, JSON.stringify({ day: today(), score })); } catch { /* storage blocked */ }
    if (record) saveBest({ ...b, [kind]: score });
    app.setHighlight(null);
    app.home();
    el.innerHTML = `${head(pick("Quiz", "प्रश्नोत्तरी"))}<h2>${score} / ${list.length}</h2><p>${record ? pick("Your best so far.", "अब तक का आपका सर्वश्रेष्ठ।") : `${pick("Your best is", "आपका सर्वश्रेष्ठ")} ${b[kind] ?? 0} / ${list.length}.`}</p>
      ${missed.length ? `<p><b>${pick("Look at the ones you missed:", "जो छूट गए, उन्हें देखें:")}</b></p><div class="qz-missed">${missed.map((q, i) => `<button type="button" class="chip" data-missed="${i}">${title(q)}</button>`).join("")}</div>` : `<p>${pick("All of them right!", "सब सही!")}</p>`}
      <div class="sc-row"><button type="button" class="btn" data-kind="${kind}">${pick("Play again", "फिर खेलें")}</button><button type="button" class="btn" data-menu>${pick("Another quiz", "दूसरी प्रश्नोत्तरी")}</button></div>`;
    game = null;
    missedNow = missed;
    el.querySelector("[data-kind]").focus({ preventScroll: true });
  }
  function lookAt(q) {
    app.setHighlight({ cells: new Set(q.cells), color: "#ffcf4d", dimOthers: true });
    const b = app.highlightBounds();
    if (b) app.fitBounds(b.x0 - 200, b.y0 - 200, b.x1 + 200, b.y1 + 200);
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
    if (el.contains(document.activeElement)) refocus(document.getElementById("btn-explore"));
    el.hidden = true;
    app.state.quiet = false;
    app.state.onClick = null;
    app.setHighlight(null);
    app.setClean(before.clean);
    if (before.lens) app.setLens(before.lens);
    document.body.classList.remove("guide-on", "quiz-on");
  }
  return { open, close, get isOpen() { return isOpen; } };
}
