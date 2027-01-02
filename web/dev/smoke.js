// The page itself, driven as a visitor would: each test opens the site in an iframe, waits for what must appear, and fails after 25 s.
const SITE = new URLSearchParams(location.search).get("site") || "/";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, fn, ms = 25000) {
  const end = performance.now() + ms;
  for (;;) {
    let v = null;
    try { v = fn(); } catch { /* not there yet */ }
    if (v) return v;
    if (performance.now() > end) throw new Error(`timed out: ${what}`);
    await wait(60);
  }
}
async function open(query = "", hash = "", width = 1200) {
  const f = document.createElement("iframe");
  f.style.cssText = `width:${width}px;height:800px;border:0`;
  const errors = [];
  f.src = `${SITE}${query}${hash}`;
  document.getElementById("frames").append(f);
  const win = f.contentWindow;
  await until("the page", () => win.location.pathname !== "blank" && win.document.getElementById("map"));
  win.addEventListener("error", (e) => errors.push(e.message || "error"));
  win.addEventListener("unhandledrejection", (e) => errors.push(String(e.reason)));
  win.document.addEventListener("securitypolicyviolation", (e) => errors.push(`CSP ${e.violatedDirective} ${e.blockedURI}`));
  const loading = () => win.document.getElementById("loading");
  await until(`the map (${loading()?.textContent})`, () => win.__app && (!loading() || loading().hidden || win.getComputedStyle(loading()).display === "none"));
  await until("the extensions", () => win.__app.explore && win.__app.ui.mapToggles().length >= 15);
  const $ = (s) => win.document.querySelector(s);
  return { win, app: win.__app, $, errors, text: (s) => ($(s) && !$(s).hidden ? $(s).innerText : ""), close: () => f.remove() };
}
// The card of a district or a state keeps its later parts folded: a visitor opens them.
function unfold(p) { p.win.document.querySelectorAll("#city-panel details.cp-fold:not([open]) > summary").forEach((s) => s.click()); return true; }
const wordsOnCard = (p) => unfold(p) && p.text("#city-panel");
function assert(ok, what) { if (!ok) throw new Error(what); }

const TESTS = {
  async "a district link opens the district's card, with the lens and what is there"() {
    const p = await open("", "#lens=literacy&state=IN-RJ");
    const k = p.app.w.raw.counties.findIndex((c) => c.name === "Jaipur");
    p.app.hash.flush?.(); // the page's own address is written a moment after a change, and would undo this one
    p.win.location.hash = `state=IN-RJ&lens=literacy&district=${p.app.w.raw.counties[k].code}`;
    await until("Jaipur's card", () => /jaipur/i.test(p.text("#city-panel h2")));
    await until("the lens in its head", () => /75\.5%|76%/.test(p.$(".cp-lens")?.innerText));
    // Again and again: the page of a frame beside this one may scroll it away.
    await until("what is there", () => { p.$("[data-here]").scrollIntoView(); return /Railway stations/.test(p.$("[data-here]").innerText); });
    assert(p.$("#city-panel .cp-close").getBoundingClientRect().top < 200, "the close button scrolled away");
    return p;
  },
  async "search finds a place and opens its card"() {
    const p = await open();
    const input = p.$("#search-input");
    input.focus();
    input.value = "Taj Mahal";
    input.dispatchEvent(new p.win.Event("input", { bubbles: true }));
    await until("the result", () => /Taj Mahal/.test(p.text("#search-results")));
    input.dispatchEvent(new p.win.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    await until("the card", () => /Taj Mahal/.test(p.text("#site-card")));
    return p;
  },
  async "a card has its facts, written and worked out, and a river has a card"() {
    const p = await open();
    await p.app.openSite("dams", "Q69091", { fly: true });
    await until("the facts", () => /Did you know/.test(p.text(".sc-facts")) && /highest of the/.test(p.text(".sc-facts")));
    await p.app.openSite("lakes", "river:Narmada", { fly: true });
    await until("the river's", () => /longest of the/.test(p.text(".sc-facts")));
    await p.app.openSite("lakes", "river:Indus", { fly: true }); // drawn in pieces
    await until("the written facts of the Indus", () => /Indus/.test(p.text("#site-card")) && /Did you know/.test(p.text(".sc-facts")));
    const peaks = p.app.staticLayers().find((l) => l.id === "peaks");
    assert(!peaks.click, "a click on a peak should open its card, not the 3D view");
    return p;
  },
  async "every lens draws, with its legend"() {
    const p = await open();
    for (const l of p.app.lensById.values()) {
      if (l.live) continue; // it would ask Open-Meteo
      p.app.setLens(l.id);
      assert(p.text("#legend").includes(l.name), `no legend for ${l.id}`);
    }
    await wait(200);
    return p;
  },
  async "how far to the nearest: four lenses, and the card names the airport and the port"() {
    const p = await open("?lang=en", "#lens=near_airport"), k = p.app.w.raw.counties.findIndex((c) => c.name === "Jodhpur");
    await until("the legend", () => /Nearest airport/.test(p.text("#legend")) && /km/.test(p.text("#legend")));
    p.win.location.hash = `state=IN-RJ&lens=near_airport&district=${p.app.w.raw.counties[k].code}`;
    await until("the card", () => /How far to the nearest/i.test(wordsOnCard(p)) && /Hospital\s*[\d.]+ km[^]*Airport\s*Jodhpur\s*\d+ km/.test(p.text("#city-panel")));
    return p;
  },
  async "work in 2025: the unemployment lens, and the state's card beside India"() {
    const p = await open("?lang=en", "#lens=unemployment&state=IN-KL");
    await until("the legend", () => /Unemployment/.test(p.text("#legend")));
    await until("the card", () => /Unemployment\s*4\.4%\s*▲\s*higher than\s*India 3\.1%/.test(wordsOnCard(p)));
    return p;
  },
  async "every advisor opens with something in it"() {
    const p = await open();
    for (const id of ["energy", "economy", "people", "prosperity", "knowledge", "land", "commerce", "culture", "beyond", "explorer"]) {
      p.app.setMode("advisor", { id });
      await until(`the ${id} advisor`, () => p.$(".cn-body")?.innerText.length > 200 && p.$(".cn-body svg, .cn-body canvas, .cn-body table"));
    }
    return p;
  },
  async "Explore: the quiz asks, the animals and the map to print open"() {
    const p = await open(), x = p.app.explore;
    x.quiz.open();
    p.$('.quiz [data-kind="ports"]').click();
    await until("a question", () => /Find .+/.test(p.text(".quiz h2")) && p.$(".quiz [data-skip]"));
    assert(p.$("#search-input").disabled, "the search box gives the answer away");
    await x.animals.open();
    assert(x.quiz.isOpen === false, "the quiz stayed open under the animals");
    assert(!p.$("#search-input").disabled, "the search box stayed off after the quiz");
    assert(p.win.document.querySelectorAll(".kids [data-animal]").length > 15, "no animals");
    await x.print.open();
    assert(p.win.document.querySelectorAll("#brief svg text").length > 30, "no names on the map to print");
    return p;
  },
  async "a picture is made in every shape, and the poster of a district"() {
    const p = await open("?lang=en", "#state=IN-RJ&lens=literacy"), x = p.app.explore.picture, shown = () => p.$("#picture canvas");
    for (const [shape, w, h] of [["wide", 1600, 900], ["square", 1080, 1080], ["tall", 1080, 1920]]) {
      x.open(shape);
      await until(`the ${shape} picture`, () => shown()?.width === w && shown().height === h);
    }
    x.open("poster");
    await until("the choice of a district", () => /Choose/.test(p.text(".pc-say")) && !p.$("[data-district]").disabled);
    const of = p.$("[data-district]");
    of.value = [...of.options].find((o) => o.text === "Jaipur").value;
    of.dispatchEvent(new p.win.Event("change"));
    await until("the poster", () => /Jaipur/.test(shown()?.getAttribute("aria-label")) && !p.$('[data-do="save"]').disabled);
    p.$("#picture [data-close]").click();
    assert(!x.isOpen && !p.win.document.querySelector("body > [inert]"), "the page stayed shut behind the picture");
    return p;
  },
  async "Surprise me opens a district that stands out, and others like it"() {
    const p = await open("?lang=en");
    await p.app.explore.surprise.open();
    await until("what stands out", () => p.text(".so-say").length > 40);
    const first = p.app.state.selectedDistrict;
    p.$('[data-so="surprise"]').click();
    await until("another district", () => p.app.state.selectedDistrict !== first && p.$(".so-say"));
    p.$('[data-so="compare"]').click();
    await until("the table", () => p.win.document.querySelectorAll(".cmp-panel thead th, .cmp-panel .cmp-head input").length >= 3);
    return p;
  },
  async "my state's ranks: chosen once, a table, a whole list, and a mark in the other rankings"() {
    const p = await open("?lang=en", "#ranks=BR");
    await until("the table", () => p.win.document.querySelectorAll(".ms-panel [data-measure]").length > 50);
    assert(p.win.localStorage.getItem("bharatvarsh.mystate") == null, "a link chose my state");
    p.$('.ms-panel [data-mine="BR"]').click();
    p.$('[data-measure="literacy"]').click();
    await until("Bihar's row", () => /36[\s\S]*Bihar/.test(p.$(".ms-row.on")?.innerText));
    assert(p.win.getComputedStyle(p.$(".ms-row.on")).borderTopColor === "rgb(111, 208, 255)", "the row is not marked");
    p.app.setMode("advisor", { id: "economy" });
    await until("the mark in the advisor's table", () => p.win.getComputedStyle(p.$('.cn-tr[data-key="BR"], .cn-bar[data-key="BR"]')).boxShadow !== "none");
    assert(!p.app.explore.mystate.isOpen, "the panel stayed open");
    p.win.localStorage.removeItem("bharatvarsh.mystate");
    return p;
  },
  async "small touches: a year on each figure of the top bar, the growth of a city, the place of the day"() {
    const p = await open("?lang=en"), slot = () => p.$("#welcome [data-today]");
    assert([...p.win.document.querySelectorAll("#yields .yv")].every((e) => /\b20\d\d/.test(e.innerText)), "a figure of the top bar has no year");
    await until("the growth", () => p.app.data.cities.some((c) => c.grown > 0));
    p.app.selectCity(p.app.data.cities.find((c) => c.name === "Kolkata").id);
    await until("the growth on the card", () => /6\.5% from 2001 to 2011/.test(p.text("#city-panel .growth")));
    p.$("#btn-explore").click();
    const row = await until("the place in the menu", () => /: ./.test(p.$('#explore-pop [data-go="today"]').title) && p.$('#explore-pop [data-go="today"]'));
    row.click();
    p.$("#welcome").hidden = false; // as on a first visit
    await until("the place on the welcome card", () => !slot().disabled && slot().querySelector("span").textContent.length > 20);
    return p;
  },
  async "India in the world: a table, every country on one measure, and the way in from the top bar"() {
    const p = await open("?lang=en", "#world=all");
    await until("the table", () => p.win.document.querySelectorAll(".iw-panel [data-measure]").length === 10);
    p.$('.iw-panel [data-measure="life"]').click();
    const row = await until("India in the list", () => p.$(".iw-row.on")), box = p.$(".iw-panel .ms-body").getBoundingClientRect(), r = row.getBoundingClientRect();
    assert(/India/.test(row.innerText) && r.top >= box.top && r.bottom <= box.bottom, "India is not in sight");
    await until("the address", () => /world=life/.test(p.win.location.hash));
    p.$(".iw-panel [data-close]").click();
    p.$('[data-report="gold"]').click();
    p.$("#yield-report [data-world]").click();
    await until("the GDP of every country", () => /United States[\s\S]*China/.test(p.$(".iw-panel .ms-list")?.innerText));
    return p;
  },
  async "Age pyramid: India, a state, a district, and the button on its card"() {
    const p = await open("?lang=en", "#ages=KL");
    await until("Keralam's pyramid", () => p.win.document.querySelectorAll(".ap-chart g").length === 17 && /Half of the people of Keral/.test(p.text(".ap-say")));
    p.$(".ap-chart g").dispatchEvent(new p.win.MouseEvent("click", { bubbles: true }));
    assert(/India \d/.test(p.text(".ap-read")), "a bar does not say its figures");
    const box = p.$('[data-ap="district"]');
    box.value = box.options[1].value;
    box.dispatchEvent(new p.win.Event("change"));
    await until("the district's address", () => p.win.location.hash.includes(`ages=${box.value}`));
    p.$(".ap-panel [data-close]").click();
    p.app.selectState(0);
    (await until("the button on the card", () => p.$('#city-panel [data-more="ages"]'))).click();
    await until("the state of the card", () => p.$('[data-ap="state"]').value === p.app.w.raw.states[0].abbr && !p.$(".ap-panel").hidden);
    return p;
  },
  async "the map paints itself again after its pixels are lost"() {
    const p = await open("", "#at=1500,1500,2");
    const small = p.app.minimap.canvas, colours = () => {
      const d = small.getContext("2d").getImageData(0, 0, small.width, small.height).data, seen = new Set();
      for (let i = 0; i < d.length; i += 40) seen.add(`${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`);
      return seen.size;
    };
    await until("the small map", () => colours() > 5);
    for (const c of [small, p.app.minimap.base]) c.getContext("2d").clearRect(0, 0, c.width, c.height);
    assert(colours() === 1, "the small map was not wiped");
    small.dispatchEvent(new p.win.Event("contextrestored"));
    await until("the small map again", () => colours() > 5);
    return p;
  },
  async "a broken place in a link does not lose the map"() {
    const p = await open("", "#at=1e99,-1e99,900"), { cam, w } = p.app;
    assert([cam.x, cam.y, cam.scale].every(Number.isFinite) && cam.x >= 0 && cam.x <= w.raw.width && cam.y >= 0 && cam.y <= w.raw.height, `the view is ${cam.x}, ${cam.y}, ${cam.scale}`);
    return p;
  },
  async "a link with an unknown lens or city says so"() {
    const p = await open("?lang=en", "#lens=nosuchlens&city=99-1");
    await until("the message", () => /nosuchlens.*99-1/.test(p.text("#toast")));
    return p;
  },
  async "a story from a link has the keyboard in its card"() {
    const p = await open("?lang=en", "#story=ganga.2");
    await until("the focus on Next", () => p.win.document.activeElement?.closest(".guide [data-go='1']"));
    return p;
  },
  async "a story is followed from its first page to its question"() {
    const p = await open("?lang=en");
    p.app.explore.stories.open("rock");
    await until("the first page", () => /Bhimbetka/.test(p.text(".story")) && p.$(".story [data-play]"));
    p.$('.story [data-step="5"]').click();
    await until("the last step", () => /6 \/ 6/.test(p.text(".story")));
    p.app.hash.flush?.();
    assert(/story=rock\.6/.test(p.win.location.hash), `the address is ${p.win.location.hash}`);
    p.$('.story [data-go="1"]').click();
    [...p.win.document.querySelectorAll(".story [data-answer]")].find((b) => /one rock/.test(b.innerText)).click();
    await until("the answer", () => /Right\./.test(p.text(".story")));
    p.$(".story [data-close]").click();
    assert(!p.app.explore.stories.isOpen && !p.app.ui.mapToggles().some((t) => t.on), "the map is not as it was");
    return p;
  },
  async "a life from a link opens at its stop, and the slider moves through the years"() {
    const p = await open("?lang=en", "#story=life-gandhi.3");
    await until("the slider", () => p.$('.story input[type="range"]') && /Source/.test(p.text(".story")));
    const s = p.$('.story input[type="range"]');
    s.value = s.max;
    s.dispatchEvent(new p.win.Event("input", { bubbles: true }));
    s.dispatchEvent(new p.win.Event("change", { bubbles: true }));
    await until("the last stop", () => /1948/.test(p.text(".story")));
    p.$(".story [data-close]").click();
    assert(!p.app.explore.stories.isOpen, "the story is still open");
    return p;
  },
  async "a raindrop runs to the river, and the boat takes it to the sea"() {
    const p = await open("?lang=en", "#rain=1780.4,1753.0"), { sail, rain } = p.app.explore;
    await until("the drop", () => /falls here/.test(p.text(".sail")) && /Narmada/.test(p.text(".sail")) && /Arabian Sea/.test(p.text(".sail")));
    sail.close();
    rain.open();
    await until("the places to begin with", () => p.$('.rain [data-spot="7"]') && p.app.state.onClick);
    rain.close();
    assert(!p.app.state.onClick && !p.app.ui.mapToggles().some((t) => t.on), "the map is not as it was");
    return p;
  },
  async "the tour of the site notices what is tried, and gives the map back"() {
    const p = await open("?lang=en");
    p.app.setLens(p.app.lensById.get("rainfall"));
    p.app.explore.tour.open();
    const next = () => p.$('.tour [data-go="1"]').click();
    next(); next(); next();
    await until("the ring", () => /Colour the map/.test(p.text(".tour")) && !p.$(".tour-ring").hidden);
    p.app.setLens(p.app.lensById.get("literacy"));
    await until("its praise", () => p.$(".tour-ask.good") && p.$(".tour-ring").hidden);
    next(); next();
    p.$(".tour .gd-nav [data-close]").click();
    assert(p.app.state.lens?.id === "rainfall" && p.$(".tour").hidden, "the lens of before is not back");
    return p;
  },
  async "a wrong answer in the quiz names both places and the way"() {
    const p = await open("?lang=en");
    p.app.explore.quiz.open();
    p.$('.quiz [data-kind="minerals"]').click();
    await until("a question", () => p.$(".quiz [data-skip]"));
    const g = p.app.w.grid, leh = p.app.w.raw.counties.findIndex((c) => /Leh/.test(c.name)), cell = p.app.w.raw.county.indexOf(leh);
    p.app.state.onClick({ cell });
    assert(/That was .+ km from there, to the .+(mine|coalfield|field): .+, .+/i.test(p.text(".quiz").replace(/\n/g, " ")), `it says: ${p.text(".quiz")} (${g.cx(cell)})`);
    return p;
  },
  async "the quiz keeps the address and gives back what was open"() {
    const link = "#lens=literacy&lens2=mpi_poor&split=0.40", p = await open("?lang=en", link), quiz = p.app.explore.quiz;
    await until("the two lenses", () => p.app.explore.split.isOpen && p.app.state.split === 0.4);
    await quiz.open("name_states");
    assert(p.app.state.clean && p.win.document.querySelectorAll(".quiz [data-opt]").length === 4, "no question with four names");
    p.app.hash.flush();
    assert(!/clean/.test(p.win.location.hash) && /lens2=mpi_poor/.test(p.win.location.hash), `the address became ${p.win.location.hash}`);
    p.$(".quiz [data-opt]").click();
    assert(/Did you know/.test(p.text(".quiz")), "no fact after the answer");
    quiz.close();
    await until("the two lenses again", () => p.app.explore.split.isOpen && !p.app.state.clean && p.app.state.lens?.id === "literacy" && p.app.state.split === 0.4);
    return p;
  },
  async "two measures in one map: nine colours with their districts, and the way back"() {
    const p = await open("?lang=en", "#two=literacy,sex_ratio"), on = () => p.app.explore.two.isOpen && p.app.state.lens?.pair;
    await until("the square", () => on() && p.win.document.querySelectorAll(".two-cell").length === 9);
    p.$('.two-cell[data-k="2"]').click();
    assert(p.app.state.band && /High literacy, fewer women: \d+ districts/.test(p.text(".two-only")), `it says: ${p.text(".two-only")}`);
    await p.app.explore.quiz.open();
    assert(!on(), "the quiz still has the colours");
    p.app.explore.quiz.close();
    await until("the two again", on);
    p.app.setLens("rainfall");
    assert(!p.app.explore.two.isOpen && !p.$(".two"), "another lens did not end it");
    p.app.hash.flush();
    assert(!/two=/.test(p.win.location.hash), `the address is ${p.win.location.hash}`);
    await p.app.explore.two.open("mpi_poor", "banking");
    p.$(".two [data-close]").click();
    assert(p.app.state.lens?.id === "rainfall", "the lens of before is not back");
    return p;
  },
  async "where would suit you: a slider moves the match and the ten, and Back closes it"() {
    const p = await open("?lang=en", "#lens=rainfall"), first = () => p.text(".suit-top li button");
    await p.app.explore.suit.open();
    await until("the ten", () => p.win.document.querySelectorAll(".suit-top li button").length === 10 && /4 of 4 figures/.test(first()));
    await until("the address", () => /suit=summer3/.test(p.win.location.hash));
    const before = first(), sea = p.$('.suit input[data-id="sea"]');
    p.win.history.replaceState({ mark: 1 }, ""); // history.length is counted a moment late, and for all frames together
    sea.value = 3;
    sea.dispatchEvent(new p.win.Event("input", { bubbles: true }));
    await until("another ten", () => first() !== before && /sea3/.test(decodeURIComponent(p.win.location.hash)));
    assert(p.$('.suit input[data-id="sea"]') === sea, "the slider was drawn anew under the finger");
    assert(p.win.history.state?.mark === 1, "a slider made a history entry");
    p.$(".suit [data-clear]").click();
    assert(/Move a slider/.test(p.text(".suit-top")) && p.app.state.lens.values.every((v) => v == null), "nothing asked for still has a match");
    p.win.history.back();
    await until("the lens of before", () => !p.$(".suit") && p.app.state.lens?.id === "rainfall");
    return p;
  },
  async "hear the languages: a press on a place shows its words, a language without recordings says so, and the map comes back"() {
    const p = await open("?lang=en", "#hear=telugu.TS"), h = p.app.explore.hear, press = (abbr) => { const c = p.app.w.raw.counties.findIndex((d) => d.state === `IN-${abbr}`); p.app.state.onClick({ cell: p.app.w.raw.county.indexOf(c) }); };
    await until("Telugu", () => h.now?.lang === "telugu" && /nīḷḷu/.test(p.text(".lv-card")) && /Telangana/.test(p.text(".lv-card")));
    assert(!h.now.playing && p.app.state.lens?.id === "language", "a link made a sound, or the lens is not on");
    press("TN");
    await until("Tamil and its address", () => h.now.lang === "tamil" && /hear=tamil\.TN/.test(p.win.location.hash));
    press("MZ");
    assert(!h.now.lang && /Nobody has given a free recording/.test(p.text(".lv-card")), `the card says: ${p.text(".lv-card")}`);
    p.$(".lv [data-close]").click();
    p.app.hash.flush();
    assert(!h.isOpen && !p.app.state.onClick && !/hear=/.test(p.win.location.hash), "the map of before is not back");
    return p;
  },
  async "your city in 2050: a place, its twin and the range; a press on the map moves it, and Back closes it"() {
    const p = await open("?lang=en", "#lens=rainfall"), says = () => p.text(".fut-twin");
    await p.app.explore.future.open();
    await until("Delhi and its twin", () => p.$(".fut") && /^Delhi around 2050 will feel like Agra today/.test(says()) && /88 to 153/.test(p.text(".fut table")));
    await until("the address", () => /future=hot/.test(p.win.location.hash));
    p.win.history.replaceState({ mark: 1 }, "");
    p.$('.fut [data-measure="rain"]').click();
    assert(p.$('.fut [data-time="past"]').disabled && p.app.state.lens.format === "signed", "the rain is not a change");
    p.$('.fut [data-way="fall"]').click();
    const churu = p.app.w.raw.counties.findIndex((c) => c.name === "Churu"), cell = p.app.w.raw.county.indexOf(churu);
    p.app.emit("mapclick", { cell: 0, city: p.app.data.cities.find((c) => c.name === "Jodhpur") });
    assert(/^Jodhpur/.test(says()) && !p.app.mode, `a city was pressed: ${says()}`);
    p.app.emit("mapclick", { cell, city: null });
    assert(/^Churu/.test(says()) && /Churu district, Rajasthan/.test(p.text(".fut select")) && p.win.history.state?.mark === 1, `a press on the map: ${says()}`);
    p.win.history.back();
    await until("the lens of before", () => !p.$(".fut") && p.app.state.lens?.id === "rainfall");
    return p;
  },
  async "cities growing: India by year, a city's picture, and Escape and Back lead back"() {
    const p = await open("?lang=en", "#lens=rainfall"), says = (s) => p.text(`${s} .bu-says`);
    await p.app.explore.grow.open();
    await until("its address", () => /growing=india/.test(p.win.location.hash));
    p.$('.bu [data-step="3"]').click();
    assert(/^1990 India: 16,7\d\d km²/.test(says(".bu")) && p.app.state.lens.id === "growing-1990", `a year was pressed: ${says(".bu")}`);
    const city = p.app.data.cities.find((c) => c.name === "Jodhpur"), pixel = () => [...p.$(".bu-city canvas").getContext("2d").getImageData(200, 200, 1, 1).data];
    p.app.emit("mapclick", { cell: city.cell, city });
    await until("Jodhpur's picture", () => p.text(".bu-city h2") === "Jodhpur" && !p.text(".bu-wait") && pixel()[3] === 255);
    await until("its address", () => /growing=\d\d-\d+/.test(p.win.location.hash));
    p.$('.bu-city [data-step="0"]').click();
    assert(/19 km² under buildings in 1975/.test(says(".bu-city")), `1975: ${says(".bu-city")}`);
    p.$(".bu-city").dispatchEvent(new p.win.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    assert(!p.$(".bu-city") && p.$(".bu") && p.app.explore.grow.isOpen, "Escape does not lead back to India");
    p.win.history.back();
    await until("the map of before", () => !p.$(".bu") && p.app.state.lens?.id === "rainfall" && !p.app.explore.grow.isOpen);
    return p;
  },
  async "people since 1901: a census, the districts pressed and the bars on the card"() {
    const p = await open("?lang=en", "#lens=rainfall"), now = () => p.text(".ppl-now");
    p.win.location.hash = "people=1951,RJ";
    await until("Rajasthan in 1951", () => /1951\s+1\.6 cr people/.test(now()) && p.app.state.lens.id === "people-1951");
    const at = (name) => p.app.w.raw.county.indexOf(p.app.w.raw.counties.findIndex((c) => c.name === name));
    p.app.emit("mapclick", { cell: at("Jodhpur"), city: null });
    await until("Jodhpur", () => /6\.7 lakh people/.test(now()));
    p.$('.ppl [data-go="1"]').click();
    assert(/^1961/.test(now()) && p.app.state.lens.id === "people-1961", `the next census: ${now()}`);
    p.$(".ppl [data-close]").click();
    assert(!p.$(".ppl"), "it did not close");
    p.app.selectState(p.app.w.raw.states.findIndex((s) => s.abbr === "RJ"));
    await until("the bars on the card", () => { unfold(p); p.$("[data-since]").scrollIntoView(); return /6\.7 times as many/.test(p.text("[data-since]")); });
    return p;
  },
  async "cyclones year by year: they play, a year and a storm have links, and the map comes back"() {
    const p = await open("?lang=en", "#cyclones=2019"), c = p.app.explore.cyclones, list = () => p.win.document.querySelectorAll(".cyc [data-storm]");
    await until("the eight storms of 2019", () => list().length === 8 && /8 cyclones: Bay of Bengal 3, Arabian Sea 5/.test(p.text(".cy-count")));
    [...list()].find((b) => /Fani/.test(b.innerText)).click();
    assert(c.now.alone === "2019116N02090" && /215 km\/h/.test(p.text(".cyc")) && /Odisha/.test(p.text(".cyc")), `the card says: ${p.text(".cyc")}`);
    await until("its address", () => /cyclones=2019116N02090/.test(p.win.location.hash));
    await c.open();
    p.$('.cyc [data-speed="5"]').click();
    if (!c.now.playing) p.$(".cyc [data-play]").click();
    await until("the next year", () => c.now.year > 1990);
    p.$(".cyc [data-close]").click();
    p.app.hash.flush();
    assert(!c.isOpen && p.app.state.showResources && !/cyclones=/.test(p.win.location.hash), "the map of before is not back");
    return p;
  },
  async "the cricket grounds: a card from the address, with its switch on"() {
    const p = await open("?lang=en", "#site=cricket:Q2035004");
    await until("the card of Eden Gardens", () => /Eden Gardens/.test(p.text("#site-card")) && /1934/.test(p.text("#site-card")));
    assert(p.app.ui.mapToggles().find((t) => t.id === "cricket").on, "the switch is off");
    return p;
  },
  async "India through the ages: an era, its sites, the next one, and the map comes back"() {
    const p = await open("?lang=en", "#era=mauryas"), e = p.app.explore.eras;
    await until("the Mauryas", () => e.now === "mauryas" && /Pataliputra/.test(p.text(".eras")) && /approximate/.test(p.text(".eras")));
    assert(p.win.document.querySelectorAll('.era-strip button').length === 16, "the strip has not sixteen eras");
    p.$(".eras [data-site]").click();
    await until("the card of Sanchi", () => p.app.siteCard.isOpen && /Sanchi/.test(p.text("#site-card")));
    p.$('.eras [data-go="1"]').click();
    await until("the next era and its address", () => e.now === "kushans" && /era=kushans/.test(p.win.location.hash) && !p.app.siteCard.isOpen);
    p.$(".eras [data-close]").click();
    p.app.hash.flush();
    assert(!e.isOpen && !p.app.state.lessonNames && p.app.state.showResources && !/era=/.test(p.win.location.hash), "the map of before is not back");
    return p;
  },
  async "things that move: the menu, the trains by the clock, one train alone, and the map comes back"() {
    const p = await open("?lang=en", "#trains=08:30"), m = p.app.explore.moving, tr = m.trains;
    await until("the trains of 08:30", () => tr.now && p.text(".trn .mv-clock") === "08:30" && /^2,\d{3} trains on the way$/.test(p.text(".trn .mv-sum")));
    assert(/timetable of 2016, not where/.test(p.text(".trn")), "it does not say that it is the timetable");
    p.$(".trn [data-play]").click();
    await until("the clock to run", () => tr.now.minute > 511);
    const find = p.$(".trn [data-find]");
    find.value = "12301"; find.dispatchEvent(new p.win.Event("input", { bubbles: true }));
    p.$('.trn [data-train="12301"]').click();
    assert(tr.now.alone === "12301" && /Howrah/.test(p.text(".trn")) && /Kanpur/.test(p.text(".mv-halts")), `the card says: ${p.text(".trn")}`);
    await until("its address", () => /trains=12301/.test(p.win.location.hash));
    p.$(".trn [data-menu]").click();
    assert(!tr.isOpen && p.app.state.showResources && p.win.document.querySelectorAll(".mv-thing").length === 6, "the menu, or the map of before, is not back");
    p.$('[data-thing="cyclones"]').click();
    assert(p.app.explore.cyclones.isOpen && !m.isOpen, "the menu does not give way to the cyclones");
    p.app.explore.cyclones.close();
    return p;
  },
  async "from Gondwana to the Himalaya: over a lesson, step by step, on to the 3D view, and Back to the lesson"() {
    const p = await open("?lang=en", "#study=physical.2"), t = () => p.text(".gw-t");
    (await until("the button of the lesson", () => p.$(".study [data-drift]"))).click();
    await until("the step of the lesson", () => /India meets Asia/.test(t()) && /3° south/.test(p.text(".gw-lat")));
    p.$('.gw [data-go="-1"]').click();
    await until("the Deccan", () => /Lava builds/.test(t()) && /24° south/.test(p.text(".gw-lat")) && /drift=66/.test(p.win.location.hash));
    assert(/estimate/i.test(p.text(".gw-words")), "it does not say that it is an estimate");
    p.win.history.back();
    await until("the lesson", () => !p.$(".gw") && /study=physical\.2/.test(p.win.location.hash) && /Himalaya/.test(p.text(".study h2")));
    await p.app.explore.drift.open(0);
    await until("today", () => /still moving/.test(t()));
    p.$(".gw [data-3d]").click();
    await until("the 3D view", () => !p.$(".gw") && p.app.india3d.isOpen);
    return p;
  },
  async "the mystery district: a miss opens a clue, the answer its card, and the address does not tell"() {
    const p = await open("?lang=en", "#mystery=today"), names = p.app.w.raw.counties;
    await until("the game", () => p.$("#my-input"));
    const { cellsOfAll, districtOf } = await import(new URL("ext/explore/mysteryModel.js", p.$('script[type="module"][src$="main.js"]').src));
    const day = new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10), k = districtOf(p.app.w, day), cells = cellsOfAll(p.app.w);
    const guess = (d) => { p.app.state.onClick({ cell: cells[d][0] }); p.$(".my-form [type=submit]").click(); };
    guess(cells.findIndex((c, d) => d !== k && c.length > 3));
    assert(/km/.test(p.text(".my-rows")) && /Clue 1/.test(p.text(".my-clues")), `after a miss: ${p.text(".mystery")}`);
    guess(k);
    assert(p.text(".mystery").includes(names[k].name) && /Share/.test(p.text(".mystery")), `at the end: ${p.text(".mystery")}`);
    await until("the card", () => p.text("#city-panel h2").toLowerCase() === names[k].name.toLowerCase());
    p.app.hash.flush();
    assert(p.win.location.hash === "#mystery=today", `the address became ${p.win.location.hash}`);
    p.win.localStorage.removeItem("bharatvarsh.mystery");
    return p;
  },
  async "the games: a card is played, a topic is not named, and closing gives the map back"() {
    const p = await open("?lang=en", "#lens=literacy&game=cards"), press = (s) => p.$(s).click();
    await until("the decks", () => p.$('.games [data-deck="states"]'));
    press('[data-deck="states"]');
    await until("my card", () => p.$("[data-measure]"));
    press("[data-measure]");
    assert(/You take|The computer takes|Equal/.test(p.text(".games h2")), `after a card: ${p.text(".games h2")}`);
    await p.app.explore.games.open("topic");
    await until("a topic", () => p.app.state.lens?.name === "A hidden topic");
    assert(!/lens=|clean=/.test(p.win.location.hash), `the address tells: ${p.win.location.hash}`);
    press('[data-opt="0"]');
    assert(/Right|Not quite/.test(p.text(".games h2")), "no answer");
    await p.app.explore.games.open("trip");
    for (let k = 0; k < 7; k++) press(".games [data-city]");
    assert(/shortest/.test(p.text(".games h2")), `the trip: ${p.text(".games h2")}`);
    p.app.explore.games.close();
    await until("the map as it was", () => !p.app.state.clean && !p.app.state.quiet && !/game=/.test(p.win.location.hash));
    p.win.localStorage.removeItem("bharatvarsh.games");
    return p;
  },
  async "Back closes the 3D view of a peak and leaves its card"() {
    const p = await open("?lang=en");
    await p.app.openSite("peaks", "Q1141272", { fly: true });
    const button = await until("the 3D button", () => [...p.win.document.querySelectorAll("#site-card button")].find((b) => /3D/.test(b.innerText)));
    button.click();
    await until("the view's own entry", () => p.$(".peak3d") && p.win.history.state?.panel);
    p.win.history.back();
    await until("the view gone", () => !p.$(".peak3d"));
    assert(p.app.siteCard.isOpen, "the card closed with it");
    return p;
  },
  async "Back from a 3D view opened while the map still flies to the peak leaves the card"() {
    const p = await open("?lang=en");
    await p.app.openSite("peaks", "Q1141272"); // without a flight, so that the button is there at once
    const button = await until("the 3D button", () => [...p.win.document.querySelectorAll("#site-card button")].find((b) => /3D/.test(b.innerText)));
    p.app.siteCard.close();
    await until("the address without the card", () => !/site=/.test(p.win.location.hash));
    await p.app.openSite("peaks", "Q1141272", { fly: true });
    assert(!/site=/.test(p.win.location.hash), "the address was written before the flight");
    [...p.win.document.querySelectorAll("#site-card button")].find((b) => b.innerText === button.innerText).click();
    await until("the view's own entry", () => p.$(".peak3d") && p.win.history.state?.panel);
    await wait(2500); // the map arrives, and its address is written
    const there = p.win.location.hash;
    p.win.history.back();
    await until("the view gone", () => !p.$(".peak3d"));
    await wait(200);
    assert(p.app.siteCard.isOpen, "the card closed with it");
    assert(p.win.location.hash === there, `the map moved: ${there} to ${p.win.location.hash}`);
    return p;
  },
  async "a steel plant opens its card, from its number in the list"() {
    const p = await open(), items = (await p.app.loadData("resources")).items;
    const k = items.findIndex((r) => (r.type ?? r[0]) === "steel");
    assert(k >= 0, "no steel plant in the data");
    await p.app.openSite("resources", String(k));
    await until("the card", () => /steel plant/i.test(p.text("#site-card")));
    return p;
  },
  async "Commerce shows the roads and railways without a click"() {
    const p = await open();
    p.app.setMode("advisor", { id: "commerce" });
    const sec = () => [...p.win.document.querySelectorAll(".cn-sec")].find((s) => /Roads and railways/i.test(s.querySelector("h3")?.textContent));
    await until("the section with its counts", () => /hex links/.test(sec()?.innerText));
    return p;
  },
  async "a file that fails says so in plain words, and Retry gets it"() {
    const p = await open(), real = p.win.fetch;
    let asked = 0;
    p.win.fetch = (u, ...a) => (/floods\.json/.test(String(u?.url || u)) && ++asked < 3 ? Promise.resolve(new p.win.Response("", { status: 500 })) : real.call(p.win, u, ...a));
    const got = p.app.loadData("floods");
    await until("the message", () => /Could not load the flood figures/.test(p.text("#toast")));
    assert(!/json/.test(p.text("#toast")), "a file name in the message");
    for (let i = 0; i < 3 && !p.$("#toast").hidden; i++) { p.$("#toast .btn").click(); await wait(300); }
    assert(await got, "Retry did not load the file");
    return p;
  },
  async "weather that fails can be asked for again"() {
    const p = await open(), real = p.win.fetch;
    let asked = 0;
    p.win.fetch = (u, ...a) => (/open-meteo/.test(String(u?.url || u)) ? (asked++, Promise.reject(new p.win.TypeError("offline"))) : real.call(p.win, u, ...a));
    try { p.win.localStorage.removeItem("bharatvarsh.live.cache"); } catch { /* storage blocked */ }
    p.app.selectCity("27-501300000");
    const again = () => p.$("[data-live-retry]");
    await until("the Retry button", again);
    const before = asked;
    again().click();
    await until("a new request", () => asked > before);
    return p;
  },
  async "Compare shows the figures of a place that was just picked"() {
    const p = await open(), x = p.app.explore;
    x.compare.open();
    await until("the figures", () => p.$(".cmp-body td"));
    const box = p.$('.cmp-panel input[data-k="0"]');
    box.focus();
    box.value = "Pune";
    box.dispatchEvent(new p.win.Event("input", { bubbles: true }));
    box.dispatchEvent(new p.win.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await until("Pune in the box", () => /^Pune/.test(p.$('.cmp-panel input[data-k="0"]').value) && !p.$(".cmp-typing"));
    assert(p.win.getComputedStyle(p.$(".cmp-body")).opacity === "1", "the figures are faded");
    p.$(".cmp-panel [data-add]").click();
    assert(p.win.document.querySelectorAll(".cmp-panel input[data-k]").length === 3, "no box for a third place");
    return p;
  },
  async "a comparison link with an unknown place says so"() {
    const p = await open("", "#compare=s:XX,s:KL");
    await until("the message", () => /does not know/.test(p.text(".cmp-lost")));
    assert(!p.$(".cmp-body td"), "figures of places nobody asked for");
    return p;
  },
  async "Back closes the Almanac, and the map stays"() {
    const p = await open(), at = () => p.win.history.state?.panel;
    p.$("#btn-pedia").click();
    await until("the Almanac on an entry of its own", () => p.app.pedia.isOpen && at() === 1);
    p.win.history.back();
    await until("the Almanac closed", () => !p.app.pedia.isOpen && at() !== 1);
    return p;
  },
  async "India in 3D opens from its button, and Back closes it"() {
    const p = await open(), at = () => p.win.location.hash;
    p.$(".i3-on-map").click();
    await until("the model or a word about WebGL", () => p.app.india3d.view?.ready || p.$("#india3d .i3-wait.stay"));
    await until("its address", () => /view3d=land/.test(at()));
    if (p.app.india3d.view.ready) {
      p.$('#india3d [data-mode="figures"]').click();
      await until("the figures", () => /view3d=figures\.density/.test(at()) && /2011/.test(p.text("#india3d [data-about]")));
    }
    p.win.history.back();
    await until("the map again", () => !p.app.india3d.isOpen && !p.$("#india3d") && !p.$("#map").inert);
    return p;
  },
  async "Pick your class: the chapters of the school books open lenses, lessons and the maps that run by themselves"() {
    const p = await open("?lang=en", "#study=all"), at = () => p.win.location.hash, has = (t) => [...p.win.document.querySelectorAll(".study .st-chip")].find((b) => b.innerText.trim() === t);
    (await until("the classes", () => p.$('.study [data-class="10"]'))).click();
    await until("the class", () => /study=class10/.test(at()) && /Contemporary India II/.test(p.text(".study")));
    has("Cotton").click();
    await until("the lens", () => p.app.state.lens?.id === "crop_cotton" && has("Cotton").getAttribute("aria-pressed") === "true");
    has("Dams").click();
    await until("the dams", () => !p.app.state.lens && p.app.ui.mapToggles().find((t) => t.id === "dams").on);
    has("Lesson: Soils and farming").click();
    (await until("the way back", () => p.$('.study [data-page="class"]'))).click();
    p.$(".study [data-run]").click();
    await until("the maps run", () => /running=class10/.test(at()) && /Class 10/i.test(p.text(".ki-say")));
    p.$(".ki-panel [data-do=stop]").click();
    await until("the map as it was", () => !/running|study/.test(at()) && !p.app.state.lens);
    return p;
  },
  async "Study: a step from a link shows its lens, the questions follow, and closing gives the map back"() {
    const p = await open("", "#study=climate.4"), at = () => p.win.location.hash;
    await until("the step", () => /Rain shadow/.test(p.text(".study h2")) && p.app.state.lens?.id === "rainfall");
    p.$('.study [data-page="chapter"]').click();
    p.$(".study [data-check]").click();
    await until("a question", () => /study=climate\.check/.test(at()) && p.win.document.querySelectorAll(".study [data-answer]").length === 4);
    p.$('.study [data-answer="0"]').click();
    await until("the right answer", () => p.$(".study .right"));
    p.app.explore.study.close();
    await until("the map as it was", () => !p.$(".study:not([hidden])") && !p.app.state.lens && !/study/.test(at()));
    return p;
  },
  async "true size: a state over a country, dragged, swapped, and closed by Back"() {
    const p = await open("", "#size=RJ-DEU");
    await until("the sentence", () => /Rajasthan is about as large as Germany/.test(p.text(".ts-says")));
    const cv = p.$(".ts canvas"), lit = () => { const d = cv.getContext("2d").getImageData(0, cv.height >> 1, cv.width, 1).data; let x = 0; while (x < cv.width && d[x * 4] < 90) x++; return x; };
    await until("the drawing", () => cv.width > 300 && lit() < cv.width);
    const before = lit();
    for (let i = 0; i < 9; i++) cv.dispatchEvent(new p.win.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    assert(lit() > before, "the state did not move");
    p.$(".ts [data-swap]").click();
    await until("the address", () => /size=DEU-RJ/.test(p.win.location.hash));
    p.win.history.back();
    await until("the map again", () => !p.$("#true-size"));
    return p;
  },
  async "My India: a mark on a card colours its state, is kept, and can be taken off"() {
    const KEY = "bharatvarsh.been", had = localStorage.getItem(KEY);
    localStorage.removeItem(KEY);
    try {
      const p = await open("", "#site=heritage:Q456817");
      await until("the button on the card", () => p.$("#site-card .mi-been button"));
      p.$("#site-card .mi-been button").click();
      assert(/Q456817/.test(localStorage.getItem(KEY)), "the mark is not kept");
      await p.app.explore.mine.open();
      await until("the counts", () => /1 \/ 36/.test(p.text('.mine [data-set="states"]')) && /1 \/ 45/.test(p.text('.mine [data-set="heritage"]')));
      await until("an address that holds the page, not the marks", () => /mine=1/.test(p.win.location.hash) && !/Q456817/.test(p.win.location.hash));
      p.$(".mine [data-off]").click();
      assert(localStorage.getItem(KEY) == null, "the mark is still there");
      p.app.explore.mine.close();
      return p;
    } finally { had == null ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, had); }
  },
  async "on a phone a lens with many categories leaves the map in sight"() {
    const p = await open("", "#lens=language", 375);
    await until("the legend", () => p.$("#legend .lg-cat"));
    assert(p.$("#legend").offsetHeight < 170, `the legend is ${p.$("#legend").offsetHeight} px high`);
    return p;
  },
  async "the legend names India's figure and opens the lens as a table, which Back closes"() {
    const p = await open("", "#lens=literacy");
    await until("India in the legend", () => /India 73%/.test(p.text("#legend")) && /Aizawl/.test(p.text("#legend")) && p.$(".lg-avg"));
    p.$(".lg-table").click();
    await until("every district", () => p.win.document.querySelectorAll(".lt-panel tbody tr").length > 700);
    const q = p.$(".lt-panel [data-q]");
    q.value = "Kottayam";
    q.dispatchEvent(new p.win.Event("input", { bubbles: true }));
    assert(p.win.document.querySelectorAll(".lt-panel tbody tr").length === 1, "the search did not find one district");
    await until("its address", () => /list=1/.test(p.win.location.hash));
    p.$(".lt-panel tbody button").click();
    await until("its card, with a title and a rank", () => /Rubber district/.test(p.text("#city-panel")) && /best rank/.test(p.text("#city-panel")));
    return p;
  },
  async "links to the Explorer's table and to a lens's table each open their own"() {
    const t = await open("", "#advisor=explorer&table=cities%7Cpop%7C%7C%7Cjaipur");
    await until("the cities found", () => t.app.hash && /jaipur/i.test(t.win.location.hash) && [...t.win.document.querySelectorAll("input")].some((i) => i.value === "jaipur"));
    t.close();
    const p = await open("?lang=hi", "#lens=literacy&list=1");
    await until("the lens's table", () => p.win.document.querySelectorAll(".lt-panel tbody tr").length > 700);
    return p;
  },
  async "the Explore menu has each part once, under a heading, and folds on a phone"() {
    const p = await open();
    p.$("#btn-explore").click();
    const at = (q, s) => [...q.win.document.querySelectorAll(`#explore-pop ${s}`)], ids = at(p, "[data-go]").map((b) => b.dataset.go);
    assert(new Set(ids).size === ids.length, "a part is there twice");
    const moving = [...p.win.document.querySelectorAll("[data-thing]")].map((b) => b.dataset.thing), parts = Object.keys(p.app.explore).filter((k) => p.app.explore[k]?.open);
    const lost = parts.filter((id) => !ids.includes(id) && !moving.includes(id));
    assert(!lost.length, `in neither menu: ${lost}`);
    assert(at(p, "[data-go]").every((b) => b.offsetParent) && p.$("#explore-pop").scrollHeight <= p.$("#explore-pop").clientHeight + 1, "the menu does not fit a 1200 × 800 window");
    p.close();
    const q = await open("?lang=hi", "", 390);
    q.$("#btn-explore").click();
    const open1 = () => at(q, "[data-go]").filter((b) => b.offsetParent).map((b) => b.dataset.go);
    assert(`${open1()}` === "citymaps,stories,3d,games,compare,ask", `unfolded: ${open1()}`);
    assert(q.$("#explore-pop").scrollHeight <= q.$("#explore-pop").clientHeight + 1, "the first view does not fit a phone of 390 × 800");
    at(q, "[data-fold]")[0].click();
    assert(open1().includes("tour") && open1().length > 7, `after a press: ${open1()}`);
    q.$('#explore-pop [data-go="games"]').click();
    await until("the games", () => q.app.explore.games.isOpen && q.$("#explore-pop").hidden);
    return q;
  },
  async "the star starts again: every panel shuts, and the map is the whole of India"() {
    const p = await open("?lang=en", "#lens=rainfall&state=IN-RJ");
    await until("the card", () => p.$("body.panel-open"));
    p.app.explore.moving.trains.open();
    await until("the trains", () => p.app.explore.moving.trains.isOpen);
    p.$("#btn-home").click();
    await until("the plain map", () => !p.app.explore.moving.trains.isOpen && !p.$("body.panel-open") && p.app.state.lens == null);
    await until("its address", () => { p.app.hash.flush(); return !/lens=|state=|trains/.test(p.win.location.hash); });
    return p;
  },
  async "one panel at a time: the newest is in front and the older one is shut"() {
    const p = await open("?lang=en"), pop = (id) => { p.$("#btn-explore").click(); p.$(`#explore-pop [data-go="${id}"]`).click(); };
    p.app.setMode("advisor", { id: "energy" });
    await until("the advisor", () => p.$(".cn-body"));
    p.app.explore.moving.trains.open();
    await until("the trains alone", () => p.app.explore.moving.trains.isOpen && !p.$(".cn-body"));
    pop("compare");
    await until("the comparison", () => p.app.explore.compare.isOpen);
    p.app.selectCity(p.app.data.cities.find((c) => c.name === "Kolkata").id);
    await until("the city alone", () => !p.app.explore.compare.isOpen && /Kolkata/i.test(p.text("#city-panel h2")));
    return p;
  },
  async "on a phone a place opens over the city's card, and its button goes back"() {
    const p = await open("?lang=en", "", 390), seen = (s) => p.$(s) && p.win.getComputedStyle(p.$(s)).visibility !== "hidden" && p.$(s).getBoundingClientRect().height > 40;
    p.app.selectCity(p.app.data.cities.find((c) => c.name === "Pune").id);
    await until("the city", () => p.$("body.panel-open") && /pune/i.test(p.text("#city-panel h2")));
    await p.app.openSite("dams", "Q69091", { fly: true });
    await until("the place in front", () => seen("#site-card") && !seen("#city-panel") && /Back to Pune/.test(p.text(".sc-back")));
    p.$(".sc-back").click();
    await until("the city again", () => !p.app.siteCard.isOpen && seen("#city-panel") && /pune/i.test(p.text("#city-panel h2")));
    return p;
  },
  async "the top bar shows three figures, More shows the rest, and a phone has them in Explore"() {
    const p = await open("?lang=en"), shown = () => [...p.win.document.querySelectorAll("#yields .yv")].filter((b) => b.offsetParent).length;
    assert(shown() === 3, `figures at first: ${shown()}`);
    p.$("#btn-figures").click();
    assert(shown() === 7 && p.$("#btn-figures").getAttribute("aria-expanded") === "true", `figures after More: ${shown()}`);
    p.$("#btn-figures").click();
    p.close();
    const q = await open("?lang=en", "", 390);
    assert(!q.$("#yields").offsetParent, "the figures are on a phone at once");
    q.$("#btn-explore").click();
    q.$('#explore-pop [data-go="figures"]').click();
    await until("a report", () => !q.$("#yield-report").hidden && q.$("#yields").offsetParent);
    return q;
  },
  async "left running, the map changes by itself and waits for a visitor"() {
    const p = await open("", "#running=1");
    await until("the first scene", () => /Rainfall/.test(p.text(".ki-say")) && p.app.state.lens?.id === "rainfall");
    p.$(".ki-panel [data-do=next]").click();
    await until("a district", () => /stands out/.test(p.text(".ki-say")) && p.app.state.highlight);
    p.$("#map").dispatchEvent(new p.win.PointerEvent("pointerdown", { bubbles: true }));
    await until("the pause", () => /Look around/.test(p.text(".ki-note")));
    p.$(".ki-panel [data-do=stop]").click();
    await until("the end", () => p.$(".ki-panel").hidden && !p.app.state.highlight && !/running/.test(p.win.location.hash));
    return p;
  },
  async "the Explorer answers a ready-made question in words"() {
    const p = await open("", "#advisor=explorer");
    await until("the questions", () => p.$("[data-ask=school]"));
    p.$("[data-ask=school]").click();
    await until("the answer", () => /strong link/.test(p.text(".cn-answer")) && /not prove a cause/.test(p.text(".cn-rel")));
    return p;
  },
  async "the page opens in Hindi, on a phone"() {
    const p = await open("?lang=hi", "#lens=rainfall", 375);
    await until("the legend in Hindi", () => /वर्षा/.test(p.text("#legend")));
    assert(p.win.document.documentElement.scrollWidth <= 375, "the page is wider than the phone");
    return p;
  },
};

const only = new URLSearchParams(location.search).get("only");
const chosen = Object.entries(TESTS).filter(([name]) => !only || name.includes(only));
const run = async ([name, fn]) => {
  try {
    const p = await fn();
    const errors = p.errors;
    p.close();
    return { name, ok: !errors.length, why: errors.join("; ") };
  } catch (err) {
    return { name, ok: false, why: err.message };
  }
};
// Frames share one focus, so a card opened in one frame takes it from the search box or the story in another: those tests run first, alone.
// They share one history too: "Back" in one frame may undo the newest step of another.
const alone = ([name]) => name.startsWith("search") || name.includes("keyboard") || name.includes("Back");
const results = [];
for (const t of chosen.filter(alone)) results.push(await run(t));
const rest = chosen.filter((t) => !alone(t)); // four pages at a time
for (let i = 0; i < rest.length; i += 4) results.push(...await Promise.all(rest.slice(i, i + 4).map(run)));
const out = document.getElementById("out");
out.textContent = JSON.stringify(results, null, 1);
out.dataset.done = "1";
if (new URLSearchParams(location.search).has("report")) await fetch("/dev/report", { method: "POST", body: out.textContent }); // tests/test_browser.py listens
