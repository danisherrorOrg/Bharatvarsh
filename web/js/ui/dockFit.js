// Keeps the words of the bottom toolbar whole. When it is too narrow for all of them, some buttons become icons only (their
// names stay in their titles and for a screen reader), one step at a time, by measuring it, as ui/topbarFit.js does the bar.
import { stepsNeeded } from "./topbarFit.js";

// Each step adds one class to #lens-dock (style.css, "toolbar steps"); the earlier ones stay on.
export const DOCK_STEPS = ["ld-toggles", "ld-quick", "ld-all"];

export function initDockFit(dock = document.getElementById("lens-dock")) {
  const quick = dock?.querySelector(".lens-quick");
  if (!quick) return () => {};
  const fit = () => {
    if (!(dock.clientWidth > 0)) return;
    stepsNeeded(DOCK_STEPS.length, (k) => {
      DOCK_STEPS.forEach((c, i) => dock.classList.toggle(c, i < k));
      return quick.scrollWidth <= quick.clientWidth && dock.scrollWidth <= dock.clientWidth;
    });
  };
  // The buttons change with the lens and the language, the room with the panels and docks.
  new MutationObserver(fit).observe(dock, { childList: true, subtree: true, characterData: true });
  if (typeof ResizeObserver === "function") new ResizeObserver(fit).observe(dock.parentElement);
  addEventListener("bv-text", fit);
  document.fonts?.ready?.then(fit);
  fit();
  return fit;
}
