// "Explore": ways into the map beside looking around it. A menu in the top bar opens
//   siteTour.js six steps that show how the site works         (no link)
//   ../myIndia  the places you have been to, and sets to complete  #mine=1
//   ../study    lessons by chapters, memory cards, questions  #study=physical.3, study=class9
//   ../gondwana  a globe: India from Gondwana to Asia       #drift=66
//   stories.js  short guided tours, step by step              #story=ganga, ganga.2
//   lives.js    great lives as such tours, from place to place  #story=lives, life-gandhi.3
//   sail.js     a boat down a river, from city to city         #sail=Ganga
//   ../raindrop a drop of rain, from anywhere to the sea        #rain=1780.4,1753.0
//   quiz.js     find, name and compare places                 (no link: every game is new)
//   mystery.js  one hidden district a day, six guesses        #mystery=today
//   games.js    battle cards, guess the topic or the number, round trip  #game=menu, cards, topic, number, trip
//   compare.js  two to four places side by side               #compare=s:MH,s:TN,s:KL
//   ../trueSize a state laid over another place at its true size  #size=RJ-DEU
//   myState.js  a state's rank on every measure                #ranks=KL, KL,literacy
//   indiaWorld.js  India among all countries on ten measures   #world=all, world=gdp
//   pyramid.js  men and women of each age in India, a state or a district  #ages=IN, ages=KL
//   split.js    two lenses with a divider to drag             #lens=literacy&lens2=mpi_poor
//   two.js      two lenses in one map, in nine colours         #two=literacy,sex_ratio
//   suit.js     sliders for what matters, and the districts that match  #suit=summer3,rain-2
//   ../languages words of each language, by pressing the map     #hear=all, hear=telugu
//   future.js   hot days, warm nights and rain around 2050, and the city like that today  #future=hot,rise,2050,33-500100000
//   ../built    India and each city built over, from 1975 to 2020  #growing=india,1990, #growing=07-500100000
//   cyclones.js every cyclone since 1990, year by year        #cyclones=1999
//   eras.js     who ruled where, in sixteen eras             #era=mauryas
//   ../moving   a menu of what plays over time; trains by the timetable  #moving=1, #trains=08:30, 12301
//   ../moving/people.js  people per km² in the twelve censuses since 1901  #people=1951, 1951,RJ
//   animals.js  for children: where each animal has been seen   (no link; #animal=tiger shows one)
//   printMap.js a white outline map, with names or blank      (no link)
//   lensTable.js  any lens as a table, and the legend's averages #lens=literacy&list=1
//   kiosk.js    the map runs by itself, for a class or a hall    #running=1, running=class9
//   offline.js  a copy on the device, and the home screen     #offline=1
//   placeOfDay.js a city, a peak or a monument, another each day   (no link; also on the welcome card)
//   surprise.js a district that stands out, another each time  (no link: its card has one)
// Each exports setup(app, ui) → {open(), close(), isOpen}; only one is open at a time. close(true): another one takes its place.
// app.explore has them by name (app.explore.quiz.open("states") starts a round) and addLoose(), below.
import { icon } from "../../ui/icon.js";
import { esc } from "../../format.js";
import { bigText, setBigText } from "../../ui/bigText.js";
import { lang, pick } from "../../i18n/index.js";
import * as siteTour from "./siteTour.js";
import * as stories from "./stories.js";
import * as sail from "./sail.js";
import * as quiz from "./quiz.js";
import * as mystery from "./mystery.js";
import * as games from "./games.js";
import * as compare from "./compare.js";
import * as mystate from "./myState.js";
import * as world from "./indiaWorld.js";
import * as ages from "./pyramid.js";
import * as split from "./split.js";
import * as two from "./two.js";
import * as suit from "./suit.js";
import * as future from "./future.js";
import * as cyclones from "./cyclones.js";
import * as eras from "./eras.js";
import * as animals from "./animals.js";
import * as printMap from "./printMap.js";
import * as picture from "../picture/index.js";
import * as placeOfDay from "./placeOfDay.js";
import * as surprise from "./surprise.js";
import * as study from "../study/index.js";
import * as raindrop from "../raindrop/index.js";
import * as myIndia from "../myIndia/index.js";
import * as trueSize from "../trueSize/index.js";
import * as languages from "../languages/index.js";
import * as moving from "../moving/index.js";
import * as built from "../built/index.js";
import * as people from "../moving/people.js";
import * as drift from "../gondwana/index.js";
import * as lensTable from "./lensTable.js";
import * as kiosk from "./kiosk.js";
import * as offline from "./offline.js";

const ITEMS = [
  { id: "tour", icon: "gate", name: pick("Show me around", "साइट की सैर"), text: pick("How this map works, in six short steps.", "यह नक्शा कैसे चलता है, छह छोटे क़दमों में।"), mod: siteTour },
  { id: "study", icon: "l-literacy", name: pick("Study", "पढ़ाई"), text: pick("Geography by chapters or by class: lessons on the map, cards, questions.", "अध्याय या कक्षा से भूगोल: नक्शे पर पाठ, कार्ड, सवाल।"), mod: study },
  { id: "drift", icon: "drift", name: pick("From Gondwana to the Himalaya", "गोंडवाना से हिमालय तक"), text: pick("A globe on which India crosses the ocean and meets Asia.", "ग्लोब, जिस पर भारत समुद्र पार कर एशिया से मिलता है।"), mod: drift },
  { id: "stories", icon: "pedia", name: "Guided stories", text: pick("Trips and tales: the Ganga, the road to freedom, the monsoon.", "यात्राएं और कहानियां: गंगा, आज़ादी की राह, मानसून।"), mod: stories },
  { id: "lives", icon: "people", name: pick("Great lives", "महान जीवन"), text: pick("The Buddha, Lakshmibai, Gandhi and 16 others, followed from place to place.", "बुद्ध, लक्ष्मीबाई, गांधी और 16 दूसरे, एक जगह से दूसरी जगह।"), mod: { setup: (app) => ({ open: () => app.explore.stories.open("lives"), close() {}, isOpen: false }) } },
  { id: "sail", icon: "boat", name: pick("Sail down a river", "नाव से नदी की यात्रा"), text: pick("A boat follows the river and stops at the cities on its banks.", "नाव नदी के साथ चलती है और किनारे के शहरों पर रुकती है।"), mod: sail },
  { id: "rain", icon: "l-rain", name: pick("Follow a raindrop", "बारिश की बूंद के साथ"), text: pick("Press anywhere: a drop falls there and runs to the sea.", "कहीं भी दबाएं: वहां एक बूंद गिरती है और समुद्र तक जाती है।"), mod: raindrop },
  { id: "mine", icon: "check", name: pick("My India", "मेरा भारत"), text: pick("Mark the places you have been, and watch the map fill.", "जहां आप जा चुके हैं वहां निशान लगाएं, और नक्शा भरते देखें।"), mod: myIndia },
  { id: "today", icon: "w-landmark", name: pick("Place of the day", "आज की जगह"), text: pick("A city, a peak or a monument, another one each day.", "एक शहर, चोटी या धरोहर, हर दिन नई।"), mod: placeOfDay },
  { id: "surprise", icon: "die", name: pick("Surprise me", "चौंकाइए"), text: pick("Jump to a district that stands out, and see why.", "किसी ख़ास ज़िले पर पहुंचिए और देखिए कि वह ख़ास क्यों है।"), mod: surprise },
  { id: "quiz", icon: "help", name: "Quiz: find the place", text: "Ten questions on states, cities, rivers, peaks and more.", mod: quiz },
  { id: "mystery", icon: "search", name: pick("Mystery district of the day", "आज का रहस्यमय ज़िला"), text: pick("One hidden district, six guesses, a clue after each miss.", "एक छिपा ज़िला, छह कोशिशें, हर चूक पर एक सुराग।"), mod: mystery },
  { id: "games", icon: "play", name: pick("Play", "खेलें"), text: pick("Quizzes, animals, battle cards and a mystery district.", "प्रश्नोत्तरी, जानवर, तुरुप के पत्ते और एक रहस्यमय ज़िला।"), mod: games },
  { id: "ask", icon: "table", name: pick("Ask the figures", "आंकड़ों से पूछें"), text: pick("Rank, filter and chart any number.", "किसी भी आंकड़े का क्रम, छंटाई और चार्ट।"), mod: { setup: (app) => ({ open: () => app.setMode("advisor", { id: "explorer" }), close() {}, isOpen: false }) } }, // ext/advisors
  { id: "figures", icon: "pop", name: pick("India in numbers", "आंकड़ों में भारत"), text: pick("People, output, literacy and more: each with its ranking.", "लोग, उत्पादन, साक्षरता और बहुत कुछ: हर एक का क्रम।"), mod: { setup: (app) => ({ open: () => app.reports.open("population"), close() {}, isOpen: false }) } }, // ui/yieldReport.js
  { id: "compare", icon: "l-sex-ratio", name: "Compare places", text: "Two to four states, districts or cities, side by side.", mod: compare },
  { id: "size", icon: "overlap", name: pick("True size", "असली आकार"), text: pick("Lay your state over another state or a country.", "अपने राज्य को किसी दूसरे राज्य या देश के ऊपर रखकर देखें।"), mod: trueSize },
  { id: "mystate", icon: "podium", name: pick("My state's ranks", "मेरे राज्य के स्थान"), text: pick("Choose your state and see where it stands on everything.", "अपना राज्य चुनें और देखें कि वह हर बात में कहां खड़ा है।"), mod: mystate },
  { id: "world", icon: "globe", name: pick("India in the world", "दुनिया में भारत"), text: pick("India's rank among all countries on ten measures.", "दस बातों में सभी देशों के बीच भारत का स्थान।"), mod: world },
  { id: "ages", icon: "l-age", name: pick("Age pyramid", "आयु पिरामिड"), text: pick("Men and women of each age, in India, a state or a district.", "हर उम्र के पुरुष और महिलाएं: भारत, राज्य या ज़िले में।"), mod: ages },
  { id: "3d", icon: "hills", name: pick("India in 3D", "3D में भारत"), text: pick("The land as a model to turn, figures as heights, and cuts across the country.", "घुमाकर देखने का मॉडल, ऊंचाई में आंकड़े, और देश की काट।"), mod: { setup: (app) => ({ open: () => app.india3d?.open(), close() {}, isOpen: false }) } }, // ext/india3d: its address closes it
  { id: "citymaps", icon: "map", name: pick("Illustrated city maps", "चित्रों वाले शहर के नक्शे"), text: pick("Every city on this map as a drawn picture, with its places and facts.", "इस नक्शे का हर शहर चित्र के रूप में, उसकी जगहों और तथ्यों के साथ।"), mod: { setup: (app) => ({ open: () => app.cityMap?.open(), close() {}, isOpen: false }) } }, // ext/cityMap: its address closes it
  { id: "split", icon: "layers", name: "Two lenses side by side", text: "Drag a line between, say, literacy and poverty.", mod: split },
  { id: "two", icon: "nine", name: pick("Two measures in one map", "एक नक्शे में दो आंकड़े"), text: pick("Say, where many can read and where few women live, in nine colours.", "जैसे कहां ज़्यादा लोग पढ़ सकते हैं और कहां महिलाएं कम हैं, नौ रंगों में।"), mod: two },
  { id: "moving", icon: "t-metro", name: pick("Things that move", "चलती-फिरती चीज़ें"), text: pick("Trains through a day by the timetable, people since 1901, cyclones, boats, raindrops.", "समय-सारणी से दिन भर की ट्रेनें, 1901 से लोग, चक्रवात, नावें, बारिश की बूंदें।"), mod: moving },
  { id: "suit", icon: "sliders", name: pick("Where would suit you?", "आपके लिए कौन सी जगह?"), text: pick("Say what matters to you, and see the ten districts that match best.", "बताएं कि आपके लिए क्या ज़रूरी है, और दस सबसे मिलते ज़िले देखें।"), mod: suit },
  { id: "hear", icon: "l-language", name: pick("Hear the languages", "भाषाएं सुनिए"), text: pick("Press a state and hear hello and water in its language.", "किसी राज्य को दबाएं और उसकी भाषा में नमस्ते और पानी सुनें।"), mod: languages },
  { id: "grow", icon: "l-developed", name: pick("Cities growing since 1975", "1975 से बढ़ते शहर"), text: pick("Watch a city, or all India, being built over, as satellites saw it.", "किसी शहर या पूरे भारत को फैलते देखें, उपग्रहों की नज़र से।"), mod: built },
  { id: "future", icon: "l-temperature", name: pick("Your city in 2050", "2050 में आपका शहर"), text: pick("How hot it may get, and the city that already feels like that.", "कितनी गर्मी हो सकती है, और वह शहर जो आज ही वैसा है।"), mod: future },
  { id: "cyclones", icon: "cyclone", name: pick("Cyclones year by year", "साल-दर-साल चक्रवात"), text: pick("Watch the storms cross both seas since 1990, and follow the known ones.", "1990 से दोनों सागरों के तूफ़ान चलते देखें, और जाने-माने तूफ़ानों के साथ चलें।"), mod: cyclones },
  { id: "eras", icon: "pedia", name: pick("India through the ages", "युगों में भारत"), text: pick("Sixteen eras on the map: realms, capitals, and what still stands.", "नक्शे पर सोलह युग: राज्य, राजधानियां, और जो आज भी खड़ा है।"), mod: eras },
  { id: "people", icon: "l-people", name: pick("People since 1901", "1901 से अब तक लोग"), text: pick("Watch every district fill in the twelve censuses up to 2011.", "2011 तक की बारह जनगणनाओं में हर ज़िले को भरते देखें।"), mod: people },
  { id: "animals", icon: "l-forest", name: "Find the animals", text: "For children: press an animal, see where it has been seen.", mod: animals },
  { id: "print", icon: "print", name: "Map to print", text: "A white outline map of India or a state, with names or blank.", mod: printMap },
  { id: "picture", icon: "share", name: pick("My district poster", "मेरे ज़िले का पोस्टर"), text: pick("Its shape, best ranks and a fact, to send; or the map as a picture.", "उसका आकार, सबसे अच्छे स्थान और एक तथ्य, भेजने के लिए; या नक्शे का चित्र।"), mod: picture },
  { id: "table", icon: "table", name: pick("A lens as a table", "लेंस की तालिका"), text: pick("Every district in order, by the lens that is on. Save it as CSV.", "जो लेंस चालू है उसके हिसाब से सभी ज़िले। CSV में सहेजें।"), mod: lensTable },
  { id: "kiosk", icon: "play", name: pick("Leave it running", "अपने-आप चलने दें"), text: pick("For a class or an exhibition: the map moves on by itself.", "कक्षा या प्रदर्शनी के लिए: नक्शा अपने-आप आगे बढ़ता है।"), mod: kiosk },
  { id: "offline", icon: "l-phone", name: pick("Use without internet", "बिना इंटरनेट के"), text: pick("Put the map on your home screen and keep it on this device.", "नक्शा होम स्क्रीन पर लगाएं और इसी डिवाइस पर रखें।"), mod: offline },
];

// The menu: six good places to start, each with a line of its own, and under them everything else by name only (what it is stands in its title), in
// columns. On a phone the headings fold, all closed at first. What is in ITEMS and not here (the people since 1901, the growing cities, the
// cyclones, the boat, the raindrop) is in the menu of "Things that move", and the search box finds it.
const STARTS = { // id: the line under its name
  citymaps: pick("Every city as a drawn picture.", "हर शहर एक चित्र के रूप में।"), stories: pick("The Ganga, freedom, the monsoon.", "गंगा, आज़ादी, मानसून।"), "3d": pick("The land as a model to turn.", "ज़मीन का मॉडल, जिसे घुमा सकते हैं।"),
  games: pick("Quizzes, animals, battle cards.", "प्रश्नोत्तरी, जानवर, तुरुप के पत्ते।"), compare: pick("States, districts or cities, side by side.", "राज्य, ज़िले या शहर, साथ-साथ।"), ask: pick("Rank, filter and chart any number.", "किसी भी आंकड़े का क्रम, छंटाई और चार्ट।"),
};
const COLUMNS = [
  [[pick("Learn", "सीखें"), ["tour", "study", "lives", "eras", "drift", "moving", "hear"]]],
  [[pick("India in figures", "आंकड़ों में"), ["figures", "world", "ages", "size", "split", "two", "table"]]],
  [[pick("For you", "आपके लिए"), ["today", "surprise", "mine", "mystate", "suit", "future"]]],
  [[pick("Games", "खेल"), ["quiz", "mystery", "animals"]], [pick("Take it with you", "साथ ले जाएं"), ["print", "picture", "offline", "kiosk"]]],
];

export function install(app) {
  if (!document.getElementById("explore-css")) {
    const l = document.createElement("link");
    l.id = "explore-css";
    l.rel = "stylesheet";
    l.href = new URL("../../../css/explore.css", import.meta.url).href;
    document.head.appendChild(l);
  }
  const parts = new Map();
  const closeOthers = (id) => { for (const [k, p] of parts) if (k !== id && p.isOpen) p.close(true); };
  // One thing at a time, the newest in front: a part that opens ends the advisors and the City View, and a city's card does not stay in the way
  // of two lenses or of a comparison. These start from the whole of India, unless the map is on a state that was opened.
  const FROM_INDIA = ["split", "two", "compare"], PANELS = ["compare", "mystate", "world", "ages", "table"]; // the second: where a city's or a state's card stands, too
  const opened = (id) => {
    hide();
    closeOthers(id);
    if (app.mode) app.setMode(null);
    if (!FROM_INDIA.includes(id) || parts.get(id).isOpen) return;
    const framed = app.state.selectedState != null;
    app.siteCard?.close();
    app.clearSelection();
    if (!framed) app.home();
  };
  for (const it of ITEMS) parts.set(it.id, it.mod.setup(app, { opened: () => opened(it.id) }));
  app.on("viewed", () => {
    if (app.state.selectedCity || app.state.selectedState != null) for (const id of PANELS) if (parts.get(id).isOpen) parts.get(id).close(true);
  });

  const pop = document.createElement("div");
  pop.id = "explore-pop";
  pop.className = "panel ex-pop";
  pop.hidden = true;
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", "Explore");
  const item = (id) => ITEMS.find((it) => it.id === id);
  const start = (it) => `<button type="button" class="wl-step ex-start" data-go="${it.id}"><span class="wl-ic">${icon(it.icon, "•", { size: 24 })}</span>
    <span><b>${esc(it.name)}</b><small>${esc(STARTS[it.id])}</small></span></button>`;
  const row = (it) => `<button type="button" class="ex-item" data-go="${it.id}" title="${esc(it.text)}" aria-description="${esc(it.text)}">${icon(it.icon, "•", { size: 16 })}<span>${esc(it.name)}</span></button>`;
  const group = ([name, ids]) => `<section class="ex-group"><h3 data-en><button type="button" data-fold>${esc(name)}</button></h3>
    <div class="ex-items">${ids.map((id) => row(item(id))).join("")}</div></section>`;
  pop.innerHTML = `<h2 data-en>${pick("Good places to start", "यहां से शुरू करें")}</h2><div class="ex-starts">${Object.keys(STARTS).map((id) => start(item(id))).join("")}</div>
    <div class="ex-cols">${COLUMNS.map((c) => `<div>${c.map(group).join("")}</div>`).join("")}</div>
    <div class="ex-foot"><button type="button" class="ex-set" data-big aria-pressed="${bigText()}"><span aria-hidden="true">A<b>A</b></span><span>Bigger text</span></button>` +
    `<button type="button" class="ex-set ex-lang" data-lang data-en>${lang() === "hi" ? "English" : "हिन्दी में देखें"}</button></div>`;
  const narrow = matchMedia("(max-width: 720px)"), groups = [...pop.querySelectorAll(".ex-group")];
  let unfolded = null;
  const fold = () => {
    for (const g of groups) {
      const head = g.querySelector("[data-fold]"), on = !narrow.matches || g === unfolded;
      head.disabled = !narrow.matches; // a plain heading where nothing folds
      narrow.matches ? head.setAttribute("aria-expanded", String(on)) : head.removeAttribute("aria-expanded");
      g.querySelector(".ex-items").hidden = !on;
    }
  };
  narrow.addEventListener("change", fold);
  fold();
  document.body.appendChild(pop);
  app.ui.addTopButton({ id: "btn-study", icon: "l-literacy", label: pick("Study", "पढ़ाई"), title: pick("Study: lessons on the map, memory cards and questions", "पढ़ाई: नक्शे पर पाठ, याद करने के कार्ड और सवाल"),
    onClick: () => { const s = parts.get("study"); s.isOpen ? s.close() : s.open(); } });
  const btn = app.ui.addTopButton({ id: "btn-explore", icon: "explore", label: "Explore", title: "Stories, a quiz, and ways to compare",
    onClick: (e) => { e.stopPropagation(); pop.hidden ? show() : hide(); } });
  btn?.setAttribute("aria-haspopup", "dialog");
  btn?.setAttribute("aria-expanded", "false");
  function show() {
    unfolded = null;
    fold();
    pop.hidden = false;
    btn?.setAttribute("aria-expanded", "true");
    const b = btn?.getBoundingClientRect();
    pop.style.top = `${(document.getElementById("topbar")?.offsetHeight || 40) + 6}px`;
    pop.style.left = `${Math.max(8, Math.min(innerWidth - pop.offsetWidth - 8, b ? b.left : 8))}px`;
    pop.querySelector("button:enabled").focus();
  }
  function hide() {
    if (pop.hidden) return;
    pop.hidden = true;
    btn?.setAttribute("aria-expanded", "false");
  }
  pop.addEventListener("click", (e) => {
    if (e.target.closest("[data-lang]")) return document.getElementById("btn-lang").click();
    const head = e.target.closest("[data-fold]");
    if (head) { const g = head.closest(".ex-group"); unfolded = g === unfolded ? null : g; fold(); g.scrollIntoView({ block: "nearest" }); return; }
    const big = e.target.closest("[data-big]");
    if (big) { setBigText(!bigText()); big.setAttribute("aria-pressed", String(bigText())); return; }
    const go = e.target.closest("[data-go]")?.dataset.go;
    if (go) { hide(); parts.get(go).open(go === "picture" ? "poster" : undefined); }
  });
  pop.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.stopPropagation(); hide(); btn?.focus(); }
    const rows = [...pop.querySelectorAll("button")].filter((b) => b.offsetParent && !b.disabled), step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) { e.preventDefault(); rows[(rows.indexOf(document.activeElement) + step + rows.length) % rows.length].focus(); }
  });
  document.addEventListener("pointerdown", (e) => { if (!pop.hidden && !pop.contains(e.target) && !btn?.contains(e.target)) hide(); });
  app.on("escape", () => {
    for (const p of parts.values()) if (p.isOpen) { p.close(); return true; }
    return false;
  });
  // A link opened during a quiz (an address pasted, Back) shows what it names, not a map without names.
  window.addEventListener("hashchange", () => { if (parts.get("quiz").isOpen) parts.get("quiz").close(); });
  app.on("mode", ({ name }) => { if (name) closeOthers(null); }); // the City View and the advisors take the screen
  app.explore = Object.fromEntries(parts);
  app.on("startagain", () => { // the star in the top bar (main.js)
    hide();
    for (let v, n = 0; n < 9 && (v = app.explore.loose()[0]); n++) v.close(true);
    closeOthers(null);
    app.india3d?.close();
    app.cityMap?.close();
  });
  /** Something else was picked in the search box: what speaks of the last place closes. */
  app.explore.leave = () => { for (const id of ["stories", "sail", "rain", "cyclones", "hear", "eras", "moving", "animals", "games"]) if (parts.get(id).isOpen) parts.get(id).close(); };
  /** The open panels that the address does not name: Back closes them (app/api.js). */
  const page = { get isOpen() { return Boolean(document.getElementById("brief")); }, close: () => document.querySelector("#brief [data-close]")?.click() }; // a page to print, any
  // Full-screen views of other modules (the 3D view of a peak): the last one opened is on top, and Back closes it alone.
  const views = new Set(), order = [];
  const onTop = () => {
    for (const v of views) if (v.isOpen !== order.includes(v)) v.isOpen ? order.push(v) : order.splice(order.indexOf(v), 1);
    return order.at(-1);
  };
  /** Have Back close a view that the address does not name: addLoose({get isOpen(), close()}) → remove(). Coming and going as a child of
   *  <body>, or by a class of <body>, is noticed; a view that shows in another way calls app.hash.panels() when it opens and closes. */
  app.explore.addLoose = (view) => { views.add(view); return () => { views.delete(view); if (order.includes(view)) order.splice(order.indexOf(view), 1); }; };
  app.explore.loose = () => { const v = onTop(); return page.isOpen ? [page] : v ? [v] : ["quiz", "animals", "stories", "sail", "rain", "tour"].map((id) => parts.get(id)).filter((p) => p.isOpen && !p.inStory); };
  // They and the Almanac show by a class of the page or by coming and going in it.
  const seen = new MutationObserver(() => { onTop(); app.hash.panels(); });
  seen.observe(document.body, { attributes: true, attributeFilter: ["class"], childList: true });
  const almanac = document.getElementById("pedia");
  if (almanac) seen.observe(almanac, { attributes: true, attributeFilter: ["hidden", "class"] });
}
