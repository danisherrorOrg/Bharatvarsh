"""One-off: India's main canals and named waterfalls from OpenStreetMap → canals.csv and waterfalls.csv. Not part of the
pipeline.

  uv run --with osmium python data/manual/water_bodies/make_canals.py <india-YYMMDD.osm.pbf>
  uv run python data/manual/water_bodies/make_canals.py heights <cache folder>     (after the first; rewrites waterfalls.csv)

Reads Geofabrik's India snapshot (https://download.geofabrik.de/asia/india/, ODbL, © OpenStreetMap contributors) with
pyosmium, a one-off tool outside the pipeline. Needs data/interim/india_boundaries.json: "in India" means inside India's
official outline.

canals.csv: ways tagged waterway=canal that have a name, joined end to end by name (the name in English if tagged). Pieces of
one name more than JOIN_KM apart are separate canals. A canal is kept from MIN_KM of mapped length, so the map shows the
main and branch canals (Indira Gandhi, Narmada, Sirhind, Upper Ganga …), not the distributaries of every village. Coded like
rivers.csv: whole 1/10,000 degrees (~11 m), a position and then steps; parts joined with "|"; simplified to about SIMPLIFY_M.
waterfalls.csv: every named natural=waterfall (or waterway=waterfall), at a point (a way at the middle of its nodes), with
its height in metres where tagged; the same name within 2 km is one fall. The `heights` step asks the Wikidata Query Service
(CC0) once for India's waterfalls with a height (P2048): a fall without one takes Wikidata's, from the item its `wikidata` tag
names, else from an item of the same name (without "falls"/"waterfall") within 3 km. `height_from` says which: osm or
wikidata. A height over 1,000 m is an altitude and is not used.
"""

from __future__ import annotations

import csv
import re
import sys
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2]))
sys.path.insert(0, str(HERE.parent / "transport"))
from make_transport import chain, coded, india, km, point, query, simplify  # noqa: E402

MIN_KM = 20.0
JOIN_KM = 15.0
SIMPLIFY_M = 60
GENERIC = re.compile(r"^(main|irrigation|branch|feeder|sub|minor|major|distributary|link|left|right)?\s*(canal|nala|nalla|drain|"
                     r"channel|feeder|minor|distributary|vaaikkal|kaluve)s?$", re.I)


def height(v: str | None) -> float | None:
    m = re.match(r"\s*([\d.]+)\s*(m|metres|meters)?\s*$", v or "")
    if not m:
        return None
    h = float(m.group(1))
    return h if 0 < h < 1500 else None


def main(pbf: Path) -> None:
    import osmium  # one-off tool: uv run --with osmium
    from osmium.filter import IdFilter, TagFilter

    inside = india()
    canal_ways, fall_ways = [], []
    for w in osmium.FileProcessor(str(pbf), osmium.osm.WAY).with_filter(
            TagFilter(("waterway", "canal"), ("natural", "waterfall"), ("waterway", "waterfall"))):
        t = w.tags
        name = t.get("name:en") or t.get("name")
        if not name:
            continue
        refs = [n.ref for n in w.nodes]
        if t.get("waterway") == "canal":
            canal_ways.append((name.strip(), refs))
        else:
            fall_ways.append((f"w{w.id}", dict(t), refs))
    need = {n for _, refs in canal_ways for n in refs} | {n for _, _, refs in fall_ways for n in refs}
    pos, fall_nodes = {}, []
    for f in (IdFilter(need), TagFilter(("natural", "waterfall"), ("waterway", "waterfall"))):
        for nd in osmium.FileProcessor(str(pbf), osmium.osm.NODE).with_filter(f):
            if nd.id in need:
                pos[nd.id] = (nd.location.lon, nd.location.lat)
            t = nd.tags
            if (t.get("natural") == "waterfall" or t.get("waterway") == "waterfall") and (t.get("name:en") or t.get("name")):
                fall_nodes.append((f"n{nd.id}", dict(t), (nd.location.lon, nd.location.lat)))
    print(f"{len(canal_ways)} named canal ways, {len(fall_nodes) + len(fall_ways)} named falls", flush=True)

    tol = SIMPLIFY_M / 110_570
    by_name = defaultdict(list)
    for name, refs in canal_ways:
        if not GENERIC.match(name):
            by_name[name].append(refs)
    canals = []
    for name, ways in by_name.items():
        lines = [[pos[r] for r in refs if r in pos] for refs in chain([list(w) for w in ways])]
        lines = [l for l in lines if len(l) >= 2]
        # pieces of one name far apart are different canals: group by distance between their ends
        groups: list[list] = []
        for l in sorted(lines, key=len, reverse=True):
            for g in groups:
                if min(km(a, b) for a in (l[0], l[-1]) for m in g for b in (m[0], m[-1])) <= JOIN_KM:
                    g.append(l)
                    break
            else:
                groups.append([l])
        for g in groups:
            length = sum(km(a, b) for l in g for a, b in zip(l, l[1:]))
            pts = [p for l in g for p in l]
            if length < MIN_KM or 2 * sum(inside(*p) for p in pts[:: max(1, len(pts) // 40)]) < len(pts[:: max(1, len(pts) // 40)]):
                continue
            canals.append({"name": name, "length_km": round(length, 1),
                           "parts": "|".join(coded(simplify(l, tol)) for l in sorted(g, key=len, reverse=True))})
    canals.sort(key=lambda c: (-c["length_km"], c["name"]))
    with open(HERE / "canals.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["name", "length_km", "parts"], lineterminator="\n")
        w.writeheader()
        w.writerows(canals)
    print(f"→ canals.csv: {len(canals)}", flush=True)

    falls = []
    for fid, t, ll in fall_nodes + [(i, t, None if not refs else tuple(
            sum(pos[r][k] for r in refs if r in pos) / max(1, sum(r in pos for r in refs)) for k in (0, 1))) for i, t, refs in fall_ways]:
        if ll is None or not inside(*ll):
            continue
        name = (t.get("name:en") or t.get("name")).strip()
        if any(f["name"].lower() == name.lower() and km(ll, (f["lon"], f["lat"])) < 2 for f in falls):
            continue
        falls.append({"id": fid, "name": name, "height_m": height(t.get("height")) or "", "wikidata": t.get("wikidata") or "",
                      "lon": round(ll[0], 5), "lat": round(ll[1], 5)})
    falls.sort(key=lambda f: (f["height_m"] == "", -(f["height_m"] or 0), f["name"]))
    with open(HERE / "waterfalls.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["id", "name", "height_m", "wikidata", "lon", "lat"], lineterminator="\n")
        w.writeheader()
        w.writerows(falls)
    print(f"→ waterfalls.csv: {len(falls)}", flush=True)


def bare(name: str) -> str:
    return re.sub(r"\b(water ?falls?|falls?|jalprapat|dhuandhar)\b|[^a-z ]", "", name.lower()).split("(")[0].strip()


def heights(cache: Path) -> None:
    cache.mkdir(parents=True, exist_ok=True)
    rows = query("waterfalls", """SELECT ?i ?iLabel ?h ?c WHERE {
  ?i wdt:P31/wdt:P279* wd:Q34038 ; wdt:P17 wd:Q668 ; wdt:P2048 ?h ; wdt:P625 ?c .
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}""", cache)
    wd = []
    for r in rows:
        ll, h = point(r["c"]), float(r["h"])
        if ll and 0 < h <= 1000:
            wd.append((r["i"].rsplit("/", 1)[1], bare(r["iLabel"]), ll, round(h)))
    by_id = {q: h for q, _, _, h in wd}
    with open(HERE / "waterfalls.csv", encoding="utf-8", newline="") as f:
        falls = list(csv.DictReader(f))
    added = 0
    for f in falls:
        f["height_from"] = "osm" if f["height_m"] else ""
        if f["height_m"]:
            continue
        h = by_id.get(f["wikidata"])
        if h is None:
            here, name = (float(f["lon"]), float(f["lat"])), bare(f["name"])
            h = next((h for _, n, ll, h in wd if n and n == name and km(here, ll) < 3), None)
        if h is not None:
            f["height_m"], f["height_from"] = float(h), "wikidata"
            added += 1
    falls.sort(key=lambda f: (f["height_m"] == "", -float(f["height_m"] or 0), f["name"]))
    with open(HERE / "waterfalls.csv", "w", encoding="utf-8", newline="") as out:
        w = csv.DictWriter(out, fieldnames=["id", "name", "height_m", "height_from", "wikidata", "lon", "lat"], lineterminator="\n")
        w.writeheader()
        w.writerows(falls)
    print(f"{len(wd)} falls with a height in Wikidata → {added} heights added; "
          f"{sum(bool(f['height_m']) for f in falls)} of {len(falls)} have one")


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "heights":
        heights(Path(sys.argv[2]))
    elif len(sys.argv) == 2:
        main(Path(sys.argv[1]))
    else:
        raise SystemExit(__doc__)
