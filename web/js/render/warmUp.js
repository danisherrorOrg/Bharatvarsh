// The first render at a new zoom paints that zoom's terrain and city sprites (150-300 ms when zoomed in). Once the
// view settles, idle time paints them for the next zoom step in and out, a strip at a time, so a wheel notch or a
// +/- key lands on warm caches. Any camera move, lens or toggle change abandons the remaining work.
const WARM_STEPS = [1.25, 0.8]; // ~one wheel notch (e^±0.22) and one sprite bucket (2^±0.25) in, then out
const WARM_STRIPS = 6;

/** Returns schedule(), to call when the view has settled. `sig()` names what is drawn, `busy()` is true during a pinch, `paint(ctx, vp)` paints one strip. */
export function createWarmUp({ cam, margin, dpr, busy, sig, paint }) {
  const warm = { cv: null, ctx: null, handle: 0, jobs: [], sig: "" };
  const idle = typeof requestIdleCallback === "function"
    ? (fn) => requestIdleCallback(fn, { timeout: 2000 })
    : (fn) => setTimeout(() => fn({ timeRemaining: () => 12, didTimeout: false }), 250);
  const cancelIdle = typeof cancelIdleCallback === "function" ? cancelIdleCallback : clearTimeout;
  const warmSig = () => `${cam.x},${cam.y},${cam.scale}|${sig()}`;
  function scheduleWarm() {
    if (warm.handle) cancelIdle(warm.handle);
    warm.handle = 0;
    warm.jobs = [];
    warm.sig = warmSig();
    const v = cam.view();
    const cx = (v.x0 + v.x1) / 2, cy = (v.y0 + v.y1) / 2;
    for (const f of WARM_STEPS) {
      const s = cam.clampScale(cam.scale * f);
      if (Math.abs(s / cam.scale - 1) < 0.05) continue; // at a zoom limit
      const hw = (cam.w / 2 + margin) / s, hh = (cam.h / 2 + margin) / s;
      const y0 = cy - hh, sh = (2 * hh) / WARM_STRIPS;
      for (let k = 0; k < WARM_STRIPS; k++) {
        warm.jobs.push({ x0: cx - hw, x1: cx + hw, y0: y0 + k * sh, y1: y0 + (k + 1) * sh, s, dpr: dpr() });
      }
    }
    if (warm.jobs.length) warm.handle = idle(runWarm);
  }
  function runWarm(deadline) {
    warm.handle = 0;
    if (document.hidden || cam.moving || busy() || warm.sig !== warmSig()) { warm.jobs = []; return; }
    if (!warm.cv) {
      warm.cv = document.createElement("canvas");
      warm.cv.width = warm.cv.height = 8; // stamps land off-canvas; only the sprite caches get painted
      warm.ctx = warm.cv.getContext("2d");
    }
    do {
      const vp = warm.jobs.shift();
      try {
        paint(warm.ctx, vp);
      } catch (err) {
        console.warn("sprite warm-up failed", err);
        warm.jobs = [];
      }
    } while (warm.jobs.length && deadline.timeRemaining() > 6);
    if (warm.jobs.length) warm.handle = idle(runWarm);
  }
  return scheduleWarm;
}
