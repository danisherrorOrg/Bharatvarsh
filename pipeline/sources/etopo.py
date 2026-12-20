import csv

from ..core.fetch import OfflineError
from ..core.source import Source, SourceInfo

# ETOPO1 (1 arc-minute) via NOAA ERDDAP, sampled every 3rd point (~5.5 km, about 23 samples per 16 km hex; the
# 5th point the US map used at 25 km gives only ~8 per hex here, too few to tell hills from flat land). The window covers the whole hex grid,
# which reaches lon 62.1-103.3, lat 3.8-38.9 at its corners (see MAP_BBOX in core/geo.py): hexes with no samples
# would become "deep ocean", which is wrong on the land in the top corners.
STRIDE = 3
LAT, LON = (3, 40), (61, 104)
QUERY = f"?altitude%5B({LAT[0]}):{STRIDE}:({LAT[1]})%5D%5B({LON[0]}):{STRIDE}:({LON[1]})%5D"
# upwell answers; coastwatch (the original usaciv host) timed out in the 2026-12-20 feasibility check. Both serve
# the same ERDDAP dataset, so coastwatch is kept as a fallback.
HOSTS = ["https://upwell.pfeg.noaa.gov", "https://coastwatch.pfeg.noaa.gov"]
FILE = f"etopo_lat{LAT[0]}_{LAT[1]}_lon{LON[0]}_{LON[1]}_stride{STRIDE}.csv"


class Etopo(Source):
    info = SourceInfo(
        id="etopo",
        title="ETOPO1 global relief model",
        publisher="NOAA National Centers for Environmental Information (via ERDDAP)",
        homepage="https://www.ncei.noaa.gov/products/etopo-global-relief-model",
        license="Public domain (U.S. Government work)",
        description="Land elevation and ocean depth, sampled every ~5.5 km. Each hex's relief (flat, hills, mountains, "
        "peaks) comes from the mean and roughness (standard deviation) of the land samples inside it.",
        used_for=["Relief (hills, mountains)", "Hill-shading", "Ocean depth"],
    )

    def fetch(self, force=False):
        for k, host in enumerate(HOSTS):
            try:
                self.download(f"{host}/erddap/griddap/etopo180.csv{QUERY}", FILE, force=force)
                return
            except OfflineError:
                raise
            except Exception as exc:  # network failure: try the next mirror
                if k == len(HOSTS) - 1:
                    raise
                print(f"    {host} failed ({exc}); trying {HOSTS[k + 1]}")

    def process(self):
        lat, lon, alt = [], [], []
        with open(self.raw_dir / FILE, newline="") as f:
            rows = csv.reader(f)
            next(rows), next(rows)  # header + units
            for la, lo, al in rows:
                if al == "NaN":
                    continue
                lat.append(round(float(la), 4))
                lon.append(round(float(lo), 4))
                alt.append(int(float(al)))
        return {
            "vintage": "ETOPO1, 1 arc-minute, sampled every ~5.5 km",
            "_files": [FILE],
            "lat": lat,
            "lon": lon,
            "alt": alt,
        }
