// What a step of a lesson writes on the map: the names of what its text speaks of, and arrows for the winds. They stand until the next step.
//   names:  [[English, Hindi, longitude, latitude, dot?]]: with a dot a place, without one an area
//   rivers: [names as in waters.json]: their whole courses, drawn strong and named; canals: false hides the canals of the map meanwhile
//   arrows: [[[longitude, latitude], …]]: a line through these points with a head at its end
// The positions are rounded: they show where to look, and none of them is a survey.
import { project } from "../live/model.js";
import { drawn, lang, placeName } from "../../i18n/index.js";
import { bigRivers } from "./quizModel.js";

export function installMarks(app) {
  let names = [], arrows = [], rivers = null, turn = 0; // rivers: {path, tags: [{name, at}]}
  app.registerOverlay({
    id: "step-rivers", z: 41, space: "world",
    draw(ctx, cam) {
      if (!rivers) return;
      ctx.lineJoin = ctx.lineCap = "round";
      for (const [w, c] of [[6.5, "rgba(4,16,40,.8)"], [3.4, "#7fd4ff"]]) { ctx.lineWidth = w / cam.scale; ctx.strokeStyle = c; ctx.stroke(rivers.path); }
    },
  });
  /** The courses of the named rivers, once their file is here. said: names that the step writes itself. */
  async function course(list, said) {
    const me = ++turn;
    rivers = null;
    if (!list?.length) return;
    const file = await Promise.resolve(app.loadData("waters")).catch(() => null);
    if (!file || me !== turn) return;
    const path = new Path2D(), tags = [], inIndia = ([x, y]) => app.w.raw.owner[app.w.grid.cellAt(x, y)] >= 0;
    for (const r of bigRivers(file, Infinity, list)) {
      for (const line of r.parts) line.forEach(([x, y], k) => (k ? path.lineTo(x, y) : path.moveTo(x, y)));
      const main = r.parts.reduce((a, b) => (b.length > a.length ? b : a), []), here = main.filter(inIndia), on = here.length ? here : main;
      if (!said.has(r.name) && !(r.name === "Koshi" && said.has("Kosi"))) tags.push({ name: drawn(placeName(r.name)), at: on[on.length >> 1] });
    }
    rivers = { path, tags };
    app.requestDraw();
  }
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
      const taken = names.map((n) => cam.toScreen(...n.at)); // a river's name gives way to the step's own names, and to the river before it
      for (const t of rivers?.tags || []) {
        const [x, y] = cam.toScreen(...t.at);
        if (taken.some(([a, b]) => Math.abs(a - x) < 75 && Math.abs(b - y) < 24)) continue;
        taken.push([x, y]);
        ctx.font = "italic 600 15px Georgia, serif";
        ctx.lineWidth = 4; ctx.strokeStyle = "rgba(6,18,36,.9)";
        ctx.strokeText(t.name, x, y - 8);
        ctx.fillStyle = "#c8edff";
        ctx.fillText(t.name, x, y - 8);
      }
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
    course(s.rivers, new Set((s.names || []).map((n) => n[0])));
    const dry = s.canals === false;
    if (dry !== Boolean(app.state.noCanals)) { app.state.noCanals = dry; app.invalidate(); }
    const quiet = names.length > 0 || Boolean(s.rivers?.length);
    if (quiet !== Boolean(app.state.lessonNames)) { app.state.lessonNames = quiet; app.invalidate(); } // no city plate over them
    app.requestDraw();
  };
}
