// Pilgrimage and heritage: sacred places, temples, mosques, dargahs, gurdwaras, churches, Jain and Buddhist sites, forts, palaces and the
// monuments the Archaeological Survey of India protects (Wikidata), drawn as small marks coloured by faith (stone for forts
// and monuments), the best known first. Sites on a pilgrimage circuit wear a gold ring; picking a circuit in the search
// box shows only its sites, named (Escape shows all again). Data: heritage.json, loaded after the first frame.
import { CIRCUITS_HI } from "../../app/aliases.js";
import { esc, int } from "../../format.js";
import { LABEL_FONT } from "../../world.js";
import { PRIO, weight } from "../../render/labels.js";
import { lang, pick, placeOf } from "../../i18n/index.js";
import { lazyData } from "../lazy.js";
import { SITE_FACTS } from "./siteFacts.js";
import { builtText, createHeritage } from "./model.js";

const muted = (s) => `<span class="muted">${s}</span>`;
// Mark colour of each group: a faith, or "heritage" (forts, palaces, tombs, monuments).
export const GROUP_COLOR = {
  hindu: "#d2691e", muslim: "#1f7a4a", sikh: "#1d4e89", christian: "#6f3c8c", buddhist: "#a8322d", jain: "#b8860b",
  jewish: "#3b6ea8", heritage: "#6b5a45",
};
const GOLD = "#f2c14e";
const markSize = (Rpx) => Math.max(7, Math.min(14, Rpx * 0.3)); // css px

/** One site's mark, centred on (x, y): a disc for a place of worship, a fort's battlement, a palace's or tomb's dome,
 *  a monument's diamond. `ring`: a gold ring (a pilgrimage circuit). */
export function drawSite(ctx, x, y, size, kind, group, ring = false) {
  const r = size / 2;
  ctx.fillStyle = GROUP_COLOR[group] || GROUP_COLOR.heritage;
  ctx.strokeStyle = "rgba(255,248,232,.95)";
  ctx.lineWidth = Math.max(1, size * 0.13);
  ctx.beginPath();
  if (kind === "fort") {
    const t = r * 0.45; // battlement teeth
    ctx.moveTo(x - r, y + r);
    ctx.lineTo(x - r, y - r);
    ctx.lineTo(x - r + t, y - r);
    ctx.lineTo(x - r + t, y - r + t);
    ctx.lineTo(x - t / 2, y - r + t);
    ctx.lineTo(x - t / 2, y - r);
    ctx.lineTo(x + t / 2, y - r);
    ctx.lineTo(x + t / 2, y - r + t);
    ctx.lineTo(x + r - t, y - r + t);
    ctx.lineTo(x + r - t, y - r);
    ctx.lineTo(x + r, y - r);
    ctx.lineTo(x + r, y + r);
    ctx.closePath();
  } else if (kind === "palace" || kind === "tomb" || kind === "museum") {
    ctx.moveTo(x - r, y + r);
    ctx.lineTo(x - r, y + r * 0.1);
    ctx.arc(x, y + r * 0.1, r, Math.PI, 0);
    ctx.lineTo(x + r, y + r);
    ctx.closePath();
  } else if (kind === "place") { // a sacred town, confluence or hill: a pennant on a staff
    ctx.moveTo(x - r * 0.7, y + r);
    ctx.lineTo(x - r * 0.7, y - r);
    ctx.lineTo(x + r, y - r * 0.45);
    ctx.lineTo(x - r * 0.7, y + r * 0.1);
    ctx.closePath();
  } else if (kind === "monument" || kind === "shared") {
    ctx.moveTo(x, y - r * 1.1);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r * 1.1);
    ctx.lineTo(x - r, y);
    ctx.closePath();
  } else {
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();
  if (group !== "heritage" && kind !== "place") { // a light dot: a lamp, a place of worship
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1, r * 0.32), 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,248,232,.95)";
    ctx.fill();
  }
  if (ring) {
    ctx.beginPath();
    ctx.arc(x, y, r + Math.max(2, size * 0.28), 0, Math.PI * 2);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = Math.max(1.5, size * 0.18);
    ctx.stroke();
  }
}

function tip(s, stateName, circuitName) {
  const lines = [`<b>${esc(placeOf(s.id, s.name))}</b> ${muted(esc(s.label))}`];
  if (SITE_FACTS[s.id]) lines.push(esc(pick(...SITE_FACTS[s.id])));
  if (stateName) lines.push(esc(stateName));
  for (const c of s.circuits) lines.push(`<b>${esc(circuitName(c))}</b>`);
  if (s.built) lines.push(`${esc(builtText(s.built))} ${muted("(Wikidata)")}`);
  if (s.note) lines.push(esc(s.note));
  if (s.asi) lines.push("Protected monument (Archaeological Survey of India)");
  if (s.whs) lines.push("World Heritage Site, or part of one");
  lines.push(muted(s.sitelinks ? pick(`Wikidata · ${s.sitelinks === 1 ? "1 Wikipedia has" : `${int(s.sitelinks)} Wikipedias have`} an article`, `विकिडेटा · ${int(s.sitelinks)} भाषाओं के विकिपीडिया में लेख`) : pick("Wikidata", "विकिडेटा")));
  return lines.join("<br>");
}

/** The static layer. `m()` → the model or null; `on()` → the switch; `circuit()` → the circuit picked, or null. Exported
 *  for the art gallery. */
export function makeHeritageLayer(m, on, stateName = () => "", circuit = () => null) {
  const circuitName = (id) => (lang() === "hi" && CIRCUITS_HI[id]) || m()?.circuit(id)?.name || id;
  const layer = {
    id: "heritage", z: 62, get minRpx() { return circuit() ? 0 : 3; }, noLens: true, // over the towns, under the stations and peaks; a circuit also on a phone's whole country
    visible: () => on() && !!m(), sig: () => (m() ? `h1${circuit() || ""}` : ""),
    draw(ctx, vp, w, o) {
      if (o.lens) return;
      const size = markSize(o.Rpx), c = circuit(), list = m().at(o.Rpx, w.grid.R, size * 1.6, c);
      o.screen();
      const W = (vp.x1 - vp.x0) * o.s, H = (vp.y1 - vp.y0) * o.s, shown = [];
      for (const s of list) {
        const [x, y] = o.toScreen(s.x, s.y);
        if (x < -size || y < -size || x > W + size || y > H + size) continue;
        shown.push([s, x, y]);
      }
      // The best known last, on top; a monument that at most one Wikipedia writes about ("Mound", "Ancient Site") is a small mark.
      for (const [s, x, y] of [...shown].reverse()) drawSite(ctx, x, y, s.sitelinks >= 2 || s.listed ? size : size * 0.65, s.kind, s.group, s.circuits.length > 0);
      if (o.Rpx < 9 && !c) return;
      for (const [s, x, y] of shown) {
        const known = s.circuits.length || s.sitelinks >= 12;
        o.labels.add({ text: s.name, said: placeOf(s.id, s.name), x: x + size * 0.8, y, align: "left", size: 10.5, font: `${known ? "700" : "600"} 10.5px ${LABEL_FONT}`,
          fill: s.circuits.length ? "#ffe7a8" : "#fff3e0", stroke: "rgba(40,26,12,.7)",
          prio: c ? PRIO.CAPITAL : (s.sitelinks >= 2 || s.listed ? PRIO.HERITAGE : PRIO.ZOO) + weight(s.sitelinks, 100) + (s.circuits.length ? 5 : 0) });
      }
    },
    hit(x, y, Rpx) {
      const size = markSize(Rpx);
      const s = m().nearest(m().at(Rpx, layer.R, size * 1.6, circuit()), x, y, (size * 0.7 * layer.R) / Rpx);
      return s && { kind: "heritage", data: s };
    },
    tooltip: (it) => tip(it.data, stateName(it.data.state), circuitName),
    find: (id) => { const s = m()?.sites.find((x) => x.id === id); return s ? { kind: "heritage", data: s } : null; },
    card: (it) => ({ id: it.data.id, x: it.data.x, y: it.data.y, district: it.data.district, wikidata: it.data.id,
      // Every site without an ASI number is here because the English Wikipedia has an article on it (heritage.json rules).
      wikipedia: !it.data.asi || it.data.sitelinks >= 5 }),
    R: 16,
  };
  return layer;
}

export function install(app) {
  let model = null, on = false, picked = null; // picked: the circuit shown alone, or null
  const { w } = app;
  const names = new Map(w.raw.states.map((s) => [s.abbr, s.name]));
  const load = lazyData(app, "heritage", (d) => {
    model = createHeritage(d);
    app.heritage = model;
  });
  const layer = makeHeritageLayer(() => model, () => on, (a) => names.get(a) || "", () => picked);
  layer.R = w.grid.R;
  app.registerStaticLayer(layer);
  app.ui.addMapToggle({
    id: "heritage", label: "Heritage", icon: "l-faith", default: true,
    title: "Temples, mosques, gurdwaras, churches, forts, palaces and protected monuments, and pilgrimage circuits (Wikidata)",
    get: () => on,
    set: (v) => { on = !!v; if (on) load(); app.requestDraw(); },
  });
  // A circuit picked in the search box: only its sites, all of them named. Esc shows every site again.
  (app.pickers ??= {}).circuit = (id, { card = false } = {}) => load().then(() => {
    const sites = model?.members(id) || [];
    if (!sites.length) return;
    picked = id;
    const xs = sites.map((s) => s.x), ys = sites.map((s) => s.y), pad = 40, off = model.circuit(id).unmapped.length;
    app.requestDraw();
    app.fitBounds(Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad);
    if (card) return app.openSite("circuits", id, { focus: true }); // from the search box: its sites as a list; a story has a card of its own
    const touch = matchMedia("(pointer: coarse)").matches;
    app.ui.toast?.(pick(`${model.circuit(id).name}: ${int(sites.length)} sites${off ? ` (${off} not on the map)` : ""}. ${touch ? "Tap" : "Click"} the map${touch ? "" : " or press Esc"} to show all again.`,
      `${CIRCUITS_HI[id] || model.circuit(id).name}: ${int(sites.length)} स्थल${off ? ` (${off} नक्शे पर नहीं)` : ""}। सब फिर देखने के लिए नक्शे पर ${touch ? "टैप करें" : "क्लिक करें या Esc दबाएं"}।`));
  });
  app.circuit = { get id() { return picked; }, clear() { picked = null; app.requestDraw(); } };
  // A click on the map beside the sites ends it too (a touch screen has no Esc); with a card open, that click closes the card.
  app.on("mapclick", () => {
    if (!picked || app.siteCard?.isOpen) return false;
    app.circuit.clear();
    return true;
  });
  app.on("escape", () => {
    if (!picked) return false;
    picked = null;
    app.requestDraw();
    return true;
  });
}
