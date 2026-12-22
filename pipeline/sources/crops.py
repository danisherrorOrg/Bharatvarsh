"""District-wise crop area: the Ministry of Agriculture's Area, Production and Yield (APY) statistics, 1997-98 to 2022-23.

The Directorate of Economics & Statistics (DES) compiles each state's district returns. India Data Portal republishes the
whole series as one CSV under the Open Data Commons Attribution License (dataset "Area, Production, Yield (APY)",
https://ckan.indiadataportal.com/dataset/area-production-yield-apy, checked 2026-12-22). Districts are keyed by their
LGD code and carry today's LGD names in every year.

What it does not cover: tea, coffee and rubber (the Tea, Coffee and Rubber Boards count those, not DES) appear only for a
few districts in a few early years, and most fruit and vegetables only in some states. So "area" here is the area
of the crops the district reports, mostly field crops; it is not the district's net or gross sown area.

Rules (process):
* "Total" season rows repeat the sum of a crop's seasons and are dropped.
* A crop the source names twice (Cotton(Lint) and Kapas, Arecanut and Arcanut (Processed), Ginger and Dry Ginger,
  Cashewnut and Cashewnut Raw) is one crop on the same land: the larger area is kept, never the sum.
* Each district takes the newest year of YEARS whose reported area is at least FULL of its largest in those years, so a
  year in which a state sent in only some crops is skipped. Andhra Pradesh stops at 2021-22: it made 26 districts out of
  13 in April 2022, and the map (geoBoundaries 2021) has the 13.
"""

from __future__ import annotations

import csv
from collections import defaultdict

from ..core.source import Source, SourceInfo

URL = ("https://ckan.indiadataportal.com/dataset/5b8f4660-52d2-4edf-824b-1af41d290498/resource/"
       "a000ce51-a257-42e3-8ab7-3cd212966f88/download/crop-wise-area-production-yield.csv")
FILE = "crop-wise-area-production-yield.csv"
YEARS = ["2017-2018", "2018-2019", "2019-2020", "2020-2021", "2021-2022", "2022-2023"]
LAST_YEAR = {"Andhra Pradesh": "2021-2022"}
FULL = 0.8

STATES = {
    "Andaman And Nicobar Islands": "IN-AN", "Andhra Pradesh": "IN-AP", "Arunachal Pradesh": "IN-AR", "Assam": "IN-AS",
    "Bihar": "IN-BR", "Chandigarh": "IN-CH", "Chhattisgarh": "IN-CG", "Goa": "IN-GA", "Gujarat": "IN-GJ",
    "Haryana": "IN-HR", "Himachal Pradesh": "IN-HP", "Jammu And Kashmir": "IN-JK", "Jharkhand": "IN-JH",
    "Karnataka": "IN-KA", "Kerala": "IN-KL", "Ladakh": "IN-LA", "Madhya Pradesh": "IN-MP", "Maharashtra": "IN-MH",
    "Manipur": "IN-MN", "Meghalaya": "IN-ML", "Mizoram": "IN-MZ", "Nagaland": "IN-NL", "Odisha": "IN-OD",
    "Puducherry": "IN-PY", "Punjab": "IN-PB", "Rajasthan": "IN-RJ", "Sikkim": "IN-SK", "Tamil Nadu": "IN-TN",
    "Telangana": "IN-TS", "The Dadra And Nagar Haveli And Daman And Diu": "IN-DH", "Tripura": "IN-TR",
    "Uttar Pradesh": "IN-UP", "Uttarakhand": "IN-UK", "West Bengal": "IN-WB",
}

# The source's crop name → (id, name shown, group). Groups: cereal, millet, pulse, oilseed, fibre, sugar, plantation,
# spice, horticulture, other. A name not listed here takes its crop_type column's group (FROM_TYPE) and its own name.
CROPS: dict[str, tuple[str, str, str]] = {
    "Rice": ("rice", "Rice", "cereal"), "Wheat": ("wheat", "Wheat", "cereal"), "Maize": ("maize", "Maize", "cereal"),
    "Barley": ("barley", "Barley", "cereal"), "Other Cereals": ("other_cereals", "Other cereals", "cereal"),
    "Jobster": ("jobster", "Job's tears (jobster)", "cereal"),
    "Bajra": ("bajra", "Pearl millet (bajra)", "millet"), "Jowar": ("jowar", "Sorghum (jowar)", "millet"),
    "Ragi": ("ragi", "Finger millet (ragi)", "millet"), "Small Millets": ("small_millets", "Small millets", "millet"),
    "Korra": ("korra", "Foxtail millet (korra)", "millet"), "Samai": ("samai", "Little millet (samai)", "millet"),
    "Varagu": ("varagu", "Kodo millet (varagu)", "millet"),
    "Arhar/Tur": ("arhar", "Pigeon pea (arhar)", "pulse"), "Gram": ("gram", "Chickpea (gram)", "pulse"),
    "Moong(Green Gram)": ("moong", "Green gram (moong)", "pulse"), "Urad": ("urad", "Black gram (urad)", "pulse"),
    "Masoor": ("masoor", "Lentil (masoor)", "pulse"), "Moth": ("moth", "Moth bean", "pulse"),
    "Horse-Gram": ("horse_gram", "Horse gram", "pulse"), "Khesari": ("khesari", "Grass pea (khesari)", "pulse"),
    "Cowpea(Lobia)": ("cowpea", "Cowpea (lobia)", "pulse"), "Peas & Beans (Pulses)": ("peas_beans", "Peas and beans", "pulse"),
    "Rajmash Kholar": ("rajma", "Kidney bean (rajma)", "pulse"), "Ricebean (Nagadal)": ("ricebean", "Rice bean", "pulse"),
    "Other Kharif Pulses": ("other_pulses", "Other pulses", "pulse"), "Other Rabi Pulses": ("other_pulses", "Other pulses", "pulse"),
    "Other Summer Pulses": ("other_pulses", "Other pulses", "pulse"), "Other Misc. Pulses": ("other_pulses", "Other pulses", "pulse"),
    "Groundnut": ("groundnut", "Groundnut", "oilseed"), "Soyabean": ("soybean", "Soybean", "oilseed"),
    "Rapeseed &Mustard": ("mustard", "Rapeseed and mustard", "oilseed"), "Sesamum": ("sesame", "Sesame", "oilseed"),
    "Sunflower": ("sunflower", "Sunflower", "oilseed"), "Castor Seed": ("castor", "Castor", "oilseed"),
    "Linseed": ("linseed", "Linseed", "oilseed"), "Niger Seed": ("niger", "Niger", "oilseed"),
    "Safflower": ("safflower", "Safflower", "oilseed"), "Perilla": ("perilla", "Perilla", "oilseed"),
    "Other Oilseeds": ("other_oilseeds", "Other oilseeds", "oilseed"),
    "Cotton(Lint)": ("cotton", "Cotton", "fibre"), "Kapas": ("cotton", "Cotton", "fibre"), "Jute": ("jute", "Jute", "fibre"),
    "Mesta": ("mesta", "Mesta", "fibre"), "Jute & Mesta": ("jute_mesta", "Jute and mesta", "fibre"),
    "Sannhamp": ("sunn_hemp", "Sunn hemp", "fibre"),
    "Sugarcane": ("sugarcane", "Sugarcane", "sugar"),
    "Coconut": ("coconut", "Coconut", "plantation"), "Arecanut": ("arecanut", "Arecanut", "plantation"),
    "Arcanut (Processed)": ("arecanut", "Arecanut", "plantation"), "Atcanut (Raw)": ("arecanut", "Arecanut", "plantation"),
    "Cashewnut": ("cashew", "Cashew", "plantation"), "Cashewnut Raw": ("cashew", "Cashew", "plantation"),
    "Cashewnut Processed": ("cashew", "Cashew", "plantation"), "Tea": ("tea", "Tea", "plantation"),
    "Coffee": ("coffee", "Coffee", "plantation"), "Rubber": ("rubber", "Rubber", "plantation"),
    "Black Pepper": ("pepper", "Black pepper", "spice"), "Cardamom": ("cardamom", "Cardamom", "spice"),
    "Dry Chillies": ("chillies", "Chillies", "spice"), "Turmeric": ("turmeric", "Turmeric", "spice"),
    "Ginger": ("ginger", "Ginger", "spice"), "Dry Ginger": ("ginger", "Ginger", "spice"),
    "Garlic": ("garlic", "Garlic", "spice"), "Coriander": ("coriander", "Coriander", "spice"),
    "Cond-Spcs Other": ("other_spices", "Other spices", "spice"),
    "Tobacco": ("tobacco", "Tobacco", "other"), "Guar Seed": ("guar", "Guar", "other"),
    "Redish": ("radish", "Radish", "horticulture"), "Ribed Guard": ("ridge_gourd", "Ridge gourd", "horticulture"),
    "Snak Guard": ("snake_gourd", "Snake gourd", "horticulture"), "Pome Granet": ("pomegranate", "Pomegranate", "horticulture"),
    "Colocosia": ("colocasia", "Colocasia", "horticulture"), "Bhindi": ("okra", "Okra (bhindi)", "horticulture"),
}
FROM_TYPE = {"Vegetable": "horticulture", "Fruits": "horticulture"}
# Two names for one crop on the same land: the second name's area is not added to the first's, the larger is kept.
SAME_LAND = {"Kapas": "Cotton(Lint)", "Arcanut (Processed)": "Arecanut", "Atcanut (Raw)": "Arecanut",
             "Cashewnut Raw": "Cashewnut", "Cashewnut Processed": "Cashewnut", "Dry Ginger": "Ginger"}


def crop_of(name: str, crop_type: str) -> tuple[str, str, str]:
    """(id, name shown, group) of a source crop name."""
    if name in CROPS:
        return CROPS[name]
    group = FROM_TYPE.get(crop_type)
    if group is None:
        raise ValueError(f"crop {name!r} ({crop_type}) has no group: add it to CROPS")
    return ("_".join(name.lower().replace("&", " ").replace("(", " ").replace(")", " ").split()), name, group)


def district_areas(rows) -> dict[tuple[str, str], dict]:
    """{(state name, LGD code): {"name", "years": {year: {crop id: hectares}}}} over YEARS, by the rules above."""
    raw: dict = defaultdict(lambda: {"name": None, "years": defaultdict(lambda: defaultdict(float))})
    for r in rows:
        if r["season"] == "Total" or r["year"] not in YEARS or not r["area"]:
            continue
        if r["year"] > LAST_YEAR.get(r["state_name"], YEARS[-1]):
            continue
        if r["area_unit"] != "Hectare":
            raise ValueError(f"area unit {r['area_unit']!r}: expected Hectare")
        d = raw[(r["state_name"], r["district_code"])]
        d["name"] = r["district_name"]
        d["years"][r["year"]][(r["crop_name"], r["crop_type"])] += float(r["area"])  # summed over seasons
    out = {}
    for key, d in raw.items():
        years = {}
        for y, by_name in d["years"].items():
            same = defaultdict(float)  # SAME_LAND names folded into their main name: the larger area
            for (name, ctype), ha in by_name.items():
                main = SAME_LAND.get(name, name)
                same[(main, ctype)] = max(same[(main, ctype)], ha)  # the two names share a crop_type
            crops: dict[str, float] = defaultdict(float)
            for (name, ctype), ha in same.items():  # different names of one id (other pulses): summed
                crops[crop_of(name, ctype)[0]] += ha
            years[y] = crops
        out[key] = {"name": d["name"], "years": years}
    return out


def newest_full_year(years: dict[str, dict]) -> str | None:
    """The newest year whose reported area is at least FULL of the largest (None if nothing was reported)."""
    tot = {y: sum(c.values()) for y, c in years.items()}
    top = max(tot.values(), default=0)
    return max((y for y, t in tot.items() if t >= FULL * top), default=None) if top > 0 else None


class DesCrops(Source):
    info = SourceInfo(
        id="des_apy",
        title="Crop-wise area, production and yield by district (APY), 1997-98 to 2022-23",
        publisher="Directorate of Economics & Statistics, Ministry of Agriculture & Farmers Welfare; "
        "republished by India Data Portal",
        homepage="https://ckan.indiadataportal.com/dataset/area-production-yield-apy",
        license="Open Data Commons Attribution License (ODC-By) 1.0 (India Data Portal); Government of India data "
        "(GODL-India); attribution: Directorate of Economics & Statistics, MoA&FW",
        description="Hectares sown to each crop in each district, summed over the kharif, rabi and other seasons, from each "
        "district's newest full year between 2017-18 and 2022-23 (most districts 2022-23). Field crops are well covered; "
        "tea, coffee and rubber are counted by their commodity boards and are missing here, and most fruit and "
        "vegetables are reported by only some states. Areas are the states' own returns, revised for years after.",
        used_for=["Crop lenses", "District crops"],
    )

    def fetch(self, force=False):
        self.download(URL, FILE, force=force)

    def process(self):
        with open(self.raw_dir / FILE, encoding="utf-8", newline="") as f:
            rows = list(csv.DictReader(f))
        crops: dict[str, dict] = {}
        for r in rows:
            cid, name, group = crop_of(r["crop_name"], r["crop_type"])
            crops.setdefault(cid, {"name": name, "group": group})
            if r["state_name"] not in STATES:
                raise ValueError(f"crop table state {r['state_name']!r} has no code")
        districts = []
        for (st, code), d in sorted(district_areas(rows).items()):
            year = newest_full_year(d["years"])
            if year is None:
                continue
            area = {cid: round(ha) for cid, ha in sorted(d["years"][year].items(), key=lambda kv: -kv[1]) if ha > 0}
            districts.append({"state": STATES[st], "name": d["name"], "lgd": int(code), "year": year, "area_ha": area})
        years = sorted({d["year"] for d in districts})
        print(f"    APY: {len(districts)} districts, years {years[0]}…{years[-1]}, {len(crops)} crops")
        return {"vintage": "DES crop statistics (APY), newest full year 2017-18…2022-23", "_files": [FILE],
                "crops": dict(sorted(crops.items())), "districts": districts}

