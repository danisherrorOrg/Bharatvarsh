// The copy on the device (web/js/app/offline/copy.js), with a cache and a network made here.
import { createCopy, PREFIX, versionAt, versionIn } from "../../web/js/app/offline/copy.js";

const BASE = "https://x.test/map/", A = "a".repeat(12), B = "b".repeat(12), C = "c".repeat(12);
const from = (u, t) => Object.defineProperty(new Response(t), "url", { value: u }); // an answer knows its address
class Store { // the Cache API, as far as it is used
  constructor() { this.m = new Map(); }
  async match(u) { const t = this.m.get(u); return t === undefined ? undefined : from(u, t); }
  async put(u, r) { if (r.url && r.url !== u) throw new Error(`${u} would think it is ${r.url}`); this.m.set(u, await r.text()); }
  async keys() { return [...this.m.keys()].map((url) => ({ url })); }
}
const all = new Map();
const caches = {
  open: async (n) => all.get(n) || all.set(n, new Store()).get(n), has: async (n) => all.has(n), keys: async () => [...all.keys()], delete: async (n) => all.delete(n),
};
const index = (v) => `<script type="module" src="v/${v}/js/main.js"></script>`;
let net = {}, asked = [];
const fetch = async (u) => { asked.push(u.slice(BASE.length)); return u in net ? from(u, net[u]) : new Response("", { status: 404 }); };
/** The site as version v, its files by content. */
function publish(v, files, opened) {
  net = { [BASE]: index(v), [`${BASE}icon.png`]: "icon", [`${BASE}places/goa.html`]: `goa of ${v[0]}` };
  for (const [p, t] of Object.entries({ ...files, ...opened })) net[`${BASE}v/${v}/${p}`] = t;
  const hashed = Object.fromEntries(Object.entries(files).map(([p, t]) => [p, [t, t.length]]));
  net[`${BASE}v/${v}/offline.json`] = JSON.stringify({ bytes: Object.values(files).join("").length, download: 1, files: hashed, opened, root: ["icon.png"] });
}
const copyOf = (v) => createCopy({ base: BASE, version: v }, { caches, fetch });
const got = {};
got.at = [versionAt(`${BASE}v/${A}/js/ext/explore/offline.js`), versionAt("http://127.0.0.1:8765/js/ext/explore/offline.js")];
got.versionIn = [versionIn(index(A)) === A, versionIn("<h1>Log in to the station's Wi-Fi</h1>")];

publish(A, { "js/main.js": "m1", "data/world.json": "w" }, { "data/citymaps/goa.json": "g", "data/citymaps/agra.json": "ag1" });
const parts = [];
got.before = await copyOf(A).state();
await copyOf(A).save({ onProgress: (p) => parts.push(p) });
got.after = [await copyOf(A).state(), parts.at(-1), asked.some((u) => u.includes("citymaps"))];
// Opened since: two city maps and a plain page (sw.js puts them there).
const a = all.get(PREFIX + A);
for (const p of ["data/citymaps/goa.json", "data/citymaps/agra.json"]) a.m.set(`${BASE}v/${A}/${p}`, net[`${BASE}v/${A}/${p}`]);
a.m.set(`${BASE}places/goa.html`, "goa of a");

// The next version changes main.js and one of the two city maps.
publish(B, { "js/main.js": "m2", "data/world.json": "w" }, { "data/citymaps/goa.json": "g", "data/citymaps/agra.json": "ag2" });
got.old = [await copyOf(B).state(), await copyOf(A).outdated(), await copyOf(B).outdated()];
asked = [];
const main = `${BASE}v/${B}/js/main.js`, kept = net[main];
delete net[main]; // the line breaks: the older copy stays whole
got.broken = await copyOf(B).save().then(() => "saved", () => "failed");
got.still = [await copyOf(A).state(), await copyOf(B).state()];
net[main] = kept;
asked = [];
await copyOf(B).save();
got.fetched = asked.filter((u) => u.startsWith("v/")).sort().map((u) => u.slice(15));
got.caches = [...all.keys()].map((n) => n === PREFIX + B);
got.contents = Object.fromEntries([...all.get(PREFIX + B).m].filter(([u]) => !u.endsWith("offline.json")).map(([u, t]) => [u.slice(BASE.length).replace(`v/${B}/`, ""), t]));
// A still newer one came out while this was fetched.
publish(C, { "js/main.js": "m3" }, {});
net[BASE] = index(A);
got.overtaken = await copyOf(C).save().then(() => "saved", () => "failed");
got.keptB = await copyOf(B).state();
await copyOf(B).remove();
got.removed = all.size;
console.log(JSON.stringify(got));
