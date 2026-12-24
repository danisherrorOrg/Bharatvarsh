// Illustrated city maps: some cities as a drawn picture map, with their real streets and our own drawings of the landmarks.
//   content.js  the cities and the address      scene.js   what stands where, and the drawing of it
//   styles.js   each city's colours and life    art/       the drawing kit and the landmarks
//   view.js     the screen                      poster.js  the picture to keep, with its list of places
// The files behind view.js load when a map is first opened. Address: #citymap=jodhpur, #citymap=jodhpur.clock-tower.
// For other features: app.cityMap.open(slug, place), .close(), .isOpen, .of(city id) → a slug or null, .button(city id) → a button or null.
import { pick } from "../../i18n/index.js";
import { icon } from "../../ui/icon.js";
import { CITIES, readAddress, writeAddress } from "./content.js";

export function install(app) {
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = new URL("../../../css/citymap.css", import.meta.url).href;
  document.head.append(css);
  let view = null, wanted = null; // wanted: what to open, while the files load

  async function open(slug = "jodhpur", place = null) {
    if (view) return view.show(slug, place);
    const first = !wanted;
    wanted = { slug, place };
    if (!first) return;
    app.hash.soon();
    try {
      const { createView } = await import("./view.js");
      if (!wanted) return; // closed meanwhile
      view = createView(app, { onClose: () => { view = null; app.hash.soon(); }, onChange: () => app.hash.soon() });
      view.show(wanted.slug, wanted.place);
    } catch (err) {
      console.error("the illustrated city map failed to open", err);
      app.ui.toast(pick("The city map could not be loaded. Check your connection and try again.", "शहर का नक्शा लोड नहीं हो सका। इंटरनेट देखकर फिर कोशिश करें।"));
    }
    wanted = null;
  }
  function close() { wanted = null; view?.close(); }

  const of = (id) => CITIES.find((c) => c.city === String(id))?.slug ?? null;
  function button(id) {
    const slug = of(id);
    if (!slug) return null;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "cv-open cm-open";
    b.dataset.en = ""; // in both languages already
    b.innerHTML = `<span class="cv-open-ic" aria-hidden="true">${icon("map", "▦", { size: 15 })}</span><span>${pick("Illustrated map", "चित्रों वाला नक्शा")}</span><span class="cv-open-go" aria-hidden="true">›</span>`;
    b.title = pick("The old city as a drawn picture map, with its landmarks", "पुराना शहर चित्रों वाले नक्शे में, उसकी मशहूर जगहों के साथ");
    b.onclick = () => open(slug);
    return b;
  }

  app.hash.register("citymap", {
    get: () => (view ? writeAddress(view.state) : wanted ? writeAddress(wanted) : null),
    set(v) { const to = readAddress(v); to ? open(to.slug, to.place) : close(); },
  });
  app.cityMap = { open, close, of, button, get isOpen() { return Boolean(view); }, get view() { return view; } };
}
