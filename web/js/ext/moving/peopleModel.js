// "People since 1901": the sums and the words. No DOM, so tests/test_people_1901.py runs it in Node. The figures are people_1901.json
// (pipeline/build/people_1901.py): each row has the people of the twelve censuses from 1901 to 2011, on the borders of 2011.
import { compact, int } from "../../format.js";
import { pick, placeName } from "../../i18n/index.js";

const LAST = 11;
/** No census was held there: the Census's own figures for the states lie between those before and after. state → places in `years` */
const NOT_HELD = { JK: [5, 9], LA: [5, 9], AS: [8] };
const BIG = 5e6; // people: smaller states and cities would always be the fastest

/** The people of one district of the map in each census: {people: [n or null], estimated: [places in `years`], former: the 2011 districts it was made from, or null}. */
export function ofDistrict(doc, k) {
  const codes = doc.was[k]?.split(";");
  if (!codes) return null;
  const rows = codes.map((c) => doc.districts[c]);
  return { people: doc.years.map((_, i) => (rows.some((r) => r[i] == null) ? null : rows.reduce((s, r) => s + r[i], 0))),
    estimated: [...new Set(codes.flatMap((c) => doc.estimated[c] || []))], former: doc.same[k] ? null : codes };
}

/** place: null (India), "RJ" (a state) or the code of a district of the map. → {kind, name, people, estimated, former} or null. */
export function seriesOf(doc, world, place, names2011 = null) {
  if (!place) return { kind: "india", name: pick("India", "भारत"), people: doc.india, estimated: [], former: null };
  if (doc.states[place]) return { kind: "state", name: placeName(world.states.find((s) => s.abbr === place).name), people: doc.states[place], estimated: NOT_HELD[place] || [], former: null };
  const k = world.counties.findIndex((c) => c.code === place), d = k >= 0 ? ofDistrict(doc, k) : null;
  if (!d) return null;
  const abbr = world.states.find((s) => s.code === world.counties[k].state).abbr;
  return { ...d, kind: "district", name: placeName(world.counties[k].name), estimated: [...new Set([...d.estimated, ...(NOT_HELD[abbr] || [])])],
    former: d.former && d.former.map((c) => (names2011?.[c] ? placeName(names2011[c]) : "")).filter(Boolean) };
}

// ---- the address: #people=1951, #people=1951,RJ, or with the code of a district ----
export const formatView = (v) => [v.year, v.place].filter(Boolean).join(",");
export function parseView(text, doc, world) {
  const [year, place = null] = String(text || "").split(",");
  return doc.years.includes(+year) && seriesOf(doc, world, place || null) ? { year: +year, place: place || null } : null;
}

/** People per km² in one census, as a lens. A hex has its density of 2011 times the change of its district since; `base` is the lens of 2011 and
 *  `counties` is counties.json. The plates of the cities, which have the people of 2011, go (`past`). */
export function peopleLens(year, doc, base, county, counties) {
  const density = counties.columns.indexOf("density");
  const i = doc.years.indexOf(year);
  const share = doc.was.map((_, k) => { const d = ofDistrict(doc, k); return d && d.people[i] != null ? d.people[i] / d.people[LAST] : null; });
  const round = (v) => (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10), times = (v, k) => (v == null || k < 0 || share[k] == null ? null : round(v * share[k]));
  return { id: `people-${year}`, name: pick(`People per km², ${year}`, `प्रति वर्ग किमी लोग, ${year}`), icon: "l-people", emoji: "👥", unit: pick("people / km²", "लोग / वर्ग किमी"), format: "int",
    scale: "log", higher_is: "neutral", domain: base.domain, ramp: base.ramp, description: "", source: "people_1901", past: true,
    pair: [{ id: "people", name: pick("People since 1901", "1901 से लोग"), unit: pick("people / km²", "लोग / वर्ग किमी"), source: "people_1901" }], // keeps it out of `lens=`
    ofDistrict: counties.rows.map((r, k) => times(r[density], k)), values: base.values.map((v, h) => times(v, county[h])) };
}

const about = (s, i) => (s.estimated.includes(i) ? "≈ " : "");
const sign = (x) => `${x < 0 ? "−" : "+"}${Math.abs(x * 100).toFixed(1)}%`;
const fold = (x) => (x < 10 ? x.toFixed(1) : int(x));
/** "36.1 crore", with ≈ where it is an estimate. */
export const countText = (s, i) => (s.people[i] == null ? pick("no count", "गिनती नहीं") : about(s, i) + (s.people[i] < 1e5 ? int(s.people[i]) : compact(s.people[i])));

/** One census of a place, beside the one before it. */
export function changeText(s, i, years) {
  const now = s.people[i], before = s.people[i - 1];
  if (now == null) return pick(`The Census has no count for it in ${years[i]}.`, `${years[i]} में जनगणना के पास इसकी गिनती नहीं है।`);
  if (!i) return pick("The first of these twelve censuses", "इन बारह जनगणनाओं में पहली");
  if (before == null) return pick("Its first count", "इसकी पहली गिनती");
  return pick(`${about(s, i) || about(s, i - 1)}${sign(now / before - 1)} since ${years[i - 1]}`, `${years[i - 1]} से ${about(s, i) || about(s, i - 1)}${sign(now / before - 1)}`);
}

/** The whole row in a sentence, for a card. */
export function sinceText(s, years) {
  const first = s.people.findIndex((p) => p != null), times = s.people[LAST] / s.people[first];
  const from = countText(s, first), to = countText(s, LAST);
  if (times < 1) return pick(`From ${from} people in ${years[first]} to ${to} in ${years[LAST]}: fewer than then.`, `${years[first]} में ${from} लोग, ${years[LAST]} में ${to}: तब से कम।`);
  return pick(`From ${from} people in ${years[first]} to ${to} in ${years[LAST]}: ${fold(times)} times as many.`, `${years[first]} में ${from} लोग, ${years[LAST]} में ${to}: ${fold(times)} गुना।`);
}

/** What is special about the count of a place in one census, or "". */
export function noteText(s, i, years, place) {
  const out = [];
  if (s.kind !== "india" && (NOT_HELD[place] || []).includes(i)) out.push(pick("≈ No census was held here in this year: the figure lies between those before and after.", "≈ इस साल यहां जनगणना नहीं हुई: यह आंकड़ा पहले और बाद की गिनती के बीच का है।"));
  else if (s.estimated.includes(i)) out.push(pick("≈ Not counted for this district alone: worked out from its state.", "≈ इस ज़िले की अलग गिनती नहीं है: राज्य की गिनती से निकाला गया।"));
  if (s.kind === "india" && s.people[i] < s.people[i - 1]) out.push(pick("The only one of these censuses that found fewer people than the one before.", "इनमें अकेली जनगणना जिसमें पिछली से कम लोग मिले।"));
  if (s.kind === "india" && years[i] === 1981) out.push(pick("No census was held in Assam.", "असम में जनगणना नहीं हुई।"));
  if (s.kind === "india" && (years[i] === 1951 || years[i] === 1991)) out.push(pick("No census was held in Jammu and Kashmir.", "जम्मू और कश्मीर में जनगणना नहीं हुई।"));
  return out.join(" ");
}
/** For a district made or changed since 2011: whose figures they are. */
export const formerText = (s) => (!s.former?.length ? "" : pick(`These are the figures of the 2011 district${s.former.length > 1 ? "s" : ""} it was made from: ${s.former.join(", ")}.`, `ये 2011 के उस ज़िले के आंकड़े हैं जिससे यह बना: ${s.former.join(", ")}।`));

/** The states that grew most and least since the census before, of those with many people. → [[abbr, growth], [abbr, growth]] or null */
export function extremes(doc, i) {
  if (!i) return null;
  const list = Object.entries(doc.states).filter(([a, p]) => p[i - 1] >= BIG && !(NOT_HELD[a] || []).some((x) => x === i || x === i - 1)).map(([a, p]) => [a, p[i] / p[i - 1] - 1]).sort((a, b) => b[1] - a[1]);
  return list.length > 1 ? [list[0], list.at(-1)] : null;
}
export function extremesText(doc, world, i) {
  const e = extremes(doc, i), name = (a) => placeName(world.states.find((s) => s.abbr === a).name);
  return e ? pick(`Large states since ${doc.years[i - 1]}: most ${name(e[0][0])} ${sign(e[0][1])}, least ${name(e[1][0])} ${sign(e[1][1])}.`,
    `${doc.years[i - 1]} से बड़े राज्यों में: सबसे ज़्यादा ${name(e[0][0])} ${sign(e[0][1])}, सबसे कम ${name(e[1][0])} ${sign(e[1][1])}।`) : "";
}
