// The "My district" poster's words and outlines, and the QR code, for tests/test_picture_js.py.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { entriesFrom } from "../../web/js/app/searchIndex.js";
import { bestRanks, districtUrl, posterFact, rankText, ringsOf, shapesOf } from "../../web/js/ext/picture/posterModel.js";
import { qrCode } from "../../web/js/ext/picture/qr.js";
const read = (f) => JSON.parse(readFileSync(new URL(`../../web/data/${f}.json`, import.meta.url)));
const raw = read("world"), file = read("counties"), outlines = read("outlines"), facts = read("place_facts").facts, cities = read("cities");
const rows = file.rows.map((r) => Object.fromEntries(file.columns.map((c, j) => [c, r[j]]))), names = new Map(raw.states.map((s) => [s.abbr, s.name]));
const entries = entriesFrom(read("search"), { stateName: (a) => names.get(a) || a, districtName: (k) => raw.counties[k]?.name || "" });
const closed = (r) => r[0].join() === r.at(-1).join();
const districts = rows.map((d, k) => {
  const s = shapesOf({ raw }, outlines, k), ranks = bestRanks(d, rows, file.fields), b = s.districtBox;
  return { name: d.name, state: d.state, counted: d.method != null, rings: s.district.length, closed: s.district.every(closed), inside: b[0] >= s.box[0] && b[1] >= s.box[1] && b[2] <= s.box[2] && b[3] <= s.box[3],
    ranks: ranks.map((r) => ({ key: r.key, n: r.n, of: r.of, india: r.india, approx: r.approx, text: rankText(r, names.get(d.state)) })), url: districtUrl("bharatvarsh-seven.vercel.app", raw.counties[k]).length };
});
const factOf = (name, state) => { const d = rows.find((r) => r.name === name && r.state === state); return posterFact(d, { entries, facts, city: cities.find((c) => c.id === d.city) || null, state: names.get(state) }); };
const sha = (text, mask) => createHash("sha256").update(qrCode(text, mask).map((r) => r.join("")).join("\n")).digest("hex").slice(0, 16);
const india = shapesOf({ raw }, outlines, 0);
let tooLong = false;
try { qrCode("x".repeat(214)); } catch { tooLong = true; }
const square = [[0, 0], [1, 0], [1, 1], [0, 1]];
console.log(JSON.stringify({
  districts, india: { closed: india.india.every(closed), rings: india.india.length, box: india.box },
  facts: { jodhpur: factOf("Jodhpur", "RJ"), sheohar: factOf("Sheohar", "BR") },
  joined: ringsOf([[square[0], square[1]], [square[2], square[1]], [square[2], square[3], square[0]]]),
  qr: JSON.parse(process.argv[2]).map(([text, mask]) => [qrCode(text, mask).length, sha(text, mask)]),
  free: qrCode("https://bharatvarsh-seven.vercel.app/").length, tooLong,
}));
