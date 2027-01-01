// Guess the number (games.js): a slider for a figure of a state, a city or a peak; the closer, the more points (gamesModel.js, points()).
import { esc } from "../../format.js";
import { pick, placeOf } from "../../i18n/index.js";
import { askOf, numberRound, NUMBER_ROUNDS, points } from "./gamesModel.js";
import { GOOD, MINE } from "./games.js";

export function setup(app, ui) {
  let list = [], i = 0, total = 0, step = 0, told = false;
  const nameOf = (q) => placeOf(q.id, q.name);
  const head = () => `${pick("Question", "प्रश्न")} ${i + 1} / ${list.length} · ${pick("Points", "अंक")} ${total}`;

  async function start() {
    const got = await ui.load(app.loadData("mountains"));
    if (!got) return;
    list = numberRound({ w: app.w, states: app.data.states || [], cities: app.data.cities, peaks: got[0].peaks, nation: app.data.nation?.nation || {} });
    i = total = 0;
    ask();
  }
  const show = (q, color) => ui.mark([{ cells: q.cells, color }], [{ at: q.at || ui.middle(q.cells), name: nameOf(q), color }]);
  function ask() {
    const q = list[i], a = askOf(q.kind), { slider } = a;
    told = false;
    step = Math.round(slider.steps / 2);
    ui.show(head(), `<h2>${a.ask(esc(nameOf(q)))}</h2>
      <output class="gm-guess" for="gm-slider">${a.fmt(slider.at(step))}</output>
      <input type="range" class="gm-slider" id="gm-slider" min="0" max="${slider.steps}" step="1" value="${step}" aria-label="${pick("Your guess", "आपका अनुमान")}" aria-valuetext="${a.fmt(slider.at(step))}">
      <div class="gm-ends"><span>${a.fmt(slider.at(0))}</span><span>${a.fmt(slider.at(slider.steps))}</span></div>
      <p class="muted">${pick(...a.note)}</p><div class="sc-row"><button type="button" class="btn" data-guess>${pick("That is my guess", "यही मेरा अनुमान है")}</button></div>`);
    show(q, MINE);
    ui.frame();
  }
  function tell() {
    const q = list[i], a = askOf(q.kind), { slider } = a, guess = slider.at(step), p = points(q.kind, guess, q.value), at = (v) => `${(Math.max(0, Math.min(1, slider.of(v))) * 100).toFixed(1)}%`;
    told = true;
    total += p;
    const of = { states: [`the ${q.of} states and territories with a figure`, `आंकड़े वाले ${q.of} राज्यों और केंद्र शासित प्रदेशों`], cities: [`the ${q.of} biggest cities`, `${q.of} सबसे बड़े शहरों`], peaks: [`the ${q.of} peaks asked here`, `यहां पूछी जाने वाली ${q.of} चोटियों`] }[a.of];
    ui.show(head(), `<h2 class="${p >= 70 ? "good" : p < 30 ? "bad" : ""}">${p === 100 ? pick("Exactly! 100 points", "बिल्कुल सही! 100 अंक") : pick(`${p} points`, `${p} अंक`)}</h2>
      <p>${a.ask(esc(nameOf(q)))}</p>
      <div class="gm-line" aria-hidden="true"><i style="left:${at(guess)};--c:${MINE}"></i><i style="left:${at(q.value)};--c:${GOOD}"></i></div>
      <table class="qz-two"><tr><th scope="row"><span class="gm-dot" style="--c:${GOOD}"></span>${pick("The answer", "जवाब")}</th><td><b>${(a.full || a.fmt)(q.value)}</b></td></tr><tr><th scope="row"><span class="gm-dot" style="--c:${MINE}"></span>${pick("Your guess", "आपका अनुमान")}</th><td>${a.fmt(guess)}</td></tr>${
        q.india == null ? "" : `<tr><th scope="row">${pick("All of India", "पूरा भारत")}</th><td>${(a.full || a.fmt)(q.india)}</td></tr>`}</table>
      <p>${pick(`Number ${q.rank} of ${of[0]}, counted from the highest.`, `${of[1]} में ऊपर से स्थान ${q.rank}।`)} <span class="muted">${pick(...a.note)}</span></p>
      <div class="sc-row"><button type="button" class="btn" data-next>${i + 1 === list.length ? pick("See the score", "अंक देखें") : pick("Next", "आगे")}</button></div>`, "[data-next]");
    show(q, GOOD);
  }
  function finish() {
    const best = ui.results().number, all = NUMBER_ROUNDS * 100;
    if (total > best) ui.keep({ number: total });
    const word = total >= 0.8 * all ? pick("Excellent!", "बहुत बढ़िया!") : total >= 0.5 * all ? pick("Well done!", "शाबाश!") : pick("These figures are hard.", "ये आंकड़े कठिन हैं।");
    ui.show(pick("Guess the number", "आंकड़ा पहचानें"), `<h2>${total} / ${all}</h2><p><b>${word}</b> ${total > best ? pick("Your best so far.", "अब तक का आपका सर्वश्रेष्ठ।") : `${pick("Your best is", "आपका सर्वश्रेष्ठ")} ${best}.`}</p>
      ${ui.end(`<button type="button" class="btn" data-game="number">${pick("Eight others", "आठ और")}</button>`)}`);
    list = [];
    ui.mark();
    ui.frameIndia();
  }
  return {
    start, stop() { list = []; },
    input(t) {
      if (t.id !== "gm-slider" || !list[i]) return;
      const a = askOf(list[i].kind), text = a.fmt(a.slider.at(step = +t.value));
      ui.el.querySelector(".gm-guess").textContent = text;
      t.setAttribute("aria-valuetext", text);
    },
    press(b) {
      if ("guess" in b.dataset && !told) tell();
      else if ("next" in b.dataset) { if (++i < list.length) ask(); else finish(); }
    },
  };
}
