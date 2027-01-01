// The shortest round trip (games.js): eight cities to put in order, on the map or in the list, and back to the first. Straight lines over the
// round earth, no roads. Every possible order is tried to know the shortest (gamesModel.js, shortest()).
import { esc, int } from "../../format.js";
import { pick, placeName } from "../../i18n/index.js";
import { distances, lengthOf, over, shortest, STOPS, tripCities } from "./gamesModel.js";
import { GOOD, label, MINE } from "./games.js";
import { isTouch } from "./touch.js";

export function setup(app, ui) {
  let cities = [], d = null, best = null, order = [], done = false, counted = false, at = []; // at: where each city stands on the screen now
  const km = (v) => `${int(v)} ${pick("km", "किमी")}`;
  const nameOf = (k) => placeName(cities[k].name);

  function start() {
    cities = tripCities(app.data.cities);
    d = distances(app.w.raw.projection, cities);
    best = shortest(d);
    counted = false;
    again();
  }
  function again() {
    order = [];
    done = false;
    ui.frameIndia();
    ask();
    ui.frameIndia(); // on a phone the panel has its height only now
  }
  function ask(focus) {
    const n = order.length, left = cities.map((_, k) => k).filter((k) => !order.includes(k));
    ui.show(`${pick("Shortest round trip", "सबसे छोटा चक्कर")} · ${n} / ${STOPS}`, `<h2>${n ? pick("Where to next?", "अब कहां?") : pick("Visit all eight and come back", "आठों शहर घूमकर लौटें")}</h2>
      ${n ? "" : `<p>${isTouch() ? pick("Tap the cities in the order that makes the way shortest. The way back to the first one counts, too.", "शहरों को उस क्रम में छुएं, जिससे रास्ता सबसे छोटा हो। पहले शहर तक लौटना भी गिना जाता है।")
        : pick("Click the cities in the order that makes the way shortest, on the map or here. The way back to the first one counts, too.", "शहरों पर उस क्रम में क्लिक करें, जिससे रास्ता सबसे छोटा हो, नक्शे पर या यहां। पहले शहर तक लौटना भी गिना जाता है।")}</p>`}
      ${n ? `<p>${order.map((k) => esc(nameOf(k))).join(" → ")}<br><b>${km(lengthOf(d, order, false))}</b> ${pick("so far", "अब तक")}</p>` : ""}
      <div class="gm-cities">${left.map((k) => `<button type="button" class="chip" data-city="${k}">${esc(nameOf(k))}</button>`).join("")}</div>
      ${n ? `<div class="sc-row"><button type="button" class="btn" data-undo>${pick("Undo the last one", "आख़िरी हटाएं")}</button></div>` : ""}`, focus);
    app.requestDraw();
  }
  function add(k) {
    if (done || !cities[k] || order.includes(k)) return;
    order.push(k);
    if (order.length === STOPS - 1) order.push(cities.findIndex((_, x) => !order.includes(x))); // only one is left
    order.length === STOPS ? finish() : ask("[data-city]");
  }
  function finish() {
    done = true;
    const mine = lengthOf(d, order), more = over(mine, best.km), r = ui.results();
    if (!counted) ui.keep({ tripPlayed: r.tripPlayed + 1, tripFound: r.tripFound + (more ? 0 : 1) }); // the first try counts
    counted = true;
    ui.show(pick("Shortest round trip", "सबसे छोटा चक्कर"), `<h2 class="${more ? "" : "good"}">${more ? pick(`${more}% longer than the shortest`, `सबसे छोटे से ${more}% लंबा`) : pick("That is the shortest!", "यही सबसे छोटा है!")}</h2>
      <table class="qz-two"><tr><th scope="row"><span class="gm-dot" style="--c:${MINE}"></span>${pick("Your way", "आपका रास्ता")}</th><td><b>${km(mine)}</b></td></tr>${more ? `<tr><th scope="row"><span class="gm-dot" style="--c:${GOOD}"></span>${pick("The shortest", "सबसे छोटा")}</th><td><b>${km(best.km)}</b></td></tr>` : ""}</table>
      ${more ? `<p>${[...best.order, best.order[0]].map((k) => esc(nameOf(k))).join(" → ")}</p>` : ""}
      <p class="muted">${pick("Straight lines, as a bird flies. Eight cities can be put in 2,520 different round trips; the map has tried them all.", "सीधी रेखाएं, जैसे पक्षी उड़ता है। आठ शहरों के 2,520 अलग-अलग चक्कर बनते हैं; नक्शे ने सब जांचे हैं।")}</p>
      ${ui.end(`${more ? `<button type="button" class="btn" data-again>${pick("Try these again", "इन्हें फिर आज़माएं")}</button>` : ""}<button type="button" class="btn" data-game="trip">${pick("Eight other cities", "आठ और शहर")}</button>`)}`);
    ui.frameIndia();
    app.requestDraw();
  }
  function line(ctx, pts, color, width, dash = []) {
    ctx.lineCap = ctx.lineJoin = "round";
    for (const [w, c] of [[width + 3, "rgba(8,12,20,.75)"], [width, color]]) {
      ctx.beginPath();
      pts.forEach((p, k) => ctx[k ? "lineTo" : "moveTo"](...p));
      ctx.setLineDash(dash);
      ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  return {
    start, stop() { cities = []; order = []; at = []; },
    click(ev) {
      const reach = ev.pointerType === "touch" ? 40 : 28, [far, k] = at.map(([x, y], i) => [Math.hypot(x - ev.x, y - ev.y), i]).filter(([, i]) => !order.includes(i)).sort((a, b) => a[0] - b[0])[0] || [];
      if (far <= reach) add(k);
    },
    press(b) {
      if (b.dataset.city) add(+b.dataset.city);
      else if ("undo" in b.dataset) { order.pop(); ask(); }
      else if ("again" in b.dataset) again();
    },
    screen(ctx, cam) {
      if (!cities.length) return;
      at = cities.map((c) => cam.toScreen(c.x, c.y));
      if (done && over(lengthOf(d, order), best.km)) line(ctx, [...best.order, best.order[0]].map((k) => at[k]), GOOD, 7);
      if (order.length) line(ctx, (done ? [...order, order[0]] : order).map((k) => at[k]), MINE, 3, done ? [9, 8] : []);
      const taken = at.map(([x, y]) => [x - 7, y - 7, x + 7, y + 7]);
      cities.forEach((_, k) => { const n = order.indexOf(k); label(ctx, ...at[k], n < 0 ? nameOf(k) : `${n + 1} ${nameOf(k)}`, n < 0 ? "#ffffff" : MINE, taken); });
    },
  };
}
