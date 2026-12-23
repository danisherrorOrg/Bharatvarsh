// On a touch screen no title shows by pointing: a tap on a figure shows its explanation in a bubble instead.
// Buttons and links keep their own press. Any next tap or a scroll takes the bubble away.
export function initExplain() {
  let box = null;
  const hide = () => { box?.remove(); box = null; };
  document.addEventListener("click", (e) => {
    const was = box?.of;
    hide();
    if (e.pointerType !== "touch" && e.pointerType !== "pen") return;
    if (e.target.closest?.("button, a, input, select, textarea, label, [role=button], [role=option]")) return;
    const el = e.target.closest?.("[title]"), text = el?.title;
    if (!text || el === was) return;
    box = document.createElement("div");
    box.className = "panel explain";
    box.setAttribute("role", "status");
    box.textContent = text;
    box.of = el;
    document.body.appendChild(box);
    const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
    box.style.left = `${Math.max(8, Math.min(innerWidth - b.width - 8, r.left))}px`;
    box.style.top = `${r.bottom + b.height + 12 < innerHeight ? r.bottom + 4 : Math.max(8, r.top - b.height - 4)}px`;
  }, true);
  document.addEventListener("scroll", hide, { capture: true, passive: true });
}
