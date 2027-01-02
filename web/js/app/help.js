// Keyboard & mouse cheat-sheet.
import { icon } from "../ui/icon.js";
import { bigTextButton } from "../ui/bigText.js";
import { millionsShown } from "../format.js";
import { isCoarse } from "../ui/touchWords.js";
import { lang, pick } from "../i18n/index.js";

const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");
const MOD = isMac ? "⌘" : "Ctrl";

const ROWS = [
  ["Move", [
    [["Drag", "←↑→↓", "WASD"], "Pan the map"],
    [["Scroll", "+", "–"], "Zoom in and out"],
    [["Double-click"], "Zoom in on a spot"],
    [["Two fingers"], "Pinch to zoom, drag to pan (touch)"],
    [["Tab", "Enter"], "With the map in focus: open what is under the cross in the middle"],
    [["H"], "Back to the whole of India"],
    [["★"], "The star at the top: close everything and start again"],
    [["Minimap"], "Click or drag to jump"],
  ]],
  ["Explore", [
    [["Click city"], "Open the city screen"],
    [["A city's five numbers"], "Farm workers, industry workers, yearly output (₹), IT and finance workers, arts and service workers. Census 2011; the output is an estimate"],
    [["Click land"], "Open that district and its state"],
    [["Click a site"], "Open its card, with links to read more"],
    [["/", `${MOD} K`], "Search every place on the map and the lenses, by old or Hindi names too"],
    [["L", "Shift L"], "Next / previous lens"],
    [["Legend"], "Point at the scale, drag along it or use the arrow keys, to show only that range"],
    [["R"], "Show or hide resources"],
    [["C"], "Hide labels: every name, sign and road goes, or comes back"],
    [["Compass"], "Stories, games, two places or two lenses side by side"],
    [["हिन्दी"], "The interface in Hindi, and back (on a phone: in the compass menu)"],
    [["Drag on minimap"], "Draw a box to show that area"],
  ]],
  ["Panels", [
    [["?"], "This help"],
    [["Esc"], "Close help, search, Almanac, then the panel"],
  ]],
];

// Where there is no keyboard: what fingers do, and only that. Both languages are here.
const TOUCH = [
  [["Move", "चलें"], [
    [["Drag", "खींचें"], ["Move the map with one finger", "एक उंगली से नक्शा खिसकाएं"]],
    [["Pinch", "दो उंगलियां"], ["Two fingers apart: closer. Together: farther", "दो उंगलियां फैलाएं: पास। सिकोड़ें: दूर"]],
    [["Tap twice", "दो बार छुएं"], ["Closer, at that spot", "उसी जगह को पास से देखें"]],
    [["★", "★"], ["The star at the top: close everything and start again", "ऊपर का तारा: सब बंद करें और फिर से शुरू करें"]],
  ]],
  [["Open", "खोलें"], [
    [["Tap a city", "शहर छुएं"], ["Its card: sights, figures, and its drawn map", "उसका कार्ड: देखने की जगहें, आंकड़े और चित्रों वाला नक्शा"]],
    [["Tap the land", "ज़मीन छुएं"], ["That district and its state", "वह ज़िला और उसका राज्य"]],
    [["Tap a sign", "चिह्न छुएं"], ["A temple, a station, a dam, a mine: its card", "मंदिर, स्टेशन, बांध, खदान: उसका कार्ड"]],
    [["Swipe a card down", "कार्ड नीचे खींचें"], ["Close it, on a phone", "फ़ोन पर उसे बंद करें"]],
  ]],
  [["Find", "खोजें"], [
    [["Search", "खोज"], ["Any place or topic, by old or Hindi names too", "कोई भी जगह या विषय, पुराने या हिंदी नाम से भी"]],
    [["Lenses", "लेंस"], ["Colour the map by a figure. Drag along the scale to show only that range", "नक्शे को किसी आंकड़े से रंगें। सिर्फ़ उतना दिखाने के लिए पैमाने पर उंगली खींचें"]],
    [["Layers", "परतें"], ["Rivers, roads, temples and more, on or off", "नदियां, सड़कें, मंदिर वगैरह, चालू या बंद"]],
    [["Explore", "खोजबीन"], ["Stories, games and comparisons", "कहानियां, खेल और तुलना"]],
  ]],
];

export function initHelp() {
  const touch = isCoarse();
  const modal = document.getElementById("help");
  if (!modal) return { open() {}, close() {}, get isOpen() { return false; } };
  const card = modal.querySelector(".help-card");
  let restore = null;
  card.innerHTML = `
    <button class="icon-btn help-close" data-close aria-label="Close help">${icon("close", "✕", { size: 13 })}</button>
    <h2 id="help-title">${icon("help", "?", { size: 22 })}<span>${touch ? pick("Using the map", "नक्शा चलाना") : "Controls"}</span></h2>
    <p class="help-big">${bigTextButton()}${lang() === "en" ? ` <button type="button" class="btn" data-millions aria-pressed="${millionsShown()}">${millionsShown() ? "Count in lakh and crore" : "Count in millions"}</button>` : ""}</p>
    <div class="help-cols"${touch ? " data-en" : ""}>${touch ? TOUCH.map(([title, rows]) => `<section><h3>${pick(...title)}</h3>${rows.map(([key, what]) => `<div class="help-row"><span class="keys"><kbd>${pick(...key)}</kbd></span><span>${pick(...what)}</span></div>`).join("")}</section>`).join("") : ROWS.map(([title, rows]) => `
      <section><h3>${title}</h3>${rows.map(([keys, what]) => `
        <div class="help-row"><span class="keys">${keys.map((k) => `<kbd>${k}</kbd>`).join("")}</span><span>${what}</span></div>`).join("")}
      </section>`).join("")}</div>
    <p class="help-foot"><button type="button" class="btn st-main" data-tour>${pick("Show me around", "साइट की सैर")}</button> <button type="button" class="btn" data-welcome>Show the welcome card</button></p>
    <p class="help-foot">Every number traces back to public data: open the <b>Almanac</b> for sources.
      The link in the address bar always reopens this exact view.
      ${pick("No map needed?", "नक्शे के बिना?")} <a href="places/${lang() === "hi" ? "hi/" : ""}index.html">${pick("Plain pages of every state, district and city", "हर राज्य, ज़िले और शहर के सादे पन्ने")}</a>.
      ${pick("No internet? Explore › Use without internet keeps the map on your device.", "इंटरनेट नहीं? खोजबीन › बिना इंटरनेट के से नक्शा अपने डिवाइस पर रखें।")}
      Source code: <a href="https://github.com/danisherrorOrg/Bharatvarsh" target="_blank" rel="noopener">github.com/danisherrorOrg/Bharatvarsh</a> (MIT; run it with uv, see its README).
      Something wrong? <a href="https://github.com/danisherrorOrg/Bharatvarsh/issues" target="_blank" rel="noopener">Report a problem</a>.
      Data licences: <a href="DATA-LICENCES.txt" target="_blank" rel="noopener">DATA-LICENCES.txt</a>.</p>
    <p class="help-foot"><b>Live weather and air.</b> A city's tooltip and panel, and the <b>Live now</b> lenses, show its
      weather and air now. Your browser fetches these straight from
      <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>, an outside service that sees your IP
      address. The only other outside service is Wikimedia Commons, for the sounds of Hear the languages, when you play one. They are model estimates, not station readings. Nothing older
      than 2 hours is shown. The card of a city or district also asks it for the rain of the next 7 days, a model's forecast. Data by Open-Meteo.com and CAMS (CC BY 4.0).</p>`;

  const close = () => {
    if (modal.hidden) return;
    modal.hidden = true;
    if (restore && document.contains(restore)) restore.focus();
    restore = null;
  };
  modal.addEventListener("click", (e) => {
    if (e.target.closest("[data-millions]")) return window.__app?.switchMillions(); // reloads the page, where it is
    if (e.target === modal || e.target.closest("[data-close]")) close();
  });
  modal.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    e.preventDefault(); // keep Tab inside the dialog: the close button and the links
    const f = [...card.querySelectorAll("button, a[href]")];
    f[(f.indexOf(document.activeElement) + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
  });

  return {
    open() {
      if (!modal.hidden) return;
      restore = document.activeElement;
      modal.hidden = false;
      card.querySelector("[data-close]").focus();
    },
    close,
    toggle() { modal.hidden ? this.open() : close(); },
    get isOpen() { return !modal.hidden; },
  };
}
