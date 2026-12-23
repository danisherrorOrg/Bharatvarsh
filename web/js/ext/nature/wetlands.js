// India's Ramsar wetlands as marks on the map, behind their own switch in the Map menu. The list and the card are those of
// app/regionCards.js; a wetland's ring, as big as the site, shows while its card is open.
import { LABEL_FONT } from "../../world.js";
import { PRIO } from "../../render/labels.js";
import { lang } from "../../i18n/index.js";
import { regionTip, wetlandItems } from "../../app/regionCards.js";

const size = (Rpx) => Math.max(7, Math.min(18, Rpx * 0.4)); // css px

/** data(): nature.json or null; visible(): the switch; stateName(abbr). */
export function makeWetlandLayer(app, data, visible, stateName, R) {
  let items = null;
  const list = () => (items ??= data() ? wetlandItems(data(), stateName) : null) || [];
  return {
    id: "ramsar", z: 65, noLens: true,
    visible: () => visible() && !!data(),
    draw(ctx, vp, w, o) {
      if (o.lens) return;
      o.screen();
      const s = size(o.Rpx), W = (vp.x1 - vp.x0) * o.s, H = (vp.y1 - vp.y0) * o.s;
      for (const it of list()) {
        const [x, y] = o.toScreen(it.x, it.y);
        if (x < -s || y < -s || x > W + s || y > H + s) continue;
        // A drop: water, with a pale rim that shows on land and on water.
        ctx.beginPath();
        ctx.moveTo(x, y - s * 0.7);
        ctx.bezierCurveTo(x + s * 0.2, y - s * 0.3, x + s * 0.45, y - s * 0.05, x + s * 0.45, y + s * 0.2);
        ctx.arc(x, y + s * 0.2, s * 0.45, 0, Math.PI);
        ctx.bezierCurveTo(x - s * 0.45, y - s * 0.05, x - s * 0.2, y - s * 0.3, x, y - s * 0.7);
        ctx.fillStyle = "#1f9e8f";
        ctx.fill();
        ctx.lineWidth = Math.max(1.2, s * 0.12);
        ctx.strokeStyle = "rgba(240,255,250,.95)";
        ctx.stroke();
        if (o.Rpx >= 9) o.labels.add({ text: it.name, said: lang() === "hi" ? it.hi : it.name, x: x + s * 0.7, y, align: "left", size: 11, font: `italic 600 11px ${LABEL_FONT}`,
          fill: "#d5fff6", stroke: "rgba(8,40,40,.75)", prio: PRIO.PEAK - 6 + Math.log10((it.area || 0) + 1) / 10 });
      }
    },
    hit(x, y, Rpx) {
      let best = null, d = (Math.max(9, size(Rpx) * 0.6) * R) / Rpx; // km
      for (const it of list()) { const k = Math.hypot(it.x - x, it.y - y); if (k <= d) { d = k; best = it; } }
      return best;
    },
    tooltip: regionTip,
    find: (id) => app.regions?.ramsar.find(id) || null,
    card: (it) => app.regions?.ramsar.card(it) || null,
  };
}
