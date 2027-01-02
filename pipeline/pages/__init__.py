"""The plain pages: one light page for each state, district and city, in English and in Hindi (https://github.com/danisherrorOrg/Bharatvarsh/issues/38).

They are made from web/data when the site is packaged (pipeline/package.py) and when the preview server is asked for one, so they are not in the
repository and always have the figures of the map. No script runs on them: they are for slow phones, screen readers, printing and search engines.

    places/index.html                     every state and union territory
    places/rajasthan.html                 a state: its figures, districts and cities
    places/rajasthan/barmer.html          a district
    places/rajasthan/cities/jodhpur.html  a city
    places/hi/…                           the same in Hindi
    places/map/…                          the ground of the small maps
    sitemap.xml, robots.txt               for search engines

web/js/app/placePage.js makes the same addresses for the links on the map's cards."""

from __future__ import annotations

import json
import math
import posixpath
import re
from collections import defaultdict
from html import escape
from pathlib import Path

from ..core.paths import WEB_DATA
from .figures import NOTES, Table, city_tables, district_tables, grouped, pct, state_tables
from .maps import Maps
from .words import ALSO, hindi

SITE = "https://bharatvarsh-seven.vercel.app/"  # as in web/index.html and web/js/app/share.js
REPO = "https://github.com/danisherrorOrg/Bharatvarsh"
LANGS = ("en", "hi")
CSS = (Path(__file__).parent / "style.css").read_text(encoding="utf-8")
ICON = ("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Ccircle cx='32' cy='32' r='31' fill='%232a4d8f'/%3E%3Cpath fill='%23f8f0d8' "
        "d='M32 14l4.9 11.3 12.2 1.1-9.3 8.1 2.8 12-10.6-6.4-10.6 6.4 2.8-12-9.3-8.1 12.2-1.1z'/%3E%3C/svg%3E")
NO_FIGURES = " (no district data)"  # two districts that the census could not count: on the map, without a page

# search.json's kinds on a page: [English, Hindi, {kind: (English, Hindi)}]
HERE = [
    ("Monuments and places of worship", "स्मारक और पूजा स्थल", {
        "world_heritage": ("World Heritage Site", "विश्व धरोहर स्थल"), "fort": ("fort", "क़िला"), "palace": ("palace", "महल"), "tomb": ("tomb", "मक़बरा"), "monument": ("monument", "स्मारक"),
        "temple": ("temple", "मंदिर"), "mosque": ("mosque", "मस्जिद"), "dargah": ("dargah", "दरगाह"), "gurdwara": ("gurdwara", "गुरुद्वारा"), "church": ("church", "गिरजाघर"), "jain": ("Jain site", "जैन स्थल"),
        "buddhist": ("Buddhist site", "बौद्ध स्थल"), "synagogue": ("synagogue", "यहूदी उपासनागृह"), "ashram": ("ashram", "आश्रम"), "shared": ("site of several faiths", "कई धर्मों का स्थल"), "place": ("sacred place", "पवित्र स्थान")}),
    ("Water", "पानी", {"ramsar": ("Ramsar wetland", "रामसर आर्द्रभूमि"), "lagoon": ("lagoon", "लैगून"), "lake": ("lake", "झील"), "reservoir": ("reservoir", "जलाशय"), "dam": ("dam", "बांध"),
                         "waterfall": ("waterfall", "झरना")}),
    ("Mountains", "पहाड़", {"peak": ("peak", "चोटी"), "pass": ("pass", "दर्रा")}),
    ("Wildlife and parks", "वन्यजीव और उद्यान", {
        "tiger_reserve": ("tiger reserve", "बाघ अभयारण्य"), "national_park": ("national park", "राष्ट्रीय उद्यान"), "biosphere_reserve": ("biosphere reserve", "जैवमंडल क्षेत्र"),
        "wildlife_sanctuary": ("wildlife sanctuary", "वन्यजीव अभयारण्य"), "zoo": ("zoo", "चिड़ियाघर"), "safari": ("safari park", "सफ़ारी पार्क"), "botanical_garden": ("botanical garden", "वनस्पति उद्यान")}),
    ("Mines, power and industry", "खदानें, बिजली और उद्योग", {
        "r:nuclear": ("nuclear power plant", "परमाणु बिजलीघर"), "r:uranium": ("uranium mine", "यूरेनियम खदान"), "r:gold": ("gold mine", "सोने की खदान"), "r:copper": ("copper mine", "तांबे की खदान"),
        "r:lead_zinc": ("lead and zinc mine", "सीसा और जस्ता खदान"), "r:chromite": ("chromite mine", "क्रोमाइट खदान"), "r:bauxite": ("bauxite mine", "बॉक्साइट खदान"),
        "r:manganese": ("manganese mine", "मैंगनीज़ खदान"), "r:iron": ("iron ore mine", "लौह अयस्क खदान"), "r:hydro": ("hydroelectric plant", "पनबिजलीघर"), "r:coal_mine": ("coalfield", "कोयला क्षेत्र"),
        "r:coal_plant": ("coal power plant", "कोयला बिजलीघर"), "r:gas_plant": ("gas power plant", "गैस बिजलीघर"), "r:oil": ("oil field", "तेल क्षेत्र"), "r:gas": ("gas field", "गैस क्षेत्र"),
        "r:refinery": ("oil refinery", "तेलशोधक कारख़ाना"), "r:steel": ("steel plant", "इस्पात कारख़ाना"), "r:car": ("car plant", "कार कारख़ाना"), "r:cement": ("cement works", "सीमेंट कारख़ाना"),
        "r:textile": ("textile centre", "कपड़ा केंद्र"), "r:wind": ("wind farms", "पवन ऊर्जा फ़ार्म"), "r:solar": ("solar farms", "सौर ऊर्जा फ़ार्म")}),
    ("Ports and airports", "बंदरगाह और हवाई अड्डे", {"airport": ("airport", "हवाई अड्डा"), "major_port": ("major port", "बड़ा बंदरगाह"), "small_port": ("port", "बंदरगाह"),
                                                "fishing_harbour": ("fishing harbour", "मछली बंदरगाह")}),
    ("Towns", "क़स्बे", {"town": ("town", "क़स्बा")}),
]
DH_2026 = ("The projection for 2026 only carries on the fast growth of 1981 to 2011, so read it with care.",
           "2026 का अनुमान बस 1981 से 2011 की तेज़ वृद्धि को आगे बढ़ाता है, इसलिए इसे सावधानी से पढ़ें।")  # web/js/ui/facts.js projectionNote
MOST = 8  # names in a list of these
ROLE = {"capital": ("capital", "राजधानी"), "summer": ("summer capital", "ग्रीष्मकालीन राजधानी"), "winter": ("winter capital", "शीतकालीन राजधानी"), "joint": ("joint capital", "संयुक्त राजधानी"),
        "legislature": ("seat of the legislature", "विधानमंडल का स्थान")}


def slug(name: str) -> str:
    """ "Leh(Ladakh)" → "leh-ladakh". The same rule is in web/js/app/placePage.js."""
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def esc(s) -> str:
    return escape(str(s), quote=True)


def rows_of(file: dict) -> list[dict]:
    return [dict(zip(file["columns"], r)) for r in file["rows"]]


def ordinal(n: int) -> str:
    return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


class Site:
    """Everything the pages need, read once; page(path) makes one of them."""

    def __init__(self, data: Path = WEB_DATA):
        load = lambda name: json.loads((data / f"{name}.json").read_text(encoding="utf-8"))
        world, nation, newer, more, survey, near = (load(n) for n in ("world", "nation", "newer", "more_lenses", "nfhs6", "nearest"))
        counties = load("counties")
        # A district's figures from all the files that have some; the newest survey's take the place of the older one's.
        self.districts = [{} for _ in world["counties"]]
        self.source_of: dict[str, str] = {}
        for file in (counties, newer, more, near, survey):
            self.source_of.update({f["key"]: f["source"] for f in file["fields"]})
            for d, r in zip(self.districts, rows_of(file), strict=True):
                d.update(r)
        self.names_2011 = counties["census_2011_names"]
        self.states = load("states")
        by_state = {lens["id"]: lens["states"] for lens in newer["lenses"] + more["lenses"] if "states" in lens}
        self.india = {**nation["nation"], **survey["nation"], **newer["nation"]}
        blank = dict.fromkeys(survey["nation"])  # a state that was not surveyed has no figure, not the older one
        for i, s in enumerate(self.states):
            s |= blank | survey["states"].get(s["abbr"], {}) | {k: v.get(s["abbr"]) for k, v in by_state.items()}
            s["i"], s["slug"] = i, slug(s["name"])
        self.industries = nation["industries"]
        self.cities = load("cities")
        grown = load("city_growth")["people"]
        names = load("names_hi")
        self.hi_places = names["places"]
        index = {s["abbr"]: s for s in self.states}
        self.hi_names: dict[str, str] = {}
        for k, d in enumerate(self.districts):
            d["k"], d["in"], d["hi"] = k, index[d["state"]], names["districts"][k]
            d["slug"] = f"{d['in']['slug']}/{slug(d['name'])}"
            if d["hi"]:
                self.hi_names[d["name"]] = d["hi"]
        for c in self.cities:
            c["in"], c["people_2001"] = index[c["states"][0]], grown.get(c["id"])
            c["slug"] = f"{c['in']['slug']}/cities/{slug(c['name'])}"
            c["hi"] = hindi(c["name"]) or names["cities"].get(c["id"])
            home = world["county"][c["cell"]]
            c["district"] = self.districts[home] if home >= 0 and not self.districts[home]["name"].endswith(NO_FIGURES) else None
            if c["hi"]:
                self.hi_names[c["name"]] = c["hi"]
        self.sources = {s["id"]: s for s in load("sources")}
        self.maps = Maps(load("outlines"), [d["in"]["i"] for d in self.districts])
        self.here = defaultdict(list)
        search = load("search")
        col = {c: i for i, c in enumerate(search["columns"])}
        for r in search["rows"]:
            r = r + [None] * (len(col) - len(r))
            if r[col["district"]] is not None:
                self.here[r[col["district"]]].append((r[col["kind"]], r[col["id"]], r[col["name"]], r[col["size"]] or 0))
        self.known = [d for d in self.districts if not d["name"].endswith(NO_FIGURES)]
        # address without places/ and .html → what makes it
        self.pages = {"index": (self._index, None)}
        for kind, make, places in (("state", self._state, self.states), ("district", self._district, self.known), ("city", self._city, self.cities)):
            for p in places:
                if p["slug"] in self.pages:
                    raise ValueError(f"two pages at places/{p['slug']}.html: a {kind} has the address of another place")
                self.pages[p["slug"]] = (make, p)
        self.grounds = {"india": None} | {s["slug"]: s["i"] for s in self.states}

    # ---- files

    def paths(self) -> list[str]:
        pages = [address(p, lang) for lang in LANGS for p in self.pages]
        return [*pages, *(f"places/map/{g}.svg" for g in self.grounds), "sitemap.xml", "robots.txt"]

    def page(self, path: str) -> str | None:
        """The text of the file at `path`, or None when there is none."""
        if path == "robots.txt":
            return f"User-agent: *\nAllow: /\n\nSitemap: {SITE}sitemap.xml\n"
        if path == "sitemap.xml":
            urls = "".join(f"<url><loc>{SITE}{u}</loc></url>\n" for u in ["", *(address(p, lang) for p in self.pages for lang in LANGS)])
            return f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}</urlset>\n'
        ground = re.fullmatch(r"places/map/(.+)\.svg", path)
        if ground:
            return self.maps.ground(self.grounds[ground[1]]) if ground[1] in self.grounds else None
        m = re.fullmatch(r"places/(hi/)?(.+)\.html", path)
        if not m or m[2] not in self.pages:
            return None
        make, place = self.pages[m[2]]
        return make(Page(self, m[2], "hi" if m[1] else "en"), place)

    # ---- the four kinds of page

    def _index(self, p: Page, _) -> str:
        t = p.t
        rows = sorted(self.states, key=p.name)
        body = [f"<p>{t('Plain pages with the figures of every state, district and city of the map: the year and the source of each, no moving parts, quick on a slow phone.', 'नक्शे के हर राज्य, ज़िले और शहर के आंकड़ों के सादे पन्ने: हर आंकड़े का साल और स्रोत, कुछ भी हिलता-डुलता नहीं, धीमे फ़ोन पर भी तेज़।')}</p>",
                p.maps([(None, t("India, with its official boundary", "भारत, अपनी आधिकारिक सीमा के साथ"), {})]), p.to_map(""),
                f"<h2>{t('States and union territories', 'राज्य और केंद्र शासित प्रदेश')}</h2>",
                p.list_table([t("State", "राज्य"), t("People, 2011", "लोग, 2011"), t("Literacy, 2011", "साक्षरता, 2011"), t("Districts", "ज़िले")],
                             [(p.link(s["slug"], p.name(s)), grouped(s["population"]), pct(s["literacy"], p.lang), sum(d["in"] is s for d in self.known)) for s in rows]
                             + [(t("India", "भारत"), grouped(self.india["population"]), pct(self.india["literacy"], p.lang), len(self.known))])]
        p.refs.use("census2011_pca")
        return p.html(t("Every place of India in plain pages", "भारत की हर जगह, सादे पन्नों में"),
                      t("States, districts and cities of India: population, literacy and other figures", "भारत के राज्य, ज़िले और शहर: जनसंख्या, साक्षरता और दूसरे आंकड़े"),
                      t("Population, literacy, homes, health, work and languages of every state, district and city of India, each figure with its year and source.",
                        "भारत के हर राज्य, ज़िले और शहर की जनसंख्या, साक्षरता, घर, स्वास्थ्य, काम और भाषाएं, हर आंकड़ा साल और स्रोत के साथ।"), body, [])

    def _state(self, p: Page, s: dict) -> str:
        t, name = p.t, p.name(s)
        mine = sorted((d for d in self.known if d["in"] is s), key=p.name)
        cities = [c for c in self.cities if c["in"] is s]
        known = {**s, "density": density_of(mine)}
        india = {**self.india, "density": density_of(self.known)}
        ut = s["type"] == "ut"
        first = t(f"{name} is a {'union territory' if ut else 'state'} of India. The census of 2011 counted {grouped(s['population'])} people there"
                  f"{f', in the area of its {len(mine)} districts of today' if len(mine) > 1 else ''}. {pct(s['literacy'], 'en')} of those aged 7 and over could read and write, and {pct(s['urban_share'], 'en')} lived in towns.",
                  f"{name} भारत का एक {'केंद्र शासित प्रदेश' if ut else 'राज्य'} है। 2011 की जनगणना में यहां {grouped(s['population'])} लोग गिने गए"
                  f"{f', आज के {len(mine)} ज़िलों के इलाक़े में' if len(mine) > 1 else ''}। 7 साल और उससे बड़े लोगों में {pct(s['literacy'], 'en')} पढ़-लिख सकते थे, और {pct(s['urban_share'], 'en')} लोग शहरों में रहते थे।")
        by_id = {c["id"]: c for c in self.cities}
        caps = []
        for c in s["capitals"]:
            role, city = t(*ROLE[c["role"]]), by_id.get(c["city"])
            caps.append(f"{role if caps else role[0].upper() + role[1:]}: {p.link(city['slug'], p.name(city)) if city else p.foreign(c['name'])}")
        body = [f"<p>{first}</p>", p.also(s), "<p>" + "; ".join(caps) + "</p>",
                p.maps([(None, t(f"India, with {name} marked", f"भारत के नक्शे पर {name}"), {"mark_state": s["i"]}), (s["slug"], t(f"{name} and its districts", f"{name} और इसके ज़िले"), {})]),
                p.to_map(f"state={s['abbr']}"), *p.tables(state_tables(known, india, p.lang))]
        if s["abbr"] in ("TS", "AP"):
            body.append(aside(t('The number of people is the official one for the borders of today. The districts here still have in Telangana the sub-districts (mandals) that went to Andhra Pradesh in 2014, with 1,90,304 people.', 'लोगों की संख्या आज की सीमाओं की सरकारी संख्या है। यहां के ज़िलों में वे मंडल अब भी तेलंगाना में हैं जो 2014 में आंध्र प्रदेश को मिले, 1,90,304 लोगों के साथ।')))
        if s["abbr"] == "DH":
            body.append(aside(t(*DH_2026)))
        body += [f"<h2>{t('Districts', 'ज़िले')}</h2>", p.list_table([t("District", "ज़िला"), t("People, 2011", "लोग, 2011"), t("Literacy, 2011", "साक्षरता, 2011")],
                 [(p.link(d["slug"], p.name(d)), ("≈ " if d["people_match"] == "estimate" else "") + grouped(d["population"]), pct(d["literacy"], p.lang)) for d in mine])]
        for d in self.districts:
            if d["in"] is s and d["name"].endswith(NO_FIGURES):
                plain = p.word(d["name"].removesuffix(NO_FIGURES))
                body.append(aside(t(f'{esc(plain)} is on the map, but the Census of India could not count there, so it has no page.', f'{esc(plain)} नक्शे पर है, पर भारत की जनगणना वहां गिनती नहीं कर सकी, इसलिए उसका पन्ना नहीं है।')))
        if cities:
            body += [f"<h2>{t('Cities of one lakh people or more', 'एक लाख या ज़्यादा लोगों के शहर')}</h2>",
                     p.list_table([t("City", "शहर"), t("People, 2011", "लोग, 2011")], [(p.link(c["slug"], p.name(c)), grouped(c["population"])) for c in cities])]
        return p.html(name, t(f"{name}: population, districts, literacy and other figures", f"{name}: जनसंख्या, ज़िले, साक्षरता और दूसरे आंकड़े"), plain_text(first), body, [])

    def _district(self, p: Page, d: dict) -> str:
        t, name, s = p.t, p.name(d), d["in"]
        state = p.name(s)
        peers = [x for x in self.known if x["in"] is s]
        about = d["people_match"] == "estimate"
        full = t(name if re.search(r"\bdistrict$", name, re.I) else f"{name} district", f"{name} ज़िला")
        per = grouped(d["density"]) if d["density"] >= 1 else f"{d['density']:.1f}"
        ut = s["type"] == "ut"
        first = t(f"{full} is in {state}, a {'union territory' if ut else 'state'} of India. The census of 2011 counted {'about ' if about else ''}{grouped(d['population'])} people there, about {per} to a square kilometre. "
                  f"{pct(d['literacy'], 'en')} of those aged 7 and over could read and write, and {pct(d['urban'], 'en')} lived in towns.",
                  f"{full} भारत के {'केंद्र शासित प्रदेश' if ut else 'राज्य'} {state} में है। 2011 की जनगणना में यहां {'क़रीब ' if about else ''}{grouped(d['population'])} लोग गिने गए, यानी हर वर्ग किलोमीटर में क़रीब {per}। "
                  f"7 साल और उससे बड़े लोगों में {pct(d['literacy'], 'en')} पढ़-लिख सकते थे, और {pct(d['urban'], 'en')} लोग शहरों में रहते थे।")
        body = [f"<p>{first}</p>", p.also(d, self._old_name(d)),
                p.maps([(None, t(f"India, with {state} and {full} marked", f"भारत के नक्शे पर {state} और {full}"), {"mark_state": s["i"], "mark_district": d["k"]}),
                        (s["slug"], t(f"{state}, with {full} marked", f"{state} के नक्शे पर {full}"), {"mark_district": d["k"]})]),
                p.to_map(f"state={s['abbr']}&district={d['code']}"),
                *p.tables(district_tables(d, s, self.india, peers, self.known, self.source_of, p.place, p.lang), state, len(peers))]
        if s["abbr"] == "DH":
            body.append(aside(t(*DH_2026)))
        cities = [c for c in self.cities if c["district"] is d]
        if cities:
            body += [f"<h2>{t('Cities in this district', 'इस ज़िले के शहर')}</h2>", p.links(cities)]
        body += self._what_is_here(p, d)
        near = [self.districts[k] for k in self.maps.neighbours(d["k"]) if not self.districts[k]["name"].endswith(NO_FIGURES)]
        if near:
            body += [f"<h2>{t('Districts next to it', 'इससे लगे ज़िले')}</h2>", p.links(sorted(near, key=p.name), home=s)]
        return p.html(full, t(f"{full}, {state}: population, literacy and other figures", f"{full}, {state}: जनसंख्या, साक्षरता और दूसरे आंकड़े"), plain_text(first), body, [s])

    def _city(self, p: Page, c: dict) -> str:
        t, name, s, d = p.t, p.name(c), c["in"], c["district"]
        state = p.name(s)
        where = t("the city and its suburbs (the urban agglomeration)", "शहर और उसके उपनगरों (नगरीय समूह)") if c["kind"] == "ua" else t("the city", "शहर")
        first = t(f"{name} is a city in {state}, India. The census of 2011 counted {grouped(c['population'])} people in {where}. {pct(c['literacy'], 'en')} of those aged 7 and over could read and write.",
                  f"{name} भारत के {state} का एक शहर है। 2011 की जनगणना में {where} में {grouped(c['population'])} लोग गिने गए। 7 साल और उससे बड़े लोगों में {pct(c['literacy'], 'en')} पढ़-लिख सकते थे।")
        dot = (c["x"], c["y"])
        body = [f"<p>{first}</p>", p.also(c)]
        if d:
            body.append(f"<p>{t('District', 'ज़िला')}: {p.link(d['slug'], p.name(d))}</p>")
        body += [p.maps([(None, t(f"India, with {name} marked", f"भारत के नक्शे पर {name}"), {"mark_state": s["i"], "dot": dot}), (s["slug"], t(f"{state}, with {name} marked", f"{state} के नक्शे पर {name}"), {"dot": dot})]),
                 p.to_map(f"city={c['id']}"), *p.tables(city_tables(c, self.india, self.industries, p.word, p.lang))]
        towns = [x for x in c.get("towns") or []]
        if len(towns) > 1:
            some = ", ".join(p.place(x) if p.lang == "hi" and x in self.hi_names else p.foreign(x) for x in towns[:20])
            body += [f"<h2>{t('Towns counted in it', 'इसमें गिने गए क़स्बे')}</h2>", f"<p>{some}{t(f' and {len(towns) - 20} more', f' और {len(towns) - 20} और') if len(towns) > 20 else ''}</p>"]
        far = sorted((math.dist(dot, (x["x"], x["y"])), x["slug"], x) for x in self.cities if x is not c)[:6]
        body += [f"<h2>{t('Nearest cities', 'सबसे पास के शहर')}</h2>", "<ul>" + "".join(f"<li>{p.link(x['slug'], p.name(x))} <small>{max(1, round(km))} {t('km in a straight line', 'किमी सीधी रेखा में')}</small></li>" for km, _, x in far) + "</ul>"]
        return p.html(name, t(f"{name}, {state}: population, literacy and work", f"{name}, {state}: जनसंख्या, साक्षरता और काम"), plain_text(first), body, [s])

    def _old_name(self, d: dict) -> str | None:
        """What the census of 2011 called a district that it counted as it is today, when that is another name."""
        old = self.names_2011.get(d["census_2011"]) if d["method"] == "exact" else None
        return old if old and slug(old) != slug(d["name"]) else None

    def _what_is_here(self, p: Page, d: dict) -> list[str]:
        out = []
        for en, hi, kinds in HERE:
            seen, items = set(), []
            there = [x for x in self.here[d["k"]] if x[0] in kinds]
            for kind, pid, name, _ in sorted(there, key=lambda x: (x[0] != "world_heritage", list(kinds).index(x[0]) if kind_first(en) else 0, -x[3], x[2])):
                shown = self.hi_places.get(str(pid)) or hindi(name) if p.lang == "hi" else name
                if name.lower() not in seen:
                    seen.add(name.lower())
                    items.append(f"<li>{esc(shown) if shown else p.foreign(name)} <small>{p.t(*kinds[kind])}</small></li>" if kind != "town" else f"<li>{esc(shown) if shown else p.foreign(name)}</li>")
            if items:
                rest = len(items) - MOST
                out.append(f"<h3>{p.t(en, hi)}</h3><ul>{''.join(items[:MOST])}</ul>" + (aside(p.t(f"and {rest} more on the big map", f"और {rest} बड़े नक्शे पर")) if rest > 0 else ""))
        return [f"<h2>{p.t('What is here', 'यहां क्या है')}</h2>", *out] if out else []


def kind_first(group: str) -> bool:
    """Sizes of different kinds can't be compared (metres of a dam, hectares of a lake): these lists go kind by kind."""
    return group != "Monuments and places of worship"


def density_of(rows):
    return sum(r["population"] for r in rows) / sum(r["land_km2"] for r in rows)


def aside(text: str) -> str:
    return f'<p class="soft">{text}</p>'


def plain_text(html: str) -> str:
    return re.sub(r"<[^>]+>", "", html)


def address(page: str, lang: str) -> str:
    return f"places/{'hi/' if lang == 'hi' else ''}{page}.html"


def together(value: str) -> str:
    """A figure keeps its ≈ and its unit on one line; a list of names does not, nor "points", too wide for a phone."""
    return value.replace("≈ ", "≈\u00a0") if "%," in value or value.endswith((" points", " अंक")) else value.replace(" ", "\u00a0")


class Refs:
    """The sources a page uses, numbered as they come."""

    def __init__(self):
        self.order: list[str] = []

    def use(self, source: str) -> int:
        if source not in self.order:
            self.order.append(source)
        return self.order.index(source) + 1


class Page:
    """One page being written: its language, its links and the sources it has used."""

    def __init__(self, site: Site, page: str, lang: str):
        self.site, self.page, self.lang, self.refs = site, page, lang, Refs()
        self.here = posixpath.dirname(address(page, lang))

    def t(self, en: str, hi: str) -> str:
        return en if self.lang == "en" else hi

    def to(self, path: str) -> str:
        return posixpath.relpath(path, self.here)

    def foreign(self, name: str) -> str:
        """An English name: marked as such on a Hindi page, so that a screen reader reads it right."""
        return esc(name) if self.lang == "en" else f'<span lang="en">{esc(name)}</span>'

    def name(self, o: dict) -> str:
        """A state's, district's or city's name in the language of the page."""
        return esc(o["name"] if self.lang == "en" else o.get("hi") or hindi(o["name"]) or o["name"])

    def word(self, text: str) -> str:
        return (hindi(text) or text) if self.lang == "hi" else text

    def place(self, name: str) -> str:
        return (self.site.hi_names.get(name) or hindi(name) or name) if self.lang == "hi" else name

    def link(self, page: str, text: str) -> str:
        return f'<a href="{self.to(address(page, self.lang))}">{text}</a>'

    def links(self, places: list[dict], home: dict | None = None) -> str:
        """home: a place in another state than this one says which."""
        away = lambda o: f" <small>{self.name(o['in'])}</small>" if home and o["in"] is not home else ""
        return "<ul>" + "".join(f"<li>{self.link(o['slug'], self.name(o))}{away(o)}</li>" for o in places) + "</ul>"

    def also(self, o: dict, old: str | None = None) -> str:
        names = [n for n in (ALSO.get(o["name"]), old) if n]
        if len(names) == 2 and (slug(names[1]) in slug(names[0])):
            names.pop()
        if self.lang == "hi":
            names.insert(0, o["name"])
        return aside(f"{self.t('Also known or written as', 'अंग्रेज़ी में')}: {self.foreign(', '.join(names))}") if names else ""

    def to_map(self, hash_: str) -> str:
        return (f'<p><a class="go" href="{self.to("index.html").removesuffix("index.html")}?lang={self.lang}{"#" + esc(hash_) if hash_ else ""}">{self.t("Open on the big map", "बड़े नक्शे पर खोलें")}</a></p>')

    def maps(self, wanted) -> str:
        """wanted: [(a state's slug or None for India, what the map shows, marks)]"""
        self.boundaries = self.refs.use("india_boundaries")
        out = []
        for ground, label, marks in wanted:
            ground = ground or "india"
            drawn = self.site.maps.figure(self.site.grounds[ground], self.to(f"places/map/{ground}.svg"), label, **marks)
            out.append(f"<figure>{drawn}<figcaption>{label} {self.ref(self.boundaries)}</figcaption></figure>")
        return f'<div class="maps">{"".join(out)}</div>'

    def ref(self, n: int) -> str:
        return f'<a href="#s{n}" aria-label="{self.t("source", "स्रोत")} {n}">[{n}]</a>'

    def tables(self, tables: list[Table], state: str = "", of: int = 0) -> list[str]:
        """state: the name over the column of the state's figures; of: in how many districts."""
        t, out, notes = self.t, [], []
        for table in tables:
            with_state = any(r.state for r in table.rows)
            with_india = any(r.india for r in table.rows)
            head = [t("Figure", "आंकड़ा"), t("Here", "यहां"), *([state] if with_state else []), *([t("India", "भारत")] if with_india else [])]
            body = []
            for r in table.rows:
                place = f"<small>{t(f'{ordinal(r.rank[0])} of {r.rank[1]}', f'{r.rank[1]} में स्थान {r.rank[0]}')}</small>" if r.rank else ""
                cells = [f"{esc(together(r.value))}{place}"]
                for shown, v in ((with_state, r.state), (with_india, r.india)):
                    if shown:
                        cells.append(esc(together(v)) if v else f'<span aria-label="{t("no figure", "आंकड़ा नहीं")}">–</span>')
                notes += [n for n in r.notes if n not in notes]
                body.append([f"{esc(r.label)}<small>{r.year} {self.ref(self.refs.use(r.source))}</small>", *cells])
            out.append(f"<h2>{esc(table.title)}</h2>{self.list_table(head, body)}")
            if table.note:
                out.append(aside(table.note))
        if any(r.rank for table in tables for r in table.rows):
            out.append(aside(t(f'Under a figure: its place among the {of} districts of {state}, or those that have the figure. 1st is the highest number, which is not always the best.', f'आंकड़े के नीचे: {state} के {of} ज़िलों में, या जिनका आंकड़ा है उनमें, उसका स्थान। स्थान 1 यानी सबसे बड़ी संख्या, जो हमेशा सबसे अच्छी नहीं होती।')))
        if notes:
            out.append(aside(t("≈ marks an estimate.", "≈ का मतलब अनुमान है।")) + '<ul class="soft">' + "".join(f"<li>{t(*NOTES[n])}</li>" for n in notes) + "</ul>")
        return out

    def list_table(self, head, rows) -> str:
        top = "".join(f'<th scope="col">{h}</th>' for h in head)
        lines = "".join(f'<tr><th scope="row">{r[0]}</th>' + "".join(f"<td>{c}</td>" for c in r[1:]) + "</tr>" for r in rows)
        return f"<table><thead><tr>{top}</tr></thead><tbody>{lines}</tbody></table>"

    def html(self, title: str, tab: str, description: str, body: list[str], above: list[dict]) -> str:
        """above: the places this one is in, the largest first."""
        t, other = self.t, "hi" if self.lang == "en" else "en"
        crumbs = [self.link("index", t("All places", "सभी जगहें")) if self.page != "index" else "", *(self.link(o["slug"], self.name(o)) for o in above)]
        sources = []
        for n, sid in enumerate(self.refs.order, 1):
            s = self.site.sources[sid]
            name = esc(self.word(s["title"])) if self.lang == "en" or hindi(s["title"]) else self.foreign(s["title"])
            sources.append(f'<li id="s{n}"><a href="{esc(s["homepage"])}">{name}</a>, <small lang="en">{esc(s["publisher"])}</small></li>')
        links = "".join(f'<link rel="alternate" hreflang="{code}" href="{SITE}{address(self.page, lang)}">' for code, lang in (("en-IN", "en"), ("hi-IN", "hi"), ("x-default", "en")))
        nav = " › ".join(c for c in crumbs if c)
        nav = f'<nav aria-label="{t("Where this is", "यह कहां है")}">{nav}</nav>' if nav else ""
        text, listed = "\n".join(b for b in body if b), "".join(sources)
        return f"""<!doctype html>
<html lang="{self.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{tab}</title>
<meta name="description" content="{description}">
<link rel="canonical" href="{SITE}{address(self.page, self.lang)}">{links}
<meta property="og:title" content="{tab}"><meta property="og:description" content="{description}"><meta property="og:image" content="{SITE}og-image.png">
<link rel="icon" href="{ICON}">
<style>{CSS}</style>
</head>
<body>
<header><a href="{self.to('index.html').removesuffix('index.html')}?lang={self.lang}">{t('Bharatvarsh, the map of India', 'भारतवर्ष, भारत का नक्शा')}</a> <a href="{self.to(address(self.page, other))}" hreflang="{other}" lang="{other}">{'हिन्दी में पढ़ें' if other == 'hi' else 'Read in English'}</a></header>
{nav}
<main>
<h1>{title}</h1>
{text}
<h2>{t('Sources', 'स्रोत')}</h2>
<ol>{listed}</ol>
<p class="soft">{t("The newest census of India is that of 2011, so many figures are of that year.", "भारत की सबसे नई जनगणना 2011 की है, इसलिए कई आंकड़े उसी साल के हैं।")} <a href="{self.to('DATA-LICENCES.txt')}">{t('Licences of the data', 'आंकड़ों के लाइसेंस')}</a>. <a href="{REPO}/issues">{t('Tell us about a mistake', 'ग़लती बताएं')}</a>.</p>
</main>
</body>
</html>
"""


def write(site_dir: Path) -> int:
    """All the pages into the packaged site. → how many files"""
    site = Site()
    paths = site.paths()
    for path in paths:
        f = site_dir / path
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(site.page(path), encoding="utf-8")
    return len(paths)
