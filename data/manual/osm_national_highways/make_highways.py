"""One-off: National Highway positions from OpenStreetMap (Overpass API) → highways.csv. Not part of the pipeline.

  python3 make_highways.py fetch <empty folder>     download 4° × 5° tiles (skips tiles already there; rerun to fill gaps)
  python3 make_highways.py make <folder> highways.csv

Each way of class motorway/trunk/primary/secondary whose `ref` has a current National Highway number gives its centre
point, rounded to 0.01° (~1 km); equal rows are kept once.
"""

import csv
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

# overpass-api.de and overpass.private.coffee mostly answered 502 or timed out in December 2026.
APIS = ["https://maps.mail.ru/osm/tools/overpass/api/interpreter"]
QUERY = ('[out:csv(::id,ref,::lat,::lon;true;"|")][timeout:120];'
         'way["highway"~"^(motorway|trunk|primary|secondary)$"]["ref"~"NH"]({},{},{},{});out center;')
TILES = [(la, lo) for la in range(6, 38, 4) for lo in range(68, 98, 5)]  # India's window: 6-38° N, 68-98° E


def refs(text: str) -> list[str]:
    """NH numbers in an OSM ref ("NH44;NH-48;SH25" → NH44, NH48). "Old NH7" is a former number: skipped."""
    found = (re.fullmatch(r"NH[ -]?(\d+[A-Z]*)", t.strip()) for t in re.split(r"[;:,/]", text))
    return [f"NH{m[1]}" for m in found if m]


def fetch(folder: Path) -> None:
    for la, lo in TILES:
        out = folder / f"nh_{la}_{lo}.csv"
        if out.exists():
            continue
        body = urllib.parse.urlencode({"data": QUERY.format(la, lo, la + 4, lo + 5)}).encode()
        for api in APIS:
            req = urllib.request.Request(api, data=body, headers={"User-Agent": "open-data-pipeline/0.1"})
            try:
                data = urllib.request.urlopen(req, timeout=150).read()
            except OSError as e:
                print(out.name, "failed:", e, flush=True)
                continue
            finally:
                time.sleep(2)
            if data.startswith(b"@id") and b"rror" not in data[:3000]:
                out.write_bytes(data)
                print(out.name, data.count(b"\n") - 1, flush=True)
                break


def make(folder: Path, dest: Path) -> None:
    missing = [t for t in TILES if not (folder / f"nh_{t[0]}_{t[1]}.csv").exists()]
    if missing:
        raise SystemExit(f"tiles missing: {missing}")
    rows = set()
    for f in sorted(folder.glob("nh_*.csv")):
        for line in f.read_text(encoding="utf-8").splitlines()[1:]:
            _, ref, lat, lon = line.split("|")
            rows |= {(r, f"{float(lat):.2f}", f"{float(lon):.2f}") for r in refs(ref)}
    with open(dest, "w", encoding="utf-8", newline="") as f:
        csv.writer(f, lineterminator="\n").writerows([("ref", "lat", "lon"), *sorted(rows)])
    print(len(rows), "points,", len({r[0] for r in rows}), "highways")


if __name__ == "__main__":
    if sys.argv[1] == "fetch":
        fetch(Path(sys.argv[2]))
    else:
        make(Path(sys.argv[2]), Path(sys.argv[3]))
