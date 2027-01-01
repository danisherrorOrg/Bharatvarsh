// The copy of the site kept on the device, for use without a connection (issue 41). One cache holds one version, by the name of its
// folder v/<hash>/. The package lists the files with a hash of each (offline.json, pipeline/package.py), so a new version fetches
// only what changed. index.html goes in last: a cache that has it is complete, and only then do the older ones go. ../../../sw.js
// answers from it. No DOM; what it needs of the browser can be passed in (tests/test_offline_js.py).
export const PREFIX = "bharatvarsh-copy-"; // as in sw.js
const AT_ONCE = 6, PAGES = 60; // downloads side by side; how many opened plain pages are carried over to a new version

/** {base, version} from the address of a file of the package, or null: the repository's own web/ has no versions. */
export function versionAt(url) {
  const m = /^(.*\/)v\/([0-9a-f]{12})\//.exec(url);
  return m && { base: m[1], version: m[2] };
}

export function createCopy({ base, version }, { caches = globalThis.caches, fetch = (...a) => globalThis.fetch(...a) } = {}) {
  const name = PREFIX + version, folder = `${base}v/${version}/`, listAt = (v) => `${base}v/${v}/offline.json`;
  let listed = null;
  const get = async (url, opts) => {
    const res = await fetch(url, opts);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    return res;
  };
  /** offline.json: {bytes, download, files: {path: [hash, bytes]}, opened: {path: hash}, root: [path]}. */
  const list = () => (listed ??= get(listAt(version)).then((r) => r.json()).catch((err) => { listed = null; throw err; }));
  const names = async () => (await caches.keys()).filter((n) => n.startsWith(PREFIX));
  const complete = async (n) => (await caches.has(n)) && Boolean(await (await caches.open(n)).match(base));

  /** "ready": this version is here. "old": another one is. "none". */
  async function state() {
    if (await complete(name)) return "ready";
    for (const n of await names()) if (await complete(n)) return "old";
    return "none";
  }

  /** Make the copy of this version, or finish one that was broken off. onProgress(0 to 1). Throws when a file does not come. */
  async function save({ onProgress = () => {}, signal } = {}) {
    if (await complete(name)) return;
    const what = await list(), cache = await caches.open(name);
    const olds = [];
    for (const n of await names()) {
      if (n === name) continue;
      const c = await caches.open(n), file = await c.match(listAt(n.slice(PREFIX.length)));
      const l = file && (await file.json());
      olds.push({ c, folder: `${base}v/${n.slice(PREFIX.length)}/`, files: l ? { ...l.opened, ...Object.fromEntries(Object.entries(l.files).map(([p, [h]]) => [p, h])) } : {}, urls: (await c.keys()).map((r) => r.url) });
    }
    /** A file of this version: as an older copy has it, when it is the same, or from the network. */
    const bring = async (path, hash) => {
      if (await cache.match(folder + path)) return;
      for (const o of olds) {
        const same = o.files[path] === hash && (await o.c.match(o.folder + path));
        // Made anew: a kept answer knows the address it came from, and a module would look for its imports there, in the older version.
        if (same) return cache.put(folder + path, new Response(await same.blob(), { headers: { "Content-Type": same.headers.get("Content-Type") || "" } }));
      }
      await cache.put(folder + path, await get(folder + path, { signal }));
    };
    let done = 0;
    const jobs = Object.entries(what.files).map(([path, [hash, bytes]]) => async () => {
      await bring(path, hash);
      onProgress(Math.min(1, (done += bytes) / what.bytes));
    });
    // What was opened before stays: the city maps and peaks, and the plain pages, which have no version and are asked for again.
    const opened = new Set(olds.flatMap((o) => o.urls.filter((u) => u.startsWith(o.folder)).map((u) => u.slice(o.folder.length)).filter((p) => what.opened[p])));
    for (const p of opened) jobs.push(() => bring(p, what.opened[p]));
    const pages = [...new Set(olds.flatMap((o) => o.urls.filter((u) => u.startsWith(`${base}places/`))))].slice(-PAGES);
    for (const u of pages) jobs.push(() => get(u, { signal, cache: "no-cache" }).then((r) => cache.put(u, r)).catch((err) => { if (signal?.aborted) throw err; }));
    for (const p of what.root) jobs.push(async () => cache.put(base + p, await get(base + p, { signal, cache: "no-cache" })));
    jobs.push(async () => cache.put(listAt(version), await get(listAt(version), { signal })));
    let next = 0, failed = false;
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      while (next < jobs.length && !failed) {
        signal?.throwIfAborted();
        try { await jobs[next++](); } catch (err) { failed = true; throw err; }
      }
    }));
    const index = await get(base, { signal, cache: "no-store" });
    if (versionIn(await index.clone().text()) !== version) throw new Error("a newer version has come out meanwhile");
    signal?.throwIfAborted();
    await cache.put(base, index);
    for (const n of await names()) if (n !== name) await caches.delete(n);
  }

  /** Is the site's own index.html of another version than this page? Without a connection: no. */
  async function outdated() {
    try {
      const now = versionIn(await (await get(base, { cache: "no-store" })).text());
      return Boolean(now) && now !== version;
    } catch { return false; }
  }
  const remove = async () => { for (const n of await names()) await caches.delete(n); };
  return { list, state, save, outdated, remove };
}

/** The version an index.html is of, or null (the log-in page of a Wi-Fi is no index.html). */
export const versionIn = (html) => /src="v\/([0-9a-f]{12})\/js\/main\.js"/.exec(html)?.[1] ?? null;
