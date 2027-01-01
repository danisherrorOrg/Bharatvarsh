// "My state": one state or territory, chosen once and kept in this browser only (localStorage). Every list on the page that ranks states
// marks it: the lists carry the state's code (data-key, ext/advisors/core) or its index (data-ref, ui/yieldReport.js) already, so one
// style sheet with its own selectors does it, and the lists need not know. Where it stands on everything: ext/explore/myState.js.
import { pick } from "../i18n/index.js";

const KEY = "bharatvarsh.mystate";
let mine = null, read = false, sheet = null;

/** The code of the chosen state ("KL"), or null. */
export function myState() {
  if (!read) {
    read = true;
    try { mine = globalThis.localStorage?.getItem(KEY) || null; } catch { /* storage blocked: for this visit only */ }
  }
  return mine;
}

/** The css that marks state `abbr`, number `idx` of world.json's states, in every ranking. Exported for the tests. */
export function markCss(abbr, idx) {
  const rows = [`.cn-bar[data-key="${abbr}"]`, `.cn-tr[data-key="${abbr}"]`, `.cn-srow[data-key="${abbr}"]`, `.yr-row[data-kind="state"][data-ref="${idx}"]`];
  const names = [`${rows[0]} .lb`, `${rows[1]} .td.stay.l`, `${rows[2]} .lb`, `${rows[3]} .yr-nm`].map((s) => `${s}::before`).join(",");
  const words = pick("my state", "मेरा राज्य");
  // The second `content` has words for a screen reader; a browser that does not know that form keeps the first.
  return `:is(${rows.join(",")}){box-shadow:inset 3px 0 0 #6fd0ff;background-color:rgba(111,208,255,.14)}${names}{content:"★ ";content:"★ " / "${words}: ";color:#6fd0ff}`;
}

/** Marks the chosen state in the rankings; states: world.json's. Called at the start and after each choice. */
export function markMyState(states) {
  const idx = states.findIndex((s) => s.abbr === myState());
  if (!sheet) document.head.append((sheet = Object.assign(document.createElement("style"), { id: "my-state-mark" })));
  sheet.textContent = idx < 0 ? "" : markCss(states[idx].abbr, idx);
}

/** Choose a state by its code; null forgets it. */
export function setMyState(abbr, states) {
  mine = abbr || null;
  read = true;
  try { mine ? localStorage.setItem(KEY, mine) : localStorage.removeItem(KEY); } catch { /* storage blocked */ }
  markMyState(states);
}
