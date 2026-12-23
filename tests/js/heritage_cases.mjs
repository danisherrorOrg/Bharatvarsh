// Prints what ext/heritage/model.js makes of a tiny heritage.json, for tests/test_heritage_js.py.
import { builtText, createHeritage } from "../../web/js/ext/heritage/model.js";

const m = createHeritage({
  columns: ["id", "name", "kind", "sitelinks", "state", "x", "y", "asi", "whs", "circuits", "listed"],
  kinds: { temple: { label: "Temple", group: "hindu" }, fort: { label: "Fort", group: "heritage" },
    place: { label: "Sacred place", group: "hindu" } },
  circuits: [{ id: "jyotirlinga", name: "The twelve Jyotirlingas", faith: "Hindu", source: "" }],
  sites: [["Q1", "Big Fort", "fort", 40, "RJ", 100, 100, "N-RJ-1", true, [], false],
    ["Q2", "Near Temple", "temple", 8, "RJ", 101, 100, null, false, [], false],
    ["Q3", "Shrine", "temple", 2, "GJ", 300, 300, null, false, ["jyotirlinga"], true],
    ["Q4", "Odd", "stupa", 0, "GJ", 500, 500, "N-GJ-2", false, [], false],
    ["Q5", "Listed Ghat", "place", 1, "UP", 700, 700, null, false, [], true]],
});
const ids = (list) => list.map((s) => s.id);
console.log(JSON.stringify({
  built: [["1631", ["Mughal architecture"], ["Shah Jahan"]], ["c13", [], []], ["c2", [], []], ["1650s", [], ["A", "B", "C"]], null].map(builtText),
  far: ids(m.at(4, 16, 10)), mid: ids(m.at(12, 16, 10)), close: ids(m.at(2000, 16, 10)),
  minRpx: m.sites.map((s) => s.minRpx), circuit: ids(m.at(4, 16, 10, "jyotirlinga")),
  members: ids(m.members("jyotirlinga")), unmapped: m.circuit("jyotirlinga").unmapped, unknownKind: [m.sites[3].label, m.sites[3].group],
  nearest: m.nearest(m.sites, 300.5, 300, 2)?.name ?? null,
}));
