"""What a release must carry: a licence for every source, a source for every figure, a package that can be rebuilt."""

import contextlib
import io
import json
import re
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest import mock

from pipeline import package
from pipeline.core.paths import ROOT, WEB
from pipeline.sources import SOURCES

LICENCES = WEB / "DATA-LICENCES.txt"


def load(name):
    return json.loads((WEB / "data" / name).read_text())


def sections():
    """{section number: text} of the licence file."""
    parts = re.split(r"(?m)^(\d)\. (?=[A-Z])", LICENCES.read_text())
    return {int(n): text for n, text in zip(parts[1::2], parts[2::2])}


class Licences(unittest.TestCase):
    def test_strict_licences_are_in_their_own_sections(self):
        sec = sections()
        for n, title, ids in ((1, "OPEN DATABASE LICENCE (ODbL) 1.0", ("india_boundaries", "osm_highways")),
                              (2, "NON-COMMERCIAL USE ONLY: CC BY-NC 4.0", ("flood_severity",)),
                              (4, "CREATIVE COMMONS ATTRIBUTION-SHAREALIKE 4.0", ("unesco_whc", "nirf", "coal_directory"))):
            self.assertTrue(sec[n].startswith(title), n)
            for sid in ids:
                self.assertIn(f"[{sid}]", sec[n])
        self.assertNotIn("[flood_severity]", "".join(t for n, t in sec.items() if n != 2))

    def test_every_file_with_district_codes_is_offered_under_the_odbl(self):
        code = load("counties.json")["rows"][0][0]
        prefix = code[:8]  # every geoBoundaries ADM2 id of this release starts so
        derived = {p.name for p in (WEB / "data").glob("*.json") if f'"{prefix}' in p.read_text()}
        self.assertIn("world.json", derived)
        self.assertEqual({f for f in derived if f not in sections()[1]}, set())

    def test_flood_figures_are_in_one_file(self):
        self.assertIn("floods.json", sections()[2])
        doc = load("floods.json")
        self.assertIn("CC BY-NC 4.0", doc["license"])
        self.assertEqual((doc["field"]["source"], doc["lens"]["source"]), ("flood_severity", "flood_severity"))
        others = {p.name for p in (WEB / "data").glob("*.json") if '"flood_severity"' in p.read_text()}
        self.assertEqual(others, {"floods.json", "sources.json"})  # sources.json only names the source

    def test_the_app_links_to_the_licences_and_credits_the_flood_lens(self):
        for f in ("js/app/help.js", "js/ui/pedia.js"):
            self.assertIn('href="DATA-LICENCES.txt"', (WEB / f).read_text(), f)
        share = (WEB / "js/app/share.js").read_text()
        self.assertRegex(share, r'floods: "[^"]*IIT Delhi \(CC BY-NC 4\.0\)')
        self.assertIn("LENS_CREDIT[lens.id]", share)

    def test_a_shared_picture_credits_the_source_of_its_lens(self):
        share = (WEB / "js" / "app" / "share.js").read_text()
        table = share[share.index("const SOURCE_CREDIT"):]
        for sid in {lens["source"] for lens in load("lenses.json")["lenses"]}:
            self.assertIn(f"{sid}: \"", table)

    def test_the_districts_with_estimated_people_are_named(self):
        """The README and the Almanac name exactly the districts whose number of people is not the census's own."""
        d = load("counties.json")
        k, name = d["columns"].index("people_match"), d["columns"].index("name")
        names = [r[name] for r in d["rows"] if r[k] == "estimate"]
        self.assertTrue(names)
        readme, almanac = (" ".join((ROOT / f).read_text(encoding="utf-8").split()) for f in ("README.md", "web/js/ui/pedia.js"))
        for text, start in ((readme, "The 32, whose people"), (almanac, "In 32 districts even")):
            part = text[text.index(start):][:1100]
            self.assertEqual([n for n in names if n not in part], [])
            self.assertIn(f"{len(names)}", start)

    def test_every_source_is_in_the_licence_file(self):
        listed = set(re.findall(r"\[([a-z][a-z0-9_]+)\]", LICENCES.read_text())) - {"brackets"}
        self.assertEqual(listed, {s.id for s in SOURCES})

    def test_the_almanac_shows_the_licences_in_the_code(self):
        shown = {s["id"]: s["license"] for s in load("sources.json")}
        self.assertEqual(shown, {s.id: s.info.license for s in SOURCES})

    def test_share_alike_and_non_commercial_sources_say_so(self):
        by_id = {s.id: s.info.license for s in SOURCES}
        for sid, word in (("india_boundaries", "ODbL"), ("osm_highways", "ODbL"), ("osm_rivers", "ODbL"), ("flood_severity", "CC BY-NC 4.0"),
                          ("osm_highways", "© OpenStreetMap contributors")):
            self.assertIn(word, by_id[sid], sid)

    def test_the_mit_notice_is_kept(self):
        self.assertIn("Copyright (c) 2026 Andrej Karpathy", (ROOT / "LICENSE").read_text())


class Hosting(unittest.TestCase):
    def test_vercel_publishes_the_package_with_its_headers(self):
        """Without vercel.json a push publishes the repository's top folder, which has no page: the whole site would be a 404."""
        from pipeline.site_headers import repo_vercel_json

        self.assertEqual(json.loads((ROOT / "vercel.json").read_text()), repo_vercel_json())

    def test_only_named_sites_may_show_the_map_inside_their_page(self):
        from pipeline.site_headers import SECURITY

        self.assertTrue(SECURITY["Content-Security-Policy"].endswith("frame-ancestors 'self' https://earthciv.org"))


class Provenance(unittest.TestCase):
    def test_every_source_named_in_the_data_is_in_the_almanac(self):
        ids = {s["id"] for s in load("sources.json")}
        named = {lens["source"] for lens in load("lenses.json")["lenses"]}
        named |= {t["source"] for t in load("resources.json")["types"]}
        for f in ("infrastructure.json", "wonders.json", "citizens.json", "districts.json", "waters.json", "mountains.json",
                  "nature.json", "transport.json", "towns.json", "heritage.json", "names_hi.json", "outlines.json"):
            named |= set(load(f)["sources"])
        # counties.json also names two steps of the pipeline itself: which 2011 districts, and which city
        named |= {f["source"] for f in load("counties.json")["fields"]} - {"census_districts", "cities.json"}
        self.assertEqual(named - ids, set())

    def test_the_readme_counts_the_sources(self):
        self.assertIn(f"{len(load('sources.json'))} sources in all", (ROOT / "README.md").read_text(encoding="utf-8"))

    def test_highway_numbers_name_openstreetmap(self):
        self.assertIn("osm_highways", load("infrastructure.json")["sources"])

    def test_every_source_has_files_with_an_address_and_a_checksum(self):
        for s in load("sources.json"):
            self.assertTrue(s["files"], s["id"])
            for f in s["files"]:
                self.assertRegex(f["url"], r"^https?://", s["id"])
                self.assertRegex(f["sha256"], r"^[0-9a-f]{64}$", s["id"])


class Package(unittest.TestCase):
    def setUp(self):
        self.files = {f.relative_to(ROOT).as_posix() for f in package._files(ROOT, package.SOURCE_ITEMS)}

    def test_source_zip_has_every_hand_made_table(self):
        manual = {p.relative_to(ROOT).as_posix() for p in (ROOT / "data" / "manual").rglob("*.csv")}
        self.assertTrue(manual)
        self.assertEqual(manual - self.files, set())

    def test_no_hand_made_table_is_lost(self):
        folder = ROOT / "data" / "manual"
        named = set(re.findall(r"`([a-z0-9_]+\.csv)`", (folder / "README.md").read_text()))
        self.assertEqual({p.name for p in folder.rglob("*.csv")}, named)

    def test_building_again_keeps_the_hidden_files_and_uploads_none(self):
        """Vercel's link and settings live in the folder; the old site goes, and none of them is in the zip."""
        with tempfile.TemporaryDirectory() as tmp, contextlib.redirect_stdout(io.StringIO()):
            site = Path(tmp) / "dist" / package.NAME
            (site / ".vercel").mkdir(parents=True)
            (site / "old").mkdir()
            for f in (".env.local", ".vercel/project.json", "old/page.html"):
                (site / f).write_text("x")
            with mock.patch.multiple(package, DIST=site.parent, SITE=site):
                package.cmd_package()
            self.assertEqual([(site / f).exists() for f in (".env.local", ".vercel/project.json", "old", "index.html")], [True, True, False, True])
            with zipfile.ZipFile(Path(tmp) / f"{package.NAME}.zip") as z:
                self.assertEqual([n for n in z.namelist() if "/." in n], [])

    def test_the_built_site_carries_its_licences(self):
        with tempfile.TemporaryDirectory() as tmp, contextlib.redirect_stdout(io.StringIO()):
            dist = Path(tmp) / "dist"
            with mock.patch.multiple(package, DIST=dist, SITE=dist / package.NAME):
                package.cmd_package()
            with zipfile.ZipFile(Path(tmp) / f"{package.NAME}.zip") as z:
                names = set(z.namelist())
                html, config = (z.read(f"{package.NAME}/{f}").decode() for f in ("index.html", "vercel.json"))
                listed = json.loads(z.read(next(n for n in names if n.endswith("/offline.json"))))
        for f in ("index.html", "LICENSE.txt", "DATA-LICENCES.txt"):
            self.assertIn(f"{package.NAME}/{f}", names)
        folder = re.search(r'src="(v/[0-9a-f]{12})/js/main\.js"', html)[1]  # the versioned folder, kept by browsers for a year
        for f in ("js/main.js", "css/style.css", "data/world.json"):
            self.assertIn(f"{package.NAME}/{folder}/{f}", names)
        self.assertNotRegex(html, r'(?:src|href)="(?:js|css|data)/')
        # The copy a visitor can keep on the device: every file of the folder, the city maps and peaks only once opened, and small enough to say so.
        inside = {n.removeprefix(f"{package.NAME}/{folder}/") for n in names if n.startswith(f"{package.NAME}/{folder}/")} - {"offline.json"}
        self.assertEqual(set(listed["files"]) | set(listed["opened"]), inside)
        self.assertEqual({p.split("/")[1] for p in listed["opened"]}, {"built", "citymaps", "terrain3d"})
        self.assertLess(listed["download"], 12e6)
        self.assertEqual({f"{package.NAME}/{p}" for p in listed["root"]} - names, set())
        rules = {r["source"]: {h["key"]: h["value"] for h in r["headers"]} for r in json.loads(config)["headers"]}
        self.assertIn("immutable", rules[f"/{folder}/(.*)"]["Cache-Control"])
        self.assertIn("script-src 'self'", rules["/(.*)"]["Content-Security-Policy"])
        self.assertEqual([n for n in names if n.endswith("-source.zip")], [])  # the help links to GitHub instead
        self.assertEqual([n for n in names if "/dev/" in n], [])

    def test_source_zip_has_the_code_licences_and_no_downloads(self):
        for f in ("LICENSE", "README.md", "web/DATA-LICENCES.txt", "pipeline/__main__.py", "web/index.html"):
            self.assertIn(f, self.files)
        self.assertEqual([f for f in self.files if f.startswith(("data/raw/", "data/interim/", ".git/"))], [])

    def test_every_local_link_in_the_readme_is_in_the_source_zip(self):
        text = (ROOT / "README.md").read_text()
        links = set(re.findall(r'src="([^"]+)"', text)) | set(re.findall(r"\]\(([^)#]+)\)", text))
        local = {x for x in links if not x.startswith("http")}
        self.assertTrue(local)
        self.assertEqual(local - self.files, set())


if __name__ == "__main__":
    unittest.main()
