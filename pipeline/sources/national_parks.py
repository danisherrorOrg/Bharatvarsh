"""India's national parks with their notified areas (Wildlife Institute of India, ENVIS Resource Partner table).

The table is plain HTML: state, number, name, year, area in km². It is read from the Internet Archive's capture of
13 September 2025 ("as on February, 2025") so builds are repeatable. Positions are hand positions, one per park the map
shows (data/manual/national_parks/positions.csv, with a URL each).
"""

from __future__ import annotations

import csv
import html
import re

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

PAGE = "https://wiienvis.nic.in/Database/npa_8231.aspx"
URL = f"https://web.archive.org/web/20250913191725id_/{PAGE}"
FILE, POSITIONS = "npa_8231.html", "positions.csv"


def parse(text: str) -> list[dict]:
    """Rows of (state,) number, name, year, area: the state is given on its first row only."""
    out, state = [], None
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>", text, re.S):
        cells = [" ".join(html.unescape(re.sub("<[^>]+>", " ", c)).split())
                 for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", row, re.S)]
        if len(cells) == 5 and cells[1].isdigit():
            state, cells = cells[0], cells[1:]
        if len(cells) == 4 and cells[0].isdigit() and re.fullmatch(r"\d+(\.\d+)?", cells[3]):
            out.append({"name": cells[1], "state": state, "year": int(cells[2]) if cells[2].isdigit() else None,
                        "area_km2": float(cells[3])})
    return out


class NationalParks(Source):
    info = SourceInfo(
        id="national_parks",
        title="National Parks of India (table of protected areas, February 2025)",
        publisher="Wildlife Institute of India, ENVIS Resource Partner on Wildlife & Protected Areas (MoEFCC and State "
        "Forest Departments)",
        homepage=PAGE,
        license="Government of India publication (GODL-India); attribution: Wildlife Institute of India. Positions: Wikipedia "
        "(CC BY-SA 4.0) and Wikidata (CC0)",
        description="Every national park of India with its state, year and notified area. The area is the park's own, "
        "not the larger tiger reserve or sanctuary around it.",
        used_for=["Wonders: largest national parks"],
    )

    def fetch(self, force=False):
        self.download(URL, FILE, force=force)
        copy_manual(self, "national_parks", {POSITIONS: "https://en.wikipedia.org/"}, force,
                    transcribed_from="hand positions (Wikipedia / Wikidata; the URL of each is in the file)")

    def process(self):
        parks = parse((self.raw_dir / FILE).read_text(encoding="utf-8", errors="replace"))
        if not 100 <= len(parks) <= 120:
            raise ValueError(f"expected about 106 national parks, got {len(parks)}: has the page's layout changed?")
        with open(self.raw_dir / POSITIONS, encoding="utf-8", newline="") as f:
            positions = {r["park"]: {"name": r["name"], "lat": float(r["lat"]), "lon": float(r["lon"])}
                         for r in csv.DictReader(f)}
        return {"vintage": "WII ENVIS, February 2025", "_files": [FILE, POSITIONS], "parks": parks,
                "positions": positions}
