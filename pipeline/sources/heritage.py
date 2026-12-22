"""Places of worship, forts, palaces, protected monuments and pilgrimage places of India, from the Wikidata extract in
data/manual/heritage/.

make_heritage.py next to the extract queried Wikidata once (December 2026) and kept what lies inside India's official
outline; see its docstring for the rules. circuits.csv defines the pilgrimage circuits (each with the Wikipedia article
its members come from), pilgrimage.csv lists their members and the other places of the pilgrimage list, by hand;
divya_desams.csv is the table of the Divya Desam article; unmapped.csv names the members with no place on the map.
"""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

FOLDER = "heritage"
FILES = ["sites.csv", "circuits.csv", "pilgrimage.csv", "divya_desams.csv", "unmapped.csv"]


def _read(path) -> list[dict]:
    with open(path, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def _site(r: dict) -> dict:
    return {"id": r["id"], "name": r["name"], "kind": r["kind"], "lon": float(r["lon"]), "lat": float(r["lat"]),
            "sitelinks": int(r["sitelinks"]), "en": r["en"] == "1", "asi": r["asi"] or None, "whs": r["whs"] == "1",
            "circuits": r["circuits"].split(), "listed": r["listed"] == "1"}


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
        "extracted in December 2026. Fifteen pilgrimage circuits (Char Dham, the Jyotirlingas, Shakti shrines, Sapta "
        "Puri, Panch Kedar, Panch Badri, Panch Prayag, Braj, Ashtavinayak, Pancha Bhoota Sthalams, Arupadai Veedu, the "
        "Divya Desams, Panj Takht, the Buddhist holy sites and Chota Char Dham) and a list of other major pilgrimage "
        "places, by hand from their English Wikipedia articles; positions from Wikidata, else Wikipedia. Kept by "
        "volunteers: some positions and kinds are rough, and smaller shrines without an article are missing.",
        used_for=["Pilgrimage and heritage sites on the map"],
    )

    def fetch(self, force=False):
        sparql, wiki = "https://query.wikidata.org/sparql", "https://en.wikipedia.org/"
        copy_manual(self, FOLDER, {"sites.csv": sparql, "circuits.csv": wiki, "pilgrimage.csv": wiki,
                                   "divya_desams.csv": "https://en.wikipedia.org/wiki/Divya_Desam", "unmapped.csv": wiki},
                    force, transcribed_from="extract (make_heritage.py); circuits and the pilgrimage list by hand from Wikipedia")

    def process(self):
        sites = [_site(r) for r in _read(self.raw_dir / "sites.csv")]
        unmapped = _read(self.raw_dir / "unmapped.csv")
        circuits = [{"id": r["id"], "name": r["name"], "faith": r["faith"], "source": r["source"],
                     "unmapped": [{"name": u["name"], "why": u["why"]} for u in unmapped if u["circuit"] == r["id"]]}
                    for r in _read(self.raw_dir / "circuits.csv")]
        ids = {c["id"] for c in circuits}
        used = {c for s in sites for c in s["circuits"]} | {u["circuit"] for u in unmapped if u["circuit"]}
        if used - ids:
            raise ValueError(f"unknown circuits in sites.csv or unmapped.csv: {sorted(used - ids)}")
        print(f"    {len(sites)} sites, {sum(1 for s in sites if s['listed'])} on the pilgrimage list, {len(circuits)} circuits, "
              f"{len(unmapped)} members not on the map")
        return {"vintage": "Wikidata and Wikipedia, December 2026", "_files": FILES, "sites": sites, "circuits": circuits,
                "unmapped": [u for u in unmapped if not u["circuit"]]}
