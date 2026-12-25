"""One-off: what choose_places.py chose → more_places.json, with an id, a drawing and, where the words are known, a Hindi name.

  python name_places.py <chosen.json> <centres.json>

A place that OpenStreetMap or Wikidata names in Hindi keeps that name. For the others the name is written word by word from
hindi_words.txt; one unknown word and it stays null, so that the page shows the English name.
"""

import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).parent
BIGGER = 1.12  # the drawings, against the room that choose_places.py left for them
NO_DRAWING = {"river", "beach", "hill"}
# "Tomb of X" is "X का मकबरा"; the other "of" stay as they are said in Hindi, too.
TURNED = {"statue": "की प्रतिमा", "tomb": "का मकबरा", "mausoleum": "का मकबरा", "dargah": "की दरगाह", "cenotaph": "की छतरी", "fort": "का किला"}


# Cities whose name the site has only in English so far.
CITIES_HI = {
    "Durg-Bhilainagar": "दुर्ग-भिलाईनगर", "Hubballi-Dharwad": "हुब्बल्ली-धारवाड़", "Dehradun": "देहरादून", "Farrukhabad-cum-Fatehgarh": "फ़र्रुख़ाबाद-फ़तेहगढ़", "Bathinda": "बठिंडा",
    "Navsari": "नवसारी", "Maunath Bhanjan": "मऊनाथ भंजन", "Dankuni": "डानकुनी", "Ambala Cantonment": "अंबाला छावनी", "Ambala City": "अंबाला शहर", "Phusro": "फुसरो", "Modinagar": "मोदीनगर",
    "Pt. Deen Dayal Upadhyaya Nagar": "पं. दीन दयाल उपाध्याय नगर", "Nagaon": "नगाँव", "Barabanki": "बाराबंकी", "Bhimavaram": "भीमावरम", "Dehri": "डेहरी", "Chakdaha": "चाकदाहा",
    "Gangapur City": "गंगापुर सिटी", "Neemuch": "नीमच", "Chirkunda": "चिरकुंडा", "Makrana": "मकराना", "Chalakudy": "चालकुडी", "Kothamangalam": "कोतमंगलम", "Ballia": "बलिया", "Chilakaluripet": "चिलकलूरिपेट",
}


def known_words(cities):
    words = {}
    for line in (HERE / "hindi_words.txt").read_text(encoding="utf-8").splitlines():
        if not line.startswith("#"):
            words.update((w.partition("=")[0], w.partition("=")[2].replace("_", " ")) for w in line.split())
    for c in cities:
        if c["hi"] and re.fullmatch(r"[A-Za-z]+", c["en"]) and " " not in c["hi"]:
            words.setdefault(c["en"].lower(), c["hi"])
    return words


def hindi(name, words):
    m = re.fullmatch(r"(\w+) of (.+)", name)
    if m and m[1].lower() in TURNED and " of " not in m[2]:
        rest = hindi(m[2], words)
        return rest and f"{rest} {TURNED[m[1].lower()]}"
    if " of " in name:
        words = {**words, "institute": "इंस्टीट्यूट", "arts": "आर्ट्स", "indian": "इंडियन"}
    name = re.sub(r"\bkali ?bari\b", "kalibari", name, flags=re.I)
    name = re.sub(r"\bclock tower\b", "ghanta ghar", name, flags=re.I)
    got = []
    for w in re.findall(r"[A-Za-z][A-Za-z'’]*|\d+|&", name):
        w = w.lower().replace("’", "'")
        hi = w if w.isdigit() else "और" if w == "&" else "ऑफ़" if w == "of" else words.get(w, words.get(w.removesuffix("'s")))
        if hi is None:
            return None
        if hi:
            got.append(hi)
    return " ".join(got) or None


def main(chosen, centres):
    cities = {c["slug"]: c for c in json.loads(Path(centres).read_text(encoding="utf-8"))}
    words, out = known_words(cities.values()), {}
    for slug, v in json.loads(Path(chosen).read_text(encoding="utf-8")).items():
        c, taken, places = cities[slug], set(), []
        for p in v["places"]:
            base = re.sub(r"[^a-z0-9]+", "-", p["en"].lower().replace("'", "").replace("’", "")).strip("-")[:40].strip("-") or p["kind"]
            i = next(s for s in [base] + [f"{base}-{n}" for n in range(2, 20)] if s not in taken)
            taken.add(i)
            hi = re.sub(r"\s*(,| -|\().*$", "", p["hi"]).strip() if p["hi"] and re.search("[ऀ-ॿ]", p["hi"]) else hindi(p["en"], words)
            places.append(dict(id=i, en=p["en"], hi=hi, kind=p["kind"], art=None if p["kind"] in NO_DRAWING else "station" if p["kind"] == "station" else f"any:{p['kind']}",
                               lat=p["lat"], lon=p["lon"], size=0 if p["kind"] in NO_DRAWING else round(p["size"] * BIGGER / 10) * 10, year=p["year"], item=p["item"], wiki=p["wiki"]))
        out[slug] = dict(city=c["city"], en=c["en"], hi=c["hi"] or CITIES_HI.get(c["en"]), state=c["state"], frame=v["frame"], places=places)
    (HERE / "more_places.json").write_text(json.dumps(out, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    everyone = [p for c in out.values() for p in c["places"]]
    print(len(out), "cities,", len(everyone), "places,", sum(1 for p in everyone if p["hi"]), "with a Hindi name")


if __name__ == "__main__":
    main(*sys.argv[1:])
