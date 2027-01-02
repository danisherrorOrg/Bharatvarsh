// The interface language: English, or Hindi (?lang=hi in the address, or the button in the top bar; kept in the browser).
//
// Most of the interface is built as English text by many modules. Rather than thread a translator through all of them, the
// Hindi version watches the page and replaces each text that ui.hi.js knows (whole texts only, or the parts between " · "
// and "," when each is known). A text it does not know stays in English, so nothing breaks and nothing is half translated.
// Text written here in both languages uses pick(). Names drawn on the map use placeName(). Numbers use format.js.
import { HI_NAMES } from "./names.hi.js";
import { UI_HI, PATTERNS_HI } from "./ui.hi.js";

const KEY = "bharatvarsh.lang";
const LANGS = ["en", "hi"];
let current = "en";
// Nothing chosen yet: a browser that is set to Hindi gets the Hindi site. (In a page only: the tests run in Node.)
const hindiBrowser = !!globalThis.document && /^hi\b/i.test(globalThis.navigator?.language || "");
try {
  if (hindiBrowser) current = "hi";
  const q = new URLSearchParams(globalThis.location?.search || "").get("lang");
  if (LANGS.includes(q)) current = q;
  else if (LANGS.includes(globalThis.localStorage?.getItem(KEY))) current = localStorage.getItem(KEY);
} catch { /* storage blocked: the browser's language */ }

export const lang = () => current;
export const pick = (en, hi) => (current === "hi" ? hi : en);
export const placeName = (name) => (current === "hi" && (HI_NAMES[name] || more.get(name))) || name;

const byId = new Map(); // names_hi.json `places`: a place's own Hindi name, by its id
/** Add the Hindi names of places by id (names_hi.json `places`). */
export const addPlaceNames = (o) => { for (const [id, hi] of Object.entries(o)) byId.set(id, hi); };
/** A place's name: the Hindi of its id (two places called Udayagiri have two Hindi names), else placeName(). */
export const placeOf = (id, name) => (current === "hi" && id != null && byId.get(String(id))) || placeName(name);

/** Switch the language: reloads the page, because every panel and the map's sprites are written in one language. */
export function setLang(l) {
  if (!LANGS.includes(l) || l === current) return;
  try { localStorage.setItem(KEY, l); } catch { /* storage blocked: the address carries it */ }
  const u = new URL(location.href);
  l === "en" && !hindiBrowser ? u.searchParams.delete("lang") : u.searchParams.set("lang", l);
  if (u.href === location.href) location.reload();
  else { history.replaceState(null, "", u); location.reload(); }
}

// The Hindi names of the districts, cities and towns, from names_hi.json (added once it has loaded).
const more = new Map();
/** Add whole texts, {English: Hindi} (the lens descriptions). */
export const addTexts = (o) => { done.clear(); for (const [en, hi] of Object.entries(o)) more.set(en, hi); };
// Patterns that are loaded with their texts (advisors.hi.js), tried after those of ui.hi.js.
const morePatterns = [];
export const addPatterns = (list) => { done.clear(); morePatterns.push(...list); };
/** Add names, [English, Hindi] each, and put them on the page. A word of the interface is never taken for a place. */
export function addNames(pairs) {
  done.clear();
  for (const [en, hi] of pairs) if (en && hi && !(en in UI_HI) && !(en in HI_NAMES)) more.set(en, hi);
  if (current === "hi" && globalThis.document?.body) translate(document.body);
}

const noMouse = !!globalThis.matchMedia?.("(hover: none)").matches; // a finger cannot "take the mouse there"
const done = new Map(); // what toHindi has answered, until more texts arrive
const word = (s) => UI_HI[s] ?? HI_NAMES[s] ?? more.get(s) ?? null;
const one = (s) => {
  const share = /^(.+) ((?:<1|[\d.]+)%)$/.exec(s); // "Marathi 82%"
  return word(s) ?? (share && word(share[1]) ? `${word(share[1])} ${share[2]}` : null);
};
/** The Hindi of a text with a changing part. `to` gets the match, name(n) (a name's Hindi, else n) and toHindi; null: not this one. */
const pattern = (s) => {
  for (const [re, to] of [...PATTERNS_HI, ...morePatterns]) {
    const m = re.exec(s), hi = m && to(m, (n) => HI_NAMES[n] || more.get(n) || n, toHindi);
    if (hi) return hi;
  }
  return null;
};
const CODE = /^(?:[A-Z]{2}|≈? ?[\d.,]+ (?:[GM]W|GWh|Mt))$/; // a state's code ("Pune, MH") and a figure in MW stay as they are
const SENTENCE = /(?<=[.)]) (?=[A-Z'])/;
/** The Hindi of a text, or null when some of it is not known. Exported for the tests. */
export function toHindi(text) {
  if (!done.has(text)) {
    if (done.size > 20000) done.clear();
    const hi = translated(text);
    done.set(text, hi && noMouse ? hi.replace(/ पर माउस (?:ले जाएं|रखें)/g, " को छुएं").replace(/माउस ले जाएं/g, "छुएं") : hi);
  }
  return done.get(text);
}
function translated(text) {
  const s = text.replace(/\u00ad/g, "").replace(/\s+/g, " ").trim();
  if (!/[A-Za-z]/.test(s)) return null; // numbers, or already in Hindi: translating it again would never end
  const whole = one(s);
  if (whole) return whole;
  // a mark before the text: ≈, or the end of the sentence before a link
  const mark = /^([★↗≈·] ?|[:,] |\)?\. )(.+)$/.exec(s) || null, colon = /^(.+?)( ?[:·]| ≈)$/.exec(s);
  if (mark && toHindi(mark[2])) return mark[1] + toHindi(mark[2]);
  if (colon && toHindi(colon[1])) return toHindi(colon[1]) + colon[2];
  const sentences = s.split(SENTENCE); // a description: Hindi when every sentence is known
  if (sentences.length > 1) {
    const all = sentences.map((x) => word(x) ?? pattern(x));
    if (all.every(Boolean)) return all.join(" ");
  }
  const shaped = pattern(s);
  if (shaped) return shaped;
  for (const sep of [" · ", "; ", ", ", ": "]) {
    if (!s.includes(sep)) continue;
    const parts = s.split(sep), out = parts.map((x) => one(x.trim()) ?? (sep === " · " ? toHindi(x) : pattern(x.trim())) ?? (/[A-Za-z]/.test(x) && !CODE.test(x) ? null : x));
    if (out.every((x) => x != null) && out.some((x, i) => x !== parts[i])) return out.join(sep);
  }
  return null;
}

/** Text for a canvas, which translate() cannot see. */
export const drawn = (s) => (current === "hi" && toHindi(s)) || s;

const SKIP = "script, style, code, input, textarea, [data-en]";
function translate(root) {
  if (root.nodeType === 3) return text(root);
  if (root.nodeType === 1 && root.matches("input, textarea")) return attrs(root); // what is typed stays, its hint does not
  if (root.nodeType !== 1 || root.closest(SKIP)) return;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walk.nextNode()) nodes.push(walk.currentNode);
  nodes.forEach(text);
  for (const el of [root, ...root.querySelectorAll("[title], [aria-label], [placeholder], optgroup[label]")]) attrs(el);
}
function text(n) {
  if (!n.parentElement || n.parentElement.closest(SKIP)) return;
  const hi = toHindi(n.data);
  if (hi && hi !== n.data.trim()) n.data = n.data.replace(/^(\s*)[\s\S]*?(\s*)$/, (_, a, b) => a + hi + b);
}
function attrs(el) {
  for (const a of ["title", "aria-label", "placeholder", "label"]) {
    const v = el.getAttribute?.(a), hi = v && toHindi(v);
    if (hi && hi !== v) el.setAttribute(a, hi);
  }
}

/** Start translating the page (does nothing in English). */
export function initI18n() {
  if (current !== "hi") return;
  document.documentElement.lang = "hi";
  // The long texts; one that does not load stays in English.
  Promise.allSettled([
    import("./lenses.hi.js").then((m) => addTexts(m.LENS_TEXTS_HI)),
    import("./survey6.hi.js").then((m) => addTexts(m.SURVEY6_HI)),
    import("./nearest.hi.js").then((m) => addTexts(m.NEAREST_HI)),
    import("./moreLenses.hi.js").then((m) => addTexts(m.MORE_LENSES_HI)),
    import("./newer.hi.js").then((m) => addTexts(m.NEWER_HI)),
    import("./notes.hi.js").then((m) => { addTexts(m.SOURCES_HI); addTexts(m.NOTES_HI); }),
    import("./advisors.hi.js").then((m) => { addTexts(m.ADVISORS_HI); addPatterns(m.ADVISORS_PATTERNS_HI); }),
    import("./cityview.hi.js").then((m) => { addTexts(m.CITYVIEW_HI); addPatterns(m.CITYVIEW_PATTERNS_HI); }),
    import("./places.hi.js").then((m) => { addTexts(m.TOWNS_HI); addTexts(m.SITES_HI); }),
  ]).then(() => translate(document.body));
  translate(document.body);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === "childList") m.addedNodes.forEach(translate);
      else if (m.type === "characterData") text(m.target);
      else attrs(m.target);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["title", "aria-label", "placeholder"] });
}
