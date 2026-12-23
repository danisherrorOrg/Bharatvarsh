// On a phone a card or a panel covers the bottom of the screen, where the legend stands. The legend then moves to the top of
// the map (style.css, .legend-top), so the colours keep their key; what else stands there moves under it (--legend-h).
const COVERED = ["panel-open", "site-open", "dock-open"];

/** → height(): the css px the legend takes at the top of the map now, 0 when it is in its own place. */
export function initLegendTop(isMobile) {
  const legend = document.getElementById("legend"), body = document.body;
  const height = () => {
    const top = isMobile() && COVERED.some((c) => body.classList.contains(c)) && !legend.hidden;
    if (body.classList.contains("legend-top") !== top) body.classList.toggle("legend-top", top);
    const h = top ? legend.offsetHeight + 8 : 0;
    if (body.style.getPropertyValue("--legend-h") !== `${h}px`) body.style.setProperty("--legend-h", `${h}px`);
    return h;
  };
  new MutationObserver(height).observe(body, { attributes: true, attributeFilter: ["class"] });
  new MutationObserver(height).observe(legend, { attributes: true, attributeFilter: ["hidden", "class"], childList: true });
  addEventListener("resize", height);
  height();
  return height;
}
