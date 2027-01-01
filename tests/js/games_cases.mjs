// The rules of the games (ext/explore/gamesModel.js) over the built web/data, for tests/test_games_js.py.
import { readFileSync } from "node:fs";
import * as m from "../../web/js/ext/explore/gamesModel.js";
import { seeded } from "../../web/js/ext/explore/quizModel.js";
import { makeGrid } from "../../web/js/hex.js";

const read = (f) => JSON.parse(readFileSync(new URL(`../../web/data/${f}.json`, import.meta.url)));
const raw = read("world"), w = { raw, grid: makeGrid(raw.grid) }, file = read("counties"), cities = read("cities"), states = read("states"), { lenses } = read("lenses");
const env = { w, states, cities, peaks: read("mountains").peaks, nation: read("nation").nation, rows: file.rows.map((r) => Object.fromEntries(file.columns.map((c, i) => [c, r[i]]))), lens: (id) => lenses.find((l) => l.id === id) };
const bad = [], out = {};

// battle cards
out.decks = {};
for (const deck of Object.keys(m.DECKS)) {
  const cards = m.cardsOf(deck, env), rnd = seeded(deck), { mine, theirs } = m.deal(cards, rnd);
  out.decks[deck] = cards.length;
  if (m.DECKS[deck].length !== 6 || new Set([...mine, ...theirs].map((c) => c.id)).size !== 2 * m.ROUNDS) bad.push(`${deck}: the deal`);
  for (const c of cards) for (const x of m.DECKS[deck]) if (/NaN|undefined|–/.test(x.fmt(c.values[x.key]))) bad.push(`${c.name} ${x.key}`);
  const picks = theirs.map((c) => m.computerPick(deck, c, cards, () => 0.9)), best = (c, x) => cards.filter((o) => o.values[x.key] < c.values[x.key]).length;
  if (!picks.every((x, i) => m.DECKS[deck].every((y) => best(theirs[i], y) <= best(theirs[i], x)))) bad.push(`${deck}: the computer's choice`);
}
const deck = m.cardsOf("states", env), card = (n) => deck.find((c) => c.name === n), by = (k) => m.DECKS.states.find((x) => x.key === k);
out.duel = [m.duel(by("people"), card("Uttar Pradesh"), card("Goa")), m.duel(by("literacy"), card("Uttar Pradesh"), card("Goa")), m.duel(by("area"), card("Goa"), card("Goa"))];
out.area = card("Rajasthan").values.area;

// topics
out.faith = Object.keys(m.TOPICS).filter((id) => ["faith"].includes(env.lens(id)?.group) || ["sc", "st", "language"].includes(id));
out.unknown = Object.keys(m.TOPICS).filter((id) => !env.lens(id));
const used = new Set(), rnd = seeded("topics"), rounds = [1, 2, 3].map(() => m.topicRound(w, lenses, { rnd, used }));
for (const q of rounds.flat()) {
  if (new Set(q.options).size !== 4 || q.options[q.right] !== q.lens.id) bad.push(`${q.lens.id}: ${q.options}`);
  for (const id of q.options) if (id !== q.lens.id && m.likeness(w, q.lens, env.lens(id)) >= 0.6) bad.push(`${q.lens.id} looks like ${id}`);
}
out.topics = new Set(rounds.flat().map((q) => q.lens.id)).size;
// every topic has three fair wrong answers
for (const id of Object.keys(m.TOPICS)) if (Object.keys(m.TOPICS).filter((o) => o !== id && m.likeness(w, env.lens(id), env.lens(o)) < 0.6).length < 3) bad.push(`${id}: no fair answers`);

// numbers
for (let i = 0; i < 40; i++) {
  const r = m.numberRound(env, { rnd: seeded(`n${i}`) });
  if (r.length !== m.NUMBER_ROUNDS || new Set(r.map((q) => q.name)).size !== r.length) bad.push(`round ${i}`);
  for (const q of r) {
    const { slider, fmt } = m.askOf(q.kind), at = slider.of(q.value), k = Math.round(at * slider.steps);
    if (!(at >= 0 && at <= 1)) bad.push(`${q.kind} ${q.name}: ${q.value} is off the slider`);
    if (m.points(q.kind, slider.at(k), q.value) < 97) bad.push(`${q.kind} ${q.name}: the nearest step has ${m.points(q.kind, slider.at(k), q.value)}`);
    if (/NaN|undefined|–/.test(fmt(slider.at(0)) + fmt(slider.at(slider.steps))) || !(q.rank >= 1 && q.rank <= q.of)) bad.push(`${q.kind} ${q.name}`);
  }
}
out.points = [m.points("s_literacy", 0.74, 0.74), m.points("s_literacy", 0.64, 0.74), m.points("s_literacy", 0.1, 0.74), m.points("s_people", 2e7, 1e7)];

// the round trip
const named = (n) => cities.find((c) => c.name === n);
out.delhiMumbai = m.kmBetween(raw.projection, named("Delhi"), named("Mumbai"));
for (let i = 0; i < 5; i++) {
  const l = m.tripCities(cities, seeded(`t${i}`)), d = m.distances(raw.projection, l), best = m.shortest(d);
  if (new Set(l).size !== m.STOPS || new Set(best.order).size !== m.STOPS || Math.abs(m.lengthOf(d, best.order) - best.km) > 1e-6) bad.push(`trip ${i}`);
  let least = Infinity; // all orders, without any short cut
  const all = (o, left) => { if (!left.length) least = Math.min(least, m.lengthOf(d, o)); left.forEach((c) => all([...o, c], left.filter((x) => x !== c))); };
  all([0], [1, 2, 3, 4, 5, 6, 7]);
  if (Math.abs(least - best.km) > 1e-6 || m.over(m.lengthOf(d, [...best.order].reverse()), best.km) !== 0) bad.push(`trip ${i}: ${best.km}, not ${least}`);
}
out.over = [m.over(100, 100), m.over(100.2, 100), m.over(112, 100)];
out.kept = ["broken", '{"topic":5,"number":-3,"cardsWon":"x"}'].map(m.readResults);
process.stdout.write(JSON.stringify({ ...out, bad }));
