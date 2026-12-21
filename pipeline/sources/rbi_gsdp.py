"""State GDP from the RBI Handbook of Statistics on Indian States (tables 21 and 19), via a committed transcription.

RBI's file server answers scripts with a bot challenge, so the two tables were copied once from the PDFs into
data/manual/rbi_hsis_2026/ (see data/manual/README.md for how). `fetch` copies them into data/raw/rbi_gsdp/ and
records the original PDF URL and the sha256 in the manifest, as for any download.
"""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

EDITION = "rbi_hsis_2026"
PDF = "https://rbidocs.rbi.org.in/rdocs/Publications/PDFs/"
FILES = {
    "table21_gsdp_current_lakh.csv": PDF + "21T_HSI30112026B2176F7EF3CF41DE8C1CE6E29A4D542D.PDF",
    "table19_pc_nsdp_current_rupees.csv": PDF + "19T_HSI301120262C92F15AEEF74E37AF1C738D6216C223.PDF",
}
LAKH = 100_000
# RBI state names → ISO 3166-2:IN codes (world.json states).
CODES = {
    "Andaman & Nicobar Islands": "IN-AN", "Andhra Pradesh": "IN-AP", "Arunachal Pradesh": "IN-AR", "Assam": "IN-AS",
    "Bihar": "IN-BR", "Chandigarh": "IN-CH", "Chhattisgarh": "IN-CG", "Delhi": "IN-DL", "Goa": "IN-GA",
    "Gujarat": "IN-GJ", "Haryana": "IN-HR", "Himachal Pradesh": "IN-HP", "Jammu & Kashmir": "IN-JK",
    "Jharkhand": "IN-JH", "Karnataka": "IN-KA", "Kerala": "IN-KL", "Ladakh": "IN-LA", "Madhya Pradesh": "IN-MP",
    "Maharashtra": "IN-MH", "Manipur": "IN-MN", "Meghalaya": "IN-ML", "Mizoram": "IN-MZ", "Nagaland": "IN-NL",
    "Odisha": "IN-OD", "Puducherry": "IN-PY", "Punjab": "IN-PB", "Rajasthan": "IN-RJ", "Sikkim": "IN-SK",
    "Tamil Nadu": "IN-TN", "Telangana": "IN-TS", "Tripura": "IN-TR", "Uttar Pradesh": "IN-UP",
    "Uttarakhand": "IN-UK", "West Bengal": "IN-WB",
}


def read_table(path, scale: float = 1) -> tuple[list[str], dict[str, dict[str, float | None]]]:
    """(years, {state code: {year: value | None}}) from one transcribed table."""
    with open(path, newline="") as f:
        rows = list(csv.reader(f))
    years = rows[0][1:]
    out = {}
    for name, *vals in rows[1:]:
        out[CODES[name]] = {y: (float(v) * scale if v else None) for y, v in zip(years, vals)}
    return years, out


class RbiGsdp(Source):
    info = SourceInfo(
        id="rbi_gsdp",
        title="RBI Handbook of Statistics on Indian States 2025-26: GSDP and per capita NSDP (current prices)",
        publisher="Reserve Bank of India (figures from the National Statistics Office, MoSPI)",
        homepage="https://www.rbi.org.in/Scripts/AnnualPublications.aspx?head=Handbook%20of%20Statistics%20on%20Indian%20States",
        # https://www.rbi.org.in/Scripts/Disclaimer.aspx
        license="RBI terms: may be reproduced accurately, acknowledging the Reserve Bank of India as the source. "
        "Figures from the National Statistics Office, MoSPI",
        description="Gross State Domestic Product (table 21, ₹ lakh) and per capita Net State Domestic Product "
        "(table 19, ₹) at current prices, base year 2011-12, for 2019-20 to 2025-26, for 34 states/UTs (none for "
        "Dadra and Nagar Haveli and Daman and Diu, or Lakshadweep). Copied by hand from the PDF tables because RBI's "
        "server blocks scripted downloads (data/manual/README.md). It is the Gold yield.",
        used_for=["Gold yield (GDP) of states, districts and cities"],
    )

    def fetch(self, force=False):
        copy_manual(self, EDITION, FILES, force)

    def process(self):
        years, gsdp = read_table(self.raw_dir / "table21_gsdp_current_lakh.csv", LAKH)
        _, pc = read_table(self.raw_dir / "table19_pc_nsdp_current_rupees.csv")
        return {
            "vintage": "RBI Handbook of Statistics on Indian States 2025-26, tables 19 and 21 (current prices)",
            "_files": list(FILES),
            "years": years,
            "unit": "inr",
            "gsdp": gsdp,
            "pc_nsdp": pc,
        }
