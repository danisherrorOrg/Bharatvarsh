"""One-off: place and check the hand-made list of major factories and industrial centres → positions.csv. Not part of the
pipeline.

  uv run python data/manual/industry/make_positions.py <cache folder>

centres_list.csv names, for each site, a Wikipedia article for its position (the plant's own article where it has one
with a coordinate, else the town it stands in) and an article that says what is made there, with a keyword that must
appear in it (a car plant: its town's name in the maker's article; a cement centre: "cement" in the town's article).
This script asks the English Wikipedia's API (https://www.mediawiki.org/wiki/API:Coordinates and
https://www.mediawiki.org/wiki/Extension:TextExtracts) for both, and writes positions.csv with the coordinate and the two
URLs. A row whose position page has no coordinate, or whose evidence page lacks the keyword, is left out and printed, so
nothing on the map rests on a claim that was not found on its page. The answers are kept in the cache folder.
Wikipedia: CC BY-SA 4.0.
"""

from __future__ import annotations

import csv
import json
import sys
import time
import urllib.parse
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
API = "https://en.wikipedia.org/w/api.php"
AGENT = {"User-Agent": "open-data-pipeline/0.1"}
WIKI = "https://en.wikipedia.org/wiki/"


def ask(params: dict, cache: Path) -> dict:
    key = urllib.parse.quote("_".join(f"{k}={v}" for k, v in sorted(params.items())), safe="")[:200]
    saved = cache / f"{key}.json"
    if saved.exists():
        return json.loads(saved.read_text())
    url = API + "?" + urllib.parse.urlencode({**params, "format": "json", "formatversion": 2, "redirects": 1})
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=60) as r:
                data = json.loads(r.read())
            break
        except urllib.error.HTTPError as e:
            if e.code != 429 or attempt == 5:
                raise
            time.sleep(10 * (attempt + 1))  # the API asks scripts to slow down
    saved.write_text(json.dumps(data))
    time.sleep(1.5)
    return data


def page(title: str, cache: Path) -> dict:
    d = ask({"action": "query", "prop": "coordinates|extracts", "explaintext": 1, "titles": title}, cache)
    p = d["query"]["pages"][0]
    return {"title": p.get("title", title), "missing": p.get("missing", False), "coords": p.get("coordinates") or [],
            "text": p.get("extract") or ""}


def main(cache: Path) -> None:
    cache.mkdir(parents=True, exist_ok=True)
    with open(HERE / "centres_list.csv", encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    out, dropped = [], []
    for r in rows:
        pos, ev = page(r["position_page"], cache), page(r["evidence_page"], cache)
        if pos["missing"] or not pos["coords"]:
            dropped.append((r["name"], f"no coordinate on {r['position_page']}"))
            continue
        if ev["missing"] or r["keyword"].lower() not in ev["text"].lower():
            dropped.append((r["name"], f"'{r['keyword']}' not in {r['evidence_page']}"))
            continue
        c = pos["coords"][0]
        out.append({"type": r["type"], "name": r["name"], "state": r["state"], "lat": round(c["lat"], 5), "lon": round(c["lon"], 5),
                    "position_source": WIKI + pos["title"].replace(" ", "_"),
                    "evidence": WIKI + ev["title"].replace(" ", "_")})
    with open(HERE / "positions.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(out[0]), lineterminator="\n")
        w.writeheader()
        w.writerows(out)
    print(f"→ positions.csv: {len(out)} of {len(rows)}")
    for name, why in dropped:
        print(f"  left out {name}: {why}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(Path(sys.argv[1]))
