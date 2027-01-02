// The Almanac: what every number means and exactly where it comes from.
import { resolveTables } from "../terrain.js";
import { esc, int, USD_NOTE, USD_RATE } from "../format.js";
import { parseHex, luminance } from "../color.js";
import { icon, glyph } from "./icon.js";
import { lang, pick } from "../i18n/index.js";
import { glossaryHtml, glossaryIntro } from "../app/glossary.js";
import { CHECKED, statusOf } from "../app/sourceStatus.js";

const COVER_ICON = { forest_deciduous: "l-forest", forest_evergreen: "l-forest", forest_mixed: "l-forest", cropland: "l-farmland", pasture: "l-farmland", urban: "l-developed", mangrove: "l-forest" };
// Glyph colour that reads on a resource medallion (dark on light faces such as nuclear yellow or silver).
const inkOn = (hex) => {
  try { return /^#[0-9a-f]{6}$/i.test(hex || "") && luminance(parseHex(hex)) > 0.4 ? "#1c1710" : "#f8f0d8"; } catch { return "#f8f0d8"; }
};
const CATEGORY = { energy: "Energy", mineral: "Minerals", agri: "Agriculture", industry: "Factories" };

// The Almanac's list of water bodies, from waters.json (ext/waters model).
function watersPage(m) {
  const big = m.lakes.filter((l) => l.name).slice(0, 12), long = [...new Map(m.rivers.filter((r) => r.full).map((r) => [r.name, r])).values()].sort((a, b) => b.full - a.full).slice(0, 12);
  const tall = m.dams.filter((d) => d.name && d.height_m).sort((a, b) => b.height_m - a.height_m).slice(0, 12);
  const area = m.lakes.reduce((a, l) => a + l.area, 0);
  const list = (title, rows) => `<table><tr><th colspan="2">${title}</th></tr>${rows.map(([a, b]) => `<tr><td><b>${esc(a)}</b></td><td>${esc(b)}</td></tr>`).join("")}</table>`;
  return `<p>Over the hexes the map draws ${int(m.lakes.length)} lakes, tanks and reservoirs of 10 hectares or more in their real outlines
      (${int(area)} km² together), and ${int(m.rivers.filter((r) => r.name).length)} named rivers. Smaller ones appear as you zoom in. They change no
      hex. Most lake outlines date from about 2000, and the lengths below are the published ones of the whole river, also where it runs outside India.</p>
      ${list("Largest named lakes and reservoirs", big.map((l) => [l.name, `${int(l.area)} km²`]))}
      ${list("Longest rivers, source to mouth", long.map((r) => [r.name, `${int(r.full)} km`]))}
      <p>${int(m.dams.length)} dams and barrages are marked, the most prominent first. This is what volunteers have recorded in Wikidata and
      OpenStreetMap, not a full register: India has several thousand large dams.</p>
      ${list("Tallest dams, of those with a known height", tall.map((d) => [d.name, `${int(d.height_m)} m${d.building ? " (under construction)" : ""}`]))}`;
}

// The Almanac's list of peaks and passes, from mountains.json (ext/mountains model).
function mountainsPage(m) {
  const list = (title, rows) => `<table><tr><th colspan="2">${title}</th></tr>${rows.map(([a, b]) => `<tr><td><b>${esc(a)}</b></td><td>${esc(b)}</td></tr>`).join("")}</table>`;
  const states = new Set(m.peaks.map((p) => p.state));
  return `<p>The map marks ${int(m.peaks.length)} named peaks and hills in ${states.size} states and territories, and ${int(m.passes.length)}
      mountain passes: those with a Wikipedia article, from Wikidata, where volunteers keep them. Their heights can differ by a few
      metres from the Survey of India's, and many passes have none. The names of ${m.ranges.length} ranges and plateaus are written
      along them, where Natural Earth's cartographers placed them.</p>
      ${list("Highest peaks", m.peaks.slice(0, 12).map((p) => [p.name, `${int(p.elev_m)} m`]))}
      ${list("Highest passes", m.passes.filter((p) => p.elev_m != null).slice(0, 8).map((p) => [p.name, `${int(p.elev_m)} m`]))}`;
}

// The Almanac's page on protected areas, forests, animals and zoos, from nature.json (ext/nature model). The national total
// (1,134 protected areas, February 2025) is the Wildlife Institute of India's ENVIS table,
// https://wiienvis.nic.in/Database/Protected_Area_854.aspx (Internet Archive capture of 13 January 2026).
const AREA_NAMES = { tiger_reserve: "tiger reserves", national_park: "national parks", wildlife_sanctuary: "wildlife sanctuaries",
  biosphere_reserve: "biosphere reserves", elephant_reserve: "elephant reserves", conservation_reserve: "conservation reserves",
  community_reserve: "community reserves" };
function naturePage(m) {
  const list = (title, rows) => `<table><tr><th colspan="2">${title}</th></tr>${rows.map(([a, b]) => `<tr><td><b>${esc(a)}</b></td><td>${b}</td></tr>`).join("")}</table>`;
  const count = {};
  for (const a of m.areas) count[a.kind] = (count[a.kind] || 0) + 1;
  const one = (k) => AREA_NAMES[k].replace(/ies$/, "y").replace(/s$/, ""); // "sanctuaries" → "sanctuary"
  const kinds = Object.keys(AREA_NAMES).filter((k) => count[k]).map((k) => `${int(count[k])} ${count[k] === 1 ? one(k) : AREA_NAMES[k]}`);
  const parks = m.areas.filter((a) => a.kind === "national_park").slice(0, 10);
  const zoos = m.zoos.filter((z) => z.kind !== "park").length;
  return `<p>The map draws the outlines of ${kinds.join(", ")} as mapped by OpenStreetMap's volunteers, and ${int(m.forests.length)}
      named forests (${int(m.forests.filter((f) => f.reserved).length)} of them reserved or protected forests). Most of India's forest has
      no name on the map: the Tree cover lens shows all of it. The Wildlife Institute of India counted 1,134 national parks, sanctuaries and
      conservation and community reserves in February 2025, so some are missing here, and a few outlines are rough.</p>
      ${list("Largest national parks, as mapped", parks.map((a) => [a.name, `${int(a.area)} km²`]))}
      <p>Animals: where ${m.animals.length} of India's best-known wild animals have been seen since 2000, from records shared on GBIF
      under open licences (observations only; most of iNaturalist's records carry a non-commercial licence and are left out). A protected
      area lists the animals with at least one record inside it, so an animal missing from a park may still live there. Search an
      animal's name to see where it has been seen.</p>
      ${list("Animals", m.animals.map((a) => [`${a.sign} ${a.name}`, a.areas ? `${int(a.records)} records · ${int(a.areas)} protected areas` : `${int(a.records)} records, none inside a mapped park`]))}
      <p>${int(zoos)} zoos, safari parks and botanical gardens and ${int(m.zoos.length - zoos)} city parks of 5 hectares or more are
      marked from OpenStreetMap.</p>`;
}

// The Almanac's page on pilgrimage and heritage sites, from heritage.json (ext/heritage model).
function heritagePage(m) {
  const list = (title, rows) => `<table><tr><th colspan="2">${title}</th></tr>${rows.map(([a, b]) => `<tr><td><b>${esc(a)}</b></td><td>${b}</td></tr>`).join("")}</table>`;
  const count = new Map();
  for (const s of m.sites) count.set(s.kind, (count.get(s.kind) || 0) + 1);
  const kinds = Object.entries(m.kinds).filter(([k]) => count.get(k)).sort((a, b) => count.get(b[0]) - count.get(a[0]));
  const asi = m.sites.filter((s) => s.asi).length;
  return `<p>The map marks ${int(m.sites.length)} sacred places, temples, mosques, dargahs, gurdwaras, churches, Jain and Buddhist sites, forts,
      palaces and monuments: every one inside India's official boundary that has an article in the English Wikipedia, and the
      ${int(asi)} that carry the Archaeological Survey of India's monument number in Wikidata. Places of worship are coloured by
      faith; forts, palaces, tombs and other monuments are drawn in stone. The best known (with articles in the most Wikipedias)
      show first; more appear as you zoom in. The 45 World Heritage Sites are drawn as wonders.</p>
      <p>This is what Wikidata's volunteers have recorded, not a register: many village temples and shrines have no article, and
      some positions are rough.</p>
      ${list("Sites by kind", kinds.map(([k, v]) => [v.label, int(count.get(k))]))}
      <h4>Pilgrimage circuits</h4>
      <p>Sites on a circuit wear a gold ring. Search a circuit's name to see only its sites; Esc shows all again.</p>
      ${m.circuits.map((c) => {
        const head = `${esc(c.name)} <span class="muted">(${esc(c.faith)}; <a href="${esc(c.source)}" target="_blank" rel="noopener">Wikipedia</a>)</span>`;
        const off = c.unmapped.map((u) => [u.name, `<span class="muted">not on the map: ${esc(u.why)}</span>`]);
        if (c.sites.length > 15) { // the Divya Desams: names only
          return `${list(head, [[`${int(c.sites.length)} on the map`, c.sites.map((s) => `<span>${esc(s.name)}</span>`).join(", ")]])}${off.length ? list("", off) : ""}`;
        }
        return list(head, [...c.sites.map((s) => [s.name, esc(s.label)]), ...off]);
      }).join("")}
      <p>Places of the pilgrimage list that are not drawn: Mount Kailash, Lake Mansarovar (Tibet), Muktinath (Nepal) and Hinglaj
      (Pakistan's Balochistan) lie outside India's official boundary. The sacred rivers (Ganga, Yamuna, Narmada, Saraswati,
      Godavari, Kaveri) are drawn with the water.</p>
      ${list("Best-known sites", m.sites.slice(0, 15).map((s) => [s.name, `${esc(s.label)} · ${int(s.sitelinks)} Wikipedias`]))}`;
}

export function initPedia(data) {
  const modal = document.getElementById("pedia");
  const card = modal.querySelector(".modal-card");
  const nav = document.getElementById("pedia-nav");
  const body = document.getElementById("pedia-body");
  const srcName = (id) => data.sources?.find((s) => s.id === id)?.title || id || "";
  let restoreFocus = null;

  const h2 = (ic, fb, text) => `<h2>${icon(ic, fb, { size: 24 })}<span>${esc(text)}</span></h2>`;

  const statusHtml = (id) => {
    const t = statusOf(id, data.counties?.());
    return t ? `<p class="src-status" data-en lang="${lang()}">${t.covers ? `<span><b>${pick("Covers", "दायरा")}:</b> ${esc(t.covers)}</span>` : ""}<span class="k-${t.kind}"><b>${pick("Newer edition", "नया संस्करण")}:</b> ${esc(t.edition)}${
      t.url ? ` <a href="${esc(t.url)}" target="_blank" rel="noopener">${pick("where we read it", "कहां पढ़ा")}</a>` : ""}</span></p>` : "";
  };
  const pages = {
    "About this map": () => `
      ${h2("pedia", "📖", "About this map")}
      <p>This is the real India, drawn like a strategy game. Nothing is invented: every tile, city and
      number comes from public data, listed under <i>Sources</i>.</p>
      <h4>How it's built</h4>
      <p>India, within its official boundary, is projected (Albers equal-area) and cut into ${data.world.grid.cols}×${data.world.grid.rows}
      hexes, each ${data.world.grid.radius * 2} km corner to corner. Each hex belongs to the state or union territory, and the
      district, under its centre. Terrain comes from elevation samples inside each hex.</p>
      <p><b>Cities</b> are the urban agglomerations (a city with the towns and outgrowths joined to it) and towns of 1 lakh
      people or more in the Census of India 2011, placed at their main town. Their numbers cover the whole agglomeration, not just the municipal corporation.</p>
      <p><b>Years.</b> The 2011 census is the newest: people, workers and literacy are of 2011 unless a figure says otherwise.
      GSDP is of the newest year RBI publishes. Figures for 2026 are official projections. <b>≈</b> marks an estimate or a projection.</p>
      <p><b>Not counted.</b> The Census of India could not count people in Gilgit-Baltistan and Pakistan-occupied Kashmir, so those
      districts have terrain but no figures.</p>
      <h4>Controls</h4>
      <p>Drag or arrow keys / WASD to pan · scroll, +/– or double-click to zoom · click a city or a state to open it ·
      / or ⌘K to search · L to cycle lenses · R to show or hide resources · ? for all shortcuts · Esc to close.</p>
      <p>The address bar always holds a link to what you're looking at (lens, selection and view); use <i>Share</i> to copy it
      or to download a picture.</p>`,
    Yields: () => `
      ${h2("y-production", "⚙️", "Yields")}
      <p>Strategy-game yields mapped onto real measures. Job-based yields count <i>main workers</i> (six months or more of work
      in the year) by industry, where they live, not where they work. <b>Gold is GSDP</b>: a state's output per year.</p>
      <table>${data.nation.yields.map((y) => `<tr><td class="ic" style="color:${esc(y.color)}">${glyph(y, 26)}</td><td><b style="color:${esc(y.color)}">${esc(y.label)}${y.key === "gold" ? " (GSDP)" : ""}</b><br>${esc(y.description)}</td></tr>`).join("")}</table>
      <p>District and city figures for Production, Science and Culture are estimates (≈): the Census published workers by industry
      only for whole districts of 2011. Gold for a district or city is its state's GSDP shared out by people, so it says
      nothing about how rich the place is.</p>
      <h4>Rupees and US dollars</h4>
      <p>Money is in rupees: 1 lakh = 1,00,000 and 1 crore = 1,00,00,000 (100 lakh). Click the Gold figure in the top bar to show US$
      beside the rupees. Every amount is then converted at one rate, whatever its year: ${esc(USD_NOTE)}
      (<a href="${esc(USD_RATE.url)}" target="_blank" rel="noopener">rbi.org.in</a>).</p>`,
    "States & districts": () => `
      ${h2("terrain", "🗺️", "States & districts")}
      <p>Click any land hex without a city to open its state or union territory, with the district you clicked on top. A state's
      numbers are its own totals (${esc(data.nation.vintage)}, regrouped on the borders of 2021${data.nation.gdp_vintage ? `; GSDP from ${esc(data.nation.gdp_vintage)}` : ""}),
      not the sum of its cities, so villages count too.</p>
      <p><b>Ranks</b> ("#3 of 36") compare the states and union territories; 1 is the largest. A state without a figure is not ranked.</p>
      <p><b>Districts</b> are those of 2021 (Rajasthan, for one, has had 41 since December 2024, not the 33 drawn here). Many were carved out after the 2011 census: their people are
      the sum of the census's sub-districts that went into them; their other census figures are shared out from the 2011 districts they came from and marked ≈. The panel names those 2011 districts.</p>
      <p>In 32 districts even the number of people is an estimate (≈), because a sub-district was divided between two of them. Where a count is published they are within 9% of it, except Noney (36,671 here, given as 52,509). Manipur: Noney, Tamenglong; Mizoram: Aizawl, Champhai, Hnahthial, Khawzawl, Lunglei, Saitual; Tamil Nadu: Tenkasi,
      Tirunelveli; Telangana: Adilabad, Bhadradri, Jangaon, Jayashankar, Karimnagar, Khammam, Komaram Bheem, Mahabubabad,
      Mahabubnagar, Mancherial, Medak, Mulugu, Nagarkurnool, Narayanpet, Peddapalli, Rajanna Sircilla, Rangareddy, Sangareddy,
      Siddipet, Vikarabad, Hanumakonda, Warangal.</p>
      <p>Cities that cross state lines (Delhi, Chandigarh…) are listed under every state they touch, with their whole numbers.</p>
      ${data.states ? "" : `<p class="muted">This data build has no states.json, so state panels show names and cities only.</p>`}`,
    Terrain: () => {
      const t = data.w?.tables || resolveTables(data.world.tables);
      const hasCover = Array.isArray(data.world.cover);
      const row = (x) => `<tr><td class="nm">${x.color ? `<span class="swatch" style="background:${esc(x.color)}"></span>` : ""}${
        COVER_ICON[x.key] ? icon(COVER_ICON[x.key], "", { size: 15 }) + " " : ""}<b>${esc(x.name)}</b></td><td>${esc(x.rule || "")}</td></tr>`;
      return `
      ${h2("terrain", "🗺️", "Terrain")}
      <p>Each hex averages the ETOPO1 elevation samples inside it. Relief comes from the mean elevation and roughness
      (standard deviation) of those samples; shading comes from elevation differences with neighbouring hexes, lit from the
      north-west.</p>
      <h4>${icon("l-forest", "🌲", { size: 16 })} Land cover</h4>
      ${hasCover
        ? `<p>The base colour of each hex is its dominant land-cover group: the largest group among the land samples inside it.
           Small symbols show the mix: trees scale with the forest share, and fields, reeds, shrubs and grass tufts mark farmland,
           wetland, scrub and grassland. A light regional tint and matching art mark the Thar's sand, the Rann of Kutch's
           salt, the Deccan's red soil and flat-topped hills, and the green of the northern plain, the Western Ghats and the
           Northeast: they are decoration, drawn by eye, and change no figure.</p>
           <table>${t.cover.filter((x) => x.id > 0).map(row).join("")}</table>`
        : `<p class="muted">This data build has no land-cover layer yet; land is coloured by elevation.</p>`}
      <h4>Relief</h4>
      <table>${t.relief.map(row).join("")}</table>
      <h4>${icon("r-hydro", "💧", { size: 16 })} Water</h4>
      <table>${t.water.filter((x) => x.id > 0).map(row).join("")}</table>
      ${data.waters?.() ? watersPage(data.waters()) : ""}
      ${data.mountains?.() ? `<h4>${icon("terrain", "⛰", { size: 16 })} Mountains</h4>${mountainsPage(data.mountains())}` : ""}
      ${data.nature?.() ? `<h4>${icon("l-forest", "🌲", { size: 16 })} Forests, protected areas and wildlife</h4>${naturePage(data.nature())}` : ""}
      <h4>Beyond the borders</h4>
      <p class="muted">Foreign land (Pakistan, China, Nepal, Bhutan, Bangladesh, Myanmar, Sri Lanka and beyond) is drawn under a light fog:
      it is shown for context and not mapped in detail.</p>`;
    },
    Lenses: () => `
      ${h2("layers", "▤", "Lenses")}
      <p>Lenses recolour the map by one measure, built from district data (${esc(data.lenses.vintage)}). Each hex is sampled
      at 7 points, and a district covering some of them is taken to cover that share of the hex. Small districts that no
      sample hits (Yanam, Mahe) are added to the hex containing their centre.</p>
      <p>The legend shows how many hexes fall at each value. Hover or drag on it to show only that range on the map.</p>
      ${(data.lenses.groups || [{ id: null, name: "" }]).map((g) => {
        const ls = data.lenses.lenses.filter((l) => !g.id || l.group === g.id);
        if (!ls.length) return "";
        return `${g.name ? `<h3 class="grp">${icon(`g-${g.id}`, "", { size: 16 })} ${esc(g.name)}</h3>` : ""}${ls.map((l) => `
          <div class="lens-entry"><div class="le-ic">${glyph(l, 26)}</div><div>
          <h4>${esc(l.name)}</h4><p>${esc(l.description)}<br>
          <i class="le-ramp" style="background:linear-gradient(90deg, ${(l.ramp || []).map(esc).join(",")})"></i>
          <span class="muted">Scale: ${esc(l.scale)}, ${l.domain[0].toLocaleString()}–${l.domain[1].toLocaleString()} ${esc(l.unit)}${
            l.higher_is === "good" ? " · higher is better" : l.higher_is === "bad" ? " · higher is worse" : ""}${l.source ? " · " + esc(srcName(l.source)) : ""}</span></p></div></div>`).join("")}`;
      }).join("")}`,
    Resources: () => {
      const r = data.resources;
      if (!r?.types?.length) return `${h2("resources", "⛏️", "Resources")}<p class="muted">This data build has no resources layer.</p>`;
      const count = new Map();
      for (const it of r.items || []) count.set(it.type, (count.get(it.type) || 0) + 1);
      const cats = [...new Set(r.types.map((t) => t.category || "other"))];
      return `
      ${h2("resources", "⛏️", "Resources")}
      <p>Resources mark the country's biggest power plants, coalfields and oil &amp; gas fields, and some major metal-mining centres, on the tiles where they are.
      Only meaningful sites are shown: each type's threshold is in its description. When zoomed out, a hex shows its
      highest-ranked resource; zoom in to see more. Press <b>R</b> to show or hide them.</p>
      ${cats.map((c) => `<h4>${esc(CATEGORY[c] || c)}</h4><table class="res-table">
        <tr><th></th><th>Type</th><th>What counts</th><th>Sites</th></tr>
        ${r.types.filter((t) => (t.category || "other") === c).map((t) => `<tr>
          <td class="ic"><span class="res-ic" style="background:${esc(t.color || "#24384f")};color:${inkOn(t.color)}">${glyph(t, 20)}</span></td>
          <td class="nm"><b>${esc(t.name)}</b>${t.unit ? `<br><span class="muted">value in ${esc(t.unit)}</span>` : ""}</td>
          <td>${esc(t.description || "")}<br><span class="muted">Source: ${esc(srcName(t.source))}</span></td>
          <td class="num">${count.get(t.id) || 0}</td></tr>`).join("")}</table>`).join("")}`;
    },
    Heritage: () => `
      ${h2("l-faith", "🛕", "Pilgrimage and heritage")}
      ${data.heritage?.() ? heritagePage(data.heritage()) : ``}`,
    "Hard words": () => `
      ${h2("pedia", "📖", "Hard words")}
      <div data-en lang="${lang()}"><p>${esc(glossaryIntro())}</p>${glossaryHtml(data.lenses.lenses)}</div>`,
    "Credits & licences": () => `
      ${h2("pedia", "📖", "Credits & licences")}
      <h4>The name</h4>
      <p>Bharatvarsh (<i>Bhāratavarṣa</i>) is an old Sanskrit name for India: the Puranas use it for the land, and <i>Bharat</i>, the country's
      name in Hindi and in its Constitution, comes from it. Traditions differ on which Bharata it is named after: the son of Dushyanta in the
      Mahabharata, or the son of Rishabha, the first Tirthankara of the Jains
      (<a href="https://en.wikipedia.org/wiki/Names_of_India" target="_blank" rel="noopener">Names of India</a>, Wikipedia). Here it means
      today's Republic of India, inside its official boundary.</p>
      <h4>The code</h4>
      <p>Bharatvarsh is a fork of <a href="https://karpathy.ai/usaciv" target="_blank" rel="noopener">usaciv</a> by Andrej Karpathy.
      The code is under the <b>MIT licence</b>. That licence covers the code only: the data keeps its publishers' terms, given with
      each entry under <i>Sources</i> and in full in <a href="DATA-LICENCES.txt" target="_blank" rel="noopener">DATA-LICENCES.txt</a>.</p>
      <h4>Boundaries</h4>
      <p>States and union territories: geoBoundaries ADM1, from DataMeet India (CC BY 2.5 India). Districts: geoBoundaries ADM2, from
      Pathways Data (<b>ODbL 1.0</b>). National Highway numbers: © OpenStreetMap contributors (<b>ODbL 1.0</b>). The boundary and highway data
      derived from them, in this site's <code>data/</code> folder, is offered under the ODbL too.</p>
      <h4>Attribution</h4>
      <p>© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium (CC BY 4.0).
      Global Power Plant Database, World Resources Institute (CC BY 4.0). GeoNames (CC BY 4.0). UNESCO World Heritage List and some
      positions of mines, fields, ports, parks, cities and institutions, from Wikipedia (CC BY-SA 4.0).</p>
      <p>Census of India 2011, NFHS-5, MoSPI, NITI Aayog and the other Government of India publications are used on the terms of the
      <a href="https://www.data.gov.in/Godl" target="_blank" rel="noopener">Government Open Data License – India</a>; some of them do not
      name a licence themselves. State GDP is from the Reserve Bank of India's Handbook, reproduced under
      <a href="https://www.rbi.org.in/Scripts/Disclaimer.aspx" target="_blank" rel="noopener">RBI's own terms</a>. The newest health figures, stunting and births in hospital, are from <b>NFHS-6 (2023–24, provisional)</b>,
      International Institute for Population Sciences, reproduced under <a href="https://www.iipsdata.ac.in/Copyright-Policy" target="_blank" rel="noopener">its copyright policy</a>.</p>
      <p>Natural Earth, OurAirports, ETOPO1, IBTrACS and the USGS earthquake catalogue are in the public domain.</p>
      <h4>Non-commercial data</h4>
      <p>The <b>flood severity</b> figures (India Flood Inventory, IIT Delhi) are <b>CC BY-NC 4.0</b>: no commercial use. They are all in <code>data/floods.json</code>; the map works without that file.</p>
      <p>The <b>landslide ranks</b> (Landslide Atlas of India, NRSC/ISRO, 2023) may be reproduced for <b>educational or non-profit</b> purposes with the citation: no commercial use. They are all in <code>data/landslides.json</code>; the map works without that file.</p>
      <p class="muted">None of these publishers endorses this map.</p>`,
    Sources: () => `
      ${h2("pedia", "📖", "Sources")}
      <p class="muted" data-en lang="${lang()}">${pick(`Under each source: how much of India it covers, and whether a newer edition is due (checked on ${CHECKED}).`, `हर स्रोत के नीचे: वह भारत का कितना हिस्सा बताता है, और क्या नया संस्करण आने वाला है (${CHECKED} को देखा गया)।`)}</p>
      ${data.sources.map((s) => `
        <h4>${esc(s.title)}</h4>
        <p>${esc(s.description)}<br>
        <span class="muted"><span>${esc(s.publisher)}</span> · <span data-en lang="en">${esc(s.license)}</span>${s.vintage ? ` · <span>${esc(s.vintage)}</span>` : ""} ·
        <a href="${esc(s.homepage)}" target="_blank" rel="noopener">homepage</a></span></p>${statusHtml(s.id)}
        <table>${(s.files || []).map((f) => `<tr><td><code>${esc(f.url)}</code></td><td class="muted" style="white-space:nowrap">${esc((f.retrieved || "").slice(0, 10))}<br>${((f.bytes || 0) / 1e6).toFixed(1)} MB${f.sha256 ? `<br><span title="SHA-256 checksum of the file: ${esc(f.sha256)}">sha256 <code>${esc(f.sha256.slice(0, 12))}…</code></span>` : ""}</td></tr>`).join("")}</table>`).join("")}`,
  };

  // Pages that list a map layer's things load its file first and fill in when it arrives.
  const NEEDS = { Terrain: ["waters", "mountains", "nature"], Heritage: ["heritage"], Sources: ["counties"] };
  let page = null;
  if (lang() === "hi") {
    import("../i18n/pedia.hi.js").then((m) => {
      Object.assign(pages, m.pagesHi(data, { h2, esc, glyph, USD_NOTE, USD_RATE }));
      if (!modal.hidden) show(page);
    }, () => { /* these pages stay in English */ });
  }
  const show = (name) => {
    if (!pages[name]) name = "About this map";
    page = name;
    data.onPage?.();
    body.innerHTML = pages[name]();
    body.scrollTop = 0;
    const missing = (NEEDS[name] || []).filter((n) => !data[n]?.());
    if (missing.length && data.ensure) {
      body.insertAdjacentHTML("beforeend", `<p class="muted" data-wait>Loading the lists…</p>`);
      data.ensure(missing).then(() => {
        if (page !== name || modal.hidden) return;
        const top = body.scrollTop;
        body.innerHTML = pages[name]();
        body.scrollTop = top;
      });
    }
    nav.querySelectorAll("button").forEach((b) => {
      const on = b.dataset.page === name;
      b.classList.toggle("active", on);
      b.setAttribute("aria-current", on ? "page" : "false");
    });
  };
  nav.innerHTML = `<div class="hd">Almanac</div>` + Object.keys(pages).map((p) => `<button data-page="${esc(p)}">${esc(p)}</button>`).join("");
  nav.onclick = (e) => {
    const b = e.target.closest("button[data-page]");
    if (b) show(b.dataset.page);
  };
  const close = () => {
    if (modal.hidden) return;
    modal.hidden = true;
    data.onPage?.();
    if (restoreFocus && document.contains(restoreFocus)) restoreFocus.focus();
    restoreFocus = null;
  };
  modal.onclick = (e) => {
    const lens = e.target.closest("[data-lens]")?.dataset.lens;
    if (lens) data.onLens(lens);
    if (lens || e.target === modal || e.target.closest("[data-close]")) close();
  };
  // Keep Tab inside the dialog.
  modal.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const f = [...card.querySelectorAll("button, a[href], [tabindex]:not([tabindex='-1'])")].filter((x) => x.offsetParent);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  // A page's name in a link: #pedia=sources, #pedia=hard-words.
  const slug = (name) => name.toLowerCase().replace(/[^a-z]+/g, "-");
  return {
    get address() { return modal.hidden ? null : slug(page); },
    openAt(text) { this.open(Object.keys(pages).find((p) => slug(p).startsWith(slug(String(text))))); },
    open(page = "About this map") {
      if (modal.hidden) restoreFocus = document.activeElement;
      modal.hidden = false;
      show(page);
      (nav.querySelector("button.active") || card.querySelector("[data-close]"))?.focus();
    },
    close,
    get isOpen() {
      return !modal.hidden;
    },
  };
}
