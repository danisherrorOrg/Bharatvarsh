"""Places of worship, forts, palaces and protected monuments of India, from the Wikidata extract in data/manual/heritage/.

make_heritage.py next to the extract queried Wikidata once (December 2026) and kept what lies inside India's official
outline; see its docstring for the rules. circuits.csv lists the members of six pilgrimage circuits, by hand, from the
Wikipedia articles below (CIRCUITS).
"""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

FOLDER = "heritage"
# Pilgrimage circuits: id → (name, faith, the Wikipedia article the members were taken from).
CIRCUITS = {
    "jyotirlinga": ("The twelve Jyotirlingas", "Hindu", "https://en.wikipedia.org/wiki/Jyotirlinga"),
    "char_dham": ("Char Dham", "Hindu", "https://en.wikipedia.org/wiki/Char_Dham"),
    "chota_char_dham": ("Chota Char Dham", "Hindu", "https://en.wikipedia.org/wiki/Chota_Char_Dham"),
    "panj_takht": ("Panj Takht", "Sikh", "https://en.wikipedia.org/wiki/Takht"),
    "buddhist": ("Buddhist holy sites", "Buddhist", "https://en.wikipedia.org/wiki/Buddhist_pilgrimage_sites"),
}


def _rows(path) -> list[dict]:
    with open(path, encoding="utf-8", newline="") as f:
        return [{"id": r["id"], "name": r["name"], "kind": r["kind"], "lon": float(r["lon"]), "lat": float(r["lat"]),
                 "sitelinks": int(r["sitelinks"]), "en": r["en"] == "1", "asi": r["asi"] or None, "whs": r["whs"] == "1",
                 "circuits": r["circuits"].split()} for r in csv.DictReader(f)]


class Heritage(Source):
    info = SourceInfo(
        id="wikidata_heritage",
        title="Places of worship, forts, palaces and protected monuments of India in Wikidata",
        publisher="Wikidata",
        homepage="https://www.wikidata.org/wiki/Property:P1371",
        license="CC0 1.0 (public domain)",
        description="Every temple, mosque, dargah, gurdwara, church, synagogue, Jain and Buddhist site, fort and palace "
        "inside India's official boundary that has an article in the English Wikipedia, and every monument with an "
        "Archaeological Survey of India monument ID (P1371), with how many Wikipedias have an article on each; "
        "extracted in December 2026. Members of five pilgrimage circuits (Jyotirlingas, Char Dham, Chota Char Dham, "
        "Panj Takht, the Buddhist holy sites) from their Wikipedia articles. Kept by volunteers: some positions and "
        "kinds are rough, and smaller shrines without an article are missing.",
        used_for=["Pilgrimage and heritage sites on the map"],
    )

    def fetch(self, force=False):
        copy_manual(self, FOLDER, {"sites.csv": "https://query.wikidata.org/sparql",
                                   "circuits.csv": " ".join(u for _, _, u in CIRCUITS.values())},
                    force, transcribed_from="extract (make_heritage.py); circuits by hand from Wikipedia")

    def process(self):
        sites = _rows(self.raw_dir / "sites.csv")
        circuits = [{"id": k, "name": n, "faith": f, "source": u} for k, (n, f, u) in CIRCUITS.items()]
        used = {c for s in sites for c in s["circuits"]}
        if used - set(CIRCUITS):
            raise ValueError(f"unknown circuits in sites.csv: {sorted(used - set(CIRCUITS))}")
        print(f"    {len(sites)} sites, {sum(1 for s in sites if s['circuits'])} on {len(circuits)} pilgrimage circuits")
        return {"vintage": "Wikidata, December 2026", "_files": ["sites.csv", "circuits.csv"], "sites": sites,
                "circuits": circuits}
