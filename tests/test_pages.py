"""The plain pages (pipeline/pages): one for every place, in two languages, with a year and a source beside each figure and no dead link."""

import json
import posixpath
import re
import shutil
import subprocess
import unittest
import xml.etree.ElementTree as ET
from html.parser import HTMLParser

from pipeline.core.paths import ROOT, WEB_DATA
from pipeline.pages import NO_FIGURES, SITE, Site, slug
from pipeline.pages.figures import grouped
from pipeline.pages.words import hindi

VOID = {"meta", "link", "br", "image", "path", "circle"}


class Reader(HTMLParser):
    """What a test asks of a page: its links, ids and text, and whether every tag is closed."""

    def __init__(self, html):
        super().__init__()
        self.links, self.ids, self.open, self.faults, self.tags = [], [], [], [], []
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        self.tags.append(tag)
        self.links += [a[k] for k in ("href",) if k in a]
        self.ids += [a["id"]] if "id" in a else []
        if tag not in VOID:
            self.open.append(tag)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.open.pop()

    def handle_endtag(self, tag):
        if not self.open or self.open.pop() != tag:
            self.faults.append(tag)


class Pages(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.site = Site()
        cls.pages = {p: cls.site.page(p) for p in cls.site.paths()}
        cls.html = {p: t for p, t in cls.pages.items() if p.endswith(".html")}

    def test_every_place_has_a_page_in_both_languages(self):
        known = [d for d in self.site.districts if not d["name"].endswith(NO_FIGURES)]
        self.assertEqual(len(self.site.districts) - len(known), 2)
        places = 1 + len(self.site.states) + len(known) + len(self.site.cities)
        self.assertEqual(len(self.html), 2 * places)

    def test_links_lead_somewhere_and_tags_are_closed(self):
        files = set(self.pages) | {"DATA-LICENCES.txt"}
        for path, html in self.html.items():
            r = Reader(html)
            self.assertEqual((r.faults, r.open), ([], []), path)
            self.assertEqual(len(set(r.ids)), len(r.ids), path)
            for href in r.links:
                if href.startswith("#"):
                    self.assertIn(href[1:], r.ids, path)
                elif not href.startswith(("https://", "http://", "data:")):
                    target = posixpath.normpath(posixpath.join(posixpath.dirname(path), href.split("?")[0]))
                    self.assertTrue(target in files or target == "." and "?lang=" in href, f"{path}: {href}")

    def test_no_page_runs_a_script_or_shows_a_missing_figure_as_a_word(self):
        for path, html in self.html.items():
            self.assertNotIn("<script", html, path)
            self.assertNotRegex(html, r">(≈ )?(None|nan|null)\b", path)

    def test_every_figure_has_a_year_and_a_source(self):
        for path in ("places/rajasthan/barmer.html", "places/hi/keralam/idukki.html", "places/bihar.html", "places/gujarat/cities/surat.html"):
            rows = re.findall(r'<tr><th scope="row">([^<]+)<small>(.*?)</small></th>', self.html[path])
            self.assertGreater(len(rows), 15, path)
            for label, rest in rows:
                self.assertRegex(rest, r'^\d{4}.* <a href="#s\d+"', f"{path}: {label}")

    def test_the_figures_are_those_of_the_data(self):
        counties = json.loads((WEB_DATA / "counties.json").read_text())
        survey = json.loads((WEB_DATA / "nfhs6.json").read_text())
        k = next(i for i, r in enumerate(counties["rows"]) if r[counties["columns"].index("name")] == "Barmer")
        people = counties["rows"][k][counties["columns"].index("population")]
        stunting = survey["rows"][k][survey["columns"].index("stunting")]
        for lang in ("", "hi/"):
            html = self.html[f"places/{lang}rajasthan/barmer.html"]
            self.assertIn(f"<td>{grouped(people)}<small>", html)
            self.assertIn(f"<td>{stunting * 100:.1f}%<small>", html)
        self.assertEqual(grouped(12345678), "1,23,45,678")
        self.assertEqual(grouped(999), "999")

    def test_a_state_without_a_survey_has_no_figure_of_an_older_one(self):
        self.assertNotIn("stunting", self.html["places/manipur.html"].lower().split("<main>")[1].split("<h2>sources")[0])

    def test_hindi_pages_are_in_hindi(self):
        """Every word of the data that a Hindi page prints without marking it as English has its Hindi."""
        for d in self.site.known:
            for key in ("top_crops", "top_languages", "mother_tongue"):
                for part in (d[key] or "").split("; "):
                    word = re.sub(r" (<1|\d+)%$", "", part)
                    self.assertTrue(not word or hindi(word), f"{d['name']}: {word}")
        for o in [*self.site.states, *self.site.known, *self.site.cities]:
            self.assertTrue(o.get("hi") or hindi(o["name"]), o["name"])
        self.assertEqual([v for v in self.site.industries.values() if not hindi(v)], [])

    def test_the_maps_show_indias_official_boundary(self):
        """India's ground is drawn from every outer line of outlines.json, which `check` compares with the official boundary."""
        india = self.pages["places/map/india.svg"]
        ET.fromstring(india)
        outer = [n for n, (a, b, _) in enumerate(self.site.maps.lines) if a < 0 or b < 0]
        self.assertEqual(re.search(r'class="s"[^>]* d="([^"]*)"', india)[1].count("M"), sum(1 for n in outer if self._drawn(n)))
        for path, html in self.html.items():
            self.assertRegex(html, r'<image href="[./]*map/india\.svg"' if path.count("/") == 1 else r'<image href="[./]*map/[a-z-]+\.svg"', path)

    def _drawn(self, n):
        _, tol, unit = self.site.maps.scale(None)
        return len({(round(x / unit), round(y / unit)) for x, y in self.site.maps.thin(n, tol)}) > 1

    def test_search_engines_are_told_of_every_page(self):
        urls = re.findall(r"<loc>(.*?)</loc>", self.pages["sitemap.xml"])
        ET.fromstring(self.pages["sitemap.xml"].split("\n", 1)[1])
        self.assertEqual({u.removeprefix(SITE) for u in urls} - {""}, set(self.html))
        for path, html in self.html.items():
            self.assertIn(f'<link rel="canonical" href="{SITE}{path}">', html)
        self.assertEqual(len({re.search(r"<title>(.*?)</title>", t)[1] for t in self.html.values()}), len(self.html))

    def test_an_address_that_is_no_page_is_none(self):
        for path in ("places/atlantis.html", "places/map/atlantis.svg", "places/../index.html"):
            self.assertIsNone(self.site.page(path))

    @unittest.skipUnless(shutil.which("node"), "needs Node")
    def test_the_app_links_to_the_same_addresses(self):
        names = [[kind, s, n] for kind, s, n in [("state", o["name"], "") for o in self.site.states]
                 + [("district", d["in"]["name"], d["name"]) for d in self.site.known] + [("city", c["in"]["name"], c["name"]) for c in self.site.cities]]
        code = f"import {{ pageOf }} from {json.dumps((ROOT / 'web/js/app/placePage.js').as_uri())}; let s = ''; for await (const c of process.stdin) s += c; console.log(JSON.stringify(JSON.parse(s).map((a) => pageOf(...a))));"
        out = subprocess.run(["node", "--input-type=module", "-e", code], input=json.dumps(names), capture_output=True, text=True, check=True).stdout
        self.assertEqual(set(json.loads(out)) - set(self.html), set())
        self.assertEqual(slug("Leh(Ladakh)"), "leh-ladakh")


if __name__ == "__main__":
    unittest.main()
