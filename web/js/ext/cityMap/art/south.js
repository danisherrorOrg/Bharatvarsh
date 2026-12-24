// Landmarks of Hyderabad, Madurai and Kochi.
import { shade, DARK } from "./kit.js";

const WHITE = "#f8f2e4", CREAM = "#f1ddb4", GRANITE = "#d9c39c", TILE = "#c05c3c";
const people = (k, list, y, h = 7.5) => list.forEach(([x, c], i) => k.person(x, y + (i % 2) * 1.4, h, c));
const minars = (k, xs, y, w, h, fill) => xs.forEach((x) => k.minaret(x, y, w, h, fill, { rings: 3, dome: fill }));

export const SOUTH = {
  // ---- Hyderabad ----
  charminar(k) {
    const S = "#e6cd9b", D = "#8a6d45";
    k.oval(0, 5, 47, 10, "#efe0bd"); for (const x of [-15, 15]) k.minaret(x, -5, 7.5, 62, shade(S, -0.1), { rings: 4, dome: S, taper: 0.15 });
    k.box(-24, 2, 48, 36, S, 5); k.arch(0, 2, 24, 28, CREAM); k.arch(0, 2, 20, 25, D); k.stroke([-24, -29, 24, -29], D, 1.4); k.arcade(-22, -29.5, 44, 5.6, 11, D, "point"); k.merlons(-23, -39, 46, S, 3);
    k.box(-18, -39, 36, 7, S, 2); k.arcade(-17, -39, 34, 5.4, 9, D, "point"); k.dome(0, -47, 4, S, "onion", { top: 2 });
    for (const x of [-24, 24]) k.minaret(x, 4, 8.6, 70, S, { rings: 4, dome: S, taper: 0.15 }); k.clock(0, -25.6, 2.4);
    people(k, [[-38, "#4f7ec0"], [-33, "#f6ead0"], [34, "#3f8f6a"], [39, "#e4574c"]], 9); k.auto(-14, 12, 11); k.auto(17, 13, 11, "#5f9a54");
  },
  meccamasjid(k) {
    const S = "#dcc9a5"; k.poly([-50, 13, 50, 13, 44, 0, -44, 0], "#efe4cc"); k.box(-38, 0, 76, 25, S, 7); for (const x of [-30, -15, 0, 15, 30]) k.arch(x, 0, x ? 10.6 : 12, x ? 18 : 20.5, "#7a6245"); k.rect(-39, -23, 78, 2, WHITE); k.merlons(-38, -25, 76, S, 4);
    for (const x of [-38, 38]) { k.tower(x, 1, 10, 34, S, { taper: 0.08 }); k.arcade(x - 5, -33, 10, 6, 3, "#7a6245"); k.dome(x, -40, 5.8, S, "onion"); } k.oval(-18, 8, 13, 2.6, "#79b7c9"); people(k, [[6, "#f6efe0"], [13, "#f6efe0"], [21, "#4f7ec0"], [28, "#f6efe0"]], 9, 7); for (const [x, y] of [[-26, 5], [0, 5.5], [34, 11]]) k.bird(x, y, 2.4);
  },
  bazaar(k) {
    const cloth = ["#e4574c", "#f2b134", "#3fa7a0", "#e889a8", "#4f7ec0", "#6fae5a"];
    for (const [y, o] of [[-8, 0], [8, 3]]) for (let i = 0; i < 5; i++) { const x = -44 + i * 18, c = cloth[(i + o) % 6]; k.box(x, y, 16, 17 + (i % 2) * 4, ["#ecd3a8", "#e4bd94", "#d8d2b8"][(i + o) % 3], 3); k.windows(x + 1, y - 10, 14, 7 + (i % 2) * 3, 3, 1); k.rect(x + 1.5, y, 13, 7, DARK, false); for (let j = 0; j < 5; j++) k.oval(x + 3 + j * 2.5, y - 2.5, 1, 1.6, cloth[(i + j) % 6], false); k.poly([x - 0.5, y - 5, x + 16.5, y - 5, x + 15, y - 10, x + 1, y - 10], c); for (const s of [4, 8.6, 13]) k.stroke([x + s - 0.5, y - 5, x + s, y - 10], "#fbf1da", 1.6); }
    people(k, [[-36, "#d8433b"], [-28, "#222f4f"], [-12, "#f2b134"], [4, "#6fae5a"], [18, "#e889a8"], [32, "#f6ead0"]], 14, 8);
  },
  kaman(k) {
    const S = "#e2c795"; for (const [x, y] of [[0, -14], [-26, -2], [26, -2], [0, 12]]) { k.box(x - 14, y, 28, 25, S, 3); k.arch(x, y, 15, 20, CREAM); k.arch(x, y, 12, 17.5, "#6e573a"); k.merlons(x - 14, y - 25, 28, S, 3.6); for (const s of [-1, 1]) k.minaret(x + s * 14, y, 3.4, 25, S, { rings: 1, dome: S }); }
  },
  chowmahalla(k) {
    const W = "#fbf3e0", G = "#dcb877"; k.poly([-50, 14, 50, 14, 44, -2, -44, -2], "#c3cc8d"); k.poly([-20, 13, 20, 13, 16, 4, -16, 4], "#79b7c9"); k.stroke([0, 9, 0, 1], "#ffffff", 2.4); for (const x of [-10, 10]) k.stroke([x, 9, x, 3], "#ffffff", 2);
    k.box(-44, 1, 88, 17, W, 5); k.arcade(-43, 1, 28, 12, 5, "#a88c60", "cusp"); k.arcade(15, 1, 28, 12, 5, "#a88c60", "cusp"); k.rect(-45, -15, 90, 2, G); k.box(-15, 2, 30, 24, W, 3); k.arcade(-14, 2, 28, 18, 3, "#a88c60", "cusp"); k.rect(-16, -21, 32, 2, G); k.merlons(-15, -23, 30, W, 3.4); for (const x of [-15, 15]) k.minaret(x, 2, 4, 32, W, { rings: 2, dome: W }); for (const x of [-44, -30, 30, 44]) k.minaret(x, 1, 3.4, 23, W, { rings: 1, dome: W }); for (const x of [-34, 34]) k.palm(x, 9, 20);
  },
  whitemansion(k) {
    k.box(-42, 0, 84, 19, WHITE, 6); k.arcade(-41, 0, 28, 8, 6, "#a08a6a", "round"); k.arcade(13, 0, 28, 8, 6, "#a08a6a", "round"); k.windows(-41, -9, 28, 9, 6, 1, "#a08a6a", "round"); k.windows(13, -9, 28, 9, 6, 1, "#a08a6a", "round"); k.rect(-43, -9, 86, 1.2, CREAM); k.rect(-43, -18, 86, 2, CREAM); k.box(-12, 1, 24, 19, "#fffaf0", 2); k.columns(-10, 1, 20, 17, 5, "#fffaf0"); k.pediment(0, -18, 28, 8, "#fffaf0"); for (const x of [-37, 37]) k.dome(x, -23, 4.6, CREAM, "round"); for (const x of [-34, 34]) k.palm(x, 9, 24); for (const x of [-22, 22]) k.tree(x, 8, 5);
  },
  museumwhite(k) {
    k.box(-46, 0, 92, 18, "#f3ead6", 6); k.windows(-45, 0, 90, 17, 18, 2, "#8c8474", "round"); k.rect(-47, -17, 94, 2, "#ffffff"); k.box(-15, 1, 30, 25, "#faf4e6", 3); k.arcade(-14, 1, 28, 19, 5, "#8c8474", "round"); k.rect(-17, -23, 34, 2.2, "#ffffff"); k.dome(0, -27, 9, "#f3ead6", "round"); for (const x of [-42, 42]) k.dome(x, -22, 5.6, "#f3ead6", "round"); people(k, [[-20, "#4f7ec0"], [-14, "#f2b134"], [15, "#e4574c"], [21, "#6fae5a"]], 8); for (const x of [-34, 34]) k.palm(x, 8, 22);
  },
  highcourt(k) {
    const P = "#d9826a"; k.box(-46, 0, 92, 18, P, 6); k.arcade(-45, 0, 30, 11, 6, "#6d3a30"); k.arcade(15, 0, 30, 11, 6, "#6d3a30"); k.rect(-47, -16, 94, 2.2, WHITE); k.box(-15, 1, 30, 28, shade(P, 0.08), 3); k.arch(0, 1, 17, 24, WHITE); k.arch(0, 1, 13.4, 20.6, "#6d3a30"); k.rect(-16, -26, 32, 2, WHITE); k.dome(0, -31, 11, "#e8eee9", "onion"); for (const x of [-13, 13]) k.chhatri(x, -28, 7, WHITE, "#e8eee9"); for (const x of [-42, -27, 27, 42]) k.chhatri(x, -20, 8.6, WHITE, "#e8eee9"); for (const x of [-34, 34]) k.tree(x, 8, 7);
  },
  osmania(k) {
    const W = "#f4ead2"; k.box(-46, 0, 92, 21, W, 6); for (const x of [-45, 14]) { k.arcade(x, 0, 31, 9, 6, "#8d7a5c"); k.windows(x, -10, 31, 10, 6, 1, "#8d7a5c"); } k.rect(-47, -20, 94, 2, "#ffffff"); k.box(-13, 1, 26, 28, "#faf3e2", 3); k.arch(0, 1, 13, 21, "#8d7a5c"); k.dome(0, -32, 11, W, "onion"); for (const x of [-42, -28, 28, 42]) k.dome(x, -25, 5.6, W, "onion"); for (const x of [-13, 13]) k.minaret(x, 1, 3.4, 30, W, { rings: 1, dome: W }); k.rect(-3, -25, 6, 2, "#d8433b", false); k.rect(-1, -23, 2, 6, "#d8433b", false); for (const x of [-22, 22]) k.palm(x, 8, 20);
  },
  library(k) {
    const S = "#e9d3a4"; k.box(-38, 0, 76, 24, S, 5); k.windows(-37, 0, 22, 23, 4, 2, "#7d6643"); k.windows(15, 0, 22, 23, 4, 2, "#7d6643"); k.rect(-39, -23, 78, 2, WHITE); k.merlons(-38, -25, 76, S, 4); k.box(-14, 1, 28, 33, shade(S, 0.12), 2); k.arch(0, 1, 18, 28, WHITE); k.arch(0, 1, 14, 24, "#7d6643"); k.merlons(-14, -32, 28, S, 4); for (const x of [-14, 14]) k.dome(x, -35, 4, S, "onion");
  },
  residency(k) {
    const W = "#fbf4e4"; k.poly([-48, 14, 48, 14, 42, -2, -42, -2], "#bcc98a"); k.box(-42, 0, 22, 14, W, 4); k.windows(-41, 0, 20, 13, 4, 2, "#a08a6a", "round"); k.box(20, 0, 22, 14, W, 4); k.windows(21, 0, 20, 13, 4, 2, "#a08a6a", "round"); k.box(-22, 0, 44, 25, W, 4); k.rect(-20, -3, 40, 20, "#b9a78a", false); k.steps(-19, 4, 38, 7, 5, "#efe4cc", 3); k.columns(-18, -3, 36, 20, 7, "#fffaf0"); k.rect(-23, -23, 46, 2.4, "#fffaf0"); k.pediment(0, -25.4, 47, 11, "#fffaf0"); for (const x of [-15, 15]) k.cow(x, 9, 7, "#e2c48f"); for (const x of [-34, 34]) k.palm(x, 10, 26);
  },
  mjmarket(k) {
    const S = "#d3bd94"; k.box(-44, 0, 88, 13, S, 7); k.arcade(-43, 0, 34, 10, 7, DARK); k.arcade(9, 0, 34, 10, 7, DARK); k.rect(-45, -12, 90, 1.6, CREAM); for (const x of [-40, 40]) k.dome(x, -20, 6, S, "round"); k.box(-9, 2, 18, 34, shade(S, 0.12), 1); k.arch(0, 2, 10, 15, DARK); k.clock(0, -23, 5); k.rect(-10.6, -31, 21, 2, CREAM); k.dome(0, -35, 8, S, "round"); [["#e4574c", -36], ["#f2b134", -24], ["#6fae5a", 16], ["#e889a8", 28]].forEach(([c, x]) => { k.poly([x, 5, x + 10, 5, x + 8.6, 0.5, x + 1.4, 0.5], c); for (let i = 0; i < 4; i++) k.oval(x + 2 + i * 2, 7, 1.1, 1.1, i % 2 ? "#f2902b" : "#6fae5a"); }); people(k, [[-12, "#4f7ec0"], [12, "#d8433b"]], 10);
  },
  busstand(k) {
    k.box(-46, -4, 92, 14, "#e6dcc4", 8, "#c9d3d0"); k.rect(-45, -4, 90, 8, "#6b6f70", false); k.columns(-44, -4, 88, 8, 9, "#f7ecd2"); k.rect(-47, -13, 94, 3, "#3f7f8f"); for (const [x, y, c] of [[-32, 8, "#c8443c"], [-4, 9, "#3f7f8f"], [25, 8, "#6fae5a"], [-18, 19, "#f0c02c"], [12, 19, "#c8443c"]]) k.bus(x, y, 24, c);
  },
  // ---- Madurai ----
  meenakshi(k) {
    const W = "#d8604a"; // four great gate towers on a square of striped walls, the golden roofs of the shrines and the lily tank
    k.poly([-46, -20, 46, -20, 50, 9, -50, 9], "#ecd9b2"); k.gopuram(-2, -17, 17, 41, { tiers: 8, seed: 4 });
    const wall = (x, y, w) => { k.box(x, y, w, 5.6, "#f2dfbf"); for (let i = 0; i < w / 3; i += 2) k.rect(x + i * 3, y, 1.6, 5.4, W, false); };
    wall(-46, -17, 36); wall(7, -17, 39); k.gopuram(-46, -3, 16, 40, { tiers: 8, seed: 7 }); k.gopuram(46, -3, 16, 40, { tiers: 8, seed: 9 });
    k.box(-29, -2, 24, 8, GRANITE, 5); k.box(4, -4, 28, 9, GRANITE, 5); k.arcade(-28, -2, 22, 6, 6, DARK, "round"); k.arcade(5, -4, 26, 7, 7, DARK, "round"); for (const [x, y] of [[-17, -12], [18, -16]]) { k.box(x - 5, y + 1, 10, 5, GRANITE, 0); k.dome(x, y - 4, 5.4, "#ecb52f", "round"); } k.gopuram(-30, -3, 9, 19, { tiers: 5, seed: 2 }); k.gopuram(33, -4, 9, 20, { tiers: 5, seed: 12 });
    k.poly([-24, 7, 2, 7, 1, 1, -22, 1], "#5f9f8f"); k.stroke([-23, 4, 1, 4], "#bfe0d2", 1); k.finial(-11, 5, 7);
    wall(-48, 13, 40); wall(9, 13, 39); k.gopuram(0, 16, 20, 47, { tiers: 9, seed: 21 });
  },
  mandapam(k) { k.box(-46, 4, 92, 20, GRANITE, 9); k.rect(-45, 4, 90, 15, "#5e4a36", false); k.columns(-43, 4, 86, 15, 11, "#cdb48a"); for (let i = 0; i < 11; i++) k.oval(-43 + i * 8.6, -3, 1.7, 3.4, shade(GRANITE, -0.12)); k.rect(-48, -14, 96, 3, "#e9d6b2"); k.merlons(-46, -16.6, 92, GRANITE, 5); people(k, [[-20, "#d8433b"], [4, "#f2b134"], [22, "#3fa7a0"]], 10, 8); },
  nayakkar(k) {
    const Y = "#f0d9a4", R = "#c4694e"; k.box(-46, 2, 92, 25, Y, 9); k.rect(-45, 2, 90, 19, "#6b4a38", false); k.columns(-43, 2, 86, 20, 9, WHITE); for (let i = 0; i < 8; i++) k.arch(-37.6 + i * 10.75, 2, 8.2, 18, "#54392b", "cusp"); k.rect(-47, -17, 94, 2.4, R); k.rect(-47, -21, 94, 2.4, WHITE); k.merlons(-46, -23, 92, Y, 4.6); k.dome(0, -29, 13, "#e8c983", "round"); for (const x of [-34, 34]) k.dome(x, -28, 6.6, "#e8c983", "round"); people(k, [[-16, "#4f7ec0"], [-10, "#e4574c"], [14, "#f2b134"]], 10);
  },
  gopuramtemple(k) { k.box(-44, 4, 88, 8, "#f2dfbf", 8); for (let i = 0; i < 15; i++) k.rect(-43 + i * 6, 4, 3, 7.8, "#d8604a", false); k.box(8, -6, 26, 9, GRANITE, 4); k.box(15, -18, 12, 5, GRANITE); k.dome(21, -23, 6.4, "#ecb52f", "round"); k.gopuram(-12, 6, 27, 56, { tiers: 5, seed: 31 }); for (const x of [-38, 40]) k.palm(x, 9, 28); },
  teppakulam(k) { // a square tank with a garden and a shrine in its middle
    k.poly([-50, -24, 50, -24, 56, 12, -56, 12], "#e6cfa2"); k.poly([-45, -21, 45, -21, 50, 8, -50, 8], "#6bb0b8"); k.poly([-17, -12, 17, -12, 19, 1, -19, 1], "#bcc98a"); k.box(-19, 4, 38, 3, "#e9d6b2"); for (const x of [-15, 15]) k.palm(x, 0, 17); k.box(-7, 0, 14, 8, WHITE); k.arcade(-6.6, 0, 13, 6, 3, DARK, "round"); k.gopuram(0, -7, 12, 22, { tiers: 3, seed: 41 }); for (const x of [-12, 12]) k.chhatri(x, 1, 5.6, WHITE, "#ecb52f"); k.stroke([-50, 12, -50, 9], k.ink); k.boat(-34, -4, 13, "#a9683c", { roof: "#e4574c" }); for (let i = 0; i < 28; i++) k.rect(-55 + i * 4, 15, 2.2, 5, i % 2 ? "#d8604a" : "#f6ead0");
  },
  cathedral(k) { const W = "#f3efe6", B = "#7fa3bd"; k.box(-20, 0, 40, 34, W, 7); k.arch(0, 0, 9, 14, DARK); k.oval(0, -23, 5, 5, "#e889a8"); k.oval(0, -23, 2.4, 2.4, "#f2b134"); k.pediment(0, -33, 40, 14, W); k.stroke([0, -45, 0, -54], k.ink, 2); k.stroke([-3, -51, 3, -51], k.ink, 2); for (const s of [-1, 1]) { k.box(s * 26 - 7, 1, 14, 46, W, 1); k.windows(s * 26 - 6, 0, 12, 44, 2, 3, "#6f7f8a", "point"); k.poly([s * 26 - 8, -45, s * 26 + 8, -45, s * 26, -74], B); k.finial(s * 26, -73, 6); } for (const x of [-42, 42]) k.palm(x, 5, 26); },
  greenmosque(k) { const G = "#5fae83"; k.box(-34, 0, 68, 21, WHITE, 6); k.arcade(-33, 0, 66, 15, 7, "#4c7c62"); k.rect(-35, -19, 70, 2.4, G); k.merlons(-34, -21.6, 68, WHITE, 4); k.dome(0, -27, 12, G, "onion"); for (const x of [-19, 19]) k.dome(x, -25, 6, G, "onion"); minars(k, [-36, 36], 1, 6, 48, WHITE); people(k, [[-14, "#f6efe0"], [10, "#f6efe0"], [16, "#4f7ec0"]], 8); },
  dargah(k) { const G = "#4f9f74"; k.box(-42, 2, 84, 11, WHITE, 8); k.arcade(-41, 2, 82, 8, 12, "#4c7c62"); k.rect(-43, -8, 86, 1.8, G); k.box(-20, -12, 40, 13, WHITE, 2); k.arcade(-19, -12, 38, 9, 6, "#4c7c62"); k.dome(0, -29, 17, G, "round"); minars(k, [-40, 40], 2, 6, 42, WHITE); minars(k, [-21, 21], -11, 4, 26, WHITE); for (const x of [-30, 30]) k.palm(x, 8, 20); },
  // ---- Kochi ----
  fishingnets(k) {
    const c = k.ctx; for (const [x, y, s] of [[-31, 2, 0.86], [2, 6, 1.05], [35, 2, 0.86]]) {
      const p = (u, v) => [x + u * s, y + v * s], line = (a, b, w = 2) => k.stroke([...p(...a), ...p(...b)], "#6d4a30", w);
      k.poly([...p(-15, 0), ...p(4, 0), ...p(4, -2.4), ...p(-15, -2.4)], "#9a6b45"); for (const u of [-13, -6, 1]) line([u, 0], [u, 7]);
      line([-12, -2], [-3, -32], 2.4); line([-3, -2], [-3, -32], 2.4); line([-3, -32], [15, -36]); line([-12, -2], [15, -36], 1.4);
      c.beginPath(); c.moveTo(...p(3, -20)); c.quadraticCurveTo(...p(15, -2), ...p(27, -22)); c.lineTo(...p(18, -27)); c.quadraticCurveTo(...p(15, -14), ...p(9, -26)); c.closePath(); c.fillStyle = "rgba(240,248,246,.55)"; c.fill(); c.strokeStyle = "#54796f"; c.lineWidth = k.line; c.stroke();
      for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(...p(3 + i * 4.8, -20 - i * 0.4)); c.lineTo(...p(9 + i * 1.8, -26 - i * 0.2)); c.stroke(); } c.beginPath(); c.moveTo(...p(6, -14)); c.quadraticCurveTo(...p(15, -5), ...p(24, -15)); c.stroke();
      for (const e of [[3, -20], [27, -22], [9, -26], [18, -27]]) line([15, -36], e, 1.4); for (const [u, v] of [[-13, 0], [-10, 3], [-7, 0]]) { line([-3, -30], [-12, -12 + v], 0.5); k.oval(...p(u, -11 + v), 1.5 * s, 1.5 * s, "#8b8f8f"); } k.person(...p(-9, -2), 7 * s, "#e4574c"); k.person(...p(-5, -2), 7 * s, "#f6ead0");
    }
    k.boat(-14, 18, 14, "#4f7ec0", { people: 2 });
  },
  stfrancis(k) { const Y = "#f2dfae"; k.box(-22, 0, 44, 26, Y, 0); k.poly([-26, -26, 26, -26, 18, -36, -18, -36], TILE); const c = k.ctx; c.beginPath(); c.moveTo(-22, -26); c.lineTo(-22, -30); c.quadraticCurveTo(-13, -31, -12, -38); c.quadraticCurveTo(-7, -47, 0, -48); c.quadraticCurveTo(7, -47, 12, -38); c.quadraticCurveTo(13, -31, 22, -30); c.lineTo(22, -26); c.closePath(); k.finish(Y); k.stroke([0, -48, 0, -56], k.ink, 2); k.stroke([-2.6, -53, 2.6, -53], k.ink, 2); k.arch(0, 0, 9, 14, DARK, "round"); k.arch(0, -18, 7, 9, "#7a6a58", "round"); for (const x of [-14, 14]) k.arch(x, -6, 5, 10, "#7a6a58", "round"); k.clock(0, -36, 3.4); for (const s of [-1, 1]) { k.box(s * 23 - 2.6, 1, 5.2, 33, "#fff6da"); k.poly([s * 23 - 3.4, -32, s * 23 + 3.4, -32, s * 23, -41], "#fff6da"); } for (const x of [-40, 40]) k.palm(x, 5, 32); k.tree(-31, 6, 7); },
  santacruz(k) { const W = "#f9f3e2", Y = "#e9c86f"; k.box(-22, 0, 44, 34, W, 5); k.arch(0, 0, 10, 16, DARK); for (const x of [-14, 14]) k.arch(x, 0, 7, 11, DARK); k.rect(-23, -18, 46, 1.8, Y); k.arch(0, -20, 8, 11, "#7fa3bd"); for (const x of [-13, 13]) k.arch(x, -20, 5.6, 9, "#7fa3bd"); k.pediment(0, -34, 30, 12, W); k.stroke([0, -45, 0, -53], k.ink, 2); k.stroke([-2.8, -50, 2.8, -50], k.ink, 2); for (const s of [-1, 1]) { const x = s * 28; k.box(x - 7, 1, 14, 42, W, 0); k.windows(x - 6, 0, 12, 40, 1, 3, "#7a6a58", "point", 0.4); k.rect(x - 8, -40, 16, 2, Y); k.poly([x - 7, -42, x + 7, -42, x, -72], W); k.stroke([x - 2.4, -52, x - 0.6, -68], Y, 1); k.finial(x, -71, 6); } for (const x of [-44, 44]) k.palm(x, 5, 30); },
  dutchpalace(k) { k.box(-40, 0, 80, 12, WHITE, 0); k.arcade(-39, 0, 78, 8, 11, "#7a6a58", "round"); k.box(-36, -12, 72, 12, "#fffaf0", 0); k.windows(-35, -12, 70, 12, 11, 1, "#5f7c6a", "round"); k.tiles(-40, -24, 80, 12, TILE); k.box(-9, 1, 18, 15, WHITE, 0); k.arch(0, 1, 8, 11, DARK, "round"); k.tiles(-10, -14, 20, 7, TILE); for (const [x, h] of [[-46, 34], [46, 34], [-30, 24]]) k.palm(x, 7, h); k.tree(32, 9, 7); },
  synagogue(k) { k.box(-26, 0, 42, 20, WHITE, 0); k.windows(-25, -1, 40, 18, 4, 1, "#6a86a0", "round", 0.42); k.tiles(-28, -20, 46, 12, TILE); k.box(16, 1, 16, 42, "#fffaf0", 0); k.arch(24, 1, 7, 11, DARK, "round"); k.clock(24, -31, 5); k.tiles(14, -41, 20, 8, TILE); k.box(20, -48, 8, 6, WHITE); k.tiles(19, -54, 10, 6, TILE); k.box(-46, 4, 20, 15, "#f2c98f", 0); k.windows(-45, 4, 18, 14, 3, 1); k.tiles(-47, -11, 22, 7, TILE); k.palm(42, 5, 30); people(k, [[-12, "#4f7ec0"], [-6, "#f2b134"], [6, "#d8433b"]], 9); },
  warehouse(k) { for (const [x, y, c] of [[-44, -5, "#f0d49a"], [-10, 0, "#e8b98a"], [18, 4, "#f0d49a"]]) { k.box(x, y, 30, 15, c, 0); k.windows(x + 1, y - 1, 28, 14, 4, 1, "#6e5a44", "round"); k.tiles(x - 1, y - 15, 32, 10, TILE); } k.box(-8, 11, 10, 7, "#b98a5a", 2); k.box(3, 12, 8, 6, "#a9784a", 2); k.oval(-16, 9, 4, 3, "#d9b98a"); k.oval(-12, 11, 4, 3, "#c9a878"); k.palm(-46, 7, 30); k.palm(47, 9, 28); },
  bungalow(k) { k.box(-30, 0, 60, 13, "#f4dfb4", 0); k.arcade(-29, 0, 58, 9.6, 9, "#7a6a58", "round"); k.tiles(-33, -13, 66, 15, TILE); k.box(-8, 1, 16, 14, "#fffaf0", 0); k.arch(0, 1, 7, 10, DARK, "round"); k.tiles(-10, -13, 20, 8, TILE); k.steps(-10, 4, 20, 4, 2, "#e9dfca"); for (const [x, h] of [[-40, 34], [41, 30], [-33, 22]]) k.palm(x, 6, h); },
  cemetery(k) { k.poly([-42, 10, 42, 10, 36, -16, -36, -16], "#b9c784"); for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) { const x = -30 + i * 11 + j * 2, y = -8 + j * 7; k.box(x, y, 7, 3.4, "#e2ddcf", 2.4); } k.box(-44, 13, 88, 6, WHITE, 0); k.box(-8, 14, 16, 13, WHITE, 0); k.arch(0, 14, 8, 10, DARK, "round"); k.pediment(0, 1, 18, 6, WHITE); k.palm(-38, 5, 28); k.tree(34, -4, 9); },
  port(k) { k.box(-46, 0, 92, 6, "#cfc4ad", 6); for (let i = 0; i < 12; i++) k.box(-42 + (i % 6) * 9, -6 - ((i / 6) | 0) * 5, 9, 5, ["#d8533f", "#e8b93c", "#4f8f86", "#4f7ec0", "#b9603a"][(i * 3 + ((i / 6) | 0)) % 5]); for (const x of [14, 34]) { const c = "#e4574c"; k.stroke([x - 6, -4, x - 6, -40], c, 4); k.stroke([x + 6, -4, x + 6, -40], c, 4); k.stroke([x - 6, -24, x + 6, -24], c, 3); k.stroke([x - 14, -40, x + 20, -40], c, 4); k.stroke([x, -40, x, -52, x + 19, -40], c, 2); k.stroke([x, -52, x - 13, -40], c, 2); k.stroke([x + 15, -40, x + 15, -26], k.ink, 1); k.box(x + 12, -21, 7, 5, "#4f8f86"); } k.ship(2, 18, 62); },
  ferry(k) { k.box(-40, 0, 34, 12, "#f4dfb4", 0); k.arcade(-39, 0, 32, 9, 5, "#7a6a58", "round"); k.tiles(-42, -12, 38, 9, TILE); k.palm(-44, 5, 32); k.palm(-2, 2, 26); k.rect(-8, 4, 34, 2.4, "#9a6b45"); for (const x of [-4, 8, 20]) k.rect(x, 9, 1.6, 6, "#7a5236"); k.box(4, 17, 40, 7, "#f6ead0", 2); k.windows(5, 17, 38, 7, 8, 1, "#4f7ec0", "round", 0.7); k.poly([-2, 17, 50, 17, 45, 24, 3, 24], "#3f7f8f"); k.stroke([0, 19.4, 48, 19.4], "#f2b134", 2.2); k.flag(8, 8, 9, "#e4574c"); },
};
