// Questions advisor: districts that do better than their conditions lead one to expect, in four lists. The sums and the words of the
// lists are in core/beyondModel.js. Address: #advisor=beyond&expected=fuel.
import { esc, stateName } from "../core/util.js";
import { pct, fmtShort } from "../core/fmt.js";
import { barList } from "../core/charts.js";
import { createTable } from "../core/table.js";
import { createScatter } from "../core/scatter.js";
import { section, segmented, mapPicker, sourcesHtml, frameBtn } from "../core/view.js";
import { rowsHighlight } from "../core/data.js";
import { pick, drawn } from "../../../i18n/index.js";
import { CHECKS as ALL, CLASSES, expect, gapLens, ranked, withSource } from "../core/beyondModel.js";

const LISTED = 12;
const whole = (v) => pct(v, 0);
const points = (v) => { const n = Math.round(Math.abs(v) * 100); return pick(`${n} point${n === 1 ? "" : "s"}`, `${n} अंक`); };
const results = new WeakMap(); // the data model → {check id: {res, lens, rows}}

export async function mount(ctx) {
  const { app, data, el, link } = ctx, level = data.levels.districts;
  if (!level) { el.insertAdjacentHTML("beforeend", `<p class="cn-empty pad">${pick("The districts' figures did not load.", "ज़िलों के आंकड़े नहीं आ पाए।")}</p>`); return {}; }
  const CHECKS = ALL.map((c) => withSource(c, level.fields));
  if (!results.has(data)) results.set(data, {});
  const at = [];
  for (const r of level.rows) at[r.ref] = r;
  const resultOf = (c) => (results.get(data)[c.id] ??= (() => {
    const res = expect(c, at.map((r) => r.v));
    return { res, lens: gapLens(c, res, app.w.raw.county, app.lensById.get(c.key)?.icon), rows: ranked(res).map((k) => at[k]) };
  })());
  let check = CHECKS.find((c) => c.id === ctx.params.setup) || CHECKS[0];
  const of = (r) => resultOf(check).res.of[r.ref];

  el.insertAdjacentHTML("beforeend", `<div class="cn-sec"><p class="cn-callout"><b>${pick("A question, not an answer.", "यह एक सवाल है, जवाब नहीं।")}</b> ${pick(
    "A district high on a list does better than its homes and towns explain. The list cannot say why: schools, history, the state's work, the land or chance can each be behind it.",
    "सूची में ऊपर का ज़िला उससे बेहतर है जितना उसके घरों और शहरों से समझ में आता है। क्यों, यह सूची नहीं बता सकती: स्कूल, इतिहास, राज्य का काम, ज़मीन या संयोग, कुछ भी हो सकता है।")}</p></div>`);
  const pickRow = document.createElement("div");
  pickRow.className = "cn-sec cn-mapsec";
  el.appendChild(pickRow);
  const choice = segmented(pickRow, { label: pick("The four lists", "चार सूचियां"), value: check.id, options: CHECKS.map((c) => ({ value: c.id, label: c.label })), onChange: choose });
  choice.el.style.marginBottom = "8px";
  const picker = mapPicker(ctx, pickRow, {
    value: "gap",
    options: [
      { value: "gap", label: pick("Better or not", "बेहतर या नहीं"), lens: () => resultOf(check).lens },
      { value: "figure", label: pick("The figure itself", "खुद आंकड़ा"), lens: () => check.key },
    ],
  });
  const body = document.createElement("div");
  el.appendChild(body);
  let scatter = null, bars = null, table = null;

  function draw() {
    const { res, rows } = resultOf(check), far = rows.filter((r) => of(r).cls === 4), top = rows.slice(0, LISTED), down = check.good < 0;
    const light = () => link.base(rowsHighlight(level, top, { dim: true }));
    const handlers = { onHover: (r) => link.hover(r ? rowsHighlight(level, [r.row || r]) : null), onClick: (r) => level.focus(r.row || r) };
    body.innerHTML = "";

    const list = section(body, { title: check.name, note: esc(check.says) });
    bars = barList(list, {
      rank: true, ariaLabel: check.says, ...handlers,
      rows: top.map((r) => { const o = of(r); return { key: r.key, label: r.name, sub: `${r.sub} · ${whole(o.actual)}, ${pick(`expected ${o.approx ? "≈ " : ""}${whole(o.expected)}`, `उम्मीद ${o.approx ? "≈ " : ""}${whole(o.expected)}`)}`,
        full: `${r.name}, ${stateName(r.sub)}`, value: o.better, text: down ? pick(`${points(o.better)} fewer`, `${points(o.better)} कम`) : pick(`${points(o.better)} more`, `${points(o.better)} ज़्यादा`), color: CLASSES[o.cls].color, row: r }; }),
    });
    const by = new Map();
    for (const r of far) by.set(r.sub, (by.get(r.sub) || 0) + 1);
    const most = [...by].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([s, n]) => `${esc(drawn(stateName(s)))} ${n}`).join(", ");
    list.insertAdjacentHTML("beforeend", `<p class="cn-note">${frameBtn()} ${far.length < LISTED
      ? pick(`Only the first ${far.length} are far better than expected (dark blue on the map); the others are better (light blue).`, `सिर्फ़ पहले ${far.length} उम्मीद से बहुत बेहतर हैं (नक्शे पर गहरा नीला); बाक़ी बेहतर हैं (हल्का नीला)।`)
      : pick(`${far.length} districts are far better than expected (dark blue on the map). The states with most of them: ${most}.`, `${far.length} ज़िले उम्मीद से बहुत बेहतर हैं (नक्शे पर गहरा नीला)। सबसे ज़्यादा इन राज्यों में: ${most}।`)}</p>
      <div class="cn-callout cn-caveat"><b>${pick("How it is worked out, and its limits.", "यह कैसे निकाला गया, और इसकी सीमाएं।")}</b> ${pick(
        `From ${res.n} districts, one straight-line rule says what to expect of a district from two things: its homes with a television in 2010 and its people in towns in 2011. The rule explains ${whole(res.explained)} of the differences between districts, and it is usually off by about ${points(res.usual)}; "far better" begins at one and a half times that.`,
        `${res.n} ज़िलों से एक सीधी रेखा का नियम बना, जो दो बातों से बताता है कि किसी ज़िले से कितनी उम्मीद रखें: 2010 में टीवी वाले घर और 2011 में शहरों में रहने वाले लोग। यह नियम ज़िलों के बीच के ${whole(res.explained)} फ़र्क़ को समझाता है, और आमतौर पर क़रीब ${points(res.usual)} चूकता है; "बहुत बेहतर" इसके डेढ़ गुने से शुरू होता है।`)} ${esc(check.limit)}</div>`);

    const all = section(body, { title: pick("Expected and found", "उम्मीद और असल"), note: pick(`Each dot is a district. On the line it is just as expected; ${down ? "below" : "above"} the line it does better.`,
      `हर बिंदु एक ज़िला है। रेखा पर वह ठीक उम्मीद जैसा है; रेखा से ${down ? "नीचे" : "ऊपर"} वह बेहतर है।`) });
    scatter = createScatter(all, {
      height: 280, brush: false, radius: 3.2, ...handlers, onHover: (p) => handlers.onHover(p), onClick: (p) => level.focus(p.row),
      points: rows.map((r) => { const o = of(r); return { key: r.key, x: o.expected, y: o.actual, c: o.cls, label: r.name, sub: r.sub, row: r }; }),
      x: { label: pick("Expected", "उम्मीद"), fmt: (v) => fmtShort("pct", v) }, y: { label: pick(`Found, ${check.year}`, `असल, ${check.year}`), fmt: (v) => fmtShort("pct", v) },
      color: (c) => CLASSES[c].color, colorLabel: pick("So", "यानी"), colorFmt: (c) => CLASSES[c].name, refLines: [{ k: 1, label: pick("as expected", "उम्मीद जैसा") }],
      labels: top.slice(0, 5).map((r) => r.key),
    });

    const find = section(body, { title: pick("Find your district", "अपना ज़िला खोजें"), note: pick(`All ${res.n} districts, the farthest on the good side first. ${res.left} have no figure of their own and are grey on the map.`,
      `सभी ${res.n} ज़िले, सबसे बेहतर पहले। ${res.left} ज़िलों का अपना आंकड़ा नहीं है; वे नक्शे पर धूसर हैं।`) });
    table = createTable(find, {
      caption: check.name, rank: true, maxHeight: 260, search: "Search districts", rows, ...handlers,
      columns: [
        { key: "name", label: "District", align: "l", value: (r) => r.name, html: (r) => `${esc(r.name)} <span class="sub">${esc(r.sub)}</span>` },
        { key: "actual", label: pick("Found", "असल"), value: (r) => of(r).actual, text: (r) => pct(of(r).actual) },
        { key: "expected", label: pick("Expected", "उम्मीद"), value: (r) => of(r).expected, text: (r) => `${of(r).approx ? "≈ " : ""}${pct(of(r).expected)}` },
        { key: "better", label: pick("Better by", "कितना बेहतर"), title: pick("Percentage points; a minus is less good than expected", "प्रतिशत अंक; ऋण यानी उम्मीद से कम अच्छा"), value: (r) => of(r).better, text: (r) => `${of(r).better < 0 ? "−" : "+"}${Math.abs(of(r).better * 100).toFixed(1)}` },
      ],
      sort: { key: "better", dir: "desc" },
    });

    body.insertAdjacentHTML("beforeend", sourcesHtml(data, [check.source, "census2011_hl", "census2011_pca"], [
      pick("The poverty index is not used for what to expect: it is partly made of births, children's growth and cooking fuel, and would be compared with itself.", "उम्मीद निकालने में ग़रीबी सूचकांक नहीं लिया गया: वह खुद जन्म, बच्चों की बढ़त और रसोई के ईंधन से बना है, और अपने आप से ही तुलना हो जाती।"),
      pick("A television needs electricity: where many homes had none in 2010, a district can look poorer than it was, and so better than expected.", "टीवी के लिए बिजली चाहिए: जहां 2010 में बहुत घरों में बिजली नहीं थी, वह ज़िला जितना था उससे ग़रीब लग सकता है, और इसलिए उम्मीद से बेहतर।"),
      pick("Every district counts the same, whether ten thousand or ten million people live there.", "हर ज़िला बराबर गिना गया, चाहे वहां दस हज़ार लोग रहते हों या एक करोड़।"),
      pick("≈: the borders changed after 2011, so the televisions and towns behind the expected figure are an estimate.", "≈: 2011 के बाद सीमाएं बदलीं, इसलिए उम्मीद के पीछे के टीवी और शहरों के आंकड़े अनुमान हैं।"),
    ]));
    light();
  }

  function choose(id) {
    check = CHECKS.find((c) => c.id === id) || CHECKS[0];
    choice.set(check.id);
    picker.refresh();
    draw();
    app.hash.update();
  }
  draw();

  return {
    setup: () => (check === CHECKS[0] ? null : check.id),
    applySetup: (id) => { if ((id || CHECKS[0].id) !== check.id) choose(id); },
    cite: () => ({ what: `${check.name}, ${check.year}: ${pick("districts doing better than expected", "उम्मीद से बेहतर ज़िले")}`, sources: [...new Set([check.source, "census2011_hl", "census2011_pca"])] }),
    onMapHover(h) {
      const r = h.cell >= 0 ? level.rowAtCell(h.cell) : null, key = r && of(r) ? r.key : null;
      scatter?.setHot(key);
      bars?.setHot(key);
    },
  };
}
