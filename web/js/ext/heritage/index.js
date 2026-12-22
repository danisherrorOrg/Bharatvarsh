// Pilgrimage and heritage: sacred places, temples, mosques, dargahs, gurdwaras, churches, Jain and Buddhist sites, forts, palaces and the
// monuments the Archaeological Survey of India protects (Wikidata), drawn as small marks coloured by faith (stone for forts
// and monuments), the best known first. Sites on a pilgrimage circuit wear a gold ring; picking a circuit in the search
// box shows only its sites, named (Escape shows all again). Data: heritage.json, loaded after the first frame.
import { esc, int } from "../../format.js";
import { LABEL_FONT } from "../../world.js";
import { createHeritage } from "./model.js";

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
  } else if (kind === "palace" || kind === "tomb") {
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
  } else if (kind === "monument") {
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
  const lines = [`<b>${esc(s.name)}</b> ${muted(esc(s.label))}`];
  if (stateName) lines.push(esc(stateName));
  for (const c of s.circuits) lines.push(`<b>${esc(circuitName(c))}</b>`);
  if (s.asi) lines.push("Protected monument (Archaeological Survey of India)");
  if (s.whs) lines.push("World Heritage Site, or part of one");
  lines.push(muted(`Wikidata · ${s.sitelinks === 1 ? "1 Wikipedia has" : `${int(s.sitelinks)} Wikipedias have`} an article`));
  return lines.join("<br>");
}

/** The static layer. `m()` → the model or null; `on()` → the switch; `circuit()` → the circuit picked, or null. Exported
 *  for the art gallery. */
export function makeHeritageLayer(m, on, stateName = () => "", circuit = () => null) {
  const circuitName = (id) => m()?.circuit(id)?.name || id;
  const layer = {
    id: "heritage", z: 62, minRpx: 3, // over the towns, under the stations and peaks
    visible: () => on() && !!m(), sig: () => (m() ? `h1${circuit() || ""}` : ""),
    draw(ctx, vp, w, o) {
      if (o.lens) return;
      const size = markSize(o.Rpx), c = circuit(), list = m().at(o.Rpx, w.grid.R, size * 1.6, c);
      o.screen();
      const W = (vp.x1 - vp.x0) * o.s, H = (vp.y1 - vp.y0) * o.s, shown = [];
      for (const s of list) {
        const [x, y] = o.toScreen(s.x, s.y);
        if (x < -size || y < -size || x > W + size || y > H + size) continue;
        drawSite(ctx, x, y, size, s.kind, s.group, s.circuits.length > 0);
        shown.push([s, x, y]);
      }
      if (o.Rpx < 9 && !c) return;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(40,26,12,.7)";
      const placed = [];
      for (const [s, x, y] of shown) {
        ctx.font = `${s.circuits.length || s.sitelinks >= 12 ? "700" : "600"} 10.5px ${LABEL_FONT}`;
        const lx = x + size * 0.8, tw = ctx.measureText(s.name).width;
        const b = [lx - 2, y - 7, lx + tw + 2, y + 7];
        if (placed.some((q) => b[0] < q[2] && q[0] < b[2] && b[1] < q[3] && q[1] < b[3])) continue;
        placed.push(b);
        ctx.strokeText(s.name, lx, y);
        ctx.fillStyle = s.circuits.length ? "#ffe7a8" : "#fff3e0";
        ctx.fillText(s.name, lx, y);
      }
    },
    hit(x, y, Rpx) {
      const size = markSize(Rpx);
      const s = m().nearest(m().at(Rpx, layer.R, size * 1.6, circuit()), x, y, (size * 0.7 * layer.R) / Rpx);
      return s && { kind: "heritage", data: s };
    },
    tooltip: (it) => tip(it.data, stateName(it.data.state), circuitName),
    R: 16,
  };
  return layer;
}

export function install(app) {
  let model = null, on = true, picked = null; // picked: the circuit shown alone, or null
  const { w } = app;
  const names = new Map(w.raw.states.map((s) => [s.abbr, s.name]));
  const layer = makeHeritageLayer(() => model, () => on, (a) => names.get(a) || "", () => picked);
  layer.R = w.grid.R;
  app.registerStaticLayer(layer);
  app.ui.addMapToggle({
    id: "heritage", label: "Heritage", icon: "l-faith", default: true,
    title: "Temples, mosques, gurdwaras, churches, forts, palaces and protected monuments, and pilgrimage circuits (Wikidata)",
    get: () => on,
    set: (v) => { on = !!v; app.requestDraw(); },
  });
  app.loadData("heritage").then((d) => {
    if (!d) return;
    model = createHeritage(d);
    app.heritage = model;
    app.search.add?.(searchEntries(model, names, (id) => { picked = id; app.requestDraw(); }));
    app.requestDraw();
  }).catch((err) => console.warn("heritage failed to load", err));
  app.on("escape", () => {
    if (!picked) return false;
    picked = null;
    app.requestDraw();
    return true;
  });
}

/** Sites and circuits for the search box. A site flies there (and shows every site again); a circuit shows only its sites. */
function searchEntries(model, names, pick) {
  const out = model.sites.map((s) => ({
    name: s.name, icon: s.group === "heritage" ? "w-landmark" : "l-faith", size: s.sitelinks,
    sub: [s.label, names.get(s.state), ...s.circuits.map((c) => model.circuit(c)?.name)].filter(Boolean).join(" · "),
    pick: (a) => { pick(null); a.ui.setMapToggle("heritage", true); a.flyTo(s.x, s.y, 4); },
  }));
  for (const c of model.circuits) {
    if (!c.sites.length) continue;
    const xs = c.sites.map((s) => s.x), ys = c.sites.map((s) => s.y), pad = 40;
    out.push({
      name: c.name, icon: "l-faith", size: 1000,
      sub: `Pilgrimage circuit · ${c.sites.length} sites on the map${c.unmapped.length ? ` (${c.unmapped.length} not)` : ""} · Esc shows all again`,
      pick: (a) => {
        pick(c.id);
        a.ui.setMapToggle("heritage", true);
        a.fitBounds(Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad);
      },
    });
  }
  return out;
}
