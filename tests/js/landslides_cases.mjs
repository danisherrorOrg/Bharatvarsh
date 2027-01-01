// Prints what the page makes of data/landslides.json, for tests/test_landslides.py.
import { readFileSync } from "node:fs";
import { endsOf, indiaOf, placesOf } from "../../web/js/app/lensTable.js";
import { DISTRICT_LENS } from "../../web/js/ext/advisors/core/provenance.js";
import { WORDS } from "../../web/js/ext/explore/twoWords.js";
import { withFloodColumn, withFloodLens } from "../../web/js/floods.js";
import { addTexts, toHindi } from "../../web/js/i18n/index.js";
import { MORE_LENSES_HI } from "../../web/js/i18n/moreLenses.hi.js";
import { NOTES_HI, SOURCES_HI } from "../../web/js/i18n/notes.hi.js";
import { UI_HI } from "../../web/js/i18n/ui.hi.js";
import { hasIcon } from "../../web/js/icons.js";
import { formatLensValue } from "../../web/js/ui/lenses.js";

const load = (n) => JSON.parse(readFileSync(new URL(`../../web/data/${n}.json`, import.meta.url)));
const doc = load("landslides"), floods = load("floods"), { lens, field } = doc, source = load("sources").find((s) => s.id === lens.source);
const c = withFloodColumn(withFloodColumn(load("counties"), doc), floods);
const ranked = [5, 1, 147, 30, 2, 146].map((value) => ({ value, ends: true }));
for (const t of [NOTES_HI, SOURCES_HI, UI_HI, MORE_LENSES_HI]) addTexts(t);
console.log(JSON.stringify({
  last: withFloodLens(withFloodLens(load("lenses").lenses, doc), floods).map((l) => l.id).slice(-4),
  columns: c.columns.length === new Set(c.columns).size && c.rows.every((r) => r.length === c.columns.length) && DISTRICT_LENS[field.key] === lens.id,
  top: endsOf(lens, ranked, String, 1).high.rows[0].value, place: placesOf(ranked, lens).get(1), india: indiaOf(lens, ranked, { districts: [] }),
  words: !!WORDS[lens.id], icon: hasIcon(lens.icon), says: formatLensValue(lens, 1),
  noHindi: [lens.name, lens.unit, lens.note, lens.description, field.label, field.description, source.title, source.publisher, source.description, source.vintage].filter((t) => !toHindi(t)),
}));
