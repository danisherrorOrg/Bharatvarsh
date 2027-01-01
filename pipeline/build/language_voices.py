"""voices.json: a few words spoken in the languages of India ("Hear the languages", web/js/ext/languages/).

Everything about a recording (its speaker, licence and page) is the language_voices source's. This gives each language the name the
Census gives it in counties.json, so that a press on a district finds its language, and the words their meanings.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

from ..core.store import load_interim_payload, write_web
from .languages import slug

REQUIRES = ["language_voices"]
PRODUCES = ["voices.json"]
HOST = "https://upload.wikimedia.org/"  # site_headers.py lets the page play sounds from here

# ISO 639-3 code in words.csv → the Census's English name, Hindi, the language's own name.
LANGUAGES = {
    "hin": ("Hindi", "हिंदी", "हिन्दी"), "ben": ("Bengali", "बंगाली", "বাংলা"), "mar": ("Marathi", "मराठी", "मराठी"),
    "tel": ("Telugu", "तेलुगु", "తెలుగు"), "tam": ("Tamil", "तमिल", "தமிழ்"), "guj": ("Gujarati", "गुजराती", "ગુજરાતી"),
    "urd": ("Urdu", "उर्दू", "اردو"), "kan": ("Kannada", "कन्नड़", "ಕನ್ನಡ"), "ory": ("Odia", "ओड़िया", "ଓଡ଼ିଆ"),
    "mal": ("Malayalam", "मलयालम", "മലയാളം"), "pan": ("Punjabi", "पंजाबी", "ਪੰਜਾਬੀ"), "asm": ("Assamese", "असमिया", "অসমীয়া"),
    "mai": ("Maithili", "मैथिली", "मैथिली"), "bho": ("Bhojpuri", "भोजपुरी", "भोजपुरी"), "sat": ("Santali", "संताली", "ᱥᱟᱱᱛᱟᱲᱤ"),
    "nep": ("Nepali", "नेपाली", "नेपाली"), "gon": ("Gondi", "गोंडी", "గోండి"), "kok": ("Konkani", "कोंकणी", "कोंकणी"),
    "tcy": ("Tulu", "तुलु", "ತುಳು"), "mni": ("Manipuri", "मणिपुरी", "ꯃꯩꯇꯩꯂꯣꯟ"), "hoc": ("Ho", "हो", "𑢹𑣉𑣉"), "san": ("Sanskrit", "संस्कृत", "संस्कृतम्"),
}
# The words, in the order they are shown. The first two, and the name of the state, are what a press on the map plays.
WORDS = {
    "hello": ("Hello", "नमस्ते"), "water": ("Water", "पानी"), "india": ("India", "भारत"), "thanks": ("Thank you", "धन्यवाद"),
    "mother": ("Mother", "मां"), "house": ("House", "घर"), "sun": ("Sun", "सूरज"), "moon": ("Moon", "चांद"), "rain": ("Rain", "बारिश"),
    "river": ("River", "नदी"), "tree": ("Tree", "पेड़"), "fish": ("Fish", "मछली"), "flower": ("Flower", "फूल"), "rice": ("Cooked rice", "भात"),
    "rice_raw": ("Rice", "चावल"), "mango": ("Mango", "आम"), "bread": ("Flat bread", "रोटी"), "milk": ("Milk", "दूध"), "ghee": ("Ghee", "घी"),
    "hill": ("Hill", "पहाड़"), "stone": ("Stone", "पत्थर"), "sand": ("Sand", "रेत"), "star": ("Star", "तारा"), "fire": ("Fire", "आग"),
    "song": ("Song", "गीत"), "friend": ("Friend", "दोस्त"), "love": ("Affection", "स्नेह"), "evening": ("Evening", "शाम"), "with": ("With", "साथ"),
    "today": ("Today", "आज"), "tomorrow": ("Tomorrow", "आने वाला कल"), "mackerel": ("Mackerel, a sea fish", "बांगड़ा मछली"),
    "sardine": ("Sardine, a sea fish", "तारली मछली"), "sutlej": ("The river Sutlej", "सतलज नदी"), "republicday": ("Republic Day", "गणतंत्र दिवस"),
}
SHARED = ["hello", "water", "india", "thanks", "mother", "house", "sun", "moon", "rain", "river", "tree", "fish"]  # offered for a tour of all languages


def speaker(text: str) -> str:
    """"Speaker: Akshay Recorder: Nskjnv" → "Akshay (recorded by Nskjnv)"."""
    m = re.fullmatch(r"Speaker: (.+?) Recorder: (.+)", text)
    if not m:
        return text
    return m[1] if m[1] == m[2] else f"{m[1]} (recorded by {m[2]})"


def make(rows: list[dict]) -> dict:
    licences, langs = {}, {}
    for r in rows:
        en, hi, own = LANGUAGES[r["language"]]
        lang = langs.setdefault(r["language"], {"id": slug(en), "en": en, "hi": hi, "own": own, "words": {}, "states": {}})
        licences.setdefault(r["licence"], (r["licence_url"] or "").replace("http://", "https://") or None)
        item = {"text": r["text"], "latin": r["latin"], "sound": r["mp3"], "voice": speaker(r["voice"]),
                "licence": r["licence"], "page": r["page"]}
        kind, _, state = r["word"].partition(":")
        if kind == "state":
            lang["states"][state] = item
        elif kind in WORDS:
            lang["words"][kind] = item
        else:
            raise ValueError(f"words.csv: {kind!r} has no meaning in language_voices.WORDS")
    for lang in langs.values():
        lang["words"] = {k: lang["words"][k] for k in WORDS if k in lang["words"]}
    used = {k for lang in langs.values() for k in lang["words"]}
    return {"words": [{"id": k, "en": en, "hi": hi, **({"shared": 1} if k in SHARED else {})} for k, (en, hi) in WORDS.items() if k in used],
            "licences": licences, "languages": sorted(langs.values(), key=lambda x: list(LANGUAGES.values()).index((x["en"], x["hi"], x["own"])))}


def build() -> None:
    payload = load_interim_payload("language_voices")
    doc = make(payload["data"]["words"])
    write_web("voices.json", {"version": 1, "vintage": payload.get("vintage"), "sources": ["language_voices"], **doc})


# ------------------------------------------------------------------ check


def check(web_dir: Path) -> list[tuple[str, str]]:
    web_dir = Path(web_dir)
    path = web_dir / "voices.json"
    if not path.exists():
        return [("NOTE", "voices.json not built (Hear the languages needs it; run: build language_voices)")]
    doc = json.loads(path.read_text(encoding="utf-8"))
    states = {s["abbr"] for s in json.loads((web_dir / "states.json").read_text(encoding="utf-8"))}
    bad, n = [], 0
    for lang in doc["languages"]:
        for key, w in [*lang["words"].items(), *lang["states"].items()]:
            n += 1
            at = f"{lang['id']}/{key}"
            if not w.get("sound", "").startswith(HOST) or not w["sound"].endswith(".mp3"):
                bad.append(f"{at}: no MP3 on Commons")
            if not all(w.get(k) for k in ("text", "latin", "voice", "licence", "page")) or w["licence"] not in doc["licences"]:
                bad.append(f"{at}: text, speaker or licence missing")
        bad += [f"{lang['id']}: no state {s}" for s in lang["states"] if s not in states]
    if bad:
        return [("FAIL", f"voices.json: {len(bad)} fault(s): " + "; ".join(bad[:4]))]
    return [("PASS", f"voices.json: {n} recordings in {len(doc['languages'])} languages, each with its speaker and a free licence")]
