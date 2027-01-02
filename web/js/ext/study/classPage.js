// The page of a class in Study (#study=class9): the geography chapters of its school books, each with the lessons, lenses and layers of this map that
// go with it, then quizzes and "Run by itself". The lists are in classes.js. index.js puts the page into its panel and hears its buttons.
import { esc } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { lang, pick } from "../../i18n/index.js";
import { nameOfLens } from "../../app/lensTable.js";
import { CHAPTERS } from "./chapters.js";
import { CLASSES, classOf, QUIZZES, SESSION } from "./classes.js";

const MINE = "bharatvarsh.class"; // the class last opened
export const myClass = {
  get: () => { try { return classOf(localStorage.getItem(MINE)); } catch { return null; } },
  set: (c) => { try { localStorage.setItem(MINE, String(c.n)); } catch { /* storage blocked */ } },
  clear: () => { try { localStorage.removeItem(MINE); } catch { /* storage blocked */ } },
};
const say = (pair) => pair[lang() === "hi" ? 1 : 0];
export const nameOf = (c) => pick(`Class ${c.n}`, `कक्षा ${c.n}`);

/** "Pick your class": a row of numbers for the list of chapters. */
export function picker() {
  const mine = myClass.get();
  return `<div class="st-classes" role="group" aria-label="${pick("Pick your class", "अपनी कक्षा चुनें")}"><span>${pick("Pick your class", "अपनी कक्षा चुनें")}</span>
    ${CLASSES.map((c) => `<button type="button" class="btn${c === mine ? " st-mine" : ""}" data-class="${c.n}" aria-label="${nameOf(c)}${c === mine ? pick(", opened last time", ", पिछली बार खोली") : ""}">${c.n}</button>`).join("")}</div>`;
}

/** What the map has for a chapter: [icon, name], or null where it did not load. */
function label(app, x) {
  if (x.kind === "lens") { const l = app.lensById.get(x.id); return l ? ["layers", nameOfLens(l)] : null; }
  if (x.kind === "lesson") { const c = CHAPTERS.find((k) => k.id === x.id); return ["l-literacy", `${pick("Lesson", "पाठ")}: ${say(x.step ? c.steps[x.step - 1].t : c.t)}`]; }
  return [x.kind === "layers" ? "map" : "explore", say(x.t)];
}

/** The page. `back` is its link to the list of chapters. */
export function classPage(app, c, back) {
  const chip = (x, at) => { const l = label(app, x); return l && `<button type="button" class="btn st-chip${x.kind === "lesson" ? " st-lesson" : ""}" data-thing="${at}"${x.kind === "lens" || x.kind === "layers" ? ' aria-pressed="false"' : ""}>${icon(l[0], "", { size: 13 })}<span>${esc(l[1])}</span></button>`; };
  const chapter = (b, i) => ([nr, title, has], j) => `<li><h4><span class="st-nr">${nr}</span><span lang="en" data-en>${esc(title)}</span></h4>${has.length
    ? `<div class="st-chips">${has.map((x, k) => chip(x, `${i}.${j}.${k}`)).filter(Boolean).join("")}</div>` : `<p class="muted">${pick("This map has nothing for it.", "इस नक्शे में इसके लिए कुछ नहीं है।")}</p>`}</li>`;
  const old = new Date().toISOString().slice(0, 10) >= SESSION.ends;
  return `${back}<div class="gd-kind">${pick("NCERT books of", "एनसीईआरटी की किताबें,")} ${SESSION.name}</div><h2>${nameOf(c)}</h2>
    <p class="st-note st-warn">${pick("We matched the chapters to the map ourselves. No teacher has checked it yet.", "अध्यायों का नक्शे से मिलान हमने ख़ुद किया है। किसी शिक्षक ने इसे अभी नहीं जांचा।")}${old
    ? ` ${pick("A new school year has begun since, and the books may have changed.", "इसके बाद नया सत्र शुरू हो चुका है और किताबें बदली हो सकती हैं।")}` : ""}</p>
    ${c.books.map((b, i) => `<section class="st-book"><h3><span lang="en" data-en>${esc(b.name)}</span>${b.part ? `<small>${pick(`Part ${b.part}`, `भाग ${b.part}`)}</small>` : ""}</h3><ul>${b.chapters.map(chapter(b, i)).join("")}</ul></section>`).join("")}
    <section class="st-book"><h3>${pick("Quizzes", "प्रश्नोत्तरी")}</h3><div class="st-chips">${c.quiz.map((q) => `<button type="button" class="btn st-chip" data-quiz="${q}">${icon("help", "", { size: 13 })}<span>${esc(say(QUIZZES[q]))}</span></button>`).join("")}</div></section>
    <section class="st-book"><h3>${pick("For the classroom screen", "कक्षा की स्क्रीन के लिए")}</h3><div class="st-chips"><button type="button" class="btn st-chip" data-run>${icon("play", "", { size: 13 })}<span>${pick("Run these maps by themselves", "ये नक्शे अपने-आप चलाएं")}</span></button></div></section>
    <p class="st-note muted">${c.left ? `${say(c.left)} ` : ""}${pick("Lessons and maps here are our own, not NCERT's, and nothing is copied from the books. Other boards teach in another order.",
    "यहां के पाठ और नक्शे हमारे अपने हैं, एनसीईआरटी के नहीं, और किताबों से कुछ नक़ल नहीं किया गया। दूसरे बोर्ड दूसरे क्रम में पढ़ाते हैं।")}</p>
    <p class="st-src muted">${pick("Chapter lists compared on 2 January 2027", "अध्यायों की सूचियां 2 जनवरी 2027 को मिलाई गईं")}: ${c.src.map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener" data-en>${esc(new URL(u).hostname.replace(/^www\./, ""))}</a>`).join(", ")}</p>`;
}

/** What the button data-thing="0.2.1" stands for. */
export const thingAt = (c, at) => { const [b, ch, k] = at.split(".").map(Number); return c.books[b].chapters[ch][2][k]; };
