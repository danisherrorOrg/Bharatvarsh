// General drawings, for the cities whose landmarks have no drawing of their own: each shows what kind of place it is (a temple, a
// station, a market …), not what this one looks like; the card says so. `c` is one of the kind's colours, `v` 0, 1 or 2: a form of
// it. Both come from the place's id, so that a place always looks the same and two neighbours seldom do.
import { shade, DARK } from "./kit.js";

const CREAM = "#f3e6c8", WATER = "#79b7c9", GOLD = "#e8b93c", PALE = "#dff0f2";
const lawn = (k, w = 50, y = 4, c = "#a9c077") => k.oval(0, y, w, 9, c, false);
const wing = (k, x, w, h, c, n, kind = "round") => { k.box(x, 0, w, h, c, 6); k.arcade(x + 1.5, 0, w - 3, h * 0.62, n, DARK, kind); k.rect(x - 0.6, -h, w + 1.2, 1.8, shade(c, 0.35)); };

export const GENERIC = {
  temple: { colours: ["#e3a86c", "#f1e2c4", "#d98f5c", "#eec27e", "#f0d5c4"], draw(k, c, v) { // the curved towers of the north
    k.steps(-44, 3, 88, 8, 3, "#e6d3ae", 4);
    if (v === 1) for (const s of [-1, 1]) k.shikhara(s * 32, -5, 17, 27, c, { flag: null });
    if (v === 2) { k.box(-42, -5, 30, 17, c, 5); k.arcade(-41, -5, 28, 12, 4, DARK, "cusp"); k.dome(-27, -24, 10, shade(c, 0.2), "low"); }
    k.shikhara(v === 2 ? 12 : 0, -5, 31, 60, c); k.box((v === 2 ? 12 : 0) - 13, -5, 26, 16, shade(c, 0.15), 3); k.arch(v === 2 ? 12 : 0, -5, 11, 13, DARK, "cusp");
    if (v === 0) for (const s of [-1, 1]) k.chhatri(s * 34, -5, 14, shade(c, 0.25), c);
  } },
  gopuram: { colours: ["#c9b48e", "#d8c4a0", "#bfa77e"], draw(k, c, v) { // the gate towers of the south
    k.box(-48, 0, 96, 13, "#eadcc0", 5); for (let i = -5; i < 6; i++) k.rect(i * 9 - 2.6, 0, 4.4, 12.6, "#c8553d", false);
    if (v === 1) k.gopuram(-33, 0, 24, 42, { tiers: 5, base: c, seed: 4 });
    if (v === 2) { k.box(18, -13, 22, 8, c, 3); k.dome(29, -23, 8, GOLD, "round"); }
    k.gopuram(v === 1 ? 12 : -4, 1, 38, 74, { tiers: 7, base: c, seed: 2 + v });
  } },
  keralatemple: { colours: ["#f6efdf", "#efe0c0"], draw(k, c, v) { // low tiled roofs, one over the other, behind a gatehouse
    const t = v === 1 ? "#c98a3c" : "#a94a32";
    k.box(-46, 0, 92, 11, c, 0); for (let i = -4; i < 5; i++) k.rect(i * 10 - 2.4, 0, 4.4, 10.4, "#c8553d", false); k.poly([-50, -10, 50, -10, 43, -19, -43, -19], t);
    k.box(-26, -17, 52, 12, "#7a4a2c", 0); k.poly([-33, -28, 33, -28, 22, -43, -22, -43], shade(t, 0.1)); k.box(-15, -42, 30, 7, "#7a4a2c", 0); k.poly([-21, -48, 21, -48, 0, -67], shade(t, 0.2)); k.stroke([0, -67, 0, -73], GOLD, 2.2);
    k.box(-11, 2, 22, 13, shade(c, 0.2), 0); k.arch(0, 2, 9, 11, DARK, "round"); k.poly([-15, -11, 15, -11, 8, -21, -8, -21], shade(t, -0.08)); k.stroke([37, 6, 37, -48], GOLD, 2.6); if (v) k.palm(-47, 5, 34, "#5f9a4e", 0.1);
  } },
  jain: { colours: ["#f7f2e6", "#f1e2c4"], draw(k, c, v) {
    k.steps(-46, 3, 92, 9, 4, "#e9dfcb", 3); k.box(-42, -6, 84, 14, c, 6); k.arcade(-40, -6, 80, 11, 9, shade(c, -0.5), "cusp");
    for (const [x, w, h] of [[-30, 15, 27], [30, 15, 27], [0, 25, 46]]) k.shikhara(x, -20, w, h, c, { flag: x ? null : "#f0c02c" });
    if (v) for (const x of [-15, 15]) k.dome(x, -20, 6, c, "round");
  } },
  mosque: { colours: ["#f2ecdc", "#e9cfa4", "#cfe0cc", "#d98f6c"], draw(k, c, v) {
    const d = v === 1 ? "#4f9a7c" : shade(c, 0.35), n = v === 2 ? 1 : 3;
    k.steps(-46, 3, 92, 5, 2, "#dfd2b6", 3);
    for (const s of [-1, 1]) k.minaret(s * 43, 0, 8, 52, c, { rings: 3, dome: d });
    k.box(-38, 0, 76, 24, c, 7); k.arcade(-36, 0, 25, 16, 3, DARK, "point"); k.arcade(11, 0, 25, 16, 3, DARK, "point");
    k.box(-11, 1, 22, 31, shade(c, 0.12), 3); k.arch(0, 1, 14, 24, DARK); if (n === 3) for (const s of [-1, 1]) k.dome(s * 24, -29, 9, d); k.dome(0, -34, 13, d);
  } },
  dargah: { colours: ["#f7f4ea", "#e6efe2"], draw(k, c) {
    k.steps(-40, 3, 80, 5, 2, "#e4d8bf", 3); k.box(-30, 0, 60, 20, c, 6); k.arcade(-28, 0, 56, 15, 5, shade("#4f9a7c", -0.45), "cusp"); k.dome(0, -26, 17, "#4f9a7c");
    for (const x of [-29, 29]) k.minaret(x, 0, 6, 32, c, { rings: 1, dome: "#4f9a7c" }); for (const x of [-42, 42]) k.flag(x, 2, 24, "#3f8a5a");
  } },
  gurdwara: { colours: ["#fbf8ee", "#f6ead0"], draw(k, c, v) {
    const d = v === 1 ? GOLD : shade(c, 0.3);
    k.rect(-48, 9, 96, 9, WATER); k.box(-36, 0, 72, 22, c, 7); k.arcade(-34, 0, 68, 14, 7, DARK, "cusp"); k.box(-18, -22, 36, 11, c, 5); k.arcade(-16, -22, 32, 8, 5, DARK, "cusp");
    k.dome(0, -38, 13, d, "rib", { gold: GOLD }); for (const x of [-31, 31]) k.chhatri(x, -28, 11, c, d); k.stroke([43, 6, 43, -52], "#f08a24", 3.4); k.poly([43, -52, 54, -47, 43, -42], "#f08a24");
  } },
  church: { colours: ["#f8f5ec", "#d9694a", "#e9cfa4", "#c9d9e2"], draw(k, c, v) {
    lawn(k); const t = "#b95c40";
    k.box(-6, 0, 44, 20, c, 0); k.tiles(-6, -20, 44, 13, t, 2); for (let i = 0; i < 4; i++) k.arch(2 + i * 10, -4, 5, 12, DARK);
    if (v === 2) for (const x of [-34, -10]) { k.box(x - 7, 1, 14, 40, c, 0); k.poly([x - 8, -39, x + 8, -39, x, -62], shade(t, -0.1)); k.windows(x - 5, -12, 10, 24, 1, 2, DARK); k.stroke([x, -62, x, -70, x, -67, x - 2.6, -67, x + 2.6, -67], k.ink, 1.6); }
    else { k.box(-31, 1, 19, v ? 52 : 44, c, 0); const h = v ? -51 : -43; k.poly([-33, h, -10, h, -21.5, h - 26], shade(t, -0.1)); k.clock(-21.5, h + 9, 4); k.stroke([-21.5, h - 26, -21.5, h - 35, -21.5, h - 32, -24.5, h - 32, -18.5, h - 32], k.ink, 1.6); }
    if (v === 2) { k.box(-29, 1, 38, 25, c, 0); k.pediment(-10, -24, 34, 12, c); }
    k.arch(v === 2 ? -10 : -21.5, 1, 9, 17, DARK); k.tree(44, 4, 8);
  } },
  fort: { colours: ["#c98a5a", "#b9785a", "#d6b27e", "#a89a84"], draw(k, c, v) {
    k.poly([-50, 6, 50, 6, 40, -10, -40, -10], shade(c, -0.12)); k.rect(-42, -4, 84, 20, c); k.merlons(-42, -24, 84, c, 5);
    for (const x of [-42, -22, 22, 42]) k.tower(x, 0, 14, 31, c, { merlons: true });
    k.box(-12, 0, 24, 33, shade(c, 0.12), 0); k.arch(0, 0, 13, 23, DARK); k.merlons(-12, -33, 24, c, 4);
    if (v) { k.box(-24, -28, 48, 13, shade(c, 0.22), 5); k.arcade(-22, -28, 44, 9, 7, DARK, "cusp"); for (const x of [-20, 20]) k.chhatri(x, -46, 9, shade(c, 0.3), c); }
    k.flag(v ? 0 : 42, v ? -46 : -34, 20, "#e2572b");
  } },
  palace: { colours: ["#f1dcb0", "#e9b98a", "#f6efe0", "#e5a08a"], draw(k, c, v) {
    lawn(k); wing(k, -46, 32, 22, c, 5, "cusp"); wing(k, 14, 32, 22, c, 5, "cusp"); k.windows(-45, -13, 30, 8, 6, 1, DARK); k.windows(15, -13, 30, 8, 6, 1, DARK);
    k.box(-16, 1, 32, 31, shade(c, 0.12), 6); k.arch(0, 1, 12, 20, DARK, "cusp"); k.windows(-14, -20, 28, 10, 5, 1, DARK, "cusp");
    v === 2 ? k.pediment(0, -31, 34, 11, c) : k.dome(0, -38, 11, v ? "#c8553d" : shade(c, 0.35)); for (const x of [-42, 42]) k.chhatri(x, -28, 11, shade(c, 0.3), v ? "#c8553d" : c);
  } },
  tomb: { colours: ["#d98f6c", "#e6c79a", "#f2ecdc"], draw(k, c, v) {
    lawn(k); k.steps(-40, 3, 80, 7, 2, shade(c, 0.25), 0); k.box(-28, -4, 56, 24, c, 7); k.arch(0, -4, 15, 20, DARK); for (const x of [-18, 18]) k.arch(x, -4, 8, 13, DARK);
    k.rect(-10, -34, 20, 6, c); k.dome(0, -40, 15, v ? shade(c, 0.3) : c); for (const x of [-23, 23]) k.chhatri(x, -34, 9, shade(c, 0.2), c);
  } },
  monument: { colours: ["#e6d3ae", "#d9a873", "#d8d2c4"], draw(k, c, v) {
    lawn(k); k.steps(-26, 3, 52, 9, 3, shade(c, 0.2), 4);
    if (v === 1) { k.box(-19, -6, 38, 42, c, 5); k.arch(0, -6, 19, 32, DARK, "round"); k.rect(-21, -46, 42, 3, shade(c, 0.3)); }
    else { k.poly([-7, -6, 7, -6, 3.4, -56, -3.4, -56], c); k.poly([-3.4, -56, 3.4, -56, 0, -64], shade(c, 0.25)); k.rect(-11, -6, 22, 7, shade(c, 0.12)); }
    for (const x of [-38, 38]) k.tree(x, 5, 8);
  } },
  gate: { colours: ["#d39a64", "#c9785a", "#e6cfa4"], draw(k, c) {
    for (const s of [-1, 1]) k.tower(s * 30, 0, 24, 42, c, { merlons: true });
    k.box(-20, 0, 40, 38, shade(c, 0.12), 0); k.arch(0, 0, 21, 29, DARK); k.merlons(-20, -38, 40, c, 5); k.chhatri(0, -42, 13, shade(c, 0.3), c);
  } },
  clocktower: { colours: ["#c8694a", "#f1e2c4", "#d9a873"], draw(k, c, v) {
    k.steps(-22, 3, 44, 5, 2, "#e6d3ae", 3); k.box(-11, 0, 22, 24, c, 0); k.arch(0, 0, 10, 16, DARK); k.box(-9, -24, 18, 22, shade(c, 0.1), 0); k.windows(-7, -26, 14, 14, 2, 1, DARK); k.rect(-11, -46, 22, 2, CREAM); k.box(-8.5, -48, 17, 15, c, 0); k.clock(0, -55, 5.6);
    v ? k.poly([-11, -63, 11, -63, 0, -80], "#8a4a3a") : k.dome(0, -65, 9, CREAM, "round"); for (const x of [-34, 34]) k.auto(x, 4, 17);
  } },
  museum: { colours: ["#d98a6a", "#f1e2c4", "#e3c08a"], draw(k, c, v) {
    lawn(k); wing(k, -45, 32, 20, c, 5); wing(k, 13, 32, 20, c, 5);
    if (v === 1) { k.box(-15, 1, 30, 24, shade(c, 0.1), 5); k.columns(-12, 1, 24, 20, 5, CREAM); k.pediment(0, -23, 34, 11, c); }
    else { k.box(-15, 1, 30, 30, shade(c, 0.1), 6); k.arch(0, 1, 13, 21, DARK, v ? "cusp" : "round"); k.dome(0, -37, 12, CREAM, "round"); }
    for (const x of [-40, 40]) k.chhatri(x, -26, 9, CREAM, c);
  } },
  civic: { colours: ["#c8553d", "#f3e6c8", "#e0a07a"], draw(k, c, v) { // a government building, a court, a town hall
    lawn(k); wing(k, -47, 36, 23, c, 6); wing(k, 11, 36, 23, c, 6); k.windows(-46, -14, 34, 8, 7, 1, DARK, "round"); k.windows(12, -14, 34, 8, 7, 1, DARK, "round");
    k.box(-14, 1, 28, 29, shade(c, 0.12), 6); k.columns(-11, 1, 22, 22, 4, CREAM); k.pediment(0, -28, 32, 10, CREAM); if (v) k.dome(0, -40, 9, CREAM, "round"); k.tricolour(0, v ? -52 : -37, 20);
  } },
  college: { colours: ["#c8694a", "#e9c9a0", "#d9b48a"], draw(k, c, v) {
    lawn(k); wing(k, -46, 34, 24, c, 6); wing(k, 12, 34, 24, c, 6); k.windows(-45, -15, 32, 8, 7, 1, DARK, "round"); k.windows(13, -15, 32, 8, 7, 1, DARK, "round");
    k.box(-13, 1, 26, 40, shade(c, 0.1), 4); k.arch(0, 1, 11, 17, DARK); k.windows(-10, -18, 20, 9, 3, 1, DARK); k.clock(0, -33, 4.4); v ? k.dome(0, -45, 9, CREAM, "round") : k.pediment(0, -39, 28, 10, CREAM);
    for (const x of [-34, 34]) k.tree(x, 8, 7);
  } },
  school: { colours: ["#e9c27e", "#c9d9c4", "#e5a08a"], draw(k, c, v) {
    k.oval(0, 7, 48, 8, "#dcc48f", false); k.box(-38, 0, 76, 17, c, 0); k.windows(-35, -4, 28, 9, 4, 1, DARK); k.windows(7, -4, 28, 9, 4, 1, DARK); k.tiles(-40, -17, 80, 11, "#b95c40", 3);
    k.box(-9, 1, 18, 23, shade(c, 0.2), 0); k.pediment(0, -22, 22, 9, c); k.arch(0, 1, 8, 13, DARK, "round"); k.stroke([-28, 8, -28, -40], k.ink, 1.4); ["#f08a24", "#ffffff", "#3f8a4a"].forEach((f, i) => k.rect(-28, -36 + i * 3.4, 15, 3.4, f, false));
    ["#4f7ec0", "#d8433b", "#4f7ec0"].forEach((p, i) => k.person(14 + i * 8, 11 + (i % 2) * 2, 11, p)); if (v) k.tree(43, 6, 9);
  } },
  bus: { colours: ["#e9dfca", "#e6c79a"], draw(k, c, v) {
    k.rect(-48, 10, 96, 12, "#cfc3a8", false); k.box(-44, 0, 88, 14, c, 0); k.arcade(-42, 0, 84, 11, 8, DARK, "round"); k.poly([-49, -13, 49, -13, 44, -22, -44, -22], "#4f7f8f"); k.box(-9, -20, 18, 13, shade(c, 0.2), 3); k.clock(0, -27, 4.4);
    k.bus(-23, 11, 34, v ? "#c8443c" : "#3f7f8f"); k.bus(22, 13, 34, v ? "#3f8a5a" : "#e0a030");
  } },
  hospital: { colours: ["#f4efe4", "#e3ecee"], draw(k, c, v) {
    lawn(k); k.box(-42, 0, 84, 25, c, 6); k.windows(-40, -1, 80, 23, 12, 2, "#7fa6b5", "round", 0.6); k.box(-13, 1, 26, v ? 46 : 38, shade(c, 0.25), 5); k.arch(0, 1, 10, 13, DARK, "round"); k.windows(-11, -12, 22, 12, 4, 1, "#7fa6b5", "round", 0.6);
    const y = v ? -34 : -28; k.rect(-2, y + 5.5, 4, 11, "#d8433b", false); k.rect(-5.5, y + 2, 11, 4, "#d8433b", false); k.box(24, 6, 17, 8, "#ffffff", 2); k.rect(31, 2, 5, 1.6, "#d8433b", false); for (const x of [28, 37]) k.oval(x, 6, 1.8, 1.8, "#333333");
  } },
  market: { colours: ["#c8694a", "#e9c27e", "#d9b0a0"], draw(k, c, v) {
    if (v === 1) { k.box(-13, -6, 26, 46, c, 4); k.clock(0, -43, 5); k.poly([-15, -52, 15, -52, 0, -66], "#8a4a3a"); }
    k.box(-46, -4, 92, 22, c, 6); k.windows(-45, -16, 90, 9, 14, 1, DARK, "point"); if (v === 2) for (const x of [-34, 0, 34]) k.dome(x, -32, 7, CREAM, "round");
    const aw = ["#e4574c", "#f2b134", "#3fa7a0", "#f6ead0", "#4f7ec0", "#e889a8"];
    for (let i = 0; i < 6; i++) { const x = -46 + i * 15.4; k.rect(x + 1, 3, 13, 8, DARK, false); k.poly([x, -5, x + 15, -5, x + 16, -11, x - 1, -11].map((n, j) => (j % 2 ? n - (j > 4 ? 1 : -1) : n)), aw[i]); k.rect(x + 1.5, 4, 12, 3.4, aw[(i + 3) % 6]); }
    for (const [x, col] of [[-38, "#e4574c"], [-12, "#4f7ec0"], [8, "#f2b134"], [33, "#6fae5a"]]) k.person(x, 9, 10, col);
  } },
  stadium: { colours: ["#e9dfca", "#c9d9e2", "#e6c79a"], draw(k, c) {
    k.oval(0, -8, 47, 21, shade(c, -0.14)); k.poly([-47, -8, 47, -8, 47, -19, -47, -19], shade(c, -0.05), false); k.oval(0, -19, 47, 20, c); k.oval(0, -18, 39, 15.5, "#4f7ec0"); k.oval(0, -17, 33, 12, "#7fb35f"); k.rect(-2, -13, 4, 8, "#d9bf92", false);
    for (const [x, y] of [[-42, -26], [42, -26], [-28, 6], [28, 6]]) { k.stroke([x, y, x, y - 34], k.ink, 2); k.rect(x - 4.5, y - 33, 9, 6, "#fff6d8"); }
  } },
  park: { colours: ["#a9c077", "#b7c682"], draw(k, c, v) {
    k.oval(0, -3, 49, 17, c); k.stroke([-46, 0, -18, -6, 0, 2, 20, -6, 46, 0], CREAM, 7);
    if (v === 1) { k.oval(0, 2, 17, 6, WATER); k.boat(-3, 3, 12, "#c8553d"); } else if (v === 2) { k.oval(0, 0, 13, 4.6, CREAM); k.oval(0, -0.6, 10, 3.2, WATER); for (const s of [-1, 1]) k.stroke([0, -1, s * 3, -13, s * 7, -2], "#ffffff", 2.4); } else k.chhatri(0, 2, 22, CREAM, "#c8553d");
    for (const [x, y, r] of [[-37, -8, 9], [-24, -14, 8], [24, -14, 8], [38, -8, 9], [-30, 9, 7], [31, 9, 7]]) k.tree(x, y, r, y < 0 ? "#6d8d47" : "#7f9a4e");
  } },
  zoo: { colours: ["#a9c077"], draw(k, c) {
    k.oval(0, -3, 49, 17, c); for (const [x, y, r] of [[-38, -9, 9], [-15, -15, 8], [38, -10, 9]]) k.tree(x, y, r, "#6d8d47"); k.elephant(16, 0, 30);
    for (const x of [-36, -14]) k.rect(x - 2, 9, 4, 22, "#b9785a"); k.rect(-40, -13, 30, 6, "#e8b93c"); k.bird(-4, -32, 4); k.bird(6, -38, 4);
  } },
  theatre: { colours: ["#e5a08a", "#f1dcb0", "#a9c5cf"], draw(k, c, v) {
    k.box(-40, 0, 80, 26, c, 7); k.box(-20, 2, 40, 34, shade(c, 0.18), 5); k.rect(-22, -31, 44, 9, "#c8443c"); for (let i = 0; i < 9; i++) k.oval(-19 + i * 4.75, -35.5, 1.3, 1.3, "#ffe9a8", false);
    k.arcade(-17, 2, 34, 15, 4, DARK, "round"); k.windows(-38, -4, 16, 16, 3, 2, PALE, "round"); k.windows(22, -4, 16, 16, 3, 2, PALE, "round"); if (v) k.dome(0, -40, 9, CREAM, "round");
  } },
  lighthouse: { colours: ["#c8443c", "#33506b"], draw(k, c) {
    k.poly([-38, 6, 38, 6, 26, -5, -26, -5], "#b9a78c"); k.poly([-9, -4, 9, -4, 5, -58, -5, -58], "#fbf8ee"); for (const [a, b] of [[-14, -24], [-34, -44]]) k.poly([-9 - a * -0.074, a, 9 + a * 0.074, a, 9 + b * 0.074, b, -9 - b * -0.074, b].map((n, i) => (i === 0 || i === 6 ? -Math.abs(n) : n)), c);
    k.rect(-7.5, -58, 15, 2, c); k.rect(-4, -60, 8, 8, "#ffe9a8"); k.dome(0, -68, 5.5, c, "round"); k.box(14, 0, 18, 9, CREAM, 0); k.tiles(14, -9, 18, 6, "#b95c40");
  } },
  port: { colours: ["#33506b", "#8a3f34"], draw(k, c) {
    k.oval(0, 3, 50, 10, WATER, false); k.box(-48, -8, 96, 6, "#b9b2a4", 5); for (const x of [-32, 24]) { k.stroke([x, -14, x, -50, x + 24, -58, x, -50, x - 9, -46], "#d8533f", 5); k.stroke([x + 24, -58, x + 24, -34], k.ink, 1.2); k.box(x - 6, -12, 12, 8, "#e8b93c", 0); } k.ship(0, 3, 74, c);
  } },
  airport: { colours: ["#e3ecee", "#f3e6c8"], draw(k, c) {
    k.oval(0, 2, 50, 11, "#b9b8b0", false); k.box(-44, -5, 62, 15, c, 6); k.windows(-42, -5, 58, 13, 10, 1, "#7fa6b5", "round", 0.8); k.box(27, -4, 9, 36, "#f6f1e4", 0); k.poly([22, -40, 41, -40, 38, -50, 25, -50], "#7fa6b5"); k.rect(23, -50, 17, 2.4, "#c8443c");
    k.poly([-34, 6, 14, 6, 22, 1, 14, -1.5, -30, -1.5, -38, -11, -43, -11, -39, 3], "#ffffff"); k.poly([-8, 4, 4, 4, -12, 13, -18, 13], "#d9dfe2"); k.windows(-26, 4, 36, 5, 9, 1, "#33506b", "round", 0.6); k.poly([-43, -11, -38, -11, -33, -1.5, -39, -1.5], "#e2572b");
  } },
  dam: { colours: ["#d8d2c4"], draw(k, c) {
    k.poly([-50, -24, 50, -24, 42, -36, -42, -36], WATER); k.poly([-50, 4, 50, 4, 46, -24, -46, -24], c); for (let i = -3; i < 4; i++) { k.rect(i * 12 - 4, -8, 8, 13, "#6f7f88"); k.poly([i * 12 - 3.4, -8, i * 12 + 3.4, -8, i * 12 + 4.6, 5, i * 12 - 4.6, 5], "#e6f4f6", false); } k.rect(-48, -24, 96, 3, shade(c, 0.3)); k.oval(0, 7, 48, 5, WATER, false);
  } },
  factory: { colours: ["#b9785a", "#c9b9a0"], draw(k, c) {
    for (const [x, h] of [[-32, 58], [-20, 50]]) { k.poly([x - 4, 0, x + 4, 0, x + 2.6, -h, x - 2.6, -h], "#c8694a"); k.rect(x - 3, -h + 6, 6, 3, CREAM); k.oval(x + 5, -h - 5, 6, 3.4, "#e9e6df", false); k.oval(x + 12, -h - 10, 7, 4, "#efece5", false); }
    k.box(-12, 0, 56, 18, c, 0); for (let i = 0; i < 4; i++) k.poly([-12 + i * 14, -18, 2 + i * 14, -18, -12 + i * 14, -29], shade(c, 0.2)); k.windows(-10, -3, 52, 11, 8, 1, PALE, "round", 0.7); k.box(-44, 1, 32, 13, shade(c, 0.15), 4); k.arch(-28, 1, 9, 9, DARK, "round");
  } },
  lake: { colours: [WATER], draw(k, c, v) { // a pavilion and boats at the water; the water itself is on the map
    k.boat(-22, 2, 26, "#a9683c", { roof: "#c8553d", people: 3 }); k.boat(20, 6, 24, "#7a5638", v ? { sail: "#fbf6ea" } : { people: 2 }); if (v === 2) k.chhatri(0, -8, 18, CREAM, "#c8553d");
  } },
};
