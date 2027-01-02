// What a step of a story (stories.js) or a lesson (ext/study) does to the map: {site: [layer, id], at: [x, y, css px per km] | home: true | box: [x0, y0, x1, y1], lens, lens2,
// layers: [switches], circuit, mark: a line of app/regionCards.js to draw, names and arrows: stepMarks.js, resources: false to hide the mines, plants and factories}. And the map as it was before, to put back.
import { esc } from "../../format.js";
import { formatLensTick } from "../../ui/lenses.js";
import { installMarks } from "./stepMarks.js";
import { beside, frameBox, frameIndia } from "./touch.js";

/** The panel's stylesheets, which a link to a step may be faster than: without them the panel has not its place and width yet. */
const styled = () => Promise.all(["explore-css", "study-css"].map((id) => document.getElementById(id)).filter((l) => l && !l.sheet)
  .map((l) => new Promise((done) => { l.addEventListener("load", done, { once: true }); l.addEventListener("error", done, { once: true }); setTimeout(done, 3000); })));

/** Shows the step beside the panel `el`. live() → false once another step took over or the panel closed. */
export async function showStep(app, el, s, live) {
  await styled();
  if (!live()) return;
  app.clearSelection();
  app.siteCard.close();
  app.circuit?.clear();
  app.regions?.mark(s.mark || null);
  (app.stepMarks ??= installMarks(app))(s);
  if (app.explore?.split.isOpen && !s.lens2) app.explore.split.close();
  app.setLens(s.lens || null, { remember: false }); // the row of lenses stays the visitor's own
  app.stepLens = s.lens || null;
  app.ui.setMapLayers(s.layers || []);
  if (s.resources != null) app.setShowResources(s.resources);
  app.hash.update();
  if (s.lens2) { app.explore.split.show(s.lens, s.lens2); app.explore.split.clearOf(beside(app, el)); }
  if (s.home) frameIndia(app, el);
  if (s.box) frameBox(app, el, s.box, { maxScale: 3, ms: 1200 });
  if (s.at) { // to the middle of what the card leaves free
    const [x, y, scale] = s.at;
    frameBox(app, el, [x, y, x, y], { maxScale: scale, ms: 1400 });
  }
  if (s.circuit) {
    await app.pickers.circuit(s.circuit);
    if (live()) frameIndia(app, el); // its own frame would put the southern temples under the card on a phone
  }
  // The pin and the card come when the flight has landed (the card itself waits for its layer's file).
  if (s.site) { await new Promise((r) => setTimeout(r, 1500)); if (live()) { await app.openSite(...s.site); if (!live()) app.siteCard.close(); } } // its file may have come after the step had ended
}

/** The colours of a step's lens in short: on a phone the map's legend has no room beside the panel (study.css shows it there only). */
export const lensKey = (l) => `<div class="st-colours"><b>${esc(l.name)}</b>${l.format === "category" ? (l.id === "divisions" ? l.categories.map((x) => `<span><i style="background:${esc(x.color)}"></i>${esc(x.name)}</span>`).join("") : "")
  : `<span>${esc(formatLensTick(l, 0, 0))}</span><i class="ramp" style="background:linear-gradient(90deg, ${l.ramp.map(esc).join(",")})"></i><span>${esc(formatLensTick(l, 1))}</span>`}</div>`;

/** The lens and the layers as they are now; call what it returns to have them back. own: a lens that the visitor chose meanwhile, which is not
 *  the one of the last step, stays. */
export function keepMap(app, { own = false } = {}) {
  const lens = app.state.lens?.id ?? null;
  app.stepLens = lens;
  const resources = app.state.showResources, layers = app.ui.mapToggles().filter((t) => t.on).map((t) => t.id);
  return () => {
    app.siteCard.close();
    app.circuit?.clear();
    app.regions?.mark(null);
    app.stepMarks?.();
    if (app.explore?.split.isOpen) app.explore.split.close();
    const now = app.state.lens;
    if (!own || !now || now.id === app.stepLens) app.setLens(lens);
    app.ui.setMapLayers(layers);
    app.setShowResources(resources);
    app.hash.update();
  };
}
