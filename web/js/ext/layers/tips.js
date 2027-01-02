// Hover tooltips for the map-art layers (HTML strings; every data value is escaped). Each says where the number comes
// from and the caveat that matters for it.
import { esc, compact, int, pct } from "../../format.js";
import { pick, placeOf } from "../../i18n/index.js";
import { WONDER_KINDS } from "../../render/art/sites.js";

const muted = (s) => `<span class="muted">${s}</span>`;
const stateOf = (m, abbr) => m?.w?.raw?.states?.find((s) => s.abbr === abbr)?.name || abbr || "";
const num = (n, d = 1) => (n == null || !Number.isFinite(n) ? "–" : compact(n));
const sign = (x) => (x > 0 ? "+" : x < 0 ? "−" : "±");

const HUB_NAME = { L: "10 million+ passengers a year", M: "1–10 million passengers a year", S: "100,000–1 million passengers a year" };
const PORT_TYPE = { coastal: "Major port", inland: "Major port (river docks)" };

// An airport that has moved since the year of the figures.
// https://telanganatoday.com/bhogapuram-airport-starts-commercial-operations-visakhapatnam-flights-shift-to-new-facility
// https://en.wikipedia.org/wiki/Visakhapatnam_International_Airport
const MOVED = { VTZ: ["These passengers used the old Visakhapatnam airport in the city. Flights moved to this one, at Bhogapuram, on 17 August 2026.",
  "ये यात्री शहर के पुराने विशाखापट्टनम हवाई अड्डे के हैं। उड़ानें 17 अगस्त 2026 को भोगापुरम के इस हवाई अड्डे पर आईं।"] };

export const tips = {
  port(p, m) {
    const yr = p.year ?? "";
    const lines = [
      `<b>${esc(p.name)}</b> ${muted(`${esc(PORT_TYPE[p.type] || "Port")}, ${esc(stateOf(m, p.state))}`)}`,
      `#${esc(p.rank)} of the major ports · <b>${num(p.tons)}</b> tonnes of cargo (${esc(yr)})`,
    ];
    if (p.overseas != null || p.coastal != null) lines.push(`Overseas ${num(p.overseas)} · coastal ${num(p.coastal)}`);
    lines.push(muted("Ministry of Ports, Shipping and Waterways; major ports only (private ports such as Mundra are not listed)."));
    return lines.join("<br>");
  },
  airport(a, m) {
    const lines = [`<b>${esc(a.id)} · ${esc(placeOf(a.id, a.name))}</b> ${muted(esc([a.city, stateOf(m, a.state)].filter(Boolean).join(", ")))}`];
    if (a.hub) lines.push(esc(HUB_NAME[a.hub] || a.hub));
    if (a.passengers != null) {
      let ch = "";
      if (a.passengers_prev > 0) {
        const r = a.passengers / a.passengers_prev - 1;
        ch = ` (${sign(r)}${Math.abs(r * 100).toFixed(1)}% on the year before)`;
      }
      lines.push(`<b>${num(a.passengers)}</b> passengers in ${esc(a.year)}${ch}`);
      if (MOVED[a.id]) lines.push(esc(pick(...MOVED[a.id])));
    }
    lines.push(muted("Airports Authority of India traffic: domestic + international, arriving and departing."));
    return lines.join("<br>");
  },

  /** animals: those of the protected area it is, once nature.json has loaded. */
  wonder(x, m, animals = []) {
    const k = WONDER_KINDS[x.kind]?.name || "Wonder";
    const rule = m.data.wonders?.rules?.find((r) => r.id === x.rule);
    const mt = x.metrics || {};
    const lines = [`<b>${esc(x.name)}</b> ${muted(esc(stateOf(m, x.state)))}`];
    if (x.kind === "university") {
      lines.push(`${esc(k)} · #${esc(mt.nirf_rank ?? x.rank)} in NIRF ${esc(mt.year)} (Overall)`);
      if (mt.score != null) lines.push(`Score ${esc(mt.score.toFixed(2))} / 100${mt.city ? ` ${muted(`· ${esc(mt.city)}`)}` : ""}`);
    } else if (x.rule === "national_parks") {
      lines.push(`National park${mt.notified ? ` since ${esc(mt.notified)}` : ""} · ${int(mt.area_km2)} km²`);
      lines.push(`#${esc(x.rank)} by notified area`);
    } else {
      lines.push(pick(`${esc(k)} · UNESCO World Heritage Site${mt.inscribed ? ` since ${esc(mt.inscribed)}` : ""}`, `यूनेस्को विश्व धरोहर${mt.inscribed ? `, ${esc(mt.inscribed)} से` : ""}`));
      const bits = [pick(mt.category, { Cultural: "सांस्कृतिक", Natural: "प्राकृतिक", Mixed: "मिश्रित" }[mt.category] || mt.category), mt.components > 1 ? pick(`${int(mt.components)} components`, `${int(mt.components)} हिस्से`) : null,
        mt.area_ha ? `${mt.area_ha < 1000 ? (mt.area_ha / 100).toFixed(mt.area_ha < 100 ? 2 : 1) : int(mt.area_ha / 100)} ${pick("km²", "वर्ग किमी")}` : null].filter(Boolean);
      if (bits.length) lines.push(esc(bits.join(" · ")));
      if (mt.in_danger) lines.push("<b>On the List of World Heritage in Danger</b>");
      if (Array.isArray(mt.transboundary)) lines.push(muted(`Shared with ${esc(mt.transboundary.filter((c) => c !== "India").join(", "))}`));
    }
    if (animals.length) lines.push(muted("Animals seen or known here:"), animals.map((a) => `${a.sign} ${esc(a.name)}`).join("<br>"));
    if (rule?.text && x.rule !== "world_heritage") lines.push(muted(esc(rule.text)));
    return lines.join("<br>");
  },

};
