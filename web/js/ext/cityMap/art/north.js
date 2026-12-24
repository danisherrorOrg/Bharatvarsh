// Landmarks of Varanasi and Amritsar.
import { shade, DARK } from "./kit.js";

const GOLD = "#ecb52f", WHITE = "#f9f4e8", CREAM = "#f1ddb4", BRICK = "#c46a48", STONE = "#d9b58a";
const people = (k, list, y, h = 7.5) => list.forEach(([x, c], i) => k.person(x, y + (i % 2) * 1.4, h, c));
const crowd = [[-34, "#f2902b"], [-28, "#d8433b"], [-21, "#f6ead0"], [-9, "#f2b134"], [8, "#e889a8"], [16, "#f2902b"], [25, "#4f7ec0"], [33, "#f6ead0"]];

export const NORTH = {
  // ---- Varanasi ----
  vishwanath(k) {
    k.box(-46, 6, 92, 10, STONE, 0); k.arcade(-45, 6, 34, 7.5, 7, DARK, "cusp"); k.arcade(11, 6, 34, 7.5, 7, DARK, "cusp"); k.rect(-47, -4, 94, 1.6, CREAM);
    k.box(-32, -4, 64, 11, "#cf8d5e", 5); k.arcade(-31, -4, 62, 8, 9, DARK, "cusp"); k.rect(-33, -15, 66, 1.6, CREAM);
    k.shikhara(-14, -19, 20, 44, GOLD, { ribs: 7 }); k.dome(3, -20, 8, GOLD, "rib"); k.box(-5, -19, 16, 3, GOLD); k.shikhara(20, -19, 17, 32, "#b9755a", { ribs: 6 });
    k.box(-8, 8, 16, 18, "#cf8d5e", 1); k.arch(0, 8, 8.4, 13.5, DARK, "cusp"); for (const s of [-1, 1]) k.chhatri(s * 41, -5.5, 8, CREAM, STONE); people(k, crowd, 13);
  },
  aarti(k) {
    ghat(k); k.box(-30, -14, 26, 16, "#e2a66e", 3); k.windows(-29, -14, 24, 15, 5, 2, DARK, "cusp"); k.shikhara(-17, -32, 12, 22, "#d9774f"); k.box(6, -14, 26, 20, "#ead2a6", 3); k.windows(7, -14, 24, 19, 5, 2, DARK, "cusp"); for (const x of [9, 29]) k.chhatri(x, -36, 7, CREAM, "#e2a66e");
    for (const x of [-32, -16, 0, 16, 32]) { k.box(x - 4, 6, 8, 3, "#d8433b"); k.person(x, 3, 9, "#f2902b"); k.stroke([x + 2.4, -2, x + 5, -7], k.ink, 1.4); k.oval(x + 5, -9, 1.7, 2.8, "#ffcf4a"); umbrella(k, x - 8, 4, 7); }
    k.boat(-26, 19, 19, "#a9683c", { people: 4 }); k.boat(18, 21, 20, "#4f7ec0", { people: 4 });
  },
  burningghat(k) {
    ghat(k); for (const [x, w, h] of [[-26, 11, 26], [-10, 9, 20], [24, 12, 30]]) k.shikhara(x, -12, w, h, shade("#b98a68", x > 0 ? 0 : 0.1), { flag: "#f2902b" }); k.box(-2, -12, 18, 13, "#cda37a", 2); k.windows(-1, -12, 16, 12, 4, 1, DARK, "cusp");
    for (const x of [-30, -22]) for (let i = 0; i < 4; i++) k.rect(x - 4, 4 - i * 1.6, 9, 1.6, i % 2 ? "#8a5a38" : "#a06c44"); // stacked wood
    const c = k.ctx; for (const x of [4, 16]) { k.rect(x - 4, 3, 8, 2, "#7a4a2c"); c.beginPath(); c.moveTo(x - 3, 1); c.quadraticCurveTo(x - 4, -5, x, -9); c.quadraticCurveTo(x + 4, -5, x + 3, 1); c.closePath(); k.finish("#f29a3a"); c.beginPath(); c.moveTo(x, -10); c.quadraticCurveTo(x + 5, -18, x + 1, -25); c.quadraticCurveTo(x - 3, -32, x + 4, -40); c.strokeStyle = "rgba(120,110,105,.45)"; c.lineWidth = 3; c.stroke(); }
    k.boat(-10, 19, 20, "#6b4630");
  },
  leaningtemple(k) {
    const c = k.ctx; ghat(k); c.save(); c.rotate(-0.14); k.box(-17, 5, 34, 5, "#b99a7c"); k.box(-14, 0, 28, 15, "#c9a98a", 2); k.arcade(-13, 0, 26, 11, 3, DARK, "cusp"); k.shikhara(2, -17, 24, 40, "#c9a98a", { ribs: 7 }); c.restore(); k.poly([-34, 14, 34, 14, 40, 5, -40, 5], "#8fbfc9"); k.boat(26, 13, 18, "#a9683c", { people: 2 });
  },
  mosque(k) {
    ghat(k); k.box(-34, -13, 68, 17, "#e8d3ae", 5); for (const x of [-24, -12, 12, 24]) k.arch(x, -13, 8, 11, "#8a6a4c"); k.box(-8, -12, 16, 23, "#f1e2c4", 1); k.arch(0, -12, 10, 17, "#8a6a4c"); k.merlons(-34, -30, 68, "#e8d3ae", 4); for (const [x, r] of [[-20, 8], [20, 8], [0, 10]]) k.dome(x, x ? -33 : -36, r, WHITE); for (const x of [-34, 34]) k.minaret(x, -12, 5, 30, "#e8d3ae", { rings: 2, dome: WHITE }); people(k, [[-20, "#f6ead0"], [-14, "#4f7ec0"], [16, "#3f8f6a"]], 4);
  },
  ghatshrine(k) {
    ghat(k); k.shikhara(-22, -12, 17, 34, "#e07b4a"); k.box(-8, -12, 34, 18, "#f0d9a8", 3); k.windows(-7, -12, 32, 17, 6, 2, DARK, "cusp"); k.chhatri(22, -33, 8, CREAM, "#e07b4a"); k.tree(38, -9, 9, "#6f9450"); for (const x of [-32, -14, 6, 24]) umbrella(k, x, 5, 9); people(k, [[-24, "#f2902b"], [-6, "#f6ead0"], [14, "#d8433b"], [33, "#f2b134"]], 5); k.boat(-4, 20, 20, "#4f7ec0", { people: 4 });
  },
  redtemple(k) {
    const R = "#c4392f";
    k.box(-44, 2, 88, 11, R, 9); k.arcade(-43, 2, 86, 8, 15, "#6b1f1c", "cusp"); k.rect(-45, -8, 90, 1.6, CREAM); k.shikhara(0, -13, 26, 48, R, { ribs: 8 }); for (const s of [-1, 1]) { k.shikhara(s * 15, -13, 12, 27, shade(R, 0.08)); k.shikhara(s * 25, -13, 9, 19, shade(R, 0.12)); k.chhatri(s * 40, -10, 8, CREAM, R); }
    k.box(-9, 3, 18, 14, shade(R, 0.1), 1); k.arch(0, 3, 8, 11, "#4b1512", "cusp"); k.poly([-46, 18, 46, 18, 40, 7, -40, 7], "#5fa7a4"); k.steps(-42, 9, 84, 3, 2, "#e6d7ba");
  },
  whitetemple(k) {
    k.steps(-44, 5, 88, 5, 2, "#e9dfca", 3); k.box(-38, 0, 76, 17, WHITE, 5); k.arcade(-37, 0, 74, 12, 9, "#b8785a", "cusp"); k.rect(-40, -16, 80, 2, "#e07b4a"); k.shikhara(0, -21, 20, 40, WHITE, { ribs: 6 }); for (const s of [-1, 1]) k.shikhara(s * 24, -21, 13, 25, WHITE); for (const x of [-42, 42]) k.palm(x, 6, 26); people(k, crowd.slice(1, 6), 10);
  },
  namaste(k) {
    ghat(k); const c = k.ctx, C = "#c98a52"; // three pairs of joined hands
    for (const [x, h, y] of [[-20, 40, -4], [12, 50, -2], [35, 26, 2]]) { const w = h * 0.2; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + s * w * 0.9, y); c.quadraticCurveTo(x + s * w * 1.3, y - h * 0.4, x + s * w * 0.72, y - h * 0.62); c.quadraticCurveTo(x + s * w * 0.4, y - h * 0.9, x, y - h); c.closePath(); k.finish(s < 0 ? shade(C, 0.18) : C); } k.stroke([x + w * 0.3, y - h * 0.5, x + w * 0.16, y - h * 0.86], k.ink, 0.8); k.stroke([x - w * 0.3, y - h * 0.5, x - w * 0.16, y - h * 0.86], k.ink, 0.8); }
    people(k, [[-36, "#4f7ec0"], [-2, "#f2b134"], [24, "#d8433b"]], 5, 7); k.boat(0, 20, 20, "#3fa7a0", { people: 4 });
  },
  woodtemple(k) {
    const T = "#8d5636"; ghat(k); k.box(-20, -11, 40, 5, "#cda37a", 3); k.box(-14, -16, 28, 14, "#b5683f", 0); k.arcade(-13, -16, 26, 10, 3, DARK, "cusp"); k.poly([-27, -28, 27, -28, 15, -41, -15, -41], T); k.box(-9, -41, 18, 7, "#b5683f"); k.windows(-8, -41, 16, 7, 4, 1); k.poly([-19, -47, 19, -47, 5, -62, -5, -62], T); k.finial(0, -61, 10); k.tree(-34, -10, 9, "#6f9450"); k.flag(24, -12, 20, "#d8433b");
  },
  // ---- Amritsar ----
  goldentemple(k) {
    const c = k.ctx, W = "#5aa7bf";
    // the white cloister around the tank, the shrine in its middle, the causeway towards the reader's left
    k.box(-52, -24, 104, 9, WHITE, 3); k.arcade(-51, -24, 102, 6.6, 23, "#a99c88", "cusp"); k.poly([-50, -22, 50, -22, 54, 14, -54, 14], "#f6efe0"); k.poly([-44, -19, 44, -19, 48, 10, -48, 10], W); c.strokeStyle = "#bfe2ea"; c.lineWidth = k.line * 1.6; c.beginPath(); for (const [x, y] of [[-40, -8], [-30, 4], [26, 5], [32, -10], [-38, -14], [20, -15]]) { c.moveTo(x, y); c.quadraticCurveTo(x + 4, y - 1.6, x + 8, y); } c.stroke();
    c.fillStyle = "rgba(240,190,60,.45)"; c.beginPath(); c.moveTo(-17, 2); c.lineTo(17, 2); c.lineTo(12, 9); c.lineTo(-12, 9); c.closePath(); c.fill();
    k.poly([-46, -5, -14, -6, -14, -1.5, -48, 0], WHITE); for (let i = 0; i < 6; i++) k.stroke([-44 + i * 5, -5, -44 + i * 5, -9], GOLD, 2);
    k.poly([-21, 3, 21, 3, 18, -5, -18, -5], WHITE); k.box(-15, 0, 30, 9, WHITE); k.arcade(-14, 0, 28, 7, 5, "#8a6a2c", "cusp"); k.box(-15, -9, 30, 11, GOLD); k.windows(-14, -9, 28, 11, 7, 1, "#8a5f14", "cusp"); k.rect(-17, -19, 34, 1.8, shade(GOLD, 0.35)); k.box(-9, -21, 18, 6, GOLD); k.windows(-8, -21, 16, 6, 5, 1, "#8a5f14", "cusp"); k.dome(0, -28, 8, GOLD, "rib", { gold: "#ffd766" }); for (const x of [-14, 14]) k.chhatri(x, -21, 6.4, GOLD, GOLD); for (const x of [-7, 7]) k.chhatri(x, -27, 3.4, GOLD, GOLD);
    k.box(-54, 19, 108, 7, WHITE, 2); k.arcade(-53, 19, 106, 5.4, 25, "#a99c88", "cusp"); k.box(-8, 20, 16, 13, WHITE, 1); k.arch(0, 20, 6, 9, "#a99c88", "cusp"); k.dome(0, 5, 3.6, WHITE, "rib"); k.chhatri(-6.4, 6.6, 3.4, WHITE); k.chhatri(6.4, 6.6, 3.4, WHITE);
    for (const [x, y, col] of [[-47, 13, "#2f5f9e"], [-34, 12.6, "#f2902b"], [32, 12.6, "#f2902b"], [44, 13, "#e889a8"]]) k.turban(x, y, 5.4, "#f6efe0", col);
  },
  akaltakht(k) {
    k.box(-32, 0, 64, 15, WHITE, 3); k.arcade(-31, 0, 62, 11, 7, "#b39c74", "cusp"); k.rect(-34, -14, 68, 1.8, GOLD); k.box(-26, -16, 52, 13, WHITE, 2); k.arcade(-25, -16, 50, 10, 7, "#b39c74", "cusp"); k.rect(-28, -28, 56, 1.8, GOLD); k.box(-14, -30, 28, 9, WHITE, 1); k.arcade(-13, -30, 26, 7, 5, "#b39c74", "cusp"); k.dome(0, -41, 11, GOLD, "rib"); for (const x of [-28, 28]) k.chhatri(x, -18, 9, WHITE, GOLD); for (const x of [-15, 15]) k.chhatri(x, -31, 7, WHITE, GOLD);
    for (const x of [-42, 42]) { k.stroke([x, 6, x, -62], "#f2902b", 6); k.poly([x, -62, x + 13, -58, x, -50], "#f2902b"); k.finial(x, -61, 5); }
  },
  octagontower(k) {
    let y = 0; for (let i = 0; i < 9; i++) { const w = 38 - i * 2.4 - (i > 5 ? (i - 5) * 3 : 0), h = 7.6; k.box(-w / 2, y, w, h, i % 2 ? "#f3e6cb" : WHITE); k.arcade(-w / 2 + 1, y, w - 2, h * 0.74, 5, "#a08a6a", "cusp"); y -= h; k.rect(-w / 2 - 1, y + 0.8, w + 2, 1.4, CREAM); } k.dome(0, y - 2, 7, GOLD, "rib");
  },
  flame(k) {
    const R = "#c4553d"; k.poly([-48, 10, 48, 10, 42, -20, -42, -20], "#b9c784"); k.box(-46, -16, 92, 5, BRICK, 1); for (const x of [-36, -26, 27, 37]) k.tree(x, -6, 7, "#6f9450"); k.poly([-14, 11, 14, 11, 9, -4, -9, -4], "#f3e6cb"); k.poly([-18, 2, 18, 2, 15, -4, -15, -4], "#e6d7ba");
    k.ctx.beginPath(); k.ctx.moveTo(-8, -2); k.ctx.quadraticCurveTo(-7, -30, 0, -46); k.ctx.quadraticCurveTo(7, -30, 8, -2); k.ctx.closePath(); k.finish(R); k.stroke([0, -44, 0, -3], shade(R, -0.35)); k.stroke([-4, -26, 4, -26], shade(R, -0.35)); k.stroke([-6, -14, 6, -14], shade(R, -0.35)); for (const x of [-13, 13]) k.box(x - 2, 1, 4, 7, "#f3e6cb"); people(k, [[-26, "#f6ead0"], [22, "#e889a8"], [28, "#4f7ec0"]], 9, 7);
  },
  townhall(k) {
    k.box(-44, 0, 88, 20, BRICK, 5); for (const x of [-40, 14]) { k.arcade(x, 0, 26, 9, 4, DARK, "round"); k.windows(x, -10, 26, 9, 4, 1, DARK, "round"); } k.rect(-45, -10, 90, 1.4, CREAM); k.rect(-45, -19, 90, 1.8, CREAM); k.box(-12, 1, 24, 26, shade(BRICK, 0.1), 2); k.arch(0, 1, 13, 17, DARK, "round"); k.pediment(0, -25, 26, 9, CREAM); k.clock(0, -20.5, 3); for (const x of [-40, 40]) k.dome(x, -24, 4.6, CREAM, "round"); for (const x of [-30, 30]) k.tree(x, 9, 6);
  },
  durgiana(k) {
    const c = k.ctx; k.poly([-48, 12, 48, 12, 42, -14, -42, -14], "#f6efe0"); k.poly([-43, 9, 43, 9, 38, -11, -38, -11], "#5aa7bf"); c.strokeStyle = "#bfe2ea"; c.lineWidth = k.line * 1.6; c.beginPath(); for (const [x, y] of [[-36, 0], [26, 4], [-30, 6]]) { c.moveTo(x, y); c.quadraticCurveTo(x + 4, y - 1.6, x + 8, y); } c.stroke();
    k.box(-17, 2, 34, 10, WHITE, 2); k.arcade(-16, 2, 32, 8, 5, "#a08a6a", "cusp"); k.box(-14, -9, 28, 9, GOLD); k.windows(-13, -9, 26, 9, 6, 1, "#8a5f14", "cusp"); k.rect(-16, -18, 32, 1.6, WHITE); k.dome(0, -21, 8.6, GOLD, "rib"); for (const x of [-14, 14]) k.chhatri(x, -19, 6.4, WHITE, GOLD); k.poly([14, 0, 46, 2, 47, 5, 14, 4], WHITE); k.flag(0, -36, 12, "#f2902b");
  },
  gobindgarh(k) {
    const c = k.ctx, B = "#c0694a"; k.poly([-52, 12, 52, 12, 44, -28, -44, -28], "#c9b27e"); k.box(-38, -20, 76, 9, B, 0); k.merlons(-38, -29, 76, B, 3.4); for (const x of [-38, 38]) k.tower(x, -18, 14, 13, B, { merlons: true }); k.poly([-34, -18, 34, -18, 40, 6, -40, 6], "#bcc98a");
    k.box(-15, -4, 30, 13, "#efe0c0", 4); k.arcade(-14, -4, 28, 10, 6, DARK, "round"); k.box(16, -8, 14, 9, "#dca06a", 3); k.windows(17, -8, 12, 8, 3, 1); for (const [x, y] of [[-27, -7], [-22, 1], [26, 3], [-30, 3]]) k.tree(x, y, 5);
    k.box(-44, 9, 88, 12, B, 0); k.merlons(-44, -3, 88, B, 3.4); for (const x of [-44, 44]) k.tower(x, 11, 18, 17, B, { merlons: true }); k.box(-8, 10, 16, 18, shade(B, 0.1), 1); k.arch(0, 10, 8, 13); k.merlons(-8, -8, 16, B, 3.2); k.flag(0, -10, 14, "#f2902b"); c.lineWidth = k.line;
  },
  pavilion(k) {
    k.poly([-46, 10, 46, 10, 40, -14, -40, -14], "#b9c784"); for (const [x, y] of [[-38, 3], [-30, -8], [31, -8], [39, 3], [-44, 9], [45, 9]]) k.tree(x, y, 7, "#6f9450"); k.box(-22, 0, 44, 13, "#e8b48c", 4); k.arcade(-21, 0, 42, 10, 7, DARK, "cusp"); k.box(-15, -13, 30, 11, "#f0c9a2", 3); k.arcade(-14, -13, 28, 8.6, 5, DARK, "cusp"); k.rect(-17, -24, 34, 1.8, WHITE); k.dome(0, -28, 6, WHITE, "rib"); for (const x of [-20, 20]) k.chhatri(x, -15, 7, WHITE, "#e8b48c"); k.oval(0, 8, 9, 2.6, "#79b7c9"); k.stroke([0, 8, 0, 2], "#ffffff", 2.4);
  },
  brickgate(k) {
    k.box(-34, 0, 68, 34, BRICK, 4); k.arch(0, 0, 25, 27, CREAM); k.arch(0, 0, 20, 23.5, DARK); for (const x of [-25, 25]) { k.arch(x, -2, 9, 12, shade(BRICK, -0.25)); k.arch(x, -18, 9, 11, DARK); } k.rect(-36, -32, 72, 2.4, CREAM); k.merlons(-34, -34.4, 68, BRICK, 5); for (const x of [-30, 30]) k.chhatri(x, -37, 11, CREAM, BRICK); k.chhatri(0, -38, 12, CREAM, BRICK);
  },
};
function ghat(k) { k.steps(-46, 14, 92, 27, 9, "#e3c79a", 4); k.stroke([-50, 14, 50, 14], "#cfeaf0", 2.4); }
function umbrella(k, x, y, r) { k.stroke([x, y, x, y - r * 1.2], k.ink, 1.4); k.ctx.beginPath(); k.ctx.ellipse(x, y - r * 1.1, r * 0.8, r * 0.42, 0, Math.PI, 0); k.ctx.closePath(); k.finish("#e8b56a"); k.stroke([x, y - r * 1.5, x - r * 0.3, y - r * 1.1], k.ink, 0.6); k.stroke([x, y - r * 1.5, x + r * 0.3, y - r * 1.1], k.ink, 0.6); }
