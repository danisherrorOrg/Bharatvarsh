"""Recordings of a few words in the languages of India, from Lingua Libre, a project of Wikimedians who record words of their own
language (https://lingualibre.org). The files are on Wikimedia Commons, each with its own licence, read here from Commons itself.

data/manual/language_words/words.csv names one recording for each word (see data/manual/README.md for how they were chosen). fetch() asks
Commons for the licence, the speaker and the MP3 that Commons makes of each recording, then downloads the MP3s. Commons allows few
requests in a row; when it says "too many" (429) this waits as long as its Retry-After asks
(https://www.mediawiki.org/wiki/API:Etiquette).
"""

from __future__ import annotations

import csv
import html
import json
import re
import sys
import time
import urllib.error
import urllib.parse

from ..core.fetch import USER_AGENT
from ..core.source import Source, SourceInfo
from ._manual import copy_manual

API = "https://commons.wikimedia.org/w/api.php"
WORDS = "words.csv"
BATCH = 20  # titles in one question: their addresses are long
TRIES = 8
# Commons asks a client for its name, a contact (an address or a page) and its library (https://phabricator.wikimedia.org/T400119).
CONTACT = {"User-Agent": f"{USER_AGENT} (https://github.com/danisherrorOrg/Bharatvarsh) Python-urllib/{sys.version_info.major}.{sys.version_info.minor}"}
PAUSE = 0.5  # seconds between two downloads
FREE = re.compile(r"^(CC0|CC BY(-SA)? [1-4]\.\d|Public domain)", re.I)  # licences that let us keep a copy on the site


def plain(text: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]*>", "", text or ""))).strip()


def recording(page: dict) -> dict:
    """{mp3, page, voice, licence, licence_url} of one file, from Commons' answer. Raises if it is missing or not free."""
    if page.get("missing") or not page.get("videoinfo"):
        raise ValueError(f"{page['title']}: not on Commons")
    info = page["videoinfo"][0]
    meta = {k: plain(v["value"]) for k, v in info["extmetadata"].items() if isinstance(v.get("value"), str)}
    licence = meta.get("LicenseShortName", "")
    if not FREE.match(licence):
        raise ValueError(f"{page['title']}: its licence is {licence!r}, not a free one")
    mp3 = [d["src"] for d in info["derivatives"] if d.get("type", "").startswith("audio/mpeg")]
    if not mp3:
        raise ValueError(f"{page['title']}: no MP3 on Commons")
    return {"mp3": mp3[0].split("?")[0], "page": info["descriptionurl"], "voice": meta.get("Artist", ""), "licence": licence,
            "licence_url": meta.get("LicenseUrl") or None}


class LanguageVoices(Source):
    info = SourceInfo(
        id="language_voices",
        title="Recordings of words in the languages of India (Lingua Libre)",
        publisher="The speakers, through Lingua Libre and Wikimedia Commons",
        homepage="https://lingualibre.org/",
        license="Each recording has its own: CC BY-SA 4.0, CC BY 4.0 or CC0. Speaker, licence and file page are in voices.json and on the page",
        description="Single words, such as hello, water and the name of a state, each spoken by a volunteer in their own language. The recordings "
        "are used whole, as the MP3 files that Wikimedia Commons makes of them. Which languages and words have a recording depends on who "
        "has given one, not on how many people speak a language. The spelling in Latin letters and the meanings are this project's.",
        used_for=["Hear the languages"],
    )

    def _patiently(self, *args, **kw):
        for n in range(TRIES):
            try:
                return self.download(*args, headers=CONTACT, **kw)
            except urllib.error.HTTPError as exc:
                if exc.code != 429 or n == TRIES - 1:
                    raise
                wait = exc.headers.get("Retry-After") or ""
                wait = int(wait) + 1 if wait.isdigit() else 60
                exc.close()
                print(f"      Commons asks to wait {wait} s")
                time.sleep(wait)

    def _rows(self) -> list[dict]:
        with (self.raw_dir / WORDS).open(encoding="utf-8", newline="") as f:
            return list(csv.DictReader(f))

    def _pages(self) -> dict[str, dict]:
        out = {}
        for path in sorted(self.raw_dir.glob("info_*.json")):
            q = json.loads(path.read_text(encoding="utf-8"))["query"]
            back = {n["to"]: n["from"] for n in q.get("normalized", [])}
            out |= {back.get(p["title"], p["title"]).removeprefix("File:"): p for p in q["pages"]}
        return out

    @staticmethod
    def mp3_path(row: dict) -> str:
        return f"mp3/{row['language']}/{row['word'].replace(':', '_').lower()}.mp3"

    def fetch(self, force=False):
        copy_manual(self, "language_words", {WORDS: "https://lingualibre.org/"}, force, transcribed_from="a search of Lingua Libre's records")
        rows = self._rows()
        if not self.offline and {r["file"] for r in rows} - set(self._pages()):
            force = True  # the list has changed: ask again
            for path in self.raw_dir.glob("info_*.json"):
                self.discard(path.name)
        for k in range(0, len(rows), BATCH):
            ask = {"action": "query", "format": "json", "formatversion": 2, "prop": "videoinfo", "viprop": "url|derivatives|extmetadata",
                   "viextmetadatafilter": "Artist|LicenseShortName|LicenseUrl", "titles": "|".join(f"File:{r['file']}" for r in rows[k:k + BATCH])}
            self._patiently(f"{API}?{urllib.parse.urlencode(ask)}", f"info_{k // BATCH:02d}.json", force=force)
        pages = self._pages()
        manifest = self.raw_dir / "manifest.json"
        for r in rows:
            url, path = recording(pages[r["file"]])["mp3"], self.mp3_path(r)
            have = json.loads(manifest.read_text(encoding="utf-8")).get(path, {}).get("url")
            if have == url and (self.raw_dir / path).exists():
                continue
            self._patiently(url, path, force=True, expect_binary=True)
            time.sleep(PAUSE)

    def process(self):
        pages, out = self._pages(), []
        for r in self._rows():
            out.append({**{k: r[k] for k in ("language", "word", "text", "latin")}, **recording(pages[r["file"]]), "path": self.mp3_path(r)})
        # The Almanac cites the list and what Commons answered; the page of each recording is in voices.json.
        return {"vintage": "Lingua Libre recordings, chosen in January 2027", 
                "_files": [WORDS, *sorted(f.name for f in self.raw_dir.glob("info_*.json"))], "words": out}
