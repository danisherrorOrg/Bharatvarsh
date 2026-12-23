// The lists of the state and the district card (web/js/ui/placesHere.js): run by tests/test_places_here.py.
import { landAndPeople, placesHtml, riversIn, toVisit } from "../../web/js/ui/placesHere.js";
const e = (kind, name, weight, state = "Assam") => ({ kind, name, weight, state, id: name });
const entries = [e("temple", "Small Temple", 0.2), e("world_heritage", "The Old Fort, Town", 0.95), e("fort", "Old Fort", 0.6), e("temple", "Far Temple", 0.9, "Bihar"),
  e("station", "Little", 0.1), e("station", "Big", 0.8), e("pass", "Low La", 0.3), e("ramsar", "Beel", 0.1), e("national_park", "Park", 0.5)];
const regions = [{ id: "bodo", name: "Bodo", sub: "A people · Assam and Meghalaya" }, { id: "naga", name: "Naga", sub: "A group of peoples · Nagaland, Manipur and Assam" },
  { id: "h", name: "Hill", sub: "Hill station · Assam" }, { id: "b", name: "Sand", sub: "Beach · Andaman and Nicobar Islands", beach: true }, { id: "v", name: "Vale", sub: "Valley · Assam" }];
const names = (groups) => groups.map((g) => [g.group, g.total, g.items.map((x) => x.name)]);
// Hexes 10 km wide in a row; the river Luni in two pieces, a nameless stream and a short one.
const grid = { cellAt: (x) => Math.floor(x / 10) };
const waters = { unit: 1, rivers: [{ name: "Luni", parts: [[0, 0, 5, 0, 5, 0, 5, 0, 5, 0]] }, { name: "Luni", parts: [[20, 0, 5, 0, 5, 0, 5, 0, 5, 0, 5, 0]] },
  { name: null, parts: [[0, 0, 40, 0]] }, { name: "Nala", parts: [[0, 0, 4, 0]] }] };
console.log(JSON.stringify({ visit: names(toVisit(entries, regions, "Assam")), islands: names(toVisit([], regions, "Andaman and Nicobar Islands")),
  land: names(landAndPeople(entries, regions, "Assam")), famous: names(landAndPeople([e("pass", "High La", 0.9), e("pass", "Rohtang Pass", 0.4), e("pass", "Haldighati", 0)], [], "Assam")),
  hills: names(toVisit([e("town", "Mussoorie", 0.3), e("town", "Plain", 0.9)], regions, "Assam", [e("city", "Shimla", 1)])),
  all: toVisit(Array.from({ length: 11 }, (_, k) => e("temple", `${"ABCDEFGHIJK"[k]} Temple`, k / 20)), [], "Assam").map((g) => [g.items.length, g.all.length, placesHtml([g]).includes("Show all 11")]), rivers: riversIn(waters, grid, [0, 1, 2, 3, 4]), one: riversIn(waters, grid, [2]), none: riversIn(null, grid, [0]) }));
