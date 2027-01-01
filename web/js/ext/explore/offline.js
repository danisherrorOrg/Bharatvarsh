// "Use without internet": install the site, and keep a copy of it on the device (issue 41).   #offline=1
// Nothing is kept unless the visitor asks, here or by installing the site. A kept copy is brought up to date whenever a newer
// version is opened (app/offline/copy.js), and the plain message at the foot offers that version to a page that was left open.
import { createCopy, versionAt } from "../../app/offline/copy.js";
import { canInstall, install, isInstalled, onInstallChange } from "../../app/offline/install.js";
import { lang, pick } from "../../i18n/index.js";
import { refocus } from "../../ui/infoPanel.js";
import { closeButton } from "./touch.js";

const KEY = "bharatvarsh.offline"; // "1": keep a copy; "0": removed by hand, so the installed app does not make it again
const WAIT = 6000, AGAIN = 30 * 60000; // after the page has loaded; how often a page left open asks for a newer version
const mb = (n) => `${Math.max(1, Math.round(n / 1e6))} MB`;
const store = { get: () => { try { return localStorage.getItem(KEY); } catch { return null; } }, set: (v) => { try { localStorage.setItem(KEY, v); } catch { /* storage blocked */ } } };

export function setup(app, { opened }) {
  const at = versionAt(import.meta.url);
  const framed = (() => { try { return !window.top.location.href; } catch { return true; } })(); // shown inside another site's page
  const copy = at && !framed && navigator.serviceWorker && window.caches ? createCopy(at) : null;
  const el = document.createElement("section");
  el.className = "panel guide offline";
  el.hidden = true;
  el.tabIndex = -1;
  el.dataset.en = ""; // every text here is in both languages already
  el.lang = lang();
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", pick("Use without internet", "बिना इंटरनेट के"));
  document.body.append(el);
  let isOpen = false, state = "none", size = null, job = null, part = 0, problem = "";

  const btn = (id, text, main) => `<button type="button" class="btn${main ? " st-main" : ""}" data-do="${id}">${text}</button>`;
  function copyHtml() {
    if (framed) return `<p>${pick("Open the map on its own page to keep it on this device:", "इसे इस डिवाइस पर रखने के लिए नक्शा उसके अपने पन्ने पर खोलें:")} <a href="https://bharatvarsh-seven.vercel.app/#offline=1" target="_blank" rel="noopener">bharatvarsh-seven.vercel.app</a></p>`;
    if (!copy) return `<p>${pick("This browser cannot keep the map. A private window often cannot either.", "यह ब्राउज़र नक्शा नहीं रख सकता। प्राइवेट विंडो भी अक्सर नहीं रख पाती।")}</p>`;
    if (job) return `<p role="status">${pick("Saving… keep this page open.", "सहेजा जा रहा है… यह पन्ना खुला रखें।")} <b data-part>${Math.round(part * 100)}%</b></p><p>${btn("stop", pick("Stop", "रोकें"))}</p>`;
    const sizes = size ? pick(`About ${mb(size.download)} to download, ${mb(size.bytes)} on the device.`, `डाउनलोड लगभग ${mb(size.download)}, डिवाइस पर ${mb(size.bytes)}।`) : "";
    if (state === "ready") return `<p role="status"><b>${pick("Ready: this map now opens without internet.", "तैयार: यह नक्शा अब बिना इंटरनेट के खुलेगा।")}</b> ${size ? pick(`It takes about ${mb(size.bytes)}.`, `यह लगभग ${mb(size.bytes)} जगह लेता है।`) : ""}</p>
      <p>${btn("remove", pick("Remove it from this device", "इस डिवाइस से हटाएं"))}</p>`;
    return `${state === "old" ? `<p>${pick("An older version is kept on this device. It opens when there is no internet.", "इस डिवाइस पर एक पुराना संस्करण है। इंटरनेट न होने पर वही खुलता है।")}</p>` : ""}
      <p>${btn("save", state === "old" ? pick("Update it", "नया संस्करण लें") : pick("Keep the map on this device", "नक्शा इस डिवाइस पर रखें"), true)}${state === "old" ? ` ${btn("remove", pick("Remove", "हटाएं"))}` : ""}</p>
      <p class="muted">${state === "old" ? pick("Only what changed is downloaded.", "सिर्फ़ बदला हुआ हिस्सा डाउनलोड होता है।") : sizes}</p>`;
  }
  function installHtml() {
    if (framed) return "";
    const head = `<h3>${pick("On your home screen", "होम स्क्रीन पर")}</h3>`;
    if (isInstalled()) return "";
    if (canInstall()) return `${head}<p>${btn("install", pick("Install Bharatvarsh", "भारतवर्ष इंस्टॉल करें"))}</p>`;
    const apple = /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    return `${head}<p>${apple ? pick("Press the Share button of the browser, then “Add to Home Screen”. Open it from there once while you have internet: it saves its own copy.", "ब्राउज़र का शेयर बटन दबाएं, फिर “Add to Home Screen”। इंटरनेट रहते उसे वहां से एक बार खोलें: वह अपनी प्रति सहेज लेता है।")
      : pick("In the browser's menu, choose “Install” or “Add to home screen”, if it has that.", "ब्राउज़र के मेन्यू में “Install” या “Add to home screen” चुनें, अगर वह हो।")}</p>`;
  }
  function draw() {
    if (!isOpen) return;
    const had = el.contains(document.activeElement);
    el.innerHTML = `${closeButton(["Close", "बंद करें"])}<h2>${pick("Use without internet", "बिना इंटरनेट के")}</h2>
      <p>${pick("For trains, villages and school labs: the map, the lenses, Study, the stories and the games, kept on this device.", "ट्रेन, गांव और स्कूल की लैब के लिए: नक्शा, लेंस, पढ़ाई, कहानियां और खेल, इसी डिवाइस पर।")}</p>
      ${problem ? `<p role="alert"><b>${problem}</b></p>` : ""}${copyHtml()}${installHtml()}
      <h3>${pick("Good to know", "जानने की बात")}</h3>
      <p>${pick("A city's illustrated map, a peak in 3D and a plain page work offline once you have opened them after saving. Live weather and the sounds of the languages always need internet.",
        "शहर का चित्रों वाला नक्शा, 3D में चोटी और सादा पन्ना सहेजने के बाद एक बार खोलने पर बिना इंटरनेट के भी चलते हैं। अभी का मौसम और भाषाओं की आवाज़ें हमेशा इंटरनेट मांगती हैं।")}</p>
      <p>${pick("With internet you always get the newest version, and it replaces the saved one by itself. Only what changed is downloaded.", "इंटरनेट होने पर हमेशा सबसे नया संस्करण मिलता है, और वह सहेजे हुए की जगह अपने-आप ले लेता है। सिर्फ़ बदला हुआ हिस्सा डाउनलोड होता है।")}</p>`;
    if (had && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
  }

  async function look() {
    if (!copy) return;
    state = await copy.state().catch(() => "none");
    size ??= await copy.list().catch(() => null);
    draw();
  }
  /** Save or bring up to date. quiet: nobody asked just now, so a failure is not announced; it is tried again on the next visit. */
  function save(quiet = false) {
    if (job) return job.done;
    const ctl = new AbortController();
    job = { ctl };
    part = 0;
    problem = "";
    draw();
    const work = async () => {
      await navigator.serviceWorker.register(`${at.base}sw.js`, { scope: at.base, updateViaCache: "none" });
      await copy.save({ signal: ctl.signal, onProgress: (p) => { part = p; const b = el.querySelector("[data-part]"); if (b) b.textContent = `${Math.round(p * 100)}%`; } });
    };
    // Two open pages do not do the same work side by side.
    job.done = (navigator.locks ? navigator.locks.request("bharatvarsh.offline", { signal: ctl.signal }, work) : work()).then(() => true, (err) => {
      if (ctl.signal.aborted) return false;
      console.warn("offline copy:", err);
      if (!quiet) problem = err?.name === "QuotaExceededError" ? pick("There is not enough room on this device.", "इस डिवाइस पर जगह कम है।") : pick("It could not be saved in full. Check your connection and try again: what has arrived is kept.", "पूरा नहीं सहेजा जा सका। इंटरनेट देखकर फिर कोशिश करें: जो आ चुका है वह रखा है।");
      return false;
    }).then(async (ok) => { job = null; await look(); return ok; });
    return job.done;
  }
  async function remove() {
    store.set("0");
    job?.ctl.abort();
    await job?.done;
    const reg = await navigator.serviceWorker.getRegistration(at.base);
    if (reg?.active?.scriptURL === `${at.base}sw.js`) await reg.unregister();
    await copy.remove();
    await look();
  }
  const keep = () => { store.set("1"); navigator.storage?.persist?.().catch(() => {}); }; // ask that it is not cleared when the disk is full

  el.addEventListener("click", async (e) => {
    if (e.target.closest("[data-close]")) return close();
    const what = e.target.closest("[data-do]")?.dataset.do;
    if (what === "save") { keep(); save(); }
    else if (what === "stop") state === "old" ? job?.ctl.abort() : remove(); // an older copy stays
    else if (what === "remove") remove();
    else if (what === "install" && (await install()) && copy && state !== "ready") { keep(); save(); }
  });
  onInstallChange(draw);

  // ---- by itself: the installed app makes its copy, and a copy is brought up to date
  async function start() {
    const wanted = store.get(), first = isInstalled() && wanted == null;
    if (!first && wanted !== "1") return;
    if (navigator.connection?.saveData && !first) return; // "Update it" is in the panel
    state = await copy.state();
    if (state !== "ready") {
      if (first) {
        keep();
        const { download } = await copy.list();
        app.ui.toast?.(pick(`Saving the map for use without internet, about ${mb(download)}.`, `बिना इंटरनेट के चलाने के लिए नक्शा सहेजा जा रहा है, लगभग ${mb(download)}।`), 5000);
      }
      if ((await save(true)) && first) app.ui.toast?.(pick("The map now opens without internet.", "नक्शा अब बिना इंटरनेट के खुलेगा।"), 5000);
    }
    newer();
  }
  // An installed app stays open for days, and a slow line may have brought the kept version: say when there is a newer one.
  let asked = 0, bar = null;
  async function newer() {
    if (bar || store.get() !== "1" || Date.now() - asked < AGAIN) return;
    asked = Date.now();
    if (!(await copy.outdated())) return;
    bar = document.createElement("div");
    bar.className = "toast ask";
    bar.setAttribute("role", "status");
    bar.dataset.en = "";
    bar.innerHTML = `${pick("There is a new version of the map.", "नक्शे का नया संस्करण आ गया है।")} <button type="button" class="btn">${pick("Open it", "खोलें")}</button>`;
    bar.querySelector("button").onclick = () => location.reload(); // the address brings this view back
    document.body.append(bar);
  }
  if (copy) {
    setTimeout(() => start().catch((err) => console.warn("offline copy:", err)), WAIT);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") newer(); });
  }

  function open() {
    if (isOpen) return;
    opened();
    isOpen = true;
    el.hidden = false;
    draw();
    look();
    el.focus({ preventScroll: true });
    app.hash.update();
  }
  function close() {
    if (!isOpen) return;
    const had = el.contains(document.activeElement);
    isOpen = false;
    el.hidden = true;
    if (had) refocus(document.getElementById("btn-explore"));
    app.hash.update();
  }
  app.hash.register("offline", { get: () => (isOpen ? "1" : null), set: (v) => { v ? open() : close(); } });
  return { open, close, get isOpen() { return isOpen; } };
}
