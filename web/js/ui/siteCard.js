// The card of one place on the map: a temple, a station, a dam, a peak, a wonder. It opens when a site is clicked, picked
// in the search box, or named in a link (#site=heritage:Q9141), and a pin marks the place while it is open.
//
// A static map layer takes part by having card(item) → {id, x, y, …} or null (this item has no card), and
// find(id) → item, so a link or a search result can open it:
//   id, x, y        its id in the layer and its place (map km)
//   district        the district the place itself lies in (index into world.json counties), worked out by the pipeline
//   wikidata        its Wikidata item (Q…); wikipedia: true when the English Wikipedia has an article on it
//   ring            its ring or line on the map (app/regionCards.js draws it): no pin then
//   list            [{label, run()}]: its members, as buttons (a pilgrimage circuit); more: how many are left out
//   links           [{label, url}]; actions [{label, icon, run(), main: true for the one under the name}]; city: the id of a census city it stands for
// The text is the layer's own tooltip.
import { esc } from "../format.js";
import { placeFacts } from "../app/placeFacts.js";
import { factContext } from "../app/didYouKnow.js";
import { icon } from "./icon.js";
import { SITE_FACTS } from "../ext/heritage/siteFacts.js";
import { refocus } from "./infoPanel.js";
import { drawn, pick, placeName } from "../i18n/index.js";
import { pickPlace } from "../app/searchIndex.js";
import { fillNear } from "./nearHtml.js";
import { textScale } from "./bigText.js";
import { LABEL_FONT } from "../world.js";
import { installRegions } from "../app/regionCards.js";

// Wikidata's own redirect from an item to its article: https://www.wikidata.org/wiki/Special:GoToLinkedPage
// It takes several wikis and opens the first that has an article (getArguments in SpecialGoToLinkedPage.php of
// https://github.com/wikimedia/mediawiki-extensions-Wikibase): in Hindi the Hindi article, else the English one.
const wikipediaUrl = (q) => `https://www.wikidata.org/wiki/Special:GoToLinkedPage/${pick("enwiki", "hiwiki,enwiki")}/${q}`;
let ruler = null;
const nameWidth = (name) => { ruler ??= document.createElement("canvas").getContext("2d"); ruler.font = `600 15px ${LABEL_FONT}`; return ruler.measureText(name).width; };
const isQ = (q) => /^Q\d+$/.test(q || "");

export function initSiteCard(app, { visibleArea, flyTo, openDistrict, near, mapsUrl, cite, panelName }) {
  const el = document.createElement("section");
  el.id = "site-card";
  el.className = "panel site-card";
  el.hidden = true;
  el.setAttribute("role", "region");
  document.body.appendChild(el);
  el.addEventListener("scroll", () => el.classList.toggle("scrolled", el.scrollTop > 24), { passive: true });
  let open = null; // {layer, item, info, name, src: the layer itself}
  let moved = false; // did the visitor scroll this card? Text that comes later leaves it where it is then
  for (const type of ["wheel", "touchmove", "keydown"]) el.addEventListener(type, () => (moved = true), { passive: true });
  const top = () => { moved = false; el.scrollTo({ top: 0, behavior: "instant" }); };
  const regions = installRegions(app);
  let restore = null;

  app.registerOverlay({
    id: "site-ring", z: 60, space: "screen",
    draw(ctx, cam) {
      if (!open || open.info.ring) return;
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
      // Its name beside it, on the left where the right edge of the map is near.
      const z = textScale(), left = x + 20 + open.labelW * z > cam.w;
      ctx.font = `600 ${15 * z}px ${LABEL_FONT}`;
      ctx.textAlign = left ? "right" : "left";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(10,10,14,.85)";
      ctx.strokeText(open.name, left ? -16 : 16, -21);
      ctx.fillStyle = "#ffe9b0";
      ctx.fillText(open.name, left ? -16 : 16, -21);
    },
  });

  const inEnglish = (l) => /^https:\/\/en\.wikipedia\.org/.test(l.url) && pick("", " (अंग्रेज़ी)");
  const link = (l) => `<a class="btn sc-btn" href="${esc(l.url)}"${l.title ? ` title="${esc(l.title)}"` : ""} target="_blank" rel="noopener">${esc(inEnglish(l) ? `विकिपीडिया${inEnglish(l)}` : l.label)} <span aria-hidden="true">↗</span></a>`;

  /** Said where the pin and the land of the map do not meet: the map is made of hexes some 30 km wide. */
  function offMap(info) {
    if (info.list || info.ring) return "";
    const k = app.w.grid.cellAt(info.x, info.y);
    if (k >= 0 && app.w.raw.owner[k] >= 0) return "";
    if (info.district == null || info.district < 0) return "";
    return pick("The map is drawn in hexes about 30 km wide, too coarse for this island or coast. The pin stands at the true place, so it looks as if it were outside the land.",
      "नक़्शा लगभग 30 किमी चौड़े षट्भुजों से बना है, जो इस द्वीप या तट के लिए बहुत मोटे हैं। पिन असली जगह पर है, इसलिए वह ज़मीन से बाहर दिखता है।");
  }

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
      if (info.wikipedia) links.unshift({ label: "Wikipedia", url: wikipediaUrl(info.wikidata), title: pick("", "हिंदी लेख; जहां वह नहीं है, वहां अंग्रेज़ी") });
      links.push({ label: "Wikidata", url: `https://www.wikidata.org/wiki/${info.wikidata}` });
    }
    if (mapsUrl && !info.list) links.push({ label: "Google Maps", url: mapsUrl(info.x, info.y) });
    const actions = [...(info.actions || [])];
    if (near && !info.list) actions.push({ label: "Near this place", icon: "explore", run: async (b) => {
      const box = el.querySelector(".sc-near"), was = open;
      if (!box.hidden) { box.hidden = true; b.setAttribute("aria-expanded", "false"); return; }
      box.hidden = false;
      b.setAttribute("aria-expanded", "true");
      box.innerHTML = `<p class="muted">Looking through the places on the map…</p>`;
      const groups = await near(info.x, info.y, info.id);
      if (open !== was) return;
      fillNear(box, groups, (e) => { close(); pickPlace(app, e); });
      moved = true;
      // On a phone the list opens below the edge of the card, where nobody would see it.
      el.scrollTo({ top: el.scrollTop + box.getBoundingClientRect().top - el.getBoundingClientRect().top - 44, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    } });
    if (!info.list && app.explore?.rain) actions.push({ label: pick("Drop rain here", "यहां बारिश गिराएं"), icon: "l-rain", minor: true, run: () => app.explore.rain.open([info.x, info.y]) });
    if (cite) actions.push({ label: "Cite this", icon: "pedia", minor: true, run: () => cite() });
    const place = !info.list && openDistrict.at(info.x, info.y, info.district);
    if (place) actions.push({ label: place.label.replace(/ District district$/, " District"), icon: "hills", run: place.open });
    // The tooltip's hint to click says nothing once the card is open.
    const text = html.replace(/<br>\s*<span class="muted">Click [^<]*<\/span>/g, "");
    // The main thing to do here stands right under the name, where a phone shows it without scrolling.
    const act = (a) => `<button type="button" class="btn sc-btn${a.main ? " st-main" : ""}" data-a="${actions.indexOf(a)}">${icon(a.icon, "•", { size: 14 })}${esc(a.label)}</button>`;
    const main = actions.filter((a) => a.main).map(act).join("");
    if (!open) restore = document.activeElement;
    const behind = panelName?.(); // on a phone this card stands in front of the city's or the state's, which comes back after it (style.css)
    open = { layer: layer.id, item, info, name: "", labelW: 0, src: layer };
    el.innerHTML = `<div class="cp-bar"><span class="cp-bar-name" aria-hidden="true"></span><button type="button" class="icon-btn sc-close" aria-label="${matchMedia("(pointer: coarse)").matches ? "Close the card" : "Close the card (Esc)"}">${icon("close", "✕", { size: 12 })}</button></div>
      ${behind ? `<button type="button" class="btn sc-back" data-en><span aria-hidden="true">‹</span> ${esc(pick(`Back to ${placeName(behind)}`, `${placeName(behind)} पर लौटें`))}</button>` : ""}
      <div class="sc-text">${main ? text.replace("<br>", () => `<div class="sc-row sc-main">${main}</div>`) : text}</div>${info.list?.length ? `<div class="here sc-list">${info.list.map((m, k) => `<button type="button" class="chip" data-m="${k}">${esc(m.label)}</button>`).join("")}${info.more ? ` <span class="muted">${pick(`and ${info.more} more on the map`, `और ${info.more} नक्शे पर`)}</span>` : ""}</div>` : ""}
      ${offMap(info) ? `<p class="muted sc-off">${esc(offMap(info))}</p>` : ""}<p class="sc-lead" hidden></p><div class="sc-row">${actions.filter((a) => !a.main && !a.minor).map(act).join("")}
        ${links.slice(0, 1).map(link).join("")}</div><details class="sc-more"><summary>${pick("More", "और")}</summary><div class="sc-row">${actions.filter((a) => a.minor).map(act).join("")}${links.slice(1).map(link).join("")}</div></details><div class="sc-near" hidden></div><div class="sc-facts" hidden></div>`;
    el.querySelectorAll("[data-a]").forEach((b) => (b.onclick = () => actions[+b.dataset.a].run(b)));
    el.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => info.list[+b.dataset.m].run()));
    el.querySelector(".sc-close").onclick = () => close();
    const back = el.querySelector(".sc-back");
    if (back) back.onclick = () => close();
    showFacts();
    const said = el.querySelector(".sc-text b")?.textContent || "Place", name = drawn(placeName(said)); // the pin's name is painted, where i18n cannot reach it
    open.name = name;
    open.labelW = nameWidth(name);
    el.querySelector(".cp-bar-name").textContent = name;
    el.classList.remove("scrolled");
    el.setAttribute("aria-label", name);
    el.hidden = false;
    // Only now: a hidden box cannot be scrolled, and the browser gives it its old place back (also in the middle of a smooth scroll).
    top();
    requestAnimationFrame(() => { if (open?.item === item) top(); });
    document.body.classList.add("site-open");
    if (focus) { // the name, so that a screen reader says what opened, not "Close"
      const head = el.querySelector(".sc-text b") || el.querySelector(".sc-text");
      head.tabIndex = -1;
      head.focus({ preventScroll: true });
    }
    app.emit("site", name); // read out by name (main.js)
    // Keep the place clear of the card and of the panels.
    // (while the map is still flying there: where it will stand when the map lands)
    const { cam } = app, f = cam.flight;
    const [sx, sy] = f ? [(info.x - f.x1) * f.s1 + cam.w / 2, (info.y - f.y1) * f.s1 + cam.h / 2] : cam.toScreen(info.x, info.y), a = visibleArea(), r = el.getBoundingClientRect();
    const under = sx > r.left - 24 && sx < r.right + 24 && sy > r.top - 24 && sy < r.bottom + 24;
    // On a phone a region, a lake or a river that was framed before the card came is framed again in what the card leaves free.
    const at = (px, py) => (f ? [(px - f.x1) * f.s1 + cam.w / 2, (py - f.y1) * f.s1 + cam.h / 2] : cam.toScreen(px, py));
    const box = app.isMobile() && (f || info.ring) && info.box, [bx0, by0] = box ? at(box[0], box[1]) : [], [bx1, by1] = box ? at(box[2], box[3]) : [];
    if (box && (bx0 < a.x0 || by0 < a.y0 || bx1 > a.x1 || by1 > a.y1)) app.fitBounds(...grown(box), { maxScale: 5 });
    else if (!info.ring && (under || sx < a.x0 + 20 || sx > a.x1 - 20 || sy < a.y0 + 20 || sy > a.y1 - 20)) flyTo(info.x, info.y, f?.s1 ?? (info.box ? cam.scale : undefined)); // a river or a lake is not zoomed into
    app.hash.update();
    app.requestDraw();
    return true;
  }

  // The facts under the text: the written ones first (place_facts.json, loaded with the first card), then those worked out from the map's files.
  let written = null, asked = false;
  function showFacts() {
    const box = el.querySelector(".sc-facts"), { layer, item, info } = open;
    if (!asked) {
      asked = true;
      app.loadData("place_facts").then((d) => { written = d?.facts || {}; if (open) { showFacts(); if (!moved) top(); } }, () => { asked = false; });
    }
    // A river known to be one is drawn in pieces ("river:Indus:4"); its written facts are under the first ("river:Indus").
    const id = item.kind === "river" && item.data.full ? String(info.id).replace(/:\d+$/, "") : info.id, w = written?.[`${layer}:${id}`];
    const worked = placeFacts(layer, item, factContext(app));
    // The first written fact stands before the buttons: why the place is worth a look. A site with a sentence of its own has that there already.
    const lead = el.querySelector(".sc-lead"), first = w && !(layer === "heritage" && SITE_FACTS[item.data?.id ?? item.id]);
    lead.hidden = !first;
    lead.textContent = first ? pick(w.en, w.hi)[0] : "";
    const list = (l) => `<ul>${l.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`;
    box.hidden = !w && !worked.length;
    box.innerHTML = `${w ? `<h3>${pick("Did you know?", "क्या आप जानते हैं?")}</h3>${list(pick(w.en, w.hi).slice(first ? 1 : 0))}<a class="sc-src" href="${esc(w.url)}" target="_blank" rel="noopener">${pick("Source", "स्रोत")}: ${esc(/wikipedia\.org/.test(w.url) ? pick("Wikipedia", "विकिपीडिया") : new URL(w.url).hostname.replace(/^www\./, ""))} <span aria-hidden="true">↗</span></a>` : ""}${
      worked.length ? `<h3>${pick("Facts", "तथ्य")}</h3>${list(worked)}` : ""}`;
  }

  function close() {
    if (!open) return false;
    open = null;
    const had = el.contains(document.activeElement);
    el.hidden = true;
    el.innerHTML = "";
    document.body.classList.remove("site-open");
    if (had) refocus(restore);
    app.hash.update();
    app.requestDraw();
    return true;
  }

  // Which switch (Map menu) shows a layer, and which file holds it.
  const HOME = {
    heritage: ["heritage", "heritage"], capitals: ["capitals"], cricket: ["cricket"], towns: ["towns", "towns"], peaks: ["mountains", "mountains"],
    stations: ["stations", "transport"], harbours: ["harbours", "transport"], lakes: ["waters", "waters"], dams: ["dams", "waters"],
    falls: ["waters", "waters"], canals: ["waters", "waters"], metro: ["metro", "transport"], forests: ["forests", "nature"], wildlife: ["protected", "nature"], zoos: ["zoos", "nature"], hubs: [null, "infrastructure"], wonders: ["wonders", "wonders"],
  };

  // The mines and plants are drawn by the map itself, not by a layer: this stands in for one.
  const types = new Map((app.data.resources?.types || []).map((t) => [t.id, t]));
  const items = app.data.resources?.items || [];
  const resourceLayer = {
    id: "resources",
    find: (id) => items[+id] || null,
    card: (it) => ({ id: items.indexOf(it), x: it.at?.[0] ?? it.x, y: it.at?.[1] ?? it.y, district: it.district }),
    tooltip(it) {
      const t = types.get(it.type) || {}, state = app.w.raw.states.find((s) => s.abbr === it.state)?.name;
      return [`<b>${esc(it.name || t.name)}</b>`, `<span class="muted">${esc(t.name || "")}</span>`,
        it.value != null ? `${it.value.toLocaleString("en-IN")} ${esc(t.unit || "")}${t.source === "wri_gppd" ? ` <span class="muted">${pick("in 2019", "2019 में")}</span>` : ""}` : "", it.detail ? esc(it.detail) : "", state ? esc(state) : ""].filter(Boolean).join("<br>");
    },
  };

  /** Open the card of thing `id` of a layer, loading and switching on what it needs. fly: also go there. → Promise<bool> */
  async function openSite(layerId, id, { fly = false, focus = false } = {}) {
    if (layerId === "resources") {
      const item = resourceLayer.find(id);
      if (!item) return false;
      app.setShowResources(true);
      if (types.get(item.type)?.unit === "MW") app.ui.setMapToggle("plants", true);
      if (fly) flyTo(item.x, item.y);
      return show(resourceLayer, item, { focus });
    }
    if (regions[layerId]) {
      const [file, sw] = { ranges: ["mountains", "mountains"], ramsar: ["nature", "ramsar"], circuits: ["heritage", "heritage"] }[layerId] || [];
      if (file) await (app.lazy?.has(file) ? app.ensure(file) : app.loadData(file));
      const item = regions[layerId].find(id), info = item && regions[layerId].card(item);
      if (!item) return false;
      if (sw) app.ui.setMapToggle(sw, true);
      if (fly) app.fitBounds(...grown(info.box), { maxScale: 5 });
      return show(regions[layerId], item, { focus });
    }
    const home = HOME[layerId];
    if (!home) return false;
    if (home[1]) await (app.lazy?.has(home[1]) ? app.ensure(home[1]) : app.loadData(home[1]));
    const layer = app.staticLayers().find((l) => l.id === layerId);
    const item = layer?.find?.(id);
    if (!item) return false;
    if (layerId === "wonders" && /Natural|Mixed/.test(item.data?.metrics?.category)) app.ensure?.("nature");
    const sw = layerId === "hubs" ? (item.kind === "port" ? "ports" : "airports") : home[0];
    if (sw) app.ui.setMapToggle(sw, true);
    const info = layer.card?.(item);
    if (fly && info) {
      if (info.box) app.fitBounds(info.box[0] - 8, info.box[1] - 8, info.box[2] + 8, info.box[3] + 8, { maxScale: 4 });
      else flyTo(info.x, info.y);
    }
    return show(layer, item, { focus });
  }

  // A box with some room round it, and never the whole sea beside it.
  const grown = ([x0, y0, x1, y1]) => { const p = Math.max(8, (x1 - x0) * 0.17, (y1 - y0) * 0.17); return [x0 - p, y0 - p, x1 + p, y1 + p]; };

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
    if (name === "names" && open) return show(open.src, open.item); // in Hindi: the names came after the card
    if (name === "terrain3d" && open?.layer === "peaks") show(app.staticLayers().find((l) => l.id === "peaks"), open.item);
    if (name === "nature" && open?.layer === "wonders") show(app.staticLayers().find((l) => l.id === "wonders"), open.item); // now with its animals
  });
  app.on("mode", ({ name }) => { if (name) close(); });
  return { show, showResource: (item) => show(resourceLayer, item), close, openSite, get isOpen() { return !!open; }, get current() { return open; } };
}
