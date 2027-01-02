// The "My district" poster, 1080×1920: where the district lies in India, its shape, its best ranks, a fact, and a QR code that
// opens it on the map. The outlines are those of the map to print (outlines.json: India's official boundary).
import { emblem, siteLabel } from "../../app/share.js";
import { pick, placeName } from "../../i18n/index.js";
import { rankText } from "./posterModel.js";
import { qrCode } from "./qr.js";
import { DIM, frame, GOLD, ground, INK, linesOf, rule, SANS, SERIF, SHAPES, write } from "./shapes.js";

// How the poster says where its ranks are from (sources.json ids). The census's tables are one source to a reader.
const SOURCES = { census: pick("Census of India", "भारत की जनगणना"), nfhs5: "NFHS-5", nfhs6: "NFHS-6", niti: pick("NITI Aayog", "नीति आयोग"), des: pick("Ministry of Agriculture", "कृषि मंत्रालय"), worldcover: "ESA WorldCover", cru: "CRU TS" };
const sourceNames = (ids) => [...new Set(ids.filter(Boolean).map((id) => SOURCES[Object.keys(SOURCES).find((s) => id.startsWith(s))]).filter(Boolean))];

const M = 56, [W, H] = SHAPES.tall;

/** Draws `rings` (or open lines) with `box` [x0, y0, x1, y1] fitted into the frame [x, y, w, h]. Returns the path and the placing. */
function place(box, [x, y, w, h]) {
  const s = Math.min(w / (box[2] - box[0]), h / (box[3] - box[1])), dx = x + (w - (box[2] - box[0]) * s) / 2 - box[0] * s, dy = y + (h - (box[3] - box[1]) * s) / 2 - box[1] * s;
  const path = (lines) => { const p = new Path2D(); for (const l of lines) l.forEach(([a, b], i) => p[i ? "lineTo" : "moveTo"](a * s + dx, b * s + dy)); return p; };
  return { path, at: (a, b) => [a * s + dx, b * s + dy], s };
}

function drawQr(ctx, text, x, y, size) {
  const m = qrCode(text), n = m.length + 8, px = Math.floor(size / n), off = Math.floor((size - px * m.length) / 2); // whole pixels, and four modules of white around
  ctx.fillStyle = "#fff";
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = "#0b1420";
  m.forEach((r, i) => r.forEach((on, j) => on && ctx.fillRect(x + off + j * px, y + off + i * px, px, px)));
}

/** spec: {name, state, shapes (posterModel.js shapesOf), ranks (bestRanks), fact (posterFact) or null, url, estimate: bool, counted: bool} */
export function drawPoster(spec) {
  const cv = document.createElement("canvas"), ctx = cv.getContext("2d"), { shapes } = spec;
  cv.width = W; cv.height = H;
  ground(ctx, 0, 0, W, H);

  // --- the name
  emblem(ctx, M + 28, 76, 28);
  write(ctx, pick("MY DISTRICT", "मेरा ज़िला"), M + 74, 88, { size: 34, weight: "bold", color: GOLD });
  write(ctx, placeName(spec.name), M, 188, { size: 92, max: W - 2 * M });
  write(ctx, placeName(spec.state), M, 244, { size: 40, max: W - 2 * M, color: GOLD });
  rule(ctx, M, 272, W - 2 * M);

  // --- where it lies, and its shape
  const india = place(shapes.box, [M - 16, 332, 590, 606]), land = india.path(shapes.india), here = india.path(shapes.district);
  ctx.lineJoin = "round";
  ctx.fillStyle = "#40566c"; ctx.fill(land, "evenodd");
  ctx.strokeStyle = "rgba(17,26,37,.75)"; ctx.lineWidth = 1.2; ctx.stroke(india.path(shapes.states));
  ctx.strokeStyle = DIM; ctx.lineWidth = 2; ctx.stroke(land);
  ctx.fillStyle = "#ffb52e"; ctx.fill(here, "evenodd");
  ctx.strokeStyle = "#ffb52e"; ctx.lineWidth = 2; ctx.stroke(here);
  const b = shapes.districtBox, [cx, cy] = india.at((b[0] + b[2]) / 2, (b[1] + b[3]) / 2), r = Math.max(20, (Math.hypot(b[2] - b[0], b[3] - b[1]) / 2) * india.s + 10);
  const X = 828, Y = 560, R = 190; // the round window with the district alone
  const d = Math.hypot(X - cx, Y - cy), a = Math.atan2(Y - cy, X - cx), turn = Math.acos((r - R) / d);
  ctx.strokeStyle = "rgba(236,208,142,.55)"; ctx.lineWidth = 2;
  for (const t of [a - turn, a + turn]) { ctx.beginPath(); ctx.moveTo(cx + r * Math.cos(t), cy + r * Math.sin(t)); ctx.lineTo(X + R * Math.cos(t), Y + R * Math.sin(t)); ctx.stroke(); }
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.arc(X, Y, R, 0, 7); ctx.fillStyle = "#16222f"; ctx.fill(); ctx.stroke();
  const half = R * 0.68, own = place(b, [X - half, Y - half, 2 * half, 2 * half]).path(shapes.district);
  ctx.fillStyle = "#ffb52e"; ctx.fill(own, "evenodd");
  ctx.strokeStyle = "#fff3cf"; ctx.lineWidth = 2; ctx.stroke(own);

  // --- its best ranks
  let y = 980;
  const ranks = spec.farm ? spec.ranks.slice(0, 1) : spec.ranks;
  if (spec.farm) { // most people farm here: what they grow and the water come first
    write(ctx, pick("A farming district", "खेती का ज़िला"), M, y, { size: 34, color: GOLD });
    y += 22;
    const tall = spec.farm.length * 50 + 20;
    ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(M, y, W - 2 * M, tall);
    ctx.fillStyle = "#ffb52e"; ctx.fillRect(M, y, 6, tall);
    spec.farm.forEach(([what, text], i) => {
      write(ctx, what, M + 30, y + 46 + i * 50, { size: 28, font: SANS, color: GOLD, max: 190 });
      write(ctx, text, M + 236, y + 46 + i * 50, { size: 32, max: W - 2 * M - 256 });
    });
    y += tall + 46;
  }
  write(ctx, pick("Where it ranks best", "इसके सबसे अच्छे स्थान"), M, y, { size: 34, color: GOLD });
  y += 22;
  if (!spec.ranks.length) write(ctx, spec.counted ? pick("In none of our figures is it in the upper half.", "हमारे किसी आंकड़े में यह ऊपरी आधे में नहीं है।") : pick("No figures: the census could not count here.", "आंकड़े नहीं हैं: यहां जनगणना नहीं हो सकी।"), M, y + 50, { size: 30, font: SANS, max: W - 2 * M });
  for (const k of ranks) {
    ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(M, y, W - 2 * M, 104);
    ctx.fillStyle = "#ffb52e"; ctx.fillRect(M, y, 6, 104);
    write(ctx, `#${k.n}`, M + 104, y + 70, { size: 54, weight: "bold", color: "#ffb52e", align: "center", max: 160 });
    write(ctx, k.label, M + 200, y + 46, { size: 34, max: W - 2 * M - 220 });
    write(ctx, `${rankText(k, spec.state)}  ·  ${k.approx ? "≈ " : ""}${k.value} (${k.year})`, M + 200, y + 84, { size: 26, font: SANS, color: DIM, max: W - 2 * M - 220 });
    y += 116;
  }

  // --- a fact
  if (spec.fact) {
    const top = 1404, text = spec.fact.name ? `${placeName(spec.fact.name)}: ${spec.fact.text}` : spec.fact.text;
    write(ctx, pick("Did you know?", "क्या आप जानते हैं?"), M, top, { size: 34, color: GOLD });
    let size = 32, lines;
    do { ctx.font = `${size}px ${SERIF}`; lines = linesOf(ctx, text, W - 2 * M); } while (lines.length * size * 1.35 > 176 && --size > 18);
    lines.forEach((l, i) => write(ctx, l, M, top + 12 + (i + 1) * size * 1.35, { size }));
  }

  // --- the way to the map
  const q = 250, qy = 1606;
  rule(ctx, M, qy - 20, W - 2 * M);
  drawQr(ctx, spec.url, M, qy, q);
  const tx = M + q + 32, room = W - M - tx;
  write(ctx, pick("Scan to open it on the map", "नक्शे पर देखने के लिए स्कैन करें"), tx, qy + 44, { size: 38, max: room });
  write(ctx, siteLabel(), tx, qy + 92, { size: 32, weight: "bold", color: GOLD, max: room });
  const notes = [`${pick("Sources", "स्रोत")}: ${[...sourceNames([...ranks.map((k) => k.source), spec.farm && "des", spec.farm && "cru", spec.fact && !spec.fact.name ? "census" : ""]), spec.fact?.source, "geoBoundaries"].filter(Boolean).join(", ")}${pick(".", "।")}`,
    [pick("Districts of 2021.", "2021 के ज़िले।"), spec.ranks.some((k) => k.approx) && pick("≈ an estimate: its borders changed after 2011.", "≈ अनुमान: इसकी सीमाएं 2011 के बाद बदलीं।")].filter(Boolean).join(" ")];
  ctx.font = `20px ${SANS}`;
  notes.flatMap((n) => linesOf(ctx, n, room)).forEach((l, i) => write(ctx, l, tx, qy + 136 + i * 27, { size: 20, font: SANS, color: DIM }));
  frame(ctx, W, H);
  return cv;
}
