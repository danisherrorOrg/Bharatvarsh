// Guess the topic (games.js): the map takes the colours of a lens without its name or legend, and four topics stand to choose from.
import { esc } from "../../format.js";
import { drawn, pick } from "../../i18n/index.js";
import { formatLensTick } from "../../ui/lenses.js";
import { TOPIC_ROUNDS, TOPICS, topicRound } from "./gamesModel.js";

export function setup(app, ui) {
  const used = new Set(); // the topics of this visit: the next round asks others
  let list = [], i = 0, score = 0, mine = null, got = []; // got: was each right?
  const say = (id) => esc(pick(...TOPICS[id]));
  const head = () => `${pick("Map", "नक्शा")} ${i + 1} / ${list.length} · ${pick("Score", "अंक")} ${score}`;
  const ramp = (l, lo, hi) => `<div class="gm-ramp"><span>${esc(lo)}</span><i style="background:linear-gradient(90deg, ${l.ramp.map(esc).join(",")})"></i><span>${esc(hi)}</span></div>`;

  function start() {
    list = topicRound(app.w, [...app.lensById.values()], { used });
    i = score = 0;
    got = [];
    ask();
  }
  function ask() {
    const q = list[i];
    mine = null;
    ui.show(head(), `<h2>${pick("What does the map show?", "नक्शा क्या दिखाता है?")}</h2>${ramp(q.lens, pick("low", "कम"), pick("high", "ज़्यादा"))}
      <div class="qz-opts">${q.options.map((id, k) => `<button type="button" class="qz-opt" data-opt="${k}">${say(id)}</button>`).join("")}</div>`);
    // A copy without its name: the legend, a screen reader and the address must not tell it.
    app.setLens({ ...q.lens, id: `game-topic-${i}`, name: pick("A hidden topic", "छिपा हुआ विषय"), unit: "", description: "", note: "", source: null, source_label: " " }, { remember: false });
    ui.frameIndia();
  }
  function choose(k) {
    const q = list[i];
    if (!q || mine != null || !q.options[k]) return;
    mine = k;
    const ok = k === q.right, l = q.lens;
    if (ok) score++;
    got.push(ok);
    const about = drawn(l.description).split(/(?<=[.।]) /)[0];
    ui.show(head(), `<h2 class="${ok ? "good" : "bad"}">${ok ? pick("Right!", "सही!") : pick("Not quite", "सही नहीं")}</h2><p><b>${say(l.id)}</b>${ok ? "" : ` <span class="muted">(${pick("you said", "आपने कहा")}: ${say(q.options[k])})</span>`}</p>
      ${ramp(l, formatLensTick(l, 0, 0), formatLensTick(l, 1, 4))}<p>${esc(about)}</p>
      <div class="sc-row"><button type="button" class="btn" data-next>${i + 1 === list.length ? pick("See the score", "अंक देखें") : pick("Next map", "अगला नक्शा")}</button></div>`, "[data-next]");
  }
  function finish() {
    const best = ui.results().topic;
    if (score > best) ui.keep({ topic: score });
    app.setLens(null, { remember: false });
    ui.show(pick("Guess the topic", "विषय पहचानें"), `<h2>${score} / ${list.length}</h2><p>${score > best ? pick("Your best so far.", "अब तक का आपका सर्वश्रेष्ठ।") : `${pick("Your best is", "आपका सर्वश्रेष्ठ")} ${best} / ${TOPIC_ROUNDS}.`} ${
      pick("Press a topic to look at its map with the legend:", "किसी विषय को दबाकर उसका नक्शा सूची के साथ देखें:")}</p>
      <div class="gm-list">${list.map((q, k) => `<button type="button" class="qz-kind" data-lens="${q.lens.id}"><b>${say(q.lens.id)}</b><span class="${got[k] ? "gm-yes" : "gm-no"}">${got[k] ? "✓" : "✗"}<span class="sr-only"> ${got[k] ? pick("right", "सही") : pick("wrong", "ग़लत")}</span></span></button>`).join("")}</div>
      ${ui.end(`<button type="button" class="btn" data-game="topic">${pick("Eight others", "आठ और")}</button>`)}`);
    list = [];
  }
  return {
    start, digit: choose, stop() { list = []; },
    press(b) {
      if (b.dataset.opt) choose(+b.dataset.opt);
      else if (b.dataset.lens) { ui.close(); app.setLens(b.dataset.lens); }
      else if ("next" in b.dataset) { if (++i < list.length) ask(); else finish(); }
    },
  };
}
