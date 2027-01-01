// web/js/ext/trueSize/model.js on the real true_size.json, run by tests/test_true_size.py.
import { readFileSync } from "node:fs";
import { alike, areaText, noteOf, pairOf, readShapes, roundKm, scaleFor, sentence } from "../../web/js/ext/trueSize/model.js";

const shapes = readShapes(JSON.parse(readFileSync(new URL("../../web/data/true_size.json", import.meta.url), "utf8")));
const s = (id) => shapes.get(id), say = (a, b) => sentence(s(a), s(b)), ids = (l) => l.map((x) => x.id);
console.log(JSON.stringify({
  say: [say("RJ", "DEU"), say("KL", "CHE"), say("GA", "RJ"), say("NLD", "KL"), say("IND", "USA"), say("CH", "RJ")],
  area: [areaText(s("RJ").km2), areaText(114), areaText(3281232)],
  like: [ids(alike(shapes, s("RJ"))), ids(alike(shapes, s("LD"))), ids(alike(shapes, s("IND")))],
  pairs: [null, "KL", "rj-deu", "XX-YYY", "RJ-RJ", "DEU-RJ", "CH"].map((t) => ids(pairOf(shapes, t)).join("-")),
  km: [roundKm(930), roundKm(1), roundKm(0.34), roundKm(49)],
  notes: [noteOf(s("RJ")), noteOf(s("USA")), Boolean(noteOf(s("LD")))],
  // one scale for both: the larger one fills the box, and no shape is out of it
  fits: [...shapes.values()].every((x) => { const k = scaleFor(s("GA"), x, 300, 200); return (x.box[2] - x.box[0]) * k <= 300.001 && (x.box[3] - x.box[1]) * k <= 200.001; }),
}));
