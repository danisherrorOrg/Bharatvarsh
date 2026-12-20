"""UNESCO World Heritage List: India's sites, from UNESCO's open-data portal (dataset whc001).

whc.unesco.org refuses scripts (403), but data.unesco.org serves the same list as JSON with each site's component
points: https://data.unesco.org/explore/dataset/whc001/
"""

from __future__ import annotations

import json

from ..core.source import Source, SourceInfo

URL = ("https://data.unesco.org/api/explore/v2.1/catalog/datasets/whc001/exports/json"
       "?refine=states_names%3AIndia")
FILE = "whc001_india.json"
# India's map window: a transboundary site (Le Corbusier's works) keeps only its components inside it.
WINDOW = (66.0, 5.0, 99.0, 38.0)


class UnescoWhc(Source):
    info = SourceInfo(
        id="unesco_whc",
        title="UNESCO World Heritage List (India's sites)",
        publisher="UNESCO World Heritage Centre",
        homepage="https://data.unesco.org/explore/dataset/whc001/",
        license="CC BY-SA 4.0 (UNESCO open data)",
        description="Every World Heritage Site in India, with its year of inscription, category (cultural, natural or "
        "mixed), area and the positions of its components. Downloaded from UNESCO's open-data portal; the list "
        "changes each July, when the World Heritage Committee meets.",
        used_for=["Wonders: World Heritage Sites"],
    )

    def fetch(self, force=False):
        self.download(URL, FILE, force=force)

    def process(self):
        rows = json.loads((self.raw_dir / FILE).read_text())
        sites = []
        for r in rows:
            pts = (r.get("coordinates") or {}).get("geometry", {}).get("coordinates") or []
            pts = [(lon, lat) for lon, lat in pts
                   if WINDOW[0] <= lon <= WINDOW[2] and WINDOW[1] <= lat <= WINDOW[3]]
            if not pts:
                raise ValueError(f"World Heritage Site {r['name_en']!r} has no component in India's window")
            sites.append({
                "id": int(r["id_no"]), "name": " ".join(r["name_en"].split()), "category": r["category"],
                "inscribed": int(r["date_inscribed"]) if r.get("date_inscribed") else None,
                "area_ha": r.get("area_hectares") or None,  # 0 in the list means "not given"
                "danger": r.get("danger") in (True, "true"), "transboundary": r.get("transboundary") in (True, "true"),
                "countries": r.get("states_names") or [], "points": [list(p) for p in dict.fromkeys(map(tuple, pts))],
            })
        sites.sort(key=lambda s: (s["inscribed"] or 0, s["id"]))
        print(f"    {len(sites)} World Heritage Sites")
        return {"vintage": f"UNESCO World Heritage List ({len(sites)} sites in India)", "_files": [FILE], "sites": sites}
