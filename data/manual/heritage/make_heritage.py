"""One-off: India's places of worship, forts, palaces and protected monuments from Wikidata → sites.csv. Not part of the
pipeline.

  uv run python data/manual/heritage/make_heritage.py <cache folder>

The query answers are saved in the cache folder as <name>.csv and read from there when present: the Wikidata Query
Service sometimes allows one query a minute, so the script waits a minute after each.

Needs data/interim/india_boundaries.json, because "in India" means inside India's official outline (all of Jammu and
Kashmir and Ladakh with Gilgit-Baltistan), never Wikidata's country: classes are asked for both India and Pakistan.

A site is kept if it has a position inside the outline and either
  * an article in the English Wikipedia and is an instance of one of CLASSES (or of a subclass, except where the
    class is marked direct), or
  * an ASI Monument ID (P1371): a monument catalogued by the Archaeological Survey of India, with an English name.
Its kind comes from the first of KINDS whose classes it matched, else from its P31 labels (ASI monuments, LABEL_KIND),
else "monument". `sitelinks` (how many Wikipedias have an article) orders them on the map. `whs` marks an item
Wikidata lists as a World Heritage Site (P1435 = Q9259) or part of one.

circuits.csv (made by hand, from the Wikipedia articles named in data/manual/README.md) lists the members of five
pilgrimage circuits by English Wikipedia title; their Wikidata items are looked up and added if missing. Its `name` and
`kind`, where given, replace Wikidata's (Takht Kesgarh Sahib's item is the fort around it).
A name is Wikidata's English label, or the English Wikipedia article's title where the label has no Latin letters;
LEAVE_OUT names the items left out by hand.
Wikidata and Wikipedia's page links are CC0 / public facts; the circuits are lists, not text.
"""

from __future__ import annotations

import csv
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2]))
from pipeline.core.geo import Shape  # noqa: E402
from pipeline.core.store import load_interim  # noqa: E402

WIKIDATA = "https://query.wikidata.org/sparql"
WIKIPEDIA = "https://en.wikipedia.org/w/api.php"
AGENT = {"User-Agent": "open-data-pipeline/0.1", "Accept": "text/csv"}
COUNTRIES = {"Q668": "India", "Q843": "Pakistan"}

# kind → Wikidata classes ("!" before an id: that class only, not its subclasses). The first kind matched wins.
KINDS = {
    "gurdwara": ["Q337986"],
    "mosque": ["Q32815"],
    "dargah": ["Q2639699", "Q833913"],
    "church": ["Q16970"],
    "synagogue": ["Q34627"],
    "jain": ["Q2613100"],
    "buddhist": ["Q5393308", "Q1559394", "Q180987", "Q844619"],
    "temple": ["Q842402", "!Q44539"],
    "palace": ["Q16560"],
    "fort": ["Q1785071", "Q57821", "Q23413"],
}
# For ASI monuments outside those classes: a word in a P31 label → kind (first match wins).
LABEL_KIND = [
    ("gurdwara", "gurdwara"), ("mosque", "mosque"), ("masjid", "mosque"), ("idgah", "mosque"), ("dargah", "dargah"),
    ("church", "church"), ("cathedral", "church"), ("chapel", "church"), ("synagogue", "synagogue"),
    ("jain", "jain"), ("stupa", "buddhist"), ("buddhist", "buddhist"), ("vihara", "buddhist"),
    ("gompa", "buddhist"), ("chaitya", "buddhist"), ("temple", "temple"), ("shrine", "temple"), ("palace", "palace"),
    ("fort", "fort"), ("citadel", "fort"), ("castle", "fort"), ("bastion", "fort"), ("rampart", "fort"),
    ("tomb", "tomb"), ("mausoleum", "tomb"), ("cenotaph", "tomb"), ("chhatri", "tomb"), ("maqbara", "tomb"),
]
WHS = "Q9259"
# Wikidata's church class takes in Hindu ashrams (Sri Aurobindo Ashram, Prasanthi Nilayam): by name, they are ashrams.
ASHRAM = re.compile(r"(?i)\b(ashrama?|niketan|nilayam|dham|peeth)\b")
# Left out by hand (checked 2026-12-22): id → why. Wikidata's "dissolved, abolished or demolished date" (P576) is not
# used for this, because it is also set on buildings that stand (Immaculate Conception Cathedral, Puducherry; Vishalgad).
LEAVE_OUT = {
    "Q656765": "Babri Masjid, demolished in 1992 (https://en.wikipedia.org/wiki/Babri_Masjid)",
    "Q19873319": "Fort Church, Bangalore, demolished (https://en.wikipedia.org/wiki/Fort_Church,_Bangalore)",
    "Q1366583": "the Line of Control, a border, which Wikidata files under fortifications",
}

CLASS_QUERY = """SELECT ?i ?iLabel ?c ?links ?w ?asi WHERE {{
  ?i wdt:P31{path} wd:{cls}; wdt:P17 wd:{country}; wdt:P625 ?c; wikibase:sitelinks ?links .
  ?w schema:about ?i; schema:isPartOf <https://en.wikipedia.org/> .
  OPTIONAL {{ ?i wdt:P1371 ?asi }}
  SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }}
}}"""
ASI_QUERY = """SELECT ?i ?iLabel ?c ?links ?w ?asi ?tLabel WHERE {
  ?i wdt:P1371 ?asi; wdt:P625 ?c; wikibase:sitelinks ?links .
  OPTIONAL { ?w schema:about ?i; schema:isPartOf <https://en.wikipedia.org/> . }
  OPTIONAL { ?i wdt:P31 ?t }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}"""
WHS_QUERY = """SELECT DISTINCT ?i WHERE {
  { ?i wdt:P1435 wd:Q9259 } UNION { ?i wdt:P361/wdt:P1435 wd:Q9259 }
  ?i wdt:P17 ?k . VALUES ?k { wd:Q668 wd:Q843 }
}"""
ITEMS_QUERY = """SELECT ?i ?iLabel ?c ?links ?asi WHERE {{
  VALUES ?i {{ {ids} }}
  ?i wdt:P625 ?c; wikibase:sitelinks ?links .
  OPTIONAL {{ ?i wdt:P1371 ?asi }}
  SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }}
}}"""


def query(name: str, sparql: str, cache: Path) -> list[dict]:
    saved = cache / f"{name}.csv"
    if saved.exists():
        return list(csv.DictReader(saved.read_text(encoding="utf-8").splitlines()))
    url = WIKIDATA + "?" + urllib.parse.urlencode({"query": sparql})
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=180) as f:
                text = f.read().decode("utf-8")
            if not text.startswith("i"):
                raise OSError(f"not a CSV answer: {text[:80]!r}")
            saved.write_text(text, encoding="utf-8")
            time.sleep(61)
            return list(csv.DictReader(text.splitlines()))
        except OSError as e:
            print(f"  {name}: {e}; waiting")
            if attempt == 5:
                raise
            time.sleep(65)
    return []


def wikipedia_items(titles: list[str]) -> dict[str, str]:
    """English Wikipedia title → Wikidata id (following redirects)."""
    url = WIKIPEDIA + "?" + urllib.parse.urlencode({"action": "query", "format": "json", "redirects": 1, "prop": "pageprops",
                                                    "ppprop": "wikibase_item", "titles": "|".join(titles)})
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": AGENT["User-Agent"]}), timeout=60) as f:
        d = json.load(f)["query"]
    alias = {r["from"]: r["to"] for r in d.get("redirects", [])} | {n["from"]: n["to"] for n in d.get("normalized", [])}
    found = {p["title"]: p["pageprops"]["wikibase_item"] for p in d["pages"].values() if "pageprops" in p}
    out = {}
    for t in titles:
        u = t
        while u in alias:
            u = alias[u]
        if u not in found:
            raise SystemExit(f"no Wikipedia article or Wikidata item for {t!r}")
        out[t] = found[u]
    return out


def point(c: str) -> tuple[float, float] | None:
    m = re.match(r"Point\(([-\d.eE]+) ([-\d.eE]+)\)", c)
    return (float(m[1]), float(m[2])) if m else None


def clean(name: str) -> str:
    """ "Jama Masjid (Delhi)" → "Jama Masjid"."""
    return re.sub(r"\s*\([^)]*\)", "", name).strip()


def main() -> None:
    cache = Path(sys.argv[1])
    cache.mkdir(parents=True, exist_ok=True)
    shapes = [Shape(s["rings"]) for s in load_interim("india_boundaries")["states"]]
    items: dict[str, dict] = {}

    def add(r: dict, kind: str | None) -> dict | None:
        ll = point(r["c"])
        if not ll:
            return None
        q = r["i"].rsplit("/", 1)[1]
        it = items.setdefault(q, {"id": q, "name": r["iLabel"], "lon": ll[0], "lat": ll[1], "sitelinks": int(r["links"]),
                                  "kind": None, "en": False, "asi": "", "labels": set(), "title": ""})
        if kind and it["kind"] is None:
            it["kind"] = kind
        it["en"] |= bool(r.get("w"))
        if r.get("w") and not it["title"]:
            it["title"] = urllib.parse.unquote(r["w"].rsplit("/wiki/", 1)[1]).replace("_", " ")
        it["asi"] = it["asi"] or r.get("asi", "")
        return it

    for kind, classes in KINDS.items():  # in order, so the first kind matched wins
        for cls in classes:
            path, cls = ("", cls[1:]) if cls.startswith("!") else ("/wdt:P279*", cls)
            for country in COUNTRIES:
                rows = query(f"{kind}-{cls}-{country}", CLASS_QUERY.format(path=path, cls=cls, country=country), cache)
                print(f"{kind} {cls} {COUNTRIES[country]}: {len(rows)} rows")
                for r in rows:
                    add(r, kind)
    rows = query("asi", ASI_QUERY, cache)
    print(f"ASI monuments: {len(rows)} rows")
    for r in rows:
        it = add(r, None)
        if it and r.get("tLabel"):
            it["labels"].add(r["tLabel"].lower())
    whs = {r["i"].rsplit("/", 1)[1] for r in query("whs", WHS_QUERY, cache)}

    with open(HERE / "circuits.csv", encoding="utf-8", newline="") as f:
        circuits = list(csv.DictReader(f))
    qid = wikipedia_items(sorted({r["title"] for r in circuits}))
    rows = query("circuits", ITEMS_QUERY.format(ids=" ".join("wd:" + q for q in sorted(set(qid.values())))), cache)
    for r in rows:
        add(r, "temple")["en"] = True  # a circuit member was found by its English article
    names = {qid[r["title"]]: r["name"] for r in circuits if r["name"]}
    kinds = {qid[r["title"]]: r["kind"] for r in circuits if r["kind"]}
    member: dict[str, list[str]] = {}
    for r in circuits:
        member.setdefault(qid[r["title"]], []).append(r["circuit"])
    for q in member:
        if q not in items:
            raise SystemExit(f"circuit member {q} has no position in Wikidata")

    keep = []
    for it in items.values():
        name = clean(it["name"].replace("_", " "))
        if re.fullmatch(r"Q\d+", it["name"]) or not re.search(r"[A-Za-z]", name):
            name = clean(it["title"])
        if not re.search(r"[A-Za-z]", name) or it["id"] in LEAVE_OUT:
            continue
        if not (it["en"] or it["asi"]):
            continue
        if not any(s.contains(it["lon"], it["lat"]) for s in shapes):
            continue
        kind = kinds.get(it["id"]) or it["kind"]
        if kind is None:
            kind = next((k for word, k in LABEL_KIND if any(word in label for label in it["labels"])), "monument")
        if kind == "church" and ASHRAM.search(name):
            kind = "ashram"
        keep.append({"id": it["id"], "name": names.get(it["id"], name), "kind": kind, "lon": round(it["lon"], 5),
                     "lat": round(it["lat"], 5), "sitelinks": it["sitelinks"], "en": int(it["en"]), "asi": it["asi"],
                     "whs": int(it["id"] in whs), "circuits": " ".join(member.get(it["id"], []))})
    keep.sort(key=lambda s: (-s["sitelinks"], s["name"], s["id"]))
    cols = ["id", "name", "kind", "lon", "lat", "sitelinks", "en", "asi", "whs", "circuits"]
    with open(HERE / "sites.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, cols, lineterminator="\n")
        w.writeheader()
        w.writerows(keep)
    from collections import Counter
    print(f"→ sites.csv: {len(keep)}", Counter(s["kind"] for s in keep).most_common())


if __name__ == "__main__":
    main()
