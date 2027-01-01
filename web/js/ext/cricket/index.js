// Cricket grounds: a red ball at each ground in use for international matches, with a card (grounds.js). The switch is off at first.
import { esc, int } from "../../format.js";
import { lang, pick } from "../../i18n/index.js";
import { LABEL_FONT } from "../../world.js";
import { PRIO } from "../../render/labels.js";
import { project } from "../live/model.js";
import { GROUNDS } from "./grounds.js";

export function readGrounds(projection, hi = false) {
  return GROUNDS.map(([id, en, name, city, cityHi, lon, lat, seats, first]) => ({ id, name: hi ? name : en, other: hi ? en : name, city: hi ? cityHi : city, ...project(projection, lon, lat), seats, first }));
}

function ball(ctx, x, y, r) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = "#b3202a"; ctx.fill();
  ctx.lineWidth = 1.8; ctx.strokeStyle = "#fff4e2"; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - r * 0.55, y - r * 0.8); ctx.quadraticCurveTo(x + r * 0.3, y, x - r * 0.55, y + r * 0.8); // the seam
  ctx.lineWidth = 1.3; ctx.stroke();
}

export function install(app) {
  const { w } = app, grounds = readGrounds(w.raw.projection, lang() === "hi");
  let on = false;
  const layer = {
    id: "cricket", z: 66, R: w.grid.R,
    visible: () => on, sig: () => "cr1",
    draw(ctx, vp, _w, o) {
      o.screen();
      const W = (vp.x1 - vp.x0) * o.s, H = (vp.y1 - vp.y0) * o.s, r = o.Rpx >= 8 ? 8 : 6;
      for (const g of grounds) {
        const [x, y] = o.toScreen(g.x, g.y);
        if (x < -60 || y < -20 || x > W + 60 || y > H + 20) continue;
        ball(ctx, x, y, r);
        if (!o.lens && o.Rpx >= 7) o.labels.add({ text: g.name, said: g.name, x: x + r + 4, y, align: "left", size: 11, font: `600 11px ${LABEL_FONT}`, fill: "#ffe3d8", stroke: "rgba(50,10,10,.8)", prio: PRIO.HERITAGE });
      }
    },
    hit(x, y, Rpx) {
      let best = null, near = (10 * layer.R) / Rpx;
      for (const g of grounds) { const d = Math.hypot(g.x - x, g.y - y); if (d < near) { near = d; best = g; } }
      return best && { kind: "cricket", data: best };
    },
    tooltip: ({ data: g }) => [`<b>${esc(g.name)}</b>`, pick(`Cricket ground, ${esc(g.city)}`, `क्रिकेट मैदान, ${esc(g.city)}`),
      pick(`First international match: ${g.first}`, `पहला अंतरराष्ट्रीय मैच: ${g.first}`), g.seats && pick(`About ${int(g.seats)} seats`, `लगभग ${int(g.seats)} सीटें`)].filter(Boolean).join("<br>"),
    find: (id) => { const g = grounds.find((x) => x.id === id); return g ? { kind: "cricket", data: g } : null; },
    card: ({ data: g }) => ({ id: g.id, x: g.x, y: g.y, wikidata: g.id, wikipedia: true }), // no district: a hex is too coarse for one in a big city
  };
  app.registerStaticLayer(layer);
  app.ui.addMapToggle({
    id: "cricket", label: pick("Cricket grounds", "क्रिकेट मैदान"), icon: "cricket", default: false,
    title: pick("The grounds in use for international cricket (Wikipedia, Wikidata)", "अंतरराष्ट्रीय क्रिकेट के मैदान (विकिपीडिया, विकिडेटा)"),
    get: () => on,
    set: (v) => { on = !!v; app.requestDraw(); },
  });
  app.search?.add?.(grounds.map((g) => ({ name: g.name, otherNames: g.other, icon: "cricket", words: "cricket ground stadium क्रिकेट मैदान स्टेडियम", sub: pick(`Cricket ground, ${g.city}`, `क्रिकेट मैदान, ${g.city}`), pick: (a) => a.openSite("cricket", g.id, { fly: true, focus: true }) })));
}
