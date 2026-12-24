// "India in 3D": a relief model of the whole country, and the same country with every state or district as tall as a figure.
//   content.js  names, viewpoints, cuts and the menu of figures     figures.js  what a lens says of each place
//   model.js    the ground, the borders, the camera (no page)        gl.js       the WebGL2 drawing
//   view.js     the screen; it and the files behind it load when the view is first opened
// Address: #view3d=land, land.<viewpoint>, land.cut-<cut>, figures.<lens>, figures.<lens>.districts (content.js readAddress).
// For other features: app.india3d.open({mode: "land" | "figures", look, section, lens, level}) (ids of content.js and lenses.json), .close(), .isOpen.
import { pick } from "../../i18n/index.js";
import { readAddress, writeAddress } from "./content.js";

export function install(app) {
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = new URL("../../../css/india3d.css", import.meta.url).href;
  document.head.append(css);
  let view = null, wanted = null; // wanted: what to open, while the files load

  async function open(o = {}) {
    if (view) return view.show(o);
    const first = !wanted;
    wanted = { mode: "land", ...o };
    if (!first) return;
    app.hash.soon();
    try {
      const { createView } = await import("./view.js");
      if (!wanted) return; // closed meanwhile
      app.panels.close?.();
      view = createView(app, { onClose: () => { view = null; app.hash.soon(); }, onChange: () => app.hash.soon() });
      view.show(wanted);
    } catch (err) {
      console.error("India in 3D failed to open", err);
      app.ui.toast(pick("The 3D view could not be loaded. Check your connection and try again.", "3D दृश्य लोड नहीं हो सका। इंटरनेट देखकर फिर कोशिश करें।"));
    }
    wanted = null;
  }
  function close() { wanted = null; view?.close(); }

  const title = pick("India in 3D", "3D में भारत"), about = pick("India in 3D: the land as a relief model, and figures as heights", "3D में भारत: ज़मीन का उभरा हुआ मॉडल, और ऊंचाई में आंकड़े");
  const button = (cls) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `i3-enter ${cls}`;
    b.dataset.en = "";
    b.title = about;
    b.setAttribute("aria-label", title);
    b.textContent = "3D";
    b.onclick = () => open();
    return b;
  };
  document.getElementById("minimap-wrap")?.append(button("i3-on-map")); // beside the small map; where that is not shown, a round one
  document.body.append(button("panel i3-alone"));

  app.hash.register("view3d", {
    get: () => (view ? writeAddress(view.state) : wanted ? writeAddress(wanted) : null),
    set(v) { const to = readAddress(v); to ? open(to) : close(); },
  });
  app.india3d = { open, close, get isOpen() { return Boolean(view); }, get view() { return view; } };
}
