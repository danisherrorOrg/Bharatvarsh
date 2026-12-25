// What is painted on the map while a boat sails down a river (sail.js): the boat itself, a country boat with a patched sail, and the light
// round the city it stops at. All in css px.
import { LABEL_FONT } from "../../world.js";
import { textScale } from "../../ui/bigText.js";

/** The boat with its water line at (0, 0) of the context, about 46 px wide. left: it heads left; t: ms, for the swell, or null. */
export function drawBoat(ctx, { left = false, t = null, moving = true } = {}) {
  const swell = t == null ? 0 : Math.sin(t / 380);
  ctx.save();
  ctx.lineJoin = ctx.lineCap = "round";
  if (left) ctx.scale(-1, 1);
  // The water it stands in, and its wake.
  ctx.beginPath(); ctx.ellipse(0, 3, 27, 6.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(6,34,58,.45)"; ctx.fill();
  if (moving) {
    ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 1.6;
    for (const [k, y] of [[0, 3], [1, 6.5]]) {
      const w = t == null ? 0 : ((t / 700 + k / 2) % 1) * 9;
      ctx.beginPath(); ctx.moveTo(-19 - w, y); ctx.quadraticCurveTo(-26 - w, y + 2.5, -33 - w, y + 0.5); ctx.stroke();
    }
  }
  ctx.translate(0, swell * 1.1);
  ctx.rotate(swell * 0.035);
  // mast and sail
  ctx.strokeStyle = "#3a2508"; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(1, -4); ctx.lineTo(1, -41); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-9, -37); ctx.quadraticCurveTo(8 + swell, -36, 14, -35); ctx.quadraticCurveTo(21 + swell * 1.5, -22, 15, -10); ctx.quadraticCurveTo(3, -7.5, -10, -10); ctx.quadraticCurveTo(-3, -23, -9, -37); ctx.closePath();
  ctx.fillStyle = "#fff4d8"; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle = "#e8743b"; ctx.fillRect(-14, -30, 40, 6.5);
  ctx.fillStyle = "#d9b25a"; ctx.fillRect(-14, -17, 40, 4);
  ctx.restore();
  ctx.lineWidth = 1.5; ctx.strokeStyle = "#3a2508"; ctx.stroke();
  // pennant
  ctx.beginPath(); ctx.moveTo(1, -46); ctx.lineTo(11, -43 + swell); ctx.lineTo(1, -40.5); ctx.closePath();
  ctx.fillStyle = "#d8372f"; ctx.fill();
  // hull: high at both ends
  ctx.beginPath(); ctx.moveTo(-25, -9.5); ctx.quadraticCurveTo(-13, -3, 2, -3.5); ctx.quadraticCurveTo(15, -4, 26, -12); ctx.quadraticCurveTo(21, 4.5, 9, 5); ctx.lineTo(-10, 5); ctx.quadraticCurveTo(-21, 4, -25, -9.5); ctx.closePath();
  ctx.fillStyle = "#8a4b22"; ctx.fill();
  ctx.lineWidth = 1.8; ctx.strokeStyle = "#2a1605"; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-21, -3.5); ctx.quadraticCurveTo(0, 3, 21, -5); ctx.lineWidth = 1.6; ctx.strokeStyle = "#f0b95a"; ctx.stroke();
  ctx.restore();
}

/** The light round a city: k 0..1, how near the boat is; t: ms for the rings, or null. */
export function drawCityGlow(ctx, x, y, k, t) {
  if (k <= 0) return;
  ctx.save();
  const R = 72, g = ctx.createRadialGradient(x, y, 4, x, y, R);
  g.addColorStop(0, `rgba(255,226,130,${0.95 * k})`);
  g.addColorStop(0.4, `rgba(255,190,60,${0.5 * k})`);
  g.addColorStop(1, "rgba(255,170,40,0)");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill();
  for (const at of t == null ? [0.45] : [0, 0.5]) {
    const f = t == null ? at : (t / 1900 + at) % 1;
    ctx.beginPath(); ctx.arc(x, y, 14 + f * 54, 0, Math.PI * 2);
    ctx.lineWidth = 2.5; ctx.strokeStyle = `rgba(255,236,170,${(1 - f) * k})`; ctx.stroke();
  }
  ctx.restore();
}

/** A stop on the way: a small round mark, gold once the boat has been there. */
export function drawStop(ctx, x, y, { past, here }) {
  ctx.beginPath(); ctx.arc(x, y, here ? 6.5 : 4.5, 0, Math.PI * 2);
  ctx.fillStyle = past || here ? "#ffcf4d" : "#fff"; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = "#0d3350"; ctx.stroke();
}

/** The name of the city over the boat that lies there. (x, y): the middle of its lower edge. */
export function drawPlate(ctx, text, x, y) {
  const z = textScale();
  ctx.font = `600 ${15 * z}px ${LABEL_FONT}`;
  const w = ctx.measureText(text).width + 24, h = 27 * z;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h, w, h, 7);
  ctx.moveTo(x - 6, y); ctx.lineTo(x, y + 7); ctx.lineTo(x + 6, y);
  ctx.fillStyle = "#ffe28a"; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = "#3a2508"; ctx.beginPath(); ctx.roundRect(x - w / 2, y - h, w, h, 7); ctx.stroke();
  ctx.fillStyle = "#2a1605"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(text, x, y - h / 2 + 0.5);
}
