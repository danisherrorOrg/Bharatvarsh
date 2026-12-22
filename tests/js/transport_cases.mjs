// Prints what ext/transport/model.js makes of a tiny transport.json, for tests/test_transport_js.py.
import { createTransport } from "../../web/js/ext/transport/model.js";

// unit 1 km: three stations (a famous one, a small one beside it, one far off), a metro with one line, two harbours.
const m = createTransport({
  unit: 1,
  station_columns: ["id", "name", "code", "sitelinks", "state", "x", "y"],
  stations: [["Q1", "Big Junction", "BJ", 20, "MP", 100, 100], ["Q2", "Halt", "HT", 1, "MP", 102, 100],
             ["Q3", "Far Town", "FT", 4, "MP", 400, 400]],
  metros: [{ name: "Town Metro", state: "MP", x: 50, y: 50, length_km: 20, stations: [["A", 40, 50], ["B", 60, 50]],
             lines: [{ name: "Red Line", ref: "1", kind: "subway", colour: "red", length_km: 20, parts: [[40, 50, 20, 0]] }] }],
  harbours: [{ id: "w1", name: "Big Port", kind: "port", x: 500, y: 500, state: "MP" },
             { id: "w2", name: "Fish Harbour", kind: "fishing", x: 600, y: 600, state: "MP" }],
});
const ids = (list) => list.map((x) => x.id);
const R = 16, size = 10;
console.log(JSON.stringify({
  stationsFar: ids(m.stationsAt(4, R, size)),
  stationsMid: ids(m.stationsAt(12, R, size)),
  stationsClose: ids(m.stationsAt(400, R, size)),
  harboursFar: ids(m.harboursAt(7, R, size)),
  harboursClose: ids(m.harboursAt(10, R, size)),
  lineNear: m.lineNear(50, 50.5, 2)?.name ?? null,
  lineFar: m.lineNear(50, 60, 2)?.name ?? null,
  metroOfStation: m.metros[0].stations[0].metro.name,
  bbox: m.metros[0].bbox,
}));
