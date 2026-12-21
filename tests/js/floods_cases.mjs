// Prints what web/js/floods.js makes of the built data, for tests/test_floods_js.py.
import { readFileSync } from "node:fs";
import { withFloodColumn, withFloodLens } from "../../web/js/floods.js";

const load = (n) => JSON.parse(readFileSync(new URL(`../../web/data/${n}.json`, import.meta.url)));
const counties = load("counties"), lenses = load("lenses").lenses, floods = load("floods");
const c = withFloodColumn(counties, floods);
const at = c.columns.indexOf("flood_severity");
console.log(JSON.stringify({
  columns: c.columns, fieldKeys: c.fields.map((f) => f.key), rowLengths: [...new Set(c.rows.map((r) => r.length))],
  column: c.rows.map((r) => r[at]), values: floods.values,
  rest: JSON.stringify(c.rows.map((r) => r.filter((_, i) => i !== at))) === JSON.stringify(counties.rows),
  lensIds: withFloodLens(lenses, floods).map((l) => l.id),
  without: withFloodColumn(counties, null) === counties && withFloodLens(lenses, null) === lenses,
  twice: withFloodColumn(c, floods) === c,
}));
