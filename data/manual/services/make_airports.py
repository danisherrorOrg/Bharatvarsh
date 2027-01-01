"""One-off: India's airports with passenger flights → airports.csv. Not part of the pipeline.

  uv run python data/manual/services/make_airports.py

The airports are those of AAI's table of 2024-25 (data/manual/aai_traffic_2025) with MIN_PASSENGERS or more, without NOT_NOW
and with NEW, each with the page that says so. Names and positions are Wikidata's (https://query.wikidata.org/, CC0), found by
IATA code (P238), or by item where there is none.
"""

from __future__ import annotations

import csv
import io
import json
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT))

MIN_PASSENGERS = 1000
# AAI's name → IATA code, or a Wikidata item, for those not among the big airports of web/data/infrastructure.json.
CODE = {
    "ADAMPUR (JALANDHAR)": "AIP", "AGATTI": "AGX", "BHATINDA": "BUP", "BHAVNAGAR": "BHU", "BHUNTAR (KULLU MANALI)": "KUU", "BIKANER": "BKB",
    "COOCHBEHER": "COH", "CUDDAPAH": "CDP", "GONDIA": "GDB", "HINDON": "Q12693010", "JALGAON": "Q2902579", "KALABURAGI (GULBARGA)": "GBI", "KANDLA": "IXY",
    "KESHOD (JUNAGARH)": "IXK", "KHAJURAHO": "HJR", "KISHANGARH": "KQH", "LAKHIMPUR (LILABARI)": "IXI", "MYSURU": "MYQ", "PAKYONG": "PYG",
    "PUDUCHERRY": "PNY", "REWA": "REW", "RUPSI": "RUP", "SHIMLA": "SLV", "TEZPUR": "TEZ", "TEZU": "TEI", "BILASPUR": "PAB", "JAGDALPUR": "JGB",
    "JEYPORE": "PYB", "KURNOOL": "KJB", "PASIGHAT": "IXT", "PITHORAGARH": "NNS", "ROURKELA": "RRK", "SINDHUDURG": "SDW", "UTKELA": "Q12695425",
    "VIJAYANAGAR": "VDY"}
OLD_VIZAG = "https://www.deccanchronicle.com/southern-states/andhra-pradesh/visakhapatnam-airport-halts-civilian-flights-after-seven-decades-1975059"
IDLE = "https://www.deccanherald.com/india/18-airports-under-udan-including-karnatakas-bidar-and-shivamogga-do-not-have-scheduled-flights-now-govt-4271309"
NOT_NOW = {
    "VISAKHAPATNAM": OLD_VIZAG, "SHIVAMOGGA": IDLE, "ALIGARH": IDLE, "CHITRAKOOT": IDLE, "JAMSHEDPUR": IDLE,
    "LUDHIANA": "https://indianinfrastructure.com/2026/09/09/on-a-growth-path-key-developments-in-the-aviation-sector/",  # Halwara took over
    # Charter, private and helicopter flights only.
    "BENGALURU (HAL)": "charter", "HYDERABAD (BEGUMPET)": "charter", "JUHU": "helicopters", "MUNDRA": "private",
}
WINTER = "https://www.tribuneindia.com/news/india/new-airports-in-hisar-amravati-purnia-and-rupsi-added-to-winter-schedule-2025-ministry-of-civil-aviation"
AVIATION = "https://indianinfrastructure.com/2026/09/09/on-a-growth-path-key-developments-in-the-aviation-sector/"
NEW = {"HSS": ("Hisar", WINTER), "AVR": ("Amravati", WINTER), "PXN": ("Purnea", WINTER), "NMI": ("Navi Mumbai", AVIATION),
       "DXN": ("Noida (Jewar)", AVIATION), "VTZ": ("Visakhapatnam (Bhogapuram)", AVIATION), "Q109973429": ("Ludhiana (Halwara)", AVIATION)}
# The town to name on a card, where AAI's name in small letters does not say it well.
PLACE = {
    "BARAPANI (SHILLONG)": "Shillong", "COOCHBEHER": "Cooch Behar", "CUDDAPAH": "Kadapa", "GAGGAL (KANGRA)": "Kangra", "GOA": "Goa (Dabolim)",
    "GOA (MOPA)": "Goa (Mopa)", "HUBBALI": "Hubballi", "MOHANBARI (DIBRUGARH)": "Dibrugarh", "NASIK (HAL OZAR)": "Nashik", "BHATINDA": "Bathinda",
    "BHUNTAR (KULLU MANALI)": "Kullu", "AURANGABAD": "Chhatrapati Sambhajinagar", "HINDON": "Ghaziabad (Hindon)", "PORT BLAIR": "Sri Vijaya Puram",
    "LAKHIMPUR (LILABARI)": "North Lakhimpur", "ADAMPUR (JALANDHAR)": "Jalandhar (Adampur)", "VIJAYANAGAR": "Vidyanagar"}
# Items that share an IATA code with the airport: a town, an air force base; for Rewa the
# town's own position, where the other item is the airstrip at Chorhata.
DROP = {"Q35293536", "Q463252", "Q631849", "Q3017040"}
QUERY = """SELECT ?s ?sLabel ?c ?iata WHERE { ?s wdt:P238 ?iata; wdt:P17 wd:Q668; wdt:P625 ?c.
SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }"""


def main() -> None:
    url = "https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"query": QUERY})
    req = urllib.request.Request(url, headers={"Accept": "text/csv", "User-Agent": "map-data-script/1.0"})
    at = {}
    items = [c for c in [*CODE.values(), *NEW] if re.fullmatch(r"Q\d+", c)]
    rows = list(csv.DictReader(io.StringIO(urllib.request.urlopen(req, timeout=120).read().decode())))
    query = "SELECT ?s ?sLabel ?c WHERE { VALUES ?s { %s } ?s wdt:P625 ?c. SERVICE wikibase:label { bd:serviceParam wikibase:language \"en\". } }"
    req = urllib.request.Request("https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"query": query % " ".join(f"wd:{q}" for q in items)}),
                                 headers=req.headers)
    rows += [{**r, "iata": r["s"].rsplit("/", 1)[1]} for r in csv.DictReader(io.StringIO(urllib.request.urlopen(req, timeout=120).read().decode()))]
    for r in rows:
        lon, lat = re.fullmatch(r"Point\((\S+) (\S+)\)", r["c"]).groups()
        at.setdefault(r["iata"], []).append((r["s"].rsplit("/", 1)[1], r["sLabel"], float(lon), float(lat)))
    big = {a["aai_name"]: a["id"] for a in json.loads((ROOT / "web/data/infrastructure.json").read_text())["airports"]}
    with open(ROOT / "data/manual/aai_traffic_2025/annex3c_total_passengers.csv", newline="") as f:
        table = {r["airport"]: int(r["passengers_2024_25"]) for r in csv.DictReader(f)}
    todo = [(CODE.get(n) or big.get(n), PLACE.get(n) or re.sub(r"\s*\(.*", "", n).title(), v, "") for n, v in table.items()
            if v >= MIN_PASSENGERS and n not in NOT_NOW] + [(c, n, "", url) for c, (n, url) in NEW.items()]
    out = []
    for code, place, people, page in todo:
        if code not in at:
            raise SystemExit(f"no position for {place} ({code})")
        # Two items can have one code (an airport and its air force station, or the old one): DROP takes the wrong one out.
        found = [a for a in at[code] if a[0] not in DROP]
        if len({(round(a[2], 2), round(a[3], 2)) for a in found}) > 1:
            raise SystemExit(f"{place}: more than one position, {found}")
        qid, name, lon, lat = found[0]
        name = name if name != qid else f"{place} Airport"
        out.append([code if code != qid else "", qid, place, name, f"{lon:.5f}", f"{lat:.5f}", people, page])
    out.sort(key=lambda r: r[2])
    with open(HERE / "airports.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["iata", "id", "place", "name", "lon", "lat", "passengers_2024_25", "since"])
        w.writerows(out)
    print(f"{len(out)} airports, {len(NEW)} of them new since the table")


if __name__ == "__main__":
    main()
