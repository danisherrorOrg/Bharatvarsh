// The cross in the middle of the map while the keyboard drives it. Resting on a place reads it out.
/** Returns show(on). `middle()` → [x, y] of the free map in css px; `say(x, y)` announces what lies there. */
export function createKeyCross({ overlays, middle, redraw, say }) {
  let cross = false, timer = 0;
  overlays.push({ id: "key-cross", z: 90, space: "screen", draw(ctx) {
    if (!cross) return;
    const [x, y] = middle();
    for (const [width, colour] of [[5, "rgba(0,0,0,.75)"], [2, "#ffe08a"]]) {
      ctx.lineWidth = width;
      ctx.strokeStyle = colour;
      ctx.beginPath();
      ctx.moveTo(x - 14, y); ctx.lineTo(x - 4, y); ctx.moveTo(x + 4, y); ctx.lineTo(x + 14, y);
      ctx.moveTo(x, y - 14); ctx.lineTo(x, y - 4); ctx.moveTo(x, y + 4); ctx.lineTo(x, y + 14);
      ctx.stroke();
    }
  } });
  return (on) => {
    if (cross !== on) { cross = on; redraw(); }
    clearTimeout(timer);
    if (on) timer = setTimeout(() => say(...middle()), 500);
  };
}
