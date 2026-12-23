"""District boundaries of Census 2011 (DataMeet), used only to map 2011 districts onto today's.

Census 2011 counted 640 districts; geoBoundaries (the map) has the 735 of 2021. These outlines carry the 2011 Census
district code (`censuscode`), so the builder census_districts.py can measure how much of each 2011 district lies in
each current one. They are never drawn, so the boundary rule (official outline only) is not affected.
"""

from __future__ import annotations

from ..core.geo import geojson_rings, load_geojson
from ..core.source import Source, SourceInfo

COMMIT = "d048024abea9caa316ce02fceb5171514b5fa0d7"  # pinned: the file's last change (2017-03-09)
URL = f"https://raw.githubusercontent.com/datameet/maps/{COMMIT}/website/docs/data/geojson/dists11.geojson"
SIMPLIFY_DEG = 0.004  # drop vertices closer than this (~400 m) to the last kept one


def thin(ring: list[tuple[float, float]], eps: float = SIMPLIFY_DEG) -> list[tuple[float, float]]:
    out = [ring[0]]
    for x, y in ring[1:]:
        if abs(x - out[-1][0]) > eps or abs(y - out[-1][1]) > eps:
            out.append((x, y))
    return out if len(out) >= 3 else ring


class DatameetDistricts2011(Source):
    info = SourceInfo(
        id="datameet_districts_2011",
        title="DataMeet India district map, Census 2011 districts",
        publisher="DataMeet India community (from the Census of India Administrative Atlas 2011)",
        homepage="https://github.com/datameet/maps/tree/master/Districts",
        license="Creative Commons Attribution 2.5 India (CC BY 2.5 IN)",
        description="Outlines of the 640 districts of Census 2011 with their Census codes. Used only to build the "
        "crosswalk from 2011 districts to today's 735 (how much of each 2011 district lies in each current one), "
        f"never drawn. Pinned to commit {COMMIT[:7]} of github.com/datameet/maps.",
        used_for=["Not used now: it shared 2011 figures out over today's districts until census sub-districts took over"],
    )

    def fetch(self, force=False):
        self.download(URL, f"{COMMIT[:7]}/dists11.geojson", force=force)

    def process(self):
        districts = []
        for f in load_geojson(self.raw_dir / COMMIT[:7] / "dists11.geojson"):
            p = f["properties"]
            if p.get("censuscode") is None:
                continue
            districts.append({
                "code": f"{int(p['censuscode']):03d}",
                "state": f"{int(p['ST_CEN_CD']):02d}",
                "name": p["DISTRICT"],
                "rings": [thin(r) for r in geojson_rings(f["geometry"])],
            })
        print(f"    {len(districts)} district outlines (2011)")
        return {"vintage": f"DataMeet maps @ {COMMIT[:7]} (Census 2011 districts)",
                "_files": [f"{COMMIT[:7]}/dists11.geojson"], "districts": districts}
