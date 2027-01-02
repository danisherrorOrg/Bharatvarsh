// "Play": battle cards against the computer, guess the topic of the map, guess the number, and the shortest round trip; the menu also leads to
// the quizzes, the animals and the mystery district. This file is the menu of all that, the panel of the four games and their marks on the map; each game has a file of its own (gameCards.js, gameTopic.js, gameNumber.js, gameTrip.js),
// and the rules are in gamesModel.js. The results stay in this browser (localStorage).
// Address: #game=menu, cards, topic, number or trip. It stands still while a game is on, so that it never names an answer.
import { refocus } from "../../ui/infoPanel.js";
import { textScale } from "../../ui/bigText.js";
import { esc } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { pick } from "../../i18n/index.js";
import { readResults, NUMBER_ROUNDS, TOPIC_ROUNDS } from "./gamesModel.js";
import { keepMap } from "./showStep.js";
import { closeButton, frameBox, frameIndia } from "./touch.js";
import * as cards from "./gameCards.js";
import * as topic from "./gameTopic.js";
import * as number from "./gameNumber.js";
import * as trip from "./gameTrip.js";

const STORE = "bharatvarsh.games";
export const MINE = "#ffcf4d", THEIRS = "#6fd0ff", GOOD = "#8ff07c"; // the colours of the two sides, and of an answer

export function setup(app, { opened }) {
  if (!document.getElementById("games-css")) document.head.append(Object.assign(document.createElement("link"), { id: "games-css", rel: "stylesheet", href: new URL("../../../css/games.css", import.meta.url).href }));
  const el = document.createElement("section");
  el.className = "panel guide games";
  el.hidden = true;
  el.dataset.en = ""; // in both languages already
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", pick("Games", "खेल"));
  document.body.appendChild(el);

  let isOpen = false, before = null, wasClean = false, current = "menu", token = 0, memory = null; // memory: the results where the storage is blocked
  let areas = [], tags = []; // on the map: [{cells, color}] and [{at: [x, y], name, color}]

  const results = () => { let t = null; try { t = localStorage.getItem(STORE); } catch { /* blocked */ } return readResults(memory ?? t); };
  /** What the games may do with the panel and the map. */
  const ui = {
    el,
    results,
    keep(change) {
      const text = JSON.stringify({ ...results(), ...change });
      try { localStorage.setItem(STORE, text); memory = null; } catch { memory = text; }
    },
    /** The panel's text. head: the line above the title; the title takes the focus, unless `focus` names another element. */
    show(head, html, focus = "h2") {
      el.innerHTML = `${closeButton(["Leave the games", "खेल छोड़ें"])}<div class="gd-kind">${head}</div>${html}`;
      el.scrollTop = 0;
      const h = el.querySelector("h2"), to = el.querySelector(focus) || h;
      if (h) h.tabIndex = -1;
      to?.focus({ preventScroll: true });
    },
    /** Places outlined in their colours and named, in place of the last ones. */
    mark(list = [], names = []) {
      areas = list;
      tags = names;
      app.setHighlight(list.length ? { cells: new Set(list.flatMap((a) => a.cells)), color: list[0].color, dimOthers: true } : null);
    },
    middle(cells) {
      const { grid } = app.w, mid = ["cx", "cy"].map((f) => cells.reduce((s, c) => s + grid[f](c), 0) / cells.length);
      return mid;
    },
    /** The marked places, with at least `min` km of India around them. */
    frame(min = 1500) {
      const b = app.highlightBounds();
      if (!b) return frameIndia(app, el);
      const pad = Math.max(160, (min - Math.max(b.x1 - b.x0, b.y1 - b.y0)) / 2);
      frameBox(app, el, [b.x0 - pad, b.y0 - pad, b.x1 + pad, b.y1 + pad]);
    },
    frameIndia: () => frameIndia(app, el),
    /** Wait for files; null when the game was left meanwhile or one of them did not come. */
    async load(...jobs) {
      const me = token, got = await Promise.all(jobs.map((j) => Promise.resolve(j).catch(() => null)));
      if (me !== token) return null;
      if (got.every(Boolean)) return got;
      ui.show(pick("Games", "खेल"), `<h2>${pick("The figures could not be loaded. Try again.", "आंकड़े लोड नहीं हुए। फिर कोशिश करें।")}</h2>${ui.end()}`);
      return null;
    },
    /** The last row of buttons of a game that is over. */
    end: (again = "") => `<div class="sc-row">${again}<button type="button" class="btn" data-game="menu">${pick("All games", "सब खेल")}</button></div>`,
    close: () => close(),
  };
  const GAMES = [
    { id: "cards", icon: "podium", name: pick("Battle cards", "तुरुप के पत्ते"), text: pick("You and the computer hold ten cards each: pick a figure, and the higher one takes the card.", "आपके और कंप्यूटर के पास दस-दस पत्ते: एक आंकड़ा चुनें, बड़ा आंकड़ा पत्ता जीतता है।"),
      badge: (r) => r.cardsPlayed && pick(`Won ${r.cardsWon} of ${r.cardsPlayed}`, `${r.cardsPlayed} में ${r.cardsWon} जीत`), mod: cards },
    { id: "topic", icon: "layers", name: pick("Guess the topic", "विषय पहचानें"), text: pick("The map is coloured: what does it show?", "नक्शा रंगा हुआ है: यह क्या दिखाता है?"), badge: (r) => r.topic && `${pick("Best", "सर्वश्रेष्ठ")} ${r.topic}/${TOPIC_ROUNDS}`, mod: topic },
    { id: "number", icon: "sliders", name: pick("Guess the number", "आंकड़ा पहचानें"), text: pick("Move a slider to the figure; the closer, the more points.", "स्लाइडर को आंकड़े तक ले जाएं; जितना पास, उतने ज़्यादा अंक।"), badge: (r) => r.number && `${pick("Best", "सर्वश्रेष्ठ")} ${r.number}/${NUMBER_ROUNDS * 100}`, mod: number },
    { id: "trip", icon: "t-road", name: pick("Shortest round trip", "सबसे छोटा चक्कर"), text: pick("Eight cities and back to the start: in which order is the way shortest?", "आठ शहर और वापस शुरुआत पर: किस क्रम में रास्ता सबसे छोटा है?"),
      badge: (r) => r.tripPlayed && pick(`Found ${r.tripFound} of ${r.tripPlayed}`, `${r.tripPlayed} में ${r.tripFound} मिले`), mod: trip },
  ].map((g) => ({ ...g, play: g.mod.setup(app, ui) }));
  const game = () => GAMES.find((g) => g.id === current)?.play;

  /** Everything playful on the site, in one place: the other parts of Explore open from here, too. */
  function menu() {
    const r = results();
    const tile = (attr, sign, name, badge = "", about = "") => `<button type="button" class="wl-step pl-tile" ${attr}${about ? ` title="${esc(about)}" aria-description="${esc(about)}"` : ""}><span class="wl-ic" aria-hidden="true">${sign}</span><span><b>${name}</b>${badge ? `<small>${badge}</small>` : ""}</span></button>`;
    const pic = (id) => icon(id, "•", { size: 18 });
    ui.show(pick("Play", "खेलें"), `<h2>${pick("What shall we play?", "क्या खेलें?")}</h2>
      <h3>${pick("For children", "बच्चों के लिए")}</h3>
      <div class="pl-grid">${tile('data-quiz="whoami"', pic("help"), pick("Which animal am I?", "मैं कौन-सा जानवर हूं?"))}${tile("data-animals", pic("paw"), pick("Find the animals", "जानवर खोजें"))}
        ${tile('data-quiz="animals"', pic("l-forest"), pick("Where do they live?", "वे कहां रहते हैं?"))}${tile('data-quiz="rivers_easy"', pic("boat"), pick("The great rivers", "बड़ी नदियां"))}${tile('data-quiz="cities_easy"', pic("gate"), pick("The famous cities", "मशहूर शहर"))}</div>
      <h3>${pick("New every day", "हर दिन नया")}</h3>
      <div class="pl-grid">${tile('data-quiz="daily"', pic("check"), pick("Today's ten", "आज के दस सवाल"))}${tile("data-mystery", pic("search"), pick("Mystery district", "रहस्यमय ज़िला"), app.explore.mystery.today().text)}</div>
      <h3>${pick("Quiz and games", "प्रश्नोत्तरी और खेल")}</h3>
      <div class="pl-grid">${tile("data-quiz", pic("map"), pick("Find the place", "जगह खोजें"), "", pick("States, cities, rivers, peaks: ten questions a round.", "राज्य, शहर, नदियां, चोटियां: एक दौर में दस सवाल।"))}${
        GAMES.map((g) => tile(`data-game="${g.id}"`, pic(g.icon), g.name, g.badge(r) || "", g.text)).join("")}</div>
      <p class="muted">${pick("The results are kept on this device only.", "परिणाम केवल इसी डिवाइस पर रहते हैं।")}</p>`);
    frameIndia(app, el);
  }
  /** Begin a game, or show the menu. */
  function play(id) {
    token++;
    game()?.stop?.();
    ui.mark();
    app.setLens(null, { remember: false }); // before the address is written: it must not name a topic, nor keep the map clean
    if (app.state.clean !== wasClean) app.setClean(wasClean);
    current = GAMES.some((g) => g.id === id) ? id : "menu";
    app.hash.release(false);
    app.hash.hold();
    app.setClean(true);
    return current === "menu" ? menu() : game().start();
  }

  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if ("close" in b.dataset) close();
    else if (b.dataset.game) play(b.dataset.game);
    else if ("quiz" in b.dataset) app.explore.quiz.open(b.dataset.quiz || null);
    else if ("mystery" in b.dataset) app.explore.mystery.open();
    else if ("animals" in b.dataset) app.explore.animals.open();
    else game()?.press(b);
  });
  el.addEventListener("input", (e) => game()?.input?.(e.target));
  // The keys that change the lens, the resources or the clean map would spoil a game.
  window.addEventListener("keydown", (e) => {
    if (!isOpen || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.("input:not([type=range]), textarea, select")) return;
    if (/^[lrc]$/i.test(e.key)) e.stopPropagation();
    else if (/^[1-9]$/.test(e.key)) game()?.digit?.(+e.key - 1);
  }, true);

  app.registerOverlay({
    id: "games-areas", z: 40, space: "world",
    draw(ctx, cam) {
      if (!isOpen) return;
      const { grid } = app.w;
      for (const a of areas) {
        ctx.beginPath();
        for (const c of a.cells) grid.corners.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](grid.cx(c) + x, grid.cy(c) + y));
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = a.color;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      game()?.world?.(ctx, cam);
    },
  });
  app.registerOverlay({
    id: "games-names", z: 118, space: "screen",
    draw(ctx, cam) {
      if (!isOpen) return;
      for (const t of tags) label(ctx, ...cam.toScreen(...t.at), t.name, t.color);
      game()?.screen?.(ctx, cam);
    },
  });

  function open(id = "menu") {
    opened();
    if (!isOpen) {
      before = keepMap(app);
      wasClean = app.state.clean;
      isOpen = true;
      app.setMode(null); // on a phone an open advisor or City View would cover the game
      app.clearSelection();
      app.siteCard.close();
      app.ui.setMapLayers([]);
      app.setShowResources(false);
      app.state.quiet = true; // no tooltips: they would give the answers
      app.state.onClick = (ev) => { game()?.click?.(ev); };
      el.hidden = false;
      document.body.classList.add("guide-on", "games-on");
      // A link may be faster than the stylesheets, without which the panel has not its place yet: frame the map once more.
      for (const id of ["explore-css", "games-css"]) { const l = document.getElementById(id); if (l && !l.sheet) l.addEventListener("load", () => { if (isOpen) ui.frame(); }, { once: true }); }
    }
    return play(typeof id === "string" ? id : "menu");
  }
  function close() {
    if (!isOpen) return;
    game()?.stop?.();
    isOpen = false;
    token++;
    current = "menu";
    if (el.contains(document.activeElement)) refocus(document.getElementById("btn-explore"));
    el.hidden = true;
    app.state.quiet = false;
    app.state.onClick = null;
    ui.mark();
    document.body.classList.remove("guide-on", "games-on");
    app.setClean(wasClean);
    app.hash.release(false);
    before();
  }
  app.hash.register("game", {
    get: () => (isOpen ? current : null),
    set(v) {
      if (!v) return close();
      if (!isOpen || v !== current) app.extensions ? open(v) : app.on("extensions", () => { open(v); });
    },
  });
  /** The row in the quiz's menu. */
  const row = () => `<button type="button" class="wl-step" data-games><span><b>${pick("All games", "सब खेल")}</b><small>${esc(GAMES.map((g) => g.name).join(" · "))}</small></span></button>`;
  return { open, close, row, get isOpen() { return isOpen; }, get inStory() { return isOpen; } };
}

const SIDES = [[0, -1], [0, 1], [1, 0], [-1, 0]]; // over, under, right, left
/** A dot with a name over it, on the screen; taken: the boxes [x0, y0, x1, y1] to keep clear of, where the name goes beside it instead (its own is added). */
export function label(ctx, x, y, name, color, taken = []) {
  const z = textScale(), H = 22 * z;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.beginPath();
  ctx.arc(x, y, 6, 0, 7);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#10141c";
  ctx.stroke();
  ctx.font = `600 ${13 * z}px system-ui, sans-serif`;
  const wide = ctx.measureText(name).width + 14, edge = ctx.canvas.clientWidth - wide - 4;
  const boxes = SIDES.map(([dx, dy]) => { const l = Math.max(4, Math.min(edge, x - wide / 2 + dx * (wide / 2 + 10))), t = y - H / 2 + dy * (H / 2 + 10); return [l, t, l + wide, t + H]; });
  const hidden = (b) => taken.reduce((s, o) => s + Math.max(0, Math.min(b[2], o[2]) - Math.max(b[0], o[0])) * Math.max(0, Math.min(b[3], o[3]) - Math.max(b[1], o[1])), 0);
  const box = boxes.reduce((m, b) => (hidden(b) < hidden(m) ? b : m)), [left, top] = box;
  taken.push(box);
  ctx.fillStyle = "rgba(10,14,22,.88)";
  ctx.fillRect(left, top, wide, H);
  ctx.fillStyle = color;
  ctx.fillText(name, left + wide / 2, top + H / 2 + 1);
}
