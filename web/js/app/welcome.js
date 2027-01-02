// The first-visit card: what this map is, how to read its numbers, and a few places to start.
import { icon } from "../ui/icon.js";
import { bigTextButton } from "../ui/bigText.js";
import { lang, pick, setLang } from "../i18n/index.js";
import { refocus } from "../ui/infoPanel.js";
import { millionsShown } from "../format.js";
import { mysteryToday } from "./mysteryDay.js";

const SEEN_KEY = "bharatvarsh.welcomed", AGAIN_KEY = "bharatvarsh.welcomeAgain"; // the second: the language was changed here

// Six ways in, named by what the visitor wants: [what opts has to do, icon, words].
const STARTS = [["find", "search", pick("Find my place", "मेरी जगह खोजें")], ["citymaps", "map", pick("City pictures", "शहरों के चित्र")], ["story", "book", pick("A guided story", "एक कहानी")], ["study", "l-literacy", pick("Study", "पढ़ाई")],
  ["play", "paw", pick("Play and animals", "खेल और जानवर")], ["ask", "table", pick("Ask the figures", "आंकड़ों से पूछें")]];

/** opts: {tour(), find(), citymaps(), story(), study(), play(), ask(), mystery(), millions()}: what the buttons do. */
export function initWelcome(opts) {
  const el = document.getElementById("welcome");
  if (!el) return { open() {}, openOnce() {}, close() {}, get isOpen() { return false; } };
  el.innerHTML = `
    <button type="button" class="icon-btn wl-close" aria-label="Close the welcome">${icon("close", "✕", { size: 12 })}</button>
    <h2 tabindex="-1" data-en>${pick("Bharatvarsh", "भारतवर्ष")}<small>${pick("The real India, drawn like a game map", "असली भारत, खेल के नक्शे जैसा")}</small></h2>
    <p>${pick("A map to explore. Every number on it is real and comes from public data.", "घूमकर देखने का नक्शा। इसका हर आंकड़ा असली है और सार्वजनिक आंकड़ों से है।")}</p>
    <p class="wl-set"><button type="button" class="btn wl-lang" data-en lang="${lang() === "hi" ? "en" : "hi"}">${pick("हिन्दी में देखें", "View in English")}</button>${bigTextButton()}${lang() === "en" ? `<button type="button" class="btn" data-count aria-pressed="${millionsShown()}">${millionsShown() ? "Count in lakh and crore" : "Count in millions"}</button>` : ""}</p>
    <button type="button" class="wl-step wl-tour" data-go="tour"><span class="wl-ic">${icon("gate", "•", { size: 22 })}</span>
      <span><b>${pick("Show me around", "साइट की सैर")}</b><small>${pick("How the map works, in six short steps.", "नक्शा कैसे चलता है, छह छोटे क़दमों में।")}</small></span></button>
    <div class="wl-pair">${STARTS.map(([id, sign, text]) => `<button type="button" class="wl-step" data-go="${id}"><span class="wl-ic">${icon(sign, "•", { size: 18 })}</span><b>${text}</b></button>`).join("")}</div>
    <button type="button" class="wl-step wl-today" data-go="today" data-today disabled><small>${pick("Place of the day", "आज की जगह")}</small></button>
    <button type="button" class="wl-step wl-mystery" data-go="mystery" data-en></button>
    <p class="wl-note">${pick("1 lakh = 100,000 · 1 crore (cr) = 10 million. People are from the 2011 census, the newest. ≈ is an estimate.", "1 लाख = 1,00,000 · 1 करोड़ = 1,00,00,000। लोग 2011 की जनगणना से हैं, जो सबसे नई है। ≈ यानी अनुमान।")}</p>`;

  /** back: false when what was pressed takes the focus itself. */
  const close = (back = true) => {
    if (el.hidden) return;
    const had = el.contains(document.activeElement);
    el.hidden = true;
    if (had && back) refocus(null);
  };
  const open = () => {
    const t = mysteryToday(), days = t.days > 1 ? pick(`${t.days} days in a row`, `लगातार ${t.days} दिन`) : "";
    el.querySelector(".wl-mystery").innerHTML = `<span class="wl-ic">${icon(t.over ? "check" : "search", "•", { size: 16 })}</span><span><b>${pick("Today's mystery district", "आज का रहस्यमय ज़िला")}</b>${[t.text, days].some(Boolean) ? `<small>${[t.text, days].filter(Boolean).join(" · ")}</small>` : ""}</span>`;
    el.hidden = false;
    el.scrollTop = 0;
  };
  el.addEventListener("click", (e) => {
    if (e.target.closest(".wl-close")) return close();
    if (e.target.closest(".wl-lang")) { // the page loads again: come back to this card
      try { sessionStorage.setItem(AGAIN_KEY, "1"); } catch { /* storage blocked */ }
      return setLang(lang() === "hi" ? "en" : "hi");
    }
    if (e.target.closest("[data-count]")) { // it loads again here, too
      try { sessionStorage.setItem(AGAIN_KEY, "1"); } catch { /* storage blocked */ }
      return opts.millions();
    }
    const go = e.target.closest("[data-go]");
    if (!go) return;
    close();
    opts[go.dataset.go]?.();
  });
  return {
    /** From Help: the card takes the focus. On a first visit it does not, so the skip links stay the first stop. */
    open() { open(); el.querySelector("h2").focus({ preventScroll: true }); },
    /** Opens it on the first visit only (every visit where the browser stores nothing), and after a button on it that loads the page again.
     *  plain: the address names no view. → false when it stays closed */
    openOnce(plain = true) {
      try {
        const again = sessionStorage.getItem(AGAIN_KEY);
        sessionStorage.removeItem(AGAIN_KEY);
        if (!again && (!plain || localStorage.getItem(SEEN_KEY))) return false;
        localStorage.setItem(SEEN_KEY, "1");
      } catch { if (!plain) return false; } // storage blocked
      open();
      return true;
    },
    close,
    get isOpen() { return !el.hidden; },
  };
}
