"""The timetable of Indian Railways: every train with every station it passes, and when.

Indian Railways publishes its timetable as pages and PDFs, not as open data. This copy was gathered by two volunteers of DataMeet, a
community for open data in India, in 2016 and put in the public domain (CC0). It is the timetable of that summer: trains begun since,
such as the Vande Bharat trains, are not in it.
"""

from __future__ import annotations

import json
from collections import defaultdict

from ..core.source import Source, SourceInfo

COMMIT = "e0c538a1e41ae5eace454d2818902e1065608e16"  # 8 August 2016, the last one
BASE = f"https://raw.githubusercontent.com/datameet/railways/{COMMIT}"
FILES = ("stations.json", "trains.json", "schedules.json")


def minute(text: str | None) -> float | None:
    """"16:55:30" → minutes after midnight; "None" → None."""
    if not text or text == "None":
        return None
    h, m, s = text.split(":")
    return int(h) * 60 + int(m) + int(s) / 60


class TrainTimetable(Source):
    info = SourceInfo(
        id="train_timetable",
        title="Indian Railways data: stations, trains and schedules (August 2016)",
        publisher="DataMeet; gathered by Sanjay Bhangar and Sajjad Anwar",
        homepage="https://github.com/datameet/railways",
        license="CC0 1.0 (public domain dedication, in the repository's README)",
        description="5,208 trains with the time at every station they stop at or pass, and the positions of some 8,700 stations. It is the timetable "
        "of 2016, not of today, and not from Indian Railways itself. It does not say on which days of the week a train runs. Mumbai's "
        f"suburban trains are missing, and most of Kolkata's. Files are pinned to the commit {COMMIT[:7]} of 8 August 2016.",
        used_for=["Trains through a day"],
    )

    def fetch(self, force=False):
        for f in FILES:
            self.download(f"{BASE}/{f}", f, force=force)

    def process(self):
        stations, trains, rows = (json.loads((self.raw_dir / f).read_text(encoding="utf-8")) for f in FILES)
        calls = defaultdict(list)
        for r in sorted(rows, key=lambda r: r["id"]):  # in the order of the way
            a, d = minute(r["arrival"]), minute(r["departure"])
            if r["day"] is None or (a is None and d is None):
                continue
            calls[r["train_number"]].append([r["station_code"], r["day"], d if a is None else a, a if d is None else d])
        out = []
        for t in trains["features"]:
            p = t["properties"]
            out.append({"number": p["number"], "name": p["name"], "type": p["type"], "km": p["distance"], "calls": calls[p["number"]]})
        names = {r["station_code"]: r["station_name"] for r in rows}
        places = {f["properties"]["code"]: f for f in stations["features"]}
        return {"vintage": "Timetable of 2016 (DataMeet, 8 August 2016)", "_files": list(FILES),
                "stations": {c: {"name": f["properties"]["name"] or names.get(c), "at": [round(v, 5) for v in f["geometry"]["coordinates"][:2]] if f["geometry"] else None}
                             for c, f in sorted(places.items())},
                "trains": sorted(out, key=lambda t: t["number"])}
