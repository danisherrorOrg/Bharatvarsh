// India among the countries, over the built web/data. Prints JSON for tests/test_india_world.py.
import { readFileSync } from "node:fs";

if (process.argv[2] === "hi") globalThis.location = { search: "?lang=hi" };
const { headlines, measures, textOf } = await import("../../web/js/ext/explore/indiaWorldModel.js");
const file = JSON.parse(readFileSync(new URL("../../web/data/india_world.json", import.meta.url)));
const all = measures(file), { top, low } = headlines(all);
// Three countries, two of them equal, one without a figure.
const small = measures({ countries: [["IN", "India"], ["LK", "x"], ["NP", "x"], ["JG", "Channel Islands"]], measures: [{ key: "gdp", unit: "usd", kind: "total", year: 2020, world: 100, values: [20, 50, 20, null] }] })[0];
console.log(JSON.stringify({
  all: all.map((m) => ({ key: m.key, name: m.name, about: m.about, n: m.india.n, of: m.list.length, none: m.none.length, india: textOf(m, m.india.value), last: textOf(m, m.list.at(-1).value), share: m.share, sorted: m.list.every((x, i) => !i || x.value <= m.list[i - 1].value) })),
  countries: [...all[0].list.map((x) => x.row.name), ...all[0].none.map((r) => r.name)], top: top.map((m) => m.key), low: low.map((m) => m.key),
  small: { places: small.list.map((x) => [x.row.key, x.n, x.tied]), mean: small.mean, share: small.share, none: small.none.map((r) => r.key) },
}));
