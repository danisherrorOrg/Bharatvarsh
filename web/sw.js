// The service worker: it answers from the copy of the site that a visitor keeps on the device (issue 41). It is registered only when
// someone asks for that copy (js/app/offline/copy.js, which also makes and replaces it); other visitors never load this file.
//
// Nothing old is shown while there is a connection: index.html always comes from the network first, and it names the folder
// v/<hash>/ of its own version. A file in such a folder never changes, so it may come from the copy. One cache holds one version.
// It stands beside index.html and not in v/<hash>/, because a worker only serves pages below its own address.
/* global self, caches */
const PREFIX = "bharatvarsh-copy-"; // as in js/app/offline/copy.js
const BASE = new URL("./", self.location.href).href;
const SLOW_MS = 5000; // a page that takes longer than this comes from the copy
const KEEP = /^v\/[0-9a-f]{12}\/data\/(citymaps|terrain3d)\//; // kept once opened; the copy does not fetch them all

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

/** The copy that is complete: index.html is put into it last. */
async function wholeCopy() {
  for (const name of (await caches.keys()).filter((n) => n.startsWith(PREFIX)).reverse()) {
    const c = await caches.open(name);
    if (await c.match(BASE)) return c;
  }
  return null;
}

const keep = (e, cache, key, res) => { if (res.status === 200 && res.type === "basic" && !res.redirected) e.waitUntil(cache.put(key, res.clone()).catch(() => {})); };

/** A file of v/<hash>/. */
async function ofVersion(e, path) {
  const name = PREFIX + path.slice(2, 14), cache = (await caches.has(name)) ? await caches.open(name) : null;
  const kept = await cache?.match(e.request.url);
  if (kept) return kept;
  const res = await fetch(e.request);
  if (cache && KEEP.test(path)) keep(e, cache, e.request.url, res);
  return res;
}

const NOT_KEPT = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Bharatvarsh</title>
<style>body{margin:0;padding:12vh 24px;background:#131e2a;color:#f0e6d2;font:17px/1.5 system-ui,sans-serif;text-align:center}a{color:#ffe0a0}</style></head><body>
<p>There is no internet, and this page has not been opened on this device before.</p><p lang="hi">इंटरनेट नहीं है, और यह पन्ना इस डिवाइस पर पहले नहीं खोला गया।</p>
<p><a href="${BASE}">Open the map · <span lang="hi">नक्शा खोलें</span></a></p></body></html>`;

/** A page: from the network, or from the copy when there is none or it is too slow. Plain pages (places/…) are kept once opened. */
async function page(e, path) {
  const isMap = path === "" || path === "index.html", key = isMap ? BASE : BASE + path, copy = await wholeCopy(), kept = await copy?.match(key);
  const net = fetch(e.request).then((res) => {
    if (!isMap && copy) keep(e, copy, key, res);
    return res;
  });
  try {
    const res = await (kept ? Promise.race([net, new Promise((ok) => setTimeout(ok, SLOW_MS, null))]) : net);
    if (res && !(kept && res.status >= 500)) return res;
    net.catch(() => {});
  } catch { /* no connection */ }
  return kept || new Response(NOT_KEPT, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'" } });
}

/** Any other file of the site: the icons, and what the plain pages need. */
async function other(e, path) {
  const copy = await wholeCopy();
  try {
    const res = await fetch(e.request);
    if (copy && path.startsWith("places/")) keep(e, copy, BASE + path, res);
    return res;
  } catch (err) {
    const kept = await copy?.match(BASE + path);
    if (kept) return kept;
    throw err;
  }
}

self.addEventListener("fetch", (e) => {
  const { request } = e, url = request.url.split(/[?#]/)[0];
  if (request.method !== "GET" || !url.startsWith(BASE)) return; // the weather and the sounds go their own way
  const path = url.slice(BASE.length);
  if (/^v\/[0-9a-f]{12}\//.test(path)) e.respondWith(ofVersion(e, path));
  else if (request.mode === "navigate") e.respondWith(page(e, path));
  else e.respondWith(other(e, path));
});
