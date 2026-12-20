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


def _int(v) -> int | None:
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return None


def _catalog_file(source: Source, catalog: int, force: bool) -> str:
    """Download a NADA catalogue entry's data file; returns its cached path relative to the raw dir.

    The entry's "related materials" page names the file and its download link; it is cached too, so --offline
    needs no request."""
    page = source.download(f"{NADA}/{catalog}/related-materials", f"catalog_{catalog}.html", force=force)
    html = page.read_text(encoding="utf-8", errors="replace")
    link = re.search(rf"{NADA}/{catalog}/download/\d+", html)
    name = re.search(r"([A-Za-z0-9_-][A-Za-z0-9_.-]*\.xlsx?)\b", html)
    if not link or not name:
        raise RuntimeError(f"no data file on {NADA}/{catalog}/related-materials")
    source.download(link.group(), name.group(1), force=force, expect_binary=True)
    return name.group(1)


class CensusPCA(Source):
    info = SourceInfo(
        id="census2011_pca",
        title="Census of India 2011: Primary Census Abstract (states, districts, urban agglomerations)",
        publisher="Office of the Registrar General & Census Commissioner, India (Ministry of Home Affairs)",
        homepage=f"{NADA}/6191",
        license="Government of India open data (National Data Sharing and Accessibility Policy); attribution: "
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
        license="Government of India open data (National Data Sharing and Accessibility Policy); attribution: "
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
