// "Mystery district of the day": one hidden district, the same for everyone until midnight in India, and six guesses. A guess is typed, or
// pressed on the map and confirmed. Each miss says how far the answer is, in which direction and whether that is closer, colours the
// district on the map, and opens a clue. At the end the district's card opens, and the coloured squares can be shared. The rules and the
// clues: mysteryModel.js. The day's guesses stay in this browser (localStorage), so a reload goes on with them; the result goes into the
// study log (app/studyLog.js): the same days in a row as the quiz, and a district that was not found is among the mistakes to practise.
// Address: #mystery=today. It stands still while the game is open, so that it never names the answer.
import { esc, int } from "../../format.js";
import { copyText } from "../../app/share.js";
import { dayInIndia, studyLog } from "../../app/studyLog.js";
import { addNames, lang, pick, placeName } from "../../i18n/index.js";
import { refocus } from "../../ui/infoPanel.js";
import { textScale } from "../../ui/bigText.js";
import { cellsOfAll, cluesFor, districtOf, findDistricts, guessable, heatOf, heats, judgeGuess, middleOf, numberOf, readDay, shareText, TRIES } from "./mysteryModel.js";
import { way } from "./quizModel.js";
import { keepMap } from "./showStep.js";
import { closeButton, frameBox, frameIndia, isTouch } from "./touch.js";

const STORE = "bharatvarsh.mystery";
const FILES = ["wonders", "heritage", "nature", "mountains", "towns"]; // what the clue "What is there" is made of

export function setup(app, { opened }) {
  if (!document.getElementById("mystery-css")) document.head.append(Object.assign(document.createElement("link"), { id: "mystery-css", rel: "stylesheet", href: new URL("../../../css/mystery.css", import.meta.url).href }));
  const el = document.createElement("section");
  el.className = "panel guide mystery";
  el.hidden = true;
  el.dataset.en = ""; // in both languages already
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", pick("Mystery district", "रहस्यमय ज़िला"));
  document.body.appendChild(el);

  let isOpen = false, before = null, token = 0, memory = null; // memory: the day's record where the storage is blocked
  let cells = null, rows = null, files = {}, all = []; // of the map, made once
  let game = null; // {day, answer, guesses: [judgeGuess()], gaveUp, clues}
  let chosen = null, found = [], at = -1; // the district in the box, the suggestions and the one the arrows are on

  const load = (day) => { let t = null; try { t = localStorage.getItem(STORE); } catch { /* blocked */ } return readDay(memory ?? t, day); };
  const save = () => {
    const text = JSON.stringify({ day: game.day, codes: game.guesses.map((g) => app.w.raw.counties[g.k].code), gaveUp: game.gaveUp, over: over(), won: won() });
    try { localStorage.setItem(STORE, text); memory = null; } catch { memory = text; }
  };
  const won = () => game.guesses.some((g) => g.ok);
  const over = () => game.gaveUp || won() || game.guesses.length >= TRIES;
  const nameOf = (k) => placeName(app.w.raw.counties[k].name);
  const stateIndex = (k) => app.w.raw.states.findIndex((s) => s.code === app.w.raw.counties[k].state);
  const stateOf = (k) => placeName(app.w.raw.states[stateIndex(k)].name);

  /** The row in the quiz's menu, with how today went. */
  function row() {
    let d = null;
    try { d = JSON.parse(memory ?? localStorage.getItem(STORE) ?? "null"); } catch { /* blocked or broken: as if not played */ }
    const n = d?.day === dayInIndia() && Array.isArray(d.codes) ? d.codes.length : 0, badge = d?.day !== dayInIndia() || (!n && !d.over) ? "" : d.over ? `${pick("Today", "आज")} ${d.won ? n : "X"}/${TRIES}` : pick(`${n} of ${TRIES} guesses`, `${TRIES} में ${n} कोशिशें`);
    return `<button type="button" class="wl-step" data-mystery><span><b>${pick("Mystery district of the day", "आज का रहस्यमय ज़िला")}</b><small>${pick("One hidden district, six guesses, a clue after each miss", "एक छिपा ज़िला, छह कोशिशें, हर चूक पर एक सुराग")}</small></span>${badge ? `<span class="qz-best">${badge}</span>` : ""}</button>`;
  }

  // --- the panel ------------------------------------------------------------------------------------------------------
  const head = () => `${closeButton(["Leave the game", "खेल छोड़ें"])}<div class="gd-kind">${pick("Mystery district", "रहस्यमय ज़िला")}${game ? ` #${numberOf(game.day)}` : ""}</div>`;
  /** A guess in a row: its place, and the distance with an arrow. i: its number from 0. */
  function guessRow(g, i) {
    const last = game.guesses[i - 1], [en, hi] = way(Math.cos(g.angle), Math.sin(g.angle));
    const trend = !last || g.ok || g.km === last.km ? "" : g.km < last.km ? ` · ${pick("closer", "और पास")}` : ` · ${pick("farther", "और दूर")}`;
    return `<li style="--c:${heatOf(g).color}"><b>${i + 1}</b><span><b>${esc(nameOf(g.k))}</b><small>${esc(stateOf(g.k))}</small></span><span class="my-far">${g.ok ? `<b>${pick("Found!", "मिल गया!")}</b>`
      : `<b>${int(g.km)} ${pick("km", "किमी")}</b> <span class="my-arrow" aria-hidden="true" style="transform:rotate(${Math.round((g.angle * 180) / Math.PI)}deg)">➜</span><small>${pick(en, hi)}${trend}</small>`}</span></li>`;
  }
  const guessList = () => (game.guesses.length ? `<ol class="my-rows" aria-label="${pick("Your guesses, the newest first", "आपकी कोशिशें, नई सबसे ऊपर")}">${game.guesses.map(guessRow).reverse().join("")}</ol>` : "");
  const key = () => `<p class="my-key">${pick("Distance to the answer:", "जवाब से दूरी:")} ${heats().slice(1).map((h) => `<span>${h.square} ${pick(...h.name)}</span>`).join(" ")}</p>`;

  /** say: what the last guess came to, or what is wrong with it. */
  function ask(say = "", focus = true) {
    const n = game.guesses.length, left = TRIES - n, open = game.clues.slice(0, n).map((c, i) => ({ ...c, i })).reverse(), next = game.clues[n];
    chosen = null; found = []; at = -1;
    el.innerHTML = `${head()}<h2 tabindex="-1">${n ? pick(left === 1 ? "The last guess" : `${left} guesses left`, left === 1 ? "आख़िरी कोशिश" : `${left} कोशिशें बाक़ी`) : pick("Which district is hidden today?", "आज कौन-सा ज़िला छिपा है?")}</h2>
      ${n ? "" : `<p>${pick("It is the same for everyone until midnight in India. You have six guesses: each miss shows how far away the answer is and in which direction, and opens a clue.", "भारत में आधी रात तक यह सबके लिए एक ही है। आपके पास छह कोशिशें हैं: हर चूक पर पता चलता है कि जवाब कितनी दूर और किस दिशा में है, और एक सुराग खुलता है।")}</p>`}
      <form class="my-form"><input type="text" id="my-input" role="combobox" aria-expanded="false" aria-controls="my-list" aria-autocomplete="list" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="go"
        aria-label="${pick("Name of a district", "ज़िले का नाम")}" placeholder="${pick("Type a district", "ज़िला लिखें")}"><button type="submit" class="btn">${pick("Guess", "यही है")}</button></form>
      <ul class="my-list" id="my-list" role="listbox" aria-label="${pick("Districts", "ज़िले")}"></ul>
      <p class="my-say" role="status">${esc(say)}</p>
      <p class="muted">${isTouch() ? pick("Or tap a district on the map, then “Guess”.", "या नक्शे पर ज़िले को छुएं, फिर “यही है” दबाएं।") : pick("Or click a district on the map, then “Guess”.", "या नक्शे पर ज़िले पर क्लिक करें, फिर “यही है” दबाएं।")}</p>
      ${guessList()}
      ${n ? `<dl class="my-clues">${open.map((c) => `<dt>${pick(`Clue ${c.i + 1}`, `सुराग ${c.i + 1}`)}: ${esc(c.title)}</dt><dd>${esc(c.text)}</dd>`).join("")}${next ? `<dt class="next">${pick("Next clue:", "अगला सुराग:")} ${esc(next.title)}</dt>` : ""}</dl>${key()}
      <button type="button" class="my-give" data-give>${pick("Give up and see the answer", "हार मानें और जवाब देखें")}</button>` : ""}`;
    el.scrollTop = 0;
    if (focus) el.querySelector(isTouch() ? "h2" : "#my-input").focus({ preventScroll: true }); // on a phone the keyboard would cover the map
    if (n && app.isMobile()) frameIndia(app, el); // the panel has grown over the south of India
    app.requestDraw();
  }
  /** The end: the answer, its clues, the squares to share, and its card beside the panel where there is room. */
  function finish(focus = true) {
    const k = game.answer, ok = won(), n = game.guesses.length, days = studyLog.stats().days;
    const word = !ok ? pick("Not found this time", "इस बार नहीं मिला") : n === 1 ? pick("At the first guess!", "पहली ही कोशिश में!") : n <= 3 ? pick("Excellent!", "बहुत बढ़िया!") : pick("You found it!", "आपने ढूंढ लिया!");
    el.innerHTML = `${head()}<h2 tabindex="-1" class="${ok ? "good" : ""}">${word}</h2>
      <p>${pick(`It is <b>${esc(nameOf(k))}</b>, ${esc(stateOf(k))}.`, `यह <b>${esc(nameOf(k))}</b>, ${esc(stateOf(k))} है।`)}</p>
      ${n ? `<div class="my-squares" role="img" aria-label="${pick(`${ok ? n : "None"} of ${TRIES} guesses`, `${TRIES} में ${ok ? n : "कोई नहीं"}`)}">${game.guesses.map((g) => heatOf(g).square).join("")}</div>` : ""}
      <div class="sc-row">${n ? `<button type="button" class="btn" data-share>${pick("Share the squares", "परिणाम साझा करें")}</button>` : ""}<button type="button" class="btn" data-card>${pick("Open its card", "इसका कार्ड खोलें")}</button></div>
      <p class="my-say" role="status"></p>
      <p>${days > 1 ? `${pick(`${days} days in a row, with the quiz.`, `प्रश्नोत्तरी के साथ लगातार ${days} दिन।`)} ` : ""}${pick("The next district comes at midnight in India.", "अगला ज़िला भारत में आधी रात को आएगा।")}</p>
      ${guessList()}<dl class="my-clues">${game.clues.map((c) => `<dt>${esc(c.title)}</dt><dd>${esc(c.text)}</dd>`).join("")}</dl>
      <div class="sc-row"><button type="button" class="btn" data-quiz>${pick("Play a quiz", "प्रश्नोत्तरी खेलें")}</button></div>`;
    el.scrollTop = 0;
    app.state.onClick = null; // the map opens cards again
    app.setHighlight({ cells: new Set(cells[k]), color: "#8ff07c" });
    const points = [k, ...game.guesses.map((g) => g.k)].map((d) => middleOf(app.w, cells, d, rows)), xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
    const grow = Math.max(160, (900 - Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))) / 2);
    if (innerWidth > 1000) app.selectState(stateIndex(k), { district: k }); // on a smaller screen the card would lie over the result: the button opens it
    frameBox(app, el, [Math.min(...xs) - grow, Math.min(...ys) - grow, Math.max(...xs) + grow, Math.max(...ys) + grow]);
    if (focus) el.querySelector("h2").focus({ preventScroll: true });
  }

  // --- guessing ----------------------------------------------------------------------------------------------------------
  const input = () => el.querySelector("#my-input");
  const say = (text) => { const p = el.querySelector(".my-say"); if (p) p.textContent = text; };
  function suggest(list) {
    found = list;
    at = -1;
    const box = input();
    el.querySelector(".my-list").innerHTML = list.map((d, i) => `<li role="option" id="my-${i}" data-k="${i}" aria-selected="false">${esc(d.name)} <small>${esc(d.state)}</small></li>`).join("");
    box.setAttribute("aria-expanded", String(list.length > 0));
    box.removeAttribute("aria-activedescendant");
  }
  /** Put a district into the box; "Guess" then takes it. */
  function choose(d) {
    suggest([]);
    chosen = d;
    input().value = `${d.name}, ${d.state}`;
    say("");
    app.setHighlight({ cells: new Set(cells[d.k]), color: "#ffe08a" });
  }
  function guess() {
    if (!chosen) { // typed and sent: the only district of that text, or the one the arrows are on
      const text = input().value, l = found.length ? found : findDistricts(all, text), one = at >= 0 ? l[at] : l.length === 1 ? l[0] : null;
      if (one) return choose(one);
      if (l.length) suggest(l);
      return say(!text.trim() ? pick("Type the name of a district, or pick one on the map.", "ज़िले का नाम लिखें, या नक्शे पर चुनें।") : l.length ? pick("Which of these?", "इनमें से कौन-सा?") : pick("No district of that name on this map.", "इस नक्शे में इस नाम का ज़िला नहीं है।"));
    }
    const { k } = chosen;
    if (game.guesses.some((g) => g.k === k)) return say(pick("You have guessed that one already.", "यह आप पहले ही बता चुके हैं।"));
    const g = judgeGuess(app.w, cells, rows, k, game.answer);
    game.guesses.push(g);
    app.setHighlight(null);
    end() || ask(pick(`${nameOf(k)}: the answer is about ${int(g.km)} km to the ${way(Math.cos(g.angle), Math.sin(g.angle))[0]}.`, `${nameOf(k)}: जवाब लगभग ${int(g.km)} किमी ${way(Math.cos(g.angle), Math.sin(g.angle))[1]} में है।`));
  }
  /** Keep the guesses; when the game is over, write it down and show the answer. */
  function end() {
    save();
    if (!over()) return false;
    const c = app.w.raw.counties[game.answer];
    studyLog.record({ kind: "districts", key: c.code, name: c.name, ok: won() });
    finish();
    return true;
  }
  function onClick({ cell }) {
    if (!game || over()) return;
    const k = cell >= 0 && app.w.raw.owner[cell] >= 0 ? app.w.raw.county[cell] : -1, d = all.find((x) => x.k === k);
    d ? choose(d) : say(pick("There is no district to guess there.", "वहां चुनने के लिए कोई ज़िला नहीं है।"));
  }
  async function share() {
    const text = shareText(game.guesses, game.day, `${location.origin}${location.pathname}#mystery=today`);
    if (isTouch() && navigator.share) {
      try { await navigator.share({ text }); return; } catch (err) { if (err.name === "AbortError") return; } // closed by the reader; else copy it
    }
    say((await copyText(text)) ? pick("Copied: paste it where you like.", "कॉपी हो गया: जहां चाहें चिपकाएं।") : pick("This browser does not allow copying.", "यह ब्राउज़र कॉपी नहीं करने देता।"));
  }

  el.addEventListener("submit", (e) => { e.preventDefault(); guess(); });
  el.addEventListener("input", (e) => {
    if (e.target.id !== "my-input") return;
    if (chosen) app.setHighlight(null);
    chosen = null;
    say("");
    suggest(findDistricts(all, e.target.value));
  });
  el.addEventListener("keydown", (e) => {
    if (e.target.id !== "my-input" || !found.length) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (e.key === "Escape") { e.stopPropagation(); suggest([]); }
    if (!step) return;
    e.preventDefault();
    at = (at + step + found.length + (at < 0 && step < 0 ? 1 : 0)) % found.length;
    el.querySelectorAll(".my-list li").forEach((li, i) => li.setAttribute("aria-selected", String(i === at)));
    input().setAttribute("aria-activedescendant", `my-${at}`);
  });
  el.addEventListener("click", (e) => {
    const li = e.target.closest(".my-list li"), b = e.target.closest("button");
    if (li) { choose(found[+li.dataset.k]); return void el.querySelector("[type=submit]").focus({ preventScroll: true }); }
    if (!b) return;
    if ("close" in b.dataset) close();
    else if ("share" in b.dataset) share();
    else if ("quiz" in b.dataset) app.explore.quiz.open();
    else if ("card" in b.dataset) { const k = game.answer; if (innerWidth <= 1000) close(); app.selectState(stateIndex(k), { district: k, fly: innerWidth <= 1000 }); }
    else if ("give" in b.dataset) { // asked once more before it is done
      if (b.dataset.give) { game.gaveUp = true; app.setHighlight(null); end(); } else { b.dataset.give = "1"; b.textContent = pick("Really give up for today?", "सच में आज के लिए हार मानें?"); }
    }
  });

  // --- on the map: every guessed district in its colour, with its number and an arrow towards the answer -----------------
  app.registerOverlay({
    id: "mystery-guesses", z: 40, space: "world",
    draw(ctx) {
      if (!isOpen || !game) return;
      const { grid } = app.w;
      for (const g of game.guesses) {
        ctx.beginPath();
        for (const c of cells[g.k]) grid.corners.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](grid.cx(c) + x, grid.cy(c) + y));
        ctx.globalAlpha = 0.72;
        ctx.fillStyle = heatOf(g).color;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
  });
  app.registerOverlay({
    id: "mystery-marks", z: 118, space: "screen",
    draw(ctx, cam) {
      if (!isOpen || !game) return;
      const z = textScale(), r = 11 * z;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const marks = game.guesses.map((g, i) => [g, String(i + 1)]);
      if (over() && !won()) marks.push([{ k: game.answer, ok: true }, "★"]);
      marks.forEach(([g, text]) => {
        const [x, y] = cam.toScreen(...middleOf(app.w, cells, g.k, rows));
        if (!g.ok) { // the arrow, outside the disc
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(g.angle);
          ctx.beginPath();
          ctx.moveTo(r + 13 * z, 0); ctx.lineTo(r + 1, -8 * z); ctx.lineTo(r + 1, 8 * z); ctx.closePath();
          ctx.fillStyle = heatOf(g).color; ctx.strokeStyle = "#10141c"; ctx.lineWidth = 2;
          ctx.stroke(); ctx.fill();
          ctx.restore();
        }
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 7);
        ctx.fillStyle = "#10141c"; ctx.fill();
        ctx.lineWidth = 2.5; ctx.strokeStyle = heatOf(g).color; ctx.stroke();
        ctx.font = `700 ${13 * z}px system-ui, sans-serif`;
        ctx.fillStyle = "#fff";
        ctx.fillText(text, x, y + 1);
      });
    },
  });

  // --- opening and closing ---------------------------------------------------------------------------------------------------
  async function open() {
    opened();
    if (!isOpen) {
      before = keepMap(app);
      isOpen = true;
      app.setMode(null); // on a phone an open advisor or City View would cover the game
      app.clearSelection();
      app.siteCard.close();
      app.setLens(null, { remember: false });
      app.ui.setMapLayers([]);
      app.setShowResources(false);
      app.hash.hold(); // with #mystery=today in it: the card at the end must not put the answer there
      app.state.onClick = onClick;
      el.hidden = false;
      document.body.classList.add("guide-on", "mystery-on");
    }
    const me = ++token, day = dayInIndia();
    game = null;
    el.innerHTML = `${head()}<h2>${pick("Loading…", "लोड हो रहा है…")}</h2>`;
    const quiet = (p) => Promise.resolve(p).catch(() => null);
    const [counties, hi, ...rest] = await Promise.all([quiet(app.loadCounties()), lang() === "hi" ? quiet(app.loadData("names_hi")) : null, ...FILES.map((f) => quiet(app.loadData(f)))]);
    if (me !== token || !isOpen) return;
    if (!counties) { el.querySelector("h2").textContent = pick("The districts could not be loaded. Try again.", "ज़िले लोड नहीं हुए। फिर कोशिश करें।"); return; }
    if (!cells) {
      cells = cellsOfAll(app.w);
      rows = counties.rows.map((r) => Object.fromEntries(counties.columns.map((c, i) => [c, r[i]])));
    }
    if (hi) addNames(hi.districts.map((t, k) => [app.w.raw.counties[k]?.name, t])); // a link may be faster than the page's own Hindi names
    all = guessable(app.w, rows);
    files = Object.fromEntries(FILES.map((f, i) => [f, rest[i]]));
    const answer = districtOf(app.w, day, cells), kept = load(day), at_ = new Map(app.w.raw.counties.map((c, k) => [c.code, k]));
    game = { day, answer, gaveUp: kept.gaveUp, clues: cluesFor(app.w, cells, rows, files, answer),
      guesses: kept.codes.filter((c) => at_.has(c)).map((c) => judgeGuess(app.w, cells, rows, at_.get(c), answer)) };
    if (over()) return finish();
    ask();
    frameIndia(app, el);
  }
  function close() {
    if (!isOpen) return;
    isOpen = false;
    token++;
    game = null;
    if (el.contains(document.activeElement)) refocus(document.getElementById("btn-explore"));
    el.hidden = true;
    app.state.onClick = null;
    app.setHighlight(null);
    document.body.classList.remove("guide-on", "mystery-on");
    app.hash.release(false);
    before();
    app.requestDraw();
  }
  app.hash.register("mystery", {
    get: () => (isOpen ? "today" : null),
    set(v) {
      if (!v) return close();
      if (!isOpen) app.extensions ? open() : app.on("extensions", () => { open(); });
    },
  });
  return { open, close, row, get isOpen() { return isOpen; }, get inStory() { return isOpen; } };
}
