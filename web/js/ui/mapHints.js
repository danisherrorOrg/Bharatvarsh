// "Zoom in to see the roads", when a layer that is on draws nothing this far out, and the button back to the whole country.
const NAMES = { roads: "roads", rail: "railways" }; // static layer id → what it is called

/** Returns update({Rpx, clean, layers, noResources (a resource filter is on and nothing shows), far (zoomed in or away)}). */
export function initMapHints({ zoomIn, home }) {
  const hint = document.createElement("div");
  hint.className = "panel map-hint";
  hint.hidden = true;
  hint.innerHTML = `<span></span><button type="button" class="btn">Zoom in</button>`;
  hint.setAttribute("role", "status");
  hint.querySelector("button").onclick = zoomIn;
  const whole = document.createElement("button");
  whole.type = "button";
  whole.className = "btn whole-btn";
  whole.textContent = "Whole of India";
  whole.title = "Back to the whole of India (H)";
  whole.hidden = true;
  whole.onclick = home;
  document.body.append(hint, whole);
  return ({ Rpx, clean, layers, noResources, far }) => {
    const off = clean ? [] : layers.filter((l) => NAMES[l.id] && l.visible?.() && Rpx < l.minRpx).map((l) => NAMES[l.id]);
    if (!clean && noResources && Rpx < 11) off.push("resources");
    hint.hidden = !off.length;
    if (off.length) {
      const text = `Zoom in to see the ${off.join(" and the ")}`;
      if (hint.dataset.text !== text) { hint.dataset.text = text; hint.firstChild.textContent = text; }
    }
    whole.hidden = !far;
  };
}
