// Commerce advisor ("Master of Trade"): the major ports by cargo (MoPSW) and the busiest airports by passengers (AAI),
// with circles on the map, plus the road and rail counts (infrastructure.json).
import { esc, fin, el as mk } from "../core/util.js";
import { int, count3, signedPct } from "../core/fmt.js";
import { barList, stackedBars, swatchLegend, sizeLegend } from "../core/charts.js";
import { section, tiles, segmented, sourcesHtml } from "../core/view.js";
import { focusPoint } from "../core/frame.js";

const PORT_COLOR = "#4f9ad6", AIR_COLOR = "#e6cf86";

export async function mount(ctx) {
  const { app, el, link, data } = ctx;
  const infra = await app.loadData("infrastructure");
  if (!infra) {
    el.innerHTML = `<p class="adv-empty pad">infrastructure.json is not built, so the Master of Trade has nothing to report.</p>`;
    return {};
  }
  const v = infra.vintage || {};

  // --- headline -------------------------------------------------------------------------------------------------
  const ports = (infra.ports || []).map((p) => ({ ...p, key: `p${p.id}` }));
  const airports = (infra.airports || []).map((a) => ({ ...a, key: `a${a.id}` }));
  const topPort = ports[0], topAir = airports[0];
  const portTotal = ports.reduce((s, p) => s + (p.tons || 0), 0);
  el.insertAdjacentHTML("beforeend", tiles([
    { label: "Major ports' cargo", value: `${count3(portTotal)} t`, sub: `${int(ports.length)} sites · ${esc(topPort?.year || "")}` },
    { label: "Busiest port", value: topPort ? `${count3(topPort.tons)} t` : "–", sub: topPort ? topPort.name : "" },
    { label: "Busiest airport", value: topAir ? count3(topAir.passengers) : "–", sub: topAir ? `${topAir.id} passengers ${topAir.year}` : "" },
  ]));

  // --- ports ----------------------------------------------------------------------------------------------------
  let portBars = null, airBars = null, portBubbles = null, airBubbles = null;
  const pBody = section(el, { title: "Major ports", kicker: esc(v.ports || ""), note: `${esc(infra.rules?.ports || "")} Bars split each port's cargo into overseas and coastal.` });
  const PK = [{ key: "overseas", label: "Overseas", color: "#4f9ad6" }, { key: "coastal", label: "Coastal", color: "#8fcbb8" }];
  const portHover = (p) => {
    link.hover(p ? { cells: new Set(p.cell != null ? [p.cell] : []), label: p.name } : null);
    portBubbles?.setHot(p ? p.key : null);
  };
  portBars = stackedBars(pBody, {
    rows: ports.map((p) => ({ key: p.key, label: p.name, sub: p.state, parts: { overseas: p.overseas, coastal: p.coastal }, total: p.tons, text: `${count3(p.tons)} t` })),
    keys: PK, fmt: (x) => `${count3(x)} t`, ariaLabel: "Major ports by cargo",
    onHover: (x) => portHover(x ? ports.find((p) => p.key === x.row.key) : null),
    onClick: (x) => flyTo(ports.find((p) => p.key === x.row.key)),
  });
  pBody.insertAdjacentHTML("beforeend", swatchLegend(PK) + `<p class="adv-note">The ${int(ports.length)} major-port sites, in tonnes. Private and state (non-major) ports are not in this table.</p>`);

  // --- airports -------------------------------------------------------------------------------------------------
  const aBody = section(el, { title: "Airports", kicker: esc(v.airports || ""), note: esc(infra.rules?.airports || "") });
  const aHost = mk("div");
  aBody.appendChild(aHost);
  const airHover = (a) => {
    link.hover(a ? { cells: new Set(a.cell != null ? [a.cell] : []), label: `${a.id} · ${a.name}` } : null);
    airBubbles?.setHot(a ? a.key : null);
  };
  const list = airports.filter((a) => fin(a.passengers)).slice(0, 15);
  airBars = barList(aHost, {
    rank: true, ariaLabel: "Busiest airports by passengers",
    rows: list.map((a) => {
      const ch = fin(a.passengers_prev) && a.passengers_prev > 0 ? a.passengers / a.passengers_prev - 1 : null;
      return {
        key: a.key, label: `${a.id} ${a.city || a.name}`, full: a.name, value: a.passengers, text: count3(a.passengers),
        sub: fin(ch) ? `${signedPct(ch)} on the year before` : "", tone: fin(ch) ? (ch >= 0 ? "good" : "bad") : undefined, color: AIR_COLOR,
      };
    }),
    onHover: (r) => airHover(r ? airports.find((a) => a.key === r.key) : null),
    onClick: (r) => flyTo(airports.find((a) => a.key === r.key)),
  });
  aHost.insertAdjacentHTML("beforeend", `<p class="adv-note">Passengers (domestic and international, arriving and departing) in ${esc(topAir?.year || "the year")}; change on the year before.</p>`);

  // --- on the map -----------------------------------------------------------------------------------------------
  const mBody = section(el, { title: "On the map" });
  let show = "both";
  segmented(mBody, {
    label: "Show", value: show,
    options: [{ value: "both", label: "Ports & airports" }, { value: "ports", label: "Ports" }, { value: "air", label: "Airports" }, { value: "none", label: "None" }],
    onChange: (x) => { show = x; drawSites(); },
  });
  const sizeBox = mk("div");
  mBody.appendChild(sizeBox);
  portBubbles = ctx.bubbles("ports", {
    rMax: 20, alpha: 0.5,
    tip: (b) => `<b>${esc(b.it.name)}</b><br>Port · <b>${count3(b.it.tons)} t</b> (${esc(b.it.year)}) · rank ${b.it.rank}<br><span class="sub">overseas ${count3(b.it.overseas)} · coastal ${count3(b.it.coastal)}</span>`,
    onHover: (b) => portBars?.setHot(b ? b.key : null),
    onClick: (b) => { portBars?.setHot(b.key); flyTo(b.it); },
  });
  airBubbles = ctx.bubbles("airports", {
    rMax: 16, alpha: 0.5,
    tip: (b) => `<b>${esc(b.it.id)} · ${esc(b.it.name)}</b><br>${esc(infra.hubs?.[b.it.hub] || "")} · <b>${count3(b.it.passengers)}</b> passengers`,
    onHover: (b) => airBars?.setHot(b ? b.key : null),
    onClick: (b) => { airBars?.setHot(b.key); flyTo(b.it); },
  });
  function drawSites() {
    const pMax = Math.max(1, ...ports.map((p) => p.tons || 0)), aMax = Math.max(1, ...airports.map((a) => a.passengers || 0));
    portBubbles.set(show === "both" || show === "ports" ? ports.filter((p) => fin(p.tons)).map((p) => ({ key: p.key, x: p.x, y: p.y, value: p.tons, color: PORT_COLOR, it: p })) : [], { vMax: pMax });
    airBubbles.set(show === "both" || show === "air" ? airports.filter((a) => fin(a.passengers)).map((a) => ({ key: a.key, x: a.x, y: a.y, value: a.passengers, color: AIR_COLOR, it: a })) : [], { vMax: aMax });
    sizeBox.innerHTML = (show === "both" || show === "ports" ? sizeLegend([10e6, 100e6], (x) => 20 * Math.sqrt(x / pMax), (x) => `${count3(x)} t`, "Ports (blue): tonnes") : "")
      + (show === "both" || show === "air" ? sizeLegend([1e6, 20e6], (x) => 16 * Math.sqrt(x / aMax), (x) => count3(x), "Airports (gold): passengers") : "");
  }
  drawSites();

  // --- roads and rail: the counts and rules (the map-art layers draw them; switches live in the Map menu) ---------
  const nBody = section(el, { title: "Roads and railways", open: false });
  const nRoad = [0, 0], nRail = [0, 0];
  for (const r of infra.roads || []) nRoad[r[2]] = (nRoad[r[2]] || 0) + 1;
  for (const r of infra.rail || []) nRail[r[2]] = (nRail[r[2]] || 0) + 1;
  const toggles = (() => { try { return app.ui.mapToggles?.() || []; } catch { return []; } })();
  nBody.innerHTML = `<p class="adv-note">${(infra.road_classes || []).map((c, i) => `<b>${esc(c.name)}</b>: ${int(nRoad[i] || 0)} hex links`).join(" · ")}<br>${(infra.rail_tiers || []).map((c, i) => `<b>${esc(c.name)}</b>: ${int(nRail[i] || 0)} hex links`).join(" · ")}</p>
    <p class="adv-note">${esc(infra.rules?.roads || "")}</p><p class="adv-note">${esc(infra.rules?.rail || "")}</p>
    ${toggles.length ? `<p class="adv-note">Switch the road, rail and site art on or off from the <b>Map</b> menu beside Resources.</p>` : ""}`;

  function flyTo(p) {
    if (!p) return;
    focusPoint(app, p.x, p.y, Math.min(app.cam.maxScale, Math.max(app.cam.scale, (app.cam.fitScale || 1) * 3)));
  }

  el.insertAdjacentHTML("beforeend", sourcesHtml(data, infra.sources || [], [
    "Port cargo is MoPSW's provisional April–March 2024-25 figure for the major ports (Table 1 of its March 2025 monthly report); Syama Prasad Mookerjee Port is shown as its Kolkata and Haldia docks.",
    "Airport passengers are AAI's Annexure III-C for April–March 2024-25, placed at OurAirports positions.",
    "Natural Earth roads and railways are map art, not statistics. National Highway numbers are from OpenStreetMap (© OpenStreetMap contributors).",
  ]));

  return {
    onMapHover(h) {
      if (h.item?.kind === "port") portBars?.setHot(`p${h.item.data?.id}`);
      if (h.item?.kind === "airport") airBars?.setHot(`a${h.item.data?.id}`);
    },
    onMapClick(ev) {
      if (ev.item?.kind === "port" || ev.item?.kind === "airport") { flyTo(ev.item.data); return true; }
      return false;
    },
  };
}
