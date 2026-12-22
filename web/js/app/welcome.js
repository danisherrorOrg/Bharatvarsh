// The first-visit card: what this map is, how to read its numbers, and a few places to start.
import { icon } from "../ui/icon.js";

const SEEN_KEY = "bharatvarsh.welcomed";

/** opts: {city(), lens(), story(), advisors()}: what the buttons do. */
export function initWelcome(opts) {
  const el = document.getElementById("welcome");
  if (!el) return { open() {}, openOnce() {}, close() {}, get isOpen() { return false; } };
  const step = (id, ic, title, text) => `<button type="button" class="wl-step" data-go="${id}">
      <span class="wl-ic">${icon(ic, "•", { size: 18 })}</span><span><b>${title}</b><small>${text}</small></span></button>`;
  el.innerHTML = `
    <button type="button" class="icon-btn wl-close" aria-label="Close the welcome">${icon("close", "✕", { size: 12 })}</button>
    <h2>India, as a strategy game</h2>
    <p>This is a map to explore, not a game to win. Every number on it is real and comes from public data.</p>
    <h3>Start here</h3>
    ${step("city", "pop", "Open a city", "See Mumbai's people, work and industries. Or click any city or place.")}
    ${step("lens", "l-literacy", "Colour the map", "Show literacy by district. More maps are under Lenses.")}
    ${step("story", "pedia", "Follow a story", "Travel down the Ganga, step by step. More under Explore.")}
    ${step("advisors", "g-people", "Compare states and cities", "The Advisors have charts, rankings and tables.")}
    <p class="wl-note">1 lakh = 1,00,000 and 1 crore (cr) = 1,00,00,000. People and workers are from the 2011 census, the newest. ≈ marks an estimate.</p>`;

  const close = () => (el.hidden = true);
  const open = () => (el.hidden = false);
  el.addEventListener("click", (e) => {
    if (e.target.closest(".wl-close")) return close();
    const go = e.target.closest("[data-go]");
    if (!go) return;
    close();
    opts[go.dataset.go]?.();
  });
  return {
    open,
    /** Opens it on the first visit only (every visit where the browser stores nothing). */
    openOnce() {
      try {
        if (localStorage.getItem(SEEN_KEY)) return;
        localStorage.setItem(SEEN_KEY, "1");
      } catch { /* storage blocked */ }
      open();
    },
    close,
    get isOpen() { return !el.hidden; },
  };
}
