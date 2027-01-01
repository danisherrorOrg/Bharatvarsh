// The drop of rain on its way over the ground (css px), and the ways of the last drops on the map, each in the colour of where it ended.
/** Colours by the end of a journey: the two seas apart, and all that never gets there. */
export const COLOURS = { "Arabian Sea": "#ffa94d", sea: "#5ec8ff", out: "#d9a6ff", inland: "#ffe28a" };
export const colourOf = (end) => (end.kind === "sea" ? COLOURS[end.name] || COLOURS.sea : end.kind === "out" ? COLOURS.out : COLOURS.inland);

/** The drop with its foot at (0, 0). t: ms or null (it stands still); age: ms since it was let fall, or null. */
export function drawDrop(ctx, { t = null, age = null } = {}) {
  const fall = age == null ? 1 : Math.min(1, age / 700), high = (1 - fall * fall) * 190;
  ctx.save();
  // Its ripple, wide where it has just struck the ground.
  if (fall === 1) for (const k of t == null ? [0.4] : [0, 0.5]) {
    const f = t == null ? k : (t / 1300 + k) % 1;
    ctx.beginPath(); ctx.ellipse(0, 1, 8 + f * 22, 3 + f * 7, 0, 0, Math.PI * 2);
    ctx.lineWidth = 2; ctx.strokeStyle = `rgba(225,245,255,${0.9 * (1 - f)})`; ctx.stroke();
  }
  ctx.translate(0, -high);
  const wob = t == null || fall < 1 ? 0 : Math.sin(t / 130) * 0.05;
  ctx.scale(1 + wob, 1 - wob);
  ctx.beginPath();
  ctx.moveTo(0, -42); ctx.bezierCurveTo(5, -29, 14, -22, 14, -12); ctx.arc(0, -12, 14, 0, Math.PI); ctx.bezierCurveTo(-14, -22, -5, -29, 0, -42);
  ctx.closePath();
  const g = ctx.createRadialGradient(-4, -17, 2, 0, -12, 20);
  g.addColorStop(0, "#e9fbff"); g.addColorStop(0.35, "#7fd4ff"); g.addColorStop(1, "#1a78c9");
  ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = "#0b2f4d"; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(-5.5, -15, 2.4, 5, 0.35, 0, Math.PI * 2); ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.fill();
  ctx.restore();
}

/** trails: [{pts: [x0, y0, …], end}], on a context in map units; scale: css px per km. */
export function drawTrails(ctx, scale, trails) {
  ctx.save();
  ctx.lineJoin = ctx.lineCap = "round";
  for (const { pts, end } of trails) {
    ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
    for (let k = 2; k < pts.length; k += 2) ctx.lineTo(pts[k], pts[k + 1]);
    ctx.lineWidth = 6 / scale; ctx.strokeStyle = "rgba(6,30,52,.65)"; ctx.stroke();
    ctx.lineWidth = 3 / scale; ctx.strokeStyle = colourOf(end); ctx.stroke();
    ctx.beginPath(); ctx.arc(pts[0], pts[1], 5 / scale, 0, Math.PI * 2); ctx.fillStyle = colourOf(end); ctx.fill();
    ctx.lineWidth = 2 / scale; ctx.strokeStyle = "#0b2f4d"; ctx.stroke();
  }
  ctx.restore();
}
