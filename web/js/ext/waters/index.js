// Water bodies and dams: every lake, tank and reservoir of 10 hectares or more in its real outline, the rivers of OpenStreetMap,
// and the names of rivers, lakes and seas. Data: waters.json, loaded after the first frame.
//
// While the switch is on, the rivers here replace the few coarse ones in world.json (w.rivers, read by drawRivers);
// with it off, or without the file, the map draws world.json's rivers as before. The hexes never change: a hex is
// land or water by the rules in world.json, and lakes smaller than that are drawn over the land hexes.
import { esc, int } from "../../format.js";
import { LABEL_FONT } from "../../world.js";
import { LAKE_RGB } from "../../render/art/water.js";
import { drawDam } from "../../render/art/sites.js";
import { createWaters } from "./model.js";
import { createCanals, makeCanalLayers } from "./canals.js";

const KIND = { reservoir: "Reservoir", lake: "Lake", lagoon: "Lagoon", unknown: "Lake, tank or reservoir" };
const MIN_PX2 = 3.5; // a lake is drawn from this size on screen (css px²): all of them at the closest zoom
const muted = (s) => `<span class="muted">${s}</span>`;
export const areaText = (a) => (a >= 10 ? `${int(a)} km²` : a >= 1 ? `${a.toFixed(1)} km²` : `${Math.round(a * 100)} hectares`);

function lakeTip(l, stateName) {
  const kind = KIND[l.kind] || KIND.unknown;
  const lines = [l.name ? `<b>${esc(l.name)}</b> ${muted(esc(kind))}` : `<b>${esc(kind)}</b> ${muted("no name in the data")}`];
  lines.push(`${areaText(l.area)}${l.depth != null ? ` · about ${esc(l.depth)} m deep on average` : ""}`);
  if (l.volume != null) lines.push(`Holds about ${l.volume >= 1000 ? `${(l.volume / 1000).toFixed(1)} billion` : `${int(Math.max(1, l.volume))} million`} m³`);
  if (stateName) lines.push(esc(stateName));
  lines.push(muted(l.id < 0 ? "© OpenStreetMap contributors" : "HydroLAKES: mapped outline; depth and volume are mostly modelled."));
  return lines.join("<br>");
}
function riverTip(r) {
  const lines = [`<b>${esc(r.name)}</b> ${muted("River")}`];
  if (r.length != null) lines.push(`About ${int(r.length)} km as mapped`);
  lines.push(muted("© OpenStreetMap contributors"));
  return lines.join("<br>");
}

function damTip(d, stateName) {
  const lines = [`<b>${esc(d.name || "Dam")}</b> ${muted(d.building ? "under construction" : d.name ? "Dam" : "no name in the data")}`];
  const size = [d.height_m != null ? `<b>${int(d.height_m)} m</b> high` : null, d.length_m != null ? `${int(d.length_m)} m long` : null].filter(Boolean);
  if (size.length) lines.push(size.join(" · "));
  if (d.river) lines.push(`On the ${esc(d.river)}`);
  if (d.water) lines.push(`Holds back ${d.water.name ? esc(d.water.name) : "a reservoir"} (${areaText(d.water.area)})`);
  if (d.opened) lines.push(`Opened in ${esc(d.opened)}`);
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
    tooltip: (it) => (it.kind === "lake" ? lakeTip(it.data, stateName(it.data.state)) : riverTip(it.data)),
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
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.lineJoin = "round";
      ctx.font = `600 11px ${LABEL_FONT}`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(25,18,10,.75)";
      ctx.fillStyle = "#fff3d6";
      const placed = [];
      for (const d of m().damsAt(o.Rpx, w.grid.R, size)) {
        if (!d.name) continue;
        const [x, y] = o.toScreen(d.x, d.y), top = y + size * 0.3, half = ctx.measureText(d.name).width / 2 + 3;
        if (x < -90 || y < -40 || x > (vp.x1 - vp.x0) * o.s + 90 || y > (vp.y1 - vp.y0) * o.s + 40) continue;
        const b = [x - half, top, x + half, top + 13];
        if (placed.some((p) => b[0] < p[2] && p[0] < b[2] && b[1] < p[3] && p[1] < b[3])) continue;
        placed.push(b);
        ctx.strokeText(d.name, x, top);
        ctx.fillText(d.name, x, top);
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
  };

  const names = {
    id: "water-names", z: 62, // over the city tiles, under the edge mist, icons and state names
    visible, sig,
    draw(ctx, vp, w, o) {
      if (o.lens) return;
      o.screen();
      const W = (vp.x1 - vp.x0) * o.s, H = (vp.y1 - vp.y0) * o.s;
      const placed = [];
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      const write = (text, x, y, px, { angle = 0, halo = "rgba(12,34,54,.7)", ink = "#cfe8f7", dy = 0 } = {}) => {
        if (x < -80 || y < -40 || x > W + 80 || y > H + 40) return false;
        ctx.font = `italic ${px.toFixed(1)}px ${LABEL_FONT}`;
        const tw = ctx.measureText(text).width / 2 + 5, th = px * 0.7;
        const c = Math.abs(Math.cos(angle)), n = Math.abs(Math.sin(angle));
        const bw = tw * c + th * n, bh = tw * n + th * c;
        const b = [x - bw, y + dy - bh, x + bw, y + dy + bh];
        if (placed.some((p) => b[0] < p[2] && p[0] < b[2] && b[1] < p[3] && p[1] < b[3])) return false;
        placed.push(b);
        ctx.save();
        ctx.translate(x, y + dy);
        ctx.rotate(angle);
        ctx.strokeStyle = halo;
        ctx.lineWidth = Math.max(2, px * 0.2);
        ctx.strokeText(text, 0, 0);
        ctx.fillStyle = ink;
        ctx.fillText(text, 0, 0);
        ctx.restore();
        return true;
      };
      for (const q of m().seas) {
        const px = Math.min(44, q.size * o.s);
        if (px >= 9) write(q.name, ...o.toScreen(q.x, q.y), px, { halo: "rgba(12,34,54,.35)", ink: "rgba(196,224,242,.8)" });
      }
      if (o.Rpx < 12) return;
      for (const l of m().lakes) {
        const wide = Math.sqrt(l.area) * o.s; // about how wide it is on screen
        if (wide < 9) break;
        if (!l.name || !seen(l.bbox, vp, 0)) continue;
        write(l.name, ...o.toScreen(l.x, l.y), Math.min(17, 10 + wide * 0.05), { dy: wide < 60 ? wide * 0.4 + 9 : 0 });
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
            if (write(r.name, x + Math.sin(angle) * off, y - Math.cos(angle) * off, px, { angle })) last = [x, y];
          }
        }
      }
    },
  };
  return [lakes, names, dams];
}

export function install(app) {
  let model = null, on = true, damsOn = true;
  const { w } = app;
  const sync = () => { w.rivers = on && model ? model.riverList : null; };
  const layers = makeWaterLayers(() => model, () => on, (abbr) => w.raw.states.find((s) => s.abbr === abbr)?.name || "", () => damsOn);
  layers[0].R = w.grid.R;
  for (const l of layers) app.registerStaticLayer(l);
  let canals = null;
  for (const l of makeCanalLayers(() => canals, () => on, (abbr) => w.raw.states.find((s) => s.abbr === abbr)?.name || "")) {
    l.R = w.grid.R;
    app.registerStaticLayer(l);
  }
  app.ui.addMapToggle({
    id: "waters", label: "Water bodies", icon: "r-hydro", default: true,
    title: "Lakes, tanks and reservoirs of 10 hectares or more (HydroLAKES), rivers, canals and waterfalls (OpenStreetMap) and their names",
    get: () => on,
    set: (v) => { on = !!v; sync(); app.requestDraw(); },
  });
  app.ui.addMapToggle({
    id: "dams", label: "Dams", icon: "t-dam", default: true,
    title: "Dams and barrages (Wikidata and OpenStreetMap); more of them appear as you zoom in",
    get: () => damsOn,
    set: (v) => { damsOn = !!v; app.requestDraw(); },
  });
  app.loadData("waters").then((d) => {
    if (!d) return;
    model = createWaters(d);
    canals = createCanals(d);
    app.waters = model;
    app.canals = canals;
    sync();
    app.search.add?.([...searchEntries(model, w), ...canalEntries(canals, w)]);
    app.requestDraw();
  }).catch((err) => console.warn("waters failed to load", err));
}

/** Named water for the search box: every named river, lake and dam. pick() flies there and turns the layer on. */
function searchEntries(model, w) {
  const { width, height } = w.raw;
  const abbrs = new Map(w.raw.states.map((s) => [s.abbr, s.name]));
  const fly = (b) => (app) => {
    app.ui.setMapToggle("waters", true);
    const pad = Math.max(12, (b[2] - b[0]) * 0.1, (b[3] - b[1]) * 0.1);
    app.fitBounds(Math.max(0, b[0] - pad), Math.max(0, b[1] - pad), Math.min(width, b[2] + pad), Math.min(height, b[3] + pad), { maxScale: 4 });
  };
  const out = [];
  // A short stray piece of a long river (the Ganga's 3 km side channel) is not worth a line of its own.
  const longest = new Map();
  for (const r of model.rivers) if (r.name) longest.set(r.name, Math.max(longest.get(r.name) || 0, r.length || 0));
  for (const r of model.rivers) if (r.name && (r.length || 0) >= longest.get(r.name) * 0.1) out.push({ name: r.name, sub: `River${r.length != null ? ` · about ${int(r.length)} km` : ""}`, size: r.length || 0, pick: fly(r.bbox) });
  for (const l of model.lakes) if (l.name) out.push({ name: l.name, sub: `${KIND[l.kind] || KIND.unknown} · ${abbrs.get(l.state) || ""} · ${areaText(l.area)}`, size: l.area, pick: fly(l.bbox) });
  for (const d of model.dams) {
    if (!d.name) continue;
    out.push({ name: d.name, icon: "t-dam", size: d.height_m || 0, pick: (app) => { app.ui.setMapToggle("dams", true); app.flyTo(d.x, d.y, 3.2); },
      sub: ["Dam", abbrs.get(d.state), d.height_m != null ? `${int(d.height_m)} m high` : null].filter(Boolean).join(" · ") });
  }
  return out;
}

/** Canals and waterfalls for the search box. */
function canalEntries(c, w) {
  const abbrs = new Map(w.raw.states.map((s) => [s.abbr, s.name]));
  const out = [];
  const seen = new Set();
  for (const k of c.canals) {
    if (seen.has(k.name)) continue; // a name in pieces far apart: the longest
    seen.add(k.name);
    const b = k.bbox;
    out.push({ name: k.name, icon: "r-hydro", size: k.length, sub: `Canal · about ${int(k.length)} km`,
      pick: (app) => { app.ui.setMapToggle("waters", true); app.fitBounds(b[0] - 8, b[1] - 8, b[2] + 8, b[3] + 8, { maxScale: 4 }); } });
  }
  for (const f of c.falls) {
    out.push({ name: f.name, icon: "r-hydro", size: f.height_m || 1,
      sub: ["Waterfall", abbrs.get(f.state), f.height_m != null ? `${int(f.height_m)} m` : null].filter(Boolean).join(" · "),
      pick: (app) => { app.ui.setMapToggle("waters", true); app.flyTo(f.x, f.y, 4); } });
  }
  return out;
}
