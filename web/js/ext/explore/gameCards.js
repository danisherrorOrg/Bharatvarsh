// Battle cards (games.js): ten cards each, of states, cities or districts, with six measures. You and the computer take turns to pick a measure of
// the top card; the higher figure takes both. Equal figures leave the cards on the table for the next winner. The rules: gamesModel.js.
import { esc } from "../../format.js";
import { pick, placeName } from "../../i18n/index.js";
import { cardsOf, computerPick, deal, DECKS, duel, ROUNDS } from "./gamesModel.js";
import { MINE, THEIRS } from "./games.js";

const NAMES = { states: ["States", "राज्य"], cities: ["Big cities", "बड़े शहर"], districts: ["Districts: the hard one", "ज़िले: कठिन"] };

export function setup(app, ui) {
  const packs = new Map(); // deck → its cards, made once
  let g = null; // {deck, cards, mine, theirs, i, won: [me, computer], table, turn: 0 me | 1 computer, measure, shown, wonBy}

  function start() {
    g = null;
    ui.show(pick("Battle cards", "तुरुप के पत्ते"), `<h2>${pick("Which cards?", "कौन-से पत्ते?")}</h2>
      <p>${pick("You and the computer get ten cards each. On your turn, pick the figure you think is higher on your card. The higher one takes both cards. You take turns to pick, and you begin. After ten rounds, the side with more cards wins; if it is equal, one more card decides.",
        "आपको और कंप्यूटर को दस-दस पत्ते मिलते हैं। अपनी बारी पर वह आंकड़ा चुनें, जो आपके पत्ते पर बड़ा लगे। बड़ा आंकड़ा दोनों पत्ते जीतता है। चुनने की बारी एक-एक करके आती है, पहली आपकी। दस दौर के बाद जिसके पास ज़्यादा पत्ते, वह जीता। बराबरी होने पर एक और पत्ता फ़ैसला करता है।")}</p>
      <div class="qz-opts">${Object.keys(NAMES).map((d) => `<button type="button" class="qz-opt" data-deck="${d}">${pick(...NAMES[d])}</button>`).join("")}</div>${ui.end()}`);
    ui.frameIndia();
  }
  async function begin(deck) {
    ui.el.querySelector("h2").textContent = pick("Loading…", "लोड हो रहा है…");
    const got = await ui.load(app.loadCounties());
    if (!got) return;
    if (!packs.has(deck)) {
      const [f] = got, rows = f.rows.map((r) => Object.fromEntries(f.columns.map((c, i) => [c, r[i]])));
      packs.set(deck, cardsOf(deck, { w: app.w, states: app.data.states || [], cities: app.data.cities, rows, lens: (id) => app.lensById.get(id) }));
    }
    const cards = packs.get(deck);
    g = { deck, cards, ...deal(cards), i: 0, won: [0, 0], table: 0, turn: 0, measure: null, shown: false };
    turn();
  }
  const nameOf = (c) => esc(placeName(c.name));
  const under = (c) => (c.state ? `<small>${esc(placeName(c.state))}</small>` : "");
  const tag = (c, color) => ({ at: ui.middle(c.cells), name: placeName(c.name), color });
  /** The shape of a place, from its hexes; a city is one hex. */
  function shape(c, color) {
    const { grid } = app.w, xs = c.cells.map((k) => grid.cx(k)), ys = c.cells.map((k) => grid.cy(k)), r = 18, x = Math.min(...xs) - r, y = Math.min(...ys) - r;
    const d = c.cells.map((k) => `M${grid.corners.map(([a, b]) => `${(grid.cx(k) + a).toFixed(0)} ${(grid.cy(k) + b).toFixed(0)}`).join("L")}Z`).join("");
    return `<svg viewBox="${x} ${y} ${Math.max(...xs) + r - x} ${Math.max(...ys) + r - y}" aria-hidden="true"><path d="${d}" fill="${color}" stroke="${color}" stroke-width="2"/></svg>`;
  }
  const head = () => `${g.i < ROUNDS ? `${pick("Round", "दौर")} ${g.i + 1} / ${ROUNDS}` : pick("Tie-breaker", "निर्णायक दौर")} · ${pick("You", "आप")} ${g.won[0]} : ${g.won[1]} ${pick("Computer", "कंप्यूटर")}`;
  /** The two cards in one table: mine, the measure, theirs (face down until the cards are turned). */
  function table(choosing) {
    const a = g.mine[g.i], b = g.theirs[g.i];
    return `<div class="gm-heads"><div style="--c:${MINE}">${shape(a, MINE)}<b>${nameOf(a)}</b>${under(a)}</div><div style="--c:${THEIRS}">${g.shown ? `${shape(b, THEIRS)}<b>${nameOf(b)}</b>${under(b)}`
      : `<i class="gm-back" aria-hidden="true">?</i><b>${pick("Computer's card", "कंप्यूटर का पत्ता")}</b>`}</div></div>
      <div class="gm-rows">${DECKS[g.deck].map((m, k) => {
        const on = g.measure === m, r = on && g.shown ? g.result : null, tell = `${pick(...m.name)}: ${m.fmt(a.values[m.key])}`;
        const inner = `<span class="${r === 1 ? "win" : ""}">${m.fmt(a.values[m.key])}</span><em>${pick(...m.name)}</em><span class="${r === -1 ? "win" : ""}">${g.shown ? m.fmt(b.values[m.key]) : "?"}</span>`;
        return choosing ? `<button type="button" class="gm-row" data-measure="${k}" aria-label="${esc(tell)}">${inner}</button>` : `<div class="gm-row${on ? " on" : ""}">${inner}</div>`;
      }).join("")}</div>`;
  }
  const onTable = () => (g.table ? `<p class="muted">${pick(`${g.table} cards lie on the table for the winner.`, `${g.table} पत्ते मेज़ पर विजेता के लिए पड़े हैं।`)}</p>` : "");
  function turn() {
    const a = g.mine[g.i];
    g.shown = false;
    g.measure = g.turn ? computerPick(g.deck, g.theirs[g.i], g.cards) : null;
    const title = g.turn ? pick(`The computer picks: ${pick(...g.measure.name)}`, `कंप्यूटर ने चुना: ${pick(...g.measure.name)}`) : pick("Your turn: pick a figure", "आपकी बारी: एक आंकड़ा चुनें");
    ui.show(head(), `<h2>${title}</h2>${g.turn ? `<div class="sc-row sc-main"><button type="button" class="btn" data-turn>${pick("Turn the cards", "पत्ते खोलें")}</button></div>` : ""}${table(!g.turn)}${onTable()}`, g.turn ? "[data-turn]" : "h2");
    ui.mark([{ cells: a.cells, color: MINE }], [tag(a, MINE)]);
    ui.frame();
  }
  function reveal() {
    const a = g.mine[g.i], b = g.theirs[g.i], m = g.measure, pot = 2 + g.table;
    g.shown = true;
    g.result = duel(m, a, b);
    if (g.result) { g.won[g.result > 0 ? 0 : 1] += pot; g.table = 0; } else g.table = pot;
    const title = g.result > 0 ? pick(`You take ${pot} cards`, `आपने ${pot} पत्ते जीते`) : g.result ? pick(`The computer takes ${pot} cards`, `कंप्यूटर ने ${pot} पत्ते जीते`) : pick("Equal: the cards stay on the table", "बराबर: पत्ते मेज़ पर रहते हैं");
    ui.show(head(), `<h2 class="${g.result > 0 ? "good" : g.result ? "bad" : ""}">${title}</h2><div class="sc-row sc-main"><button type="button" class="btn" data-next>${g.i + 1 >= ROUNDS ? pick("See who won", "देखें कौन जीता") : pick("Next cards", "अगले पत्ते")}</button></div>${table(false)}<p class="muted">${pick(...m.name)}: ${pick(...m.note)}</p>`, "[data-next]");
    ui.mark([{ cells: a.cells, color: MINE }, { cells: b.cells, color: THEIRS }], [tag(a, MINE), tag(b, THEIRS)]);
    ui.frame();
  }
  /** Equal at the end: one more card each, of those not dealt, until one side is ahead. */
  function tieBreak() {
    const used = new Set([...g.mine, ...g.theirs]), rest = g.cards.filter((c) => !used.has(c));
    if (rest.length < 2) return false;
    for (const side of [g.mine, g.theirs]) side.push(rest.splice(Math.floor(Math.random() * rest.length), 1)[0]);
    g.i = g.mine.length - 1;
    turn();
    return true;
  }
  /** Paper stars over the panel for two seconds; none where the visitor wants less motion (games.css). */
  const cheer = () => `<div class="gm-cheer" aria-hidden="true">${Array.from({ length: 22 }, (_, i) => `<i style="--x:${(i * 37) % 100}%;--d:${(i % 7) * 90}ms;--r:${(i * 73) % 360}deg;--c:${[MINE, "#ffd84d", "#8ff07c", "#ff8ad8"][i % 4]}"></i>`).join("")}</div>`;
  function finish() {
    if (g.won[0] === g.won[1] && tieBreak()) return;
    const [me, it] = g.won, r = ui.results(), word = me > it ? pick("You won!", "आप जीत गए!") : me < it ? pick("The computer won", "कंप्यूटर जीत गया") : pick("A draw", "बराबरी");
    ui.keep({ cardsPlayed: r.cardsPlayed + 1, cardsWon: r.cardsWon + (me > it ? 1 : 0) });
    ui.show(pick("Battle cards", "तुरुप के पत्ते"), `${me > it ? cheer() : ""}<h2 class="${me > it ? "good" : ""}">${word}</h2><p>${pick(`You have <b>${me}</b> cards, the computer <b>${it}</b>.`, `आपके पास <b>${me}</b> पत्ते हैं, कंप्यूटर के पास <b>${it}</b>।`)} ${
      g.table ? pick(`${g.table} stayed on the table.`, `${g.table} मेज़ पर रह गए।`) : ""}</p><p>${pick("It sees only its own card and picks what that is good at, as you do. One time in three it takes the second best.", "वह केवल अपना पत्ता देखता है और उसका सबसे मज़बूत आंकड़ा चुनता है, जैसे आप। तीन में से एक बार वह दूसरा सबसे मज़बूत लेता है।")}</p>
      ${ui.end(`<button type="button" class="btn" data-deck="${g.deck}">${pick("Deal again", "फिर से बांटें")}</button><button type="button" class="btn" data-game="cards">${pick("Other cards", "दूसरे पत्ते")}</button>`)}`);
    ui.mark();
    ui.frameIndia();
  }
  function choose(k) {
    if (!g || g.shown || g.turn || !DECKS[g.deck][k]) return;
    g.measure = DECKS[g.deck][k];
    reveal();
  }
  return {
    start, digit: choose, stop() { g = null; },
    press(b) {
      if (b.dataset.deck) begin(b.dataset.deck);
      else if (b.dataset.measure) choose(+b.dataset.measure);
      else if ("turn" in b.dataset) reveal();
      else if ("next" in b.dataset) { g.turn = 1 - g.turn; if (++g.i < ROUNDS) turn(); else finish(); }
    },
  };
}
