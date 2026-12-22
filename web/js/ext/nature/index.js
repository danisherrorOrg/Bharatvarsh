// Nature: protected areas (national parks, wildlife sanctuaries, tiger, elephant and biosphere reserves) and named forests in
// their mapped outlines, the animals seen in each protected area, and zoos, safari parks, botanical gardens and city parks.
// Data: nature.json, loaded after the first frame. The hexes never change: a hex's land cover is world.json's, and the Forest
// lens shows all forest, named or not.
//
// A protected area or forest covers many hexes, so it is not a hover target of its own: the hex tooltip gets a line naming
// it (app.registerCellInfo). The animal signs and the zoos are hover targets. Picking an animal in the search box (or a
// link with #animal=tiger) shows the places it has been seen; Esc clears it.
import { esc, int } from "../../format.js";
import { LABEL_FONT } from "../../world.js";
import { areaText } from "../waters/index.js";
import { createNature, AREA_KIND, ZOO_KIND } from "./model.js";

const muted = (s) => `<span class="muted">${s}</span>`;
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const ZOO_SIGN = { zoo: "🦒", safari: "🦓", botanical_garden: "🌺", park: "🌳" };
const MIN_PX2 = 30; // an area or forest is drawn from this size on screen (css px²)
// stroke, fill (null: none), dashed
const STYLE = {
  biosphere_reserve: ["rgba(122,95,160,.85)", null, true],
  elephant_reserve: ["rgba(125,100,70,.85)", null, true],
  tiger_reserve: ["rgba(200,100,30,.9)", "rgba(200,100,30,.07)", false],
  national_park: ["rgba(36,110,40,.95)", "rgba(70,150,60,.16)", false],
  wildlife_sanctuary: ["rgba(96,118,24,.9)", "rgba(120,150,50,.13)", false], // olive: teal would read as a river
  conservation_reserve: ["rgba(80,130,70,.85)", "rgba(80,140,70,.09)", false],
  community_reserve: ["rgba(80,130,70,.85)", "rgba(80,140,70,.09)", false],
};
const signSize = (Rpx) => Math.max(14, Math.min(26, Rpx * 0.5)); // css px
const zooSize = (Rpx) => Math.max(14, Math.min(24, Rpx * 0.45));
const seen = (b, vp, pad = 0) => b[2] >= vp.x0 - pad && b[0] <= vp.x1 + pad && b[3] >= vp.y0 - pad && b[1] <= vp.y1 + pad;
const signs = (list, n = 3) => list.slice(0, n).map((a) => a.sign).join("");

function addRings(path, rings, minStep) {
  for (const p of rings) {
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

/** A sign on a light disc so it reads over any hex colour. (x, y) screen css px. */
function drawSign(ctx, text, x, y, size) {
  ctx.font = `${size.toFixed(1)}px ${EMOJI_FONT}`;
  const wide = ctx.measureText(text).width;
  const r = size * 0.62;
  ctx.beginPath();
  ctx.roundRect(x - wide / 2 - r * 0.35, y - r, wide + r * 0.7, 2 * r, r);
  ctx.fillStyle = "rgba(250,244,226,.86)";
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(40,60,30,.55)";
  ctx.stroke();
  ctx.fillStyle = "#000";
  ctx.fillText(text, x, y + size * 0.05);
  return wide + r * 0.7;
}

function areaTip(a, stateName) {
  const lines = [`<b>${esc(a.name)}</b> ${muted(esc(AREA_KIND[a.kind] || "Protected area"))}`];
  lines.push(`${areaText(a.area)} as mapped${stateName ? ` · ${esc(stateName)}` : ""}`);
  if (a.animals.length) {
    lines.push(muted("Seen here:"));
    lines.push(a.animals.map((s) => `${s.sign} ${esc(s.name)}`).join("<br>"));
  } else lines.push(muted("None of the map's animals has a record here"));
  lines.push(muted("Outline: © OpenStreetMap contributors · Animals: GBIF.org"));
  return lines.join("<br>");
}

function zooTip(z, stateName) {
  const kind = ZOO_KIND[z.kind] || "Zoo";
  const sub = z.zoo && !["yes", "safari_park"].includes(z.zoo) ? ` (${esc(z.zoo.replace(/_/g, " "))})` : "";
  const lines = [`<b>${esc(z.name)}</b> ${muted(esc(kind) + sub)}`];
  if (z.area_km2 != null) lines.push(areaText(z.area_km2));
  if (stateName) lines.push(esc(stateName));
  lines.push(muted("© OpenStreetMap contributors"));
  return lines.join("<br>");
}

/** The static layers. `m()` → the model or null; `on` → {forests, areas, wildlife, zoos} (read live); `animal()` → the picked
 * animal or null. Exported for the art gallery. */
export function makeNatureLayers(m, on, animal = () => null, stateName = () => "") {
  const sig = () => (m() ? `n1|${animal()?.id || ""}` : "");

  const forests = {
    id: "forests", z: 44, // over the land and its glyphs, under the lakes
    keepClean: true, // part of the land: stays on the clean map
    visible: () => !!on.forests && !!m(), sig,
    draw(ctx, vp, w, o) {
      if (o.lens) return; // a lens owns the hex colours; the Forest lens shows all forest
      const minKm2 = MIN_PX2 / (o.s * o.s), all = new Path2D(), reserved = new Path2D();
      for (const f of m().forests) {
        if (f.area < minKm2) break; // largest first
        if (!seen(f.bbox, vp)) continue;
        addRings(all, f.rings, 0.6 / o.s);
        if (f.reserved) addRings(reserved, f.rings, 0.6 / o.s);
      }
      ctx.lineJoin = "round";
      ctx.fillStyle = "rgba(24,88,40,.24)";
      ctx.fill(all, "evenodd");
      ctx.strokeStyle = "rgba(18,64,28,.55)";
      ctx.lineWidth = Math.min(2, 0.8 + o.Rpx * 0.02) / o.s;
      ctx.stroke(all);
      ctx.setLineDash([4 / o.s, 3 / o.s]); // reserved and protected forests: a dashed edge as on survey maps
      ctx.strokeStyle = "rgba(230,245,200,.7)";
      ctx.stroke(reserved);
      ctx.setLineDash([]);
      if (o.Rpx < 14) return;
      o.screen();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.font = `italic 600 11px ${LABEL_FONT}`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(10,36,16,.75)";
      ctx.fillStyle = "#dff0c8";
      const placed = [], W = (vp.x1 - vp.x0) * o.s, H = (vp.y1 - vp.y0) * o.s;
      for (const f of m().forests) {
        const wide = Math.sqrt(f.area) * o.s;
        if (wide < 70) break;
        const [x, y] = o.toScreen(f.x, f.y);
        if (x < -100 || y < -20 || x > W + 100 || y > H + 20) continue;
        const half = ctx.measureText(f.name).width / 2 + 3, b = [x - half, y - 8, x + half, y + 8];
        if (half * 2 > wide * 1.6 || placed.some((p) => b[0] < p[2] && p[0] < b[2] && b[1] < p[3] && p[1] < b[3])) continue;
        placed.push(b);
        ctx.strokeText(f.name, x, y);
        ctx.fillText(f.name, x, y);
      }
    },
  };

  const areas = {
    id: "protected-areas", z: 58, // over roads and rail, under the city tiles
    visible: () => !!on.areas && !!m(), sig,
    draw(ctx, vp, w, o) {
      const minKm2 = MIN_PX2 / (o.s * o.s), pick = animal();
      ctx.lineJoin = "round";
      for (const a of m().areas) { // largest first, so a park lies on top of the reserve around it
        if (a.area < minKm2 || !seen(a.bbox, vp)) continue;
        const [stroke, fill, dashed] = STYLE[a.kind] || STYLE.conservation_reserve;
        const path = new Path2D();
        addRings(path, a.rings, 0.6 / o.s);
        const lit = pick && a.animals.includes(pick);
        if (fill && !o.lens) {
          ctx.fillStyle = fill;
          ctx.fill(path, "evenodd");
        }
        if (lit) {
          ctx.fillStyle = "rgba(255,196,60,.22)";
          ctx.fill(path, "evenodd");
        }
        ctx.lineWidth = (lit ? 2.6 : o.lens ? 1 : Math.min(2.2, 1 + o.Rpx * 0.025)) / o.s;
        ctx.strokeStyle = lit ? "rgba(255,190,40,.95)" : stroke;
        if (dashed) ctx.setLineDash([6 / o.s, 4 / o.s]);
        ctx.stroke(path);
        ctx.setLineDash([]);
      }
      if (o.Rpx < 10 || o.lens) return;
      o.screen();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.font = `600 12px ${LABEL_FONT}`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(14,40,16,.8)";
      ctx.fillStyle = "#e8f6d4";
      const placed = [], W = (vp.x1 - vp.x0) * o.s, H = (vp.y1 - vp.y0) * o.s;
      for (const a of m().areas) {
        const wide = Math.sqrt(a.area) * o.s;
        if (wide < 60) break;
        const [x, y] = o.toScreen(a.x, a.y);
        if (x < -120 || y < -20 || x > W + 120 || y > H + 20) continue;
        const half = ctx.measureText(a.name).width / 2 + 4, ty = y - (on.wildlife && a.animals.length ? 18 : 0);
        const b = [x - half, ty - 9, x + half, ty + 9];
        if (half * 2 > wide * 2 || placed.some((p) => b[0] < p[2] && p[0] < b[2] && b[1] < p[3] && p[1] < b[3])) continue;
        placed.push(b);
        ctx.strokeText(a.name, x, ty);
        ctx.fillText(a.name, x, ty);
      }
    },
  };

  const sightings = {
    id: "animal-sightings", z: 59, // the picked animal's records, over the areas
    visible: () => !!m() && !!animal(), sig,
    draw(ctx, vp, w, o) {
      const a = animal(), r = Math.max(3, Math.min(9, o.Rpx * 0.25)) / o.s;
      ctx.fillStyle = "rgba(255,170,30,.55)";
      ctx.strokeStyle = "rgba(90,40,0,.8)";
      ctx.lineWidth = 1 / o.s;
      for (const [x, y, n] of a.cells) {
        if (x < vp.x0 - 20 || x > vp.x1 + 20 || y < vp.y0 - 20 || y > vp.y1 + 20) continue;
        ctx.beginPath();
        ctx.arc(x, y, r * (1 + Math.min(1.5, Math.log10(n))), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    },
  };

  const wildlife = {
    id: "wildlife", z: 66, minRpx: 5, // over ports and airports, under the wonders
    visible: () => !!on.wildlife && !!m(), sig,
    draw(ctx, vp, w, o) {
      if (o.lens) return;
      const size = signSize(o.Rpx);
      o.screen();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const W = (vp.x1 - vp.x0) * o.s, H = (vp.y1 - vp.y0) * o.s;
      for (const a of m().signsAt(o.Rpx, w.grid.R, size)) {
        const [x, y] = o.toScreen(a.x, a.y);
        if (x < -80 || y < -40 || x > W + 80 || y > H + 40) continue;
        drawSign(ctx, signs(a.animals), x, y, size);
      }
    },
    hit(x, y, Rpx) {
      const size = signSize(Rpx), a = m().nearest(m().signsAt(Rpx, wildlife.R, size), x, y, (size * 1.2 * wildlife.R) / Rpx);
      return a && { kind: "protected_area", data: a };
    },
    tooltip: (it) => areaTip(it.data, stateName(it.data.state)),
    R: 16,
  };

  const zoos = {
    id: "zoos", z: 66, minRpx: 9,
    visible: () => !!on.zoos && !!m(), sig,
    draw(ctx, vp, w, o) {
      const size = zooSize(o.Rpx);
      o.screen();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const W = (vp.x1 - vp.x0) * o.s, H = (vp.y1 - vp.y0) * o.s, list = m().zoosAt(o.Rpx, w.grid.R, size), named = [];
      if (o.lens) ctx.globalAlpha = 0.7;
      for (const z of list) {
        const [x, y] = o.toScreen(z.x, z.y);
        if (x < -40 || y < -40 || x > W + 40 || y > H + 40) continue;
        drawSign(ctx, ZOO_SIGN[z.kind] || "🦒", x, y, size);
        named.push([z, x, y]);
      }
      ctx.globalAlpha = 1;
      if (o.Rpx < 24 || o.lens) return;
      ctx.font = `600 11px ${LABEL_FONT}`;
      ctx.textBaseline = "top";
      ctx.lineJoin = "round";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(25,18,10,.75)";
      ctx.fillStyle = "#fff3d6";
      const placed = [];
      for (const [z, x, y] of named) {
        const top = y + size * 0.7, half = ctx.measureText(z.name).width / 2 + 3, b = [x - half, top, x + half, top + 13];
        if (placed.some((p) => b[0] < p[2] && p[0] < b[2] && b[1] < p[3] && p[1] < b[3])) continue;
        placed.push(b);
        ctx.strokeText(z.name, x, top);
        ctx.fillText(z.name, x, top);
      }
    },
    hit(x, y, Rpx) {
      const size = zooSize(Rpx), z = m().nearest(m().zoosAt(Rpx, zoos.R, size), x, y, (size * 0.6 * zoos.R) / Rpx);
      return z && { kind: "zoo", data: z };
    },
    tooltip: (it) => zooTip(it.data, stateName(it.data.state)),
    R: 16,
  };
  return [forests, areas, sightings, wildlife, zoos];
}

export function install(app) {
  let model = null, picked = null;
  const on = { forests: true, areas: true, wildlife: true, zoos: true };
  const { w } = app;
  const stateName = (abbr) => w.raw.states.find((s) => s.abbr === abbr)?.name || "";
  const layers = makeNatureLayers(() => model, on, () => picked, stateName);
  for (const l of layers) {
    if (l.R) l.R = w.grid.R;
    app.registerStaticLayer(l);
  }
  const toggle = (id, key, label, icon, title) => app.ui.addMapToggle({
    id, label, icon, default: true, title,
    get: () => on[key],
    set: (v) => { on[key] = !!v; app.requestDraw(); },
  });
  toggle("forests", "forests", "Forests", "l-forest", "Named forests, and reserved and protected forests, in their OpenStreetMap outlines");
  toggle("protected", "areas", "Protected areas", "l-forest",
    "National parks, wildlife sanctuaries, tiger, elephant and biosphere reserves (OpenStreetMap outlines)");
  toggle("wildlife", "wildlife", "Wildlife", "l-forest", "Animals seen in each protected area (GBIF records); search an animal to see where it has been seen");
  toggle("zoos", "zoos", "Zoos and gardens", "l-forest", "Zoos, safari parks, botanical gardens and large city parks (OpenStreetMap)");

  const pick = (id, { fly = true } = {}) => {
    const a = (id && model?.animalById.get(id)) || null;
    if (a === picked) return;
    picked = a;
    app.hash.update();
    app.requestDraw();
    if (!a) return;
    app.ui.setMapToggle("protected", true);
    app.ui.toast?.(`${a.sign} ${a.name}: ${int(a.records)} records, seen in ${int(a.areas)} protected areas. Esc clears it.`);
    if (fly) {
      const xs = a.cells.map((c) => c[0]), ys = a.cells.map((c) => c[1]), pad = 30;
      app.fitBounds(Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad);
    }
  };
  let pending = null; // an #animal= that arrived before the data
  app.hash.register("animal", {
    get: () => picked?.id || null,
    set: (v) => { if (model) pick(v, { fly: false }); else pending = v; },
  });
  app.on("escape", () => {
    if (!picked) return false;
    pick(null);
    return true;
  });

  app.registerCellInfo({
    id: "nature",
    tooltip(cell, x, y) {
      if (!model) return "";
      const lines = [];
      if (on.areas) {
        for (const a of model.areasAt(x, y).slice(0, 2)) {
          const animals = on.wildlife && a.animals.length ? ` ${signs(a.animals, 6)}` : "";
          lines.push(`<b>${esc(a.name)}</b> ${muted(`${esc(AREA_KIND[a.kind] || "Protected area")} · ${areaText(a.area)}`)}${animals}`);
        }
      }
      const f = on.forests ? model.forestAt(x, y) : null;
      if (f) lines.push(`<b>${esc(f.name)}</b> ${muted(`${f.reserved ? "Reserved or protected forest" : "Forest"} · ${areaText(f.area)}`)}`);
      return lines.join("<br>");
    },
  });

  app.loadData("nature").then((d) => {
    if (!d) return;
    model = createNature(d);
    app.nature = model;
    app.search.add?.(searchEntries(model, w, pick));
    if (pending) pick(pending, { fly: false });
    app.requestDraw();
  }).catch((err) => console.warn("nature failed to load", err));
}

/** Protected areas, forests, zoos and animals for the search box. */
function searchEntries(model, w, pick) {
  const { width, height } = w.raw;
  const abbrs = new Map(w.raw.states.map((s) => [s.abbr, s.name]));
  const fly = (b, toggle) => (app) => {
    app.ui.setMapToggle(toggle, true);
    const pad = Math.max(8, (b[2] - b[0]) * 0.15, (b[3] - b[1]) * 0.15);
    app.fitBounds(Math.max(0, b[0] - pad), Math.max(0, b[1] - pad), Math.min(width, b[2] + pad), Math.min(height, b[3] + pad), { maxScale: 4 });
  };
  const out = [];
  for (const a of model.areas) {
    out.push({ name: a.name, icon: "l-forest", size: a.area, pick: fly(a.bbox, "protected"),
      sub: [AREA_KIND[a.kind], abbrs.get(a.state), areaText(a.area), signs(a.animals, 4)].filter(Boolean).join(" · ") });
  }
  for (const f of model.forests) {
    out.push({ name: f.name, icon: "l-forest", size: f.area / 10, pick: fly(f.bbox, "forests"),
      sub: [f.reserved ? "Reserved forest" : "Forest", abbrs.get(f.state), areaText(f.area)].filter(Boolean).join(" · ") });
  }
  for (const z of model.zoos) {
    out.push({ name: z.name, icon: "l-forest", size: z.area_km2 || 0,
      pick: (app) => { app.ui.setMapToggle("zoos", true); app.flyTo(z.x, z.y, 4); },
      sub: [ZOO_KIND[z.kind], abbrs.get(z.state)].filter(Boolean).join(" · ") });
  }
  for (const a of model.animals) {
    out.push({ name: a.name, icon: "l-forest", size: 1e6 + a.records, pick: () => pick(a.id),
      sub: `${a.sign} Animal · ${a.scientific} · seen in ${int(a.areas)} protected areas` });
  }
  return out;
}
