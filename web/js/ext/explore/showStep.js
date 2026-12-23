// What a step of a story (stories.js) or a lesson (ext/study) does to the map: {site: [layer, id], at: [x, y, css px per km] | home: true, lens, lens2,
// layers: [switches], circuit, resources: false to hide the mines, plants and factories}. And the map as it was before, to put back.
import { frameBox, frameIndia } from "./touch.js";

/** Shows the step beside the panel `el`. live() → false once another step took over or the panel closed. */
export async function showStep(app, el, s, live) {
  app.clearSelection();
  app.siteCard.close();
  app.circuit?.clear();
  if (app.explore?.split.isOpen && !s.lens2) app.explore.split.close();
  app.setLens(s.lens || null);
  app.ui.setMapLayers(s.layers || []);
  if (s.resources != null) app.setShowResources(s.resources);
  app.hash.update();
  if (s.lens2) app.explore.split.show(s.lens, s.lens2);
  if (s.home) frameIndia(app, el);
  if (s.at) { // to the middle of what the card leaves free
    const [x, y, scale] = s.at;
    app.isMobile() ? frameBox(app, el, [x, y, x, y], { maxScale: scale, ms: 1400 }) : app.flyTo(x, y, scale, 1400);
  }
  if (s.circuit) {
    await app.pickers.circuit(s.circuit);
    if (live()) frameIndia(app, el); // its own frame would put the southern temples under the card on a phone
  }
  // The pin and the card come when the flight has landed (the card itself waits for its layer's file).
  if (s.site) { await new Promise((r) => setTimeout(r, 1500)); if (live()) app.openSite(...s.site); }
}

/** The lens and the layers as they are now; call what it returns to have them back. */
export function keepMap(app) {
  const lens = app.state.lens?.id ?? null, resources = app.state.showResources, layers = app.ui.mapToggles().filter((t) => t.on).map((t) => t.id);
  return () => {
    app.siteCard.close();
    app.circuit?.clear();
    if (app.explore?.split.isOpen) app.explore.split.close();
    app.setLens(lens);
    app.ui.setMapLayers(layers);
    app.setShowResources(resources);
    app.hash.update();
  };
}
