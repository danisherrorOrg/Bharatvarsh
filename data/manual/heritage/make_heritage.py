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

Pilgrimage (made by hand; sources in data/manual/README.md): circuits.csv defines the circuits (with the Wikipedia
article each one's members come from); pilgrimage.csv lists their members, and with an empty circuit the other places of
the pilgrimage list that must be on the map, by English Wikipedia title. Their Wikidata items are looked up and added if
missing. A row's `name` and `kind`, where given, replace Wikidata's (Takht Kesgarh Sahib's item is the fort around it;
a sacred town, confluence or hill is a `place`). The position is Wikidata's, else the article's (Wikipedia's coordinates),
else the row's `lon`/`lat` (with `position_source`). divya_desams.csv is written here from the table of
https://en.wikipedia.org/wiki/Divya_Desam (each temple's link, and the table's coordinates where it has no article).
A member with no position, or outside India's official outline (Muktinath, in Nepal), is written to unmapped.csv
with the reason; the map names it in the circuit's list without a point.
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
# Divya Desams that are not on Earth (the last two of the 108, https://en.wikipedia.org/wiki/Divya_Desam).
CELESTIAL = {"Kshir Sagar", "Vaikunta"}
# Left out by hand (checked 2026-12-22): id → why. Wikidata's "dissolved, abolished or demolished date" (P576) is not
# used for this, because it is also set on buildings that stand (Immaculate Conception Cathedral, Puducherry; Vishalgad).
LEAVE_OUT = {
    "Q1398404": "the chariot of Dhamrai, near Dhaka in Bangladesh (https://en.wikipedia.org/wiki/Dhamrai_Rathayatra)",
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
  ?i wikibase:sitelinks ?links . OPTIONAL {{ ?i wdt:P625 ?c }}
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


def wikipedia_pages(titles: list[str]) -> dict[str, dict]:
    """English Wikipedia title → {"title", "qid", "lon", "lat"} (following redirects; lon/lat None without coordinates)."""
    out = {}
    for k in range(0, len(titles), 50):
        part = titles[k:k + 50]
        url = WIKIPEDIA + "?" + urllib.parse.urlencode({"action": "query", "format": "json", "redirects": 1,
                                                        "prop": "pageprops|coordinates", "ppprop": "wikibase_item",
                                                        "colimit": "max", "titles": "|".join(part)})
        for attempt in range(5):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": AGENT["User-Agent"]}), timeout=60) as f:
                    d = json.load(f)["query"]
                break
            except (OSError, ValueError):
                if attempt == 4:
                    raise
                time.sleep(30)
        time.sleep(2)
        alias = {r["from"]: r["to"] for r in d.get("redirects", [])} | {n["from"]: n["to"] for n in d.get("normalized", [])}
        pages = {p["title"]: p for p in d["pages"].values()}
        for t in part:
            u = t
            while u in alias:
                u = alias[u]
            p = pages.get(u, {})
            if "pageprops" not in p:
                raise SystemExit(f"no Wikipedia article or Wikidata item for {t!r}")
            c = (p.get("coordinates") or [{}])[0]
            out[t] = {"title": u, "qid": p["pageprops"]["wikibase_item"], "lon": c.get("lon"), "lat": c.get("lat")}
    return out


def divya_desams(cache: Path) -> list[dict]:
    """The rows of the Divya Desam table: number, the temple's article (or ""), its name, the table's coordinates."""
    saved = cache / "divya_desam.wikitext"
    if not saved.exists():
        url = WIKIPEDIA + "?" + urllib.parse.urlencode({"action": "parse", "page": "Divya Desam", "prop": "wikitext|revid",
                                                        "format": "json", "redirects": 1})
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": AGENT["User-Agent"]}), timeout=60) as f:
            d = json.load(f)["parse"]
        saved.write_text(f"revid {d['revid']}\n" + d["wikitext"]["*"], encoding="utf-8")
    text = saved.read_text(encoding="utf-8")
    table = text[text.index("{|"):text.index("|}")]
    rows, no = [], None
    for block in table.split("\n|-")[1:]:
        cells = [c.strip() for c in re.split(r"\n\|", "\n" + block.strip())[1:]]
        num = re.fullmatch(r'(?:rowspan="?\d+"?\s*\|)?\s*(\d+)', cells[0]) if cells else None
        if num:
            no = num[1]
        elif cells and cells[0].startswith("[[") and no:  # another shrine of the same Divya Desam (a rowspan row)
            cells = [no] + cells
        else:
            continue
        cells[0] = no
        if len(cells) < 3:
            continue
        link = re.search(r"\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]", cells[1])
        coord = re.search(r"\{\{coord\|\s*([-\d.]+)\s*\|\s*([-\d.]+)", cells[2], re.I)
        name = link[2] or link[1] if link else re.sub(r"[\[\]']", "", cells[1])
        rows.append({"no": int(cells[0]), "title": link[1].strip() if link else "", "name": name.strip(),
                     "lon": coord[2] if coord else "", "lat": coord[1] if coord else ""})
    return rows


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

    circuit_ids = [r["id"] for r in csv.DictReader(open(HERE / "circuits.csv", encoding="utf-8", newline=""))]
    with open(HERE / "pilgrimage.csv", encoding="utf-8", newline="") as f:
        members = list(csv.DictReader(f))
    dd = divya_desams(cache)
    with open(HERE / "divya_desams.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, ["no", "title", "name", "lon", "lat"], lineterminator="\n")
        w.writeheader()
        w.writerows(dd)
    print(f"Divya Desam table: {len(dd)} rows")
    members += [{"circuit": "divya_desam", "title": r["title"], "name": "" if r["title"] else r["name"], "kind": "",
                 "lon": r["lon"], "lat": r["lat"], "position_source": "https://en.wikipedia.org/wiki/Divya_Desam"} for r in dd]
    unknown = {r["circuit"] for r in members if r["circuit"]} - set(circuit_ids)
    if unknown:
        raise SystemExit(f"pilgrimage.csv names unknown circuits: {sorted(unknown)}")
    pages = wikipedia_pages(sorted({r["title"] for r in members if r["title"]}))
    qids = sorted({p["qid"] for p in pages.values()})
    import hashlib
    tag = hashlib.sha1(" ".join(qids).encode()).hexdigest()[:8]
    found = {r["i"].rsplit("/", 1)[1]: r for r in query(f"members-{tag}", ITEMS_QUERY.format(ids=" ".join("wd:" + q for q in qids)), cache)}
    names, kinds, member, unmapped = {}, {}, {}, []
    for r in members:
        page = pages.get(r["title"]) if r["title"] else None
        q = page["qid"] if page else "h-" + re.sub(r"[^a-z0-9]+", "-", r["name"].lower()).strip("-")
        hit = found.get(q)
        if q not in items:
            ll = point(hit["c"]) if hit and hit.get("c") else None
            if not ll and page and page["lon"] is not None:
                ll = (page["lon"], page["lat"])
            if not ll and r["lon"]:
                ll = (float(r["lon"]), float(r["lat"]))
            if not ll:
                why = "a celestial abode, not a place on Earth" if r["title"] in CELESTIAL else "no published position"
                unmapped.append({"circuit": r["circuit"], "name": r["name"] or r["title"], "why": why})
                continue
            label = hit["iLabel"] if hit and hit.get("iLabel") else (r["name"] or r["title"])
            add({"i": "x/" + q, "iLabel": label, "c": f"Point({ll[0]} {ll[1]})", "links": hit["links"] if hit else 0,
                 "asi": hit.get("asi", "") if hit else "", "w": "x/wiki/" + (page["title"] if page else "")}, None)
            items[q]["title"] = page["title"] if page else r["name"]
        items[q]["en"] = True  # on the pilgrimage list: kept whatever its class
        if r["name"]:
            names[q] = r["name"]
        if r["kind"]:
            kinds[q] = r["kind"]
        elif items[q]["kind"] is None:
            kinds.setdefault(q, "temple")
        if r["circuit"] not in member.setdefault(q, []) and r["circuit"]:
            member[q].append(r["circuit"])
    for q, cs in member.items():  # every member is on the pilgrimage list (`listed`); cs: its circuits
        it = items[q]
        if not any(s.contains(it["lon"], it["lat"]) for s in shapes):
            unmapped += [{"circuit": c, "name": names.get(q) or clean(it["name"]), "why": "outside India's official boundary"} for c in cs]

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
                     "whs": int(it["id"] in whs), "circuits": " ".join(member.get(it["id"], [])),
                     "listed": int(it["id"] in member)})
    keep.sort(key=lambda s: (-s["sitelinks"], s["name"], s["id"]))
    cols = ["id", "name", "kind", "lon", "lat", "sitelinks", "en", "asi", "whs", "circuits", "listed"]
    with open(HERE / "sites.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, cols, lineterminator="\n")
        w.writeheader()
        w.writerows(keep)
    with open(HERE / "unmapped.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, ["circuit", "name", "why"], lineterminator="\n")
        w.writeheader()
        w.writerows(unmapped)
    from collections import Counter
    print(f"→ sites.csv: {len(keep)}", Counter(s["kind"] for s in keep).most_common())
    print(f"→ unmapped.csv: {len(unmapped)}", [(u["circuit"], u["name"], u["why"]) for u in unmapped])


if __name__ == "__main__":
    main()
