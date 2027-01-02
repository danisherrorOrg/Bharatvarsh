"""India's history in sixteen eras: who ruled where, from which capital, and which of our sites are of that time → eras.json.

data/manual/eras/eras.json has the texts in both languages and the outlines, drawn by hand in longitude and latitude from what the pages
named there say of each realm (no map was traced). They are approximate, and the page says so. What a realm shares with a state of today is
given by the state's hexes instead, so that no hand-drawn line runs beside India's official boundary.
The browser draws them (web/js/ext/explore/eras.js). Contract: docs/DATA_CONTRACTS.md.
"""

from __future__ import annotations

import csv
import json
import re
from pathlib import Path

from ..core.geo import MapProjection
from ..core.hexgrid import HexGrid
from ..core.paths import ROOT, WEB_DATA
from ..core.store import write_web

REQUIRES = ["world.json", "heritage.json", "wonders.json"]
PRODUCES = ["eras.json"]
DRAWN = ROOT / "data" / "manual" / "eras" / "eras.json"
SITE_ERAS = DRAWN.with_name("site_eras.csv")  # the era of sites whose date alone does not tell it, by hand
SURE = ("finds", "guess", "rough", "fair")  # how well an outline is known
STEP_KM = 8  # the spacing of the points where a line is tested for land


def era_of(when: str, eras: list[dict]) -> str | None:
    """The id of the era in which something of Wikidata's "1631", "1650s" or "c13" (the 13th century) was begun. A century goes to the era
    that has at least two thirds of its years, or to none: the 8th century may be before or after 750."""
    c = re.fullmatch(r"c(\d+)", when)
    first, n = ((int(c[1]) - 1) * 100 + 1, 100) if c else (int(when.rstrip("s")), 10 if when.endswith("s") else 1)
    for e in eras:
        shared = min(first + n - 1, e["years"][1]) - max(first, e["years"][0]) + 1
        if shared >= n * 2 / 3:
            return e["id"]
    return None


def rounded(ring: list, times: int = 2) -> list:
    """Chaikin's corner cutting on a closed ring."""
    for _ in range(times):
        out = []
        for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]):
            out += [(ax * .75 + bx * .25, ay * .75 + by * .25), (ax * .25 + bx * .75, ay * .25 + by * .75)]
        ring = out
    return ring


def on_land(ring: list, is_land) -> list[list]:
    """The parts of a closed ring that run over land where is_land(x, y): the coast needs no line of its own."""
    runs, run = [], []
    for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]):
        n = max(1, round(((bx - ax) ** 2 + (by - ay) ** 2) ** .5 / STEP_KM))
        for k in range(n):
            x, y = ax + (bx - ax) * k / n, ay + (by - ay) * k / n
            if is_land(x, y):
                run.append((x, y))
            elif run:
                runs.append(run)
                run = []
    if run:
        runs.append(run)
    if len(runs) > 1 and is_land(*ring[0]) and run:  # the ring began in the middle of a run
        runs[0] = runs.pop() + runs[0]
    elif len(runs) == 1 and is_land(*ring[0]) and is_land(*ring[-1]):
        runs[0].append(runs[0][0])
    return [r for r in runs if len(r) > 2]


def flat(points) -> list[int]:
    return [round(v) for p in points for v in p]


def sites_of(era: dict, eras: list[dict], heritage: dict, wonders: dict, fixes: dict) -> tuple[list, list]:
    """[layer, id, name, x, y, state, when]: those named by hand first, then the dated ones, the best known first. And the ids not found.
    A dated site stands in one era, that of its first year; site_eras.csv names the era where the century alone, or the year it was
    finished, would put it under the wrong rulers. What is on the list as a World Heritage Site is not listed a second time."""
    col = {c: k for k, c in enumerate(heritage["columns"])}
    built = heritage.get("built", {})
    rows = {r[col["id"]]: r for r in heritage["sites"]}
    when_of = lambda i: (fixes.get(i) or {}).get("when") or (built.get(i) or [None])[0]
    of_h = lambda i: ["heritage", i, rows[i][col["name"]], round(rows[i][col["x"]]), round(rows[i][col["y"]]), rows[i][col["state"]], when_of(i)]
    out, lost = [], []
    for i in era["sites"]:
        w = wonders.get(i)
        if w:
            out.append(["wonders", i, w.get("short") or w["name"], round(w["x"]), round(w["y"]), w["state"], None])
        elif i in rows:
            out.append(of_h(i))
        else:
            lost.append(i)
    by_hand = {i for e in eras for i in e["sites"]}
    plain = lambda name: re.sub(r"^the | complex$|,.*$", "", name.lower())
    world = {(plain(s[2]), s[5]) for s in out if s[0] == "wonders"}
    for i, r in rows.items():  # heritage.json has them in this order
        when = when_of(i)
        its = fixes[i]["era"] if i in fixes else era_of(when, eras) if when else None
        if its == era["id"] and i not in by_hand and not (r[col["whs"]] and (plain(r[col["name"]]), r[col["state"]]) in world):
            out.append(of_h(i))
    return out, lost


def build() -> None:
    world, heritage, wonders = (json.loads((WEB_DATA / f).read_text(encoding="utf-8")) for f in ("world.json", "heritage.json", "wonders.json"))
    proj = MapProjection(*(world["projection"][k] for k in ("min_x", "max_y", "margin")))
    grid, owner = HexGrid(**world["grid"]), world["owner"]
    abbr = [s["abbr"] for s in world["states"]]
    wonder = {w["id"]: w for w in wonders["wonders"]}
    eras, lost, drawn = [], [], json.loads(DRAWN.read_text(encoding="utf-8"))
    with open(SITE_ERAS, encoding="utf-8", newline="") as f:
        fixes = {r["id"]: r for r in csv.DictReader(f)}
    if wrong := {r["era"] for r in fixes.values()} - {e["id"] for e in drawn}:
        raise ValueError(f"site_eras.csv: no such eras: {sorted(wrong)}")
    for e in drawn:
        powers = []
        for p in e["powers"]:
            states = [a for a in abbr if a in p.get("states", abbr if p.get("india") else []) and a not in p.get("without", [])]
            own = {abbr.index(a) for a in states}

            def is_land(x, y):
                i = grid.cell_at(x, y)
                return i >= 0 and owner[i] != -1 and owner[i] not in own

            rings = [[proj(*q) for q in rounded(r)] for r in p["area"]]
            one = {"name": p["name"], "sure": p["sure"], "at": flat([proj(*p["at"])]), "area": [flat(r) for r in rings],
                   "edge": [flat(run) for r in rings for run in on_land(r, is_land)], "states": states}
            if "capital" in p:
                one["capital"] = [p["capital"][0], *flat([proj(*p["capital"][1:])])]
            one.update({k: p[k] for k in ("short", "over", "quiet") if k in p})
            if one["area"] or states:  # the small India of the tests has not every state
                powers.append(one)
        sites, gone = sites_of(e, drawn, heritage, wonder, fixes)
        lost += gone
        eras.append({**{k: e[k] for k in ("id", "name", "when", "shown", "years", "text")},
                     "src": ["https://en.wikipedia.org/wiki/" + s for s in e["src"]], "powers": powers,
                     "places": [[n, *flat([proj(*q)])] for n, *q in e["places"]], "sites": sites,
                     **({"edicts": [[n, *flat([proj(lon, lat)]), kind] for n, lon, lat, kind, _ in e["edicts"]]} if "edicts" in e else {})})
    print(f"    {len(eras)} eras, {sum(len(e['powers']) for e in eras)} realms, {sum(len(e['sites']) for e in eras)} sites"
          + (f"; not on the map: {lost}" if lost else ""))
    write_web("eras.json", {"version": 1, "sources": ["wikidata_heritage", "unesco_whc"], "eras": eras}, ascii=False)


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "eras.json"
    if not path.exists():
        return [("NOTE", "eras.json missing; the history by era cannot be shown")]
    eras, bad = json.loads(path.read_text(encoding="utf-8"))["eras"], []
    both = lambda t: isinstance(t, list) and len(t) == 2 and all(t)
    for e in eras:
        ok = (all(both(e[k]) for k in ("name", "when", "shown", "text")) and e["years"][0] < e["years"][1] and e["powers"]
              and e["src"] and all(u.startswith("https://") for u in e["src"])
              and all(both(p["name"]) and p["sure"] in SURE and (p["area"] or p["states"]) and all(len(a) >= 6 and len(a) % 2 == 0 for a in p["area"])
                      for p in e["powers"])
              and all(both(n) for n, _, _ in e["places"]) and all(both(n) and kind in ("rock", "pillar") for n, _, _, kind in e.get("edicts", [])) and len({s[1] for s in e["sites"]}) == len(e["sites"]))
        if not ok:
            bad.append(e["id"])
    if any(a["years"][1] >= b["years"][0] for a, b in zip(eras, eras[1:])) or len({e["id"] for e in eras}) != len(eras):
        bad.append("the order")
    return [("FAIL", f"eras.json: malformed ({bad})") if bad or not eras
            else ("PASS", f"eras.json: {len(eras)} eras, {sum(len(e['powers']) for e in eras)} realms, {sum(len(e['sites']) for e in eras)} sites")]
