// A quiz on the map, ten questions a round: find a place on a map without names, name the place that is outlined, say which of two is
// more, or guess an animal. The kinds and the questions are in quizModel.js and choiceModel.js; every answer goes into the study log
// (app/studyLog.js), which stays on this device, and the places missed can be practised.
import { compact, esc, int, pct } from "../../format.js";
import { refocus } from "../../ui/infoPanel.js";
import { textScale } from "../../ui/bigText.js";
import { lang, pick, placeName, placeOf, toHindi } from "../../i18n/index.js";
import { studyLog } from "../../app/studyLog.js";
import { cityFact, districtFact, factOf, loadFacts, stateFact } from "../../app/didYouKnow.js";
import { FACTS, STATUS } from "./animalFacts.js";
import { again, CHOICES, filesFor, LOGGED, logKind, round } from "./choiceModel.js";
import { article, dailyQuestions, districtRounds, judge, shuffled, spotsNear, way } from "./quizModel.js";
import { closeButton, frameBox, frameIndia, isTouch } from "./touch.js";

const N = 10, BEST = "bharatvarsh.quizBest";
// [id, name, what counts]; a pair is [English, Hindi], a plain text is translated by i18n/ui.hi.js.
const GROUPS = [
  { id: "find", name: ["Find on the map", "नक्शे पर खोजें"], text: ["A map without names: show where each place is", "बिना नामों का नक्शा: दिखाएं कि जगह कहां है"], kinds: [
    ["states", "States", "All 28 states and the larger territories"], ["cities", "Cities", "The 60 biggest; within 75 km counts"], ["rivers", "Rivers", "The longest; anywhere along the river counts"],
    ["peaks", "Peaks", "The best-known ones; within 75 km counts"], ["passes", "Mountain passes", "The best-known ones; within 75 km counts"], ["parks", "National parks", "The larger ones; within 75 km counts"],
    ["ports", "Major ports", "The 13 big harbours; within 75 km counts"], ["steel", "Steel plants", "Where India makes its steel; within 75 km counts"], ["minerals", "Mines and oil", "Coal, iron, gold and more; within 75 km of any of them counts"],
    ["districts", "Districts", "The hard one: its state is given"]] },
  { id: "name", name: ["Name it", "नाम बताएं"], text: ["A place is outlined: pick its name from four", "एक जगह दिखाई जाती है: चार में से नाम चुनें"], kinds: [
    ["name_states", ["Which state is this?", "यह कौन-सा राज्य है?"], ["The other names are its neighbours", "बाक़ी नाम इसके पड़ोसी हैं"]], ["name_rivers", ["Which river is this?", "यह कौन-सी नदी है?"], ["The line on the map is one of four rivers", "नक्शे की रेखा चार में से एक नदी है"]],
    ["name_districts", ["Which district is this?", "यह कौन-सा ज़िला है?"], ["The hard one: its state is given", "कठिन: राज्य बताया जाता है"]]] },
  { id: "more", name: ["Compare", "तुलना"], text: ["Two places: which is higher, bigger, longer?", "दो जगहें: कौन ऊंची, बड़ी या लंबी है?"], kinds: [
    ["higher_peaks", ["Which peak is higher?", "कौन-सी चोटी ऊंची है?"], ["The best-known peaks", "सबसे जानी-मानी चोटियां"]], ["people_states", ["Which state has more people?", "किस राज्य में ज़्यादा लोग हैं?"], ["By the census of 2011", "2011 की जनगणना से"]],
    ["area_states", ["Which state is larger?", "कौन-सा राज्य बड़ा है?"], ["By area", "क्षेत्रफल में"]], ["longer_rivers", ["Which river is longer?", "कौन-सी नदी लंबी है?"], ["From source to mouth", "उद्गम से मुहाने तक"]],
    ["literacy_states", ["Where can more people read and write?", "कहां ज़्यादा लोग पढ़-लिख सकते हैं?"], ["The literacy of two states, 2011", "दो राज्यों की साक्षरता, 2011"]]] },
  { id: "kids", name: ["For children", "बच्चों के लिए"], text: ["Animals, great rivers and famous cities", "जानवर, बड़ी नदियां और मशहूर शहर"], kinds: [
    ["whoami", ["Which animal am I?", "मैं कौन-सा जानवर हूं?"], ["Read what it does and pick the animal", "पढ़ें कि वह क्या करता है, और जानवर चुनें"]], ["animals", "Animals", "Find a place where people have seen the lion, the rhino and more"],
    ["rivers_easy", "Easy: the great rivers", "Ganga, Yamuna, Narmada and more; anywhere along the river counts"], ["cities_easy", "Easy: the famous cities", "Delhi, Mumbai, Kolkata and more; within 120 km counts"]] },
];
const KINDS = new Set(GROUPS.flatMap((g) => g.kinds.map((k) => k[0])));
const said = (t) => (Array.isArray(t) ? pick(...t) : t);
// Which layer of the map knows more about the places of a kind (app/didYouKnow.js).
const LAYER = { peaks: "peaks", passes: "peaks", higher_peaks: "peaks", rivers: "lakes", name_rivers: "lakes", longer_rivers: "lakes", parks: "wildlife", ports: "hubs" };
// "Which is more?": the question, how a figure is written, and what it is.
const MORE = {
  higher_peaks: { ask: ["Which peak is higher?", "कौन-सी चोटी ऊंची है?"], fmt: (v) => `${int(v)} ${pick("m", "मी")}`, note: ["Heights from Wikidata, December 2026.", "ऊंचाइयां विकिडेटा से, दिसंबर 2026।"] },
  people_states: { ask: ["Which one has more people?", "कहां ज़्यादा लोग रहते हैं?"], fmt: compact, note: ["People counted by the census of 2011.", "2011 की जनगणना में गिने गए लोग।"] },
  literacy_states: { ask: ["Where can a larger share of the people read and write?", "कहां लोगों का ज़्यादा बड़ा हिस्सा पढ़-लिख सकता है?"], fmt: (v) => pct(v, 1), note: ["Literacy of people aged 7 and over, census of 2011.", "7 साल और उससे बड़े लोगों की साक्षरता, 2011 की जनगणना।"] },
  area_states: { ask: ["Which one is larger?", "कौन-सा बड़ा है?"], fmt: (v) => `≈ ${int(Math.round(v / 100) * 100)} ${pick("km²", "वर्ग किमी")}`, note: ["Area as measured on this map, with the borders of 2021: a little off the official figures.", "इस नक्शे पर मापा गया क्षेत्रफल, 2021 की सीमाओं से: सरकारी आंकड़ों से थोड़ा अलग।"] },
  longer_rivers: { ask: ["Which river is longer?", "कौन-सी नदी लंबी है?"], fmt: (v) => `${int(v)} ${pick("km", "किमी")}`, note: ["Whole length from source to mouth, outside India too; from Wikipedia, December 2026.", "उद्गम से मुहाने तक की पूरी लंबाई, भारत के बाहर भी; विकिपीडिया से, दिसंबर 2026।"] },
};
const NAME = { name_states: ["Which state is outlined?", "कौन-सा राज्य दिखाया गया है?"], name_districts: ["Which district is outlined?", "कौन-सा ज़िला दिखाया गया है?"], name_rivers: ["Which river is the blue line?", "नीली रेखा कौन-सी नदी है?"] };

const DAILY = "bharatvarsh.quizDaily";
/** The day in India: everybody gets the same ten questions until midnight there. */
const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
/** The first try of today, {score, done: how many are answered}, or null. */
const daily = () => { try { const d = JSON.parse(localStorage.getItem(DAILY) || "{}"); return d.day === today() ? { score: d.score, done: d.done ?? N } : null; } catch { return null; } };
const best = () => { try { return JSON.parse(localStorage.getItem(BEST) || "{}") || {}; } catch { return {}; } };
const keep = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage blocked: this visit only */ } };

export function setup(app, { opened }) {
  const el = document.createElement("section");
  el.className = "panel guide quiz";
  el.hidden = true;
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", "Quiz");
  el.setAttribute("aria-live", "polite");
  document.body.appendChild(el);
  let isOpen = false, game = null, before = null, missedNow = [], river = null, looked = [];
  let tags = [], joined = false; // names on the map, [{at: [x, y], name, color}], and whether a line joins the first two (a guess and the place)
  const used = new Map(); // kind → the places asked on this visit: the next round asks others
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
    river = null;
    tags = [];
    joined = false;
    if (!q.lines) return;
    const { grid, raw } = app.w, inIndia = ([x, y]) => { const c = grid.cellAt(x, y); return c >= 0 && raw.owner[c] >= 0; };
    river = new Path2D();
    for (const line of q.lines) line.forEach(([x, y], i) => (i && inIndia(line[i - 1]) && inIndia([x, y]) ? river.lineTo(x, y) : river.moveTo(x, y)));
  }
  const unmark = () => { river = null; tags = []; joined = false; app.setHighlight(null); };
  const xy = (c) => [app.w.grid.cx(c), app.w.grid.cy(c)];
  /** Where the name of a place stands: in its middle, and on a river at the point of its course nearest to that. */
  function middleOf(q) {
    const mid = [0, 1].map((i) => q.cells.reduce((s, c) => s + xy(c)[i], 0) / q.cells.length);
    const far = (c) => Math.hypot(xy(c)[0] - mid[0], xy(c)[1] - mid[1]);
    return q.lines || q.many ? xy(q.cells.reduce((m, c) => (far(c) < far(m) ? c : m))) : mid;
  }
  // The names over the marks: the map itself has none during the quiz.
  app.registerOverlay({
    id: "quiz-guess", z: 118, space: "screen",
    draw(ctx, cam) {
      if (!isOpen || !tags.length) return;
      const at = tags.map((t) => cam.toScreen(...t.at)), [a, b] = at, z = textScale(), H = 22 * z;
      ctx.lineCap = "round";
      if (joined) for (const [w, c] of [[5, "rgba(0,0,0,.6)"], [2.5, "#fff"]]) { ctx.beginPath(); ctx.setLineDash([2, 8]); ctx.moveTo(...a); ctx.lineTo(...b); ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); }
      ctx.setLineDash([]);
      ctx.font = `600 ${13 * z}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const above = b && a[1] > b[1] ? 1 : -1; // two names stand on the outer sides
      tags.forEach(({ name, color }, k) => {
        const [x, y] = at[k], side = k ? -above : above;
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, 7);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#10141c";
        ctx.stroke();
        const wide = ctx.measureText(name).width + 14, left = Math.max(4, Math.min(ctx.canvas.clientWidth - wide - 4, x - wide / 2)), top = y + side * H - H / 2;
        ctx.fillStyle = "rgba(10,14,22,.88)";
        ctx.fillRect(left, top, wide, H);
        ctx.fillStyle = color;
        ctx.fillText(name, left + wide / 2, top + H / 2 + 1);
      });
    },
  });
  app.registerOverlay({
    id: "quiz-river", z: 41, space: "world",
    draw(ctx, cam) {
      if (!isOpen || !river) return;
      ctx.lineCap = ctx.lineJoin = "round";
      for (const [w, c] of [[7, "rgba(4,16,40,.85)"], [4, "#7fd4ff"]]) { ctx.lineWidth = w / cam.scale; ctx.strokeStyle = c; ctx.stroke(river); }
    },
  });

  /** The places missed before that the quiz can ask again. */
  const toPractise = () => studyLog.misses().filter((m) => LOGGED.includes(m.kind));
  function menu() {
    game = null;
    lockSearch(false);
    unmark();
    app.clearSelection();
    app.siteCard?.close();
    const b = best(), d = daily(), n = toPractise().length, log = studyLog.stats();
    const badge = (t) => `<span class="qz-best">${t}</span>`;
    const seen = Object.entries(log.byKind).filter(([k]) => LOGGED.includes(k)).reduce((s, [, x]) => [s[0] + x.seen, s[1] + x.right], [0, 0]);
    el.innerHTML = `${head(pick("Quiz", "प्रश्नोत्तरी"))}<h2>${pick("How well do you know India?", "भारत को कितना जानते हैं?")}</h2>
      <button type="button" class="wl-step" data-kind="daily"><span><b>${pick("Today's ten", "आज के दस")}</b><small>${d ? pick("Again, as practice: the first try of the day counts", "फिर से, अभ्यास के लिए: दिन की पहली कोशिश गिनी जाती है") : pick("The same for everyone in India until midnight", "आधी रात तक भारत में सबके लिए वही सवाल")}</small></span>${
        d ? badge(d.done < N ? pick(`${d.score} right of ${d.done}`, `${d.done} में ${d.score} सही`) : `${pick("Today", "आज")} ${d.score}/${N}`) : ""}</button>
      ${app.explore?.mystery.row() || ""}${app.explore?.games.row() || ""}
      ${n ? `<button type="button" class="wl-step qz-again" data-kind="practice"><span><b>${pick(`Practise my mistakes (${int(n)})`, `मेरी ग़लतियों का अभ्यास (${int(n)})`)}</b><small>${pick("Two right answers in a row take a place off this list", "लगातार दो सही जवाब पर जगह इस सूची से हट जाती है")}</small></span></button>` : ""}
      ${GROUPS.map((g) => `<details class="qz-group" name="qz-group"><summary><b>${pick(...g.name)}</b><small>${pick(...g.text)}</small></summary>
        <div class="qz-kinds">${g.kinds.map(([id, name, text]) => `<button type="button" class="qz-kind" data-kind="${id}"><b>${esc(said(name))}</b>${b[id] != null ? badge(`${pick("Best", "सर्वश्रेष्ठ")} ${b[id]}/${N}`) : ""}<small>${esc(said(text))}</small></button>`).join("")}</div>${
        g.id === "find" ? `<label class="qz-state">${pick("Or the districts of one state:", "या एक राज्य के ज़िले:")} <select><option value="">${pick("Choose a state", "राज्य चुनें")}</option>${
          districtRounds(app.w).map((k) => [placeName(app.w.raw.states[k].name), k]).sort((x, y) => x[0].localeCompare(y[0])).map(([t, k]) => `<option value="districts:${k}">${esc(t)}</option>`).join("")}</select></label>` : ""}</details>`).join("")}
      <p class="muted qz-log">${seen[0] ? `${pick(`So far: ${int(seen[1])} right of ${int(seen[0])}.`, `अब तक: ${int(seen[0])} में ${int(seen[1])} सही।`)}${log.days > 1 ? ` ${pick(`${log.days} days in a row.`, `लगातार ${log.days} दिन।`)}` : ""} ` : ""}${
        pick("Your answers are kept on this device only.", "आपके जवाब केवल इसी डिवाइस पर रहते हैं।")}${seen[0] ? ` <button type="button" class="qz-forget" data-forget>${pick("Forget them", "इन्हें मिटाएं")}</button>` : ""}</p>`;
    toHeading();
  }

  const env = () => ({ w: app.w, cities: app.data.cities, states: app.data.states || [], files: app.data });
  async function start(kind) {
    const wrong = kind === "practice" ? toPractise() : [], kinds = kind === "practice" ? [...new Set(wrong.map((m) => m.kind))] : [kind];
    const needs = [...new Set(kinds.flatMap(filesFor))];
    if (needs.some((f) => !app.data[f])) el.querySelector("h2").textContent = pick("Loading…", "लोड हो रहा है…"); // the rivers are 5 MB
    await Promise.all(needs.map((f) => app.loadData(f)));
    if (!isOpen) return; // closed while the data came
    if (needs.some((f) => !app.data[f])) { el.querySelector("h2").textContent = pick("These places could not be loaded. Try again.", "ये जगहें लोड नहीं हुईं। फिर कोशिश करें।"); return; }
    // What is told after each answer comes on its own time; a question answered before it is there goes without.
    loadFacts(app, kinds.map((k) => LAYER[k]).filter(Boolean)).catch(() => {});
    if (kinds.some((k) => /districts|daily|mixed/.test(k))) app.loadCounties().catch(() => {});
    if (!used.has(kind)) used.set(kind, new Set());
    const list = kind === "daily" ? dailyQuestions(app.w, app.data.cities, N, today())
      : kind === "practice" ? shuffled(wrong, Math.random).slice(0, N).map((m) => again(m, env())).filter(Boolean) : round(kind, env(), N, { used: used.get(kind) });
    if (!list.length) return menu();
    game = { kind, list, i: 0, score: 0, answered: false, missed: [], practice: kind === "practice" || (kind === "daily" && daily() != null) };
    app.clearSelection();
    app.siteCard?.close();
    ask();
  }
  const nameOf = (q) => (q.type === "more" ? q.options.map(nameOf).join(" / ") : lang() !== "hi" ? q.name : q.site ? placeOf(q.site[1], toHindi(q.name) || q.name) : toHindi(q.name) || placeName(q.name));
  const title = (q) => `${q.sign ? `<span aria-hidden="true">${q.sign}</span> ` : ""}${esc(nameOf(q))}`;
  const count = () => head(`${game.practice ? `${pick("Practice", "अभ्यास")} · ` : ""}${pick("Question", "प्रश्न")} ${game.i + 1} / ${game.list.length} · ${pick("Score", "अंक")} ${game.score}`);
  /** What to do, as the heading says it. */
  const seek = (q) => (q.type === "name" ? pick(...NAME[q.kind]) : q.type === "more" ? pick(...MORE[q.kind].ask) : q.type === "animal" ? pick("Which animal am I?", "मैं कौन-सा जानवर हूं?")
    : q.kind === "animals" ? pick(`Where has the ${title(q)} been seen?`, `${title(q)} कहां देखा गया है?`)
      : q.many ? pick(`Find ${article(q.name)} ${title(q).toLowerCase()}`, `खोजें: ${title(q)}`) : `${pick("Find", "खोजें:")} ${title(q)}`);
  const COLORS = ["#ffcf4d", "#6fd0ff"]; // the two places of a comparison
  /** A box of the map around marked hexes, at least `min` km wide: enough of India to know where in it they are. */
  function frameWide(b, min) {
    const pad = Math.max(200, (min - Math.max(b[2] - b[0], b[3] - b[1])) / 2);
    frameBox(app, el, [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad]);
  }
  const marked = () => { const b = app.highlightBounds(); return b && [b.x0, b.y0, b.x1, b.y1]; };
  function ask() {
    const q = game.list[game.i];
    game.answered = false;
    lockSearch(true);
    unmark();
    const cells = [];
    if (q.state != null && !q.type) {
      app.w.raw.owner.forEach((o, i) => { if (o === q.state) cells.push(i); });
      app.setHighlight({ cells: new Set(cells), dimOthers: true, color: "#ffe08a" });
    }
    const inState = q.state != null ? `<p>${pick("in", "राज्य:")} ${esc(placeName(app.w.raw.states[q.state].name))}</p>` : "";
    const skip = `<div class="sc-row"><button type="button" class="btn" data-skip>${pick("I don't know", "नहीं पता")}</button></div>`;
    if (q.type) { // with answers to choose from
      if (q.type === "name") mark(q, "#ffe08a");
      if (q.type === "more") { mark(q, "#ffe08a"); tags = q.options.map((o, k) => ({ at: middleOf(o), name: nameOf(o), color: COLORS[k] })); }
      el.innerHTML = `${count()}<h2>${seek(q)}</h2>${inState}${q.type === "animal" ? `<blockquote class="qz-clue">${esc(pick(...q.clue))}</blockquote>` : ""}
        <div class="qz-opts${q.type === "animal" ? " pics" : ""}">${q.options.map((o, k) => `<button type="button" class="qz-opt" data-opt="${k}"${q.type === "more" ? ` style="--c:${COLORS[k]}"` : ""}>${title(o)}</button>`).join("")}</div>
        ${isTouch() ? "" : `<p class="muted">${q.options.length === 2 ? pick("Keys 1 and 2 answer, too.", "1 और 2 की कुंजियों से भी जवाब दे सकते हैं।") : pick("Keys 1 to 4 answer, too.", "1 से 4 तक की कुंजियों से भी जवाब दे सकते हैं।")}</p>`}${skip}`;
      toHeading();
      const b = marked();
      q.type === "animal" || !b || Math.max(b[2] - b[0], b[3] - b[1]) > 1500 ? frameIndia(app, el) : frameWide(b, q.type === "more" ? 1600 : 1200);
      return;
    }
    el.innerHTML = `${count()}
      <h2>${seek(q)}</h2>${inState}<p class="muted">${isTouch() ? pick("Tap it on the map. Move and pinch to look closer.", "नक्शे पर टैप करें। पास से देखने के लिए खिसकाएं और दो उंगलियों से फैलाएं।")
        : `${pick("Show it on the map. Mouse: click it; drag and scroll to look closer.", "नक्शे पर दिखाएं। माउस: क्लिक करें; पास से देखने के लिए खींचें और स्क्रॉल करें।")} ${pick("Keyboard: the arrows move the map, + and − zoom, Enter answers with the place under the cross.", "कीबोर्ड: तीर नक्शा खिसकाते हैं, + और − ज़ूम करते हैं, Enter निशान के नीचे की जगह को जवाब मानता है।")}`}</p><p class="qz-hint" role="alert"></p>${skip}`;
    toHeading();
    // The last answer may have zoomed in, and the next place can be anywhere. (After the text: a phone's map ends at the panel.)
    const b = q.state != null && app.highlightBounds();
    if (b) frameBox(app, el, [b.x0 - 20, b.y0 - 20, b.x1 + 20, b.y1 + 20]);
    else frameIndia(app, el);
  }
  /** After a question with several right places: what is shown, and for an animal a fact. */
  function about(q, off, near) {
    if (q.kind === "animals" || q.type === "animal") {
      return `<span class="qz-animal"><span aria-hidden="true">${q.sign || ""}</span> <b>${esc(placeName(q.name))}</b></span>${off} ${pick("The places where people have reported it are outlined; it can live elsewhere, too.", "जहां लोगों ने इसकी सूचना दी, वे जगहें दिखाई गई हैं; यह और कहीं भी रह सकता है।")}</p><p>${FACTS[q.id] ? pick(...FACTS[q.id].fact) : ""}`;
    }
    const list = near.map((s) => `<b>${esc(placeName(s.name))}</b>, ${esc(placeName(app.w.raw.states.find((x) => x.abbr === s.state)?.name || s.state))}`).join("; ");
    const says = !list ? "" : near.length === 1 ? pick(`Nearest ${title(q).toLowerCase()}: ${list}.`, `सबसे पास ${title(q)}: ${list}।`) : pick(`${title(q)}s, the biggest here: ${list}.`, `${title(q)}, यहां सबसे बड़ी: ${list}।`);
    return `${off} ${says} ${pick("The places on this map are outlined.", "इस नक्शे की ऐसी जगहें दिखाई गई हैं।")}`;
  }
  /** One fact about the place of a question, or "": from what its card would say. spot: the mine that was named. */
  function didYouKnow(q, spot = null) {
    if (q.type === "animal" || q.kind === "animals") return ""; // told with the answer
    if (q.type === "more") q = q.options[q.right];
    const kind = logKind(CHOICES[q.kind]?.base || q.kind), site = spot ? ["resources", spot.id] : q.site;
    const f = site ? factOf(app, ...site) : kind === "states" ? stateFact(app.data.states || [], (app.data.states || []).find((s) => s.code === q.ref) || { capitals: [], population: null })
      : kind === "cities" ? cityFact(app.data.cities, app.cityById.get(q.ref)) : districtFact(app.data.counties, q.key);
    if (!f?.text) return "";
    return `<div class="qz-fact"><b>${pick("Did you know?", "क्या आप जानते हैं?")}</b> ${esc(f.text)}${f.url ? ` <a href="${esc(f.url)}" target="_blank" rel="noopener">${/wikipedia\.org/.test(f.url) ? pick("Wikipedia", "विकिपीडिया") : pick("Source", "स्रोत")}</a>` : ""}</div>`;
  }
  /** Count an answer and write it down. */
  function settle(q, ok) {
    lockSearch(false);
    game.answered = true;
    if (ok) game.score++;
    else game.missed.push(q);
    studyLog.record({ kind: logKind(q.kind), key: q.ref, name: q.name, ok });
    if (game.kind === "daily" && !game.practice) keep(DAILY, { day: today(), score: game.score, done: game.i + 1 });
  }
  /** The answer in the panel. tried: false after "I don't know". */
  function tell(q, ok, tried, html, spot) {
    const last = game.i + 1 === game.list.length;
    el.innerHTML = `${count()}
      <h2 class="${ok ? "good" : tried ? "bad" : ""}">${ok ? pick("Right!", "सही!") : !tried ? pick("Here it is", "यह रहा जवाब") : pick("Not quite", "सही नहीं")}</h2>
      ${html}${didYouKnow(q, spot)}
      <div class="sc-row"><button type="button" class="btn" data-next>${last ? pick("See the score", "अंक देखें") : pick("Next", "आगे")}</button></div>`;
    el.scrollTop = 0;
    el.querySelector("[data-next]").focus({ preventScroll: true });
  }
  /** An answer from the four (or two) to choose from; null: "I don't know". */
  function choose(k) {
    const q = game?.list[game.i];
    if (!q?.type || game.answered || (k != null && !q.options[k])) return;
    const ok = k === q.right, target = q.options[q.right], mine = k == null ? null : q.options[k];
    settle(q, ok);
    mark(q, ok ? "#8ff07c" : "#ff9a5a");
    let html;
    if (q.type === "more") {
      const { fmt, note } = MORE[q.kind];
      tags = q.options.map((o, i) => ({ at: middleOf(o), name: `${nameOf(o)}: ${fmt(o.value)}`, color: i === q.right ? "#8ff07c" : COLORS[1] }));
      html = `<table class="qz-two">${[target, q.options[1 - q.right]].map((o) => `<tr><th scope="row">${title(o)}</th><td><b>${esc(fmt(o.value))}</b></td></tr>`).join("")}</table><p class="muted">${pick(...note)}</p>`;
    } else if (q.type === "animal") {
      const f = FACTS[q.id];
      html = `<p>${about(q, "", [])}</p><p class="kd-iucn ${f.iucn}">${pick(...STATUS[f.iucn])}${pick(".", "।")}</p>${mine && !ok ? `<p>${pick(`You picked: ${title(mine)}.`, `आपने चुना: ${title(mine)}।`)}</p>` : ""}`;
    } else {
      const here = { at: middleOf(target), name: nameOf(target), color: "#8ff07c" };
      tags = mine && !ok ? [{ at: middleOf(mine), name: nameOf(mine), color: "#ff9a5a" }, here] : [here];
      html = `<p>${pick(`This is ${title(target)}.`, `यह ${title(target)} है।`)} ${mine && !ok ? pick(`${title(mine)} is marked, too.`, `${title(mine)} भी दिखाया गया है।`) : ""}</p>`;
    }
    tell(q, ok, k != null, html);
    if (q.type !== "animal" && mine && !ok) frameWide(union(marked(), tags.map((t) => t.at)), 1200);
    if (q.type === "animal") frameIndia(app, el);
  }
  const union = (b, points) => points.reduce(([x0, y0, x1, y1], [x, y]) => [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)], b);
  function answer(cell) {
    if (!game || game.answered) return;
    const q = game.list[game.i];
    if (q.type) { if (cell == null) choose(null); return; } // the map is only to look at
    const r = cell == null ? { ok: false, km: null } : judge(app.w, q, cell);
    if (cell != null && r.km == null) { // the sea or another country: not an answer
      const says = el.querySelector(".qz-hint");
      says.textContent = "";
      setTimeout(() => { says.textContent = pick("That is outside India, try again.", "यह भारत के बाहर है, फिर कोशिश करें।"); }, 60);
      return;
    }
    settle(q, r.ok);
    mark(q, r.ok ? "#8ff07c" : "#ff9a5a");
    const said = r.clicked && r.clicked.split(", ").map(placeName).join(", ");
    const spots = q.spots ? spotsNear(q, cell == null ? null : xy(cell), cell == null ? 3 : 1) : [];
    let off = "", from = null;
    if (r.km != null && !r.ok) {
      from = xy(cell);
      const to = xy(r.to), [en, hi] = way(to[0] - from[0], to[1] - from[1]), km = int(r.km);
      off = q.many ? pick(`That was ${esc(said)}. The nearest place is about ${km} km from there, to the ${en}.`, `वह ${esc(said)} था। सबसे पास की ऐसी जगह वहां से लगभग ${km} किमी ${hi} में है।`)
        : pick(`That was ${esc(said)}. ${title(q)} is about ${km} km from there, to the ${en}.`, `वह ${esc(said)} था। ${title(q)} वहां से लगभग ${km} किमी ${hi} में है।`);
      // A state or a district is outlined whole: its name stands in its middle, not at the edge nearest to the click.
      tags = [{ at: from, name: said, color: "#ff9a5a" }, { at: q.many || q.lines ? to : middleOf(q), name: spots[0] ? placeName(spots[0].name) : nameOf(q), color: "#8ff07c" }];
      joined = true;
    } else if (!q.many) tags = [{ at: q.lines && cell != null ? xy(r.to) : middleOf(q), name: nameOf(q), color: "#8ff07c" }];
    tell(q, r.ok, cell != null, `<p>${q.many ? about(q, off, spots) : r.ok ? pick(`That is ${title(q)}.`, `यही ${title(q)} है।`) : `${off} ${q.lines ? pick(`The blue line is the ${title(q)}.`, `नीली रेखा ${title(q)} है।`) : pick(`${title(q)} is outlined.`, `${title(q)} की सीमा दिखाई गई है।`)}`}</p>`, spots[0]);
    const b = marked();
    if (b && !r.ok) frameWide(from ? union(b, [from]) : b, 1100); // both places, with enough around them to know the part of India
  }
  function finish() {
    const b = best(), { kind, score, list, missed, practice } = game, counts = !practice && kind !== "mixed", record = counts && score > (b[kind] ?? 0);
    if (record) keep(BEST, { ...b, [kind]: score });
    unmark();
    const part = score / list.length, best_ = counts ? Math.min(b[kind] ?? 0, list.length) : 0, left = toPractise().length;
    const word = part >= 0.8 ? pick("Excellent!", "बहुत बढ़िया!") : part >= 0.5 ? pick("Well done!", "शाबाश!") : score ? pick("A good start!", "अच्छी शुरुआत!") : pick("That was a hard round.", "यह दौर कठिन था।");
    const next = kind === "daily" && practice ? pick("This was practice: today's score is that of the first try.", "यह अभ्यास था: आज का अंक पहली कोशिश का ही है।")
      : record ? pick("Your best so far.", "अब तक का आपका सर्वश्रेष्ठ।") : best_ > score ? `${pick("Your best is", "आपका सर्वश्रेष्ठ")} ${best_} / ${list.length}.` : score ? "" : pick("Look at the places below, then try again: you will know some of them.", "नीचे की जगहें देखें और फिर खेलें: कुछ अब पहचान में आएंगी।");
    const button = (id, text) => `<button type="button" class="btn" ${id}>${text}</button>`;
    el.innerHTML = `${head(`${pick("Quiz", "प्रश्नोत्तरी")}${practice ? ` · ${pick("Practice", "अभ्यास")}` : ""}`)}<h2>${score} / ${list.length}</h2><p><b>${word}</b> ${next}</p>
      ${missed.length ? `<p><b>${pick("Look at the ones you missed:", "जो छूट गए, उन्हें देखें:")}</b></p><div class="qz-missed">${missed.map((q, i) => `<button type="button" class="chip" data-missed="${i}" aria-pressed="false">${title(q)}</button>`).join("")}</div><div class="qz-look" role="status"></div>` : `<p>${pick("All of them right!", "सब सही!")}</p>`}
      <div class="sc-row">${kind === "practice" ? "" : button(`data-kind="${kind === "daily" ? "mixed" : esc(kind)}"`, pick("Ten others", "दस और सवाल"))}${left ? button(`data-kind="practice"`, pick(`Practise my mistakes (${int(left)})`, `मेरी ग़लतियों का अभ्यास (${int(left)})`)) : ""}${button("data-menu", pick("Another quiz", "दूसरी प्रश्नोत्तरी"))}</div>`;
    game = null;
    missedNow = missed;
    toHeading();
    frameIndia(app, el);
  }
  /** A missed place, by name on the map, with what there is to know of it and a way to its card. */
  function lookAt(q) {
    app.clearSelection();
    app.siteCard?.close();
    mark(q, "#ffcf4d");
    looked = q.type === "more" ? q.options : [q];
    tags = looked.map((o, i) => ({ at: middleOf(o), name: q.type === "more" ? `${nameOf(o)}: ${MORE[q.kind].fmt(o.value)}` : nameOf(o), color: q.type === "more" ? COLORS[i] : "#ffcf4d" }));
    const spot = q.spots ? spotsNear(q, null, 1)[0] : null;
    if (spot) tags = [{ at: [spot.x, spot.y], name: placeName(spot.name), color: "#ffcf4d" }];
    const where = q.state != null ? `, ${esc(placeName(app.w.raw.states[q.state].name))}` : "";
    el.querySelector(".qz-look").innerHTML = `${looked.length === 1 ? `<p><b>${title(q)}</b>${where}</p>` : ""}${didYouKnow(q, spot)}<div class="sc-row">${looked.map((o, i) => `<button type="button" class="btn" data-card="${i}">${
      looked.length > 1 ? pick(`Card of ${title(o)}`, `${title(o)} का कार्ड`) : pick("Open its card", "इसका कार्ड खोलें")}</button>`).join("")}</div>`;
    const look = el.querySelector(".qz-look");
    if (look.getBoundingClientRect().bottom > el.getBoundingClientRect().bottom) look.scrollIntoView({ block: "end" }); // on a phone it opens below the fold
    const b = marked();
    if (b) frameWide(b, 1300);
  }
  /** The card of a place. On a wide screen it has room beside the results; else the quiz makes way for it. */
  function openCard(q) {
    const kind = logKind(CHOICES[q.kind]?.base || q.kind), aside = innerWidth <= 1000 || Boolean(q.id);
    if (aside) close(true);
    if (q.id) return void app.explore.animals.show(q.id);
    app.clearSelection();
    app.siteCard?.close();
    tags = []; // the card's pin has the name
    const site = q.spots ? ["resources", spotsNear(q, null, 1)[0].id] : q.site;
    if (site) app.openSite(...site, { fly: aside, focus: true });
    else if (kind === "cities") app.selectCity(q.ref, { fly: aside });
    else app.selectState(app.w.raw.states[kind === "states" ? q.key : q.state].code, { district: kind === "states" ? null : q.key, fly: aside });
  }
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if ("close" in b.dataset) close();
    else if ("menu" in b.dataset) menu();
    else if ("mystery" in b.dataset) app.explore.mystery.open();
    else if ("games" in b.dataset) app.explore.games.open();
    else if (b.dataset.kind) start(b.dataset.kind);
    else if (b.dataset.opt) choose(+b.dataset.opt);
    else if (b.dataset.missed) { el.querySelectorAll("[data-missed]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); lookAt(missedNow[+b.dataset.missed]); }
    else if (b.dataset.card) openCard(looked[+b.dataset.card]);
    else if ("forget" in b.dataset) { // asked once more before it is done
      if (b.dataset.forget) { studyLog.clear(); menu(); } else { b.dataset.forget = "1"; b.textContent = pick("Really forget all of them?", "सच में सब मिटाएं?"); }
    } else if ("skip" in b.dataset) answer(null);
    else if ("next" in b.dataset) { if (++game.i < game.list.length) ask(); else finish(); }
  });
  el.addEventListener("change", (e) => { if (e.target.value) start(e.target.value); });
  // The keyboard plays from the panel: the arrows already move the map, and Enter answers with what is under the cross.
  const middle = () => { const a = app.visibleArea(); return [(a.x0 + a.x1) / 2, (a.y0 + (app.isMobile() ? el.getBoundingClientRect().top : a.y1)) / 2]; };
  let keys = false; // the cross shows once a key has been used, until the mouse or a finger is
  const asking = () => isOpen && game && !game.answered && !game.list[game.i].type;
  document.addEventListener("keydown", (e) => {
    if (isOpen && game?.list[game.i].type && /^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) return choose(+e.key - 1);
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
  /** Open the quiz; kind: begin at once ("states", "name_rivers", "districts:7", "daily", "mixed", "practice" …; one of GROUPS), else the menu. */
  function open(kind = null) {
    const known = typeof kind === "string" && (KINDS.has(kind) || /^districts:\d+$/.test(kind) || ["daily", "mixed", "practice"].includes(kind));
    if (isOpen) opened();
    else {
      // The address keeps the map as it was: a reload shows that, not a map without names, and closing the quiz goes back to it
      // (its lens, two lenses side by side, a comparison, an open card, the view).
      app.explore?.leave();
      app.explore?.mystery.close(); // it holds the address, too
      app.hash.hold();
      before = { lens: app.state.lens?.id ?? null, clean: app.state.clean, resources: app.state.showResources, layers: app.ui.mapToggles().filter((t) => t.on).map((t) => t.id) };
      opened();
      isOpen = true;
      app.setMode(null); // on a phone an open advisor or City View would cover the quiz
      app.clearSelection();
      app.siteCard?.close();
      app.setLens(null);
      app.setClean(true);
      app.state.quiet = true;
      app.state.onClick = onClick;
      el.hidden = false;
      document.body.classList.add("guide-on", "quiz-on");
      menu();
    }
    return known ? start(kind) : Promise.resolve();
  }
  /** aside: something else opens in its place, so only the lens, the layers and the names come back. */
  function close(aside = false) {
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
    app.setShowResources(before.resources);
    app.ui.setMapLayers(before.layers);
    document.body.classList.remove("guide-on", "quiz-on");
    if (aside === true && before.lens && !app.state.lens) app.setLens(before.lens);
    app.hash.release(aside !== true);
  }
  return { open, close, get isOpen() { return isOpen; } };
}
