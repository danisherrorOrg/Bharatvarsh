// Towns: places of 15,000 people or more that are not one of the census cities (GeoNames), drawn as small squares with
// their names, the bigger ones first. Data: towns.json, loaded after the first frame.
import { esc, int } from "../../format.js";
import { LABEL_FONT } from "../../world.js";
import { PRIO, weight } from "../../render/labels.js";
import { placeOf } from "../../i18n/index.js";
import { lazyData } from "../lazy.js";
import { createTowns } from "./model.js";

const muted = (s) => `<span class="muted">${s}</span>`;
const SIZE = 5; // css px

function tip(t, stateName) {
  const pop = t.population == null ? "Population not known" : `${int(t.population)} people`;
  return [`<b>${esc(placeOf(t.id, t.name))}</b> ${muted("Town")}`, esc(stateName || ""), pop,
    muted("GeoNames (mostly the Census 2011 figure)")].filter(Boolean).join("<br>");
}

const key = (name) => name.normalize("NFKD").replace(/[^A-Za-z]/g, "").toLowerCase();

/** The static layer. `m()` → the model or null; `on` → {towns}; `named(t, Rpx)` → true when a railway station of the town's
 *  name, within a few km, is drawn at this zoom (it names the place already). Exported for the art gallery. */
export function makeTownLayer(m, on, stateName = () => "", named = () => false) {
  const layer = {
    id: "towns", z: 61, minRpx: 10, // just over the city tiles, under the stations
    visible: () => !!on.towns && !!m(), sig: () => (m() ? "t1" : ""),
    draw(ctx, vp, w, o) {
      const list = m().at(o.Rpx, w.grid.R, 70); // room for a name
      o.screen();
      const W = (vp.x1 - vp.x0) * o.s, H = (vp.y1 - vp.y0) * o.s, shown = [];
      for (const t of list) {
        const [x, y] = o.toScreen(t.x, t.y);
        if (x < -40 || y < -10 || x > W + 40 || y > H + 10) continue;
        ctx.fillStyle = "#4a3b2a";
        ctx.fillRect(x - SIZE / 2 - 1, y - SIZE / 2 - 1, SIZE + 2, SIZE + 2);
        ctx.fillStyle = "#f3e7cf";
        ctx.fillRect(x - SIZE / 2, y - SIZE / 2, SIZE, SIZE);
        shown.push([t, x, y]);
      }
      if (o.lens) return;
      for (const [t, x, y] of shown) {
        if (named(t, o.Rpx)) continue;
        o.labels.add({ text: t.name, said: placeOf(t.id, t.name), x, y: y - SIZE - 5, size: 10, font: `${(t.population ?? 0) >= 50_000 ? "700" : "600"} 10px ${LABEL_FONT}`,
          fill: "#3a2c1c", stroke: "rgba(255,250,238,.85)", prio: PRIO.TOWN + weight((t.population ?? 0) / 1000, 100) });
      }
    },
    hit(x, y, Rpx) {
      const t = m().nearest(m().at(Rpx, layer.R, 70), x, y, (8 * layer.R) / Rpx);
      return t && { kind: "town", data: t };
    },
    tooltip: (it) => tip(it.data, stateName(it.data.state)),
    find: (id) => { const t = m()?.towns.find((x) => String(x.id) === String(id)); return t ? { kind: "town", data: t } : null; },
    card: (it) => ({ id: it.data.id, x: it.data.x, y: it.data.y, district: it.data.district }),
    R: 16,
  };
  return layer;
}

export function install(app) {
  let model = null;
  const on = { towns: false };
  const { w } = app;
  const names = new Map(w.raw.states.map((s) => [s.abbr, s.name]));
  let near = null; // town id → from which zoom a station of its name, near it, is drawn; made once both files are in
  const named = (t, Rpx) => {
    const tr = app.transport;
    if (!tr) return false;
    if (!near) {
      const byName = new Map();
      for (const s of tr.stations) {
        const k = key(s.name);
        byName.has(k) ? byName.get(k).push(s) : byName.set(k, [s]);
      }
      near = new Map();
      for (const t of model.towns) {
        const close = (byName.get(key(t.name)) || []).filter((s) => Math.hypot(s.x - t.x, s.y - t.y) < 5);
        if (close.length) near.set(t.id, Math.min(...close.map((s) => s.minRpx)));
      }
    }
    return tr.shows?.("stations") !== false && near.has(t.id) && Rpx >= near.get(t.id);
  };
  const load = lazyData(app, "towns", (d) => {
    model = createTowns(d);
    app.towns = model;
  });
  const layer = makeTownLayer(() => model, on, (a) => names.get(a) || "", named);
  layer.R = w.grid.R;
  app.registerStaticLayer(layer);
  app.ui.addMapToggle({
    id: "towns", label: "Towns", icon: "t-trade", default: true,
    title: "Towns of 15,000 people or more that are not one of the census cities (GeoNames)",
    get: () => on.towns,
    set: (v) => { on.towns = !!v; if (v) load(); app.requestDraw(); },
  });
}
