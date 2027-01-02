// On a touch screen nothing can be hovered: what the advisors and the City View say of the mouse is said of the finger.
import { lang } from "../i18n/index.js";

export const isCoarse = () => Boolean(globalThis.matchMedia?.("(pointer: coarse)").matches);
const EN = [[/\bHover or tap\b/g, "Tap"], [/\bhover or tap\b/g, "tap"], [/\bHover\b/g, "Tap"], [/\bhover\b/g, "tap"], [/\bClick\b/g, "Tap"], [/\bclick\b/g, "tap"]];
const HI = [[/माउस ले जाएं/g, "उंगली रखें"], [/नक्शे पर ले जाएं/g, "नक्शे को छुएं"], [/क्लिक करें/g, "छुएं"]];
/** A text as it reads on a touch screen. */
export const touchText = (t, l = lang()) => (l === "hi" ? HI : EN).reduce((s, [a, b]) => s.replace(a, b), t);

/** Keeps the texts inside `root` so. In Hindi the translation comes first (i18n/index.js), and its change is what is heard here. */
export function touchWords(root) {
  if (!isCoarse()) return;
  const one = (n) => { const t = touchText(n.data); if (t !== n.data) n.data = t; };
  const all = (n) => {
    if (n.nodeType === 3) return one(n);
    if (n.nodeType !== 1) return;
    const walk = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) one(walk.currentNode);
  };
  all(root);
  new MutationObserver((list) => { for (const m of list) m.type === "childList" ? m.addedNodes.forEach(all) : one(m.target); }).observe(root, { childList: true, subtree: true, characterData: true });
}
