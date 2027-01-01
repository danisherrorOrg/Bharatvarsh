"""NFHS-5 (National Family Health Survey 2019-21): district fact-sheet indicators.

IIPS publishes the 707 district fact sheets as PDFs only (http://rchiips.org/nfhs/districtfactsheet_NFHS-5.shtml).
Their tables were converted to CSV by Sai Siddhardha Kalla (https://github.com/SaiSiddhardhaKalla/NFHS, "India.csv":
707 districts of 2017 in 29 states and 8 UTs; phase 1 taken from Pratap Vardhan's CC BY 4.0 conversion,
https://github.com/pratapvardhan/NFHS-5). The file is fetched at a fixed commit so builds are repeatable. Checked on
2026-12-20: for the 340 phase-1 districts in both conversions the four indicators used here agree exactly.

The states' own figures are from the 36 state fact sheets (Pratap Vardhan's NFHS-5-States.csv, CC BY 4.0): a state's figure is
not the mean of its districts.

Districts are keyed by the `State` and `District` columns (the fact sheet's own names). The converter's extra
`DISTRICT` column (a 2011 census name with a serial) is blank for districts made after 2011 and wrong in places
(Meghalaya), so it is not used, except to fix one flaw: the `District` column says "Sahibganj" twice in Jharkhand,
and the second block is Saraikela-Kharsawan (`DISTRICT` "Saraikela-kharsawan_24"). A "Data Not Available" block of
Jammu & Kashmir (all zeros) is dropped, and "Chhattisgarh " (trailing space) is Chhattisgarh. `DT_CEN_CD` is a serial
within the state, not the Census district code, so districts are matched to the map by name
(pipeline/build/health.py).

Eight district sheets carry a neighbour's name (TRUE_NAME). The NFHS-6 sheets print the same NFHS-5 figures under other names, and those are right:
* Delhi: IIPS's later NFHS-5 report on Delhi (https://dhsprogram.com/pubs/pdf/FR374/FR374_Delhi.pdf, "Contraceptive Prevalence Rate by District") has
  North lowest (57%) and South East highest (84%). On the first sheets those figures stand under North West and South.
* Mahrajganj: NITI Aayog's profile (https://www.niti.gov.in/sites/default/files/2022-07/Mahrajganj-Uttar%20Pradesh.pdf) has 1,116 females per 1,000
  males, 40% stunted and 67% with sanitation: the sheet named Mahoba. It is also like Mahrajganj's neighbours (Gorakhpur 1,089, Kushinagar 1,145),
  and the other like Mahoba's (Banda 956, Hamirpur 1,003).
Read on 2027-01-01.
"""

from __future__ import annotations

import csv
import io
import re

from ..core.source import Source, SourceInfo

COMMIT = "3403a17c5717fe08dc6414980965e5af83209411"  # main on 2022-05-19
URL = f"https://raw.githubusercontent.com/SaiSiddhardhaKalla/NFHS/{COMMIT}/India.csv"

STATES_COMMIT = "93c67fed2403c8e533d178d293c5ba0411892b1e"
STATES_URL = f"https://raw.githubusercontent.com/pratapvardhan/NFHS-5/{STATES_COMMIT}/NFHS-5-States.csv"

# key → the fact sheet's indicator text in the CSV (numbering and footnote marks removed by the converter).
INDICATORS = {
    "stunting": "Children under 5 years who are stunted (height for age) (%)",
    "institutional_births": "Institutional births (%)",
    "clean_fuel": "Households using clean fuel for cooking (%)",
    "sanitation": "Population living in households that use an improved sanitation facility (%)",
}

# The same four in the states' file, which keeps the numbers and the footnote marks.
STATE_INDICATORS = {
    "stunting": re.compile(r"5 years who are stunted"), "institutional_births": re.compile(r"Institutional births \(%\)"),
    "clean_fuel": re.compile(r"clean fuel for cooking"), "sanitation": re.compile(r"improved sanitation facility"),
}

# NFHS state name (as in the CSV, stripped) → today's state/UT code.
STATES = {
    "Andaman & Nicobar Island": "IN-AN", "Andhra Pradesh": "IN-AP", "Arunachal Pradesh": "IN-AR", "Assam": "IN-AS",
    "Bihar": "IN-BR", "Chandigarh": "IN-CH", "Chhattisgarh": "IN-CG", "Dadra & Nagar Haveli": "IN-DH",
    "Daman & Diu": "IN-DH", "Goa": "IN-GA", "Gujarat": "IN-GJ", "Haryana": "IN-HR", "Himachal Pradesh": "IN-HP",
    "Jammu & Kashmir": "IN-JK", "Jharkhand": "IN-JH", "Karnataka": "IN-KA", "Kerala": "IN-KL", "Ladakh": "IN-LA",
    "Lakshadweep": "IN-LD", "Madhya Pradesh": "IN-MP", "Maharashtra": "IN-MH", "Manipur": "IN-MN",
    "Meghalaya": "IN-ML", "Mizoram": "IN-MZ", "NCT of Delhi": "IN-DL", "Nagaland": "IN-NL", "Odisha": "IN-OD",
    "Puducherry": "IN-PY", "Punjab": "IN-PB", "Rajasthan": "IN-RJ", "Sikkim": "IN-SK", "Tamil Nadu": "IN-TN",
    "Telangana": "IN-TS", "Tripura": "IN-TR", "Uttar Pradesh": "IN-UP", "Uttarakhand": "IN-UK", "West Bengal": "IN-WB",
}


# (NFHS state, name on the sheet) → the district it describes; see the top of this file.
TRUE_NAME = {
    ("NCT of Delhi", "North West"): "North", ("NCT of Delhi", "North"): "North East", ("NCT of Delhi", "North East"): "North West",
    ("NCT of Delhi", "South West"): "South", ("NCT of Delhi", "South"): "South East", ("NCT of Delhi", "South East"): "South West",
    ("Uttar Pradesh", "Mahoba"): "Mahrajganj", ("Uttar Pradesh", "Mahrajganj"): "Mahoba",
}


def _num(v: str) -> float | None:
    v = re.sub(r"[()*,\s]", "", v or "")
    try:
        return float(v)
    except ValueError:
        return None


class NFHS5Districts(Source):
    info = SourceInfo(
        id="nfhs5_districts",
        title="NFHS-5 (2019-21) district fact sheets: stunting, institutional births, clean cooking fuel, sanitation",
        publisher="International Institute for Population Sciences (IIPS), Mumbai, for the Ministry of Health and "
        "Family Welfare; CSV conversion by Sai Siddhardha Kalla and Pratap Vardhan",
        homepage="http://rchiips.org/nfhs/districtfactsheet_NFHS-5.shtml",
        license="Government of India open data (GODL-India); attribution: NFHS-5, IIPS and MoHFW. Conversion: "
        "github.com/SaiSiddhardhaKalla/NFHS, which states no licence (phase 1 from github.com/pratapvardhan/NFHS-5, CC BY 4.0)",
        description="Four indicators from the NFHS-5 district fact sheets for the 707 districts of 2017, surveyed "
        "June 2019 to April 2021: children under 5 who are stunted (height for age), births in a health facility, "
        "households cooking with clean fuel (electricity, LPG/natural gas, biogas), and people in households using "
        "an improved sanitation facility. Survey estimates from a sample of about 1,500-1,800 households per "
        "district, so each carries sampling error; the fact sheets mark values based on few cases. "
        "Eight sheets (six of Delhi, Mahoba and Mahrajganj) carry a neighbour's name; here their figures are under the right one.",
        used_for=["Health lenses", "District health figures"],
    )

    def fetch(self, force=False):
        self.download(URL, "India.csv", force=force)
        self.download(STATES_URL, "NFHS-5-States.csv", force=force)

    def process(self):
        text = (self.raw_dir / "India.csv").read_text(encoding="utf-8-sig")
        wanted = {v: k for k, v in INDICATORS.items()}
        districts: dict[tuple[str, str], dict] = {}
        unknown = set()
        for r in csv.DictReader(io.StringIO(text)):
            key = wanted.get(r["Indicator"].strip())
            if not key:
                continue
            state = " ".join(r["State"].split())
            name = " ".join(r["District"].split())
            if state == "Jharkhand" and r["DISTRICT"].lower().startswith("saraikela"):
                name = "Saraikela-Kharsawan"
            name = TRUE_NAME.get((state, name), name)
            if name == "Data Not Available":
                continue
            if state not in STATES:
                unknown.add(state)
                continue
            d = districts.setdefault((state, name), {"state": STATES[state], "nfhs_state": state, "name": name})
            v = _num(r["NFHS 5"])
            if key in d and d[key] != v:
                raise ValueError(f"NFHS {state}/{name}: two values for {key}: {d[key]} and {v}")
            d[key] = v
        if unknown:
            raise ValueError(f"NFHS states without a code: {sorted(unknown)}")
        rows = sorted(districts.values(), key=lambda d: (d["state"], d["name"]))
        missing = [d["name"] for d in rows if any(d.get(k) is None for k in INDICATORS)]
        print(f"    NFHS-5: {len(rows)} districts" + (f"; some indicator missing in {missing}" if missing else ""))
        if not 700 <= len(rows) <= 710:
            raise ValueError(f"expected the 707 NFHS-5 districts, got {len(rows)}")
        return {"vintage": "NFHS-5 (2019-21) district fact sheets", "_files": ["India.csv", "NFHS-5-States.csv"],
                "indicators": INDICATORS, "districts": rows, "states": self._states()}

    def _states(self) -> dict[str, dict]:
        """State or UT code → {indicator: %}, urban and rural together, as its own fact sheet has them."""
        names = {re.sub(r"\W", "", k): v for k, v in STATES.items()} | {
            "AndamanNicobarIslands": "IN-AN", "NCTDelhi": "IN-DL", "DadraNagarHaveliandDamanDiu": "IN-DH"}
        out: dict[str, dict] = {}
        with open(self.raw_dir / "NFHS-5-States.csv", encoding="utf-8-sig", newline="") as f:
            for r in csv.DictReader(f):
                key = next((k for k, words in STATE_INDICATORS.items() if words.search(r["indicator"])), None)
                if key and r["state"] != "India":
                    out.setdefault(names[re.sub(r"\W", "", r["state"])], {})[key] = _num(r["nfhs5_total"])
        if len(out) != 36 or any(len(v) != len(INDICATORS) for v in out.values()):
            raise ValueError(f"NFHS-5 states: expected {len(INDICATORS)} figures for 36 states and UTs, got {len(out)}")
        return out

