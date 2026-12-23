// A part of a panel that needs the 1.8 MB list of places: it is filled when it is scrolled into view, not before.
export function whenSeen(el, run) {
  if (!el) return;
  if (!("IntersectionObserver" in window)) return run();
  const io = new IntersectionObserver((list) => {
    if (!list.some((x) => x.isIntersecting)) return;
    io.disconnect();
    run();
  });
  io.observe(el);
}
