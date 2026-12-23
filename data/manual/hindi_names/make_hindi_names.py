"""One-off: Hindi names of places on the map, from Wikidata's Hindi labels → districts, places and rivers.csv. Not part of
the pipeline.

  uv run python data/manual/hindi_names/make_hindi_names.py <cache folder>

The query answers are saved in the cache folder and read from there when present.

districts.csv: every district of India (Q1149652) with a Hindi label, with its state's ISO 3166-2 code.
places.csv: the Hindi label of each place that other extracts here list by its Wikidata id (stations, peaks, passes,
dams, falls, heritage sites, parks, zoos), and of each town in data/interim/geonames_cities.json by its GeoNames id (P1566).
rivers.csv: rivers of India (Q4022) by English label; a name whose rivers have different Hindi labels is left out.
Only labels in Devanagari are kept, without a word in brackets. Wikidata is CC0.
"""

from __future__ import annotations

import csv
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
MANUAL = HERE.parent
sys.path.insert(0, str(HERE.parents[2]))
from pipeline.core.store import load_interim  # noqa: E402

WIKIDATA = "https://query.wikidata.org/sparql"
AGENT = {"User-Agent": "open-data-pipeline/0.1", "Accept": "text/csv"}
DISTRICTS = """SELECT DISTINCT ?i ?en ?hi ?iso WHERE {
  ?i wdt:P31 wd:Q1149652; wdt:P131+ ?s; rdfs:label ?hi, ?en . ?s wdt:P300 ?iso .
  FILTER(LANG(?hi) = "hi") FILTER(LANG(?en) = "en") FILTER(STRSTARTS(?iso, "IN-")) }"""
RIVERS = """SELECT DISTINCT ?i ?en ?hi WHERE {
  ?i wdt:P31 wd:Q4022; wdt:P17 wd:Q668; rdfs:label ?hi, ?en . FILTER(LANG(?hi) = "hi") FILTER(LANG(?en) = "en") }"""
BY_ID = 'SELECT ?i ?hi WHERE {{ VALUES ?i {{ {ids} }} ?i rdfs:label ?hi . FILTER(LANG(?hi) = "hi") }}'
BY_GEONAMES = 'SELECT ?i ?hi WHERE {{ VALUES ?i {{ {ids} }} ?p wdt:P1566 ?i; rdfs:label ?hi . FILTER(LANG(?hi) = "hi") }}'
BATCH = 1500
SMALL_TOWNS = ["1274406", "1264491"]  # pipeline/build/towns.py SMALL: Cherrapunji, Mahabaleshwar


def query(name: str, sparql: str, cache: Path) -> list[dict]:
    saved = cache / f"{name}.csv"
    if not saved.exists():
        body = urllib.parse.urlencode({"query": sparql}).encode()
        for attempt in range(4):
            try:
                with urllib.request.urlopen(urllib.request.Request(WIKIDATA, body, AGENT), timeout=90) as f:
                    text = f.read().decode("utf-8")
                if not text.startswith("i,"):
                    raise OSError(f"not a CSV answer: {text[:80]!r}")
                saved.write_text(text, encoding="utf-8")
                break
            except OSError as e:
                if attempt == 3:
                    raise
                print(f"  {name}: {e}; waiting")
                time.sleep(61)
        time.sleep(2)
    return list(csv.DictReader(saved.read_text(encoding="utf-8").splitlines()))


def hindi(label: str) -> str | None:
    label = re.sub(r"\s*([(,].*|रिवर)$", "", label).strip()
    return label if re.search(r"[\u0900-\u097F]", label) and not re.search(r"[A-Za-z]", label) else None


def write(name: str, columns: list[str], rows) -> None:
    rows = sorted(rows)
    with open(HERE / name, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(columns)
        w.writerows(rows)
    print(f"→ {name}: {len(rows)}")


def ids_in_extracts() -> list[str]:
    found = set()
    for folder in ("transport", "mountains", "water_bodies", "heritage", "nature"):
        for path in sorted((MANUAL / folder).glob("*.csv")):
            with open(path, encoding="utf-8", newline="") as f:
                for r in csv.DictReader(f):
                    for col in ("id", "wikidata"):
                        if re.fullmatch(r"Q\d+", r.get(col) or ""):
                            found.add(r[col])
    return sorted(found, key=lambda q: int(q[1:]))


def main() -> None:
    cache = Path(sys.argv[1])
    cache.mkdir(parents=True, exist_ok=True)
    out = set()
    for r in query("districts", DISTRICTS, cache):
        hi = hindi(r["hi"])
        if hi:
            en = re.sub(r"\s+district$", "", re.sub(r"\s*\(.*\)", "", r["en"]), flags=re.I).strip()
            out.add((r["iso"], en, re.sub(r"\s*(ज़िला|जिला|ज़िला|जनपद)$", "", hi).strip(), r["i"].rsplit("/", 1)[1]))
    write("districts.csv", ["state", "name", "hi", "wikidata"], out)

    out, ids = {}, ids_in_extracts()
    for k in range(0, len(ids), BATCH):
        for r in query(f"places{k // BATCH}", BY_ID.format(ids=" ".join(f"wd:{q}" for q in ids[k:k + BATCH])), cache):
            out[r["i"].rsplit("/", 1)[1]] = hindi(r["hi"])
    towns = [str(p["id"]) for p in load_interim("geonames_cities")["places"]]
    towns += SMALL_TOWNS
    for k in range(0, len(towns), BATCH):
        for r in query(f"towns{k // BATCH}", BY_GEONAMES.format(ids=" ".join(f'"{g}"' for g in towns[k:k + BATCH])), cache):
            out.setdefault(r["i"], hindi(r["hi"]))
    write("places.csv", ["id", "hi"], ((i, hi) for i, hi in out.items() if hi))

    names: dict[str, set] = {}
    for r in query("rivers", RIVERS, cache):
        hi = hindi(r["hi"])
        if hi:
            en = re.sub(r"\s+River$", "", re.sub(r"\s*[(,].*$", "", r["en"])).strip()
            names.setdefault(en, set()).add(re.sub(r"\s*नदी$", "", hi).strip())
    write("rivers.csv", ["name", "hi"], ((n, his.pop()) for n, his in names.items() if len(his) == 1))


if __name__ == "__main__":
    main()
