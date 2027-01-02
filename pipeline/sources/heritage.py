"""Places of worship, forts, palaces, protected monuments and pilgrimage places of India, from the Wikidata extract in
data/manual/heritage/.

make_heritage.py next to the extract queried Wikidata once (December 2026) and kept what lies inside India's official
outline; see its docstring for the rules. circuits.csv defines the pilgrimage circuits (each with the Wikipedia article
its members come from), pilgrimage.csv lists their members and the other places of the pilgrimage list, by hand;
divya_desams.csv is the table of the Divya Desam article; unmapped.csv names the members with no place on the map.
corrections.csv, by hand, sets the kind of well-known sites Wikidata files wrongly (Ajanta as a temple), moves a wrong
point, leaves out a duplicate, and gives a `note` for the card where tradition names a rival place; `built` is
the right year where Wikidata's contradicts the founder it names, or "-" where the sources disagree. Each row has its source.
dates.csv, by hand (January 2027): every dated site of built.csv was held against its own Wikipedia article, and where the two differ
this has the date the article gives, or "-" where it gives none, only a tradition or only a king's reign. A wrong date on a mosque or
a temple does harm, so a doubtful one is left out. `style` and `by` replace Wikidata's in the same way.
"""

from __future__ import annotations

import csv
import re

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

FOLDER = "heritage"
FILES = ["sites.csv", "circuits.csv", "pilgrimage.csv", "divya_desams.csv", "unmapped.csv", "corrections.csv", "built.csv", "dates.csv"]
# A temple or monument whose name says it is Jain or Buddhist is one, unless the name has a Hindu shrine in it too.
NAME_KIND = [("jain", re.compile(r"(?i)\bjaina?\b|\bbasadi\b|\btirthankara?\b|\bdigambar\b")),
             ("buddhist", re.compile(r"(?i)\bbuddh(a|ist|istic)\b|\bstupas?\b"))]
MIXED = re.compile(r"(?i)hindu|s(h)?iva|vishnu|bhagavati|mahadeo|karuppan|ayyanar|durga|pillayar|bundela|caves? temples? and")


def _read(path) -> list[dict]:
    with open(path, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def _site(r: dict) -> dict:
    return {"id": r["id"], "name": r["name"], "kind": r["kind"], "lon": float(r["lon"]), "lat": float(r["lat"]),
            "sitelinks": int(r["sitelinks"]), "en": r["en"] == "1", "asi": r["asi"] or None, "whs": r["whs"] == "1",
            "circuits": r["circuits"].split(), "listed": r["listed"] == "1"}


def _kind(name: str, kind: str) -> str:
    """The kind the name gives (Wikidata files "Digambar Jain Temple" under Hindu temples), else `kind`."""
    if kind in ("temple", "monument") and not MIXED.search(name):
        return next((k for k, words in NAME_KIND if words.search(name)), kind)
    return kind


def _corrected(sites: list[dict], corrections: list[dict]) -> list[dict]:
    by_id = {c["id"]: c for c in corrections}
    unknown = set(by_id) - {s["id"] for s in sites}
    if unknown:
        raise ValueError(f"corrections.csv names sites that are not in sites.csv: {sorted(unknown)}")
    out = []
    for s in sites:
        c = by_id.get(s["id"], {})
        if c.get("kind") == "leave_out":
            continue
        s = {**s, "kind": c.get("kind") or _kind(s["name"], s["kind"]), "note": c.get("note") or None}
        if c.get("lon"):
            s.update(lon=float(c["lon"]), lat=float(c["lat"]))
        out.append(s)
    return out


def correct_dates(built: dict[str, list], fixes: list[dict]) -> None:
    """dates.csv onto `built` ({id: [when, styles, founders]}), in place: "" leaves a field, "-" empties it."""
    unknown = {f["id"] for f in fixes} - set(built)
    if unknown:
        raise ValueError(f"dates.csv names sites that are not in built.csv: {sorted(unknown)}")
    for f in fixes:
        b = built[f["id"]]
        if f["when"]:
            b[0] = None if f["when"] == "-" else f["when"]
        for k, key in ((1, "style"), (2, "by")):
            if f[key]:
                b[k] = [] if f[key] == "-" else [x for x in f[key].split("; ") if x]


class Heritage(Source):
    info = SourceInfo(
        id="wikidata_heritage",
        title="Places of worship, forts, palaces, protected monuments and pilgrimage places of India in Wikidata",
        publisher="Wikidata",
        homepage="https://www.wikidata.org/wiki/Property:P1371",
        license="CC0 1.0 (public domain)",
        description="Every temple, mosque, dargah, gurdwara, church, synagogue, Jain and Buddhist site, fort and palace "
        "inside India's official boundary that has an article in the English Wikipedia, and every monument with an "
        "Archaeological Survey of India monument ID (P1371), with how many Wikipedias have an article on each; "
        "extracted in December 2026. Eighteen pilgrimage circuits (Char Dham, the Jyotirlingas, Shakti shrines, Sapta "
        "Puri, Panch Kedar, Panch Badri, Panch Prayag, Braj, Ashtavinayak, Pancha Bhoota Sthalams, Arupadai Veedu, the "
        "Divya Desams, Panj Takht, the Buddhist holy sites, Chota Char Dham, the Jain siddhakshetras, the Chishti Sufi shrines and the "
        "seven churches of Saint Thomas) and a list of other major pilgrimage "
        "places, by hand from their English Wikipedia articles; positions from Wikidata, else Wikipedia. Kept by "
        "volunteers: the best-known wrong kinds are corrected by hand, some positions and kinds are rough, and smaller shrines without an article are missing.",
        used_for=["Pilgrimage and heritage sites on the map"],
    )

    def fetch(self, force=False):
        sparql, wiki = "https://query.wikidata.org/sparql", "https://en.wikipedia.org/"
        copy_manual(self, FOLDER, {"sites.csv": sparql, "circuits.csv": wiki, "pilgrimage.csv": wiki,
                                   "divya_desams.csv": "https://en.wikipedia.org/wiki/Divya_Desam", "unmapped.csv": wiki, "corrections.csv": wiki, "built.csv": sparql, "dates.csv": wiki},
                    force, transcribed_from="extract (make_heritage.py); circuits and the pilgrimage list by hand from Wikipedia")

    def process(self):
        sites = _corrected([_site(r) for r in _read(self.raw_dir / "sites.csv")], _read(self.raw_dir / "corrections.csv"))
        unmapped = _read(self.raw_dir / "unmapped.csv")
        circuits = [{"id": r["id"], "name": r["name"], "faith": r["faith"], "source": r["source"],
                     "unmapped": [{"name": u["name"], "why": u["why"]} for u in unmapped if u["circuit"] == r["id"]]}
                    for r in _read(self.raw_dir / "circuits.csv")]
        # a year below 100 is a century typed as a year (Golconda Fort "12"): left out, not guessed
        built = {r["id"]: [None if r["when"].isdigit() and int(r["when"]) < 100 else r["when"] or None, [x for x in r["style"].split("; ") if x], [x for x in r["by"].split("; ") if x]]
                 for r in _read(self.raw_dir / "built.csv")}
        for c in _read(self.raw_dir / "corrections.csv"):
            if c.get("built") and c["id"] in built:
                built[c["id"]][0] = None if c["built"] == "-" else c["built"]
        correct_dates(built, _read(self.raw_dir / "dates.csv"))
        for s in sites:
            s["built"] = b if any(b := built.get(s["id"]) or []) else None
        ids = {c["id"] for c in circuits}
        used = {c for s in sites for c in s["circuits"]} | {u["circuit"] for u in unmapped if u["circuit"]}
        if used - ids:
            raise ValueError(f"unknown circuits in sites.csv or unmapped.csv: {sorted(used - ids)}")
        print(f"    {len(sites)} sites, {sum(1 for s in sites if s['listed'])} on the pilgrimage list, {len(circuits)} circuits, "
              f"{len(unmapped)} members not on the map")
        return {"vintage": "Wikidata and Wikipedia, December 2026", "_files": FILES, "sites": sites, "circuits": circuits,
                "unmapped": [u for u in unmapped if not u["circuit"]]}
