// Sortable, searchable, virtualised data table (handles all 736 districts smoothly).
//
// createTable(host, opts) → {setRows(rows), setColumns(cols), setHot(key, scroll), setSelected(Set|null), destroy, el}
// opts:
//   columns: [{key, label, value(row) → sortable value, text(row) → string, html?(row), align: "l"|"r",
//              width ("1.4fr", "72px"), bar?: {max, color}, title?, tip?(row) → cell tooltip,
//              hideBelow?: px (drop the column while the table is narrower)}]
//   short: header html (may hold &shy; so a long word breaks with a hyphen); the header wraps to two lines.
//   Left-aligned cells get a tooltip with their full text (for a name column: "name, sub" with row.full).
//   rows, rowKey(row) = row.key, sort: {key, dir: "asc"|"desc"}, maxHeight = 340, rowH = 28,
//   search: placeholder text (adds a name filter), searchText(row) = row.name, rank (show the position)
//   total: {name, text(column) → string} a line under the headings for the whole country; csv: () → {name, text} adds "Download CSV"
//   onHover(row|null), onClick(row), caption (aria label), empty (text when no rows)
import { saveFile } from "../../../app/share.js";
import { esc, fin, rafThrottle, onWidth, statesMatching, inStates, hindiNamesOf } from "./util.js";
import { lang, placeName, toHindi } from "../../../i18n/index.js";
import { norm } from "../../../app/search.js";

const HINDI = /[\u0900-\u097f]/;

const T = (s) => (lang() === "hi" && toHindi(s)) || s;

export function createTable(host, opts) {
  const rowH = opts.rowH || 28;
  let allCols = opts.columns;
  let width = 0;
  const visibleCols = () => allCols.filter((c) => !c.hideBelow || !width || width >= c.hideBelow);
  let cols = visibleCols();
  let all = opts.rows || [];
  let view = [];
  let sort = opts.sort || null;
  let query = "";
  let hot = null, sel = null;
  const keyOf = opts.rowKey || ((r) => r.key);

  const root = document.createElement("div");
  root.className = "cn-table";
  root.innerHTML = `${opts.search ? `<div class="cn-tsearch"><input type="search" placeholder="${esc(opts.search)}" aria-label="${esc(opts.search)}" spellcheck="false"><span class="cnt"></span></div>` : ""}
    <div class="cn-thead" role="row"></div>${opts.total ? `<div class="cn-tr cn-total" role="row"></div>` : ""}
    <div class="cn-tbody" role="rowgroup"><div class="cn-tspace"></div></div>`;
  root.setAttribute("role", "table");
  root.setAttribute("aria-label", opts.caption || "Data table");
  host.appendChild(root);
  width = Math.round(root.clientWidth) || 0;
  cols = visibleCols();
  const head = root.querySelector(".cn-thead");
  const totalRow = root.querySelector(".cn-total");
  const body = root.querySelector(".cn-tbody");
  const space = root.querySelector(".cn-tspace");
  const input = root.querySelector(".cn-tsearch input");
  const cnt = root.querySelector(".cn-tsearch .cnt");

  const template = () => `${opts.rank ? "26px " : ""}${cols.map((c) => c.width || (c.align === "l" ? "minmax(0,1.6fr)" : "minmax(0,1fr)")).join(" ")}`;

  // A column cut by the edge of the table, or by the names that stay, is not drawn at all: "17,976" cut to "976" reads as another
  // number. side() sets --v0, --v1, … for the columns.
  const seen = (c, j) => (c.key === "name" ? "" : ` style="visibility:var(--v${j},visible)"`);

  function renderHead() {
    root.style.setProperty("--cols", template());
    const px = cols.map((c) => parseFloat(/^(?:minmax\()?([\d.]+)px/.exec(c.width || "")?.[1] ?? (c.align === "l" ? 96 : 60)));
    root.style.setProperty("--minw", `${px.reduce((a, b) => a + b + 8, opts.rank ? 38 : 12)}px`);
    if (totalRow) totalRow.innerHTML = `${opts.rank ? `<span class="td r rk stay" role="cell"></span>` : ""}${cols.map((c, j) => `<span class="td ${c.align === "l" ? "l" : "r"}${c.key === "name" ? " stay" : ""}"${seen(c, j)} role="cell">${esc(c.key === "name" ? opts.total.name : opts.total.text(c))}</span>`).join("")}`;
    head.innerHTML = `${opts.rank ? `<span class="th r rk stay" role="columnheader">#</span>` : ""}${cols.map((c, j) => {
      const s = sort?.key === c.key ? sort.dir : null;
      return `<span class="th ${c.align === "l" ? "l" : "r"}${c.key === "name" ? " stay" : ""}"${seen(c, j)} role="columnheader" aria-sort="${s === "asc" ? "ascending" : s === "desc" ? "descending" : "none"}">
        <button type="button" data-sort="${esc(c.key)}" title="${esc(c.title || `Sort by ${c.label}`)}">${c.short ? c.short : esc(c.label)}${s ? `<span class="arr" aria-hidden="true">${s === "asc" ? "▲" : "▼"}</span>` : ""}</button></span>`;
    }).join("")}`;
  }

  function compute() {
    const q = query.trim().toLowerCase();
    // Hindi typed: a row is found by its Hindi names, in any of the usual spellings, in either language of the page.
    const hq = HINDI.test(q) ? norm(q) : "", hi = hq ? hindiNamesOf(compute) : null;
    const txt = opts.searchText || ((r) => `${r.full || r.name || ""} ${r.name || ""} ${r.also || ""} ${r.hi || ""} ${r.sub || ""}`);
    // "rj" is the state only (not Darjiling); "rajasthan" its districts and cities, and anything with that name.
    const codes = q ? statesMatching(q) : [], byCode = q.length === 2 && codes.length === 1;
    view = q ? all.filter((r) => (r.level !== "states" && inStates(codes, r.sub)) || (r.level === "states" && codes.includes(r.sub))
      || (!byCode && txt(r).toLowerCase().includes(q)) || (hi && ` ${norm(hi(r))}`.includes(` ${hq}`))) : [...all];
    const c = sort && cols.find((x) => x.key === sort.key);
    if (c) {
      const dir = sort.dir === "asc" ? 1 : -1;
      const val = c.value || ((r) => r[c.key]);
      view.sort((a, b) => {
        const va = val(a), vb = val(b);
        const na = va == null || (typeof va === "number" && !fin(va)), nb = vb == null || (typeof vb === "number" && !fin(vb));
        if (na || nb) return na === nb ? 0 : na ? 1 : -1; // nulls last either way
        if (typeof va === "string" || typeof vb === "string") return dir * String(va).localeCompare(String(vb));
        return dir * (va - vb);
      });
    }
    if (cnt) cnt.textContent = `${view.length.toLocaleString("en-IN")} of ${all.length.toLocaleString("en-IN")}`;
    const maxH = opts.maxHeight || 340;
    const h = Math.min(maxH, Math.max(rowH * 2, view.length * rowH + 2));
    body.style.height = `${h}px`;
    space.style.height = `${view.length * rowH}px`;
    renderRows(true);
  }

  let drawn = { a: -1, b: -1 };
  function renderRows(force = false) {
    const top = body.scrollTop, h = body.clientHeight || parseFloat(body.style.height) || 300;
    const a = Math.max(0, Math.floor(top / rowH) - 6);
    const b = Math.min(view.length, Math.ceil((top + h) / rowH) + 6);
    if (!force && a === drawn.a && b === drawn.b) return;
    drawn = { a, b };
    let html = "";
    for (let i = a; i < b; i++) {
      const r = view[i];
      const k = String(keyOf(r));
      const cls = `cn-tr${k === String(hot) ? " hot" : ""}${sel?.has(keyOf(r)) ? " sel" : ""}`;
      html += `<div class="${cls}" role="row" data-i="${i}" data-key="${esc(k)}" aria-rowindex="${i + 2}" tabindex="-1" style="top:${i * rowH}px;height:${rowH}px">${opts.rank ? `<span class="td r rk stay" role="cell">${i + 1}</span>` : ""}${cols.map((c, j) => {
        let inner = c.html ? c.html(r) : esc(c.text ? c.text(r) : r[c.key] ?? "–");
        if (c.bar) {
          const v = (c.value || ((x) => x[c.key]))(r);
          const wpc = fin(v) && c.bar.max > 0 ? Math.max(0, Math.min(1, Math.abs(v) / c.bar.max)) * 100 : 0;
          inner = `<span class="tbar" style="width:${wpc.toFixed(1)}%;${c.bar.color ? `background:${esc(typeof c.bar.color === "function" ? c.bar.color(r) : c.bar.color)}` : ""}"></span><span class="tv">${inner}</span>`;
        }
        const tip = c.tip ? c.tip(r) : c.align === "l" ? (c.key === "name" && r.name ? `${r.full || r.name}${r.sub ? `, ${r.sub}` : ""}` : c.text ? c.text(r) : null) : null;
        return `<span class="td ${c.align === "l" ? "l" : "r"}${c.bar ? " hasbar" : ""}${c.key === "name" ? " stay" : ""}"${seen(c, j)} role="cell"${tip ? ` title="${esc(tip)}"` : ""}>${inner}</span>`;
      }).join("")}</div>`;
    }
    const at = document.activeElement?.closest?.(".cn-tr"), focused = at && space.contains(at) ? at.dataset.key : null;
    drawing = true;
    space.innerHTML = html || `<div class="cn-empty pad">${esc(opts.empty || "No rows.")}</div>`;
    if (focused != null) focusRow(focused); // the row in focus was drawn anew
    drawing = false;
  }
  let drawing = false;
  // The arrow keys put the real focus on a row, named with its columns, so that a screen reader reads it.
  function focusRow(key) {
    const n = space.querySelector(`.cn-tr[data-key="${CSS.escape(String(key))}"]`);
    if (!n) return body.focus({ preventScroll: true });
    const r = view[+n.dataset.i];
    n.setAttribute("aria-label", cols.map((c) => (c.key === "name" ? placeName(r.name) : `${T(c.label)}: ${T(String(c.text ? c.text(r) : r[c.key] ?? "–"))}`)).join(", "));
    n.focus({ preventScroll: true });
  }

  body.addEventListener("scroll", rafThrottle(() => renderRows()), { passive: true });
  head.addEventListener("click", (e) => {
    const b = e.target.closest("[data-sort]");
    if (!b) return;
    const k = b.dataset.sort;
    const c = cols.find((x) => x.key === k);
    sort = sort?.key === k ? { key: k, dir: sort.dir === "desc" ? "asc" : "desc" } : { key: k, dir: c?.align === "l" ? "asc" : "desc" };
    body.scrollTop = 0; // the new order is read from its first row
    renderHead();
    compute();
    opts.onSort?.(sort);
    head.querySelector(`[data-sort="${CSS.escape(k)}"]`)?.focus();
  });
  input?.addEventListener("input", () => { query = input.value; body.scrollTop = 0; compute(); opts.onQuery?.(query); });

  let hovered = null;
  const rowFromEvent = (e) => {
    const n = e.target.closest?.(".cn-tr");
    return n ? view[+n.dataset.i] : null;
  };
  body.addEventListener("pointermove", (e) => {
    const r = rowFromEvent(e);
    if (r === hovered) return;
    hovered = r;
    setHotKey(r ? keyOf(r) : null, false);
    opts.onHover?.(r);
  });
  body.addEventListener("pointerleave", () => {
    if (hovered == null) return;
    hovered = null;
    setHotKey(null, false);
    opts.onHover?.(null);
  });
  body.addEventListener("click", (e) => {
    const r = rowFromEvent(e);
    if (r) opts.onClick?.(r);
  });
  // Keyboard: the body is focusable; arrows move the hot row, Enter opens it.
  body.tabIndex = 0;
  body.setAttribute("aria-label", `${opts.caption || "Table"}: use the arrow keys to move between rows and Enter to open one`);
  root.setAttribute("aria-rowcount", String(all.length + 1));
  body.addEventListener("keydown", (e) => {
    if (!view.length) return;
    let i = view.findIndex((r) => String(keyOf(r)) === String(hot));
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      i = e.key === "ArrowDown" ? Math.min(view.length - 1, i + 1) : Math.max(0, i - 1);
      setHotKey(keyOf(view[i]), true);
      focusRow(keyOf(view[i]));
      opts.onHover?.(view[i]);
      e.preventDefault();
      e.stopPropagation();
    } else if (e.key === "Enter" && i >= 0) {
      opts.onClick?.(view[i]);
      e.preventDefault();
    }
  });
  body.addEventListener("focusout", (e) => { if (!hovered && !drawing && !body.contains(e.relatedTarget)) { setHotKey(null, false); opts.onHover?.(null); } });

  function setHotKey(key, scroll) {
    hot = key;
    space.querySelectorAll(".cn-tr.hot").forEach((n) => n.classList.remove("hot"));
    if (key == null) return;
    const i = view.findIndex((r) => String(keyOf(r)) === String(key));
    if (i < 0) return;
    if (scroll) {
      const top = i * rowH, h = body.clientHeight;
      if (top < body.scrollTop) body.scrollTop = top;
      else if (top + rowH > body.scrollTop + h) body.scrollTop = top + rowH - h;
      renderRows(true);
    }
    space.querySelector(`.cn-tr[data-i="${i}"]`)?.classList.add("hot");
  }

  // The place and its name stay while the columns scroll sideways, and a button says that there are more of them.
  const more = document.createElement("button");
  more.type = "button";
  more.className = "cn-more";
  more.hidden = true;
  more.textContent = "More columns →";
  host.appendChild(more);
  const side = () => {
    root.style.setProperty("--sx", `${root.scrollLeft}px`);
    root.classList.toggle("scrolled", root.scrollLeft > 2);
    more.hidden = root.scrollLeft + root.clientWidth >= root.scrollWidth - 4;
    const th = [...head.children].slice(opts.rank ? 1 : 0), name = cols.findIndex((c) => c.key === "name");
    const from = root.scrollLeft + (name >= 0 && th[name] ? th[name].offsetLeft + th[name].offsetWidth : 0), to = root.scrollLeft + root.clientWidth;
    th.forEach((h, j) => {
      const cut = j !== name && h.offsetWidth < to - from && (h.offsetLeft < from - 1 || h.offsetLeft + h.offsetWidth > to + 1);
      root.style.setProperty(`--v${j}`, cut && root.scrollWidth > root.clientWidth + 1 ? "hidden" : "visible");
    });
  };
  root.addEventListener("scroll", rafThrottle(side), { passive: true });
  // The next columns move up beside the names, each of them whole.
  more.addEventListener("click", () => {
    const th = [...head.children].slice(opts.rank ? 1 : 0), name = cols.findIndex((c) => c.key === "name");
    const end = name >= 0 ? th[name].offsetLeft + th[name].offsetWidth : 0, to = root.scrollLeft + root.clientWidth;
    const next = th.find((h, j) => j !== name && h.offsetLeft + h.offsetWidth > to + 1);
    root.scrollTo({ left: Math.max(root.scrollLeft + 40, (next?.offsetLeft ?? to) - end - 8), behavior: "smooth" });
  });
  if (opts.csv) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "cn-mini cn-csv";
    b.textContent = "Download CSV";
    b.addEventListener("click", () => { const f = opts.csv(view); saveFile(new Blob([f.text], { type: "text/csv;charset=utf-8" }), f.name); });
    host.appendChild(b);
  }

  renderHead();
  compute();
  side();
  // Columns marked hideBelow come and go with the table's width.
  const stopW = onWidth(root, (w) => {
    width = w;
    side();
    const next = visibleCols();
    if (next.length === cols.length) return;
    cols = next;
    renderHead();
    renderRows(true);
    side();
  });

  return {
    el: root,
    setRows(rows) { all = rows || []; compute(); },
    setColumns(c, s) { allCols = c; cols = visibleCols(); if (s !== undefined) sort = s; renderHead(); compute(); side(); },
    /** Scroll sideways until column `key` is seen, and light its heading for a moment. */
    showColumn(key) {
      const th = head.querySelector(`[data-sort="${CSS.escape(key)}"]`)?.parentElement;
      if (!th) return;
      root.scrollLeft = th.offsetLeft + th.offsetWidth + 12 - root.clientWidth;
      side();
      th.classList.add("fresh");
      setTimeout(() => th.classList.remove("fresh"), 2500);
    },
    get sort() { return sort; },
    get query() { return query; },
    setQuery(q) { query = q || ""; if (input) input.value = query; compute(); },
    setHot(key, scroll = true) { if (!hovered) setHotKey(key, scroll); },
    setSelected(set) { sel = set && set.size ? set : null; renderRows(true); },
    /** Scroll to the row, to the middle of the table where there is room. */
    reveal(key) {
      const i = view.findIndex((r) => String(keyOf(r)) === String(key));
      if (i < 0) return;
      body.scrollTop = Math.max(0, (i + 0.5) * rowH - body.clientHeight / 2);
      renderRows(true);
    },
    get rows() { return view; },
    destroy() { stopW(); more.remove(); root.remove(); },
  };
}
