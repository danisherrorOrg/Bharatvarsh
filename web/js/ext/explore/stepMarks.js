// What a step of a lesson writes on the map: the names of what its text speaks of, and arrows for the winds. They stand until the next step.
//   names:  [[English, Hindi, longitude, latitude, dot?]]: with a dot a place, without one an area
//   arrows: [[[longitude, latitude], …]]: a line through these points with a head at its end
// The positions are rounded: they show where to look, and none of them is a survey.
import { project } from "../live/model.js";
import { lang } from "../../i18n/index.js";

export function installMarks(app) {
  let names = [], arrows = [];
  const at = (lon, lat) => { const p = project(app.w.raw.projection, lon, lat); return [p.x, p.y]; };
  app.registerOverlay({
    id: "step-marks", z: 90, space: "screen",
    draw(ctx, cam) {
      ctx.lineJoin = ctx.lineCap = "round";
      for (const line of arrows) {
        const pts = line.map((p) => cam.toScreen(...p)), [x1, y1] = pts.at(-1), [x0, y0] = pts.at(-2), a = Math.atan2(y1 - y0, x1 - x0);
        ctx.beginPath();
        pts.forEach((p, k) => (k ? ctx.lineTo(...p) : ctx.moveTo(...p)));
        for (const s of [-1, 1]) { ctx.moveTo(x1, y1); ctx.lineTo(x1 - 15 * Math.cos(a + s * 0.5), y1 - 15 * Math.sin(a + s * 0.5)); }
        for (const [w, c] of [[8, "rgba(10,10,14,.65)"], [4, "#8fe3ff"]]) { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); }
      }
      ctx.textAlign = "center";
      for (const n of names) {
        const [x, y] = cam.toScreen(...n.at), ty = n.dot ? y - 11 : y;
        if (n.dot) {
          ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2);
          ctx.lineWidth = 3; ctx.strokeStyle = "rgba(10,10,14,.85)"; ctx.stroke();
          ctx.fillStyle = "#ffcf4d"; ctx.fill();
        }
        ctx.font = `600 ${n.dot ? 14 : 16}px Georgia, serif`;
        ctx.lineWidth = 4; ctx.strokeStyle = "rgba(10,10,14,.88)";
        ctx.strokeText(n.name, x, ty);
        ctx.fillStyle = n.dot ? "#fff3cf" : "#ffe08a";
        ctx.fillText(n.name, x, ty);
      }
    },
  });
  /** Shows a step's marks in place of the last ones; without any, clears them. */
  return function marks(s = {}) {
    names = (s.names || []).map(([en, hi, lon, lat, dot]) => ({ name: lang() === "hi" ? hi : en, at: at(lon, lat), dot }));
    arrows = (s.arrows || []).map((line) => line.map((p) => at(...p)));
    const quiet = names.length > 0;
    if (quiet !== Boolean(app.state.lessonNames)) { app.state.lessonNames = quiet; app.invalidate(); } // no city plate over them
    app.requestDraw();
  };
}
