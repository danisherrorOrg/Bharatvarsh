import { pick, placeName } from "../i18n/index.js";
import { css } from "../color.js";
import { compact, esc, int, money, pct, points, popShort, yieldCounts } from "../format.js";
import { oldNote } from "../app/oldFigures.js";
import { rankWords } from "../app/rankWords.js";
import { isCapital } from "../world.js";
import { icon, glyph } from "./icon.js";
import { pageRow } from "../app/placePage.js";
import { formatLensValue } from "./lenses.js";
import { WORK_TITLE, workHtml } from "../newer.js";
import { NEAREST_TITLE, nearestHtml } from "../nearest.js";
import { borderNote, districtFacts, projectionNote, toiletNote } from "./facts.js";
import { AS_ON, FUELS, installedIn } from "../ext/advisors/core/installed.js";
import { mw } from "../ext/advisors/core/fmt.js";
import { fillPlaces, hasMines, landAndPeople, minedIn, minerals, toVisit } from "./placesHere.js";
import { whenSeen } from "./lazySection.js";
import { yieldGrid, people, industries, gdpRow, keyFacts, popLine, growthSpan, showPanel, statRow } from "./infoPanel.js";

// The state's figure, India's, and the district's rank, under its own.
const besideText = (r, state) => [r.state != null && `${state}: ${r.state}`, r.india != null && `India: ${r.india}`, r.rank?.words].filter(Boolean);
const factRow = (r, state = "") => `<div class="stat-row" title="${esc([r.about, r.approx ? `≈ ${r.approx}` : ""].filter(Boolean).join(" "))}"><span class="sl">${esc(r.label)}${
  r.year ? ` <small class="yr">${esc(r.year)}</small>` : ""}</span><span><b>${r.approx ? "≈ " : ""}${esc(r.value)}</b>${besideText(r, state).length ? `<small class="beside">${besideText(r, state).map((t) => `<span>${esc(t)}</span>`).join(" · ")}</small>` : ""}</span></div>`;

/**
 * Opens the card of a district (d: a counties.json row object): the lens that is on, its figures, what is there.
 * ctx, beside openStatePanel's: {stateIdx, lens, lensValue ({value, own, hexes} or null), lens2 and lensValue2 (the second of two side by side), places (() → promise of [{group, total, items}]),
 *       standout (app/standout.js: what stands out and the districts like it), onState(idx), rain(el) (fills it with the forecast) or null, onPlaceEntry(entry), onRank(), onAges(), onBrief(), cite()}
 */
export function openDistrictPanel(d, ctx) {
  const { w, nation, districtNames2011: names2011 } = ctx;
  const state = w.raw.states[ctx.stateIdx] || {};
  const known = d.method != null, approx = d.method === "estimate";
  const old = (d.census_2011 || "").split(";").map((c) => names2011?.[c] || c).filter(Boolean);
  const oldText = old.slice(0, 4).join(", ") + (old.length > 4 ? ` and ${old.length - 4} more` : "");
  const how = approx
    ? `This district was made or changed after 2011. ${d.people_match === "counted" ? "Its people are the census's count of the sub-districts in it" : "Its people are an estimate, because a sub-district was divided (≈)"}; the workers are apportioned from the 2011 district${old.length > 1 ? "s" : ""} ${esc(oldText)} (≈).`
    : pick(`The workers are the census's own count${oldText && oldText !== d.name ? ` (2011 district: ${esc(oldText)})` : ""}.`,
      `कामगारों की संख्या जनगणना की अपनी गिनती है${oldText && oldText !== d.name ? ` (2011 का ज़िला: ${esc(old.map(placeName).join(", "))})` : ""}।`);
  const yields = nation.yields.filter((y) => y.key !== "gold").map((y) => { // no district's GSDP is published: the state's is named below
    const v = d[y.key];
    return `<div class="yield-tile" title="${esc(y.label)}"><div class="val" style="color:${esc(y.color)}">${
      v != null && approx ? "≈" : ""}${compact(v)}</div><div class="lbl">${esc(y.label)}</div><div class="what">${esc(yieldCounts(y.key))}</div></div>`;
  }).join("");
  // Land first, then people and work; the health and caste figures after what a visitor looks for.
  const facts = Object.fromEntries(districtFacts(d, ctx.districtFields, ctx.beside).map((g) => [g.group, g.rows]));
  const rows = (group, want) => (facts[group] || []).filter((r) => r.key !== "population" && want(r.key)).map((r) => factRow(r, state.name)).join("");
  const isCaste = (k) => k === "sc" || k === "st";
  const own = ctx.beside?.state;
  const land = [rows("Work and farming", (k) => k === "top_crops"),
    ctx.rainYear != null && `<div class="stat-row" title="CRU TS 4.10: the mean of the district's hexes"><span class="sl">Rain in a year <small class="yr">1991–2020</small></span><span><b>≈ ${int(Math.round(ctx.rainYear / 10) * 10)} ${pick("mm", "मिमी")}</b></span></div>`,
    ctx.rivers && `<div data-rivers></div>`].filter(Boolean).join("");
  const section = (title, html) => html && { title, html }, folded = (s) => s && { ...s, fold: true };
  const fact = (key, label) => { const r = Object.values(facts).flat().find((x) => x.key === key); return r && { label: `${label}${r.year ? `, ${r.year}` : ""}`, value: `${r.approx ? "≈ " : ""}${r.value}`, beside: r.india != null ? pick(`India ${r.india}`, `भारत ${r.india}`) : "" }; };
  const stateMoney = [own?.gdp != null && `<div class="stat-row"><span class="sl">GSDP of the whole state <small class="yr">${esc(own.gdp_year || "")}</small></span><span><b>${money(own.gdp)}</b></span></div>`,
    own?.pc_nsdp != null && `<div class="stat-row"><span class="sl">Income per person in the state <small class="yr">${esc(own.gdp_year || "")}</small></span><span><b>${money(own.pc_nsdp)}</b></span></div>`].filter(Boolean).join("");
  // The lens's figure; with two lenses side by side (ext/explore/split.js) the second one's under it.
  const lensRow = (lens, lv) => (lens && lv ? `<div class="cp-lens" title="${esc(lens.description || "")}">${glyph(lens, 16)}<span>${esc(lens.name)}</span><b>${esc(formatLensValue(lens, lv.value))}</b>${
    lv.own ? "" : `<small>${lens.states ? "the whole state's figure" : lens.format === "category" ? "most of its hexes" : "mean of its hexes"}</small>`}</div>` : "");
  const small = smallHtml(ctx.smallDistricts);
  showPanel({
    kind: "state",
    kindLabel: "District",
    stripe: css(w.stateColor[ctx.stateIdx] || [190, 190, 190]),
    title: d.name,
    sub: `<button type="button" class="chip" data-state title="Open ${esc(state.name)}">${esc(state.name)}</button>`,
    headExtra: `${known ? `<div class="cp-pop">${icon("pop", "👥", { size: 16 })} <b>${d.people_match === "estimate" ? "≈ " : ""}${int(d.population)}</b> people (2011)</div>` : ""}
      ${known ? ctx.honours?.("district", ctx.k) || "" : ""}${lensRow(ctx.lens, ctx.lensValue)}${lensRow(ctx.lens2, ctx.lensValue2)}`,
    sections: known ? [
      { bare: true, html: keyFacts([fact("literacy", pick("Literacy", "साक्षरता")), fact("mpi_poor", pick("Poor", "ग़रीब")), fact("tap_water", pick("Tap water", "नल का पानी")), fact("sex_ratio", pick("Women per 1,000 men", "1,000 पुरुषों पर महिलाएं"))]) },
      ctx.standout?.out,
      section("Crops, rain and rivers", land),
      { title: "What is here", html: `<div data-here><p class="muted">Looking through the places on the map…</p></div>` },
      small && { title: "Small districts", html: small },
      ctx.rain && folded({ title: "Rain, next 7 days", html: `<div class="live-box" data-rain></div>` }),
      folded(section(NEAREST_TITLE, nearestHtml(d))),
      folded(ctx.standout?.like),
      folded(section("People", rows("People", (k) => !isCaste(k)) + (ctx.onAges ? `<div class="city-list">${moreButton("ages", AGES)}</div>` : ""))),
      ctx.women && folded({ title: WOMEN_TITLE, html: `<div data-women><p class="muted">${pick("Loading…", "लोड हो रहा है…")}</p></div>` }),
      folded(SINCE),
      folded({ title: "Work", html: `<div class="yield-grid four">${yields}</div>${rows("Work and farming", (k) => k !== "top_crops")}<p class="muted">${how}</p>` }),
      folded(section("Homes and health", rows("Homes and health", () => true) + toiletNote(facts["Homes and health"] || []) + oldNote(facts["Homes and health"] || []))),
      folded(section("Scheduled Castes and Tribes", rows("People", isCaste))),
      stateMoney && folded({ title: "State income", html: `${stateMoney}<p class="muted">These are the state's own figures. None is published for a district.</p>` }),
      { title: "More", html: `<div class="city-list">${moreButton("state", `All of ${state.name}`)}${moreButton("rank", `Rank the districts of ${state.name}`)}${ctx.onNeighbour ? moreButton("neighbour", pick("Compare with a neighbour", "पड़ोसी ज़िले से तुलना")) : ""}${moreButton("brief", "One-page brief to print")}${moreButton("poster", pick("Poster to send", "भेजने लायक पोस्टर"))}${moreButton("cite", "Cite these figures")}${pageRow("district", state.name, d.name)}</div>` },
    ] : [{ title: "Data", html: `<p class="muted">No census data: the Census of India could not count here.</p>` }, small && { title: "Small districts", html: small }],
    foot: `Sources: Census of India 2011 (houses: 2010), NFHS-5 and NFHS-6, NITI Aayog MPI 2023, DES crop statistics, CRU TS 4.10 (rain). Districts as they were in 2021: states have made new ones since.`,
    onClose: ctx.onClose,
    onPedia: ctx.onPedia,
    wire(panel) {
      const lensAt = panel.querySelector(".cp-head").firstElementChild; // still this card when a promise comes back?
      wireDistricts(panel, ctx);
      ctx.standout?.wire(panel);
      wireSince(panel, ctx, d.code);
      panel.querySelector("[data-state]").onclick = () => ctx.onState(ctx.stateIdx);
      const run = { ages: ctx.onAges, state: () => ctx.onState(ctx.stateIdx), rank: ctx.onRank, brief: ctx.onBrief, poster: ctx.onPoster, neighbour: ctx.onNeighbour, cite: ctx.onCite };
      panel.querySelectorAll("[data-more]").forEach((b) => { b.onclick = () => run[b.dataset.more]?.(); });
      if (d.city) ctx.cityMap?.().then((el) => { const head = panel.querySelector(".cp-head"); if (el && lensAt === head?.firstElementChild) head.append(el); });
      const women = panel.querySelector("[data-women]");
      whenSeen(women, () => ctx.women().then((of) => { if (women.isConnected) fillWomen(women, of, state.name); }));
      const rain = panel.querySelector("[data-rain]");
      whenSeen(rain, () => ctx.rain(rain));
      const rivers = panel.querySelector("[data-rivers]");
      whenSeen(rivers, () => ctx.rivers().then((list) => {
        if (rivers.isConnected && list.length) fillPlaces(rivers, [{ group: "Rivers", total: list.length, items: list.slice(0, 6), all: list }], ctx.onPlaceEntry);
      }));
      const here = panel.querySelector("[data-here]");
      whenSeen(here, () => ctx.places?.().then((groups) => {
        if (!here.isConnected) return;
        if (groups.length) fillPlaces(here, groups, ctx.onPlaceEntry);
        else here.innerHTML = `<p class="muted">No place of the map's lists is in this district.</p>`;
      }));
    },
  });
}
// Women: what the surveys and the census say of them in one place, the newest first, each beside the state's and India's.
const WOMEN_TITLE = pick("Women", "महिलाएं");
const WOMEN = [["women_school10", pick("Women with 10 or more years of school", "10 या ज़्यादा साल पढ़ी महिलाएं")], ["women_internet", pick("Women who have used the internet", "इंटरनेट इस्तेमाल कर चुकी महिलाएं")],
  ["anaemia_women", pick("Women with anaemia", "ख़ून की कमी (एनीमिया) वाली महिलाएं")], ["sex_ratio", pick("Women and girls per 1,000 men and boys", "1,000 पुरुषों पर महिलाएं")]];
function fillWomen(el, of, state) {
  const rows = WOMEN.map(([id, label]) => [label, of(id)]).filter(([, r]) => r).sort((a, b) => String(b[1].year).localeCompare(String(a[1].year)));
  el.dataset.en = "";
  el.innerHTML = rows.map(([label, r]) => `<div class="stat-row"><span class="sl">${esc(label)} <small class="yr">${esc(r.year)}</small></span><span><b>${r.approx ? "≈ " : ""}${esc(r.say(r.value))}</b><small class="beside">${
    [r.state != null && `${placeName(state)}: ${r.say(r.state)}`, r.india != null && `${pick("India", "भारत")}: ${r.say(r.india)}`].filter(Boolean).map((t) => `<span>${esc(t)}</span>`).join(" · ")}</small></span></div>`).join("")
    || `<p class="muted">${pick("No figures for this district.", "इस ज़िले के आंकड़े नहीं हैं।")}</p>`;
  if (rows.length) el.insertAdjacentHTML("beforeend", `<p class="muted">${pick("The state's and India's figures are the means of their districts, by their people, where no own figure is published here.", "जहां राज्य और भारत का अपना आंकड़ा यहां नहीं है, वहां यह ज़िलों का औसत है, लोगों के हिसाब से।")}</p>`);
}
const AGES = pick("Age pyramid: men and women of each age", "आयु पिरामिड: हर उम्र के पुरुष और महिलाएं");
// The people of the twelve censuses since 1901, filled when it comes into view.
const SINCE = { title: pick("People since 1901", "1901 से अब तक लोग"), html: `<div data-since><p class="muted">${pick("Loading…", "लोड हो रहा है…")}</p></div>` };
const wireSince = (panel, ctx, place) => { const el = panel.querySelector("[data-since]"); whenSeen(el, () => ctx.since1901(el, place)); };
const moreButton = (id, label) => `<button type="button" class="city-row" data-more="${id}"><span class="cr-name">${esc(label)}</span><span class="cr-go" aria-hidden="true">›</span></button>`;
const smallHtml = (list) => (list?.length
  ? `<p class="muted">Too small for a hex of their own on this map:</p><div class="city-list">${list
      .map((s) => `<button class="city-row" data-district="${s.k}"><span class="cr-name">${esc(s.name)}</span>
          <span class="cr-go" aria-hidden="true">›</span></button>`).join("")}</div>`
  : "");
const wireDistricts = (panel, ctx) => panel.querySelectorAll("[data-district]").forEach((b) => { b.onclick = () => ctx.onDistrict(+b.dataset.district); });

// Poverty (NITI Aayog's own state figure), water and latrines, each beside India's.
const stateHomes = (o, n) => [
  o.mpi_poor != null && statRow("l-poverty", "🥣", "Multidimensionally poor (2019–21)", o.mpi_poor, n.mpi_poor, pct, false),
  o.tap_water != null && statRow("l-tap-water", "🚰", "Homes with tap water (2010)", o.tap_water, n.tap_water, pct, true),
  o.latrine != null && statRow("l-latrine", "🚻", "Homes with a latrine (2010)", o.latrine, n.latrine, pct, true),
].filter(Boolean).join("") + (o.tap_water != null || o.latrine != null ? oldNote([{ year: "2010" }]) : "");

// The health surveys' figures beside India's; what comes with the lenses (anaemia, infant deaths) is filled in when they are there.
const HEALTH = [["stunting", "l-stunting", pick("Children too short for their age (stunting)", "उम्र के हिसाब से कम कद वाले बच्चे (बौनापन)"), false], ["institutional_births", "l-births", pick("Births in hospital", "अस्पताल में जन्म"), true]];
const MORE_HEALTH = [["anaemia_women", pick("Women with anaemia (2019–21)", "ख़ून की कमी (एनीमिया) वाली महिलाएं (2019–21)"), false], ["infant_deaths", pick("Babies who die in their first year, of 1,000 (2024)", "पहले साल में मरने वाले शिशु, 1,000 में से (2024)"), false], ["life_expectancy", pick("Years a child born now would live (2019–23)", "आज जन्मे बच्चे की औसत उम्र, साल (2019–23)"), true]];
function stateHealth(o, n, all) {
  const year = o.health_year || "2019–21";
  return HEALTH.filter(([k]) => o[k] != null).map(([k, ic, label, good]) => {
    const change = o[`${k}_change`], words = change == null ? "" : rankWords(change, (all || []).map((s) => s[`${k}_change`]), { change: true, what: "states" });
    return statRow(ic, "", `${label} (${year})`, o[k], n[k] ?? null, pct, good) + (change == null ? "" : `<div class="stat-row"><span class="sl">${pick("Change since 2019–21", "2019–21 से बदलाव")}</span><span><b>${points(change)}</b>${words ? `<small class="beside"><span>${esc(words)}</span></small>` : ""}</span></div>`);
  }).join("");
}
/** rows of app.explore.table.ofState: [{label, value, india, text}] */
const moreHealth = (el, of) => { el.innerHTML = MORE_HEALTH.map(([id, label, good]) => { const r = of(id); return r ? statRow("l-births", "", label, r.value, r.india, (v) => (Math.abs(v) <= 1 ? pct(v) : v.toFixed(1).replace(/\.0$/, "")), good).replace("<b>", r.approx ? "<b>≈ " : "<b>") : ""; }).join(""); };

// What the state can draw on, by fuel (Central Electricity Authority).
function statePower(abbr) {
  const c = installedIn(abbr);
  return `<div class="stat-row"><span class="sl">Installed capacity <small class="yr">${AS_ON}</small></span><span><b>${mw(c.total)}</b></span></div>
    ${FUELS.filter((f) => c.parts[f.key]).sort((a, b) => c.parts[b.key] - c.parts[a.key]).map((f) => `<div class="stat-row"><span class="sl">${f.label}</span><span><b>${mw(c.parts[f.key])}</b> <small class="yr">${pct(c.parts[f.key] / c.total, 0)}</small></span></div>`).join("")}
    <p class="muted">${c.withLadakh ? "Ladakh is counted in it. " : ""}Its own and private plants and its share of the central ones, wherever they stand (Central Electricity Authority).</p>`;
}

// How each capital's role reads (states.json capitals[].role).
const ROLE = { capital: "Capital", summer: "Summer capital", winter: "Winter capital", joint: "Joint capital", legislature: "Legislature" };

/** "Capital: Mumbai", "Winter capital: Nagpur", a line each, for the panel's head. */
export function capitalLine(caps) {
  return (caps || []).map((c) => `<span class="cp-cap">${ROLE[c.role] || "Capital"}: <b>${esc(c.name)}</b></span>`).join("");
}

// The capitals section: one row each, to the census city when there is one, else to the place on the map.
function capitalRows(caps) {
  return `<div class="city-list">${caps.map((c, i) => `<button class="city-row" data-capital="${i}" title="${esc(c.note || c.name)}">
      <span class="cr-name">★ ${esc(c.name)}</span><span class="cr-pop">${esc(ROLE[c.role] || "Capital")}</span>
      <span class="cr-go" aria-hidden="true">›</span></button>`).join("")}</div>${
    caps.filter((c) => c.note).map((c) => `<p class="muted">${esc(c.name)}: ${esc(c.note)}.</p>`).join("")}`;
}

/**
 * Opens the panel for state `idx` (index into world.json states / states.json).
 * ctx: {w, nation, states (states.json or null), cities, onClose, onPedia, onCity(city),
 *       districtFields, districtNames2011 (2011 district code → name), smallDistricts [{k, name}] (districts too small to own a hex), onDistrict(k), onPlace(x, y) (fly to a map point),
 *       onRank(), onAges(), onBrief(), onCite()}
 */
export function openStatePanel(idx, ctx) {
  const { w, nation } = ctx;
  const n = nation.nation;
  const geo = w.raw.states[idx] || {};
  // states.json is in the same order as world.json states; fall back to matching by code.
  let st = ctx.states?.[idx];
  if (st && geo.code && st.code && st.code !== geo.code) st = ctx.states.find((s) => s.code === geo.code);
  st = st || { ...geo };
  const name = st.name || geo.name || "State";
  const abbr = st.abbr || geo.abbr || "";
  const count = ctx.states?.length || w.raw.states.length;
  const gdpCount = (ctx.states || []).filter((s) => s.gdp != null).length;
  const kind = (st.type || geo.type) === "ut" ? "Union territory" : "State";

  const cities = (ctx.cities || []).filter((c) => (c.states || []).includes(abbr)).slice(0, 8);
  const cityRows = cities.length
    ? `<div class="city-list">${cities
        .map((c) => `<button class="city-row" data-city="${esc(c.id)}" title="${esc(c.full || c.name)}">
            <span class="cr-name">${isCapital(c) ? "★ " : ""}${esc(c.name)}</span>
            <span class="cr-pop">${popShort(c.population)}</span><span class="cr-go" aria-hidden="true">›</span></button>`)
        .join("")}</div>`
    : `<p class="muted">No city of 1 lakh people or more here (Census 2011).</p>`;

  const small = smallHtml(ctx.smallDistricts);
  const caps = st.capitals || [];
  const mines = hasMines(ctx.resources, (it) => minedIn(it, abbr, name));
  const hasEcon = st.population != null || st.yields;
  const folded = (s) => ({ ...s, fold: true });
  const incomes = (ctx.states || []).map((s) => s.pc_nsdp).filter((v) => v != null);
  showPanel({
    kind: "state",
    kindLabel: kind,
    stripe: css(w.stateColor[idx] || [190, 190, 190]),
    title: name,
    sub: caps.length ? capitalLine(caps) : esc(geo.code || st.code || abbr),
    headExtra: hasEcon ? (ctx.honours?.("state", st) || "") + `<div data-lens-state></div>` : "",
    sections: [
      hasEcon && { bare: true, html: keyFacts([
        { label: pick("People, 2011", "लोग, 2011"), value: compact(st.population), beside: n.population ? pick(`${pct(st.population / n.population)} of India`, `भारत का ${pct(st.population / n.population)}`) : "" },
        { label: pick("Can read and write", "पढ़-लिख सकते हैं"), value: pct(st.literacy), beside: pick(`India ${pct(n.literacy)}`, `भारत ${pct(n.literacy)}`) },
        st.pc_nsdp != null && { label: pick("Income per person", "प्रति व्यक्ति आय"), value: money(st.pc_nsdp), beside: incomes.length > 1 ? pick(`rank ${incomes.filter((v) => v > st.pc_nsdp).length + 1} of ${incomes.length} states and UTs`, `${incomes.length} राज्यों और UT में स्थान ${incomes.filter((v) => v > st.pc_nsdp).length + 1}`) : "" },
        st.mpi_poor != null && { label: pick("Poor, 2019–21", "ग़रीब, 2019–21"), value: pct(st.mpi_poor), beside: n.mpi_poor != null ? pick(`India ${pct(n.mpi_poor)}`, `भारत ${pct(n.mpi_poor)}`) : "" },
      ]) },
      ctx.entries && { title: "Visit", html: `<div data-visit><p class="muted">Looking through the places on the map…</p></div>` },
      { title: caps.length ? "Capital and biggest cities" : "Biggest cities", html: (caps.length ? capitalRows(caps) : "") + cityRows },
      small && { title: "Small districts", html: small },
      hasEcon && folded({ title: "People &amp; income", html: popLine(st, growthSpan(st, n)) + people(st, n) + gdpRow(st) + [projectionNote(abbr), borderNote(abbr)].filter(Boolean).map((t) => `<p class="muted">${t}</p>`).join("") }),
      st.yields && folded({ title: `Yields · rank among ${count} states &amp; UTs`, html: `<div class="yield-grid">${yieldGrid(nation, st.yields, st.ranks, count, gdpCount)}</div>${ctx.onRanks ? `<div class="city-list">${moreButton("ranks", pick(`${name}'s rank on everything`, `हर बात में ${placeName(name)} का स्थान`))}</div>` : ""}` }),
      ctx.entries && folded({ title: "Rivers, wetlands, passes and peoples", html: `<div data-land><p class="muted">Looking through the places on the map…</p></div>` }),
      ctx.entries && mines && folded({ title: "Minerals and mines", html: `<div data-mines></div>` }),
      hasEcon && folded(SINCE),
      stateHomes(st, n) && folded({ title: "Poverty and homes", html: stateHomes(st, n) }),
      hasEcon && folded({ title: pick("Health", "स्वास्थ्य"), html: `${stateHealth(st, n, ctx.states)}<div data-health></div>` }),
      st.at_work != null && folded({ title: WORK_TITLE, html: workHtml(st, n, statRow, pct) }),
      installedIn(abbr) && folded({ title: "Power", html: statePower(abbr) }),
      st.jobs && folded({ title: "Top industries · main workers, 2011", html: industries(st, nation, 8) }),
      { title: "More", html: `<div class="city-list">${ctx.onAges ? moreButton("ages", AGES) : ""}${moreButton("rank", `Rank the districts of ${name}`)}${moreButton("brief", "One-page brief to print")}${moreButton("cite", "Cite these figures")}${pageRow("state", name)}</div>` },
      !hasEcon && { title: "Data", html: `<p class="muted">State statistics are not in this data build (states.json is missing).</p>` },
    ],
    foot: `Source: ${esc(nation.vintage)} (on the borders of 2021)${nation.gdp_vintage ? `; GSDP: ${esc(nation.gdp_vintage)}` : ""}${
      nation.projection_vintage ? `; projections: ${esc(nation.projection_vintage)}` : ""}. Production, Science and Culture: Census 2011 table B-04. Poverty: NITI Aayog, MPI 2023. Tap water and latrines: Houselisting Census 2010. Capitals: Wikipedia's list of state and union territory capitals. Ranks are among the ${count} states and union territories (GSDP: the ${gdpCount} that report it; 1 = largest); – = not published.`,
    onClose: ctx.onClose,
    onPedia: ctx.onPedia,
    wire(panel) {
      wireDistricts(panel, ctx);
      wireSince(panel, ctx, abbr);
      const health = panel.querySelector("[data-health]");
      if (health) ctx.lensOfState?.(idx).then((of) => { if (health.isConnected) moreHealth(health, of); });
      const lensLine = panel.querySelector("[data-lens-state]");
      if (ctx.lens && lensLine) ctx.lensOfState?.(idx).then((of) => { // the lens that is on, as on a district's card
        const r = lensLine.isConnected && of(ctx.lens);
        if (r) lensLine.innerHTML = `<div class="cp-lens" title="${esc(ctx.lens.description || "")}">${glyph(ctx.lens, 16)}<span>${esc(ctx.lens.name)}${r.year ? ` ${esc(r.year)}` : ""}</span><b>${r.approx ? "≈ " : ""}${esc(r.text)}</b>${r.approx ? `<small>${esc(r.approx)}</small>` : ""}</div>`;
      });
      const visit = panel.querySelector("[data-visit]"), land = panel.querySelector("[data-land]");
      const none = `<p class="muted">None on the map's lists.</p>`;
      whenSeen(visit, () => ctx.entries().then((list) => {
        if (!visit.isConnected) return;
        const groups = toVisit(list, ctx.regions(), name, (ctx.cities || []).filter((c) => (c.states || []).includes(abbr)).map((c) => ({ kind: "city", id: c.id, name: c.name, sub: "City", pick: () => ctx.onCity(c) })));
        groups.length ? fillPlaces(visit, groups, ctx.onRegion) : (visit.innerHTML = none);
      }));
      whenSeen(land, () => Promise.all([ctx.entries(), ctx.riversOf(idx).catch(() => [])]).then(([list, rivers]) => {
        if (!land.isConnected) return;
        const groups = [rivers.length && { group: "Rivers", total: rivers.length, items: rivers.slice(0, 6), all: rivers }, ...landAndPeople(list, ctx.regions(), name)].filter(Boolean);
        groups.length ? fillPlaces(land, groups, ctx.onRegion) : (land.innerHTML = none);
      }));
      const dug = panel.querySelector("[data-mines]");
      whenSeen(dug, () => ctx.entries().then((list) => dug.isConnected && fillPlaces(dug, minerals(list, ctx.resources, (it) => minedIn(it, abbr, name)), ctx.onRegion)));
      const run = { ages: ctx.onAges, ranks: () => ctx.onRanks(abbr), rank: ctx.onRank, brief: ctx.onBrief, cite: ctx.onCite };
      panel.querySelectorAll("[data-more]").forEach((b) => { b.onclick = () => run[b.dataset.more]?.(); });
      panel.querySelectorAll("[data-capital]").forEach((b) => {
        const c = caps[+b.dataset.capital];
        const city = c.city && ctx.cities?.find((x) => x.id === c.city);
        b.onclick = () => (city ? ctx.onCity(city) : ctx.onPlace?.(c.x, c.y));
      });
      panel.querySelectorAll("[data-city]").forEach((b) => {
        b.onclick = () => {
          const c = ctx.cities.find((x) => x.id === b.dataset.city);
          if (c) ctx.onCity(c);
        };
      });
    },
  });
}
