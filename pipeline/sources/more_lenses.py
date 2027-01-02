"""Sources of the lenses of issue 25 that no other source of the map holds: more of the health surveys' fact sheets, the houses of
Census 2011, and figures that exist for whole states only. The builder is pipeline/build/more_lenses.py.

* NFHS-6 (2023-24) and NFHS-5 (2019-21) district fact sheets: the files of nfhs6.py and nfhs5.py, other rows. The terms are theirs.
  Anaemia comes from NFHS-5, because the NFHS-6 sheets print no anaemia figure.
* Houses, Census 2011: the Census's Houselisting Primary Census Abstract, as scraped from censusindia.gov.in by the project
  https://github.com/pigshell/india-census-2011. Its README asks to validate before use, and the Census's own site drops connections from
  where this was built, so process() holds the file against itself and the builder holds it against the Census tables the map already has.
* Night lights: brightness per district from the satellites' monthly pictures, as worked out by the project
  https://github.com/yashveeeeeeer/india-district-nightlights-viirs. The pictures are free of copyright and free to use
  (https://developers.google.com/earth-engine/datasets/catalog/NOAA_VIIRS_DNB_MONTHLY_V1_VCMCFG, terms of use).
* States: tables of the RBI Handbook of Statistics on Indian States and of the NFHS-6 state sheets, copied to
  data/manual/state_lenses (how they were read and checked: data/manual/README.md).
"""

from __future__ import annotations

import csv
import re

from ..core.source import Source, SourceInfo
from ._manual import copy_manual
from . import nfhs5, nfhs6
from .rbi_gsdp import CODES

NFHS6_ROWS = {
    "age_under15": re.compile(r"^Population below age 15 years"),
    "age_over60": re.compile(r"^Population age 60 years and above"),
    "women_school10": re.compile(r"^Women with 10 or more years of schooling"),
    "women_internet": re.compile(r"^Women who have ever used the internet"),
    "health_insurance": re.compile(r"^Households with any usual member covered under a health insurance"),
    "vaccinated": re.compile(r"^Children age 12-23 months fully vaccinated based on information from either"),
}
MAY_BE_MISSING = {"vaccinated"}  # "*": fewer than 25 children of that age in the district's sample


class NFHS6More(Source):
    info = SourceInfo(
        id="nfhs6_more",
        title="NFHS-6 (2023-24) fact sheets: age, schooling, internet, insurance, vaccination",
        publisher=nfhs6.NFHS6Districts.info.publisher,
        homepage=nfhs6.NFHS6Districts.info.homepage,
        license=nfhs6.NFHS6Districts.info.license,
        description="Six more rows of the NFHS-6 district fact sheets, for 715 districts, surveyed May 2023 to December 2024: people "
        "under 15 and people of 60 and over, women with 10 or more years of school, women who have ever used the internet, homes with "
        "health insurance, and children fully vaccinated. IIPS calls these results provisional. Estimates from a sample. Manipur was "
        "not surveyed.",
        used_for=["Lenses of age, schooling, internet, insurance and vaccination"],
    )

    def fetch(self, force=False):
        self.download(nfhs6.URL, nfhs6.FILE, force=force)
        copy_manual(self, "nfhs6_2024", {nfhs6.PY_FILE: nfhs6.PY_URL}, force=force, transcribed_from="CSV")

    def process(self):
        rows = nfhs6.read_rows(self.raw_dir)
        districts: dict[tuple[str, str], dict] = {}
        table = -1  # which of DH's four tables (nfhs6.DH_TABLES)
        for r in rows:
            name = " ".join(r["district"].split())
            if r["state"] == nfhs6.DH:
                table += r["indicator_no"] == "1"
                name = nfhs6.DH_TABLES[table]
                if name is None:
                    continue
            state = nfhs6.STATES[nfhs6._key(r["state"])]
            key = next((k for k, words in NFHS6_ROWS.items() if words.search(r["indicator"])), None)
            if not key:
                continue
            d = districts.setdefault((state, name), {"state": state, "name": name})
            if key in d:
                raise ValueError(f"NFHS-6 {state}/{name}: two rows for {key}")
            d[key] = nfhs6._num(r["nfhs6_value"])
        out = sorted(districts.values(), key=lambda d: (d["state"], d["name"]))
        short = [(d["name"], k) for d in out for k in NFHS6_ROWS if k not in d or (d[k] is None and k not in MAY_BE_MISSING)]
        if len(out) != 715 or short:
            raise ValueError(f"expected 715 NFHS-6 districts with six rows, got {len(out)}; missing: {short[:10]}")
        return {"vintage": "NFHS-6 (2023-24) fact sheets, provisional", "_files": [nfhs6.FILE, nfhs6.PY_FILE], "districts": out}


class NFHS5Anaemia(Source):
    INDICATOR = "All women age 15-49 years who are anaemic (%)"
    info = SourceInfo(
        id="nfhs5_anaemia",
        title="NFHS-5 (2019-21) district fact sheets: anaemia in women",
        publisher=nfhs5.NFHS5Districts.info.publisher,
        homepage=nfhs5.NFHS5Districts.info.homepage,
        license=nfhs5.NFHS5Districts.info.license,
        description="Women of 15 to 49 whose blood has too little haemoglobin, from the NFHS-5 district fact sheets for the 707 districts of "
        "2017, surveyed June 2019 to April 2021. Estimates from a sample. The newer survey, NFHS-6, prints no figure for anaemia.",
        used_for=["Lens of anaemia in women"],
    )

    def fetch(self, force=False):
        self.download(nfhs5.URL, "India.csv", force=force)

    def process(self):
        districts: dict[tuple[str, str], dict] = {}
        with open(self.raw_dir / "India.csv", encoding="utf-8-sig", newline="") as f:
            for r in csv.DictReader(f):
                if r["Indicator"].strip() != self.INDICATOR:
                    continue
                state, name = " ".join(r["State"].split()), " ".join(r["District"].split())
                if state == "Jharkhand" and r["DISTRICT"].lower().startswith("saraikela"):
                    name = "Saraikela-Kharsawan"  # the file's flaw, see nfhs5.py
                name = nfhs5.TRUE_NAME.get((state, name), name)
                if name == "Data Not Available":
                    continue
                if (state, name) in districts:
                    raise ValueError(f"NFHS-5 {state}/{name}: two rows for anaemia")
                districts[state, name] = {"state": nfhs5.STATES[state], "name": name, "anaemia_women": nfhs5._num(r["NFHS 5"])}
        out = sorted(districts.values(), key=lambda d: (d["state"], d["name"]))
        if len(out) != 707 or any(d["anaemia_women"] is None for d in out):
            raise ValueError(f"expected 707 NFHS-5 districts with anaemia, got {len(out)}")
        return {"vintage": "NFHS-5 (2019-21) district fact sheets", "_files": ["India.csv"], "districts": out}


HL_COMMIT = "68d062466b964a6c123a6d6cd96cc6b0f37c5e0d"
# figure → the columns added up for it, in per cent of homes
HL_COLUMNS = {
    "one_room": ["Dwelling_R_NER", "Dwelling_R_OR"], "rented": ["O_status_R"], "internet_home": ["assets_CL_WI"],
    # held by the map already, from the Census's own tables: the builder checks the file on them
    "electricity": ["MSL_Electricty"], "latrine": ["Latrine_premise"], "banking": ["TNHAB"], "no_assets": ["None_AS"],
    "two_wheeler": ["assets_SMM"],
}
ROOMS = ["Dwelling_R_NER", "Dwelling_R_OR", "Dwelling_R_TR", "Dwelling_R_TH_R", "Dwelling_R_FR", "Dwelling_R_FI_R", "Dwelling_R_SRA"]
TENURE = ["O_status_O", "O_status_R", "O_status_AO"]


class CensusHouses(Source):
    info = SourceInfo(
        id="census2011_houses",
        title="Census of India 2011: rooms, rented homes and internet at home",
        publisher="Office of the Registrar General & Census Commissioner, India (Ministry of Home Affairs); copied from its site by the "
        "project pigshell/india-census-2011",
        homepage="https://github.com/pigshell/india-census-2011",
        license="Government of India open data (GODL-India); attribution: Census of India 2011. The copy names no licence of its own",
        description="Houselisting Primary Census Abstract, 2010: homes by number of rooms, by whether they are owned or rented, and with "
        "a computer and internet, in per cent of the homes of each of the 640 districts of 2011, rural and urban. Checked against the "
        "Census tables this site already uses: five other figures of the same file are equal in all 556 districts that are unchanged since.",
        used_for=["Lenses of one-room homes, rented homes and internet at home"],
    )

    def fetch(self, force=False):
        self.download(f"https://raw.githubusercontent.com/pigshell/india-census-2011/{HL_COMMIT}/hlpca-full.csv", "hlpca-full.csv", force=force)

    def process(self):
        districts: dict[str, dict] = {}
        with open(self.raw_dir / "hlpca-full.csv", encoding="utf-8", newline="") as f:
            for r in csv.DictReader(f):
                for group in (ROOMS, TENURE):
                    total = sum(float(r[c]) for c in group)
                    if abs(total - 100) > 0.5:
                        raise ValueError(f"houses, {r['District Name']} {r['Rural/Urban']}: {group[0]} … add up to {total:.1f}%")
                districts.setdefault(r["District Code"], {})[r["Rural/Urban"].strip().lower()] = {
                    k: round(sum(float(r[c]) for c in cols) / 100, 4) for k, cols in HL_COLUMNS.items()}
        if len(districts) != 640 or any("total" not in d for d in districts.values()):
            raise ValueError(f"houses: expected 640 districts, got {len(districts)}")
        return {"vintage": "Census of India 2011, houselisting (2010)", "_files": ["hlpca-full.csv"], "districts": districts}


NTL_COMMIT = "6f9b41b3dbe62b8d64c56a5c502f7c1496d5f218"
NTL_FILE = "nightlights_district_panel.csv"
NTL_YEAR = "2024"


class NightLights(Source):
    info = SourceInfo(
        id="night_lights",
        title="Night lights 2024: how bright each district is from space (VIIRS)",
        publisher="Earth Observation Group, Payne Institute, Colorado School of Mines; averaged by district by the project "
        "yashveeeeeeer/india-district-nightlights-viirs",
        homepage="https://github.com/yashveeeeeeer/india-district-nightlights-viirs",
        license="Satellite pictures: public domain, free to use (https://developers.google.com/earth-engine/datasets/catalog/"
        "NOAA_VIIRS_DNB_MONTHLY_V1_VCMCFG). Code of the project: MIT",
        description="Light going up at night, as the VIIRS camera of a weather satellite measures it: the middle one of the 12 monthly pictures of "
        "2024, on squares of about 1 km, averaged over each of the 640 districts of 2011. Moonlight, sunlight and cloud are taken out; "
        "fires, gas flares and the faint glow of the sky itself are not.",
        used_for=["Lens of night lights"],
    )

    def fetch(self, force=False):
        self.download(f"https://raw.githubusercontent.com/yashveeeeeeer/india-district-nightlights-viirs/{NTL_COMMIT}/output/csv/{NTL_FILE}",
                      NTL_FILE, force=force)

    def process(self):
        out: dict[str, dict] = {}
        with open(self.raw_dir / NTL_FILE, encoding="utf-8", newline="") as f:
            for r in csv.DictReader(f):
                if r["year"] != NTL_YEAR or r["district_id"] == "0":  # 0: land the Census could not count
                    continue
                code = f"{int(r['district_id']):03d}"
                if code in out:
                    raise ValueError(f"night lights: two rows for district {code}")
                out[code] = {"name": r["district_name"], "light": round(float(r["mean"]), 3)}
        if len(out) != 640 or any(d["light"] <= 0 for d in out.values()):
            raise ValueError(f"night lights: expected 640 districts with some light, got {len(out)}")
        return {"vintage": f"VIIRS monthly pictures, {NTL_YEAR}", "_files": [NTL_FILE], "districts": out}


RBI = "https://www.rbi.org.in/Scripts/PublicationsView.aspx?id="
# file → (figure, where it was read, the figure of a row)
STATE_FILES = {
    "infant_mortality_2024.csv": (
        "infant_deaths", "https://rbidocs.rbi.org.in/rdocs/Publications/PDFs/4T_HSI30112026F0BCEB4E566B4896AF35CA626413553C.PDF",
        lambda r: float(r["deaths_per_1000_births"])),
    "life_expectancy_2019_23.csv": ("life_expectancy", RBI + "23456", lambda r: float(r["total"])),
    "irrigation_2022_23.csv": ("irrigated", RBI + "23505",
                               lambda r: round(float(r["net_irrigated_thousand_ha"]) / float(r["net_sown_thousand_ha"]), 4)),
    "groundwater_2024.csv": ("groundwater", RBI + "23556", lambda r: float(r["stage_pct"])),
}
WOMEN_FILE = "nfhs6_women_paid.csv"
RBI_CODES = CODES | {"Dadra & Nagar Haveli": "IN-DH", "Lakshadweep": "IN-LD"}  # with Daman & Diu, in the tables used


class StateTables(Source):
    info = SourceInfo(
        id="rbi_social",
        title="RBI Handbook of Statistics on Indian States: infant deaths, life expectancy, irrigation, groundwater",
        publisher="Reserve Bank of India, from the Sample Registration System (Registrar General of India), the Ministry of Agriculture and "
        "the Central Ground Water Board",
        homepage="https://www.rbi.org.in/Scripts/AnnualPublications.aspx?head=Handbook%20of%20Statistics%20on%20Indian%20States",
        license="RBI terms (https://www.rbi.org.in/Scripts/Disclaimer.aspx): may be reproduced accurately, acknowledging the Reserve Bank of "
        "India as the source",
        description="Infant mortality 2024 (edition 2025-26, table 4); life expectancy at birth 2019-23 (edition 2024-25, table 7), for "
        "the 22 larger states; net irrigated and net sown area 2022-23 (tables 56 and 54); and groundwater taken out as a share of what "
        "can be taken out each year, 2024 (table 107). One figure for a whole state or union territory. Copied by hand "
        "(data/manual/README.md).",
        used_for=["State lenses of infant deaths, life expectancy, irrigated farmland and groundwater"],
    )

    def fetch(self, force=False):
        copy_manual(self, "state_lenses", {name: url for name, (_, url, _) in STATE_FILES.items()}, force, "web page or PDF table")

    def process(self):
        out: dict[str, dict] = {}
        for name, (key, _, figure) in STATE_FILES.items():
            with open(self.raw_dir / name, encoding="utf-8", newline="") as f:
                out[key] = {"IN" if r["name"] == "All India" else RBI_CODES[r["name"]]: figure(r) for r in csv.DictReader(f)}
        return {"vintage": "RBI Handbook of Statistics on Indian States, editions 2024-25 and 2025-26", "_files": list(STATE_FILES), **out}


class NFHS6WomenPaid(Source):
    info = SourceInfo(
        id="nfhs6_women_paid",
        title="NFHS-6 (2023-24) state fact sheets: women who worked for cash",
        publisher="International Institute for Population Sciences (IIPS), Mumbai, for the Ministry of Health and Family Welfare",
        homepage=nfhs6.NFHS6Districts.info.homepage,
        license="© IIPS. Reproduced under its copyright policy (https://www.iipsdata.ac.in/Copyright-Policy): free of charge, accurately and "
        "with the source acknowledged",
        description="Women of 15 to 49 who worked in the 12 months before the survey and were paid in cash, for 35 states and union "
        "territories (not Manipur). Provisional, and an estimate from a sample. Not the labour force survey's rate: unpaid work on the "
        "family's farm or in its shop is not in it.",
        used_for=["State lens of women in paid work"],
    )

    def fetch(self, force=False):
        copy_manual(self, "state_lenses", {WOMEN_FILE: nfhs6.SHEETS}, force)

    def process(self):
        with open(self.raw_dir / WOMEN_FILE, encoding="utf-8", newline="") as f:
            out = {"IN" if r["name"] == "India" else nfhs6.STATES[nfhs6._key(r["name"])]: round(float(r["nfhs6_total"]) / 100, 4)
                   for r in csv.DictReader(f)}
        if len(out) != 36:
            raise ValueError(f"women in paid work: expected India and 35 states, got {len(out)}")
        return {"vintage": "NFHS-6 (2023-24) fact sheets, provisional", "_files": [WOMEN_FILE], "women_paid": out}
