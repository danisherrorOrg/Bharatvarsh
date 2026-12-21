// Culture advisor ("Keeper of Wonders"): wonders by published rule (wonders.json) and religion (Census 2011 C-01, from
// the counties.json columns and the religion lenses).
import { esc, fin, el as mk } from "../core/util.js";
import { int, pct, count3 } from "../core/fmt.js";
import { barList, shareBar } from "../core/charts.js";
import { section, tiles, segmented, mapPicker, sourcesHtml } from "../core/view.js";
import { rowsHighlight } from "../core/data.js";
import { frameBox, focusPoint } from "../core/frame.js";

const KIND = {
  natural: { label: "Nature", color: "#6aa84f" },
  university: { label: "Universities", color: "#4a86d6" },
  landmark: { label: "Landmarks", color: "#e0b54c" },
};
const RULE_TITLE = { world_heritage: "UNESCO World Heritage Sites", national_parks: "Largest national parks", nirf: "NIRF top institutions" };

export async function mount(ctx) {
  const { app, data, el, link } = ctx;
  const won = await app.loadData("wonders");
  const { states: stLevel, districts } = data.levels;
  const lensRel = app.lensById?.get("religion");
  const RELIGIONS = (lensRel?.categories || []).filter((c) => c.id !== "other_religions");

  // --- headline -------------------------------------------------------------------------------------------------
  const wonders = (won?.wonders || []).map((w) => ({ ...w, key: w.id }));
  const byKind = (k) => wonders.filter((w) => w.kind === k).length;
  const tileEl = mk("div");
  el.appendChild(tileEl);
  tileEl.innerHTML = tiles([
    { label: "Wonders", value: int(wonders.length), sub: `${byKind("landmark")} landmarks · ${byKind("natural")} natural · ${byKind("university")} universities` },
    { label: "World Heritage Sites", value: int(won?.national?.world_heritage_sites), sub: `UNESCO, as of ${won?.national?.world_heritage_year || ""}` },
    { label: "NIRF institutions shown", value: int(byKind("university")), sub: `top ranks of ${int(won?.national?.nirf_ranked)}, NIRF ${won?.national?.nirf_year || ""}` },
  ]);

  // --- map colour -----------------------------------------------------------------------------------------------
  const mapRow = mk("div", "adv-sec adv-mapsec");
  el.appendChild(mapRow);
  const picker = mapPicker(ctx, mapRow, {
    value: "terrain",
    options: [
      { value: "terrain", label: "Terrain", lens: () => null },
      ...(lensRel ? [{ value: "religion", label: "Largest religion", lens: () => "religion" }] : []),
      ...RELIGIONS.filter((c) => app.lensById?.get(c.id)).map((c) => ({ value: c.id, label: c.name, lens: () => c.id })),
    ],
  });

  // --- wonders --------------------------------------------------------------------------------------------------
  let wonderBars = [];
  const bubbles = ctx.bubbles("wonders", {
    rMax: 9, minR: 9, alpha: 0.28,
    tip: (b) => `<b>${esc(b.it.name)}</b><br>${esc(RULE_TITLE[b.it.rule] || b.it.kind)} #${b.it.rank} · ${esc(metricText(b.it))}${b.it.curated ? `<br><span class="sub">hand-picked, not ranked by data</span>` : ""}`,
    onHover: (b) => { for (const w of wonderBars) w.setHot(b ? b.key : null); },
    onClick: (b) => flyTo(b.it),
  });
  if (won && wonders.length) {
    const wBody = section(el, { title: "Wonders", kicker: "Each chosen by a published rule", note: "Hover a wonder to find it on the map; click to fly there. Heritage sites are listed by year of inscription, institutions by NIRF rank." });
    let kind = "all";
    segmented(wBody, {
      label: "Kind", value: kind,
      options: [{ value: "all", label: "All" }, ...Object.entries(KIND).filter(([k]) => byKind(k)).map(([k, v]) => ({ value: k, label: v.label }))],
      onChange: (v) => { kind = v; drawWonders(); },
    });
    const wHost = mk("div");
    wBody.appendChild(wHost);
    function drawWonders() {
      wHost.innerHTML = "";
      wonderBars = [];
      const vis = wonders.filter((w) => kind === "all" || w.kind === kind);
      for (const rule of won.rules || []) {
        const list = vis.filter((w) => w.rule === rule.id);
        if (!list.length) continue;
        wHost.insertAdjacentHTML("beforeend", `<h4 class="adv-h4">${esc(RULE_TITLE[rule.id] || rule.id)}</h4><p class="adv-note adv-rule">${esc(rule.text)}</p>`);
        const host = mk("div");
        wHost.appendChild(host);
        const val = (w) => (w.kind === "university" ? w.metrics?.score : w.metrics?.area_km2 ?? null);
        wonderBars.push(barList(host, {
          rank: rule.id !== "national_parks", // parks carry their own rank: the World Heritage ones are listed above
          compact: true, ariaLabel: RULE_TITLE[rule.id] || rule.id,
          rows: list.map((w) => ({ key: w.key, label: w.short || w.name, full: w.name, sub: w.state, value: val(w), text: metricText(w), color: KIND[w.kind]?.color })),
          onHover: (r) => {
            const w = r ? wonders.find((x) => x.key === r.key) : null;
            link.hover(w ? { cells: new Set(w.cells && w.cells.length ? w.cells : w.cell != null ? [w.cell] : []), label: w.short || w.name } : null);
            bubbles.setHot(w ? w.key : null);
          },
          onClick: (r) => flyTo(wonders.find((x) => x.key === r.key)),
        }));
      }
      bubbles.set(vis.filter((w) => fin(w.x) && fin(w.y)).map((w) => ({ key: w.key, x: w.x, y: w.y, value: 1, color: KIND[w.kind]?.color || "#ccc", it: w })), { vMax: 1 });
    }
    drawWonders();
    wBody.insertAdjacentHTML("beforeend", `<p class="adv-note">Map markers: <i class="dot" style="background:${KIND.natural.color}"></i>natural · <i class="dot" style="background:${KIND.university.color}"></i>university · <i class="dot" style="background:${KIND.landmark.color}"></i>landmark.</p>`);
  } else el.insertAdjacentHTML("beforeend", `<p class="adv-empty pad">wonders.json is not built.</p>`);
  function flyTo(w) {
    if (!w) return;
    if (w.cells && w.cells.length > 2) {
      const b = app.highlightBounds({ cells: new Set(w.cells) });
      if (b) return frameBox(app, b, { pad: 60, maxScale: 3 });
    }
    focusPoint(app, w.x, w.y, Math.min(app.cam.maxScale, Math.max(app.cam.scale, (app.cam.fitScale || 1) * 3.2)));
  }

  // --- religion -------------------------------------------------------------------------------------------------
  let relStates = null;
  if (districts && lensRel) {
    const fBody = section(el, { title: "Religion", kicker: "Census of India 2011, table C-01" });
    fBody.insertAdjacentHTML("beforeend", `<p class="adv-callout adv-caveat">${esc(lensRel.note || "")}</p>`);
    // People of each religion: each district's shares × its 2011-based population, summed.
    const cats = [...(lensRel.categories || []), { id: "religion_not_stated", name: "Not stated", color: "#55555f" }];
    const people = new Map(cats.map((c) => [c.id, 0]));
    const byState = new Map(); // abbr → {pop, [religion]: people}
    for (const r of districts.rows) {
      const pop = r.v.population;
      if (!fin(pop)) continue;
      const st = byState.get(r.v.state) || byState.set(r.v.state, { pop: 0 }).get(r.v.state);
      st.pop += pop;
      for (const c of cats) if (fin(r.v[c.id])) {
        people.set(c.id, people.get(c.id) + r.v[c.id] * pop);
        st[c.id] = (st[c.id] || 0) + r.v[c.id] * pop;
      }
    }
    const total = [...people.values()].reduce((a, b) => a + b, 0);
    const largestIn = (id) => districts.rows.filter((r) => r.v.religion_id === id);
    fBody.insertAdjacentHTML("beforeend", `<h4 class="adv-h4">India's people by religion</h4>`);
    shareBar(fBody, {
      parts: cats.map((c) => ({ key: c.id, label: c.name, value: people.get(c.id), color: c.color, text: `${count3(people.get(c.id))} people (${pct(people.get(c.id) / total, 1)})` })),
      onHover: (p) => link.hover(p ? rowsHighlight(districts, largestIn(p.key), { dim: true, label: `Districts where ${p.label} is the largest` }) : null),
      onClick: () => picker.set("religion"),
    });
    fBody.insertAdjacentHTML("beforeend", `<p class="adv-note">Hover a religion to light the districts where it is the largest. Click to colour the map by largest religion.</p>`);
    let rel = "muslim";
    const sRow = mk("div", "adv-row");
    fBody.appendChild(sRow);
    sRow.insertAdjacentHTML("beforeend", `<span class="adv-note" style="margin:0">States and UTs by share of people</span>`);
    segmented(sRow, { label: "Religion", value: rel, options: RELIGIONS.map((c) => ({ value: c.id, label: c.name })), onChange: (v) => { rel = v; drawStates(); } });
    const sHost = mk("div");
    fBody.appendChild(sHost);
    function drawStates() {
      sHost.innerHTML = "";
      const color = RELIGIONS.find((c) => c.id === rel)?.color || "#999";
      const list = stLevel.rows.map((r) => { const st = byState.get(r.key); return { r, v: st && st.pop ? (st[rel] || 0) / st.pop : null }; })
        .filter((x) => fin(x.v)).sort((a, b) => b.v - a.v).slice(0, 10);
      relStates = barList(sHost, {
        rank: true, compact: true, max: 1, ariaLabel: "States and UTs by share of people",
        rows: list.map((x) => ({ key: x.r.key, label: x.r.name, value: x.v, text: pct(x.v, 1), color })),
        onHover: (x) => link.hover(x ? rowsHighlight(stLevel, [stLevel.byKey.get(x.key)], { dim: true }) : null),
        onClick: (x) => { picker.set(rel); stLevel.focus(stLevel.byKey.get(x.key)); },
      });
    }
    drawStates();
    fBody.insertAdjacentHTML("beforeend", `<p class="adv-note">Shares are of 2011 counts carried onto today's districts; districts whose borders changed since 2011 are apportioned (≈).</p>`);
  }

  const srcEl = mk("div");
  el.appendChild(srcEl);
  const drawSources = () => {
    srcEl.innerHTML = sourcesHtml(data, [...(won?.sources || []), ...(lensRel ? [lensRel.source] : [])], [
      "World Heritage Sites are ranked by year of inscription only: the list carries no measure of importance.",
      "NIRF ranks only institutions that apply to be ranked.",
    ]);
  };
  drawSources();

  const api = {
    onMapHover(h) {
      const owner = h.cell >= 0 ? app.w.raw.owner[h.cell] : -1;
      const sr = owner >= 0 ? stLevel.rows[owner] : null;
      relStates?.setHot(sr ? sr.key : null);
      if (h.item?.kind === "wonder") for (const w of wonderBars) w.setHot(h.item.data?.id ?? null);
    },
    onMapClick(ev) {
      if (ev.item?.kind !== "wonder") return false;
      flyTo(wonders.find((w) => w.id === ev.item.data?.id));
      return true;
    },
  };
  return api;

  function active() { return el.isConnected; }
}

function metricText(w) {
  const m = w.metrics || {};
  if (w.kind === "university") return fin(m.score) ? `NIRF #${m.nirf_rank} · score ${m.score.toFixed(1)}` : "–";
  if (fin(m.area_km2)) return `#${w.rank} · ${int(m.area_km2)} km²`;
  return m.inscribed ? `inscribed ${m.inscribed}` : "World Heritage Site";
}
