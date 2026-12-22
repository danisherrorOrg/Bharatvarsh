// Transport: railway stations (Wikidata), metro systems (OpenStreetMap) and the smaller ports and fishing harbours
// (OpenStreetMap, Wikidata), drawn over the hexes. Data: transport.json, loaded after the first frame. The rail links, the
// twelve Major Ports and the airports are ext/layers' (infrastructure.json).
import { esc, int } from "../../format.js";
import { LABEL_FONT } from "../../world.js";
import { createTransport, HARBOUR_KIND, METRO_KIND } from "./model.js";

const muted = (s) => `<span class="muted">${s}</span>`;
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const HARBOUR_SIGN = { port: "⚓", harbour: "⚓", fishing: "🐟" };
const stationSize = (Rpx) => Math.max(5, Math.min(11, Rpx * 0.22)); // css px
const harbourSize = (Rpx) => Math.max(13, Math.min(22, Rpx * 0.42));
const lineWidth = (Rpx) => Math.max(1.6, Math.min(5, Rpx * 0.09)); // css px
const km = (v) => `${v >= 10 ? int(v) : v.toFixed(1)} km`;

/** A railway station: a white disc ringed in railway blue, with a bar for the track. (x, y) css px. */
export function drawStation(ctx, x, y, size, big) {
  const r = size / 2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = big ? "#1d3f7a" : "#fdfbf4";
  ctx.fill();
  ctx.lineWidth = Math.max(1.2, size * 0.18);
  ctx.strokeStyle = big ? "#fdfbf4" : "#1d3f7a";
  ctx.stroke();
}

function drawSign(ctx, text, x, y, size) {
  ctx.font = `${size.toFixed(1)}px ${EMOJI_FONT}`;
  const r = size * 0.62;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(240,246,252,.9)";
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(20,50,90,.6)";
  ctx.stroke();
  ctx.fillStyle = "#000";
  ctx.fillText(text, x, y + size * 0.05);
}

function stationTip(s, stateName) {
  return [`<b>${esc(s.name)}</b> ${muted(`Railway station · ${esc(s.code)}`)}`, esc(stateName || ""),
    muted(`Has an article in ${int(s.sitelinks)} Wikipedia${s.sitelinks === 1 ? "" : "s"} · Wikidata`)].filter(Boolean).join("<br>");
}

function lineTip(l) {
  const m = l.metro;
  return [`<b>${esc(l.name)}</b> ${muted(esc(m.name))}`, `${METRO_KIND[l.kind] || "Metro"} line · about ${km(l.length_km)}`,
    muted(`${esc(m.name)}: ${m.lines.length} line${m.lines.length === 1 ? "" : "s"}, ${int(m.stations.length)} stations as mapped`),
    muted("© OpenStreetMap contributors")].join("<br>");
}

function harbourTip(h, stateName) {
  return [`<b>${esc(h.name)}</b> ${muted(HARBOUR_KIND[h.kind] || "Harbour")}`, esc(stateName || ""),
    muted(h.id.startsWith("Q") ? "Wikidata" : "© OpenStreetMap contributors")].filter(Boolean).join("<br>");
}

/** The static layers. `m()` → the model or null; `on` → {stations, metro, harbours} (read live). Exported for the art gallery. */
export function makeTransportLayers(m, on, stateName = () => "") {
  const sig = () => (m() ? "t1" : "");

  const metro = {
    id: "metro", z: 62, minRpx: 5, // over the city tiles: a metro runs through its city
    visible: () => !!on.metro && !!m(), sig,
    draw(ctx, vp, w, o) {
      const lw = lineWidth(o.Rpx) / o.s;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      for (const net of m().metros) {
        const b = net.bbox;
        if (b[2] < vp.x0 || b[0] > vp.x1 || b[3] < vp.y0 || b[1] > vp.y1) continue;
        for (const pass of [0, 1]) {
          for (const l of net.lines) {
            ctx.beginPath();
            for (const p of l.parts) {
              ctx.moveTo(p[0], p[1]);
              for (let k = 2; k < p.length; k += 2) ctx.lineTo(p[k], p[k + 1]);
            }
            ctx.lineWidth = pass ? lw : lw * 1.9;
            ctx.strokeStyle = pass ? l.colour || "#5a5a6a" : "rgba(255,255,255,.85)";
            ctx.stroke();
          }
        }
      }
      if (o.Rpx < 14) return;
      o.screen();
      const r = Math.max(2, Math.min(4.5, o.Rpx * 0.06)), W = (vp.x1 - vp.x0) * o.s, H = (vp.y1 - vp.y0) * o.s;
      const named = [];
      for (const net of m().metros) {
        for (const s of net.stations) {
          const [x, y] = o.toScreen(s.x, s.y);
          if (x < -10 || y < -10 || x > W + 10 || y > H + 10) continue;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fillStyle = "#fff";
          ctx.fill();
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = "#333";
          ctx.stroke();
          named.push([s, x, y]);
        }
      }
      if (o.Rpx < 48 || o.lens) return;
      ctx.font = `600 10px ${LABEL_FONT}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(255,255,255,.85)";
      ctx.fillStyle = "#222";
      const placed = [];
      for (const [s, x, y] of named) {
        const tw = ctx.measureText(s.name).width, b = [x + r + 2, y - 6, x + r + 4 + tw, y + 6];
        if (placed.some((p) => b[0] < p[2] && p[0] < b[2] && b[1] < p[3] && p[1] < b[3])) continue;
        placed.push(b);
        ctx.strokeText(s.name, x + r + 3, y);
        ctx.fillText(s.name, x + r + 3, y);
      }
    },
    hit(x, y, Rpx) {
      const l = m().lineNear(x, y, (6 * metro.R) / Rpx);
      return l && { kind: "metro_line", data: l };
    },
    tooltip: (it) => lineTip(it.data),
    R: 16,
  };

  const stations = {
    id: "stations", z: 63, minRpx: 4,
    visible: () => !!on.stations && !!m(), sig,
    draw(ctx, vp, w, o) {
      const size = stationSize(o.Rpx), list = m().stationsAt(o.Rpx, w.grid.R, size * 1.6);
      o.screen();
      const W = (vp.x1 - vp.x0) * o.s, H = (vp.y1 - vp.y0) * o.s, shown = [];
      if (o.lens) ctx.globalAlpha = 0.75;
      for (const s of list) {
        const [x, y] = o.toScreen(s.x, s.y);
        if (x < -size || y < -size || x > W + size || y > H + size) continue;
        drawStation(ctx, x, y, size, s.sitelinks >= 8);
        shown.push([s, x, y]);
      }
      ctx.globalAlpha = 1;
      if (o.Rpx < 10 || o.lens) return;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(14,24,48,.75)";
      ctx.fillStyle = "#e6eeff";
      const placed = [];
      for (const [s, x, y] of shown) {
        if (o.Rpx < 20 && s.sitelinks < 5) continue; // far out, only the best known are named
        ctx.font = `${s.sitelinks >= 8 ? "700" : "600"} 10px ${LABEL_FONT}`;
        const lx = x + size * 0.8, tw = ctx.measureText(s.name).width, b = [lx - 1, y - 7, lx + tw + 2, y + 7];
        if (placed.some((p) => b[0] < p[2] && p[0] < b[2] && b[1] < p[3] && p[1] < b[3])) continue;
        placed.push(b);
        ctx.strokeText(s.name, lx, y);
        ctx.fillText(s.name, lx, y);
      }
    },
    hit(x, y, Rpx) {
      const size = stationSize(Rpx), s = m().nearest(m().stationsAt(Rpx, stations.R, size * 1.6), x, y, (size * 0.9 * stations.R) / Rpx);
      return s && { kind: "station", data: s };
    },
    tooltip: (it) => stationTip(it.data, stateName(it.data.state)),
    R: 16,
  };

  const harbours = {
    id: "harbours", z: 65, minRpx: 7, // beside the Major Ports
    visible: () => !!on.harbours && !!m(), sig,
    draw(ctx, vp, w, o) {
      if (o.lens) return;
      const size = harbourSize(o.Rpx), list = m().harboursAt(o.Rpx, w.grid.R, size);
      o.screen();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const W = (vp.x1 - vp.x0) * o.s, H = (vp.y1 - vp.y0) * o.s, shown = [];
      for (const h of list) {
        const [x, y] = o.toScreen(h.x, h.y);
        if (x < -30 || y < -30 || x > W + 30 || y > H + 30) continue;
        drawSign(ctx, HARBOUR_SIGN[h.kind] || "⚓", x, y, size);
        shown.push([h, x, y]);
      }
      if (o.Rpx < 24) return;
      ctx.font = `600 10px ${LABEL_FONT}`;
      ctx.textBaseline = "top";
      ctx.lineJoin = "round";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(10,28,48,.8)";
      ctx.fillStyle = "#e4f1ff";
      const placed = [];
      for (const [h, x, y] of shown) {
        const top = y + size * 0.7, half = ctx.measureText(h.name).width / 2 + 2, b = [x - half, top, x + half, top + 12];
        if (placed.some((p) => b[0] < p[2] && p[0] < b[2] && b[1] < p[3] && p[1] < b[3])) continue;
        placed.push(b);
        ctx.strokeText(h.name, x, top);
        ctx.fillText(h.name, x, top);
      }
    },
    hit(x, y, Rpx) {
      const size = harbourSize(Rpx), h = m().nearest(m().harboursAt(Rpx, harbours.R, size), x, y, (size * 0.6 * harbours.R) / Rpx);
      return h && { kind: "harbour", data: h };
    },
    tooltip: (it) => harbourTip(it.data, stateName(it.data.state)),
    R: 16,
  };
  return [metro, stations, harbours];
}

export function install(app) {
  let model = null;
  const on = { stations: true, metro: true, harbours: true };
  const { w } = app;
  const stateName = (abbr) => w.raw.states.find((s) => s.abbr === abbr)?.name || "";
  for (const l of makeTransportLayers(() => model, on, stateName)) {
    if (l.R) l.R = w.grid.R;
    app.registerStaticLayer(l);
  }
  const toggle = (id, label, icon, title) => app.ui.addMapToggle({
    id, label, icon, default: true, title,
    get: () => on[id],
    set: (v) => { on[id] = !!v; app.requestDraw(); },
  });
  toggle("stations", "Stations", "t-rail", "Railway stations with an article in the English Wikipedia; the best known show first (Wikidata)");
  toggle("metro", "Metro", "t-rail", "Metro, monorail and regional rapid transit lines and their stations (OpenStreetMap)");
  toggle("harbours", "Harbours", "t-port", "Smaller ports, harbours and fishing harbours (OpenStreetMap, Wikidata)");

  app.loadData("transport").then((d) => {
    if (!d) return;
    model = createTransport(d);
    model.shows = (id) => !!on[id]; // is a switch on (ext/towns leaves a town's name to its station)
    app.transport = model;
    app.search.add?.(searchEntries(model, w));
    app.requestDraw();
  }).catch((err) => console.warn("transport failed to load", err));
}

/** Stations, metro systems and harbours for the search box. */
function searchEntries(model, w) {
  const abbrs = new Map(w.raw.states.map((s) => [s.abbr, s.name]));
  const fly = (x, y, scale, toggle) => (app) => { app.ui.setMapToggle(toggle, true); app.flyTo(x, y, scale); };
  const out = [];
  for (const s of model.stations) {
    out.push({ name: `${s.name} (${s.code})`, icon: "t-rail", size: s.sitelinks, pick: fly(s.x, s.y, 4, "stations"),
      sub: ["Railway station", abbrs.get(s.state)].filter(Boolean).join(" · ") });
  }
  for (const m of model.metros) {
    const b = m.bbox;
    out.push({ name: m.name, icon: "t-rail", size: 100 + m.length_km,
      pick: (app) => { app.ui.setMapToggle("metro", true); app.fitBounds(b[0] - 3, b[1] - 3, b[2] + 3, b[3] + 3, { maxScale: 6 }); },
      sub: `Metro · ${m.lines.length} line${m.lines.length === 1 ? "" : "s"}, about ${km(m.length_km)} · ${abbrs.get(m.state) || ""}` });
  }
  for (const h of model.harbours) {
    out.push({ name: h.name, icon: "t-port", size: 1, pick: fly(h.x, h.y, 4, "harbours"),
      sub: [HARBOUR_KIND[h.kind], abbrs.get(h.state)].filter(Boolean).join(" · ") });
  }
  return out;
}
