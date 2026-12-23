// Bigger text, for a projector or for tired eyes: "Bigger text" in the compass menu, in Help and in the welcome card, or
// ?big=1 in a link. Kept in the browser. The panels grow by css (.big-text); what is drawn on the map asks textScale().
const KEY = "bharatvarsh.big";
let on = false;
try {
  const q = new URLSearchParams(location.search).get("big");
  on = q != null ? q === "1" : localStorage.getItem(KEY) === "1";
} catch { /* storage blocked, or no page (the tests): normal text */ }
const apply = () => globalThis.document?.documentElement?.classList.toggle("big-text", on);
apply();
export const bigText = () => on;
/** How much bigger the names, plates and signs on the map are drawn. */
export const textScale = () => (on ? 1.3 : 1);
export function setBigText(v) {
  on = !!v;
  try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* storage blocked: for this visit only */ }
  apply();
  document.querySelectorAll("[data-big], [data-bigtext]").forEach((b) => b.setAttribute("aria-pressed", String(on)));
  window.dispatchEvent(new Event("bv-text")); // main.js lays the map out again and draws it
}
/** The switch, for a card's html; main.js answers its click. */
export const bigTextButton = () => `<button type="button" class="btn big-btn" data-bigtext aria-pressed="${on}"><span aria-hidden="true">A<b>A</b></span><span>Bigger text</span></button>`;
