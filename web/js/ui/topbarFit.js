// Keeps every top-bar button on screen. The bar gives up its least useful parts one step at a time until it fits, by
// measuring it, so a new button, a longer language or a wider font never pushes Help or the Almanac off the edge.
// Phones (700 px or less) have a two-line bar of their own in style.css and need none of this.

// Each step adds one body class (style.css, "top bar steps"); the earlier ones stay on.
export const STEPS = ["tb-no-turn", "tb-no-brand", "tb-short", "tb-tight", "tb-icons", "tb-two", "tb-one", "tb-scroll"];

/** How many steps the bar needs: the first k for which fits(k) is true, or all of them. fits(k) is asked in order. */
export function stepsNeeded(n, fits) {
  for (let k = 0; k <= n; k++) if (fits(k)) return k;
  return n;
}

export function initTopbarFit(bar = document.getElementById("topbar")) {
  if (!bar) return () => {};
  const phone = matchMedia("(max-width: 700px)");
  const apply = (k) => STEPS.forEach((c, i) => document.body.classList.toggle(c, i < k));
  const fit = () => {
    document.body.classList.toggle("tb-phone", phone.matches);
    if (phone.matches) return apply(0);
    if (!(bar.clientWidth > 0)) return;
    stepsNeeded(STEPS.length, (k) => {
      apply(k);
      return bar.scrollWidth <= bar.clientWidth;
    });
  };
  addEventListener("resize", fit);
  addEventListener("bv-text", fit); // "Bigger text", pressed while the page is open
  // Buttons arrive with the extensions, and their labels change with the language.
  new MutationObserver(fit).observe(bar, { childList: true, subtree: true, characterData: true });
  document.getElementById("btn-figures")?.addEventListener("click", fit); // three figures or all
  document.fonts?.ready?.then(fit);
  fit();
  return fit;
}
