// For a visitor who has been here before: a small line under the top bar, once a day, that today's mystery district is new. It goes when it
// is closed, and as soon as anything else opens or the map is used, so it never lies over anything.
import { icon } from "../ui/icon.js";
import { pick } from "../i18n/index.js";
import { dayInIndia } from "./studyLog.js";
import { mysteryToday } from "./mysteryDay.js";

const KEY = "bharatvarsh.dayChip";

export function dayChip(app) {
  const day = dayInIndia(), t = mysteryToday();
  try {
    if (localStorage.getItem(KEY) === day) return null;
    localStorage.setItem(KEY, day);
  } catch { return null; } // it would come back at every load
  const busy = () => document.body.matches(".panel-open, .site-open, .dock-open, .guide-on") || app.mode || document.querySelector(".map-hint:not([hidden], .day-chip), .welcome:not([hidden]), .ex-pop:not([hidden])");
  if (t.n || t.over || busy() || !app.explore?.mystery) return null;
  const el = document.createElement("div");
  el.className = "panel map-hint day-chip";
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", pick("New today", "आज नया"));
  el.dataset.en = "";
  el.innerHTML = `<button type="button" class="btn" data-play>${icon("search", "•", { size: 13 })} ${pick("New today: mystery district", "आज नया: रहस्यमय ज़िला")}</button><button type="button" class="icon-btn" aria-label="${pick("Close", "बंद करें")}">${icon("close", "✕", { size: 11 })}</button>`;
  const seen = new MutationObserver(() => { if (busy()) close(); });
  const away = (e) => { if (!el.contains(e.target)) close(); };
  function close() {
    seen.disconnect();
    document.removeEventListener("pointerdown", away, true);
    el.remove();
  }
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    close();
    if ("play" in b.dataset) app.explore.mystery.open();
    else document.getElementById("map")?.focus({ preventScroll: true });
  });
  document.body.append(el);
  seen.observe(document.body, { attributes: true, attributeFilter: ["class", "hidden"], childList: true, subtree: false });
  document.addEventListener("pointerdown", away, true);
  return close;
}
