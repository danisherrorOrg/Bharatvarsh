// Run by tests/test_cricket_js.py.
import { readFileSync } from "node:fs";
import { makeGrid } from "../../web/js/hex.js";
import { readGrounds } from "../../web/js/ext/cricket/index.js";

const w = JSON.parse(readFileSync(new URL("../../web/data/world.json", import.meta.url)));
const grid = makeGrid(w.grid);
console.log(JSON.stringify(readGrounds(w.projection).map((g) => [g.id, g.name, g.other, g.seats, g.first, w.states[w.owner[grid.cellAt(g.x, g.y)]]?.abbr ?? null])));
