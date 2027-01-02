"""NFHS-6 (National Family Health Survey 2023-24): stunting and births in hospital, by district and by state.

IIPS publishes the district fact sheets as PDFs only, behind a guest form (https://www.nfhsiips.in/nfhsuser/publication.php).
Nabin Kumar Patra read them into CSV (https://github.com/nabinpatra007/nfhs6-district-data-india), fetched here at a fixed
commit. Each row has the NFHS-5 figure that the sheet prints beside the new one, blank where the district's borders changed.
That file lacks the district of Puducherry. Its figures are from a second volunteer's table of the same sheets, by Sravan Pallapothu
(https://github.com/sravanpallapothu/nfhs-public-dashboard), copied to data/manual/nfhs6_2024/puducherry.csv: see the README entry there.
The states' and India's figures are from the official fact sheets themselves (data/manual/nfhs6_2024, see its README entry),
where the checks made on the volunteer's file are written down too.

Of the four NFHS-5 figures on the map only these two are in the new fact sheets: clean cooking fuel and improved sanitation are
not printed in them. Manipur was not surveyed.

Terms (read 2027-01-01): IIPS's copyright policy (https://www.iipsdata.ac.in/Copyright-Policy) lets its material be reproduced
free of charge, accurately, not in a misleading context and with the source prominently acknowledged. A stricter notice on
https://www.nfhsiips.in/nfhsuser/datarequest.php (no commercial use, nothing derived without permission) stands on the form for the
survey's unit-level records, which are not used here.
"""

from __future__ import annotations

import csv
import re

from ..core.source import Source, SourceInfo
from ._manual import copy_manual
from .nfhs5 import STATES as NFHS5_STATES

COMMIT = "048fbf28901e374facff6780ff0584f3254ae36b"  # main on 2026-09-21
URL = f"https://raw.githubusercontent.com/nabinpatra007/nfhs6-district-data-india/{COMMIT}/data/all_india_nfhs6_district.csv"
SHEETS = "https://www.nfhsiips.in/nfhsuser/assets/National%20Family%20Health%20Survey%20(NFHS-6)%202023-2024%20Fact%20Sheets.pdf"
FILE, STATE_FILE, PY_FILE = "all_india_nfhs6_district.csv", "states.csv", "puducherry.csv"
PY_URL = ("https://docs.google.com/spreadsheets/d/e/2PACX-1vSpS9PZF9aVMVEGX0A9LdN1jsggbw0Kae-9gsrdwG7wqRp0Tr_MVrwfzOcGJx5TPYogFkLysZnPKs6E/"
          "pub?gid=836994213&single=true&output=csv")

INDICATORS = {"stunting": re.compile(r"^Children under 5 years who are stunted"),
              "institutional_births": re.compile(r"^Institutional births \(%\)")}
DH = "Dadra & Nagar Haveli And Daman & Diu"
# The volunteer's file has four tables under the one name DH, in the order of the PDF: the union territory, then its
# districts. Each was told by the NFHS-5 figures printed in it, which are those of the three districts' NFHS-5 sheets.
DH_TABLES = [None, "Dadra & Nagar Haveli", "Daman", "Diu"]


def _key(name: str) -> str:
    return re.sub(r"[^a-z]", "", name.lower().replace("&", "and"))


STATES = {_key(k): v for k, v in NFHS5_STATES.items()} | {
    "andamanandnicobarislands": "IN-AN", "dadraandnagarhavelianddamananddiu": "IN-DH"}


def _num(v: str) -> float | None:
    return float(v) if re.fullmatch(r"\d+(\.\d+)?", v or "") else None


def read_rows(raw_dir) -> list[dict]:
    """The rows of the volunteer's file, then those of Puducherry district, which it lacks."""
    rows = []
    for name in (FILE, PY_FILE):
        with open(raw_dir / name, encoding="utf-8-sig", newline="") as f:
            rows += csv.DictReader(f)
    return rows


class NFHS6Districts(Source):
    info = SourceInfo(
        id="nfhs6_districts",
        title="NFHS-6 (2023-24) fact sheets: stunting and institutional births",
        publisher="International Institute for Population Sciences (IIPS), Mumbai, for the Ministry of Health and "
        "Family Welfare; CSV conversion of the district sheets by Nabin Kumar Patra (Puducherry district: Sravan Pallapothu)",
        homepage="https://www.nfhsiips.in/nfhsuser/release-details.php",
        license="© IIPS. Reproduced under its copyright policy (https://www.iipsdata.ac.in/Copyright-Policy): free of charge, "
        "accurately and with the source acknowledged. Conversion: github.com/nabinpatra007/nfhs6-district-data-india, "
        "whose MIT licence covers its code, not the survey's figures",
        description="Children under 5 who are stunted (height for age) and births in a health facility, for 715 districts, the "
        "states and India, surveyed May 2023 to December 2024, each with the NFHS-5 (2019-21) figure printed beside it. "
        "IIPS calls these results provisional. Estimates from a sample, so each carries sampling error and a small change "
        "may be chance. Manipur was not surveyed.",
        used_for=["Stunting and birth lenses", "Change since 2019-21", "District and state health figures"],
    )

    def fetch(self, force=False):
        self.download(URL, FILE, force=force)
        copy_manual(self, "nfhs6_2024", {STATE_FILE: SHEETS}, force=force)
        copy_manual(self, "nfhs6_2024", {PY_FILE: PY_URL}, force=force, transcribed_from="CSV")

    def process(self):
        rows = read_rows(self.raw_dir)
        districts: dict[tuple[str, str], dict] = {}
        table = -1  # which of DH's tables
        for r in rows:
            name = " ".join(r["district"].split())
            if r["state"] == DH:
                table += r["indicator_no"] == "1"
                name = DH_TABLES[table]
                if name is None:
                    continue
            key = next((k for k, words in INDICATORS.items() if words.search(r["indicator"])), None)
            if not key:
                continue
            state = STATES[_key(r["state"])]
            d = districts.setdefault((state, name), {"state": state, "name": name})
            if key in d:
                raise ValueError(f"NFHS-6 {state}/{name}: two rows for {key}")
            d[key], d[f"{key}_before"] = _num(r["nfhs6_value"]), _num(r["nfhs5_value"])
        out = sorted(districts.values(), key=lambda d: (d["state"], d["name"]))
        short = [d["name"] for d in out if any(d.get(k) is None for k in INDICATORS)]
        if len(out) != 715 or short or table != len(DH_TABLES) - 1:
            raise ValueError(f"expected 715 NFHS-6 districts with both figures, got {len(out)}; without: {short}")
        states: dict[str, dict] = {}
        with open(self.raw_dir / STATE_FILE, encoding="utf-8", newline="") as f:
            for r in csv.DictReader(f):
                s = states.setdefault("IN" if r["name"] == "India" else STATES[_key(r["name"])], {})
                s[r["indicator"]], s[f"{r['indicator']}_before"] = _num(r["nfhs6_total"]), _num(r["nfhs5_total"])
        nation = states.pop("IN")
        if len(states) != 35 or any(len(s) != 4 or None in s.values() for s in (*states.values(), nation)):
            raise ValueError(f"expected two figures for 35 states and union territories, got {len(states)}")
        return {"vintage": "NFHS-6 (2023-24) fact sheets, provisional", "_files": [FILE, STATE_FILE, PY_FILE],
                "districts": out, "states": states, "nation": nation}
