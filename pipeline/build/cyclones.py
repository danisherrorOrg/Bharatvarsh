"""Every cyclone of the Bay of Bengal and the Arabian Sea with its way, hour by hour → cyclones.json (docs/DATA_CONTRACTS.md).

The storms are those of the Cyclones lens (source `ibtracs_ni`): winds of a cyclonic storm by the India Meteorological Department's figures.
data/manual/cyclones/storms.csv has the names (also in Hindi), and for the best known ones a note with the page it was read from.
The browser plays them year by year (web/js/ext/explore/cyclones.js).
"""

from __future__ import annotations

import csv
import json
import math
from datetime import datetime
from pathlib import Path

from ..core.geo import MapProjection
from ..core.hexgrid import HexGrid
from ..core.paths import ROOT, WEB_DATA
from ..core.store import load_interim_payload, write_web

REQUIRES = ["ibtracs_ni", "world.json"]
PRODUCES = ["cyclones.json"]
STORMS = ROOT / "data" / "manual" / "cyclones" / "storms.csv"
GAP_H = 24  # no position for longer than this: the storm had died down, and its way is not drawn across the gap
STEP_KM = 4
EAST_OF = 78.0  # °E: the Bay of Bengal's side of the southern tip of India (Kanyakumari is at 77.55° E)


def written() -> dict[str, dict]:
    with STORMS.open(encoding="utf-8", newline="") as f:
        return {r["sid"]: r for r in csv.DictReader(f)}


def states_crossed(points: list, min_kt: float, state_at) -> list[str]:
    """The states the centre passed over while the wind was at least `min_kt`, in that order. points: [[hour, x, y, kt], …]."""
    seen: list[str] = []
    for (h0, x0, y0, w0), (h1, x1, y1, w1) in zip(points, points[1:]):
        if w0 < min_kt or w1 < min_kt or h1 - h0 > GAP_H:
            continue
        n = max(1, math.ceil(math.hypot(x1 - x0, y1 - y0) / STEP_KM))
        for k in range(n + 1):
            s = state_at(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n)
            if s and s not in seen:
                seen.append(s)
    return seen


def storm(s: dict, text: dict | None, proj: MapProjection, min_kt: float, state_at) -> dict:
    times = [datetime.fromisoformat(t) for t in s["times"]]
    points = []
    for (lon, lat, kt), t in zip(s["points"], times):
        x, y = proj(lon, lat)
        points.append([round((t - times[0]).total_seconds() / 3600, 1), round(x), round(y), round(kt)])
    points = [[int(h) if h == int(h) else h, x, y, kt] for h, x, y, kt in points]
    top = max(range(len(points)), key=lambda i: points[i][3])  # the first of them
    one = {"id": s["sid"], "year": times[0].year, "start": times[0].strftime("%Y-%m-%dT%H:%MZ"),
           "name": [text["name"], text["name_hi"]] if text else None,
           "sea": "bay" if s["points"][top][0] >= EAST_OF else "arabian", "peak_kt": points[top][3],
           "over": states_crossed(points, min_kt, state_at), "points": points}
    if text and text["note"]:
        one["note"] = {"en": text["note"], "hi": text["note_hi"], "url": text["url"]}
    return one


def build() -> None:
    world = json.loads((WEB_DATA / "world.json").read_text())
    proj = MapProjection(*(world["projection"][k] for k in ("min_x", "max_y", "margin")))
    grid = HexGrid(**world["grid"])
    owner, abbr = world["owner"], [s["abbr"] for s in world["states"]]

    def state_at(x, y):
        i = grid.cell_at(x, y)
        return abbr[owner[i]] if i >= 0 and owner[i] >= 0 else None

    payload = load_interim_payload("ibtracs_ni")
    d, texts = payload["data"], written()
    nameless = [s["sid"] for s in d["storms"] if s["name"] not in ("UNNAMED", "NOT_NAMED") and s["sid"] not in texts]
    if nameless:
        raise ValueError(f"data/manual/cyclones/storms.csv has no name for {nameless}")
    storms = sorted((storm(s, texts.get(s["sid"]), proj, d["cyclonic_kt"], state_at) for s in d["storms"]), key=lambda s: (s["start"], s["id"]))
    print(f"    {len(storms)} cyclones, {sum(s['name'] is not None for s in storms)} with a name, {sum('note' in s for s in storms)} with a note")
    write_web("cyclones.json", {"version": 1, "vintage": payload.get("vintage"), "sources": ["ibtracs_ni"],
                                "first_year": d["first_season"], "last_year": d["last_season"], "cyclonic_kt": d["cyclonic_kt"], "gap_h": GAP_H,
                                "storms": storms}, ascii=False)


def check(web_dir) -> list[tuple[str, str]]:
    path = Path(web_dir) / "cyclones.json"
    if not path.exists():
        return [("NOTE", "cyclones.json missing; the cyclones cannot be played")]
    d = json.loads(path.read_text(encoding="utf-8"))
    storms, bad = d["storms"], []
    for s in storms:
        p, note = s["points"], s.get("note")
        ok = (len(p) > 1 and p[0][0] == 0 and all(a[0] < b[0] for a, b in zip(p, p[1:])) and s["peak_kt"] == max(q[3] for q in p) >= d["cyclonic_kt"]
              and d["first_year"] <= s["year"] <= d["last_year"] and s["start"].startswith(str(s["year"])) and s["sea"] in ("bay", "arabian")
              # A cyclone moves at some 20 km/h; where the source corrects a position it can leap at 130: more than 150 is a typing error.
              and all(math.hypot(b[1] - a[1], b[2] - a[2]) <= 150 * (b[0] - a[0]) for a, b in zip(p, p[1:]))
              and (s["name"] is None or len(s["name"]) == 2 and all(s["name"]))
              and (note is None or note["en"] and note["hi"] and note["url"].startswith("https://")))
        if not ok:
            bad.append(s["id"])
    if len({s["id"] for s in storms}) != len(storms) or [s["start"] for s in storms] != sorted(s["start"] for s in storms):
        bad.append("the order")
    return [("FAIL", f"cyclones.json: {len(bad)} malformed ({bad[:5]})") if bad or not storms
            else ("PASS", f"cyclones.json: {len(storms)} cyclones, {d['first_year']}–{d['last_year']}, {sum(len(s['points']) for s in storms)} positions")]
