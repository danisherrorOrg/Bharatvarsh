// The card of one place on the map: a temple, a station, a dam, a peak, a wonder. It opens when a site is clicked, picked
// in the search box, or named in a link (#site=heritage:Q9141), and a pin marks the place while it is open.
//
// A static map layer takes part by having card(item) → {id, x, y, …} or null (this item has no card), and
// find(id) → item, so a link or a search result can open it:
//   id, x, y        its id in the layer and its place (map km)
//   wikidata        its Wikidata item (Q…); wikipedia: true when the English Wikipedia has an article on it
//   links           [{label, url}]; actions [{label, icon, run()}]; city: the id of a census city it stands for
// The text is the layer's own tooltip.
import { esc } from "../format.js";
import { icon } from "./icon.js";

// Wikidata's own redirect from an item to its article: https://www.wikidata.org/wiki/Special:GoToLinkedPage
const wikipediaUrl = (q) => `https://www.wikidata.org/wiki/Special:GoToLinkedPage/enwiki/${q}`;
const isQ = (q) => /^Q\d+$/.test(q || "");

export function initSiteCard(app, { visibleArea, flyTo, openDistrict }) {
  const el = document.createElement("section");
  el.id = "site-card";
  el.className = "panel site-card";
  el.hidden = true;
  el.setAttribute("role", "region");
  document.body.appendChild(el);
  let open = null; // {layer, item, info}
  let restore = null;

  app.registerOverlay({
    id: "site-ring", z: 60, space: "screen",
    draw(ctx, cam) {
      if (!open) return;
      const [x, y] = cam.toScreen(open.info.x, open.info.y);
      // A pin with its tip on the place: the place's own mark and name stay readable beside and under it.
      ctx.translate(x, y - 5);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-3, -9, -11, -13, -11, -22);
      ctx.arc(0, -22, 11, Math.PI, 0);
      ctx.bezierCurveTo(11, -13, 3, -9, 0, 0);
      ctx.closePath();
      ctx.shadowColor = "rgba(0,0,0,.6)";
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = "#ffcf4d";
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = "#3a2508";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -22, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = "#3a2508";
      ctx.fill();
    },
  });

  const link = (l) => `<a class="btn sc-btn" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} <span aria-hidden="true">↗</span></a>`;

  function show(layer, item, { focus = false } = {}) {
    let info = null, html = null;
    try {
      info = layer.card?.(item) || null;
      html = info && layer.tooltip?.(item);
    } catch (err) {
      console.error(`site card: layer "${layer.id}" failed`, err);
    }
    if (!info || !html) return false;
    const links = [...(info.links || [])];
    if (isQ(info.wikidata)) {
      if (info.wikipedia) links.unshift({ label: "Wikipedia", url: wikipediaUrl(info.wikidata) });
      links.push({ label: "Wikidata", url: `https://www.wikidata.org/wiki/${info.wikidata}` });
    }
    const actions = [...(info.actions || [])];
    const place = openDistrict.at(info.x, info.y);
    if (place) actions.push({ label: place.label, icon: "hills", run: place.open });
    // The tooltip's hint to click says nothing once the card is open.
    const text = html.replace(/<br>\s*<span class="muted">Click [^<]*<\/span>/g, "");
    if (!open) restore = document.activeElement;
    open = { layer: layer.id, item, info };
    el.innerHTML = `<button type="button" class="icon-btn sc-close" aria-label="Close the card (Esc)">${icon("close", "✕", { size: 12 })}</button>
      <div class="sc-text">${text}</div>
      <div class="sc-row">${actions.map((a, k) => `<button type="button" class="btn sc-btn" data-a="${k}">${icon(a.icon, "•", { size: 14 })}${esc(a.label)}</button>`).join("")}
        ${links.map(link).join("")}</div>`;
    el.querySelectorAll("[data-a]").forEach((b) => (b.onclick = () => actions[+b.dataset.a].run()));
    el.querySelector(".sc-close").onclick = () => close();
    const name = el.querySelector(".sc-text b")?.textContent || "Place";
    el.setAttribute("aria-label", name);
    el.hidden = false;
    document.body.classList.add("site-open");
    if (focus) el.querySelector(".sc-close").focus({ preventScroll: true });
    // Keep the place clear of the card and of the panels.
    const [sx, sy] = app.cam.toScreen(info.x, info.y), a = visibleArea(), r = el.getBoundingClientRect();
    const under = sx > r.left - 24 && sx < r.right + 24 && sy > r.top - 24 && sy < r.bottom + 24;
    if (!app.cam.flight && (under || sx < a.x0 + 20 || sx > a.x1 - 20 || sy < a.y0 + 20 || sy > a.y1 - 20)) flyTo(info.x, info.y);
    app.hash.update();
    app.requestDraw();
    return true;
  }

  function close() {
    if (!open) return false;
    open = null;
    const had = el.contains(document.activeElement);
    el.hidden = true;
    el.innerHTML = "";
    document.body.classList.remove("site-open");
    if (had && restore && document.contains(restore)) restore.focus();
    app.hash.update();
    app.requestDraw();
    return true;
  }

  // Which switch (Map menu) shows a layer, and which file holds it.
  const HOME = {
    heritage: ["heritage", "heritage"], capitals: ["capitals"], towns: ["towns", "towns"], peaks: ["mountains", "mountains"],
    stations: ["stations", "transport"], harbours: ["harbours", "transport"], lakes: ["waters", "waters"], dams: ["dams", "waters"],
    falls: ["waters", "waters"], wildlife: ["protected", "nature"], zoos: ["zoos", "nature"], hubs: [null, "infrastructure"], wonders: ["wonders", "wonders"],
  };

  /** Open the card of thing `id` of a layer, loading and switching on what it needs. fly: also go there. → Promise<bool> */
  async function openSite(layerId, id, { fly = false, focus = false } = {}) {
    const home = HOME[layerId];
    if (!home) return false;
    if (home[1]) await (app.lazy?.has(home[1]) ? app.ensure(home[1]) : app.loadData(home[1]));
    const layer = app.staticLayers().find((l) => l.id === layerId);
    const item = layer?.find?.(id);
    if (!item) return false;
    const sw = layerId === "hubs" ? (item.kind === "port" ? "ports" : "airports") : home[0];
    if (sw) app.ui.setMapToggle(sw, true);
    const info = layer.card?.(item);
    if (fly && info) {
      if (info.box) app.fitBounds(info.box[0] - 8, info.box[1] - 8, info.box[2] + 8, info.box[3] + 8, { maxScale: 4 });
      else flyTo(info.x, info.y);
    }
    return show(layer, item, { focus });
  }

  let pending = null;
  app.hash.register("site", {
    get: () => (open ? `${open.layer}:${open.info.id}` : pending),
    set: (v) => {
      if (!v) { pending = null; close(); return; }
      pending = v;
      const k = v.indexOf(":");
      const go = () => openSite(v.slice(0, k), v.slice(k + 1), { fly: !/[#&]at=/.test(location.hash) }).then(() => { pending = null; });
      app.extensions ? go() : app.on("extensions", () => { go(); });
    },
  });
  app.on("layer", (name) => { // the list of peaks with a 3D view arrives after the peaks
    if (name === "terrain3d" && open?.layer === "peaks") show(app.staticLayers().find((l) => l.id === "peaks"), open.item);
  });
  app.on("mode", ({ name }) => { if (name) close(); });
  return { show, close, openSite, get isOpen() { return !!open; }, get current() { return open; } };
}
