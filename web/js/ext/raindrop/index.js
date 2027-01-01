// "Follow a raindrop": press anywhere in India, and a drop of rain falls there, runs over the ground to the nearest river below, and the boat of
// explore/sail.js takes over, from river to river, to the sea. The way: model.js, from raindrop.json. The ways of the last drops stay on the map in
// the colour of their sea, so that two drops on two sides of a ridge show a watershed. Address: #rain=1204.5,1633.2 (map km).
import { esc, int } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { refocus } from "../../ui/infoPanel.js";
import { pick, placeName } from "../../i18n/index.js";
import { chooseStops, pointAt } from "../waters/course.js";
import { closeButton, frameIndia, isTouch } from "../explore/touch.js";
import { keepMap } from "../explore/showStep.js";
import { createRain, stopsOf } from "./model.js";
import { colourOf, drawDrop, drawTrails } from "./draw.js";

const KEEP = 6; // how many ways stay on the map

/** Places to begin with: [English, Hindi, x, y (map km), a line below]. tests/test_raindrop_js.py has where each of them ends. */
export const SPOTS = [
  ["Amarkantak hill, west side", "अमरकंटक पहाड़ी, पश्चिमी ओर", 1780.4, 1753, ["One hill, three rivers: try all three", "एक पहाड़ी, तीन नदियां: तीनों आज़माएं"]],
  ["Amarkantak hill, east side", "अमरकंटक पहाड़ी, पूर्वी ओर", 1784.9, 1753],
  ["Amarkantak hill, south side", "अमरकंटक पहाड़ी, दक्षिणी ओर", 1785.1, 1757],
  ["Mahabaleshwar, near the west coast", "महाबलेश्वर, पश्चिमी तट के पास", 937.4, 2275.9],
  ["Kedarnath, in the high Himalaya", "केदारनाथ, ऊंचे हिमालय में", 1528, 864.1],
  ["Leh, in Ladakh", "लेह, लद्दाख में", 1394.2, 485.6],
  ["Ajmer, in Rajasthan", "अजमेर, राजस्थान में", 1074.6, 1325.5],
  ["Jaisalmer, in the Thar", "जैसलमेर, थार में", 714.4, 1254.4],
];

const SEAS = { "Bay of Bengal": ["the Bay of Bengal", "बंगाल की खाड़ी"], "Arabian Sea": ["the Arabian Sea", "अरब सागर"], "Gulf of Mannar": ["the Gulf of Mannar", "मन्नार की खाड़ी"], "Andaman Sea": ["the Andaman Sea", "अंडमान सागर"] };
// Where the water goes after the border: https://en.wikipedia.org/wiki/Indus_River, https://en.wikipedia.org/wiki/Padma_River,
// https://en.wikipedia.org/wiki/Geography_of_Bhutan and https://en.wikipedia.org/wiki/List_of_rivers_of_Nepal
const ABROAD = {
  PK: ["Pakistan", "पाकिस्तान", "The Indus and its rivers go on through Pakistan to the Arabian Sea.", "सिंधु और उसकी नदियां पाकिस्तान से होकर अरब सागर तक जाती हैं।"],
  BD: ["Bangladesh", "बांग्लादेश", "The rivers of Bangladesh take it on to the Bay of Bengal.", "बांग्लादेश की नदियां इसे बंगाल की खाड़ी तक ले जाती हैं।"],
  MM: ["Myanmar", "म्यांमार", "It goes on through Myanmar towards the sea.", "यह म्यांमार से होकर समुद्र की ओर जाता है।"],
  NP: ["Nepal", "नेपाल", "The rivers of Nepal run back into India, to the Ganga.", "नेपाल की नदियां वापस भारत में, गंगा तक आती हैं।"],
  BT: ["Bhutan", "भूटान", "The rivers of Bhutan run back into India, to the Brahmaputra.", "भूटान की नदियां वापस भारत में, ब्रह्मपुत्र तक आती हैं।"],
  CN: ["China", "चीन", "This map does not follow it there.", "यह नक्शा वहां उसका पीछा नहीं करता।"],
};
const LAKES = { "Sambhar Salt Lake": "सांभर झील", "Pangong Tso": "पैंगोंग त्सो", "Spanggur Tso": "स्पांगुर त्सो", "Tso Moriri": "त्सो मोरीरी", "Tso Kar": "त्सो कर", "Aksai Chin Lake": "अक्साई चिन झील" };
const say = (pair) => pick(pair[0], pair[1]);

/** The end of a journey: {short: where, for the list; head, text: [English, Hindi]}. lake: the lake's name there, or null. legs: was there a river? */
export function endText(end, { lake = null, river = true } = {}) {
  if (end.kind === "sea") {
    const s = SEAS[end.name] || ["the sea", "समुद्र"];
    return { short: s, head: [`The drop has reached ${s[0]}`, `बूंद ${s[1]} पहुंच गई`], text: ["From here the sun lifts water up again, and the monsoon brings it back as rain.", "यहां से सूरज पानी को फिर ऊपर उठाता है, और मानसून उसे बारिश बनाकर वापस लाता है।"] };
  }
  if (end.kind === "out") {
    const [en, hi, more, moreHi] = ABROAD[end.name];
    return { short: [en, hi], head: [`Here the water leaves India for ${en}`, `यहां पानी भारत से ${hi} चला जाता है`], text: river || end.name === "CN" ? [more, moreHi] : ["No river of this map carries it on.", "इस नक्शे की कोई नदी इसे आगे नहीं ले जाती।"] };
  }
  if (end.kind === "lake") {
    const n = lake || end.name, name = n ? [n, LAKES[n] || placeName(n)] : ["a lake", "एक झील"];
    return { short: name, head: [`The way ends in ${name[0]}`, `रास्ता यहां समाप्त: ${name[1]}`], text: ["No river runs out of this lake. Its water stays until the sun dries it up, and the salt is left behind. This drop never sees the sea.", "इस झील से कोई नदी नहीं निकलती। पानी धूप में सूखने तक यहीं रहता है और नमक पीछे छूट जाता है। यह बूंद समुद्र तक कभी नहीं पहुंचती।"] };
  }
  if (end.kind === "rann") return { short: ["the Rann of Kutch", "कच्छ का रण"], head: ["The way ends in the Rann of Kutch", "रास्ता कच्छ के रण में समाप्त"], text: ["A salt flat as low as the sea. The monsoon floods it, then the sun dries it white.", "समुद्र जितनी नीची नमक की ज़मीन। मानसून में यह पानी से भर जाती है, फिर धूप में सूखकर सफ़ेद हो जाती है।"] };
  if (end.kind === "sand") return { short: ["dry ground", "सूखी ज़मीन"], head: ["The water sinks into the dry ground", "पानी सूखी ज़मीन में समा जाता है"], text: ["Here little rain falls and the sun is strong. What does not soak in dries up, and never reaches the sea.", "यहां बारिश कम है और धूप तेज़। जो पानी ज़मीन में नहीं समाता वह सूख जाता है, और समुद्र तक कभी नहीं पहुंचता।"] };
  return { short: ["not known", "पता नहीं"], head: ["Here the map loses the water", "यहां नक्शे से पानी का रास्ता खो जाता है"], text: ["The line of this stream stops here, and the map does not know where it goes on.", "इस धारा की रेखा यहां रुक जाती है, और नक्शे को आगे का रास्ता पता नहीं।"] };
}

/** What a stop says where one river becomes the next: [English, Hindi]. */
export function joinText(s, arm) {
  const a = s.from, b = s.into, A = placeName(a), B = placeName(b);
  if (arm && b === "Hooghly") return ["Near Farakka the boat leaves the main river, which goes on into Bangladesh, and takes its arm through Kolkata: the Bhagirathi, later called the Hooghly.", "फ़रक्का के पास नाव मुख्य नदी को छोड़ती है, जो बांग्लादेश चली जाती है, और कोलकाता वाली धारा पकड़ती है: भागीरथी, जो आगे हुगली कहलाती है।"];
  return s.onward ? [`From here on the river is called the ${b}.`, `यहां से नदी का नाम ${B} है।`] : [`The ${a} runs into the ${b} here. The drop goes on with it.`, `${A} यहां ${B} में मिलती है। बूंद उसके साथ आगे जाती है।`];
}

export function setup(app, { opened }) {
  if (!document.getElementById("raindrop-css")) {
    const l = document.createElement("link");
    l.id = "raindrop-css"; l.rel = "stylesheet"; l.href = new URL("../../../css/raindrop.css", import.meta.url).href;
    document.head.appendChild(l);
  }
  const el = document.createElement("section");
  el.className = "panel guide rain";
  el.hidden = true;
  el.dataset.en = ""; // in both languages already
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", pick("Follow a raindrop", "बारिश की बूंद के साथ"));
  document.body.appendChild(el);
  const shut = closeButton(["Close", "बंद करें"]), still = matchMedia("(prefers-reduced-motion: reduce)");
  const sail = () => app.explore?.sail;
  let isOpen = false, before = null, token = 0, rain = null, facts = null, wanted = null; // wanted: the spot of the address while the files load
  const trails = []; // the last drops, the newest first: {spot, pts, end, km, short}

  const load = () => Promise.all([app.ensure("waters"), app.loadData("raindrop"), Promise.resolve(app.loadData("place_facts")).catch(() => null)]).then(([, data, written]) => {
    facts = written;
    if (data && app.waters) rain ??= createRain(data, app.waters.rivers);
    return rain;
  });
  const tale = () => (sail()?.isOpen && sail().trip?.tale?.spot ? sail().trip.tale : null);

  function fill() {
    const seen = trails.map((t) => `<li><i style="background:${colourOf(t.end)}"></i><span>${esc(say(t.short))} <span class="muted">${int(Math.max(1, t.km))} ${pick("km", "किमी")}</span></span></li>`).join("");
    el.innerHTML = `${shut}<h2 tabindex="-1">${pick("Follow a raindrop", "बारिश की बूंद के साथ")}</h2>
      <p>${isTouch() ? pick("Tap any place in India. A drop of rain falls there. Where does it go?", "भारत में कहीं भी छुएं। वहां बारिश की एक बूंद गिरेगी। वह कहां जाएगी?") : pick("Click any place in India. A drop of rain falls there. Where does it go?", "भारत में कहीं भी क्लिक करें। वहां बारिश की एक बूंद गिरेगी। वह कहां जाएगी?")}</p>
      ${seen ? `<p class="gd-kind">${pick("Your drops", "आपकी बूंदें")}</p><ul class="rn-drops">${seen}</ul>` : ""}
      <p class="gd-kind">${pick("Or try one of these", "या इनमें से एक आज़माएं")}</p>
      ${SPOTS.map((s, i) => `<button type="button" class="wl-step" data-spot="${i}"><span class="wl-ic">${icon("l-rain", "•", { size: 18 })}</span><span class="gd-row"><b>${esc(say(s))}</b>${s[4] ? `<small>${esc(say(s[4]))}</small>` : ""}</span></button>`).join("")}`;
  }

  async function open(at = null) {
    opened();
    if (at) return fallAt(...at);
    token++;
    if (!isOpen) {
      before = keepMap(app);
      isOpen = true;
      el.hidden = false;
      document.body.classList.add("guide-on", "rain-pick");
    }
    wanted = null;
    app.clearSelection();
    app.siteCard.close();
    app.setLens(null, { remember: false });
    app.ui.setMapLayers(["waters"]);
    app.setShowResources(false);
    app.state.onClick = onClick;
    fill();
    el.querySelector("h2").focus({ preventScroll: true });
    frameIndia(app, el);
    app.hash.update();
    load(); // so that the first drop need not wait
  }
  const onClick = (ev) => { const [x, y] = app.cam.toWorld(ev.x, ev.y); fallAt(x, y); };

  async function fallAt(x, y) {
    const me = ++token, at = `${x.toFixed(1)},${y.toFixed(1)}`;
    wanted = at;
    const model = await load().catch(() => null);
    if (me !== token) return;
    const j = model?.drop(x, y);
    if (!j) {
      wanted = null;
      app.ui.toast(model ? pick("This map follows only rain that falls on India. Try a place inside the border.", "यह नक्शा सिर्फ़ भारत में गिरी बारिश का पीछा करता है। सीमा के अंदर कोई जगह चुनें।") : pick("The rivers could not be loaded. Please try again.", "नदियां लोड नहीं हो सकीं। फिर कोशिश करें।"));
      return;
    }
    const { course, wet, end, legs } = j, [ex, ey] = course.pts.slice(-2), named = legs.filter((l) => l.name);
    const words = endText(end, { lake: end.kind === "lake" && (end.name || app.waters.lakeAt(ex, ey, 4)?.name), river: named.length > 0 });
    const stops = stopsOf(j, chooseStops(course, app.data.cities), pointAt);
    for (const s of stops) if (s.join) s.label = s.place ? placeName(s.place.name) : s.onward ? placeName(s.into) : pick(`${s.from} meets ${s.into}`, `${placeName(s.from)} और ${placeName(s.into)} का संगम`);
    const way = [...new Set(named.map((l) => placeName(l.name)))], born = performance.now(), km = int(Math.max(1, course.length));
    const old = trails.findIndex((t) => t.spot === at);
    if (old >= 0) trails.splice(old, 1);
    trails.unshift({ spot: at, pts: course.pts, end, km: course.length, short: words.short });
    trails.length = Math.min(trails.length, KEEP);
    close(true);
    sail().take({
      spot: at, course, stops, wet, dry: !legs.length, kind: pick("Follow a raindrop", "बारिश की बूंद के साथ"),
      start: () => `<h2>${pick("A drop of rain falls here", "यहां बारिश की एक बूंद गिरी")}</h2>
        <p>${pick(`It will travel about ${km} km.`, `यह लगभग ${km} किमी का सफ़र करेगी।`)} ${!legs.length ? pick("It meets no river on the way.", "रास्ते में इसे कोई नदी नहीं मिलती।")
          : wet < 1.5 ? pick("A river runs right here.", "नदी यहीं पास बहती है।") : pick(`First ${int(wet)} km over the ground, down to the nearest river.`, `पहले ${int(wet)} किमी ज़मीन पर, नीचे की नदी तक।`)}</p>
        ${way.length ? `<p class="rn-way"><span class="muted">${pick("Its rivers:", "इसकी नदियां:")}</span> ${way.map(esc).join(" → ")}</p>` : ""}
        <p><span class="muted">${end.kind === "out" ? pick("It leaves India for:", "भारत से आगे:") : pick("It ends in:", "अंत:")}</span> ${esc(say(words.short))}</p>`,
      stop: (s) => (s.join ? `<h2>${esc(s.label)}</h2><p>${esc(say(joinText(s, j.arm)))}</p>` : null),
      end: () => `<h2 tabindex="-1">${esc(say(words.head))}</h2><p>${esc(say(words.text))}</p>
        <p>${pick(`${km} km from where it fell.`, `जहां गिरी थी वहां से ${km} किमी।`)} ${pick("Now try a place on the other side of the hills.", "अब पहाड़ियों के दूसरी ओर की कोई जगह आज़माएं।")}</p>
        <p class="muted rn-note">${pick("Worked out from heights every 2 km and the rivers of OpenStreetMap. Near a ridge, real water may take another way.", "हर 2 किमी की ऊंचाई और OpenStreetMap की नदियों से निकाला गया। पहाड़ी की धार के पास असली पानी दूसरा रास्ता ले सकता है।")}</p>`,
      draw: (ctx, t) => drawDrop(ctx, { t, age: still.matches ? null : performance.now() - born }),
      button: [pick("Another drop", "एक और बूंद"), () => open()],
    }, facts);
    wanted = null;
    app.hash.update();
  }

  /** quiet: a drop was let fall, and the boat's panel takes the place of this one. */
  function close(quiet = false) {
    if (!isOpen) return;
    isOpen = false;
    if (!quiet) { token++; wanted = null; }
    if (app.state.onClick === onClick) app.state.onClick = null;
    if (!quiet && el.contains(document.activeElement)) refocus(document.getElementById("btn-explore"));
    el.hidden = true;
    document.body.classList.remove("guide-on", "rain-pick");
    before();
    app.requestDraw();
  }

  app.registerOverlay({
    id: "rain-trails", z: 41.5, space: "world", // under the way of the boat
    draw(ctx, cam) {
      const now = tale();
      if (isOpen || now) drawTrails(ctx, cam.scale, trails.filter((t) => t.spot !== now?.spot));
    },
  });
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if ("close" in b.dataset) close();
    else if (b.dataset.spot) fallAt(...SPOTS[+b.dataset.spot].slice(2, 4));
  });
  app.hash.register("rain", {
    get: () => wanted || tale()?.spot || null,
    set(v) {
      if (v === (wanted || tale()?.spot || null)) return;
      const at = (v || "").split(",").map(Number);
      if (!v) { if (tale()) sail().close(); return; }
      if (at.length !== 2 || !at.every(Number.isFinite)) return;
      app.extensions ? open(at) : app.on("extensions", () => { open(at); });
    },
  });
  return { open, close, get isOpen() { return isOpen; }, get inStory() { return false; } };
}
