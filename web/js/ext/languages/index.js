// "Hear the languages": with the Main language lens on, a press on a place plays hello, water and the name of its state in the language most
// people there speak, each written in its own script. One word can also be played in every language in turn, and the map shows it written in all of them.
// The sounds are recordings by volunteers, played straight from Wikimedia Commons (voices.json has each one's address, speaker, licence and
// page), which refuses to let a cloud machine copy them. Nothing is asked of it before a press. Where nobody has
// recorded a language the page says so. Address: #hear=all, #hear=telugu, #hear=telugu.TS. The rules are in model.js.
import { esc } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { refocus } from "../../ui/infoPanel.js";
import { textScale } from "../../ui/bigText.js";
import { drawn, lang, pick, placeName } from "../../i18n/index.js";
import { LABEL_FONT } from "../../world.js";
import { closeButton, frameIndia, isTouch } from "../explore/touch.js";
import { keepMap } from "../explore/showStep.js";
import { languageOf, playlist, readAddress, readVoices, rowsOf, stateLanguages, tourOf } from "./model.js";

const GAP = 350; // ms between two words
const SCRIPTS = `${LABEL_FONT}, "Noto Sans", "Nirmala UI", sans-serif`; // the browser takes each letter from a font that has it

export function setup(app, { opened }) {
  const L = lang() === "hi" ? "hi" : "en", shut = closeButton(["Close the languages", "भाषाएं बंद करें"]);
  let css = null, el = null, isOpen = false, before = null, token = 0, wanted = null;
  let voices = null, rows = null, spoken = null, labels = null; // voices.json; the districts; state (abbr) → its language, and where its name stands
  let at = null; // what the card shows: {lang (of voices.json) or null, found (languageOf), state (abbr), place}
  let word = "water", tour = null; // the word written on the map; the languages it is being played in
  let playing = null, timer = 0, queue = [], missed = 0; // missed: recordings in a row that did not play
  const sound = new Audio();
  sound.preload = "none";

  const states = app.w.raw.states, stateOf = (abbr) => states.find((s) => s.abbr === abbr);
  const btn = (attrs, text, cls = "btn") => `<button type="button" class="${cls}" ${attrs}>${text}</button>`;
  const meaning = (r) => (r.key === "state" ? placeName(stateOf(r.state)?.name || r.state) : r[L]);

  // --- sound ---------------------------------------------------------------------------------------------------------
  /** Plays the recordings of a list [{id, item}] one after another. Must start in the press itself: phones allow sound only then. */
  function play(list, done = null) {
    stop();
    queue = list.slice();
    missed = 0;
    next(done);
  }
  function next(done) {
    const q = queue.shift();
    if (!q) { playing = null; mark(); done?.(); return; }
    playing = q.id;
    q.begin?.();
    mark();
    const over = (failed) => {
      sound.onended = sound.onerror = null;
      missed = failed ? missed + 1 : 0;
      if (failed && (missed > 1 || !queue.length)) { stop(); tour = null; fill(); app.ui.toast?.(pick("The sound could not be played. It comes from Wikimedia Commons, which did not answer.", "आवाज़ नहीं चल सकी। यह Wikimedia Commons से आती है, जिसने जवाब नहीं दिया।")); return; }
      timer = setTimeout(() => next(done), GAP);
    };
    sound.onended = () => over(false);
    sound.onerror = () => over(true);
    sound.src = q.item.sound;
    sound.play().catch((err) => { if (err.name !== "AbortError" && sound.onerror) over(true); });
  }
  function stop() {
    clearTimeout(timer);
    sound.onended = sound.onerror = null;
    sound.pause();
    queue = [];
    playing = null;
    mark();
  }
  function mark() {
    el?.querySelectorAll("[data-say]").forEach((b) => b.classList.toggle("on", b.dataset.say === playing));
    if (isOpen) app.requestDraw();
  }

  // --- the panel -------------------------------------------------------------------------------------------------------
  const wordRow = (r) => {
    if (!r.item) return `<div class="lv-row lv-none"><span><b>${esc(meaning(r))}</b><small>${pick("no free recording yet", "अभी कोई मुक्त रिकॉर्डिंग नहीं")}</small></span></div>`;
    const id = `${at.lang.id}/${r.key}`;
    return `<div class="lv-row"><button type="button" data-say="${id}" aria-label="${esc(`${pick("Play", "सुनें")}: ${meaning(r)}, ${r.item.latin}`)}">${icon("play", "▶", { size: 13 })}<span><b lang="${langTag(at.lang)}" dir="auto">${esc(r.item.text)}</b><small>${esc(r.item.latin)} · ${esc(meaning(r))}</small></span></button></div>`;
  };
  const langTag = (l) => ({ hindi: "hi", bengali: "bn", marathi: "mr", telugu: "te", tamil: "ta", gujarati: "gu", urdu: "ur", kannada: "kn", odia: "or", malayalam: "ml", punjabi: "pa", assamese: "as", maithili: "mai", bhojpuri: "bho", santali: "sat", nepali: "ne", gondi: "gon", konkani: "kok", tulu: "tcy", manipuri: "mni", ho: "hoc", sanskrit: "sa" })[l.id] || "";
  const nameOf = (l) => l[L];
  const join = `<a href="https://lingualibre.org/" target="_blank" rel="noopener">Lingua Libre</a>`;

  function card() {
    if (!at) return `<p class="lv-hint">${isTouch() ? pick("Tap a place on the map to hear its language.", "किसी जगह की भाषा सुनने के लिए नक्शे पर उसे छुएं।") : pick("Press a place on the map to hear its language.", "किसी जगह की भाषा सुनने के लिए नक्शे पर उसे दबाएं।")}</p>`;
    const f = at.found, where = f ? pick(`${placeName(at.place)}: the mother tongue of ${f.share}`, `${placeName(at.place)}: ${f.share} लोगों की मातृभाषा`) : "";
    if (!f && !at.lang) return `<h3>${esc(placeName(at.place))}</h3><p>${pick("The Census of 2011 has no figures on languages for this place.", "2011 की जनगणना में इस जगह की भाषाओं के आंकड़े नहीं हैं।")}</p>`;
    if (!at.lang) return `<h3>${esc(drawn(f.name))}</h3><p class="muted">${esc(where)}</p>
      <p>${pick(`Nobody has given a free recording of this language yet, so there is nothing to hear. Do you speak it? You can record it at ${join}.`, `इस भाषा की कोई मुक्त रिकॉर्डिंग अभी किसी ने नहीं दी है, इसलिए यहां सुनने को कुछ नहीं है। क्या आप यह भाषा बोलते हैं? आप इसे ${join} पर रिकॉर्ड कर सकते हैं।`)}</p>`;
    const title = `<h3>${esc(nameOf(at.lang))} <span lang="${langTag(at.lang)}" dir="auto">${at.lang.own === nameOf(at.lang) || (at.lang.id === "hindi" && L === "hi") ? "" : esc(at.lang.own)}</span></h3>`;
    if (tour) return title + wordRow({ key: word, ...voices.wordById.get(word), item: at.lang.words[word] }); // one word after another: the card stays small
    const r = rowsOf(voices, at.lang, at.state), all = [...r.first, ...r.more].filter((x) => x.item);
    const note = f?.tongue ? pick(`Most people here named ${f.tongue} as their mother tongue, which the Census counts under ${f.name}. It has no free recording yet.`, `यहां ज़्यादातर लोगों ने अपनी मातृभाषा ${drawn(f.tongue)} बताई, जिसे जनगणना ${drawn(f.name)} में गिनती है। उसकी कोई मुक्त रिकॉर्डिंग अभी नहीं है।`)
      : f?.under ? pick(`The Census counts it under ${f.under}.`, `जनगणना इसे ${drawn(f.under)} में गिनती है।`) : "";
    const few = all.length < 6 ? `<p class="muted">${pick(`Few words of this language have a free recording. Speakers can add more at ${join}.`, `इस भाषा के कम ही शब्दों की मुक्त रिकॉर्डिंग है। इसके बोलने वाले ${join} पर और जोड़ सकते हैं।`)}</p>` : "";
    const by = new Map();
    for (const x of all) (by.get(x.item.voice) || by.set(x.item.voice, []).get(x.item.voice)).push(x);
    return `${title}${where ? `<p class="muted">${esc(where)}</p>` : ""}${note ? `<p class="muted">${esc(note)}</p>` : ""}
      ${r.first.map(wordRow).join("")}<div class="lv-more">${r.more.map(wordRow).join("")}</div>${few}
      <details class="lv-by"><summary>${pick("Who is speaking", "कौन बोल रहा है")}</summary>${[...by].map(([who, list]) => `<p><b dir="auto">${esc(who.replace("(recorded by", pick("(recorded by", "(रिकॉर्डिंग:")))}</b><br>${list.map((x) => `<a href="${esc(x.item.page)}" target="_blank" rel="noopener">${esc(meaning(x))}</a> (${licence(x.item.licence)})`).join(", ")}</p>`).join("")}
        <p class="muted">${pick(`Recorded by volunteers for ${join} and played whole from Wikimedia Commons, an outside service that sees your IP address when you press play.`, `स्वयंसेवकों ने ${join} के लिए रिकॉर्ड किया। आवाज़ सीधे Wikimedia Commons से आती है, एक बाहरी सेवा जिसे सुनते समय आपका IP पता दिखता है।`)}</p></details>`;
  }
  const licence = (name) => (voices.licences[name] ? `<a href="${esc(voices.licences[name])}" target="_blank" rel="noopener">${esc(name)}</a>` : esc(name));

  function fill() {
    if (!el || !isOpen) return;
    const focus = el.contains(document.activeElement) ? document.activeElement : null, key = focus && ["say", "tour", "lang", "word"].find((k) => k in focus.dataset);
    const value = key && focus.dataset[key], who = el.querySelector(".lv-by")?.open, n = tourOf(voices, word).length;
    el.innerHTML = `${shut}<div class="gd-kind">${pick("Hear the languages", "भाषाएं सुनिए")}</div>
      <div class="lv-card" aria-live="polite">${card()}</div>
      <label class="lv-pick">${pick("Language", "भाषा")} <select data-lang><option value="">${pick("choose one", "एक चुनें")}</option>${voices.languages.map((l) => `<option value="${l.id}"${l === at?.lang ? " selected" : ""}>${esc(nameOf(l))}${l.own === nameOf(l) ? "" : ` · ${esc(l.own)}`}</option>`).join("")}</select></label>
      <div class="lv-tour"><label class="lv-pick">${pick("One word, all over India", "एक शब्द, पूरे भारत में")} <select data-word>${voices.words.filter((w) => w.shared).map((w) => `<option value="${w.id}"${w.id === word ? " selected" : ""}>${esc(w[L])}</option>`).join("")}</select></label>
      ${btn("data-tour", `${icon(tour ? "pause" : "play", tour ? "❚❚" : "▶", { size: 12 })} ${tour ? pick("Stop", "रोकें") : pick(`Play it in ${n} languages`, `${n} भाषाओं में सुनें`)}`, "btn st-main")}</div>`;
    if (who && el.querySelector(".lv-by")) el.querySelector(".lv-by").open = true;
    if (key) el.querySelector(`[data-${key}="${CSS.escape(value)}"]`)?.focus({ preventScroll: true });
    mark();
    app.hash.update();
    app.requestDraw();
  }

  /** A place was pressed: district j of state i. */
  function place(i, j) {
    tour = null;
    const d = rows[j], found = d && languageOf(voices, d);
    at = { lang: found?.voice || null, found, state: states[i].abbr, place: d?.name.replace(/ \(no district data\)$/, "") || states[i].name };
    say();
  }
  /** A language was chosen from the list: its own state's name, and no place. */
  function choose(l, state = null, loud = true) {
    tour = null;
    at = l ? { lang: l, found: null, state, place: "" } : null;
    say(loud);
  }
  function say(loud = true) {
    stop();
    if (at?.lang && loud) play(playlist(rowsOf(voices, at.lang, at.state)).map((r) => ({ id: `${at.lang.id}/${r.key}`, item: r.item })));
    fill();
    el.scrollTop = 0;
  }
  function startTour() {
    if (tour) { tour = null; stop(); return fill(); }
    const list = tourOf(voices, word);
    tour = list;
    play(list.map((l) => ({ id: `${l.id}/${word}`, item: l.words[word], begin: () => { at = { lang: l, found: null, state: null, place: "" }; fill(); } })), () => { tour = null; fill(); });
  }

  // --- on the map --------------------------------------------------------------------------------------------------------
  app.registerOverlay({
    id: "languages-words", z: 108, space: "screen",
    draw(ctx, cam) {
      if (!isOpen || !voices) return;
      const z = textScale(), put = [], now = playing?.split("/") || [];
      const list = states.map((s) => ({ s, l: voices.byId.get(spoken.get(s.abbr)), at: labels.get(s.abbr) })).filter((x) => x.l?.words[word] && x.at);
      // the one that is heard first, then the large states: the small ones give way
      for (const { l, at: p } of list.sort((a, b) => (b.l.id === now[0]) - (a.l.id === now[0]) || b.at.size - a.at.size)) {
        const on = l.id === now[0] && now[1] === word, size = (on ? 21 : 15) * z, text = l.words[word].text;
        ctx.font = `600 ${size}px ${SCRIPTS}`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        const [x, y0] = cam.toScreen(p.x, p.y), y = y0 + 14 * z, w = ctx.measureText(text).width / 2 + 3, h = size * 0.7;
        // the same word of the same language is not written again close by
        const near = (q, m) => x - w - m < q[2] && x + w + m > q[0] && y - h - m < q[3] && y + h + m > q[1];
        if (put.some((q) => near(q, q.l === l ? 45 * z : 0))) continue;
        put.push(Object.assign([x - w, y - h, x + w, y + h], { l }));
        ctx.lineJoin = "round"; ctx.lineWidth = 4; ctx.strokeStyle = "rgba(12,16,26,.88)"; ctx.strokeText(text, x, y);
        ctx.fillStyle = on ? "#ffd76a" : "#fff6df"; ctx.fillText(text, x, y);
      }
    },
  });
  const indexAt = (cell) => (cell >= 0 && app.w.raw.owner[cell] >= 0 ? { i: app.w.raw.owner[cell], j: app.w.raw.county[cell] } : null);
  app.registerStaticLayer({
    id: "languages-hit", z: 1e3, draw() {},
    hit: (x, y) => (isOpen && rows ? indexAt(app.w.grid.cellAt(x, y)) : null),
    tooltip({ j, i }) {
      const d = rows[j], f = d && languageOf(voices, d);
      return `<b>${esc(placeName(d?.name || states[i].name))}</b><br>${f ? `${esc(f.voice ? nameOf(f.voice) : drawn(f.name))} ${f.share}${f.voice ? "" : ` · ${pick("no recording", "रिकॉर्डिंग नहीं")}`}` : pick("No data", "आंकड़े नहीं")}`;
    },
  });
  const onClick = (ev) => { const p = rows && indexAt(ev.cell); if (p) place(p.i, p.j); };

  // The way in from the Main language lens: a button in its legend, which is written anew now and then.
  const legend = document.getElementById("legend");
  const offer = () => {
    if (app.state.lens?.id !== "language" || legend.hidden || legend.querySelector(".lv-in")) return;
    const b = document.createElement("button");
    Object.assign(b, { type: "button", className: "btn lv-in", textContent: pick("Hear these languages", "ये भाषाएं सुनिए") });
    b.onclick = () => open();
    legend.append(b);
  };
  if (legend) { new MutationObserver(offer).observe(legend, { childList: true }); offer(); }

  // --- opening and closing -------------------------------------------------------------------------------------------------
  function build() {
    css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = new URL("../../../css/languages.css", import.meta.url).href;
    document.head.append(css);
    el = document.createElement("section");
    el.className = "panel guide lv";
    el.dataset.en = ""; // in both languages already
    el.setAttribute("role", "region");
    el.setAttribute("aria-label", pick("Hear the languages", "भाषाएं सुनिए"));
    document.body.append(el);
    el.addEventListener("click", (e) => {
      const b = e.target.closest("button"), d = b?.dataset;
      if (!b) return;
      if ("close" in d) return close();
      if ("tour" in d) return startTour();
      if (d.say) {
        const key = d.say.split("/")[1], r = rowsOf(voices, at.lang, at.state), row = [...r.first, ...r.more].find((x) => x.key === key);
        const again = playing === d.say;
        if (tour) { tour = null; stop(); fill(); }
        again ? stop() : play([{ id: d.say, item: row.item }]);
      }
    });
    el.addEventListener("change", (e) => {
      if ("lang" in e.target.dataset) choose(voices.byId.get(e.target.value) || null);
      else if ("word" in e.target.dataset) { word = e.target.value; tour = null; stop(); fill(); }
    });
    document.addEventListener("visibilitychange", () => { if (document.hidden && isOpen && playing) { tour = null; stop(); fill(); } });
  }
  async function open(where = "") {
    opened();
    if (!el) build();
    const fresh = !isOpen;
    if (fresh) {
      before = keepMap(app);
      isOpen = true;
      el.hidden = false;
      document.body.classList.add("guide-on", "languages-on");
    }
    app.clearSelection();
    app.siteCard.close();
    app.setLens(app.lensById.get("language") || null, { remember: false });
    app.ui.setMapLayers([]);
    app.setShowResources(false);
    app.state.onClick = onClick; // the whole map answers, cities too
    if (!app.state.lessonNames) { app.state.lessonNames = true; app.invalidate(); } // no city plates over the words
    const me = ++token;
    stop();
    tour = null;
    wanted = String(where || "all");
    if (!voices) {
      el.innerHTML = `${shut}<p class="muted">${pick("Loading the recordings…", "रिकॉर्डिंग लोड हो रही हैं…")}</p>`;
      const [v, c, s] = await Promise.all([app.loadData("voices").catch(() => null), app.loadData("counties").catch(() => null), app.loadData("states").catch(() => null), css.sheet || new Promise((ok) => { css.onload = css.onerror = ok; setTimeout(ok, 3000); })]);
      if (me !== token || !isOpen) return;
      if (!v || !c || !s) return close(); // the page says what did not load
      const col = Object.fromEntries(c.columns.map((k, n) => [k, n])), keys = ["code", "name", "state", "population", "language", "top_languages", "mother_tongue"];
      rows = c.rows.map((r) => Object.fromEntries(keys.map((k) => [k, r[col[k]]])));
      voices = readVoices(v);
      labels = new Map(s.map((x) => [x.abbr, x.label]));
      spoken = stateLanguages(rows);
    }
    const a = readAddress(voices, wanted);
    wanted = null;
    if (fresh) frameIndia(app, el);
    choose(a?.lang || null, a?.state || null, false); // a link makes no sound by itself: browsers do not let it
    el.querySelector(a ? "[data-say]" : "[data-tour]")?.focus({ preventScroll: true });
  }
  function close() {
    if (!isOpen) return;
    stop();
    if (app.state.onClick === onClick) app.state.onClick = null;
    app.state.lessonNames = false; app.invalidate();
    isOpen = false; at = null; tour = null; wanted = null;
    token++;
    if (el.contains(document.activeElement)) refocus(document.getElementById("btn-explore"));
    el.hidden = true;
    document.body.classList.remove("guide-on", "languages-on");
    before();
    app.requestDraw();
  }
  const address = () => (!isOpen ? null : wanted || (at?.lang && !tour ? at.lang.id + (at.state ? `.${at.state}` : "") : "all"));
  app.hash.register("hear", {
    get: address,
    set(v) {
      if (!v) return close();
      if (v === address()) return;
      app.extensions ? open(v) : app.on("extensions", () => { open(v); });
    },
  });
  return { open, close, get isOpen() { return isOpen; }, get now() { return isOpen && voices ? { lang: at?.lang?.id || null, state: at?.state || null, playing, word, touring: Boolean(tour) } : null; } };
}
