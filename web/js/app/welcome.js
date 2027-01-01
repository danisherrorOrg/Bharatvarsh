// The first-visit card: what this map is, how to read its numbers, and a few places to start.
import { icon } from "../ui/icon.js";
import { bigTextButton } from "../ui/bigText.js";
import { lang, pick, setLang } from "../i18n/index.js";
import { refocus } from "../ui/infoPanel.js";

const SEEN_KEY = "bharatvarsh.welcomed", AGAIN_KEY = "bharatvarsh.welcomeAgain"; // the second: the language was changed here

/** opts: {tour(), story(), citymaps(), study(), quiz(), india3d(), animals(), city(), lens()}: what the buttons do. */
export function initWelcome(opts) {
  const el = document.getElementById("welcome");
  if (!el) return { open() {}, openOnce() {}, close() {}, get isOpen() { return false; } };
  el.innerHTML = `
    <button type="button" class="icon-btn wl-close" aria-label="Close the welcome">${icon("close", "✕", { size: 12 })}</button>
    <h2 tabindex="-1" data-en>${pick("Bharatvarsh", "भारतवर्ष")}<small>${pick("India, as a strategy game", "भारत, एक रणनीति खेल की तरह")}</small></h2>
    <p>This is a map to explore, not a game to win. Every number on it is real and comes from public data.</p>
    <p class="wl-set"><button type="button" class="btn wl-lang" data-en lang="${lang() === "hi" ? "en" : "hi"}">${pick("हिन्दी में देखें", "View in English")}</button>${bigTextButton()}</p>
    <button type="button" class="wl-step wl-tour" data-go="tour"><span class="wl-ic">${icon("gate", "•", { size: 22 })}</span>
      <span><b>${pick("Show me around", "साइट की सैर")}</b><small>${pick("How the map works, in six short steps.", "नक्शा कैसे चलता है, छह छोटे क़दमों में।")}</small></span></button>
    <button type="button" class="wl-step wl-today" data-go="today" data-today disabled><small>${pick("Place of the day", "आज की जगह")}</small></button>
    <h3>${pick("Or start with", "या यहां से शुरू करें")}</h3>
    <div class="wl-pair">${[["story", "pedia", pick("A guided story", "एक कहानी")], ["citymaps", "map-layers", pick("City pictures", "शहरों के चित्र")], ["study", "l-literacy", pick("Study", "पढ़ाई")], ["quiz", "help", pick("A quiz", "प्रश्नोत्तरी")],
      ["india3d", "hills", pick("India in 3D", "3D में भारत")], ["animals", "paw", pick("Find animals", "जानवर खोजें")], ["city", "pop", pick("Open Mumbai", "मुंबई खोलें")], ["lens", "layers", pick("Colour the map", "नक्शे को रंगें")]]
      .map(([id, sign, text]) => `<button type="button" class="wl-step" data-go="${id}"><span class="wl-ic">${icon(sign, "•", { size: 18 })}</span><b>${text}</b></button>`).join("")}</div>
    <p class="wl-note">1 lakh = 1,00,000 and 1 crore (cr) = 1,00,00,000. People and workers are from the 2011 census, the newest. ≈ marks an estimate.</p>`;

  /** back: false when what was pressed takes the focus itself. */
  const close = (back = true) => {
    if (el.hidden) return;
    const had = el.contains(document.activeElement);
    el.hidden = true;
    if (had && back) refocus(null);
  };
  const open = () => (el.hidden = false);
  el.addEventListener("click", (e) => {
    if (e.target.closest(".wl-close")) return close();
    if (e.target.closest(".wl-lang")) { // the page loads again: come back to this card
      try { sessionStorage.setItem(AGAIN_KEY, "1"); } catch { /* storage blocked */ }
      return setLang(lang() === "hi" ? "en" : "hi");
    }
    const go = e.target.closest("[data-go]");
    if (!go) return;
    close();
    opts[go.dataset.go]?.();
  });
  return {
    /** From Help: the card takes the focus. On a first visit it does not, so the skip links stay the first stop. */
    open() { open(); el.querySelector("h2").focus({ preventScroll: true }); },
    /** Opens it on the first visit only (every visit where the browser stores nothing). */
    openOnce() {
      try {
        const again = sessionStorage.getItem(AGAIN_KEY);
        sessionStorage.removeItem(AGAIN_KEY);
        if (localStorage.getItem(SEEN_KEY) && !again) return;
        localStorage.setItem(SEEN_KEY, "1");
      } catch { /* storage blocked */ }
      open();
    },
    close,
    get isOpen() { return !el.hidden; },
  };
}
