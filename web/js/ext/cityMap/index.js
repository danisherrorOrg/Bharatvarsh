// Illustrated city maps: every city of the site as a drawn picture map, with its real streets and our own drawings of its places.
//   content.js  the cities and the address      scene.js   what stands where, and the drawing of it
//   styles.js   the first cities' colours and life   regions.js  those of all the others, by region
//   about.js    figures about a city            art/       the drawing kit, the landmarks and the general drawings
//   view.js     the screen                      poster.js  the picture to keep, with its list of places
// The files behind view.js load when a map is first opened. Address: #citymap=jodhpur, #citymap=jodhpur.clock-tower.
// For other features: app.cityMap.open(slug or city id, place), .close(), .isOpen, .button(city id) → the city's written fact and the button.
import { pick, placeName } from "../../i18n/index.js";
import { icon } from "../../ui/icon.js";
import { esc } from "../../format.js";
import { readAddress, writeAddress } from "./content.js";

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

  /** name: of the city, where the card is not the city's own (its district's): no fact then. */
  function button(id, name = "") {
    const box = document.createElement("div"), b = document.createElement("button"), fact = document.createElement("p");
    box.className = "cm-entry";
    box.dataset.en = ""; // in both languages already
    fact.className = "cm-entry-fact";
    fact.hidden = true;
    b.type = "button";
    b.className = "cv-open cm-open";
    b.innerHTML = `<span class="cv-open-ic" aria-hidden="true">${icon("map", "▦", { size: 15 })}</span><span>${esc(name ? pick(`Illustrated map of ${name}`, `${placeName(name)}: चित्रों वाला नक्शा`) : pick("Illustrated map", "चित्रों वाला नक्शा"))}</span><span class="cv-open-go" aria-hidden="true">›</span>`;
    b.title = pick("The city as a drawn picture map, with its places", "शहर चित्रों वाले नक्शे में, उसकी जगहों के साथ");
    b.onclick = () => open(String(id));
    box.append(fact, b);
    if (!name) app.loadData("place_facts").then((d) => {
      const w = d?.facts?.[`cities:${id}`];
      if (!w) return;
      fact.innerHTML = `${esc(pick(w.en, w.hi)[0])} <a href="${esc(w.url)}" target="_blank" rel="noopener">${pick("Wikipedia", "विकिपीडिया")} ↗</a>`;
      fact.hidden = false;
    }, () => {}); // main.js says so when a file does not load
    return box;
  }

  app.hash.register("citymap", {
    get: () => { const at = view?.state.slug ? view.state : wanted; return at && readAddress(at.slug) ? writeAddress(at) : null; },
    set(v) { const to = readAddress(v); to ? open(to.slug, to.place) : close(); },
  });
  app.cityMap = { open, close, button, get isOpen() { return Boolean(view); }, get view() { return view; } };
}
