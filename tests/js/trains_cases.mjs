// The sums of "Trains through a day" (web/js/ext/moving/model.js) on made-up trains and on the built file, for tests/test_trains_js.py.
import { readFileSync } from "node:fs";
import { clockText, countByTime, findTrains, haltsOf, KINDS, KNOWN, lengthText, nowInIndia, onTheWay, placeAt, readClock, readTrains } from "../../web/js/ext/moving/model.js";

const made = readTrains({ lines: [0, 1], stations: [["A", "Alpha", 0, 0, null], ["B", "Beta", 100, 0, null], ["C", "Gamma Junction", 100, 50, "Q3"]], trains: [
  ["101", "Night Mail", 2, 150, 1400, [0, 1, 1], [0, 100, 50], [0, 10, 0]], // leaves at 23:20, stands ten minutes at Beta
  ["102", "Long One", 0, null, 60, [2, -2], [0, 3000], [0, 0]], // two days and two hours
] });
const at = (m) => { const out = []; onTheWay(made.trains, m, (tr, t) => out.push([tr.no, t])); return out; };
const [night] = made.trains, place = (t) => { const p = placeAt(night, made.stations, t); return [p.x, p.y, p.i, p.halt]; };
const real = readTrains(JSON.parse(readFileSync(new URL("../../web/data/trains.json", import.meta.url)))), by = new Map(real.trains.map((t) => [t.no, t]));
const day = countByTime(real.trains, KINDS.length, 60).map((n) => n.reduce((a, b) => a + b));
const ends = (no) => { const t = by.get(no); return [real.stations[t.at[0]].name, real.stations[t.at.at(-1)].name, t.length, t.km]; };
console.log(JSON.stringify({
  places: [0, 50, 105, 110, 135, 160, 500].map(place), at: { 1410: at(1410), 5: at(5), 70: at(70), 1399: at(1399) },
  clock: [clockText(510.9), clockText(1445), readClock("08:30"), readClock("24:00"), readClock("12301"), nowInIndia(Date.UTC(2027, 0, 1, 20, 0))],
  words: [lengthText(1020), lengthText(45), lengthText(75, 1)], halts: haltsOf(night, made.stations).map((h) => h.station.code),
  found: [findTrains(made, "night").map((t) => t.no), findTrains(made, "10").map((t) => t.no), findTrains(made, "gamma alp").map((t) => t.no), findTrains(made, "गामा", (s) => (s.code === "C" ? "गामा" : "")).length, findTrains(made, " ").length],
  known: KNOWN.filter(([no]) => !by.has(no)).map(([no]) => no), kinds: KINDS.map((k) => k.id), day: [Math.min(...day), Math.max(...day)],
  longest: real.trains.reduce((a, b) => (b.km > a.km ? b : a)).no, rajdhani: ends("12301"), vivek: ends("15905"), jodhpur: findTrains(real, "jodhpur", undefined, 999).length,
}));
