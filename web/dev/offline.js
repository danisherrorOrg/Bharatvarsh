// The package kept on the device (js/ext/explore/offline.js, sw.js), then opened while the server gives no answer. One step after the other.
const SITE = "/site/";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, fn, ms = 20000) {
  const end = performance.now() + ms;
  for (;;) {
    let v = null;
    try { v = await fn(); } catch { /* not there yet */ }
    if (v) return v;
    if (performance.now() > end) throw new Error(`timed out: ${what}`);
    await wait(80);
  }
}
let f = null, n = 0;
const $ = (s) => f.contentDocument.querySelector(s), text = (s) => $(s)?.innerText || "", app = () => f.contentWindow.__app;
async function open(path, map = true) {
  f?.remove();
  f = document.createElement("iframe");
  f.style.cssText = "width:1100px;height:760px;border:0";
  f.src = `${SITE}${path.replace("#", `?n=${++n}#`)}`;
  document.getElementById("frames").append(f);
  if (map) await until("the map", () => app()?.explore && app().ui.mapToggles().length >= 15 && (!$("#loading") || getComputedStyle($("#loading")).display === "none"));
}
const STEPS = {
  async "the map is kept on the device"() {
    await open("#offline=1");
    await until("the button with the size", () => $(".offline [data-do=save]") && /\d MB to download/.test(text(".offline")));
    $(".offline [data-do=save]").click();
    await until("the copy", () => /Ready: this map/.test(text(".offline")), 90000);
    await open("#citymap=jaipur");
    await until("Jaipur's drawing", () => $("#citymap.cm-ready"));
    await open("places/rajasthan/barmer.html", false);
    await until("the plain page", () => /Barmer/.test(text("h1")));
    await wait(500); // it is put away after it is shown
  },
  async "without a connection the map opens, with its lenses"() {
    await fetch("/dev/cut");
    let gone = false;
    try { await fetch(`${SITE}og-image.png`, { cache: "no-store" }); } catch { gone = true; }
    if (!gone) throw new Error("the site still answers");
    await open("#lens=literacy&state=IN-RJ");
    await until("the card and the legend", () => /rajasthan/i.test(text("#city-panel")) && /Literacy/i.test(text("#legend")));
  },
  async "so do Study, the trains and the search"() {
    await open("#study=physical.1");
    await until("the chapter", () => /himalaya/i.test(f.contentDocument.body.innerText));
    for (const name of ["trains", "search", "waters", "relief", "eras"]) if (!(await app().loadData(name))) throw new Error(`${name} is missing`);
  },
  async "a city map that was opened before is there, and another says what is wrong"() {
    await open("#citymap=jaipur");
    await until("Jaipur's drawing", () => $("#citymap.cm-ready"));
    await open("#citymap=agra");
    await until("the words", () => /could not be loaded. Check your connection/.test(text("#citymap")));
  },
  async "a plain page that was opened before is there, and another says what is wrong"() {
    await open("places/rajasthan/barmer.html", false);
    await until("Barmer", () => /Barmer/.test(text("h1")));
    await open("places/rajasthan/jaipur.html", false);
    await until("the words", () => /There is no internet/.test(text("body")) && $("a").href === `${location.origin}${SITE}`);
  },
  async "it can be removed again"() {
    await fetch("/dev/mend");
    await open("#offline=1");
    (await until("the button", () => $(".offline [data-do=remove]"))).click();
    await until("its end", async () => $(".offline [data-do=save]") && !(await caches.keys()).length && !(await navigator.serviceWorker.getRegistration(SITE)));
  },
};
const results = [];
for (const [name, fn] of Object.entries(STEPS)) {
  try { await fn(); results.push({ name, ok: true, why: "" }); } catch (err) { results.push({ name, ok: false, why: err.message }); }
}
document.getElementById("out").textContent = JSON.stringify(results, null, 1);
if (new URLSearchParams(location.search).has("report")) await fetch("/dev/report", { method: "POST", body: JSON.stringify(results) });
