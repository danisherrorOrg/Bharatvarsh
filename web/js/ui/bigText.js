// Bigger text in every panel, for a projector or for tired eyes: "Bigger text" in the compass menu, or ?big=1 in a link. Kept in the browser.
const KEY = "bharatvarsh.big";
let on = false;
try {
  const q = new URLSearchParams(location.search).get("big");
  on = q != null ? q === "1" : localStorage.getItem(KEY) === "1";
} catch { /* storage blocked: normal text */ }
const apply = () => document.documentElement.classList.toggle("big-text", on);
apply();
export const bigText = () => on;
export function setBigText(v) {
  on = !!v;
  try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* storage blocked: for this visit only */ }
  apply();
}
