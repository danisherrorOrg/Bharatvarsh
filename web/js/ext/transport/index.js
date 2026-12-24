// Transport: railway stations (Wikidata), metro systems (OpenStreetMap) and the smaller ports and fishing harbours
// (OpenStreetMap, Wikidata), drawn over the hexes. Data: transport.json, loaded after the first frame. The rail links, the
// twelve Major Ports and the airports are ext/layers' (infrastructure.json).
import { pick, placeOf } from "../../i18n/index.js";
import { esc, int } from "../../format.js";
import { LABEL_FONT } from "../../world.js";
import { PRIO, weight } from "../../render/labels.js";
import { lazyData } from "../lazy.js";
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
  return [`<b>${esc(placeOf(s.id, s.name))}</b> ${muted(`${pick("Railway station", "रेलवे स्टेशन")} · ${esc(s.code)}`)}`, esc(stateName || ""),
    `<span class="muted">${pick(`Has an article in ${int(s.sitelinks)} Wikipedia${s.sitelinks === 1 ? "" : "s"} · Wikidata`, `${int(s.sitelinks)} विकिपीडिया में लेख · विकिडेटा`)}</span>`].filter(Boolean).join("<br>");
}

function lineTip(l) {
  const m = l.metro;
  return [`<b>${esc(l.name)}</b> ${muted(esc(m.name))}`, `${METRO_KIND[l.kind] || "Metro"} line · about ${km(l.length_km)}`,
    muted(`${esc(m.name)}: ${m.lines.length} line${m.lines.length === 1 ? "" : "s"}, ${int(m.stations.length)} stations as mapped`),
    muted("© OpenStreetMap contributors")].join("<br>");
}

function harbourTip(h, stateName) {
  return [`<b>${esc(placeOf(h.id, h.name))}</b> ${muted(HARBOUR_KIND[h.kind] || "Harbour")}`, esc(stateName || ""),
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
      for (const [s, x, y] of named) {
        o.labels.add({ text: s.name, x: x + r + 3, y, align: "left", size: 10, font: `600 10px ${LABEL_FONT}`,
          fill: "#222", stroke: "rgba(255,255,255,.85)", prio: PRIO.METRO });
      }
    },
    hit(x, y, Rpx) {
      const l = m().lineNear(x, y, (6 * metro.R) / Rpx);
      return l && { kind: "metro_line", data: l, at: [x, y] };
    },
    tooltip: (it) => lineTip(it.data),
    find: (id) => { const l = m()?.lines.find((x) => x.id === id); return l ? { kind: "metro_line", data: l } : null; },
    card: (it) => { const p = it.data.parts[0], k = Math.floor(p.length / 4) * 2; return { id: it.data.id, x: it.at?.[0] ?? p[k], y: it.at?.[1] ?? p[k + 1] }; },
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
      for (const [s, x, y] of shown) {
        if (o.Rpx < 20 && s.sitelinks < 5) continue; // far out, only the best known are named
        o.labels.add({ text: s.name, said: placeOf(s.id, s.name), x: x + size * 0.8, y, align: "left", size: 10, font: `${s.sitelinks >= 8 ? "700" : "600"} 10px ${LABEL_FONT}`,
          fill: "#e6eeff", stroke: "rgba(14,24,48,.75)", prio: PRIO.STATION + weight(s.sitelinks, 40) });
      }
    },
    hit(x, y, Rpx) {
      const size = stationSize(Rpx), s = m().nearest(m().stationsAt(Rpx, stations.R, size * 1.6), x, y, (size * 0.9 * stations.R) / Rpx);
      return s && { kind: "station", data: s };
    },
    tooltip: (it) => stationTip(it.data, stateName(it.data.state)),
    find: (id) => { const s = m()?.stations.find((x) => x.id === id); return s ? { kind: "station", data: s } : null; },
    card: (it) => ({ id: it.data.id, x: it.data.x, y: it.data.y, district: it.data.district, wikidata: it.data.id, wikipedia: true }), // rules in transport.json
    R: 16,
  };

  const harbours = {
    id: "harbours", z: 65, minRpx: 7, noLens: true, // beside the Major Ports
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
      for (const [h, x, y] of shown) {
        o.labels.add({ text: h.name, said: placeOf(h.id, h.name), x, y: y + size * 0.7 + 6, size: 10, font: `600 10px ${LABEL_FONT}`,
          fill: "#e4f1ff", stroke: "rgba(10,28,48,.8)", prio: PRIO.HARBOUR });
      }
    },
    hit(x, y, Rpx) {
      const size = harbourSize(Rpx), h = m().nearest(m().harboursAt(Rpx, harbours.R, size), x, y, (size * 0.6 * harbours.R) / Rpx);
      return h && { kind: "harbour", data: h };
    },
    tooltip: (it) => harbourTip(it.data, stateName(it.data.state)),
    find: (id) => { const h = m()?.harbours.find((x) => x.id === id); return h ? { kind: "harbour", data: h } : null; },
    card: (it) => ({ id: it.data.id, x: it.data.x, y: it.data.y, district: it.data.district, wikidata: it.data.id.startsWith("Q") ? it.data.id : it.data.wikidata }),
    R: 16,
  };
  return [metro, stations, harbours];
}

export function install(app) {
  let model = null;
  const on = { stations: false, metro: false, harbours: false };
  const { w } = app;
  const stateName = (abbr) => w.raw.states.find((s) => s.abbr === abbr)?.name || "";
  const load = lazyData(app, "transport", (d) => {
    model = createTransport(d);
    model.shows = (id) => !!on[id]; // is a switch on (ext/towns leaves a town's name to its station)
    app.transport = model;
  });
  for (const l of makeTransportLayers(() => model, on, stateName)) {
    if (l.R) l.R = w.grid.R;
    app.registerStaticLayer(l);
  }
  const toggle = (id, label, icon, title) => app.ui.addMapToggle({
    id, label, icon, default: true, title,
    get: () => on[id],
    set: (v) => { on[id] = !!v; if (v) load(); app.requestDraw(); },
  });
  toggle("stations", "Stations", "t-station", "Railway stations with an article in the English Wikipedia; the best known show first (Wikidata)");
  toggle("metro", "Metro", "t-metro", "Metro, monorail and regional rapid transit lines and their stations (OpenStreetMap)");
  toggle("harbours", "Harbours", "t-port", "Smaller ports, harbours and fishing harbours (OpenStreetMap, Wikidata)");
}
