// What the Explore panels share: the words for a finger or a mouse, and framing the map above a panel at the foot of a phone.
import { pick } from "../../i18n/index.js";
import { icon } from "../../ui/icon.js";

/** Is the screen worked with a finger? Then "click" is "tap", and there is no Esc key to name. */
export const isTouch = () => Boolean(globalThis.matchMedia?.("(pointer: coarse)").matches);

/** A round close button; `label` is [English, Hindi], with "(Esc)" where there is a keyboard. */
export const closeButton = (label, cls = "sc-close", attr = "data-close") =>
  `<button type="button" class="icon-btn ${cls}" ${attr} aria-label="${pick(...label)}${isTouch() ? "" : " (Esc)"}">${icon("close", "✕", { size: 12 })}</button>`;

/** The room the panel `el` takes from the foot of the map: nothing beside it on a desktop, its height on a phone. */
export const under = (app, el) => (app.isMobile() && !el.hidden ? Math.max(24, innerHeight - el.getBoundingClientRect().top - 56 + 12) : 24);

/** The room it takes from the left side: its width on a desktop, where it stands there; nothing on a phone. */
export function beside(app, el) {
  const b = app.isMobile() || el.hidden ? null : el.getBoundingClientRect();
  return b?.width && b.left < innerWidth / 4 && innerWidth - b.right > 400 ? b.right : 0;
}

/** Fly to a box of the map (km), clear of the panel. */
export function frameBox(app, el, [x0, y0, x1, y1], opts = {}) {
  app.fitBounds(x0, y0, x1, y1, { padBottom: under(app, el), padLeft: beside(app, el) + 24, ...opts });
}

let land = null;
const watches = new WeakMap(); // panel → its observer
/** The whole of India, clear of the panel. */
export function frameIndia(app, el, opts = {}) {
  if (!land) {
    const g = app.w.grid;
    land = [Infinity, Infinity, -Infinity, -Infinity];
    app.w.raw.owner.forEach((o, i) => {
      if (o >= 0) land = [Math.min(land[0], g.cx(i)), Math.min(land[1], g.cy(i)), Math.max(land[2], g.cx(i)), Math.max(land[3], g.cy(i))];
    });
  }
  frameBox(app, el, land, app.isMobile() ? { padLeft: 6, padRight: 6, padTop: 6, ...opts } : { padTop: 12, padBottom: 12, ...opts });
  comeHome(app, el);
}
/** After India was framed beside the panel: when the panel goes and the map was not moved meanwhile, it comes back to the middle. */
export function comeHome(app, el) {
  const at = app.cam.flight ? [app.cam.flight.x1, app.cam.flight.s1] : [app.cam.x, app.cam.scale];
  watches.get(el)?.disconnect();
  const watch = new MutationObserver(() => {
    if (!el.hidden && el.isConnected) return;
    watch.disconnect();
    setTimeout(() => {
      const { cam, state } = app, same = !cam.flight && Math.abs(cam.scale / at[1] - 1) < 0.01 && Math.abs(cam.x - at[0]) * cam.scale < 3;
      if (same && el.hidden && !state.selectedCity && state.selectedState == null && !app.mode) app.home();
    }, 120);
  });
  watch.observe(el, { attributes: true, attributeFilter: ["hidden"] });
  watches.set(el, watch);
}

/** A finger that wipes the panel sideways: go(1) to the left, go(-1) to the right. Scrolling up and down stays the browser's (css touch-action). */
export function onWipe(el, go) {
  let from = null;
  el.addEventListener("touchstart", (e) => { from = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  el.addEventListener("touchend", (e) => {
    if (!from) return;
    const t = e.changedTouches[0], dx = t.clientX - from[0], dy = t.clientY - from[1];
    from = null;
    if (Math.abs(dx) > 56 && Math.abs(dx) > 1.8 * Math.abs(dy)) go(dx < 0 ? 1 : -1);
  }, { passive: true });
}
