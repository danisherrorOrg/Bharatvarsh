// The way of a guided story: its stops as numbers on the map, joined by a line (the part behind the visitor is drawn through, the rest is dashed),
// and the same on a small map of India for the card, because a phone has no minimap beside a story.
const GOLD = "#ffcf4d", INK = "#2a1a06";

/** The stops of a story: [{k: the step's index, x, y (map km)}]; a step that only shows a view is none. */
export const stopsOf = (story) => story.steps.flatMap((s, k) => (s.site || s.stop ? [{ k, x: (Array.isArray(s.stop) ? s.stop : s.at)[0], y: (Array.isArray(s.stop) ? s.stop : s.at)[1] }] : []));
/** The box round all stops, with some room (km), or null when the story has no way to follow. */
export function boxOfStops(stops) {
  if (stops.length < 2) return null;
  const xs = stops.map((s) => s.x), ys = stops.map((s) => s.y), pad = 40;
  return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad];
}

function line(ctx, pts, dash, width) {
  if (pts.length < 2) return;
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
  ctx.setLineDash([]);
  ctx.lineWidth = width + 2.5; ctx.strokeStyle = "rgba(10,10,14,.55)"; ctx.stroke();
  ctx.setLineDash(dash);
  ctx.lineWidth = width; ctx.strokeStyle = GOLD; ctx.stroke();
  ctx.setLineDash([]);
}

export function installRoute(app) {
  let stops = [], joined = true, apart = false, at = -1; // at: the step that is open, -1 before the first
  app.registerOverlay({
    id: "story-route", z: 58, space: "screen", // under the pin of the open place
    draw(ctx, cam) {
      if (stops.length < 2) return;
      if (!joined) return;
      const pts = stops.map((s) => cam.toScreen(s.x, s.y)), here = stops.findLastIndex((s) => s.k <= at);
      ctx.lineJoin = ctx.lineCap = "round";
      line(ctx, pts.slice(Math.max(0, here)), [2, 8], 3);
      line(ctx, pts.slice(0, here + 1), [], 3);
    },
  });
  app.registerOverlay({
    id: "story-stops", z: 105, space: "screen", // over the plates of the cities (100)
    draw(ctx, cam) {
      if (stops.length < 2) return;
      const pts = stops.map((s) => cam.toScreen(s.x, s.y));
      if (apart) pts.forEach((p, i) => { for (let n = 0; n < i && pts.slice(0, i).some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 20); n++) p[0] += 22; }); // two stays in one town: both numbers show
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      // Stops at one place have one mark, and it has the number of the open step, or of the next one there.
      const same = (i) => stops.flatMap((t, j) => (j === i || (!apart && Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]) < 12) ? [t.k] : []));
      stops.forEach((s, i) => {
        const here = same(i);
        if (here.length > 1 && s.k !== (here.includes(at) ? at : here.find((k) => k > at) ?? Math.max(...here))) return;
        if (s.k === at && (app.siteCard.isOpen || app.state.lessonNames)) return; // its pin or its name marks it
        const [x, y] = pts[i], r = s.k === at ? 14 : 11;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = s.k <= at ? GOLD : "#fff3cf"; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
        ctx.font = `700 ${r + 1}px system-ui, sans-serif`;
        ctx.fillStyle = INK; ctx.fillText(String(s.k + 1), x, y + 0.5); // the number the card gives the step
      });
    },
  });
  return {
    show(story, k) { stops = stopsOf(story); joined = story.line !== false; apart = !!story.life; at = k; app.requestDraw(); },
    clear() { if (stops.length) { stops = []; app.requestDraw(); } },
    /** India in small, with the stops and where the visitor is. */
    paint(canvas, W = 74) {
      const { raw, grid } = app.w, box = land(raw, grid), k = W / (box[2] - box[0]), H = Math.round((box[3] - box[1]) * k), d = devicePixelRatio || 1;
      canvas.width = W * d; canvas.height = H * d;
      canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
      const ctx = canvas.getContext("2d"), to = (x, y) => [(x - box[0]) * k, (y - box[1]) * k];
      ctx.scale(d, d);
      ctx.fillStyle = "#7d8f5a";
      raw.owner.forEach((o, i) => { if (o >= 0) { const [x, y] = to(grid.cx(i), grid.cy(i)); ctx.fillRect(x - (grid.W * k) / 2, y - (grid.H * k) / 2, grid.W * k + 0.4, grid.H * k + 0.4); } });
      const pts = stops.map((s) => to(s.x, s.y));
      if (joined && pts.length > 1) { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.lineWidth = 1; ctx.strokeStyle = "rgba(255,243,207,.75)"; ctx.stroke(); }
      const dot = ([x, y], r, c) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); };
      pts.forEach((p) => dot(p, 1.6, "#fff3cf"));
      const i = stops.findIndex((s) => s.k === at);
      if (i >= 0) { dot(pts[i], 5, INK); dot(pts[i], 3.8, "#ff7a3c"); }
    },
  };
}

let landBox = null;
function land(raw, grid) {
  if (!landBox) {
    landBox = [Infinity, Infinity, -Infinity, -Infinity];
    raw.owner.forEach((o, i) => { if (o >= 0) landBox = [Math.min(landBox[0], grid.cx(i)), Math.min(landBox[1], grid.cy(i)), Math.max(landBox[2], grid.cx(i)), Math.max(landBox[3], grid.cy(i))]; });
    landBox = [landBox[0] - grid.W, landBox[1] - grid.H, landBox[2] + grid.W, landBox[3] + grid.H];
  }
  return landBox;
}
