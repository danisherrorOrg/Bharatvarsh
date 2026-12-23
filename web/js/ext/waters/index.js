// Water bodies and dams: every lake, tank and reservoir of 10 hectares or more in its real outline, the rivers of OpenStreetMap,
// and the names of rivers, lakes and seas. Data: waters.json, loaded after the first frame.
//
// While the switch is on, the rivers here replace the few coarse ones in world.json (w.rivers, read by drawRivers);
// with it off, or without the file, the map draws world.json's rivers as before. The hexes never change: a hex is
// land or water by the rules in world.json, and lakes smaller than that are drawn over the land hexes.
import { esc, int } from "../../format.js";
import { LABEL_FONT } from "../../world.js";
import { PRIO, weight } from "../../render/labels.js";
import { lang, pick, placeName, placeOf, toHindi } from "../../i18n/index.js";
import { lazyData } from "../lazy.js";
import { LAKE_RGB } from "../../render/art/water.js";
import { drawDam } from "../../render/art/sites.js";
import { createWaters } from "./model.js";
import { createCanals, makeCanalLayers } from "./canals.js";

const KIND = { reservoir: "Reservoir", lake: "Lake", lagoon: "Lagoon", unknown: "Lake, tank or reservoir" };
const MIN_PX2 = 3.5; // a lake is drawn from this size on screen (css px²): all of them at the closest zoom
const muted = (s) => `<span class="muted">${s}</span>`;
export const areaText = (a) => (a >= 10 ? `${int(a)} km²` : a >= 1 ? `${a.toFixed(1)} km²` : `${Math.round(a * 100)} hectares`);

function lakeTip(l, stateName) {
  const kind = KIND[l.kind] || KIND.unknown, f = l.figures;
  const lines = [l.name ? `<b>${esc(placeOf(l.id, l.name))}</b> ${muted(esc(kind))}` : `<b>${esc(kind)}</b> ${muted("no name in the data")}`];
  // The outline was drawn when the lake was smaller (in the dry season, or before a dam filled), or is one part of it: the published area leads, and the line below says so.
  if (f) lines.push(`${areaText(f.area_km2)}`, muted(pick(`The outline on this map is smaller: ${areaText(l.area)}.`, `इस नक्शे पर इसकी आकृति छोटी है: ${int(l.area)} वर्ग किमी।`)));
  else lines.push(`${areaText(l.area)}${l.depth != null ? ` · about ${esc(l.depth)} m deep on average` : ""}`);
  if (l.volume != null) {
    const big = l.volume >= 1000, v = big ? (l.volume / 1000).toFixed(1) : int(Math.max(1, l.volume));
    lines.push(pick(`Holds about ${v} ${big ? "billion" : "million"} m³`, `लगभग ${v} ${big ? "अरब" : "मिलियन"} घन मीटर पानी समाता है`));
  }
  if (stateName) lines.push(esc(stateName));
  if (f?.note) lines.push(esc(pick(...f.note)));
  if (f) lines.push(muted(pick("Area: Wikipedia", "क्षेत्रफल: विकिपीडिया")));
  lines.push(muted(l.id < 0 ? "© OpenStreetMap contributors" : pick("HydroLAKES: mapped outline; depth and volume are mostly modelled.", "HydroLAKES: नक्शे से ली गई आकृति; गहराई और आयतन ज़्यादातर मॉडल से।")));
  return lines.join("<br>");
}
function riverTip(r, stateName) {
  const hi = lang() === "hi", f = r.facts, link = ([en, h]) => esc(hi ? h : en);
  const lines = [`<b>${esc(placeName(r.name))}</b> ${muted("River")}`];
  if (r.full) lines.push(`About ${int(r.full)} km long`);
  if (f) {
    const row = (label, text) => lines.push(`${muted(label)} ${text}`);
    row(pick("Starts:", "उद्गम:"), link(f.source));
    row(pick("Ends:", "अंत:"), link(f.ends));
    row(pick("States:", "राज्य:"), f.states.map((s) => esc(placeName(stateName(s) || s))).join(", "));
    if (f.tributaries.length) row(pick("Rivers that join it:", "सहायक नदियां:"), f.tributaries.map(link).join(", "));
  }
  // The mapped length only where it is the shorter one: a course that is mapped bend by bend can come out longer.
  if (r.length != null && !(r.full && r.length > r.full * 0.97)) lines.push(r.full ? muted(`${int(r.length)} km of it are mapped here`) : `About ${int(r.length)} km as mapped`);
  lines.push(muted(r.full ? "© OpenStreetMap contributors; facts from Wikipedia" : "© OpenStreetMap contributors"));
  return lines.join("<br>");
}

function damTip(d, stateName) {
  const lines = [`<b>${esc(d.name ? placeOf(d.id, d.name) : "Dam")}</b> ${muted(d.building ? "under construction" : d.name ? "Dam" : "no name in the data")}`];
  const size = [d.height_m != null ? pick(`<b>${int(d.height_m)} m</b> high`, `<b>${int(d.height_m)} मी</b> ऊंचा`) : null, d.length_m != null ? pick(`${int(d.length_m)} m long`, `${int(d.length_m)} मी लंबा`) : null].filter(Boolean);
  if (size.length) lines.push(size.join(" · "));
  if (d.river) lines.push(pick(`On the ${esc(d.river)}`, `${esc(placeName(d.river))} नदी पर`));
  // The same area as on the reservoir's own card: the published one where the outline is too small.
  const wide = d.water && areaText(d.water.figures?.area_km2 ?? d.water.area);
  if (d.water) lines.push(pick(`Holds back ${d.water.name ? esc(d.water.name) : "a reservoir"} (${wide})`, `${d.water.name ? esc(d.water.name === `${d.name} Reservoir` && placeOf(d.id, d.name) !== d.name ? `${placeOf(d.id, d.name)} जलाशय` : placeOf(d.water.id, d.water.name)) : "एक जलाशय"} का पानी रोकता है (${toHindi(wide) || wide})`));
  if (d.opened) lines.push(pick(`Opened in ${esc(d.opened)}`, `${esc(d.opened)} में बना`));
  if (stateName) lines.push(esc(stateName));
  lines.push(muted(d.id.startsWith("osm") ? "© OpenStreetMap contributors" : "Wikidata"));
  return lines.join("<br>");
}
const damSize = (Rpx) => Math.max(12, Math.min(46, Rpx * 0.62)); // css px

/** The static layers. `on()` → bool; `m()` → the model or null. Exported for the art gallery. */
export function makeWaterLayers(m, on, stateName = () => "", damsOn = () => true) {
  const visible = () => on() && !!m();
  const sig = () => (m() ? "w1" : "");
  const seen = (b, vp, pad) => b[2] >= vp.x0 - pad && b[0] <= vp.x1 + pad && b[3] >= vp.y0 - pad && b[1] <= vp.y1 + pad;

  const lakes = {
    id: "lakes", z: 45, // over the land and its glyphs, under the rivers
    keepClean: true, // part of the land: stays on the clean map
    visible, sig,
    draw(ctx, vp, w, o) {
      const minKm2 = MIN_PX2 / (o.s * o.s);
      const path = new Path2D();
      const minStep = 0.6 / o.s; // skip shore points closer than about half a pixel
      for (const l of m().lakes) {
        if (l.area < minKm2) break; // largest first
        if (!seen(l.bbox, vp, 0)) continue;
        for (const p of l.rings) {
          let x = p[0], y = p[1];
          path.moveTo(x, y);
          for (let k = 2; k < p.length; k += 2) {
            if (Math.abs(p[k] - x) + Math.abs(p[k + 1] - y) < minStep) continue;
            x = p[k];
            y = p[k + 1];
            path.lineTo(x, y);
          }
          path.closePath();
        }
      }
      ctx.lineJoin = "round";
      if (o.lens) {
        ctx.fillStyle = "rgba(120,170,210,.5)";
        ctx.fill(path, "evenodd");
        return;
      }
      ctx.strokeStyle = "rgba(38,52,30,.5)";
      ctx.lineWidth = Math.min(3, 1 + o.Rpx * 0.02) / o.s;
      ctx.stroke(path);
      ctx.fillStyle = `rgb(${LAKE_RGB.join(",")})`;
      ctx.fill(path, "evenodd");
    },
    hit(x, y, Rpx) {
      const s = Rpx / lakes.R;
      const l = m().lakeAt(x, y, 4 / s);
      if (l && l.area * s * s >= MIN_PX2) return { kind: "lake", data: l };
      const r = Rpx >= 9 ? m().riverAt(x, y, 4 / s, Rpx) : null;
      return r ? { kind: "river", data: r } : null;
    },
    tooltip: (it) => (it.kind === "lake" ? lakeTip(it.data, stateName(it.data.state)) : riverTip(it.data, stateName)),
    find: (id) => {
      const r = String(id).startsWith("river:") && m()?.riverById(id);
      if (r) return { kind: "river", data: r, picked: true };
      const l = m()?.lakes.find((x) => String(x.id) === String(id)); return l ? { kind: "lake", data: l } : null;
    },
    // Only a lake with a name, or a river picked by name, has a card: a click on a river or an unnamed tank opens the district, as on any land.
    card: (it) => ((it.kind === "lake" && it.data.name) || it.picked ? { id: it.data.id, x: it.data.x, y: it.data.y, district: it.data.district, box: it.data.bbox,
      links: it.data.facts ? [{ label: "Wikipedia", url: it.data.facts.url }] : it.data.figures ? [{ label: "Wikipedia", url: it.data.figures.source }] : [] } : null), // a river: its whole course is marked while the card is open
    R: 16,
  };

  const dams = {
    id: "dams", z: 63, minRpx: 7, // over roads and city tiles, under ports and wonders
    visible: () => damsOn() && !!m(), sig,
    draw(ctx, vp, w, o) {
      const size = damSize(o.Rpx), pad = size / o.s;
      if (o.lens) ctx.globalAlpha = 0.6;
      for (const d of m().damsAt(o.Rpx, w.grid.R, size)) {
        if (d.x > vp.x0 - pad && d.x < vp.x1 + pad && d.y > vp.y0 - pad && d.y < vp.y1 + pad) drawDam(ctx, d.x, d.y, pad);
      }
      if (o.Rpx < 34 || o.lens) return;
      o.screen();
      for (const d of m().damsAt(o.Rpx, w.grid.R, size)) {
        if (!d.name) continue;
        const [x, y] = o.toScreen(d.x, d.y);
        if (x < -90 || y < -40 || x > (vp.x1 - vp.x0) * o.s + 90 || y > (vp.y1 - vp.y0) * o.s + 40) continue;
        o.labels.add({ text: d.name, said: placeOf(d.id, d.name), x, y: y + size * 0.3 + 7, size: 11, font: `600 11px ${LABEL_FONT}`,
          fill: "#fff3d6", stroke: "rgba(25,18,10,.75)", prio: PRIO.DAM + weight(d.height_m || 0, 260) });
      }
    },
    hit(x, y, Rpx) {
      const size = damSize(Rpx), r = (size * 0.45 * lakes.R) / Rpx;
      let best = null, bestD = r;
      for (const d of m().damsAt(Rpx, lakes.R, size)) {
        const q = Math.hypot(d.x - x, d.y - y);
        if (q <= bestD) { bestD = q; best = d; }
      }
      return best && { kind: "dam", data: best };
    },
    tooltip: (it) => damTip(it.data, stateName(it.data.state)),
    find: (id) => { const d = m()?.dams.find((x) => x.id === id); return d ? { kind: "dam", data: d } : null; },
    card: (it) => ({ id: it.data.id, x: it.data.x, y: it.data.y, district: it.data.district, wikidata: /^Q/.test(it.data.id) ? it.data.id : null }),
  };

  const names = {
    id: "water-names", z: 62, // over the city tiles, under the edge mist, icons and state names
    visible, sig,
    draw(ctx, vp, w, o) {
      if (o.lens) return;
      o.screen();
      const W = (vp.x1 - vp.x0) * o.s, H = (vp.y1 - vp.y0) * o.s;
      const write = (text, x, y, px, prio, { angle = 0, halo = "rgba(12,34,54,.7)", ink = "#cfe8f7", dy = 0, once = true, said } = {}) => {
        if (x < -80 || y < -40 || x > W + 80 || y > H + 40) return false;
        o.labels.add({ text, said, x, y: y + dy, size: px, angle, font: `italic ${px.toFixed(1)}px ${LABEL_FONT}`, fill: ink, stroke: halo,
          lw: Math.max(2, px * 0.2), prio, once });
        return true;
      };
      for (const q of m().seas) {
        const px = Math.min(44, q.size * o.s);
        if (px >= 9) write(q.name, ...o.toScreen(q.x, q.y), px, PRIO.SEA, { halo: "rgba(12,34,54,.35)", ink: "rgba(196,224,242,.8)" });
      }
      if (o.Rpx < 12) return;
      for (const l of m().lakes) {
        const wide = Math.sqrt(l.area) * o.s; // about how wide it is on screen
        if (wide < 9) break;
        if (!l.name || !seen(l.bbox, vp, 0)) continue;
        write(l.name, ...o.toScreen(l.x, l.y), Math.min(17, 10 + wide * 0.05), PRIO.LAKE + weight(l.area, 900), { dy: wide < 60 ? wide * 0.4 + 9 : 0, said: placeOf(l.id, l.name) });
      }
      for (const r of m().rivers) {
        if (!r.name || o.Rpx < Math.max(14, r.minRpx * 2.2) || !seen(r.bbox, vp, 0)) continue;
        const px = Math.max(10, 15 - (r.rank - 3) * 0.8);
        let last = null; // the same name again only after a good stretch of screen
        for (const p of r.parts) {
          const n = p.length / 2;
          for (let i = Math.min(3, n >> 1); i < n - 1; i += 6) {
            const [x, y] = o.toScreen(p[i * 2], p[i * 2 + 1]);
            if (x < 40 || y < 20 || x > W - 40 || y > H - 20) continue;
            if (last && Math.hypot(x - last[0], y - last[1]) < 520) continue;
            const a = Math.max(0, i - 3) * 2, b = Math.min(n - 1, i + 3) * 2;
            let angle = Math.atan2(p[b + 1] - p[a + 1], p[b] - p[a]);
            if (angle > Math.PI / 2) angle -= Math.PI;
            else if (angle < -Math.PI / 2) angle += Math.PI;
            // beside the river, not on it
            const off = px * 0.85;
            if (write(r.name, x + Math.sin(angle) * off, y - Math.cos(angle) * off, px, PRIO.RIVER + Math.max(0, 9 - r.rank), { angle, once: false })) last = [x, y];
          }
        }
      }
    },
  };
  return [lakes, names, dams];
}

export function install(app) {
  let model = null, on = false, damsOn = false;
  const { w } = app;
  const sync = () => { w.rivers = on && model ? model.riverList : null; };
  let canals = null;
  const load = lazyData(app, "waters", (d) => {
    model = createWaters(d);
    canals = createCanals(d);
    app.waters = model;
    app.canals = canals;
    sync();
  });
  const layers = makeWaterLayers(() => model, () => on, (abbr) => w.raw.states.find((s) => s.abbr === abbr)?.name || "", () => damsOn);
  layers[0].R = w.grid.R;
  app.registerOverlay({
    id: "river-course", z: 41, space: "world",
    draw(ctx, cam) {
      const it = app.siteCard?.current?.item;
      if (it?.kind !== "river" || !it.data?.parts) return;
      ctx.beginPath();
      for (const p of it.data.parts) {
        ctx.moveTo(p[0], p[1]);
        for (let k = 2; k < p.length; k += 2) ctx.lineTo(p[k], p[k + 1]);
      }
      ctx.lineJoin = ctx.lineCap = "round";
      for (const [px, c] of [[8, "rgba(20,14,4,.55)"], [4.5, "#ffcf4d"]]) { ctx.lineWidth = px / cam.scale; ctx.strokeStyle = c; ctx.stroke(); }
    },
  });
  for (const l of layers) app.registerStaticLayer(l);
  for (const l of makeCanalLayers(() => canals, () => on, (abbr) => w.raw.states.find((s) => s.abbr === abbr)?.name || "")) {
    l.R = w.grid.R;
    app.registerStaticLayer(l);
  }
  app.ui.addMapToggle({
    id: "waters", label: "Water bodies", icon: "r-hydro", default: true,
    title: "Lakes, tanks and reservoirs of 10 hectares or more (HydroLAKES), rivers, canals and waterfalls (OpenStreetMap) and their names",
    get: () => on,
    set: (v) => { on = !!v; if (on) load(); sync(); app.requestDraw(); },
  });
  app.ui.addMapToggle({
    id: "dams", label: "Dams", icon: "t-dam", default: true,
    title: "Dams and barrages (Wikidata and OpenStreetMap); more of them appear as you zoom in",
    get: () => damsOn,
    set: (v) => { damsOn = !!v; if (v) load(); app.requestDraw(); },
  });
}
