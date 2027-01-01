// web/js/ext/gondwana on the real gondwana.json, run by tests/test_gondwana.py.
import { readFileSync } from "node:fs";
import { ageOf, ball, both, eye, indiaAt, lonLat, northward, readDrift, stepAt, turnAt, turned } from "../../web/js/ext/gondwana/model.js";
import { ageText, latText, NAMES, STEPS } from "../../web/js/ext/gondwana/story.js";

const d = readDrift(JSON.parse(readFileSync(new URL("../../web/data/gondwana.json", import.meta.url), "utf8")));
const named = (id) => d.names.find((n) => n.id === id), at = (id, age) => { const n = named(id); return turned(turnAt(d, n.plate, age), n.at); };
const km = (a, b) => 6371 * Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
const india = (age) => ball(...indiaAt(d, age));
console.log(JSON.stringify({
  india: Object.fromEntries([300, 150, 66, 50, 0, 2.5].map((a) => [a, indiaAt(d, a)])),
  fast: northward(d, 70, 50), now: northward(d, 10, 0),
  apart: Object.fromEntries(["madagascar", "antarctica", "africa", "asia"].map((id) => [id, [150, 80, 50, 0].map((a) => Math.round(km(india(a), at(id, a))))])),
  names: d.names.map((n) => [n.id, n.id in NAMES, Boolean(n.plate)]),
  facing: turned(eye(78, 22), ball(78, 22)), joined: turned(both(eye(10, 20), turnAt(d, d.home, 66)), ball(78, 22)), apartEye: turned(eye(10, 20), turned(turnAt(d, d.home, 66), ball(78, 22))),
  back: lonLat(ball(-120, -40)),
  steps: STEPS.map((s) => s.age), whole: STEPS.every((s) => [s.t, s.text].every((p) => p.length === 2 && /[\u0900-\u097f]/.test(p[1]) && !/[\u0900-\u097f]/.test(p[0])) && s.src.length && s.src.every((u) => /^https:\/\/\S+$/.test(u))),
  told: [300, 290, 66.005, 65, 50, 1, 0].map((a) => stepAt(STEPS, a)), ages: ["66", "0", "301", "x", "", null].map((t) => ageOf(t, 300)),
  says: [ageText(300)[0], ageText(66)[1], ageText(0)[0], latText(-24.4)[0], latText(0.2)[0], latText(22)[1]],
  speed: [STEPS.find((s) => s.age === 50).text[0].match(/about (\d+) cm/)[1], STEPS.at(-1).text[0].match(/about (\d+) cm/)[1]].map(Number),
}));
