"""Hear the languages: the source's reading of Wikimedia Commons, voices.json and its builder, and web/js/ext/languages/model.js (needs Node)."""

import csv
import io
import json
import shutil
import subprocess
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

from pipeline.build import language_voices as b
from pipeline.core.paths import MANUAL, WEB_DATA
from pipeline.site_headers import CSP
from pipeline.sources import language_voices as s

SCRIPT = Path(__file__).parent / "js" / "language_voices_cases.mjs"


def page(licence="CC BY-SA 4.0", artist='Speaker: <a href="x">Akshay</a>\nRecorder: Nskjnv', types=("audio/ogg", "audio/mpeg")):
    return {"title": "File:a.wav", "videoinfo": [{
        "descriptionurl": "https://commons.wikimedia.org/wiki/File:a.wav", "derivatives": [{"src": f"https://u/{t[-4:]}?x=1", "type": t} for t in types],
        "extmetadata": {"LicenseShortName": {"value": licence}, "Artist": {"value": artist}, "LicenseUrl": {"value": "http://l/"}}}]}


class Recordings(unittest.TestCase):
    def test_a_free_recording(self):
        got = s.recording(page())
        self.assertEqual((got["mp3"], got["voice"], got["licence"]), ("https://u/mpeg", "Speaker: Akshay Recorder: Nskjnv", "CC BY-SA 4.0"))
        self.assertEqual(b.speaker(got["voice"]), "Akshay (recorded by Nskjnv)")
        self.assertEqual(b.speaker("Speaker: A Recorder: A"), "A")

    def test_what_is_not_free_or_not_there_stops_the_build(self):
        for p in (page("CC BY-NC 4.0"), page("CC BY-NC-SA 4.0"), page(""), page(types=("audio/ogg",)), {"title": "File:b.wav", "missing": True}):
            with self.assertRaises(ValueError):
                s.recording(p)

    def test_it_waits_as_long_as_commons_asks(self):
        busy = urllib.error.HTTPError("u", 429, "busy", {"Retry-After": "40"}, io.BytesIO())
        src = s.LanguageVoices()
        with mock.patch.object(src, "download", side_effect=[busy, "file"]), mock.patch.object(s.time, "sleep") as sleep, mock.patch("builtins.print"):
            self.assertEqual(src._patiently("u", "p"), "file")
        sleep.assert_called_once_with(41)


class Words(unittest.TestCase):
    def test_every_word_has_a_meaning_and_a_language(self):
        with (MANUAL / "language_words" / "words.csv").open(encoding="utf-8", newline="") as f:
            rows = list(csv.DictReader(f))
        self.assertEqual(len({(r["language"], r["word"]) for r in rows}), len(rows))
        for r in rows:
            self.assertIn(r["language"], b.LANGUAGES)
            self.assertTrue(r["word"].startswith("state:") or r["word"] in b.WORDS, r["word"])
            self.assertTrue(r["text"] and r["latin"] and r["text"] in r["file"], r)

    def test_make(self):
        row = {"language": "tel", "latin": "x", "voice": "Speaker: A Recorder: A", "licence": "CC0", "licence_url": "http://cc0", "page": "p", "mp3": "https://u/a.mp3"}
        doc = b.make([{**row, "word": "water", "text": "w"}, {**row, "word": "hello", "text": "h"},
                      {**row, "word": "state:TS", "text": "t"}])
        tel = doc["languages"][0]
        self.assertEqual((tel["id"], list(tel["words"]), list(tel["states"])), ("telugu", ["hello", "water"], ["TS"]))
        self.assertEqual((tel["states"]["TS"]["sound"], doc["licences"]), ("https://u/a.mp3", {"CC0": "https://cc0"}))
        self.assertEqual([w["id"] for w in doc["words"]], ["hello", "water"])

    def test_the_page_may_play_from_where_the_sounds_are(self):
        self.assertIn(f"media-src 'self' {b.HOST.rstrip('/')};", CSP)

    def test_the_file(self):
        self.assertEqual([c[0] for c in b.check(WEB_DATA)], ["PASS"])


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class LanguagesJs(unittest.TestCase):
    def test_model(self):
        run = subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stderr)
        got = json.loads(run.stdout)
        self.assertEqual(got["first"], [["Lushai/Mizo", "73%"], ["Nissi/Dafla", "<1%"], None])
        self.assertEqual(got["langs"], [
            ["hindi", "Hindi", "94%", None, None, True], ["bhojpuri", "Bhojpuri", "92%", None, "Hindi", True],
            ["hindi", "Hindi", "97%", "Awadhi", None, True], ["mizo", "Mizo", "91%", "Lushai/Mizo", None, False], None])
        self.assertEqual(got["rows"], [
            [["hello", "water", "state"], ["sun"], ["hello", "water", "state"]], [["hello", "water", "state-"], ["sun"], ["hello", "water"]],
            [["hello", "water", "state"], ["sun"], ["hello", "water", "state"]], [["hello-", "water-", "state-"], ["mango"], ["mango"]],
            [["hello-", "water-"], ["mango"], ["mango"]]])
        self.assertEqual((got["state"], got["spoken"], got["tour"]), ("BR", [["A", "x"]], ["hindi", "bhojpuri"]))
        self.assertEqual(got["address"], [["hindi", None], ["hindi", "UP"], ["hindi", None], None, None, None])


if __name__ == "__main__":
    unittest.main()
