// Canals and waterfalls, part of the water layer (switch "Water bodies"): canals as straight-edged blue lines with a light
// towpath edge, waterfalls as a sign. Data: waters.json `canals` and `falls` (docs/DATA_CONTRACTS.md).
//
//   createCanals(data) → {canals, falls, fallsAt(Rpx, R, size), canalNear(x, y, padKm), nearest(list, x, y, padKm)}
import { pick, placeOf } from "../../i18n/index.js";
import { esc, int } from "../../format.js";
import { LABEL_FONT } from "../../world.js";
import { PRIO, weight } from "../../render/labels.js";
import { thin } from "../nature/model.js";
import { decodeLine } from "./model.js";

// The longest canals from far out, the rest as one zooms in (css px of hex radius).
export const canalMinRpx = (km) => (km >= 300 ? 0 : km >= 120 ? 6 : km >= 60 ? 10 : 16);
// The well-known falls (a Wikidata item, or one of these names) from far out; the rest, many of them only "Falls 100m" in
// OpenStreetMap, only close up, so opening a river does not cover its valley with signs.
const FAMOUS = /^(Nohsngithiang|Hogenakkal|Chitrakot|Gokak) /;
export const fallMinRpx = (f, k) => (f.wikidata || FAMOUS.test(f.name) ? (k < 12 ? 8 : 14) : /^Falls\b/.test(f.name) ? 48 : 30);
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const muted = (s) => `<span class="muted">${s}</span>`;

/** km from a point to a line from a to b. */
export function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, q = dx * dx + dy * dy;
  const t = q === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / q));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

// Where the line OpenStreetMap draws under a canal's name is longer than the canal that is meant by it: the published length.
// 204 km of feeder from Harike and 445 km of main canal, which ends at Mohangarh; the mapped line runs on along the Sagarmal
// Gopa branch towards Gadra Road. https://en.wikipedia.org/wiki/Indira_Gandhi_Canal
const PUBLISHED = { "Indira Gandhi Canal": { url: "https://en.wikipedia.org/wiki/Indira_Gandhi_Canal",
  en: "The canal itself is about 650 km long: 204 km of feeder and 445 km of main canal, up to Mohangarh. The line on the map goes on along its branches.",
  hi: "नहर की अपनी लंबाई लगभग 650 किमी है: 204 किमी फ़ीडर और 445 किमी मुख्य नहर, मोहनगढ़ तक। नक्शे की रेखा आगे उसकी शाखाओं पर भी चलती है।" } };

export function createCanals(data) {
  const unit = data.unit;
  const seen = new Map(); // two canals of one name: "Main Canal", "Main Canal:2"
  const canals = (data.canals || []).map((c) => {
    const nth = (seen.get(c.name) || 0) + 1;
    seen.set(c.name, nth);
    const parts = c.parts.map((a) => decodeLine(a, unit));
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of parts) for (let k = 0; k < p.length; k += 2) {
      b[0] = Math.min(b[0], p[k]); b[2] = Math.max(b[2], p[k]);
      b[1] = Math.min(b[1], p[k + 1]); b[3] = Math.max(b[3], p[k + 1]);
    }
    const main = parts.reduce((p, q) => (q.length > p.length ? q : p)), k = Math.floor(main.length / 4) * 2;
    return { id: nth > 1 ? `${c.name}:${nth}` : c.name, x: main[k], y: main[k + 1], name: c.name, length: c.length_km, parts, bbox: b, minRpx: canalMinRpx(c.length_km) };
  });
  const falls = (data.falls || []).map((f, k) => ({ ...f, minRpx: fallMinRpx(f, k) }));
  let cache = { key: null, list: [] };
  return {
    canals, falls,
    fallsAt(Rpx, R, size) {
      const key = Math.round(Rpx * 4);
      if (cache.key !== key) cache = { key, list: thin(falls, Rpx, R, size) };
      return cache.list;
    },
    canalNear(x, y, padKm, Rpx = Infinity) {
      let best = null, bestD = padKm;
      for (const c of canals) {
        const b = c.bbox;
        if (Rpx < c.minRpx || x < b[0] - padKm || x > b[2] + padKm || y < b[1] - padKm || y > b[3] + padKm) continue;
        for (const p of c.parts) for (let k = 2; k < p.length; k += 2) {
          const d = segDist(x, y, p[k - 2], p[k - 1], p[k], p[k + 1]);
          if (d < bestD) { bestD = d; best = c; }
        }
      }
      return best;
    },
    nearest(list, x, y, padKm) {
      let best = null, bestD = padKm;
      for (const it of list) {
        const d = Math.hypot(it.x - x, it.y - y);
        if (d <= bestD) { bestD = d; best = it; }
      }
      return best;
    },
  };
}

const fallSize = (Rpx) => Math.max(13, Math.min(22, Rpx * 0.42));

/** The static layers. `m()` → the canals model or null; `on()` → the water switch. Exported for the art gallery. */
export function makeCanalLayers(m, on, stateName = () => "") {
  const sig = () => (m() ? "c1" : "");
  const canals = {
    id: "canals", z: 51, // over the rivers and borders, under the city tiles
    visible: () => on() && !!m(), sig,
    draw(ctx, vp, w, o) {
      const lw = Math.max(1.1, Math.min(3, o.Rpx * 0.05)) / o.s;
      ctx.lineJoin = "miter";
      ctx.lineCap = "butt";
      for (const pass of [0, 1]) {
        ctx.beginPath();
        for (const c of m().canals) {
          const b = c.bbox;
          if (o.Rpx < c.minRpx || b[2] < vp.x0 || b[0] > vp.x1 || b[3] < vp.y0 || b[1] > vp.y1) continue;
          for (const p of c.parts) {
            ctx.moveTo(p[0], p[1]);
            for (let k = 2; k < p.length; k += 2) ctx.lineTo(p[k], p[k + 1]);
          }
        }
        ctx.lineWidth = pass ? lw : lw * 2.2;
        ctx.strokeStyle = pass ? "#3b86c6" : "rgba(236,230,210,.75)";
        ctx.stroke();
      }
      if (o.Rpx < 14 || o.lens) return;
      o.screen(); // the name along the canal's longest part, once
      const W = (vp.x1 - vp.x0) * o.s, H = (vp.y1 - vp.y0) * o.s;
      for (const c of m().canals) {
        if (o.Rpx < c.minRpx + 8) continue;
        const main = c.parts.reduce((a, b) => (b.length > a.length ? b : a)), k = Math.floor(main.length / 4) * 2;
        const [x, y] = o.toScreen(main[k], main[k + 1]);
        if (x < 0 || y < 0 || x > W || y > H) continue;
        o.labels.add({ text: c.name, x, y: y - 8, size: 10, font: `italic 600 10px ${LABEL_FONT}`, fill: "#1d5c94", stroke: "rgba(240,246,252,.85)",
          prio: PRIO.CANAL + weight(c.length, 800) });
      }
    },
    hit(x, y, Rpx) {
      const c = m().canalNear(x, y, (5 * canals.R) / Rpx, Rpx);
      return c && { kind: "canal", data: c, at: [x, y] };
    },
    tooltip: (it) => [`<b>${esc(it.data.name)}</b> ${muted("Canal")}`, `About ${int(it.data.length)} km as mapped`, PUBLISHED[it.data.name] ? esc(pick(PUBLISHED[it.data.name].en, PUBLISHED[it.data.name].hi)) : "",
      muted("© OpenStreetMap contributors")].filter(Boolean).join("<br>"),
    find: (id) => { const c = m()?.canals.find((x) => x.id === id); return c ? { kind: "canal", data: c } : null; },
    card: (it) => ({ id: it.data.id, x: it.at?.[0] ?? it.data.x, y: it.at?.[1] ?? it.data.y, box: it.data.bbox,
      links: PUBLISHED[it.data.name] ? [{ label: "Wikipedia", url: PUBLISHED[it.data.name].url }] : [] }),
    R: 16,
  };
  const falls = {
    id: "falls", z: 64, minRpx: 8,
    visible: () => on() && !!m(), sig,
    draw(ctx, vp, w, o) {
      if (o.lens) return;
      const size = fallSize(o.Rpx), list = m().fallsAt(o.Rpx, w.grid.R, size);
      o.screen();
      const W = (vp.x1 - vp.x0) * o.s, H = (vp.y1 - vp.y0) * o.s;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const shown = [];
      for (const f of list) {
        const [x, y] = o.toScreen(f.x, f.y);
        if (x < -30 || y < -30 || x > W + 30 || y > H + 30) continue;
        ctx.beginPath();
        ctx.arc(x, y, size * 0.62, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(236,246,255,.92)";
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = "rgba(30,90,150,.7)";
        ctx.stroke();
        ctx.font = `${(size * 0.8).toFixed(1)}px ${EMOJI_FONT}`;
        ctx.fillStyle = "#000";
        ctx.fillText("💦", x, y + size * 0.05);
        shown.push([f, x, y]);
      }
      if (o.Rpx < 18) return;
      for (const [f, x, y] of shown) {
        o.labels.add({ text: f.height_m != null ? `${f.name} ${f.height_m} m` : f.name, said: placeOf(f.id, f.name) !== f.name ? `${placeOf(f.id, f.name)}${f.height_m != null ? ` ${f.height_m} मी` : ""}` : null, x, y: y + size * 0.7 + 6, size: 10, font: `600 10px ${LABEL_FONT}`,
          fill: "#1d4f7c", stroke: "rgba(240,246,252,.85)", prio: PRIO.FALLS + weight(f.height_m || 0, 320) });
      }
    },
    hit(x, y, Rpx) {
      const size = fallSize(Rpx), f = m().nearest(m().fallsAt(Rpx, falls.R, size), x, y, (size * 0.6 * falls.R) / Rpx);
      return f && { kind: "waterfall", data: f };
    },
    tooltip: (it) => {
      const f = it.data;
      return [`<b>${esc(placeOf(f.id, f.name))}</b> ${muted("Waterfall")}`, esc(stateName(f.state)),
        f.height_m != null ? `${int(f.height_m)} m high` : muted("Height not known"), muted("© OpenStreetMap contributors")].join("<br>");
    },
    find: (id) => { const f = m()?.falls.find((x) => x.id === id); return f ? { kind: "waterfall", data: f } : null; },
    card: (it) => ({ id: it.data.id, x: it.data.x, y: it.data.y, district: it.data.district, wikidata: it.data.wikidata }),
    R: 16,
  };
  return [canals, falls];
}
