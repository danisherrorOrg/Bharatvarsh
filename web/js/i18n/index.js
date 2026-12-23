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
try {
  const q = new URLSearchParams(globalThis.location?.search || "").get("lang");
  if (LANGS.includes(q)) current = q;
  else if (LANGS.includes(globalThis.localStorage?.getItem(KEY))) current = localStorage.getItem(KEY);
} catch { /* storage blocked: English */ }

export const lang = () => current;
export const pick = (en, hi) => (current === "hi" ? hi : en);
export const placeName = (name) => (current === "hi" && HI_NAMES[name]) || name;

/** Switch the language: reloads the page, because every panel and the map's sprites are written in one language. */
export function setLang(l) {
  if (!LANGS.includes(l) || l === current) return;
  try { localStorage.setItem(KEY, l); } catch { /* storage blocked: the address carries it */ }
  const u = new URL(location.href);
  l === "en" ? u.searchParams.delete("lang") : u.searchParams.set("lang", l);
  if (u.href === location.href) location.reload();
  else { history.replaceState(null, "", u); location.reload(); }
}

// The Hindi names of the districts, cities and towns, from names_hi.json (added once it has loaded).
const more = new Map();
/** Add whole texts, {English: Hindi} (the lens descriptions). */
export const addTexts = (o) => { for (const [en, hi] of Object.entries(o)) more.set(en, hi); };
/** Add names, [English, Hindi] each, and put them on the page. A word of the interface is never taken for a place. */
export function addNames(pairs) {
  for (const [en, hi] of pairs) if (en && hi && !(en in UI_HI) && !(en in HI_NAMES)) more.set(en, hi);
  if (current === "hi" && globalThis.document?.body) translate(document.body);
}

const word = (s) => UI_HI[s] ?? HI_NAMES[s] ?? more.get(s) ?? null;
const one = (s) => {
  const share = /^(.+) ((?:<1|[\d.]+)%)$/.exec(s); // "Marathi 82%"
  return word(s) ?? (share && word(share[1]) ? `${word(share[1])} ${share[2]}` : null);
};
const SENTENCE = /(?<=[.)]) (?=[A-Z'])/;
/** The Hindi of a text, or null when some of it is not known. Exported for the tests. */
export function toHindi(text) {
  const s = text.replace(/\s+/g, " ").trim();
  if (!/[A-Za-z]/.test(s)) return null; // numbers, or already in Hindi: translating it again would never end
  const whole = one(s);
  if (whole) return whole;
  const mark = /^([★↗≈·] ?)(.+)$/.exec(s) || null, colon = /^(.+?)( ?[:·]| ≈)$/.exec(s);
  if (mark && toHindi(mark[2])) return mark[1] + toHindi(mark[2]);
  if (colon && toHindi(colon[1])) return toHindi(colon[1]) + colon[2];
  const sentences = s.split(SENTENCE); // a description: Hindi when every sentence is known
  if (sentences.length > 1) {
    const all = sentences.map(word);
    if (all.every(Boolean)) return all.join(" ");
  }
  for (const [re, to] of PATTERNS_HI) {
    const m = re.exec(s);
    if (m) return to(m, (n) => HI_NAMES[n] || more.get(n) || n);
  }
  for (const sep of [" · ", ", ", ": "]) {
    if (!s.includes(sep)) continue;
    const parts = s.split(sep), out = parts.map((x) => one(x.trim()) ?? (/[A-Za-z]/.test(x) ? null : x));
    if (out.every((x) => x != null)) return out.join(sep);
  }
  return null;
}

const SKIP = "script, style, code, input, textarea, [data-en], #pedia-body";
function translate(root) {
  if (root.nodeType === 3) return text(root);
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
  import("./lenses.hi.js").then((m) => { addTexts(m.LENS_TEXTS_HI); translate(document.body); }, () => { /* the descriptions stay in English */ });
  translate(document.body);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === "childList") m.addedNodes.forEach(translate);
      else if (m.type === "characterData") text(m.target);
      else attrs(m.target);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["title", "aria-label", "placeholder"] });
}
