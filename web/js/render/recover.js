// Chrome drops the pixels of every canvas when its graphics process is restarted, or runs out of memory beside other tabs
// (https://html.spec.whatwg.org/multipage/canvas.html#the-2d-rendering-context, "context lost"). The visible canvases are painted
// again by the next frame, but from caches that are empty now: a plain blue map, without any error. So the caches go too.
import { clearIconCache } from "../icons.js";
import { clearBannerSprites } from "./banners.js";
import { clearSprites } from "./art/sprites.js";
import { clearCitySprites } from "./art/city.js";
import { clearTerrainPlans } from "./art/terrain.js";
import { clearOceanPatterns } from "./art/water.js";

/** Watches `contexts` (2D contexts whose canvases are kept between frames, painted opaque) and calls repaint() after their pixels were lost. */
export function initRecovery(contexts, repaint) {
  let timer = 0, tries = 0;
  const probe = document.createElement("canvas");
  probe.width = probe.height = 1;
  const eye = probe.getContext("2d", { willReadFrequently: true });
  const isLost = (c) => !!c.isContextLost?.();
  function empty(c) {
    if (c.canvas.width < 2 || c.canvas.height < 2) return false;
    eye.clearRect(0, 0, 1, 1);
    eye.drawImage(c.canvas, c.canvas.width >> 1, c.canvas.height >> 1, 1, 1, 0, 0, 1, 1);
    return eye.getImageData(0, 0, 1, 1).data[3] === 0;
  }
  function recover() {
    timer = 0;
    if (contexts.some(isLost) && tries++ < 40) return soon(250); // the browser gives them back when it can
    tries = 0;
    clearIconCache();
    clearBannerSprites();
    clearSprites();
    clearCitySprites();
    clearTerrainPlans();
    clearOceanPatterns();
    repaint();
  }
  const soon = (ms = 60) => { clearTimeout(timer); timer = setTimeout(recover, ms); };
  for (const c of contexts) c.canvas.addEventListener("contextrestored", () => soon());
  // A tab that was asleep may have missed the event: look when the reader comes back.
  const look = () => { if (!document.hidden && !timer && contexts.some((c) => isLost(c) || empty(c))) soon(); };
  document.addEventListener("visibilitychange", look);
  window.addEventListener("focus", look);
  window.addEventListener("pageshow", look);
}
