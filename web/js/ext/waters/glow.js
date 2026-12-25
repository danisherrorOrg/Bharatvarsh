// A river that glows: a soft light round its line, a bright core, and for a moment short waves of light that run downstream (the pieces of
// every river run from source to mouth). Used for the river whose card is open (waters/index.js) and for the way of the boat (explore/sail.js).
export const GLOW_MS = 9000; // how long the light moves after a river was picked: after that the map may rest
const BLUE = { halo: "60,190,255", core: "#c9f3ff" }, GOLD = { halo: "255,196,70", core: "#ffe28a" };

/** lines: [[x0, y0, x1, y1, …], …] in map km, on a context in map units; scale: css px per km; t: ms, or null to stand still. */
export function drawGlow(ctx, scale, lines, { wide = 1, t = null, gold = false } = {}) {
  const c = gold ? GOLD : BLUE, breath = t == null ? 0.85 : 0.8 + 0.2 * Math.sin(t / 420);
  ctx.save();
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.beginPath();
  for (const p of lines) {
    ctx.moveTo(p[0], p[1]);
    for (let k = 2; k < p.length; k += 2) ctx.lineTo(p[k], p[k + 1]);
  }
  const stroke = (px, style) => { ctx.lineWidth = (px * wide) / scale; ctx.strokeStyle = style; ctx.stroke(); };
  stroke(22, `rgba(${c.halo},${0.16 * breath})`);
  stroke(14, `rgba(${c.halo},${0.28 * breath})`);
  stroke(8, "rgba(6,30,52,.6)");
  stroke(5, `rgb(${c.halo})`);
  stroke(2, c.core);
  if (t != null) {
    ctx.setLineDash([10 / scale, 46 / scale]);
    ctx.lineDashOffset = -(t * 0.045) / scale;
    stroke(3.4, "#fff");
  }
  ctx.restore();
}
