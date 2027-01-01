// "Add to home screen". Chrome, Edge and Samsung Internet offer it by an event soon after the page loads, before the extensions are
// there, so main.js imports this file. Chrome asks for no service worker for it: https://developer.chrome.com/blog/update-install-criteria
let offer = null;
const changed = new Set();
const tell = () => changed.forEach((f) => f());
globalThis.addEventListener?.("beforeinstallprompt", (e) => { e.preventDefault(); offer = e; tell(); }); // the button is in Explore › Use without internet
globalThis.addEventListener?.("appinstalled", () => { offer = null; tell(); });

export const canInstall = () => Boolean(offer);
export const onInstallChange = (f) => changed.add(f);
/** Ask the browser's own question; an offer can be used once. */
export async function install() {
  const e = offer;
  offer = null;
  await e?.prompt();
  const yes = (await e?.userChoice)?.outcome === "accepted";
  tell();
  return yes;
}
/** Is this page the installed app? */
export const isInstalled = () => Boolean(globalThis.matchMedia?.("(display-mode: standalone)").matches || globalThis.navigator?.standalone);
