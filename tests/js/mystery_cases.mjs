// The mystery district of the day (ext/explore/mysteryModel.js) over the built web/data, for tests/test_mystery_js.py.
import { readFileSync } from "node:fs";
import * as m from "../../web/js/ext/explore/mysteryModel.js";
import { makeGrid } from "../../web/js/hex.js";

const read = (f) => JSON.parse(readFileSync(new URL(`../../web/data/${f}.json`, import.meta.url)));
const raw = read("world"), w = { raw, grid: makeGrid(raw.grid) }, file = read("counties");
const rows = file.rows.map((r) => Object.fromEntries(file.columns.map((c, i) => [c, r[i]])));
const files = Object.fromEntries(["wonders", "heritage", "nature", "mountains", "towns"].map((f) => [f, read(f)]));
const cells = m.cellsOfAll(w), names = raw.counties.map((c) => c.name), at = (n, s) => raw.counties.findIndex((c) => c.name === n && (!s || c.state === s));
const days = (n, from = "2027-01-01") => Array.from({ length: n }, (_, i) => new Date(Date.parse(from) + i * 864e5).toISOString().slice(0, 10));
const pool = cells.filter((c, k) => c.length >= 3 && !/no district data/.test(names[k])).length;
const first = days(pool).map((d) => m.districtOf(w, d, cells)), all = m.guessable(w, rows);

const bad = [];
for (const k of new Set(first)) {
  const clues = m.cluesFor(w, cells, rows, files, k);
  if (clues.length !== m.TRIES - 1) bad.push(`${names[k]}: ${clues.length} clues`);
  for (const c of clues.slice(0, 4)) if (!c.text || /NaN|undefined|null/.test(c.text) || c.text.toLowerCase().includes(names[k].toLowerCase())) bad.push(`${names[k]}: ${c.text}`);
}
const jaipur = at("Jaipur"), judge = (n, s) => m.judgeGuess(w, cells, rows, at(n, s), jaipur), far = judge("Kollam"), near = judge("Ajmer"), hit = judge("Jaipur");
const text = m.shareText([far, near, hit], "2027-01-02", "https://x/#mystery=today");
process.stdout.write(JSON.stringify({
  pool, different: new Set(first).size, same: m.districtOf(w, "2027-03-04") === m.districtOf(w, "2027-03-04", cells), later: [m.districtOf(w, days(1, "2031-05-06")[0], cells), m.districtOf(w, "2026-12-31", cells)].every((k) => k >= 0), bad,
  far: [far.ok, far.km > 1900 && far.km < 2200, Math.sin(far.angle) < -0.9], near: near.km, hit: [hit.ok, hit.km], text,
  lost: m.shareText([far], "2027-01-01", "u").split("\n")[0], tiny: all.filter((d) => !Number.isFinite(m.judgeGuess(w, cells, rows, d.k, jaipur).km)).map((d) => d.name), guessable: all.length,
  find: Object.fromEntries(["jaipr", "pune", "bilaspur", "allahabad", "jaipur", "zzzz", ""].map((q) => [q, m.findDistricts(all, q).map((d) => `${d.name}, ${d.state}`)])),
  tells: [["Jaisalmer Fort", "Jaisalmer"], ["Jaislmer Fort", "Jaisalmer"], ["Ajanta Caves", "Aurangabad"], ["Darjeeling Himalayan Railway", "Darjiling"]].map(([a, b]) => m.tells(a, b)),
  kept: ["broken", '{"day":"2027-01-01","codes":["a"]}', '{"day":"2027-01-02","codes":["a",1],"gaveUp":true}'].map((t) => m.readDay(t, "2027-01-02")),
}));
