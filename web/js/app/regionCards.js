// Regions, beaches, wetlands of note and mountain ranges as places with a card like any other (ui/siteCard.js): a dashed ring (a
// range: an oval along its line) shows roughly where, a card says what it is. The card's own close button, a click on the map or
// Esc ends it. No DOM but the marker's canvas, so tests/test_search_js.py reads the lists in Node.
import { project } from "../ext/live/model.js";
import { esc, int } from "../format.js";
import { CIRCUITS_HI } from "./aliases.js";
import { lang, pick, placeOf, toHindi } from "../i18n/index.js";
import { cellsOf } from "./physio.js";
import { BEACHES, PVTG, REGIONS, TOWNS } from "./regionList.js";

const muted = (s) => `<span class="muted">${s}</span>`;
const wikiUrl = (title) => `https://en.wikipedia.org/wiki/${encodeURI(title).replace(/'/g, "%27")}`;
export const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const TROPIC = 23.4364; // °N, https://en.wikipedia.org/wiki/Tropic_of_Cancer

// The Konkan Railway: its main stations from north to south, joined by straight lines (positions of transport.json, map km).
const KONKAN = [[883.2, 2214.5], [897.9, 2237.7], [908.8, 2298.4], [919.8, 2318], [899.3, 2377.5], [925.6, 2420.1], [933.4, 2462.7], [927.7, 2489.5], [938.2, 2506.9], [954.7, 2574.8], [975, 2625.8],
  [998.5, 2669.9], [999.2, 2683.3], [1011.8, 2720.5], [1027.5, 2763.2], [1030.8, 2794.2], [1032.9, 2833.1], [1035.2, 2836]];

const KALKA = [[1322.3, 847.4], [1337, 842], [1338.5, 840.1], [1341.5, 825.8], [1343, 821.8], [1345.1, 818.9]];
const NILGIRI = [[1257.2, 3029.2], [1241.7, 3023.8], [1236, 3019.5], [1232.4, 3019.3], [1231.6, 3016.7]];

// The ranges and plateaus of mountains.json: Hindi name, English Wikipedia article, the whole range's length (km) as that article has it.
// The outlines on the map cover only a part of a range, so without a published length the card gives none.
export const RANGES = {
  Himalayas: ["हिमालय", "Himalayas", 2400], "Eastern Ghats": ["पूर्वी घाट", "Eastern_Ghats", 1750], "Western Ghats": ["पश्चिमी घाट", "Western_Ghats", 1600], "Deccan Plateau": ["दक्कन का पठार", "Deccan_Plateau"],
  "Chota Nagpur Plateau": ["छोटा नागपुर का पठार", "Chota_Nagpur_Plateau"], "Vindhya Range": ["विंध्य पर्वतमाला", "Vindhya_Range", 1200], "Satpura Range": ["सतपुड़ा पर्वतमाला", "Satpura_Range"],
  Karakoram: ["काराकोरम", "Karakoram", 500], "Naga hills": ["नागा पहाड़ियां", "Naga_Hills"], "Khasi Hills": ["खासी पहाड़ियां", "Khasi_Hills"], "Aravalli Range": ["अरावली पर्वतमाला", "Aravalli_Range", 670], "Chin Hills": ["चिन पहाड़ियां", "Chin_Hills"],
};

// One sentence for a beach: which water it is on. The islands lie between two seas, so there it is the islands.
const shore = (state, lon) => /Islands/.test(state) ? ["A sandy shore in the Andaman and Nicobar Islands.", "अंडमान और निकोबार द्वीपों का रेतीला तट।"]
  : lon < 77.5 ? ["A sandy shore of the Arabian Sea, on India's west coast.", "भारत के पश्चिमी तट पर, अरब सागर का रेतीला किनारा।"] : ["A sandy shore of the Bay of Bengal, on India's east coast.", "भारत के पूर्वी तट पर, बंगाल की खाड़ी का रेतीला किनारा।"];

/** Every region and beach: [{id, name, hi, sub, also, x, y, r (km), text: [en, hi], wiki, beach?, line?}]. `projection`: world.json's. */
export function regionItems(projection) {
  const at = (lon, lat) => project(projection, lon, lat);
  const line = Array.from({ length: 60 }, (_, k) => { const p = at(68.5 + k * 0.43, TROPIC); return [p.x, p.y]; });
  const noon = Array.from({ length: 60 }, (_, k) => { const p = at(82.5, 6 + k * 0.52); return [p.x, p.y]; });
  return [
    ...REGIONS.map(([name, hi, sub, also, lon, lat, r, en, inHindi, wiki]) => ({ id: slug(name), name, hi, sub, also, ...at(lon, lat), r, text: PVTG.has(name) ? [`${en} One of the 75 Particularly Vulnerable Tribal Groups (PVTG).`, `${inHindi} यह 75 विशेष रूप से कमज़ोर जनजातीय समूहों (PVTG) में से एक है।`] : [en, inHindi], wiki, pvtg: PVTG.has(name) })),
    ...TOWNS.map(([name, hi, what, state, also, lon, lat, m, en, inHindi, wiki]) => ({ id: slug(name), name, hi, sub: `${what} · ${state}`, also, ...at(lon, lat), r: 3, town: true,
      text: m ? [`${en} It lies about ${int(m)} m above the sea.`, `${inHindi} यह समुद्र तल से लगभग ${int(m)} मी ऊपर है।`] : [en, inHindi], wiki })),
    ...BEACHES.map(([name, hi, state, lon, lat, also, wiki]) => ({ id: slug(name), name, hi, sub: `Beach · ${state}`, also: [also, `${hi.replace(" बीच", "")} समुद्र तट`, "समुद्र तट"].filter(Boolean).join(", "),
      ...at(lon, lat), r: 4, beach: true, text: shore(state, lon), wiki })),
    // https://en.wikipedia.org/wiki/Kalka–Shimla_Railway and https://en.wikipedia.org/wiki/Nilgiri_Mountain_Railway: each line joins its stations of transport.json.
    { id: "kalka-shimla-railway", name: "Kalka–Shimla Railway", hi: "कालका–शिमला रेलवे", sub: "Mountain railway · Haryana and Himachal Pradesh", also: "kalka shimla train, kalka shimla toy train, shimla toy train, toy train shimla, shimla railway, कालका शिमला रेल, कालका शिमला टॉय ट्रेन, शिमला टॉय ट्रेन", x: 1337, y: 842, r: 0, line: KALKA, wiki: "Kalka–Shimla_Railway",
      text: ["A narrow-gauge line of about 96 km up to Shimla, opened in 1903. It is a part of the World Heritage Site Mountain Railways of India. The line here only joins its main stations.", "शिमला तक की लगभग 96 किमी लंबी छोटी लाइन, 1903 में खुली। यह विश्व धरोहर स्थल 'भारत की पर्वतीय रेल' का हिस्सा है। यहां की रेखा बस मुख्य स्टेशनों को जोड़ती है।"] },
    { id: "nilgiri-mountain-railway", name: "Nilgiri Mountain Railway", hi: "नीलगिरि पर्वतीय रेलवे", sub: "Mountain railway · Tamil Nadu", also: "ooty toy train, nilgiri toy train, ooty train, ऊटी टॉय ट्रेन, नीलगिरि रेल", x: 1241.7, y: 3023.8, r: 0, line: NILGIRI, wiki: "Nilgiri_Mountain_Railway",
      text: ["The only rack railway in India, 46 km from Mettupalayam to Udhagamandalam (Ooty). It is a part of the World Heritage Site Mountain Railways of India. The line here only joins its main stations.", "भारत की अकेली दांतेदार पटरी वाली रेल, मेट्टुपालयम से उदगमंडलम (ऊटी) तक 46 किमी। यह विश्व धरोहर स्थल 'भारत की पर्वतीय रेल' का हिस्सा है। यहां की रेखा बस मुख्य स्टेशनों को जोड़ती है।"] },
    // Length and ends: https://konkanrailway.com/salient_features
    { id: "konkan-railway", name: "Konkan Railway", hi: "कोंकण रेलवे", sub: "Railway line · Maharashtra, Goa and Karnataka", also: "konkan rail, konkan railways, कोंकण रेल", x: 925.6, y: 2420.1, r: 0, line: KONKAN, wiki: "Konkan_Railway",
      text: ["The railway down the west coast, 739 km from Roha in Maharashtra to Thokur near Mangaluru. The line here only joins its main stations.", "पश्चिमी तट की रेल लाइन, महाराष्ट्र के रोहा से मंगलुरु के पास ठोकुर तक 739 किमी। यहां की रेखा बस मुख्य स्टेशनों को जोड़ती है।"] },
    // https://en.wikipedia.org/wiki/Indian_Standard_Time
    { id: "standard-meridian", name: "Standard meridian, 82°30′ E", hi: "मानक याम्योत्तर, 82°30′ पूर्व", sub: "Line at 82.5° E", also: "82.5, indian standard meridian, prime meridian of india, मानक देशांतर, मानक मध्याह्न रेखा", x: noon[36][0], y: noon[36][1], r: 0, line: noon, wiki: "Indian_Standard_Time",
      text: ["The whole of India keeps the time of this line, 5 hours 30 minutes ahead of Greenwich. It passes near Mirzapur in Uttar Pradesh.", "पूरा भारत इसी रेखा का समय मानता है, जो ग्रिनिच से 5 घंटे 30 मिनट आगे है। यह उत्तर प्रदेश के मिर्ज़ापुर के पास से गुज़रती है।"] },
    { id: "tropic-of-cancer", name: "Tropic of Cancer", hi: "कर्क रेखा", sub: "Line at 23.4° N", also: "kark rekha, कर्क रेखा", x: line[30][0], y: line[30][1], r: 0, line, wiki: "Tropic_of_Cancer",
      text: ["The sun stands right overhead here at noon on the June solstice, about 21 June.", "21 जून के आसपास, साल के सबसे लंबे दिन, दोपहर में सूरज यहां ठीक सिर पर होता है।"] },
  ];
}

/** The ranges of mountains.json by name, each with all its pieces, its box and the highest peak the map has in it. */
export function rangeItems(mountains) {
  const by = new Map();
  for (const r of mountains?.ranges || []) by.has(r.name) ? by.get(r.name).push(r) : by.set(r.name, [r]);
  return [...by.values()].map((pieces) => {
    const main = pieces.reduce((a, b) => (b.length_km > a.length_km ? b : a)), [hi, wiki, whole] = RANGES[main.name] || [];
    const inside = (p) => pieces.some((r) => {
      const c = Math.cos(r.angle), s = Math.sin(r.angle), dx = p.x - r.x, dy = p.y - r.y;
      return ((dx * c + dy * s) / (r.length_km / 2)) ** 2 + ((-dx * s + dy * c) / (r.width_km / 2)) ** 2 <= 1;
    });
    return { id: slug(main.name), name: main.name, hi, sub: main.kind === "plateau" ? "Plateau" : "Mountain range", x: main.x, y: main.y, r: main.length_km / 2, pieces, wiki, text: null,
      length: whole || null, peak: main.kind === "plateau" ? null : (mountains.peaks || []).find(inside) || null }; // the peaks are highest first
  });
}

/** India's Ramsar wetlands (nature.json `ramsar`): the ring is as big as the site, not its shape. */
export const wetlandItems = (nature, stateName) => (nature?.ramsar || []).map((r) => ({ ...r, sub: `Ramsar wetland · ${stateName(r.state)}`,
  r: r.area_km2 ? Math.max(1, Math.sqrt(r.area_km2 / Math.PI)) : 1.5, area: r.area_km2, wiki: "List_of_Ramsar_sites_in_India",
  // The total: https://en.wikipedia.org/wiki/List_of_Ramsar_sites_in_India, as of 16 October 2026; for the others no position was found (data/manual/README.md).
  text: [`On the Ramsar Convention's list of wetlands of international importance since ${r.year}. India had 103 such sites in October 2026; ${nature.ramsar.length} are on this map.`,
    `${r.year} से अंतरराष्ट्रीय महत्व की आर्द्रभूमियों की रामसर सूची में। अक्टूबर 2026 में भारत में ऐसे 103 स्थल थे; ${nature.ramsar.length} इस नक्शे पर हैं।`] }));

// The guided story of a circuit (ext/explore/storyData.js), where there is one.
const CIRCUIT_STORY = { jyotirlinga: "jyotirlingas", buddhist: "buddha" };
/** The pilgrimage circuits of heritage.json, each with its sites as a list of buttons on the card. */
export const circuitItems = (app) => (app.heritage?.circuits || []).map((c) => {
  const sites = app.heritage.members(c.id), xs = sites.map((s) => s.x), ys = sites.map((s) => s.y), off = c.unmapped?.length || 0;
  return { id: c.id, name: c.name, hi: CIRCUITS_HI[c.id], sub: "Pilgrimage circuit", sites, circuit: true, x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, r: 0,
    text: [`${int(sites.length)} places on this map${off ? `, and ${int(off)} it has no position for` : ""}. Choose one to go there.`, `इस नक्शे पर ${int(sites.length)} स्थल${off ? `, और ${int(off)} की जगह पता नहीं` : ""}। जाने के लिए कोई एक चुनें।`] };
}).filter((c) => c.sites.length);

function boxOf(it) {
  if (it.line) {
    const ys = it.line.map((p) => p[1]), xs = it.line.map((p) => p[0]), tall = Math.max(...ys) - Math.min(...ys) > 300 || Math.max(...xs) - Math.min(...xs) < 300 ? 0 : 900; // the tropic: with the country round it
    return [Math.min(...xs), Math.min(it.y - tall, ...ys), Math.max(...xs), Math.max(it.y + tall, ...ys)];
  }
  const parts = (it.pieces || [it]).map((p) => {
    if (p.length_km == null) return [p.x - p.r, p.y - p.r, p.x + p.r, p.y + p.r];
    const a = p.length_km / 2, b = p.width_km / 2, c = Math.cos(p.angle), s = Math.sin(p.angle), w = Math.hypot(a * c, b * s), h = Math.hypot(a * s, b * c);
    return [p.x - w, p.y - h, p.x + w, p.y + h];
  });
  return [Math.min(...parts.map((b) => b[0])), Math.min(...parts.map((b) => b[1])), Math.max(...parts.map((b) => b[2])), Math.max(...parts.map((b) => b[3]))];
}

const rough = () => muted(pick("The map shows roughly where it is.", "नक्शा मोटे तौर पर जगह दिखाता है।"));
export function regionTip(it) {
  const hi = lang() === "hi", lines = [`<b>${esc(hi && it.hi ? it.hi : it.name)}</b> ${muted(esc((hi && toHindi(it.sub)) || it.sub))}`];
  if (it.text) lines.push(esc(pick(...it.text)));
  if (it.length) lines.push(esc(pick(`The whole range is about ${int(it.length)} km long.`, `पूरी पर्वतमाला लगभग ${int(it.length)} किमी लंबी है।`)));
  if (it.area) lines.push(esc(pick(`${it.area < 10 ? it.area.toFixed(1) : int(it.area)} km²`, `${it.area < 10 ? it.area.toFixed(1) : int(it.area)} वर्ग किमी`)));
  if (it.peak) lines.push(esc(pick(`Highest peak on this map: ${it.peak.name}, ${int(it.peak.elev_m)} m`, `इस नक्शे पर सबसे ऊंची चोटी: ${placeOf(it.peak.id, it.peak.name)}, ${int(it.peak.elev_m)} मी`)));
  if (!it.line && !it.circuit) lines.push(rough());
  return lines.join("<br>");
}

/** The hexes of a great region, lit, with a line round them and its name in the middle. */
function drawCells(ctx, cam, it, cells) {
  const g = it.grid, inside = new Set(cells);
  ctx.beginPath();
  for (const i of cells) g.corners.forEach(([dx, dy], k) => { const p = cam.toScreen(g.cx(i) + dx, g.cy(i) + dy); k ? ctx.lineTo(...p) : ctx.moveTo(...p); });
  ctx.fillStyle = "rgba(255,207,77,.3)";
  ctx.fill();
  ctx.beginPath();
  for (const i of cells) for (let k = 0; k < 6; k++) if (!inside.has(g.neighbour(i, k))) for (const [m, to] of [[k, "moveTo"], [(k + 1) % 6, "lineTo"]]) ctx[to](...cam.toScreen(g.cx(i) + g.corners[m][0], g.cy(i) + g.corners[m][1]));
  for (const [w, c] of [[5, "rgba(10,10,14,.6)"], [2.2, "#ffcf4d"]]) { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); }
  if (it.pieces) return; // the map writes a range's name along it
  const name = lang() === "hi" ? it.hi : it.name, [x, y] = cam.toScreen(it.x, it.y);
  Object.assign(ctx, { font: "600 17px Georgia, serif", textAlign: "center", lineWidth: 4, lineJoin: "round", strokeStyle: "rgba(10,10,14,.85)" });
  ctx.strokeText(name, x, y);
  ctx.fillStyle = "#ffe9b0";
  ctx.fillText(name, x, y);
}

/** … and the box they fill. */
function boxOfCells({ grid, cells }) {
  const xs = cells.map((i) => grid.cx(i)), ys = cells.map((i) => grid.cy(i));
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** The stand-in for a static layer that the card needs ("regions", "ranges" or "ramsar"), and the marker of the open one. */
export function installRegions(app) {
  const lit = (it) => { it.grid = app.w.grid; return (it.cells ??= (!it.circuit && cellsOf(app.w, it.name)) || []); };
  if (app.regions) return app.regions;
  const items = regionItems(app.w.raw.projection);
  const MOST = 30; // the Divya Desams are 105
  const members = (it) => it.sites?.slice(0, MOST).map((s) => ({ label: placeOf(s.id, s.name), run: () => app.openSite("heritage", s.id, { fly: true, focus: true }) }));
  const story = (it) => (it.circuit && CIRCUIT_STORY[it.id] ? [{ label: "Guided story", icon: "explore", run: () => app.explore?.stories.open(CIRCUIT_STORY[it.id]) }] : []);
  const card = (it) => ({ list: members(it), more: Math.max(0, (it.sites?.length || 0) - MOST), actions: story(it), id: it.id, x: it.x, y: it.y, district: it.district, box: lit(it).length ? boxOfCells(it) : boxOf(it), ring: it, links: it.wiki ? [{ label: "Wikipedia", url: wikiUrl(it.wiki) }] : [] });
  const layer = (id, list) => ({ id, find: (k) => list().find((x) => x.id === k) || null, card, tooltip: regionTip });
  let ranges = null, wetlands = null, marked = null;
  app.regions = {
    /** Draws a region's line or ring without its card, for a lesson; null ends it. */
    mark(id) { marked = id ? items.find((x) => x.id === id) || null : null; app.requestDraw(); },
    regions: layer("regions", () => items),
    circuits: layer("circuits", () => circuitItems(app)),
    ramsar: layer("ramsar", () => (wetlands ??= app.data.nature ? wetlandItems(app.data.nature, (a) => app.w.raw.states.find((s) => s.abbr === a)?.name || a) : null) || []),
    ranges: layer("ranges", () => (ranges ??= app.data.mountains ? rangeItems(app.data.mountains) : null) || []),
  };
  app.registerOverlay({
    id: "region", z: 62, space: "screen",
    draw(ctx, cam) {
      const it = app.siteCard?.current?.info?.ring || marked;
      if (!it || it.circuit) return; // the sites of a circuit wear their own rings and names
      const [x, y] = cam.toScreen(it.x, it.y), r = Math.max(14, (it.r || 0) * cam.scale);
      const cells = lit(it);
      if (cells.length) return drawCells(ctx, cam, it, cells);
      ctx.beginPath();
      if (it.line) it.line.forEach((p, k) => { const [a, b] = cam.toScreen(...p); k ? ctx.lineTo(a, b) : ctx.moveTo(a, b); });
      else if (it.pieces) for (const p of it.pieces) {
        const [px, py] = cam.toScreen(p.x, p.y), a = (p.length_km / 2) * cam.scale, b = Math.max(10, (p.width_km / 2) * cam.scale);
        ctx.moveTo(px + a * Math.cos(p.angle), py + a * Math.sin(p.angle));
        ctx.ellipse(px, py, a, b, p.angle, 0, Math.PI * 2);
      } else ctx.arc(x, y, r, 0, Math.PI * 2);
      if (it.pieces) { ctx.fillStyle = "rgba(255,207,77,.13)"; ctx.fill(); }
      ctx.setLineDash([9, 6]);
      for (const [w, c] of [[6, "rgba(10,10,14,.6)"], [2.5, "#ffcf4d"]]) { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); }
      ctx.setLineDash([]);
      if (it.pieces) return; // the map writes a range's name along it
      const name = lang() === "hi" ? it.hi : it.name;
      ctx.font = "600 17px Georgia, serif";
      ctx.textAlign = "center";
      ctx.lineWidth = 4;
      ctx.lineJoin = "round";
      ctx.strokeStyle = "rgba(10,10,14,.85)";
      const ty = it.line ? cam.toScreen(...it.line[it.line.length >> 1])[1] - 12 : y - r - 10 > 90 ? y - r - 10 : y;
      ctx.strokeText(name, x, ty);
      ctx.fillStyle = "#ffe9b0";
      ctx.fillText(name, x, ty);
    },
  });
  return app.regions;
}
