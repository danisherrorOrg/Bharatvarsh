"""One-off: India's named peaks and mountain passes from Wikidata → peaks.csv and passes.csv. Not part of the pipeline.

  uv run python data/manual/mountains/make_mountains.py <cache folder>

The query answers are saved in the cache folder as <class>-<country>.csv and read from there when present: the Wikidata
Query Service sometimes allows one query a minute, and there are eight.

Needs data/interim/india_boundaries.json, because "in India" means inside India's official outline (all of Jammu and
Kashmir, Ladakh with Gilgit-Baltistan and Aksai Chin, and Arunachal Pradesh), never Wikidata's country. A summit on
the border (Kangchenjunga, on the line with Nepal) is kept when Wikidata lists India among its countries and it lies
within BORDER_KM of the outline.

peaks.csv: every mountain, hill or volcano (Q8502 and its subclasses) with a height and an article in the English
Wikipedia, so the map shows the summits people have written about rather than every named spot height.
passes.csv: every mountain pass (Q133056 and subclasses) with an article in the English Wikipedia; height if given.
Wikidata is CC0. Heights are Wikidata's, except where FIX gives the published one.
"""

from __future__ import annotations

import csv
import math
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
AGENT = {"User-Agent": "open-data-pipeline/0.1", "Accept": "text/csv"}
CLASSES = {"peak": "Q8502", "pass": "Q133056"}
# Countries Wikidata may give a place inside India's official outline: India, Pakistan (Gilgit-Baltistan and PoK),
# China (Aksai Chin), Nepal (summits on the line).
COUNTRIES = {"Q668": "India", "Q843": "Pakistan", "Q148": "China", "Q837": "Nepal"}
QUERY = """SELECT ?i ?iLabel ?c ?elev ?w WHERE {{
  ?i wdt:P31/wdt:P279* wd:{cls}; wdt:P17 wd:{country}; wdt:P625 ?c .
  OPTIONAL {{ ?w schema:about ?i; schema:isPartOf <https://en.wikipedia.org/> . }}
  OPTIONAL {{ ?i p:P2044/psn:P2044/wikibase:quantityAmount ?elev . }}
  SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }}
}}"""
BORDER_KM = 5.0
# Wikidata ids whose height there is wrong (checked 2026-12-22): id → (metres, where the published height is).
FIX = {
    "Q485550": (2695, "https://en.wikipedia.org/wiki/Anamudi"),  # Wikidata: 2,236 m
    "Q547332": (3930, "https://en.wikipedia.org/wiki/Shipki_La"),  # Wikidata: 5,669 m, the height of Muling La
    "Q86664879": (5799, "https://en.wikipedia.org/wiki/Umling_La"),  # Wikidata: 5,640 m
}
# Positions changed by hand in passes.csv (2026-12-23): Shipki La and Tamhini Ghat have those of their Wikipedia articles (Wikidata had
# Bhor Ghat's for Tamhini). Khambatki Ghat is left out: Wikidata and Wikipedia both give it Amba Ghat's position, far from Khandala tehsil, where it is.


# Positions that Wikidata has wrong, by hand in peaks.csv: Rajmahal Hills (Q3418009), which it puts in Bihar (87.0, 25.0);
# https://en.wikipedia.org/wiki/Rajmahal_Hills has 25.132 N, 87.617 E in Jharkhand.


def query(cls: str, country: str, cache: Path) -> list[dict]:
    saved = cache / f"{cls}-{country}.csv"
    if saved.exists():
        return list(csv.DictReader(saved.read_text(encoding="utf-8").splitlines()))
    url = WIKIDATA + "?" + urllib.parse.urlencode({"query": QUERY.format(cls=cls, country=country)})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=120) as f:
                text = f.read().decode("utf-8")
            if not text.startswith("i,"):
                raise OSError(f"not a CSV answer: {text[:80]!r}")
            saved.write_text(text, encoding="utf-8")
            time.sleep(61)
            return list(csv.DictReader(text.splitlines()))
        except OSError:
            if attempt == 2:
                raise
            time.sleep(61)
    return []


def clean(name: str) -> str:
    """ "Takling La (Pass)" → "Takling La"; "Cho La, Sikkim" → "Cho La"."""
    name = re.sub(r"\s*\([^)]*\)", "", name)
    return re.sub(r",\s*[A-Z][a-z]+( [A-Z][a-z]+)?$", "", name).strip()


def near_km(lon: float, lat: float, rings: list, km: float) -> bool:
    """True if the point is within km of a ring's edge (equirectangular, fine at this distance)."""
    kx, ky = 111.32 * math.cos(math.radians(lat)), 110.57
    pad = km / 100.0
    for ring in rings:
        for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]):
            if min(ax, bx) - pad > lon or max(ax, bx) + pad < lon or min(ay, by) - pad > lat or max(ay, by) + pad < lat:
                continue
            px, py, qx, qy = (ax - lon) * kx, (ay - lat) * ky, (bx - lon) * kx, (by - lat) * ky
            dx, dy = qx - px, qy - py
            t = 0.0 if dx == dy == 0 else max(0.0, min(1.0, -(px * dx + py * dy) / (dx * dx + dy * dy)))
            if math.hypot(px + t * dx, py + t * dy) <= km:
                return True
    return False


def main() -> None:
    cache = Path(sys.argv[1])
    cache.mkdir(parents=True, exist_ok=True)
    states = load_interim("india_boundaries")["states"]
    shapes = [Shape(s["rings"]) for s in states]
    rings = [r for s in states for r in s["rings"]]
    for kind, cls in CLASSES.items():
        items: dict[str, dict] = {}
        for country in COUNTRIES:
            rows = query(cls, country, cache)
            print(f"{kind} {COUNTRIES[country]}: {len(rows)} rows")
            for r in rows:
                m = re.match(r"Point\(([-\d.eE]+) ([-\d.eE]+)\)", r["c"])
                if not m:
                    continue
                q = r["i"].rsplit("/", 1)[1]
                it = items.setdefault(q, {"id": q, "name": r["iLabel"], "lon": float(m[1]), "lat": float(m[2]),
                                          "elev_m": None, "en": False, "india": False})
                if r["elev"]:
                    it["elev_m"] = max(it["elev_m"] or 0, float(r["elev"]))
                it["en"] |= bool(r["w"])
                it["india"] |= country == "Q668"
        keep = []
        for it in items.values():
            if not it["en"] or re.fullmatch(r"Q\d+", it["name"]):
                continue
            if kind == "peak" and it["elev_m"] is None and it["id"] not in FIX:
                continue
            if not any(s.contains(it["lon"], it["lat"]) for s in shapes):
                if not (it["india"] and near_km(it["lon"], it["lat"], rings, BORDER_KM)):
                    continue
            if it["id"] in FIX:
                it["elev_m"] = FIX[it["id"]][0]
            keep.append(it)
        keep.sort(key=lambda it: (-(it["elev_m"] or 0), it["name"]))
        out = HERE / ("peaks.csv" if kind == "peak" else "passes.csv")
        with open(out, "w", encoding="utf-8", newline="") as f:
            w = csv.writer(f, lineterminator="\n")
            w.writerow(["id", "name", "lon", "lat", "elev_m"])
            for it in keep:
                w.writerow([it["id"], clean(it["name"]), round(it["lon"], 5), round(it["lat"], 5),
                            "" if it["elev_m"] is None else round(it["elev_m"])])
        print(f"→ {out.name}: {len(keep)}")


if __name__ == "__main__":
    main()
