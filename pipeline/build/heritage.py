"""Pilgrimage and heritage sites: places of worship, forts, palaces, protected monuments and pilgrimage places
(Wikidata, Wikipedia) → heritage.json.

Drawn over the hexes and never changing them. Every site of `wikidata_heritage` is kept at its true position, with the
state of India's official outline it lies in (a point just off the outline, on a coast, takes the state of the nearest
Indian land hex within two hexes; one with none is left out and counted). Sites are ordered by how many Wikipedias have
an article on them, so the front end draws the best known first.

The World Heritage Sites themselves are wonders.json's; a site here that Wikidata lists as one, or as part of one, is
marked `whs` and is not a second wonder.
"""

from __future__ import annotations

import csv
import json
import re
from pathlib import Path

from ..core.paths import ROOT
from ..core.store import load_interim, write_web
from .official_names import district_name
from .sites import Sites, district_ok

REQUIRES = ["_world", "india_boundaries", "wikidata_heritage"]
PRODUCES = ["heritage.json"]

DISTRICTS = ROOT / "data" / "manual" / "heritage" / "districts.csv"
COLUMNS = ["id", "name", "kind", "sitelinks", "state", "x", "y", "asi", "whs", "circuits", "listed", "district", "note"]
# kind → (label, group). Groups: the faith of a place of worship, or "heritage" for a fort, palace, tomb or monument.
KINDS = {
    "temple": ("Temple", "hindu"), "mosque": ("Mosque", "muslim"), "dargah": ("Dargah", "muslim"),
    "gurdwara": ("Gurdwara", "sikh"), "church": ("Church", "christian"), "buddhist": ("Buddhist site", "buddhist"),
    "ashram": ("Ashram", "hindu"), "jain": ("Jain site", "jain"), "synagogue": ("Synagogue", "jewish"), "fort": ("Fort", "heritage"),
    "place": ("Sacred place", "hindu"), "palace": ("Palace", "heritage"), "tomb": ("Tomb", "heritage"), "monument": ("Monument", "heritage"),
    "museum": ("Museum", "heritage"), "shared": ("Site of several faiths", "heritage"),
}


# A date or a style that cannot be: no mosque or dargah standing in the north of India is older than 1190 (the first of Delhi was begun in
# 1192: https://en.wikipedia.org/wiki/Quwwat-ul-Islam_Mosque), the first Sikh Guru was born in 1469, the Portuguese came in 1498, and the first
# Mughal emperor in 1526. A round hundred before 700 is a guess ("300" for Tirumala). Older traditions are told in words, never as a year.
EARLIEST = {"mosque": 1190, "dargah": 1190, "gurdwara": 1469, "church": 1498}


def doubtful(kind: str, built: list) -> str | None:
    """What is wrong with a site's [when, styles, founders], or None."""
    when, styles, _ = built
    if not when:
        return None
    c = re.fullmatch(r"c(\d+)", when)
    year = int(c[1]) * 100 if c else int(when.rstrip("s"))  # of a century its last year
    if year < EARLIEST.get(kind, 0):
        return f"a {kind} of {when}"
    if "Mughal architecture" in styles and year < 1526:
        return f"Mughal architecture in {when}"
    if not c and year < 700 and year % 100 == 0:
        return f"a round year, {when}"
    return None


def read_districts(sites: Sites) -> dict[str, dict]:
    """districts.csv: {site: {state: district index}}. The district outlines (geoBoundaries) are a kilometre or two off in places, so a site
    by a border can fall on its wrong side (Old Fort in Narmadapuram, across the river from Sehore); there Wikidata's own district counts."""
    index, at = {c: k for k, c in enumerate(sites.codes)}, {}
    for d in load_interim("india_boundaries")["districts"]:
        at.setdefault(district_name(d["state_code"], d["name"]), {})[sites.abbrs[sites.state_codes.index(d["state_code"])]] = index[d["code"]]
    with open(DISTRICTS, encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    return {r["id"]: at.get(r["district"]) for r in rows}  # None: no such district, which stops the build when the site is on the map


def build() -> None:
    sites = Sites(load_interim("_world"), cities=[])
    by_hand = read_districts(sites)
    src = load_interim("wikidata_heritage")
    if wrong := [s["name"] for s in src["sites"] if s["id"] in by_hand and not by_hand[s["id"]]]:
        raise ValueError(f"districts.csv: no such district for: {wrong}")
    rows, off = [], []
    for s in src["sites"]:
        x, y = sites.proj(s["lon"], s["lat"])
        k = sites.state_of(x, y)
        if k < 0:
            cell = sites.land_cell(x, y, 2)
            if cell < 0:
                off.append(s["name"])
                continue
            k = sites.owner[cell]
        rows.append([s["id"], s["name"], s["kind"], s["sitelinks"], sites.abbrs[k], round(x, 2), round(y, 2), s["asi"],
                     s["whs"], s["circuits"], s["listed"], by_hand[s["id"]][sites.abbrs[k]] if s["id"] in by_hand else sites.district_of(x, y, sites.abbrs[k]), s.get("note")])
    built = {s["id"]: s["built"] for s in src["sites"] if s.get("built")}
    rows.sort(key=lambda r: (-r[3], r[1], r[0]))
    count = {k: sum(1 for r in rows if r[2] == k) for k in KINDS}
    print(f"    {len(rows)} sites (" + ", ".join(f"{n} {k}" for k, n in count.items() if n) + ")"
          + (f"; left out, no Indian land near: {off}" if off else ""))
    write_web("heritage.json", {
        "version": 1, "vintage": src.get("vintage", "Wikidata, December 2026"), "sources": ["wikidata_heritage"],
        "columns": COLUMNS,
        "kinds": {k: {"label": label, "group": group} for k, (label, group) in KINDS.items()},
        "circuits": src["circuits"],
        "built": {r[0]: built[r[0]] for r in rows if r[0] in built},
        "rules": {
            "sites": "Every temple, ashram, mosque, dargah, gurdwara, church, synagogue, Jain and Buddhist site, fort and palace inside "
                     "India's official boundary that has an article in the English Wikipedia, and every monument the "
                     "Archaeological Survey of India has catalogued (Wikidata's ASI monument ID), as Wikidata's volunteers "
                     "have recorded them. Those with articles in the most Wikipedias are drawn first; more appear as you zoom in.",
            "circuits": "The members of each pilgrimage circuit as its Wikipedia article lists them, with other major "
                        "pilgrimage places (listed: true). A sacred town, confluence or hill is a 'Sacred place'. Where "
                        "tradition disputes a Jyotirlinga's place (Vaidyanath, Nageshvara), the site Wikipedia lists first "
                        "is used, and the cards of both rivals say so. A member with no published position, or outside India's official boundary, is named "
                        "in its circuit's `unmapped` list."},
        "sites": rows})


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "heritage.json"
    if not path.exists():
        return [("NOTE", "heritage.json missing; heritage sites not checked")]
    d, w = json.loads(path.read_text()), json.loads((Path(web_dir) / "world.json").read_text())
    if d.get("version") != 1 or d.get("columns") != COLUMNS or set(d.get("kinds") or {}) != set(KINDS):
        return [("FAIL", "heritage.json: version, columns or kinds are not the contract's")]
    abbrs = {s["abbr"] for s in w["states"]}
    circuits = {c["id"] for c in d.get("circuits") or []}
    if not all(isinstance(c.get("unmapped"), list) and all(u.get("name") and u.get("why") for u in c["unmapped"])
               for c in d.get("circuits") or []):
        return [("FAIL", "heritage.json: a circuit's unmapped list is malformed")]
    rows = d.get("sites") or []
    bad = [r[1] if len(r) > 1 else r for r in rows
           if not (len(r) == len(COLUMNS) and r[1] and r[2] in KINDS and isinstance(r[3], int) and r[4] in abbrs
                   and 0 <= r[5] <= w["width"] and 0 <= r[6] <= w["height"] and (r[7] is None or isinstance(r[7], str))
                   and isinstance(r[8], bool) and isinstance(r[9], list) and set(r[9]) <= circuits
                   and isinstance(r[10], bool) and (r[10] or not r[9]) and district_ok(r[11], r[4], w)
                   and (r[12] is None or isinstance(r[12], str)))]
    if len({r[0] for r in rows}) != len(rows):
        bad.append("(ids repeat)")
    ids = {r[0] for r in rows}
    odd = [q for q, v in (d.get("built") or {}).items()
           if q not in ids or len(v) != 3 or not any(v) or (v[0] is not None and not re.fullmatch(r"\d{3,4}s?|c\d{1,2}", v[0]))]
    if odd:
        return [("FAIL", f"heritage.json: malformed or unknown `built` entries {odd[:5]}")]
    kind = {r[0]: r[2] for r in rows}
    odd = [f"{q}: {why}" for q, v in (d.get("built") or {}).items() if (why := doubtful(kind[q], v))]
    if odd:
        return [("FAIL", f"heritage.json: {len(odd)} dates that cannot be right ({odd[:5]}); correct them in data/manual/heritage/dates.csv")]
    links = [r[3] for r in rows if len(r) > 3]
    if links != sorted(links, reverse=True):  # the front end draws the first ones first
        bad.append("(not most Wikipedias first)")
    out = [("FAIL", f"heritage.json: {len(bad)} malformed sites ({bad[:5]})") if bad
           else ("PASS", f"heritage.json: {len(rows)} sites well formed, most Wikipedias first")]
    members = {c: sum(1 for r in rows if c in r[9]) for c in circuits}
    empty = [c for c, n in members.items() if n == 0]
    out.append(("FAIL", f"heritage.json: circuits with no site: {empty}") if empty
               else ("PASS", "heritage.json: pilgrimage circuits " + ", ".join(f"{c} {n}" for c, n in members.items())))
    return out
