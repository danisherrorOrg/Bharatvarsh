"""Natural hazards around India: cyclone tracks (IBTrACS, North Indian basin) and earthquakes (USGS ComCat).

These replace the US disaster sources (FEMA declarations, NOAA billion-dollar disasters). EM-DAT needs a login and
NDMA publishes reports, not data, so the hazards lenses count events that a script can fetch and check: cyclonic
storms and strong earthquakes near each hex. Floods come from a district index instead (flood_severity.py). Droughts are not
mapped: see TODO.md Phase 5.
"""

from __future__ import annotations

import csv
import io
import json

from ..core.source import Source, SourceInfo

IBTRACS = ("https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/"
           "access/csv/ibtracs.NI.list.v04r01.csv")
FIRST_SEASON, LAST_SEASON = 1990, 2025  # IMD (New Delhi RSMC) winds are complete in IBTrACS from 1990
CYCLONIC_KT = 34  # IMD "cyclonic storm": maximum sustained (3-minute) wind of 34 knots or more
BBOX = (60.0, 0.0, 100.0, 40.0)  # lon0, lat0, lon1, lat1: India, its seas and neighbours

USGS = "https://earthquake.usgs.gov/fdsnws/event/1/query"
QUAKE_START, QUAKE_END, QUAKE_MIN_MAG = "1976-01-01", "2025-12-31", 5.0
QUAKE_BBOX = (64.0, 4.0, 100.0, 40.0)


class IBTrACS(Source):
    info = SourceInfo(
        id="ibtracs_ni",
        title="IBTrACS v04r01, North Indian Ocean basin: tropical cyclone best tracks",
        publisher="NOAA National Centers for Environmental Information (best tracks for this basin from the India "
        "Meteorological Department, RSMC New Delhi)",
        homepage="https://www.ncei.noaa.gov/products/international-best-track-archive",
        license="Public domain (U.S. Government work); cite Knapp et al. (2010), IBTrACS, and Gahtan et al. (2024)",
        description="Positions and winds every 3 hours of every storm of the Bay of Bengal and Arabian Sea. Kept: "
        f"the storms of the {FIRST_SEASON}-{LAST_SEASON} seasons whose maximum sustained wind reached {CYCLONIC_KT} knots by IMD's "
        "figures (a cyclonic storm or stronger), with every point IMD gives. IMD's winds are 3-minute means.",
        used_for=["Cyclones lens", "Cyclones year by year"],
    )

    def fetch(self, force=False):
        self.download(IBTRACS, "ibtracs.NI.list.v04r01.csv", force=force)

    def process(self):
        text = (self.raw_dir / "ibtracs.NI.list.v04r01.csv").read_text(encoding="utf-8")
        rows = csv.reader(io.StringIO(text))
        head = next(rows)
        next(rows)  # units row
        col = {k: head.index(k) for k in ("SID", "SEASON", "NAME", "ISO_TIME", "TRACK_TYPE", "NEWDELHI_LAT",
                                          "NEWDELHI_LON", "NEWDELHI_WIND")}
        storms: dict[str, dict] = {}
        for r in rows:
            season = int(r[col["SEASON"]])
            if not FIRST_SEASON <= season <= LAST_SEASON or r[col["TRACK_TYPE"]] != "main":
                continue
            try:
                lat, lon, wind = (float(r[col[k]]) for k in ("NEWDELHI_LAT", "NEWDELHI_LON", "NEWDELHI_WIND"))
            except ValueError:  # IMD gives no position or wind for this time
                continue
            s = storms.setdefault(r[col["SID"]], {"sid": r[col["SID"]], "season": season,
                                                   "name": r[col["NAME"]].strip(), "points": []})
            s["points"].append([round(lon, 2), round(lat, 2), wind, r[col["ISO_TIME"]]])
        out = []
        for s in storms.values():
            pts = sorted(s["points"], key=lambda p: p[3])
            if max(p[2] for p in pts) < CYCLONIC_KT:
                continue
            s["points"] = [p[:3] for p in pts]
            s["times"] = [p[3] for p in pts]  # "1999-10-25 00:00:00", UTC
            out.append(s)
        out.sort(key=lambda s: s["sid"])
        print(f"    {len(out)} cyclonic storms, {FIRST_SEASON}-{LAST_SEASON}")
        return {"vintage": f"IBTrACS v04r01 North Indian basin, {FIRST_SEASON}-{LAST_SEASON} (IMD winds)",
                "_files": ["ibtracs.NI.list.v04r01.csv"], "first_season": FIRST_SEASON, "last_season": LAST_SEASON,
                "cyclonic_kt": CYCLONIC_KT, "storms": out}


class USGSEarthquakes(Source):
    info = SourceInfo(
        id="usgs_earthquakes",
        title=f"USGS ANSS Comprehensive Catalog (ComCat): earthquakes of magnitude {QUAKE_MIN_MAG:g}+ around India",
        publisher="U.S. Geological Survey, Earthquake Hazards Program",
        homepage="https://earthquake.usgs.gov/fdsnws/event/1/",
        license="Public domain (U.S. Government work)",
        description=f"Every earthquake of magnitude {QUAKE_MIN_MAG:g} or more from {QUAKE_START[:4]} to "
        f"{QUAKE_END[:4]} with its epicentre between {QUAKE_BBOX[1]:g}-{QUAKE_BBOX[3]:g}°N and "
        f"{QUAKE_BBOX[0]:g}-{QUAKE_BBOX[2]:g}°E: time, position, depth and magnitude. A count of past "
        "earthquakes, not the official seismic zone map (BIS IS 1893), which is not published as open data.",
        used_for=["Earthquakes lens"],
    )

    def _url(self) -> str:
        lon0, lat0, lon1, lat1 = QUAKE_BBOX
        return (f"{USGS}?format=geojson&eventtype=earthquake&orderby=time-asc&starttime={QUAKE_START}"
                f"&endtime={QUAKE_END}T23:59:59&minmagnitude={QUAKE_MIN_MAG}&minlatitude={lat0}&maxlatitude={lat1}"
                f"&minlongitude={lon0}&maxlongitude={lon1}")

    def fetch(self, force=False):
        self.download(self._url(), "earthquakes.geojson", force=force)

    def process(self):
        doc = json.loads((self.raw_dir / "earthquakes.geojson").read_text(encoding="utf-8"))
        quakes = []
        for f in doc["features"]:
            lon, lat, depth = f["geometry"]["coordinates"][:3]
            p = f["properties"]
            if p.get("mag") is None:
                continue
            quakes.append({"id": f["id"], "lon": round(lon, 3), "lat": round(lat, 3),
                           "depth_km": None if depth is None else round(depth, 1), "mag": p["mag"],
                           "time": p["time"], "place": p.get("place")})
        print(f"    {len(quakes)} earthquakes of magnitude {QUAKE_MIN_MAG:g}+")
        return {"vintage": f"USGS ComCat, M{QUAKE_MIN_MAG:g}+, {QUAKE_START[:4]}-{QUAKE_END[:4]}",
                "_files": ["earthquakes.geojson"], "start": QUAKE_START, "end": QUAKE_END,
                "min_mag": QUAKE_MIN_MAG, "quakes": quakes}
