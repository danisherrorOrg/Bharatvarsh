// Landmarks of Jodhpur, Jaipur and Udaipur.
import { shade, DARK } from "./kit.js";

const SAND = "#c98a5c", CREAM = "#f1ddb4", WHITE = "#f7f0e2", GOLD = "#e8b93c";

export const RAJASTHAN = {
  // ---- Jodhpur ----
  mehrangarh(k) {
    const c = k.ctx, R = "#b9825a", F = "#b5694a";
    // the cliff it grows out of
    c.beginPath(); c.moveTo(-54, 9); c.quadraticCurveTo(-49, -7, -43, -11); c.lineTo(40, -14); c.quadraticCurveTo(51, -8, 55, 7); c.quadraticCurveTo(20, 15, -54, 9); c.closePath(); k.finish(R);
    for (let i = 0; i < 26; i++) { const x = -48 + i * 3.8, t = (i * 37) % 9; k.stroke([x, -9 + (t % 4), x + 1.4, -3 + t * 0.4, x - 0.6, 3 + t * 0.5], shade(R, -0.36), 1); }
    // the great walls and their round bastions
    k.box(-43, -8, 84, 17, F, 0); k.merlons(-43, -25, 84, F, 3);
    for (const [x, w, h] of [[-42, 11, 21], [-29, 10, 23], [-16, 10, 22], [17, 10, 23], [30, 11, 23], [41, 10, 20]]) k.tower(x, -6 + Math.abs(x) * 0.02, w, h, shade(F, 0.05), { merlons: true, taper: 0.2 });
    // palaces, row upon row of carved windows
    const P = "#d08e62";
    k.box(-36, -25, 24, 19, P, 3); k.windows(-35, -26, 22, 16, 7, 3, "#5d3626", "cusp", 0.6); k.rect(-37, -44, 26, 1.6, CREAM);
    k.box(-13, -25, 30, 27, shade(P, 0.08), 3); k.windows(-12, -26, 28, 24, 9, 4, "#5d3626", "cusp", 0.6); k.rect(-14, -52, 32, 1.6, CREAM); k.rect(-14, -38, 32, 1, CREAM);
    k.box(17, -25, 20, 17, P, 3); k.windows(18, -26, 18, 14, 6, 2, "#5d3626", "cusp", 0.6); k.rect(16, -42, 22, 1.6, CREAM);
    k.box(-6, -25, 7, 33, shade(P, 0.16), 2); k.windows(-5.4, -28, 5.8, 28, 2, 5, "#5d3626", "cusp", 0.6);
    for (const [x, y, w] of [[-33, -46, 6], [-24, -47, 7], [-15, -46, 6], [11, -54, 7], [15.5, -53, 5], [23, -44, 6], [32, -44, 6], [-10.5, -54, 5]]) k.chhatri(x, y, w, CREAM, P);
    k.chhatri(-2.5, -60, 7, CREAM, P); k.flag(-2.5, -70, 13, "#e2572b");
    // the ramp and its gate
    k.poly([-6, 9, 4, 10, 26, -6, 20, -8], CREAM); k.box(16, -6, 11, 15, shade(F, 0.12), 1.5); k.arch(21.5, -6, 5.6, 9.5); k.merlons(16, -21, 11, F, 2.4);
  },
  jaswant(k) {
    k.steps(-46, 4, 92, 7, 3, "#efe4cf", 4);
    k.box(-34, -3, 68, 20, WHITE, 6); k.arcade(-32, -3, 24, 13, 4, "#a88f76", "cusp"); k.arcade(8, -3, 24, 13, 4, "#a88f76", "cusp"); k.rect(-36, -21, 72, 2.4, WHITE);
    k.box(-10, -2, 20, 27, WHITE, 3); k.arch(0, -2, 10, 19, "#8c745d", "cusp"); k.rect(-12, -28, 24, 2.2, WHITE);
    k.dome(0, -32, 8.5, WHITE, "rib"); for (const x of [-30, -19, 19, 30]) k.chhatri(x, -25, 8.5, WHITE); for (const x of [-10, 10]) k.chhatri(x, -31, 5.5, WHITE);
    k.shikhara(-19, -26, 0.1, 0.1, WHITE, { flag: null });
    for (const [x, y] of [[-44, 9], [44, 9]]) k.tree(x, y, 7);
  },
  ghantaghar(k) {
    const S = "#cf8557";
    k.box(-46, 6, 32, 11, "#e6c08d", 4); k.box(14, 6, 32, 11, "#e6c08d", 4); k.arcade(-45, 6, 30, 8, 6, DARK, "round"); k.arcade(15, 6, 30, 8, 6, DARK, "round");
    ["#e4574c", "#f2b134", "#4f7ec0", "#6fae5a", "#e889a8", "#f2b134"].forEach((c, i) => { const x = i < 3 ? -44 + i * 10 : 16 + (i - 3) * 10; k.poly([x, 9, x + 9, 9, x + 7.5, 4.5, x + 1.5, 4.5], c); });
    k.box(-12, 4, 24, 20, S, 0); k.arch(0, 4, 9, 14, DARK, "cusp"); k.rect(-14, -15, 28, 2.6, CREAM);
    k.box(-9, -18, 18, 22, S, 0); k.windows(-8, -18, 16, 14, 3, 1, DARK, "cusp", 0.6); k.rect(-11, -39, 22, 2.4, CREAM);
    k.box(-7.5, -41, 15, 17, shade(S, 0.1), 0); k.clock(0, -49.5, 5.6); k.rect(-9.5, -57, 19, 2.4, CREAM);
    k.arcade(-7, -59.4, 14, 8, 3, DARK, "cusp"); k.rect(-8.5, -67, 17, 2, CREAM); k.dome(0, -69, 7.5, "#d9774f", "rib"); for (const x of [-10, 10]) k.chhatri(x, -41, 5, CREAM, S);
    for (const [x, c] of [[-20, "#d8433b"], [-24, "#f2b134"], [21, "#4f7ec0"], [26, "#e889a8"], [3, "#6fae5a"]]) k.person(x, 13, 8, c);
  },
  stepwell(k) {
    const c = k.ctx, S = "#cc8b61";
    k.poly([-46, -20, 46, -20, 50, 14, -50, 14], shade(S, 0.35));
    k.poly([-38, -16, 38, -16, 40, 9, -40, 9], shade(S, -0.3));
    k.poly([-38, -16, 38, -16, 34, -9, -34, -9], S); k.arcade(-14, -9, 28, 6, 5, DARK, "cusp");
    for (const s of [-1, 1]) { k.poly([s * 38, -16, s * 40, 9, s * 22, 4, s * 22, -9], shade(S, s < 0 ? 0.12 : -0.08));
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4 - (j >> 1); i++) { const x = s * (36 - j * 4), y = -10 + i * 4.6 + j * 0.8; k.poly([x, y, x - s * 3.6, y, x - s * 1.8, y - 3], shade(S, 0.3)); } }
    k.poly([-22, -8, 22, -8, 24, 5, -24, 5], "#4f9aa8"); c.beginPath(); c.moveTo(-12, -2); c.quadraticCurveTo(-6, -4, 0, -2); c.quadraticCurveTo(6, 0, 12, -2); c.strokeStyle = "#cfeaf0"; c.lineWidth = k.line * 1.6; c.stroke();
    k.chhatri(-40, -21, 12, CREAM, S); k.chhatri(40, -21, 12, CREAM, S);
  },
  cactus(k) {
    for (const [x, y, s] of [[-34, 2, 1], [-10, -10, 1.3], [16, 4, 1.1], [36, -8, 0.9]]) { k.poly([x - 13 * s, y, x - 8 * s, y - 9 * s, x + 2 * s, y - 13 * s, x + 11 * s, y - 6 * s, x + 14 * s, y], "#b7805a"); k.poly([x - 8 * s, y - 9 * s, x + 2 * s, y - 13 * s, x + 1 * s, y - 3 * s, x - 6 * s, y], "#cf9a70"); }
    k.cactus(-22, 6, 26); k.cactus(4, 8, 32); k.cactus(28, 7, 24); k.cactus(-42, 9, 18); k.tree(44, 9, 7, "#8a9a4e");
    k.camel(-5, 16, 0.01, "#d29a58", false);
  },
  umaid(k) {
    const S = "#dfb179", T = "#c99459";
    k.poly([-54, 12, 54, 12, 44, -4, -44, -4], "#c3c888"); k.poly([-6, 13, 6, 13, 4, -1, -4, -1], "#fbf1da");
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.cypress(s * (11 + i * 8), 9 - (i % 2) * 5, 7);
    k.box(-46, 0, 92, 13, S, 4); k.arcade(-45, 0, 32, 8.5, 9, DARK, "round"); k.arcade(13, 0, 32, 8.5, 9, DARK, "round"); k.rect(-47, -13, 94, 1.6, T);
    for (const s of [-1, 1]) { k.box(s * 40 - 7, 0, 14, 21, S, 3); k.windows(s * 40 - 6, -1, 12, 18, 3, 2, DARK, "round"); k.dome(s * 40, -25, 5, T, "round"); k.box(s * 21 - 6, 0, 12, 24, S, 3); k.windows(s * 21 - 5, -1, 10, 21, 3, 3, DARK, "round"); k.dome(s * 21, -28, 4.6, T, "round"); }
    k.box(-15, 0, 30, 25, shade(S, 0.12), 4); k.arcade(-11, 0, 22, 16, 3, DARK, "round"); k.rect(-16, -25, 32, 2, T);
    k.box(-11, -28, 22, 9, S, 2); k.arcade(-10, -28, 20, 7, 7, DARK, "round"); for (const s of [-1, 1]) k.box(s * 10.5 - 2.5, -28, 5, 16, S, 1.5);
    k.box(-8.5, -38, 17, 6, shade(S, 0.15), 0); k.dome(0, -45, 10.5, T, "rib"); for (const s of [-1, 1]) k.dome(s * 10.5, -46, 2.7, T, "round", { top: 2 });
  },
  museum(k) {
    k.box(-42, 0, 84, 17, "#d2936a", 6); k.arcade(-40, 0, 28, 12, 5, DARK, "cusp"); k.arcade(12, 0, 28, 12, 5, DARK, "cusp"); k.rect(-43, -17, 86, 2, CREAM);
    k.box(-11, 1, 22, 25, "#dba57c", 4); k.arch(0, 1, 11, 18, DARK, "cusp"); k.rect(-12, -24, 24, 2, CREAM); k.chhatri(0, -29, 14, CREAM, "#d2936a"); for (const x of [-38, 38]) k.chhatri(x, -23, 9, CREAM, "#d2936a");
    for (const x of [-46, 46]) k.tree(x, 6, 9);
  },

  // ---- Jaipur ----
  hawamahal(k) {
    const c = k.ctx, P = "#e58a78", L = "#fbe9d2", D = "#7c3a35";
    k.box(-44, 0, 88, 13, P, 0); for (let i = 0; i < 9; i++) k.arch(-38 + i * 9.5, 0, 5.6, 9, i % 2 ? D : "#b9584f"); k.rect(-45, -12, 90, 1.8, L);
    // five storeys of little bays, each row shorter than the one below, the top like a crown
    const rows = [[11, 11], [11, 10], [9, 9.5], [7, 9], [5, 8.5]];
    let y = -13.8;
    rows.forEach(([n, h], j) => {
      const w = 7.4, x0 = (-n * w) / 2;
      k.rect(x0 - 1, y, n * w + 2, h, shade(P, j * 0.05));
      for (let i = 0; i < n; i++) {
        const x = x0 + (i + 0.5) * w;
        k.poly([x - 2.9, y - 0.6, x + 2.9, y - 0.6, x + 2.9, y - h * 0.62, x - 2.9, y - h * 0.62], shade(P, 0.16));
        k.windows(x - 2.6, y - 0.3, 5.2, h * 0.6, 3, 1, D, "point", 0.62);
        c.beginPath(); c.moveTo(x - 3.4, y - h * 0.62); c.quadraticCurveTo(x - 2.4, y - h * 0.98, x, y - h * 1.02); c.quadraticCurveTo(x + 2.4, y - h * 0.98, x + 3.4, y - h * 0.62); c.closePath(); k.finish(L);
      }
      y -= h; k.rect(x0 - 1.6, y + 0.8, n * w + 3.2, 1.2, L);
    });
    for (let i = -2; i <= 2; i++) k.dome(i * 7.4, y, 2.6 + (i ? 0 : 0.8), L, "onion", { lotus: false, top: 3 });
    for (const [x, col] of [[-30, "#d8433b"], [-25, "#f2b134"], [6, "#4f7ec0"], [24, "#6fae5a"]]) k.person(x, 7, 7, col);
    k.auto(36, 9, 11);
  },
  citypalacejaipur(k) {
    const P = "#e39a80", L = "#fdf0db";
    k.box(-48, 4, 96, 13, P, 5); k.arcade(-47, 4, 34, 9, 7, "#8d4a40", "cusp"); k.arcade(13, 4, 34, 9, 7, "#8d4a40", "cusp"); k.rect(-49, -9, 98, 1.8, L);
    // Chandra Mahal, seven storeys
    [[44, 9], [40, 8], [34, 8], [28, 7.5], [20, 7], [13, 6.5]].reduce((y, [w, h], i) => { k.box(-w / 2, y, w, h, i % 2 ? L : "#f3d3ae", 1.4); k.arcade(-w / 2 + 1, y, w - 2, h * 0.76, Math.round(w / 4.2), "#a8604f", "cusp"); k.rect(-w / 2 - 1, y - h + 1, w + 2, 1.4, P); if (i > 1) for (const s of [-1, 1]) k.chhatri(s * (w / 2 + 2), y, 4.6, L, P); return y - h; }, -12);
    k.chhatri(0, -58, 9, L, P); k.flag(0, -69, 12, "#e2572b");
    k.box(-10, 5, 20, 20, shade(P, -0.05), 2); k.arch(0, 5, 10, 15, L, "cusp"); k.arch(0, 5, 7, 12, "#8d4a40", "cusp"); k.merlons(-10, -15, 20, P, 3); for (const s of [-1, 1]) { k.chhatri(s * 42, -13, 9, L, P); k.chhatri(s * 28, -13, 7, L, P); }
    k.elephant(-26, 13, 11);
  },
  jantar(k) {
    const S = "#eccf8f", M = "#f8f1e0";
    k.poly([-50, 10, 50, 10, 44, -16, -44, -16], "#c9cc8e");
    // the great sundial: a stair to the sky between two marble quarters
    const c = k.ctx;
    for (const s of [-1, 1]) { c.beginPath(); c.arc(4, -14, 22, s < 0 ? Math.PI * 0.55 : 0, s < 0 ? Math.PI : Math.PI * 0.45); c.lineWidth = 6; c.strokeStyle = k.ink; c.stroke(); c.lineWidth = 6 - k.line * 2; c.strokeStyle = M; c.stroke(); }
    k.poly([-12, 6, 24, 6, 24, -46, 18, -46], S); k.poly([-12, 6, -7, 6, 24, -40, 24, -46, 18, -46], shade(S, 0.35)); for (let i = 1; i < 12; i++) k.stroke([-12 + i * 2.6, 6 - i * 4.4, -8 + i * 2.6, 6 - i * 4.4], k.ink, 0.6);
    k.arch(17, 6, 6, 12, DARK); k.arch(17, -12, 5, 9, DARK); k.chhatri(21, -46, 7, S, "#d9774f");
    for (const [x, y] of [[-36, 4], [-24, -8]]) { k.oval(x, y, 10, 4.6, M); k.oval(x, y, 7.4, 3, "#a98a5a"); k.stroke([x - 7, y, x + 7, y], M, 2); }
    k.box(-46, -8, 11, 9, S, 2); k.arch(-40.5, -8, 5, 6); k.box(33, 5, 12, 11, S, 2); k.oval(39, -1, 4.4, 4.4, M); k.stroke([39, -1, 41, -4], k.ink, 1.4);
  },
  isarlat(k) {
    const Y = "#e9b765";
    k.box(-15, 0, 30, 18, "#dd8a72", 3); k.arch(0, 0, 9, 13, DARK, "cusp"); k.rect(-16, -17, 32, 2, CREAM);
    let y = -19; for (const [w, h] of [[17, 17], [15.4, 15], [14, 14], [12.6, 13], [11.4, 12]]) { k.box(-w / 2, y, w, h, Y); k.windows(-w / 2 + 1, y, w - 2, h, 2, 1, DARK, "cusp", 0.55); k.rect(-w / 2 - 2, y - h + 1, w + 4, 2, CREAM); y -= h; }
    k.chhatri(0, y, 11, CREAM, Y);
  },
  temple(k) {
    const P = "#e6a184";
    k.box(-42, 0, 84, 17, P, 6); k.arcade(-40, 0, 80, 12, 9, "#8d4a40", "cusp"); k.rect(-44, -16, 88, 2, CREAM); k.box(-24, -20, 48, 12, shade(P, 0.15), 3); k.arcade(-22, -20, 44, 9, 7, "#8d4a40", "cusp"); k.rect(-25, -32, 50, 1.8, CREAM);
    for (const x of [-37, 37]) k.chhatri(x, -20, 9, CREAM, P); k.chhatri(0, -35, 13, CREAM, P); for (const x of [-17, 17]) k.chhatri(x, -35, 8, CREAM, P); k.flag(3, -52, 11, "#f2902b");
    for (const [x, c] of [[-14, "#f2b134"], [-9, "#d8433b"], [10, "#f6ead0"], [15, "#e889a8"]]) k.person(x, 7, 8, c);
  },
  hillfort(k) {
    const S = "#dba46c", c = k.ctx;
    c.beginPath(); c.moveTo(-52, 10); c.quadraticCurveTo(-40, -8, -30, -8); c.lineTo(34, -10); c.quadraticCurveTo(44, -4, 52, 10); c.closePath(); k.finish("#b98f5f"); for (let i = 0; i < 20; i++) k.stroke([-42 + i * 4.4, -3 + (i % 3) * 2, -41 + i * 4.4, 5 + (i % 4)], "#7a5a3a", 0.9);
    k.box(-44, -4, 88, 14, S, 0); k.merlons(-44, -18, 88, S, 3.4); for (const x of [-44, -26, -8, 12, 28, 44]) k.tower(x, -2, 12, 19, shade(S, 0.06), { merlons: true, taper: 0.16 });
    k.box(-28, -18, 50, 13, "#f0cf98", 4); k.arcade(-27, -18, 48, 9, 11, DARK, "cusp"); k.rect(-29, -31, 52, 1.6, CREAM); for (const x of [-24, -8, 8, 19]) k.dome(x, -34, 3.6, CREAM, "round"); k.box(24, -18, 13, 17, S, 2); k.windows(25, -19, 11, 15, 3, 2, DARK, "cusp"); k.chhatri(30, -36, 9, CREAM, S); k.flag(-40, -21, 14, "#e2572b");
  },
  chhatris(k) {
    for (const [x, y, w] of [[-34, -8, 20], [34, -8, 20], [0, -13, 22], [-19, 7, 25], [20, 8, 27]]) { k.steps(x - w * 0.66, y + 3, w * 1.32, 4, 2, "#efe4cf"); k.chhatri(x, y, w, WHITE, WHITE, "rib"); }
    k.box(-50, 14, 100, 5, "#dca06a", 0); k.merlons(-50, 9, 100, "#dca06a", 3.4); k.box(-7, 15, 14, 14, "#dca06a", 1); k.arch(0, 15, 7, 10); 
  },
  jalmahal(k) {
    const S = "#e3b573", c = k.ctx;
    k.oval(0, 8, 56, 12, "#8fc0cd", false); k.box(-40, 7, 80, 13, S, 0); k.arcade(-39, 7, 78, 9.4, 15, "#7a5434", "cusp"); k.rect(-42, -5, 84, 2, CREAM);
    k.box(-34, -8, 68, 14, shade(S, 0.12), 9); k.arcade(-33, -8, 66, 10, 13, "#7a5434", "cusp"); k.rect(-36, -21, 72, 2, CREAM);
    for (const [x, y] of [[-15, -28], [-5, -30], [7, -29], [16, -28]]) k.tree(x, y, 4.6, "#6f9450");
    for (const x of [-34, 34]) { k.tower(x, 7, 11, 30, S, { taper: 0 }); k.chhatri(x, -23, 11, CREAM, S); } for (const x of [-13, 13]) k.chhatri(x, -23, 6.4, CREAM, S);
    k.box(-6, -7, 12, 17, S, 2); k.arch(0, -8, 6, 11, "#7a5434", "cusp"); c.beginPath(); c.moveTo(-8, -24); c.quadraticCurveTo(0, -34, 8, -24); c.closePath(); k.finish(CREAM); k.finial(0, -29, 4);
    c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = k.line * 1.7; c.beginPath(); for (const [x, y, w] of [[-48, 9, 12], [-22, 13, 16], [8, 14, 18], [36, 11, 14]]) { c.moveTo(x, y); c.lineTo(x + w, y); } c.stroke(); k.boat(47, 19, 14, "#a9683c", { people: 3 });
  },
  alberthall(k) {
    const S = "#e2b98c", W = "#fbf1de";
    k.poly([-52, 12, 52, 12, 44, -2, -44, -2], "#c3c888"); k.poly([-7, 13, 7, 13, 5, 0, -5, 0], "#fbf1da");
    k.box(-42, 1, 84, 15, S, 6); k.arcade(-41, 1, 30, 11, 6, "#7f5a44", "cusp"); k.arcade(11, 1, 30, 11, 6, "#7f5a44", "cusp"); k.rect(-43, -13, 86, 2, W);
    k.box(-30, -17, 60, 12, shade(S, 0.1), 4); k.arcade(-29, -17, 58, 9, 13, "#7f5a44", "cusp"); k.rect(-31, -28, 62, 1.8, W);
    k.box(-10, 2, 20, 30, S, 2); k.arch(0, 2, 11, 18, W, "cusp"); k.arch(0, 2, 8, 14, "#7f5a44", "cusp"); k.windows(-9, -17, 18, 10, 5, 1, "#7f5a44", "cusp"); k.rect(-11, -28, 22, 2, W);
    k.box(-9, -31, 18, 11, W, 2); k.arcade(-8, -31, 16, 9, 5, "#7f5a44", "cusp"); k.box(-6, -44, 12, 7, S, 1); k.dome(0, -52, 7, W, "rib"); for (const [x, y, w] of [[-38, -20, 9], [38, -20, 9], [-26, -33, 8], [26, -33, 8], [-13, -33, 6], [13, -33, 6], [-9.5, -44, 4], [9.5, -44, 4]]) k.chhatri(x, y, w, W, S);
  },
  cinema(k) {
    const P = "#ee9fae", c = k.ctx;
    k.box(-42, 0, 84, 32, P, 8); for (let i = 0; i < 9; i++) { const x = -37 + i * 9.2, h = 20 + 7 * Math.sin((i / 8) * Math.PI); c.beginPath(); c.moveTo(x - 3.4, -4); c.quadraticCurveTo(x - 5, -h * 0.7, x, -h - 4); c.quadraticCurveTo(x + 5, -h * 0.7, x + 3.4, -4); c.closePath(); k.finish("#fff1ee"); }
    for (const x of [-28, -14, 0, 14, 28]) k.oval(x, -28, 1.6, 1.6, GOLD); k.rect(-44, -31, 88, 2.6, "#fff1ee"); k.rect(-20, 1, 40, 6, "#8a4a5c"); k.rect(-26, -5, 52, 3.4, GOLD);
    for (const [x, col] of [[-12, "#4f7ec0"], [-6, "#f2b134"], [4, "#6fae5a"], [11, "#d8433b"]]) k.person(x, 9, 7.5, col);
  },
  pinkgate(k) {
    const P = "#de8069";
    k.box(-46, 0, 92, 24, P, 5); k.merlons(-46, -24, 92, P, 4.4); for (const x of [-26, 0, 26]) { k.arch(x, 0, x ? 15 : 18, x ? 18 : 21, CREAM); k.arch(x, 0, x ? 12 : 15, x ? 15.5 : 18.5, DARK); }
    k.stroke([-46, -22, 46, -22], CREAM, 2); for (const s of [-1, 1]) { k.tower(s * 13.5, 1, 9, 33, P, { taper: 0.05 }); k.chhatri(s * 13.5, -32, 9, CREAM, P); k.tower(s * 45, 1, 12, 30, P, { taper: 0.05 }); k.chhatri(s * 45, -29, 11, CREAM, P); }
  },
  // ---- Udaipur ----
  citypalaceudaipur(k) {
    const W = "#f6ead2", Y = "#ecd6ae", D = "#7a6048", c = k.ctx;
    k.box(-52, 5, 104, 12, "#d9c194", 0); k.arcade(-50, 5, 100, 8, 22, D, "point");
    const part = (x, w, h, col, cols, rows) => { k.box(x, -6, w, h, col, 2); k.windows(x + 1, -7, w - 2, h - 2, cols, rows, D, "cusp", 0.55); k.rect(x - 0.8, -5 - h, w + 1.6, 1.4, "#ffffff"); };
    part(-50, 16, 20, Y, 5, 3); part(-34, 15, 25, W, 5, 4); part(-19, 20, 29, Y, 6, 4); part(1, 15, 32, W, 5, 5); part(16, 18, 26, Y, 6, 4); part(34, 16, 21, W, 5, 3);
    for (const [x, h] of [[-50, 25], [-34, 30], [-19, 34], [1, 37], [16, 34], [34, 29], [50, 25]]) { k.tower(x, -4, 6.4, h, shade(W, -0.03), { taper: 0.08 }); k.chhatri(x, -4 - h, 7.6, "#ffffff", W, "rib"); }
    for (const [x, y] of [[-42, -28], [-27, -33], [-9, -37], [8, -40], [25, -34], [42, -29]]) k.chhatri(x, y, 6, "#ffffff", W, "rib");
    for (const x of [-26, -9, 9, 25]) { k.box(x - 3, -12, 6, 7, "#ffffff"); k.windows(x - 2.6, -12, 5.2, 6, 3, 1, D, "cusp", 0.6); k.dome(x, -19, 2.8, W, "rib", { top: 1.5, lotus: false }); }
    k.flag(8, -48, 11, "#e2572b"); for (const [x, y] of [[-46, 9], [-30, 10], [30, 10], [46, 9]]) k.tree(x, y, 5, "#7c9a52");
    c.lineWidth = k.line;
  },
  lakepalace(k) { island(k, (y) => {
    k.box(-44, y, 88, 11, WHITE, 7); k.arcade(-43, y, 86, 7.6, 19, "#a4937c", "cusp"); k.rect(-45, y - 10, 90, 1.6, "#ffffff"); k.box(-28, y - 13, 56, 9, WHITE, 3); k.windows(-27, y - 13, 54, 9, 13, 1, "#a4937c", "cusp"); k.rect(-29, y - 21, 58, 1.4, "#ffffff");
    for (const [x, h, w] of [[-43, 13, 8], [43, 13, 8], [-27, 23, 8], [27, 23, 8], [0, 24, 11], [-14, 23, 6], [14, 23, 6]]) k.chhatri(x, y - h, w, "#ffffff", WHITE, "rib"); for (const x of [-36, -20, 21, 36]) k.tree(x, y - 13, 4.4, "#6f9450");
  }); },
  jagmandir(k) { island(k, (y) => {
    k.box(-42, y, 84, 7, CREAM, 8); k.arcade(-41, y, 82, 5, 17, "#a4865c", "cusp"); k.box(-13, y - 8, 26, 14, "#ecd0a0", 3); k.arcade(-12, y - 8, 24, 10, 5, "#8a6a44", "cusp"); k.rect(-14, y - 21, 28, 1.6, WHITE); k.dome(0, y - 25, 9, "#e9c893", "onion"); for (const x of [-12, 12]) k.chhatri(x, y - 24, 6, WHITE, "#ecd0a0");
    for (const x of [-38, 38]) k.chhatri(x, y - 8, 9, WHITE, CREAM); for (const x of [-30, -22, 21, 29]) k.palm(x, y - 7, 17); for (let i = 0; i < 6; i++) { const x = i < 3 ? -36 + i * 9 : 17 + (i - 3) * 9; k.elephant(x, y + 5, 8, "#efe6d6", "#d9c4a0"); }
  }); },
  jagdish(k) {
    k.steps(-20, 8, 40, 14, 7, "#e6d7ba", 8); k.box(-26, -5, 52, 7, "#e8dcc2", 3); k.shikhara(9, -14, 26, 58, "#ecdfc6", { ribs: 7 }); k.box(-23, -12, 22, 17, "#efe3cb", 2); k.arcade(-22, -12, 20, 12, 3, DARK, "cusp"); k.poly([-25, -29, 1, -29, -4, -39, -12, -44, -20, -39], "#e6d7ba"); k.finial(-12, -44, 5); for (const x of [-10, 10]) k.elephant(x * 2.1, 8, 9, "#e9dec8", "#c8443c");
  },
  bagore(k) {
    k.steps(-46, 14, 92, 13, 6, "#e6d7ba", 3); k.box(-36, 1, 72, 26, WHITE, 5); k.windows(-35, 0, 70, 24, 11, 3, "#8a7156", "cusp"); k.rect(-37, -24, 74, 1.8, "#ffffff"); k.box(-14, 2, 28, 32, "#f1e2c4", 2); for (const x of [-9, 0, 9]) k.arch(x, 2, 7.4, x ? 15 : 18, "#6d5540", "cusp"); k.windows(-13, -17, 26, 12, 5, 1, "#8a7156", "cusp"); k.chhatri(0, -31, 9, "#ffffff", WHITE); for (const x of [-33, 33, -11, 11]) k.chhatri(x, Math.abs(x) > 20 ? -28 : -31, 7, "#ffffff", WHITE);
    for (const [x, c] of [[-30, "#d8433b"], [-24, "#e889a8"], [18, "#f2b134"], [26, "#3fa7a0"]]) k.person(x, 11, 8, c); k.boat(6, 20, 17, "#7a4a2c", { roof: "#e4574c" });
  },
  ropeway(k) {
    const c = k.ctx; c.beginPath(); c.moveTo(-50, 12); c.quadraticCurveTo(-30, -2, -14, -20); c.quadraticCurveTo(0, -34, 14, -22); c.quadraticCurveTo(30, -4, 50, 12); c.closePath(); k.finish("#a9ad6c"); for (const [x, y, r] of [[-30, 6, 6], [-18, -2, 6], [24, 2, 6], [34, 9, 6], [8, 6, 7], [-6, 8, 6]]) k.tree(x, y, r);
    k.box(-9, -23, 18, 9, WHITE, 2); k.arcade(-8, -23, 16, 7, 3, DARK, "cusp"); k.shikhara(3, -33, 9, 17, WHITE); k.stroke([-48, -2, -6, -31], k.ink, 1.2); k.stroke([-44, 12, -44, -6], "#5c6a77", 3); for (const [x, y, col] of [[-36, -9, "#e4574c"], [-20, -20, "#f2b134"]]) { k.stroke([x, y - 1, x, y + 2], k.ink); k.box(x - 3, y + 8, 6, 6, col); k.rect(x - 2, y + 6, 4, 2.4, "#dff0f2"); }
  },
  islandgarden(k) { island(k, (y) => {
    k.poly([-40, y, 40, y, 32, y - 12, -32, y - 12], "#bcc98a"); for (const [x, dy, r] of [[-30, -4, 6], [-20, -9, 5], [20, -9, 5], [31, -4, 6], [-11, -11, 5], [12, -11, 5]]) k.tree(x, y + dy, r); k.box(-9, y - 3, 18, 8, WHITE, 2); k.arcade(-8, y - 3, 16, 6, 4, "#8a7156", "cusp"); k.chhatri(0, y - 13, 9, "#ffffff", WHITE); for (const x of [-22, 22]) { k.stroke([x, y - 2, x, y - 15], "#ffffff", 2.6); k.oval(x, y - 2, 4, 1.4, "#79b7c9"); } k.palm(-36, y - 1, 16); k.palm(36, y - 1, 16);
  }); },
};
function island(k, draw) {
  const c = k.ctx; c.fillStyle = "rgba(255,255,255,.35)"; c.beginPath(); c.ellipse(0, 7, 54, 9, 0, 0, 7); c.fill(); k.box(-48, 6, 96, 6, "#d8c49c", 0); draw(0);
  c.strokeStyle = "rgba(255,255,255,.8)"; c.lineWidth = k.line * 1.7; c.beginPath(); for (const [x, y, w] of [[-44, 9, 14], [-16, 11, 18], [16, 10, 20]]) { c.moveTo(x, y); c.lineTo(x + w, y); } c.stroke();
}
