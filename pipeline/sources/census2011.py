"""Census of India 2011: Primary Census Abstract (states, districts, urban agglomerations) and table B-04 (main
workers by industrial category), from the Office of the Registrar General's data catalogue (NADA).

Census 2011 is still the newest count (Census 2027 results are not out). Its districts are the 640 of 2011, keyed by
their 3-digit Census code; the builders map them onto today's 735 (see pipeline/build/census_districts.py).

* PCA, state and district level: https://censusindia.gov.in/nada/index.php/catalog/6191 (one .xlsx).
* PCA, urban agglomerations and cities: https://censusindia.gov.in/nada/index.php/catalog/45261 (one .xlsx). It lists
  every urban agglomeration (UA) and every town outside a UA with 1 lakh (100,000) people or more: 298 UAs and 170 towns.
* B-04, main workers by age, industrial category (NIC 2008 sections, grouped) and sex: one .xls per state/UT,
  catalogue entries 43037-43071 (https://censusindia.gov.in/nada/index.php/catalog/43061 is Daman & Diu). The table
  is "based on estimates": the Census tabulated it from a sample.
"""

from __future__ import annotations

import re
from pathlib import Path

from ._resource_util import xlsx_rows
from ._xls import xls_rows
from ..core.source import Source, SourceInfo

NADA = "https://censusindia.gov.in/nada/index.php/catalog"
PCA_DISTRICTS = (6191, "DDW_PCA0000_2011_Indiastatedist.xlsx")
PCA_UAS = (45261, "PCA11-UA-0000.xlsx")
B04_CATALOG = range(43037, 43072)  # 35 states/UTs as of 2011, in Census state-code order

# The PCA columns kept (persons, males, females where the Census gives them). See the PCA's own header row.
PCA_KEYS = [
    "No_HH", "TOT_P", "TOT_M", "TOT_F", "P_06", "M_06", "F_06", "P_SC", "P_ST", "P_LIT", "M_LIT", "F_LIT",
    "TOT_WORK_P", "TOT_WORK_M", "TOT_WORK_F", "MAINWORK_P", "MAIN_CL_P", "MAIN_AL_P", "MAIN_HH_P", "MAIN_OT_P",
    "MARGWORK_P", "MARG_CL_P", "MARG_AL_P", "MARG_HH_P", "MARG_OT_P", "NON_WORK_P",
]

# B-04 column groups (persons), in sheet order after "Main workers, total". NIC 2008 sections as the Census groups them.
B04_GROUPS = [
    "cultivators",            # A: cultivators
    "agri_labourers",         # A: agricultural labourers
    "plantation",             # A: plantation, livestock, forestry, fishing, hunting and allied activities
    "mining",                 # B
    "manufacturing_hhi",      # C, household industry
    "manufacturing",          # C, other than household industry
    "utilities",              # D & E
    "construction",           # F
    "trade_hhi",              # G, household industry
    "trade",                  # G, other
    "transport",              # H
    "accommodation",          # I
    "information_hhi",        # J, household industry
    "information",            # J, other
    "finance_professional",   # K to M
    "admin_public",           # N to O
    "education_health",       # P to Q
    "other_services_hhi",     # R to U, household industry
    "other_services",         # R to U, other
]

# Towns that span several 2011 districts carry District Code "000" in the UA table. Each is split over the districts
# it spans in proportion to the urban population of those districts not already held by other UA/town members. A
# district marked "!" lies wholly inside the town, so it is filled first and the rest is shared by the others.
# Which districts each town spans (checked 2026-12-21), on https://en.wikipedia.org/wiki/: Municipal_Corporation_of_Delhi
# (all Delhi but the NDMC and Cantonment areas), Imphal, Siliguri_Municipal_Corporation (14 of 47 wards in Jalpaiguri),
# Greater_Hyderabad_Municipal_Corporation (old city + Ranga Reddy and Medak municipalities). Greater Mumbai needs no
# page: the two districts' census totals (3,085,411 + 9,356,962) add up to the town's 12,442,373.
SPLIT_000 = {
    "07-500100000": ["090", "091", "092", "093", "094", "095", "096", "097", "098"],  # Delhi Municipal Corporation
    "14-500100000": ["277", "278"],  # Imphal Municipal Council: Imphal West and Imphal East
    "19-500500000": ["327", "328"],  # Siliguri Municipal Corporation: Darjiling and Jalpaiguri
    "27-501300000": ["518", "519"],  # Greater Mumbai Municipal Corporation: Mumbai Suburban and Mumbai
    "28-501400000": ["536!", "535", "537"],  # Greater Hyderabad Municipal Corporation: Hyderabad, Medak, Rangareddy
}


def split_multi_district(uas: list[dict], districts: dict) -> None:
    """Replace the "000" share of each UA in SPLIT_000 by shares of the districts it spans (in place)."""
    held: dict[str, int] = {}
    for u in uas:
        for dt, pop in u["district_pop"].items():
            if dt != "000":
                held[dt] = held.get(dt, 0) + pop
    for u in uas:
        pop = u["district_pop"].pop("000", None)
        if pop is None:
            continue
        span = SPLIT_000.get(u["id"])
        if not span:
            raise ValueError(f"{u['name']}: member town with district code 000 and no entry in SPLIT_000")
        room = {dt.rstrip("!"): max(0, ((districts.get(dt.rstrip("!")) or {}).get("urban") or {}).get("TOT_P", 0)
                                    - held.get(dt.rstrip("!"), 0)) for dt in span}
        shares = {}
        for dt in (d.rstrip("!") for d in span if d.endswith("!")):
            shares[dt] = min(room.pop(dt), pop - sum(shares.values()))
        rest, total = pop - sum(shares.values()), sum(room.values())
        if rest and not total:
            raise ValueError(f"{u['name']}: no urban population left in {span} to hold its 000 share")
        shared = {dt: rest * r // total for dt, r in room.items() if r and rest}
        shares.update(shared)
        biggest = max(shared or shares, key=(shared or shares).get)
        shares[biggest] += pop - sum(shares.values())  # keep the exact total
        for dt, n in shares.items():
            u["district_pop"][dt] = u["district_pop"].get(dt, 0) + n


def _int(v) -> int | None:
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return None


def _catalog_links(html: str, catalog: int) -> list[tuple[str, str]]:
    """(download URL, file name) of every file on a NADA "related materials" page, in page order."""
    pairs = re.findall(rf'href="({NADA}/{catalog}/download/\d+)"\s+title="([^"]+)"', html)
    if pairs:
        return [(u, n.strip()) for u, n in pairs]
    # Older page layout: one link and one file name.
    link = re.search(rf"{NADA}/{catalog}/download/\d+", html)
    name = re.search(r"([A-Za-z0-9_-][A-Za-z0-9_.-]*\.xlsx?)\b", html)
    return [(link.group(), name.group(1))] if link and name else []


def _local_name(name: str) -> str:
    """The cached file name: the published one with spaces as underscores ("DDW00C-01 MDDS.XLS" → DDW00C-01_MDDS.XLS)."""
    return "_".join(name.split())


def _catalog_file(source: Source, catalog: int, force: bool) -> str:
    """Download a NADA catalogue entry's spreadsheet; returns its cached name relative to the raw dir.

    The entry's "related materials" page names the files and their download links; it is cached too, so --offline
    needs no request. Where an entry also has a PDF copy, the spreadsheet is the one taken."""
    page = source.download(f"{NADA}/{catalog}/related-materials", f"catalog_{catalog}.html", force=force)
    return _catalog_download(source, catalog, page.read_text(encoding="utf-8", errors="replace"), force)


def _catalog_download(source: Source, catalog: int, html: str, force: bool) -> str:
    sheets = [(u, n) for u, n in _catalog_links(html, catalog) if n.lower().endswith((".xls", ".xlsx"))]
    if not sheets:
        raise RuntimeError(f"no spreadsheet on {NADA}/{catalog}/related-materials")
    url, name = sheets[0]
    source.download(url, _local_name(name), force=force, expect_binary=True)
    return _local_name(name)


def _cached_file(source: Source, catalog: int) -> Path:
    """The spreadsheet _catalog_file saved for an entry (from the cached page, so it works offline)."""
    html = (source.raw_dir / f"catalog_{catalog}.html").read_text(encoding="utf-8", errors="replace")
    sheets = [n for _, n in _catalog_links(html, catalog) if n.lower().endswith((".xls", ".xlsx"))]
    if not sheets:
        raise RuntimeError(f"no spreadsheet named on the cached page of catalogue entry {catalog}")
    return source.raw_dir / _local_name(sheets[0])


def sheet_rows(path: Path) -> list[list]:
    """The first worksheet of an .xls or .xlsx file as lists of cells ('' when empty), whatever its extension says."""
    head = Path(path).read_bytes()[:8]
    if head.startswith(b"PK"):
        out = []
        for row in xlsx_rows(path):
            if not row:
                out.append([])
                continue
            width = max(_col_index(k) for k in row) + 1
            cells = [""] * width
            for k, v in row.items():
                cells[_col_index(k)] = v
            out.append(cells)
        return out
    return xls_rows(path)


def _col_index(letters: str) -> int:
    n = 0
    for ch in letters:
        n = n * 26 + ord(ch) - 64
    return n - 1


class CensusPCA(Source):
    info = SourceInfo(
        id="census2011_pca",
        title="Census of India 2011: Primary Census Abstract (states, districts, urban agglomerations)",
        publisher="Office of the Registrar General & Census Commissioner, India (Ministry of Home Affairs)",
        homepage=f"{NADA}/6191",
        license="Government of India open data (GODL-India); attribution: "
        "Census of India 2011",
        description="Population, households, literacy, Scheduled Castes and Tribes, and workers (main and marginal: "
        "cultivators, agricultural labourers, household industry, other) for India, its 35 states/UTs of 2011 and "
        "640 districts, each as total, rural and urban; and the same for the 298 urban agglomerations and 170 towns "
        "of 1 lakh people or more, with their member towns and the districts they lie in. Census 2011 is the newest "
        "census: every count is from 1 March 2011.",
        used_for=["City list and populations", "Food yield (cultivators, agricultural labourers)",
                  "District and state population, literacy and workers"],
    )

    def fetch(self, force=False):
        for catalog, _ in (PCA_DISTRICTS, PCA_UAS):
            _catalog_file(self, catalog, force)

    def _districts(self):
        nation, states, districts = {}, {}, {}
        rows = xlsx_rows(self.raw_dir / PCA_DISTRICTS[1])
        header = next(rows)
        col = {name: c for c, name in header.items()}
        for r in rows:
            level, tru = r.get(col["Level"]), r.get(col["TRU"], "").lower()
            if tru not in ("total", "rural", "urban"):
                continue
            vals = {k: _int(r.get(col[k])) for k in PCA_KEYS}
            st, dt = r[col["State"]], r[col["District"]]
            if level == "India":
                nation[tru] = vals
            elif level == "STATE":
                states.setdefault(st, {"name": r[col["Name"]].strip()})[tru] = vals
            elif level == "DISTRICT":
                districts.setdefault(dt, {"state": st, "name": " ".join(r[col["Name"]].split())})[tru] = vals
        return nation, states, districts

    def _uas(self):
        rows = list(xlsx_rows(self.raw_dir / PCA_UAS[1]))
        col = {name: c for c, name in rows[0].items()}
        out, cur = [], None
        body = rows[1:]
        for i, r in enumerate(body):
            g = lambda k: r.get(col[k], "")  # noqa: E731
            code, level = g("UA Code"), g("Level")
            vals = {k: _int(g(k)) for k in PCA_KEYS}
            if code.startswith("9") or level == "0":
                cur = {
                    "id": f"{g('ST Code')}-{code if level == '0' else g('Town Code')}",
                    "kind": "ua" if level == "0" else "town",
                    "name": " ".join(g("UA Name").split()),
                    "state": g("ST Code"),
                    **vals,
                    "district_pop": {},
                    "towns": [],
                }
                out.append(cur)
                if level != "0":  # a town outside any UA is its own only member
                    cur["district_pop"][g("DT Code")] = vals["TOT_P"]
                    cur["towns"].append(cur["name"])
                continue
            # Member rows: a leaf (the next row is not deeper) carries a district code and a population.
            nxt = body[i + 1].get(col["Level"], "") if i + 1 < len(body) else ""
            if level.isdigit() and int(level) == 1:
                cur["towns"].append(re.sub(r"^\([a-z]+\)\s*", "", " ".join(g("UA Name").split())))
            if level.isdigit() and not (nxt.isdigit() and int(nxt) > int(level)):
                d = g("DT Code")
                cur["district_pop"][d] = cur["district_pop"].get(d, 0) + (vals["TOT_P"] or 0)
        for u in out:
            members = sum(u["district_pop"].values())
            if u["TOT_P"] and abs(members - u["TOT_P"]) > 0.01 * u["TOT_P"]:
                raise ValueError(f"{u['name']}: member towns add up to {members}, not {u['TOT_P']}")
        return out

    def process(self):
        nation, states, districts = self._districts()
        uas = self._uas()
        split_multi_district(uas, districts)
        print(f"    {len(states)} states/UTs, {len(districts)} districts (2011); {sum(u['kind'] == 'ua' for u in uas)} "
              f"urban agglomerations + {sum(u['kind'] == 'town' for u in uas)} towns of 1 lakh+")
        if len(districts) != 640:
            raise ValueError(f"expected the 640 districts of 2011, got {len(districts)}")
        return {
            "vintage": "Census of India 2011, Primary Census Abstract",
            "_files": [PCA_DISTRICTS[1], PCA_UAS[1]],
            "keys": PCA_KEYS,
            "nation": nation,
            "states": states,
            "districts": districts,
            "uas": uas,
        }


class CensusB04(Source):
    info = SourceInfo(
        id="census2011_b04",
        title="Census of India 2011: B-04, main workers by age, industrial category and sex",
        publisher="Office of the Registrar General & Census Commissioner, India (Ministry of Home Affairs)",
        homepage=f"{NADA}/43061",
        license="Government of India open data (GODL-India); attribution: "
        "Census of India 2011",
        description="Main workers (those who worked six months or more of the year before the census) of every 2011 "
        "district, total, rural and urban, by industry: the NIC 2008 sections as the Census groups them (agriculture "
        "split into cultivators, agricultural labourers and plantation/livestock/forestry/fishing; manufacturing, "
        "trade, information and other services split into household industry and the rest; K-M, N-O, P-Q and R-U "
        "grouped). The Census notes the table is based on estimates (a sample). It is the source of the Production, "
        "Science and Culture yields.",
        used_for=["Production, Science and Culture yields", "Industries panel"],
    )

    def fetch(self, force=False):
        for catalog in B04_CATALOG:
            _catalog_file(self, catalog, force)

    def process(self):
        files, districts, states = [], {}, {}
        for catalog in B04_CATALOG:
            page = (self.raw_dir / f"catalog_{catalog}.html").read_text(encoding="utf-8", errors="replace")
            name = re.search(r"DDW-B04-\d+\.xls", page).group()
            files.append(name)
            for r in xls_rows(self.raw_dir / name):
                if len(r) < 9 + 3 * len(B04_GROUPS) or r[5] != "Total" or r[4] not in ("Total", "Rural", "Urban"):
                    continue
                st, dt, tru = str(r[1]).zfill(2), str(r[2]).zfill(3), r[4].lower()
                main = _int(r[6])
                groups = {k: _int(r[9 + 3 * i]) for i, k in enumerate(B04_GROUPS)}
                if main is not None and None not in groups.values() and sum(groups.values()) != main:
                    raise ValueError(f"{name} {st}/{dt} {tru}: groups add up to {sum(groups.values())}, not {main}")
                rec = {"main": main, **groups}
                if dt == "000":
                    states.setdefault(st, {})[tru] = rec
                else:
                    districts.setdefault(dt, {"state": st})[tru] = rec
        print(f"    B-04: {len(states)} states/UTs, {len(districts)} districts")
        if len(districts) != 640:
            raise ValueError(f"expected the 640 districts of 2011, got {len(districts)}")
        return {
            "vintage": "Census of India 2011, table B-04 (main workers, based on estimates)",
            "_files": files,
            "groups": B04_GROUPS,
            "states": states,
            "districts": districts,
        }


# ---------------------------------------------------------------- C-01, A-02 and the houselisting tables (Phase 5)

C01_CATALOG = range(11362, 11397)  # C-01 population by religious community, one .xls per 2011 state/UT
A02_CATALOG = range(43334, 43369)  # A-02 decadal variation in population 1901-2011, one file per 2011 state/UT
# Houselisting and Housing Census 2011 (April-September 2010), one .xls per 2011 state/UT and table. Each is 35
# consecutive catalogue entries (the India file comes just before): https://censusindia.gov.in/nada/index.php/catalog/8576
HL_CATALOG = {
    "hl06": range(8445, 8480),   # HL-06 main source of drinking water and its location
    "hl07": range(8544, 8579),   # HL-07 main source of lighting
    "hl08": range(8643, 8678),   # HL-08 latrine facility
    "hl12": range(9039, 9074),   # HL-12 banking services and assets
}
RELIGIONS = ["hindu", "muslim", "christian", "sikh", "buddhist", "jain", "other", "not_stated"]
LICENSE = "Government of India open data (GODL-India); attribution: Census of India 2011"
ORGI = "Office of the Registrar General & Census Commissioner, India (Ministry of Home Affairs)"


def _area_rows(rows: list[list], tru_col: int):
    """(state code, district code, TRU, row) of every state and district row of a Census "DDW" table: rows whose
    sub-district and town codes are all zeros. TRU is total, rural or urban."""
    for r in rows:
        if len(r) <= tru_col:
            continue
        st, dt, sub, town = (str(x).strip() for x in r[1:5])
        tru = str(r[tru_col]).strip().lower()
        if not (st.isdigit() and dt.isdigit()) or tru not in ("total", "rural", "urban"):
            continue
        if sub.strip("0") or town.strip("0"):
            continue
        yield st.zfill(2), dt.zfill(3), tru, r


class CensusC01(Source):
    info = SourceInfo(
        id="census2011_c01",
        title="Census of India 2011: C-01, population by religious community",
        publisher=ORGI,
        homepage=f"{NADA}/11361",
        license=LICENSE,
        description="People of every 2011 district by the religion they stated to the census enumerator, total, rural "
        "and urban: Hindu, Muslim, Christian, Sikh, Buddhist, Jain, other religions and persuasions, and religion not "
        "stated. Self-reported answers of 1 March 2011, not a measure of practice or belief.",
        used_for=["Religion lenses", "District religion shares"],
    )

    def fetch(self, force=False):
        for catalog in C01_CATALOG:
            _catalog_file(self, catalog, force)

    def process(self):
        files, districts, states = [], {}, {}
        for catalog in C01_CATALOG:
            path = _cached_file(self, catalog)
            files.append(path.name)
            for st, dt, tru, r in _area_rows(sheet_rows(path), 6):
                vals = [_int(r[7 + 3 * i]) for i in range(1 + len(RELIGIONS))]
                rec = {"TOT_P": vals[0], **dict(zip(RELIGIONS, vals[1:]))}
                if None not in vals and sum(vals[1:]) != vals[0]:
                    raise ValueError(f"{path.name} {st}/{dt} {tru}: religions add up to {sum(vals[1:])}, not {vals[0]}")
                if dt == "000":
                    states.setdefault(st, {})[tru] = rec
                else:
                    districts.setdefault(dt, {"state": st})[tru] = rec
        print(f"    C-01: {len(states)} states/UTs, {len(districts)} districts")
        if len(districts) != 640:
            raise ValueError(f"expected the 640 districts of 2011, got {len(districts)}")
        return {"vintage": "Census of India 2011, table C-01 (population by religious community)", "_files": files,
                "religions": RELIGIONS, "states": states, "districts": districts}


class CensusA02(Source):
    info = SourceInfo(
        id="census2011_a02",
        title="Census of India 2011: A-02, decadal variation in population 1901-2011",
        publisher=ORGI,
        homepage=f"{NADA}/43333",
        license=LICENSE,
        description="Population of every 2011 district at each census since 1901, recast by the Census to the "
        "district's 2011 borders. Used for the 2001 and 2011 counts, from which the decadal growth 2001-2011 is taken.",
        used_for=["Decadal growth 2001-2011 lens"],
    )

    def fetch(self, force=False):
        for catalog in A02_CATALOG:
            _catalog_file(self, catalog, force)

    def process(self):
        files, districts, states = [], {}, {}
        for k, catalog in enumerate(A02_CATALOG):
            path = _cached_file(self, catalog)
            files.append(path.name)
            file_state = f"{k + 1:02d}"  # entries are in Census state-code order, 01..35
            cur = None
            for r in sheet_rows(path):
                r = [str(x).strip() if not isinstance(x, float) else x for x in r] + [""] * 6
                st, dt, name = str(r[0]).split(".")[0], str(r[1]).split(".")[0], str(r[2]).strip()
                # A block starts with a district code and a name. Skip the column-numbering row ("1", "2", "3"),
                # and where the state-code cell is blank (Tamil Nadu after its 16th district) use the file's state.
                if dt.isdigit() and name and not re.fullmatch(r"[\d.]+", name):
                    st = st if st.isdigit() else file_state
                    if st.zfill(2) != file_state:
                        raise ValueError(f"{path.name}: state code {st} in the file of state {file_state}")
                    cur = {"state": st.zfill(2), "district": dt.zfill(3), "name": name}
                    (states if cur["district"] == "000" else districts)[
                        cur["state"] if cur["district"] == "000" else cur["district"]] = cur
                year = re.match(r"\s*(\d{4})", str(int(r[3]) if isinstance(r[3], float) else r[3]))
                if cur is None or not year or year.group(1) not in ("2001", "2011"):
                    continue
                cur[f"p{year.group(1)}"] = _int(r[4])
        bad = [k for k, v in districts.items() if v.get("p2001") is None or v.get("p2011") is None]
        print(f"    A-02: {len(states)} states/UTs, {len(districts)} districts"
              + (f"; without a 2001 or 2011 count: {bad}" if bad else ""))
        if len(districts) != 640:
            raise ValueError(f"expected the 640 districts of 2011, got {len(districts)}")
        return {"vintage": "Census of India 2011, table A-02 (decadal variation in population since 1901)",
                "_files": files, "states": states, "districts": districts}


C16_CATALOG = range(10192, 10227)  # C-16 population by mother tongue, one .xlsx per 2011 state/UT (10191 is India)
# Language names shown, where the table's capitals and slashes read badly.
LANGUAGE_NAMES = {"AFGHANI/KABULI/PASHTO": "Pashto", "ARABIC/ARBI": "Arabic", "BHILI/BHILODI": "Bhili",
                  "COORGI/KODAGU": "Kodava", "KARBI/MIKIR": "Karbi", "KURUKH/ORAON": "Kurukh", "LUSHAI/MIZO": "Mizo",
                  "MIRI/MISHING": "Mising", "NISSI/DAFLA": "Nyishi", "OTHERS": "Other languages"}


def c16_name(code: str, raw: str) -> str:
    """ "006000", "6 HINDI" → "Hindi"; "006999", "6 Others" → "Other Hindi" is left to the caller; "006102",
    "Bhojpuri" → "Bhojpuri"."""
    name = re.sub(r"^\d+\s+", "", raw.strip())
    if code.endswith("000"):
        return LANGUAGE_NAMES.get(name, name.title())
    return name


class CensusC16(Source):
    info = SourceInfo(
        id="census2011_c16",
        title="Census of India 2011: C-16, population by mother tongue",
        publisher=ORGI,
        homepage=f"{NADA}/10191",
        license=LICENSE,
        description="People of every 2011 district by the mother tongue they gave to the census enumerator, rural and "
        "urban, and by the language the Census groups each mother tongue under: the 22 languages of the Eighth "
        "Schedule and 99 others with 10,000 speakers or more in India. A language can hold many mother tongues: Hindi "
        "holds Bhojpuri, Rajasthani, Chhattisgarhi and some fifty more. Mother tongue is the language spoken to the "
        "person in childhood by the mother (or, if she died in infancy, mainly spoken in the household), as stated on "
        "1 March 2011.",
        used_for=["Language lenses", "District languages and mother tongues"],
    )

    def fetch(self, force=False):
        for catalog in C16_CATALOG:
            _catalog_file(self, catalog, force)

    def process(self):
        """districts: {2011 code: {"state", "rural": {code: people}, "urban": {…}, "total": {…}}}, sparse (a code that is
        not there has no speakers). Codes ending in 000 are languages, the others mother tongues within the language of
        their first three digits."""
        files, districts, names, seen = [], {}, {}, set()
        for catalog in C16_CATALOG:  # alphabetical by state name, not in state-code order
            path = _cached_file(self, catalog)
            files.append(path.name)
            file_state = None
            for r in sheet_rows(path):
                r = [str(x).strip() for x in r] + [""] * 16
                st, dt, sub, code = r[1], r[2], r[3], r[5]
                if not (st.isdigit() and dt.isdigit() and re.fullmatch(r"\d{6}", code)) or sub.strip("0"):
                    continue
                file_state = file_state or st
                if st != file_state:
                    raise ValueError(f"{path.name}: state code {st} in the file of state {file_state}")
                if code not in names:
                    names[code] = c16_name(code, r[6])
                if dt == "000":
                    continue
                d = districts.setdefault(dt.zfill(3), {"state": st.zfill(2), "rural": {}, "urban": {}, "total": {}})
                for tru, col in (("total", 7), ("rural", 10), ("urban", 13)):
                    n = _int(r[col])
                    if n:
                        d[tru][code] = n
            if file_state in seen:
                raise ValueError(f"{path.name}: state {file_state} has two files")
            seen.add(file_state)
        for dt, d in districts.items():  # a language is the sum of its mother tongues, where it lists any
            for tru in ("total", "rural", "urban"):
                under: dict[str, int] = {}
                for c, n in d[tru].items():
                    if not c.endswith("000"):
                        under[c[:3]] = under.get(c[:3], 0) + n
                bad = [c for c, n in d[tru].items() if c.endswith("000") and c[:3] in under and under[c[:3]] != n]
                if bad or set(under) - {c[:3] for c in d[tru] if c.endswith("000")}:
                    raise ValueError(f"C-16 district {dt} {tru}: mother tongues do not add up to languages {bad}")
        for c in names:
            if c.endswith("999") and c[:3] + "000" in names:  # "6 Others" under Hindi
                names[c] = f"Other {names[c[:3] + '000']}"
        print(f"    C-16: {len(districts)} districts, {sum(1 for c in names if c.endswith('000'))} languages, "
              f"{sum(1 for c in names if not c.endswith('000'))} mother tongues")
        if len(districts) != 640:
            raise ValueError(f"expected the 640 districts of 2011, got {len(districts)}")
        return {"vintage": "Census of India 2011, table C-16 (population by mother tongue)", "_files": files,
                "names": dict(sorted(names.items())), "districts": districts}


# Kept columns of each houselisting table (0-based, after the 7 identifying columns), summed into one count each.
HL_COLUMNS = {
    "hl06": {"hh_water": [8], "tap": [9, 10]},
    "hl07": {"hh_light": [7], "electricity": [8]},
    "hl08": {"hh_latrine": [7], "latrine": [8]},
    "hl12": {"hh_assets": [7], "banking": [8], "tv": [10], "computer": [11, 12], "phone": [13, 14, 15],
             "two_wheeler": [17], "car": [18], "no_assets": [20]},
}


class CensusHouselisting(Source):
    info = SourceInfo(
        id="census2011_hl",
        title="Census of India 2011: houselisting tables HL-06, HL-07, HL-08 and HL-12 (household amenities and assets)",
        publisher=ORGI,
        homepage=f"{NADA}/8576",
        license=LICENSE,
        description="Households of every 2011 district (institutional households excluded), total, rural and urban: "
        "by main source of drinking water (HL-06; tap water, treated or not), main source of lighting (HL-07; "
        "electricity), latrine within the premises (HL-08), and banking services and assets (HL-12: television, "
        "computer, telephone or mobile phone, scooter or motorcycle, car, none of the listed assets). Counted in the "
        "houselisting operations of April to September 2010.",
        used_for=["Household amenities lenses", "District amenities"],
    )

    def fetch(self, force=False):
        for cats in HL_CATALOG.values():
            for catalog in cats:
                _catalog_file(self, catalog, force)

    def process(self):
        files, districts, states = [], {}, {}
        for table, cats in HL_CATALOG.items():
            cols = HL_COLUMNS[table]
            for catalog in cats:
                path = _cached_file(self, catalog)
                files.append(path.name)
                for st, dt, tru, r in _area_rows(sheet_rows(path), 6):
                    if table == "hl06":
                        if str(r[7]).strip().lower() != "total":  # one row per location of the source; keep "Total"
                            continue
                    rec = {}
                    for key, cs in cols.items():
                        vals = [_int(r[c]) for c in cs]
                        rec[key] = None if None in vals else sum(vals)
                    target = states.setdefault(st, {}) if dt == "000" else districts.setdefault(dt, {"state": st})
                    target.setdefault(tru, {}).update(rec)
        for dt, d in districts.items():
            for tru in ("total", "rural", "urban"):
                rec = d.get(tru)
                if not rec:
                    continue
                hh = {rec.get(k) for k in ("hh_water", "hh_light", "hh_latrine", "hh_assets")}
                if len(hh) != 1:
                    raise ValueError(f"houselisting {dt} {tru}: the four tables disagree on households {sorted(hh, key=str)}")
                rec["hh"] = rec.pop("hh_light")
                for k in ("hh_water", "hh_latrine", "hh_assets"):
                    rec.pop(k)
        print(f"    houselisting: {len(states)} states/UTs, {len(districts)} districts")
        if len(districts) != 640:
            raise ValueError(f"expected the 640 districts of 2011, got {len(districts)}")
        return {"vintage": "Census of India 2011, Houselisting and Housing Census (2010), tables HL-06, HL-07, HL-08, HL-12",
                "_files": files, "states": states, "districts": districts}


# --- City tables (Class I cities: towns of 1 lakh or more) ---------------------------------------------------------

C14_CITY = 1640   # C-14 City: population in five-year age groups (DDWCT-0000C-14.xls)
C08_CITY = 2392   # C-08 City: educational level by age, population 7 and above (DDWCT-0000C-08.xlsx)
C14_AGES = ["0-4", "5-9", "10-14", "15-19", "20-24", "25-29", "30-34", "35-39", "40-44", "45-49", "50-54", "55-59",
            "60-64", "65-69", "70-74", "75-79", "80+", "Age not stated"]
# C-08 education columns (persons), 0-based sheet columns: the levels add up to the total (column 6).
C08_LEVELS = {"illiterate": 9, "literate_no_level": 15, "below_primary": 18, "primary": 21, "middle": 24,
              "matric": 27, "higher_secondary": 30, "diploma_non_technical": 33, "diploma_technical": 36,
              "graduate": 39, "unclassified": 42}
C08_ADULT_AGES = ["25-29", "30-34", "35-39", "40-44", "45-49", "50-54", "55-59", "60-64", "65-69", "70-74", "75-79", "80+"]


class CensusCities(Source):
    info = SourceInfo(
        id="census2011_cities",
        title="Census of India 2011: C-14 City and C-08 City (age and education in Class I cities)",
        publisher="Office of the Registrar General & Census Commissioner, India",
        homepage=f"{NADA}/{C14_CITY}",
        license="Government of India open data (GODL-India); attribution: Census of India 2011",
        description="Two city tables for the 505 Class I cities (statutory towns of 1 lakh or more, with their "
        "outgrowths): C-14 City, people in five-year age groups, and C-08 City, educational level by age for people "
        "aged 7 and above. Keyed by Census 2011 town code. A UA is the sum of its member towns that are Class I "
        "cities; a UA whose towns are all smaller has no row. "
        f"C-08 City: {NADA}/{C08_CITY}.",
        used_for=["Citizens (City View): age and education rows"],
    )

    def fetch(self, force=False):
        for catalog in (C14_CITY, C08_CITY):
            _catalog_file(self, catalog, force)

    def process(self):
        cities: dict[str, dict] = {}
        p14, p08 = _cached_file(self, C14_CITY), _cached_file(self, C08_CITY)
        for r in sheet_rows(p14):
            if not str(r[0]).startswith("C") or len(r) < 6:
                continue
            key = f"{str(r[1]).zfill(2)}-{str(r[2]).strip()}"
            c = cities.setdefault(key, {"name": str(r[3]).strip(), "age": {}, "education": None})
            label = str(r[4]).strip()
            if label == "All ages":
                c["population"] = _int(r[5])
            elif label in C14_AGES:
                c["age"][label] = _int(r[5])
        edu: dict[str, dict] = {}
        for r in sheet_rows(p08):
            if not str(r[0]).startswith("C") or len(r) < 43 or str(r[4]).strip() != "Urban":
                continue
            key = f"{str(r[1]).zfill(2)}-{str(r[2]).strip()}"
            age = str(r[5]).strip()
            vals = {k: _int(r[c]) for k, c in C08_LEVELS.items()}
            total = _int(r[6])
            if None in vals.values() or total is None or sum(vals.values()) != total:
                raise ValueError(f"C-08 City {key} age {age}: levels add up to {sum(v or 0 for v in vals.values())}, not {total}")
            e = edu.setdefault(key, {"adults": dict.fromkeys(C08_LEVELS, 0), "adult_ages": 0, "age7": None})
            if age == "All ages":
                e["age7"] = vals
            elif age in C08_ADULT_AGES:
                e["adult_ages"] += 1
                for k, v in vals.items():
                    e["adults"][k] += v
        for key, c in cities.items():
            if set(c["age"]) != set(C14_AGES) or sum(c["age"].values()) != c.get("population"):
                raise ValueError(f"C-14 City {key}: age groups do not add up to {c.get('population')}")
            e = edu.get(key)
            if e is None or e["adult_ages"] != len(C08_ADULT_AGES):
                raise ValueError(f"C-08 City has no complete adult rows for {key} ({c['name']})")
            c["education"] = e["adults"]   # people aged 25 and above
            c["education_7plus"] = e["age7"]
        if set(edu) - set(cities):
            raise ValueError(f"C-08 City towns missing from C-14 City: {sorted(set(edu) - set(cities))[:5]}")
        print(f"    {len(cities)} Class I cities")
        return {"vintage": "Census of India 2011, tables C-14 City and C-08 City", "_files": [p14.name, p08.name],
                "ages": C14_AGES, "levels": list(C08_LEVELS), "cities": cities}
