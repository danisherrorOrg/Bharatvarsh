"""One-off: every railway station of India that Wikidata knows → stations.csv. Not part of the pipeline.

  uv run python data/manual/services/make_stations.py

Needs data/interim/india_boundaries.json, because "in India" means inside India's official outline, never a country tag.

Queries the Wikidata Query Service (https://query.wikidata.org/, CC0) for every item with an Indian Railways station code
(P5696) and a position, whether or not a Wikipedia has an article on it: data/manual/transport/stations.csv, the stations
drawn on the map, holds only those with an article, less than half. Left out: a station whose state of use (P5817) is given
as anything but "in use" (being built, abandoned, closed), and one that was dissolved or closed (P576, P3999).
"""

from __future__ import annotations

import csv
import io
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2]))
from pipeline.core.geo import Shape  # noqa: E402
from pipeline.core.store import load_interim  # noqa: E402

IN_USE = "http://www.wikidata.org/entity/Q55654238"
QUERY = """SELECT ?s ?sLabel ?code ?c ?use ?end WHERE { ?s wdt:P5696 ?code; wdt:P625 ?c.
OPTIONAL { ?s wdt:P5817 ?use } OPTIONAL { ?s wdt:P3999|wdt:P576 ?end }
SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }"""


def main() -> None:
    url = "https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"query": QUERY})
    req = urllib.request.Request(url, headers={"Accept": "text/csv", "User-Agent": "map-data-script/1.0"})
    rows = list(csv.DictReader(io.StringIO(urllib.request.urlopen(req, timeout=120).read().decode())))
    closed = {r["s"] for r in rows if r["end"] or r["use"] not in ("", IN_USE)}
    india = [Shape([[tuple(p) for p in ring] for ring in s["rings"]]) for s in load_interim("india_boundaries")["states"]]
    out: dict[str, list] = {}
    outside = 0
    for r in rows:
        m = re.fullmatch(r"Point\((\S+) (\S+)\)", r["c"])
        qid = r["s"].rsplit("/", 1)[1]
        if r["s"] in closed or not m or qid in out:
            continue
        lon, lat = float(m[1]), float(m[2])
        if not any(s.contains(lon, lat) for s in india):
            outside += 1
            continue
        out[qid] = [qid, r["sLabel"], r["code"], f"{lon:.5f}", f"{lat:.5f}"]
    with open(HERE / "stations.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["id", "name", "code", "lon", "lat"])
        w.writerows(sorted(out.values(), key=lambda r: int(r[0][1:])))
    print(f"{len(out)} stations; {len(closed)} not in use, {outside} outside India's outline")


if __name__ == "__main__":
    main()
