// Regions, beaches, wetlands of note and mountain ranges as places with a card like any other (ui/siteCard.js): a dashed ring (a
// range: an oval along its line) shows roughly where, a card says what it is. The card's own close button, a click on the map or
// Esc ends it. No DOM but the marker's canvas, so tests/test_search_js.py reads the lists in Node.
import { project } from "../ext/live/model.js";
import { esc, int } from "../format.js";
import { lang, pick, placeOf, toHindi } from "../i18n/index.js";
import { BEACHES, REGIONS, TOWNS } from "./regionList.js";

const muted = (s) => `<span class="muted">${s}</span>`;
const wikiUrl = (title) => `https://en.wikipedia.org/wiki/${encodeURI(title).replace(/'/g, "%27")}`;
export const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const TROPIC = 23.4364; // °N, https://en.wikipedia.org/wiki/Tropic_of_Cancer

// The Konkan Railway: its main stations from north to south, joined by straight lines (positions of transport.json, map km).
const KONKAN = [[883.2, 2214.5], [897.9, 2237.7], [908.8, 2298.4], [919.8, 2318], [899.3, 2377.5], [925.6, 2420.1], [933.4, 2462.7], [927.7, 2489.5], [938.2, 2506.9], [954.7, 2574.8], [975, 2625.8],
  [998.5, 2669.9], [999.2, 2683.3], [1011.8, 2720.5], [1027.5, 2763.2], [1030.8, 2794.2], [1032.9, 2833.1], [1035.2, 2836]];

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
  return [
    ...REGIONS.map(([name, hi, sub, also, lon, lat, r, en, inHindi, wiki]) => ({ id: slug(name), name, hi, sub, also, ...at(lon, lat), r, text: [en, inHindi], wiki })),
    ...TOWNS.map(([name, hi, what, state, also, lon, lat, m, en, inHindi, wiki]) => ({ id: slug(name), name, hi, sub: `${what} · ${state}`, also, ...at(lon, lat), r: 3, town: true,
      text: m ? [`${en} It lies about ${int(m)} m above the sea.`, `${inHindi} यह समुद्र तल से लगभग ${int(m)} मी ऊपर है।`] : [en, inHindi], wiki })),
    ...BEACHES.map(([name, hi, state, lon, lat, also, wiki]) => ({ id: slug(name), name, hi, sub: `Beach · ${state}`, also: [also, `${hi.replace(" बीच", "")} समुद्र तट`, "समुद्र तट"].filter(Boolean).join(", "),
      ...at(lon, lat), r: 4, beach: true, text: shore(state, lon), wiki })),
    // Length and ends: https://konkanrailway.com/salient_features
    { id: "konkan-railway", name: "Konkan Railway", hi: "कोंकण रेलवे", sub: "Railway line · Maharashtra, Goa and Karnataka", also: "konkan rail, konkan railways, कोंकण रेल", x: 925.6, y: 2420.1, r: 0, line: KONKAN, wiki: "Konkan_Railway",
      text: ["The railway down the west coast, 739 km from Roha in Maharashtra to Thokur near Mangaluru. The line here only joins its main stations.", "पश्चिमी तट की रेल लाइन, महाराष्ट्र के रोहा से मंगलुरु के पास ठोकुर तक 739 किमी। यहां की रेखा बस मुख्य स्टेशनों को जोड़ती है।"] },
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
  text: [`On the Ramsar Convention's list of wetlands of international importance since ${r.year}.`, `${r.year} से अंतरराष्ट्रीय महत्व की आर्द्रभूमियों की रामसर सूची में।`] }));

function boxOf(it) {
  if (it.line) {
    const ys = it.line.map((p) => p[1]), xs = it.line.map((p) => p[0]), tall = Math.max(...ys) - Math.min(...ys) > 300 ? 0 : 900; // the tropic: with the country round it
    return [Math.min(...xs), Math.min(it.y - tall, ...ys), Math.max(...xs), Math.max(it.y + tall, ...ys)];
  }
  const parts = (it.pieces || [it]).map((p) => {
    if (p.length_km == null) return [p.x - p.r, p.y - p.r, p.x + p.r, p.y + p.r];
    const a = p.length_km / 2, b = p.width_km / 2, c = Math.cos(p.angle), s = Math.sin(p.angle), w = Math.hypot(a * c, b * s), h = Math.hypot(a * s, b * c);
    return [p.x - w, p.y - h, p.x + w, p.y + h];
  });
  return [Math.min(...parts.map((b) => b[0])), Math.min(...parts.map((b) => b[1])), Math.max(...parts.map((b) => b[2])), Math.max(...parts.map((b) => b[3]))];
}

const rough = () => muted(pick("The ring shows roughly where it is.", "घेरा मोटे तौर पर जगह दिखाता है।"));
export function regionTip(it) {
  const hi = lang() === "hi", lines = [`<b>${esc(hi && it.hi ? it.hi : it.name)}</b> ${muted(esc((hi && toHindi(it.sub)) || it.sub))}`];
  if (it.text) lines.push(esc(pick(...it.text)));
  if (it.length) lines.push(esc(pick(`The whole range is about ${int(it.length)} km long.`, `पूरी पर्वतमाला लगभग ${int(it.length)} किमी लंबी है।`)));
  if (it.area) lines.push(esc(pick(`${it.area < 10 ? it.area.toFixed(1) : int(it.area)} km²`, `${it.area < 10 ? it.area.toFixed(1) : int(it.area)} वर्ग किमी`)));
  if (it.peak) lines.push(esc(pick(`Highest peak on this map: ${it.peak.name}, ${int(it.peak.elev_m)} m`, `इस नक्शे पर सबसे ऊंची चोटी: ${placeOf(it.peak.id, it.peak.name)}, ${int(it.peak.elev_m)} मी`)));
  if (!it.line) lines.push(rough());
  return lines.join("<br>");
}

/** The stand-in for a static layer that the card needs ("regions", "ranges" or "ramsar"), and the marker of the open one. */
export function installRegions(app) {
  if (app.regions) return app.regions;
  const items = regionItems(app.w.raw.projection);
  const card = (it) => ({ id: it.id, x: it.x, y: it.y, district: it.district, box: boxOf(it), ring: it, links: it.wiki ? [{ label: "Wikipedia", url: wikiUrl(it.wiki) }] : [] });
  const layer = (id, list) => ({ id, find: (k) => list().find((x) => x.id === k) || null, card, tooltip: regionTip });
  let ranges = null, wetlands = null;
  app.regions = {
    regions: layer("regions", () => items),
    ramsar: layer("ramsar", () => (wetlands ??= app.data.nature ? wetlandItems(app.data.nature, (a) => app.w.raw.states.find((s) => s.abbr === a)?.name || a) : null) || []),
    ranges: layer("ranges", () => (ranges ??= app.data.mountains ? rangeItems(app.data.mountains) : null) || []),
  };
  app.registerOverlay({
    id: "region", z: 62, space: "screen",
    draw(ctx, cam) {
      const it = app.siteCard?.current?.info?.ring;
      if (!it) return;
      const [x, y] = cam.toScreen(it.x, it.y), r = Math.max(14, (it.r || 0) * cam.scale);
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
