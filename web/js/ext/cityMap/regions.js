// The colours and the life of the city maps that styles.js does not have: by the part of India a city lies in, by what its own
// ground is like (hills, a broad water), and by its name, so that two neighbours do not look the same.
import { STYLES } from "./styles.js";

const TILES = ["#c5694a", "#b95c40", "#cf7a56"];
const REGIONS = {
  desert: { base: "jaisalmer", states: "RJ", walls: [["#e3b98a", "#d9a873", "#cf9660", "#e8c9a0", "#c98a5c"], ["#efd9b4", "#e6c493", "#f4e6c8", "#d9b07c", "#e9cfa6"], ["#e8a78c", "#dd927a", "#f0bfa4", "#e6b48c", "#f1d9ba"]], trees: 700 },
  west: { base: "agra", states: "GJ DN DD DNHDD", walls: [["#f3e2bd", "#ecd09a", "#f7eed8", "#e3b98c", "#dfe3d0"], ["#f0d2a4", "#e6b98a", "#f6e6c8", "#cfdcd6", "#eac3a4"]] },
  punjab: { base: "amritsar", states: "PB HR CH", walls: [["#cf7f5a", "#dc9670", "#e7b98f", "#c46f4b", "#e9cda4"], ["#f1e2c4", "#e9c9a0", "#d9997a", "#f6eedc", "#e3b088"]] },
  ganga: { base: "lucknow", states: "UP BR DL", walls: [["#efdcae", "#e6c48e", "#f4e8c8", "#dcae7c", "#e9cfa6"], ["#e6ae74", "#efc38f", "#d99468", "#f0d2a4", "#e2a184"], ["#e9bfa6", "#f3e0c6", "#d9a58c", "#efd0b4", "#e6d8c4"], ["#f1d8a0", "#d8dcc4", "#f6ecd0", "#e8b98c", "#cfd9d6"]] },
  hills: { base: "kochi", states: "HP UK JK LA SK", dry: true, walls: [["#d9694a", "#e9dcc4", "#c9d9e2", "#f3ead4", "#b9d0c4"], ["#f3ead4", "#e6c9a8", "#cfe0d6", "#f0d9b8", "#d9b9a4"]], tiles: ["#4f8a6a", "#b84f34", "#5d7f9a", "#a94a32"], tiled: 0.8, leaves: ["#4f7f52", "#5d8d57", "#467548", "#6f9a5a"], kinds: ["cypress", "cypress", "tree"], trees: 2100 },
  bengal: { base: "kolkata", states: "WB TR", tram: false, walls: [["#e9bf8c", "#dd9f7c", "#f2dca6", "#cfd9c2", "#f0c9a6"], ["#f1e2c4", "#e3b08c", "#d8dfc8", "#efcfa0", "#c9d6d8"]] },
  east: { base: "madurai", states: "OD JH CG", kites: 6, elephant: false, walls: [["#f0d9ac", "#e6b98c", "#f6ead0", "#d9c9a4", "#e2a684"], ["#e3c79c", "#f1dfc0", "#cfdccb", "#e9b592", "#d8b48c"]], tiled: 0.25, tiles: TILES },
  northeast: { base: "kochi", states: "AS AR MN ML MZ NL", dry: true, walls: [["#f3ead4", "#e6d9bc", "#cfe0d6", "#f0d0a8", "#d9e0e4"], ["#efe2c4", "#d8c9a4", "#e3b99a", "#c9dccb", "#f6efdf"]], tiled: 0.7, tiles: ["#a3543f", "#7f9a8c", "#b96a4c", "#8c9aa8"], kinds: ["tree", "tree", "palm"], trees: 1700 },
  centre: { base: "agra", states: "MP", walls: [["#e9cba0", "#dcae80", "#f3e3c4", "#cf9a70", "#e6d6bc"], ["#d9e0d0", "#f1ddb0", "#e6b994", "#f4ead2", "#cfb594"]], tiled: 0.2, tiles: TILES },
  deccan: { base: "hyderabad", states: "MH TS TG", walls: [["#e9d6ae", "#dfc392", "#f0e3c6", "#d6b27e", "#c9cfb4"], ["#e6bfa0", "#f3e6cc", "#d9a98a", "#bcd0cb", "#efd6a8"], ["#f0d9ac", "#dcc9a4", "#e9b48c", "#f6ecd6", "#c9d6cf"]], tiled: 0.15, tiles: TILES },
  south: { base: "madurai", states: "TN AP PY", elephant: false, walls: [["#f0d59a", "#e9b98a", "#f4e4c1", "#cfe0cf", "#f1c3b0"], ["#f3dcb4", "#c9d9e2", "#f0c99a", "#e6e2c4", "#e3b0a0"], ["#f7e6b8", "#dcd0a8", "#f0b99a", "#d8e3d8", "#efd3c4"]] },
  mysore: { base: "mysuru", states: "KA", elephant: false, walls: [["#f4e4bd", "#efcf9c", "#f8f0dc", "#e9b996", "#dfe3c8"], ["#e9d9bc", "#f0c9a0", "#d3dcc8", "#f6e8c8", "#dba98a"]] },
  coast: { base: "kochi", states: "KL GA AN LD", walls: [["#f8f1e0", "#f3dcaa", "#f0c9a0", "#e9e4d2", "#cfe0d6"], ["#fbf4e4", "#e6d2a8", "#f3c9b4", "#d6e3dc", "#f0e0b8"]] },
};
const HOMES = { jaisalmer: 2600, agra: 5200, amritsar: 3900, lucknow: 5800, kochi: 4700, kolkata: 5200, madurai: 5400, hyderabad: 4300, mysuru: 6600 }; // how wide the picture of each base is
const mixed = (h) => { let v = h >>> 0; v = Math.imul(v ^ (v >>> 15), 0x2c1b3c6d); v = Math.imul(v ^ (v >>> 12), 0x297a2d39); return (v ^ (v >>> 15)) >>> 0; };
const turned = (list, by) => list.map((_, i) => list[(i + by) % list.length]);

export function regionOf(state) {
  return Object.keys(REGIONS).find((r) => REGIONS[r].states.split(" ").includes(state)) || "centre";
}
function areaOf(rings) { // the outline without its holes
  return rings.reduce((sum, r) => { let a = 0; for (let i = 0; i < r.length; i += 2) { const n = (i + 2) % r.length; a += r[i] * r[n + 1] - r[n] * r[i + 1]; } return sum ? sum - Math.abs(a / 2) : Math.abs(a / 2); }, 0);
}

/** The style of a city: its own, or one made from its region. data: its file. */
export function styleOf(data) {
  if (STYLES[data.id]) return STYLES[data.id];
  const heights = data.heights.flat(), low = Math.min(...heights), rise = Math.max(...heights) - low;
  let name = regionOf(data.state);
  if (low > 1300) name = "hills"; // Darjiling and Udhagamandalam are hill towns, too
  const r = REGIONS[name], base = STYLES[r.base], n = mixed([...data.id].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) | 0, 11));
  const size = data.w / HOMES[r.base], walls = r.walls[n % r.walls.length], tiled = r.tiled ?? base.old.tiled ?? 0, tiles = r.tiles || base.old.tiles || TILES;
  const wet = data.water.reduce((s, a) => s + areaOf(a), 0) / (data.w * data.h), river = data.water.length + data.streams.length > 0;
  const life = {};
  for (const [who, [many, large, where, gap]] of Object.entries(base.life)) {
    if (who === "ship" && (r.dry || wet < 0.12) || who === "sail" && wet < 0.05 || who === "tram" || who === "elephant" && r.elephant === false || where === "water" && !river) continue;
    if (who === "camel" && data.lon > 77) continue;
    life[who === "taxi" || who === "cab" ? "auto" : who] = [Math.max(1, Math.round(many * (0.75 + ((n >>> 6) % 5) * 0.1))), Math.round(large * size), where, Math.round(gap * size)];
  }
  return {
    ...base, zones: null, ghats: null, wall: base.wall || "#c98f5d",
    lift: Math.min(base.lift, (0.3 * data.h) / Math.max(1, rise)), // a hill town would else climb out of its picture
    old: { walls: turned(walls, (n >>> 9) % walls.length), roof: 0.3 + ((n >>> 12) % 3) * 0.03, tiled, tiles },
    new: { ...base.new, tiled: tiled * 0.8, tiles },
    trees: Math.round((r.trees ?? base.trees) * (0.8 + ((n >>> 15) % 5) * 0.1)), treeSize: base.treeSize * size * (0.94 + ((n >>> 18) % 4) * 0.05), treeKinds: r.kinds || base.treeKinds, leaves: r.leaves || base.leaves,
    life, kites: Math.min(r.kites ?? base.kites, 14), far: rise > 90 || name === "hills" ? [[(n % 7) + 2, "#a9bd98", 0.03], [(n % 5) + 5, "#b9c6a0", 0.015]] : [[(n % 9) + 2, base.far[0][1], 0.008]],
  };
}
