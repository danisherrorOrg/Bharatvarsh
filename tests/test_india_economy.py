"""Phase 4 helpers: the .xls reader, the 2011 → today district crosswalk, the yields profile, city names and jobs,
and the transcribed RBI / projection tables."""

import struct
import tempfile
import unittest
from pathlib import Path

from pipeline.build import census_districts as cd
from pipeline.build import cities, economy
from pipeline.core.geo import Shape
from pipeline.sources import _xls, rbi_gsdp


def biff(rid: int, body: bytes) -> bytes:
    return struct.pack("<HH", rid, len(body)) + body


def workbook_stream() -> bytes:
    """A BIFF8 workbook with one sheet "S": A1 = "Total" (SST), B1 = 12.5 (NUMBER), A2..C2 = 1, 2, 3 (MULRK, integer
    RKs), D2 = 0.25 (RK, ×100 flag), E2 = "x" (LABEL), padded past the 4096-byte mini-stream cut-off."""
    sst = struct.pack("<II", 1, 1) + struct.pack("<HB", 5, 0) + b"Total"
    globals_ = biff(0x809, b"\x00" * 16) + biff(0xFC, sst)
    bound_len = len(biff(0x85, struct.pack("<IBBBB", 0, 0, 0, 1, 0) + b"S")) + len(biff(0x0A, b""))
    sheet_at = len(globals_) + bound_len
    globals_ += biff(0x85, struct.pack("<IBBBB", sheet_at, 0, 0, 1, 0) + b"S") + biff(0x0A, b"")
    rk = lambda n: (n << 2) | 2  # noqa: E731 - integer RK
    sheet = biff(0x809, b"\x00" * 16)
    sheet += biff(0xFD, struct.pack("<HHHI", 0, 0, 0, 0))
    sheet += biff(0x203, struct.pack("<HHHd", 0, 1, 0, 12.5))
    sheet += biff(0xBD, struct.pack("<HH", 1, 0) + b"".join(struct.pack("<HI", 0, rk(n)) for n in (1, 2, 3)) + struct.pack("<H", 2))
    sheet += biff(0x27E, struct.pack("<HHHI", 1, 3, 0, rk(25) | 1))
    sheet += biff(0x204, struct.pack("<HHHHB", 1, 4, 0, 1, 0) + b"x")
    sheet += biff(0x0A, b"")
    data = globals_ + sheet
    return data + biff(0x3C, b"\x00" * (5000 - len(data)))  # a stray CONTINUE as padding: ignored


def compound_file(stream: bytes) -> bytes:
    """An OLE2 file: sector 0 = FAT, sector 1 = directory, sectors 2.. = the "Workbook" stream."""
    n = -(-len(stream) // 512)
    fat = [0xFFFFFFFD, 0xFFFFFFFE] + [3 + i for i in range(n - 1)] + [0xFFFFFFFE]
    fat += [0xFFFFFFFF] * (128 - len(fat))
    header = bytearray(512)
    header[:8] = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"
    struct.pack_into("<HH", header, 0x1E, 9, 6)
    struct.pack_into("<I I 4x I I I I I", header, 0x2C, 1, 1, 4096, 0xFFFFFFFE, 0, 0xFFFFFFFE, 0)
    struct.pack_into("<109I", header, 0x4C, 0, *([0xFFFFFFFF] * 108))

    def entry(name: str, kind: int, start: int, size: int) -> bytes:
        e = bytearray(128)
        raw = (name + "\0").encode("utf-16-le")
        e[: len(raw)] = raw
        struct.pack_into("<H", e, 64, len(raw))
        e[66] = kind
        struct.pack_into("<I I", e, 116, start, size)
        return bytes(e)

    directory = entry("Root Entry", 5, 0xFFFFFFFE, 0) + entry("Workbook", 2, 2, len(stream)) + b"\x00" * 256
    return bytes(header) + struct.pack("<128I", *fat) + directory + stream.ljust(n * 512, b"\x00")


class XlsTest(unittest.TestCase):
    def test_rk(self):
        self.assertEqual(_xls._rk((7 << 2) | 2), 7.0)
        self.assertEqual(_xls._rk((25 << 2) | 3), 0.25)
        self.assertEqual(_xls._rk(((-3) & 0x3FFFFFFF) << 2 | 2), -3.0)
        f = struct.unpack("<Q", struct.pack("<d", 1.5))[0] >> 32  # IEEE double, top 30 bits
        self.assertEqual(_xls._rk(f & 0xFFFFFFFC), 1.5)

    def test_read_workbook(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "t.xls"
            p.write_bytes(compound_file(workbook_stream()))
            self.assertEqual(list(_xls.xls_sheets(p)), ["S"])
            self.assertEqual(_xls.xls_rows(p), [["Total", 12.5, "", "", ""], [1.0, 2.0, 3.0, 0.25, "x"]])

    def test_not_ole(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "t.xls"
            p.write_bytes(b"<html>blocked</html>")
            with self.assertRaises(ValueError):
                _xls.xls_rows(p)


def square(x0, y0, x1, y1):
    return Shape([[(x0, y0), (x1, y0), (x1, y1), (x0, y1), (x0, y0)]])


class CrosswalkTest(unittest.TestCase):
    HERE = [{"code": "A", "name": "Alpha", "state_code": "IN-WB"}, {"code": "N", "name": "Newtown", "state_code": "IN-WB"},
            {"code": "B", "name": "Beta", "state_code": "IN-WB"}]

    def place(self, areas, placed=(), published=(), lgd=None):
        subs = {"areas": [dict(zip(("district", "code", "name", "rural", "urban", "lgd"), a)) for a in areas],
                "placed": [dict(zip(("district_2011", "subdistrict_2011", "state", "district"), p)) for p in placed],
                "published": [dict(zip(("state", "district", "people", "exchange_with_2011"), ("IN-WB", *p))) for p in published]}
        return cd.place_people(subs, {"1": "A", "2": "B"}, self.HERE, lgd or {7: "N", 8: "B", 9: "A"})

    def test_a_new_district_is_the_sum_of_its_sub_districts(self):
        shares, match = self.place([("1", "00001", "x", 600, 100, 9), ("1", "00002", "y", 400, 0, 7), ("2", "00003", "z", 50, 0, 8)],
                                   published=[("Newtown", 400, "")])
        self.assertEqual(shares["1"], {"rural": {"A": 0.6, "N": 0.4}, "urban": {"A": 1.0}})
        self.assertEqual(match, {"A": "counted", "N": "counted", "B": "census"})

    def test_land_moved_between_old_districts_stays_where_the_map_has_it(self):
        shares, match = self.place([("1", "00001", "x", 600, 0, 9), ("1", "00002", "y", 400, 0, 8), ("2", "00003", "z", 50, 0, 8)])
        self.assertEqual((shares["1"]["rural"], match["A"], match["B"]), ({"A": 1.0}, "census", "census"))

    def test_the_published_count_divides_the_towns_first(self):
        shares, match = self.place([("1", "00001", "x", 600, 0, 9), ("1", "00002", "y", 400, 0, 7), ("1", "99999", "towns", 0, 200, None)],
                                   published=[("Newtown", 450, "1")])
        self.assertEqual(shares["1"], {"rural": {"A": 0.6, "N": 0.4}, "urban": {"A": 0.75, "N": 0.25}})
        self.assertEqual(match, {"A": "counted", "N": "counted"})

    def test_people_go_back_to_the_parent_too(self):
        shares, _ = self.place([("1", "00001", "x", 600, 0, 9), ("1", "00002", "y", 300, 100, 7)], published=[("Newtown", 200, "1")])
        self.assertEqual({k: round(600 * 0 + 900 * shares["1"]["rural"].get(k, 0) + 100 * shares["1"]["urban"].get(k, 0)) for k in "AN"}, {"A": 800, "N": 200})

    def test_a_sum_that_is_not_the_published_count_is_an_estimate_and_so_is_its_parent(self):
        for people in (300, None):
            _, match = self.place([("1", "00001", "x", 600, 0, 9), ("1", "00002", "y", 400, 0, 7), ("2", "00003", "z", 5, 0, 8)], published=[("Newtown", people, "")])
            self.assertEqual(match, {"A": "estimate", "N": "estimate", "B": "census"})

    def test_homes_keep_ladakh_apart(self):
        pca = {"001": {"state": "01", "name": "Kupwara"}, "004": {"state": "01", "name": "Kargil"}}
        here = [{"code": "K", "name": "Kupwara", "state_code": "IN-JK"}, {"code": "L", "name": "Kargil", "state_code": "IN-LA"}]
        self.assertEqual(cd.homes(pca, here), {"001": "K", "004": "L"})
        with self.assertRaisesRegex(ValueError, "Atlantis"):
            cd.homes({**pca, "9": {"state": "19", "name": "Atlantis"}}, here)

    def test_mix(self):
        a, b = {"TOT_P": 100, "P_06": 10}, {"TOT_P": 50, "P_06": None}
        self.assertEqual(cd._mix([(a, 0.5), ({"TOT_P": 30, "P_06": 4}, 1.0)]), {"TOT_P": 80, "P_06": 9})
        self.assertEqual(cd._mix([(a, 1.0), (b, 1.0)]), {"TOT_P": 150, "P_06": None})
        self.assertIsNone(cd._mix([(a, 1.0), (None, 1.0)]))


PCA = {"TOT_P": 1000, "TOT_M": 520, "TOT_F": 480, "P_06": 100, "P_LIT": 630, "No_HH": 200, "P_SC": 150, "P_ST": 50,
       "MAIN_CL_P": 40, "MAIN_AL_P": 60, "MAINWORK_P": 300, "TOT_WORK_P": 380}


class ProfileTest(unittest.TestCase):
    def jobs(self, **over):
        j = dict.fromkeys(economy.INDUSTRIES, 10)
        j.update(over)
        return j

    def test_yields_and_ratios(self):
        p = economy.profile(PCA, self.jobs(mining=5), urban={"TOT_P": 250}, gold=2.5e9, gold_year="2024-25",
                            gold_estimated=True)
        y = p["yields"]
        self.assertEqual(y["food"], 100)
        self.assertEqual(y["production"], 5 + 10 + 10)  # mining + manufacturing + construction
        self.assertEqual(y["science"], 20)  # information + finance/professional
        self.assertEqual(y["culture"], 10)
        self.assertEqual(y["gold"], 2_500_000_000)
        self.assertEqual(p["literacy"], 0.7)  # of people aged 7+
        self.assertEqual(p["sex_ratio"], 923)
        self.assertEqual(p["urban_share"], 0.25)
        self.assertEqual((p["gdp"], p["gdp_year"], p["gdp_estimated"]), (2_500_000_000, "2024-25", True))
        self.assertIsNone(p["median_income"])

    def test_missing_is_null_not_zero(self):
        p = economy.profile(None, None)
        self.assertIsNone(p["population"])
        self.assertTrue(all(v is None for v in p["yields"].values()))
        self.assertIsNone(p["gdp_estimated"])
        p = economy.profile(PCA, self.jobs(mining=None))
        self.assertIsNone(p["yields"]["production"])
        self.assertIsNone(p["urban_share"])

    def test_jobs_from_b04(self):
        rec = {g: 1 for _, gs in economy.INDUSTRIES.values() for g in gs}
        j = economy.jobs_from_b04(rec)
        self.assertEqual(j["manufacturing"], 2)  # household industry + other
        self.assertTrue(all(v is None for v in economy.jobs_from_b04(None).values()))

    def test_gsdp_year(self):
        rbi = {"years": ["2023-24", "2024-25", "2025-26"],
               "gsdp": {"A": {"2023-24": 1, "2024-25": 2, "2025-26": 3}, "B": {"2023-24": 4, "2024-25": 5},
                        "C": {"2023-24": 6, "2024-25": None}}}
        self.assertEqual(economy.newest_common_year(rbi), "2023-24")  # 2024-25: 2 of 3 < 80%
        rbi["gsdp"]["C"]["2024-25"] = 7
        self.assertEqual(economy.newest_common_year(rbi), "2024-25")
        self.assertEqual(economy.latest_gsdp(rbi, "A"), (2, "2024-25"))  # never the sparse newest year
        rbi["gsdp"]["D"] = {"2023-24": 8}
        rbi["gsdp"]["E"] = {}
        self.assertEqual(economy.latest_gsdp(rbi, "D"), (8, "2023-24"))
        self.assertEqual(economy.latest_gsdp(rbi, "E"), (None, None))

    def test_share_gold(self):
        self.assertEqual(economy.share_gold(100.0, 25, 100), 25.0)
        self.assertIsNone(economy.share_gold(None, 25, 100))
        self.assertIsNone(economy.share_gold(100.0, None, 100))


class CityTest(unittest.TestCase):
    def test_clean_name(self):
        self.assertEqual(cities.clean_name("Greater Mumbai UA"), "Greater Mumbai")
        self.assertEqual(cities.clean_name("(a) Srinagar (M Corp.+OG)"), "Srinagar")
        self.assertEqual(cities.clean_name("Kolkata UA"), "Kolkata")
        self.assertEqual(cities.norm("Hubli-Dharwad"), cities.norm("hubli dharwad"))

    def test_city_jobs(self):
        ua = {"MAIN_CL_P": 10, "MAIN_AL_P": 20, "MAINWORK_P": 230, "district_pop": {"001": 100}}
        urban = {g: 0 for _, gs in economy.INDUSTRIES.values() for g in gs}
        urban.update(manufacturing=150, trade=50, cultivators=999)
        jobs = cities.city_jobs(ua, {"001": {"urban": urban}})
        self.assertEqual((jobs["cultivators"], jobs["agri_labourers"]), (10, 20))
        self.assertEqual(jobs["manufacturing"], 150)
        self.assertEqual(jobs["trade"], 50)
        self.assertEqual(sum(jobs.values()), 230)

    def test_locate_prefers_name_in_use_and_own_state(self):
        place = lambda name, pop, lon: {"name": name, "population": pop, "lon": lon, "lat": 0}  # noqa: E731
        by_name = {cities.norm("Mumbai"): [place("Mumbai", 12e6, 72), place("Mumbai", 1e3, 88)],
                   cities.norm("Greater Mumbai"): []}
        near = lambda lon, lat: {"MH"} if lon < 80 else {"WB"}  # noqa: E731
        ua = {"name": "Greater Mumbai UA", "towns": ["Greater Mumbai (M Corp.)"]}
        hit, used = cities.locate(ua, by_name, {"MH"}, near)
        self.assertEqual((hit["population"], used), (12e6, "Mumbai"))
        self.assertEqual(cities.locate(ua, by_name, {"KA"}, near), (None, ""))


class ManualTableTest(unittest.TestCase):
    def test_read_table(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "t.csv"
            p.write_text("state,2023-24,2024-25\nOdisha,10.5,\nLadakh,2,3\n")
            years, rows = rbi_gsdp.read_table(p, 100_000)
        self.assertEqual(years, ["2023-24", "2024-25"])
        self.assertEqual(rows["IN-OD"], {"2023-24": 1_050_000.0, "2024-25": None})  # "-" in the PDF → null, not 0
        self.assertEqual(rows["IN-LA"]["2024-25"], 300_000.0)

    def test_transcribed_tables_are_consistent(self):
        """The committed transcriptions: every state/UT once, and the states add up to India (thousands, rounded)."""
        from pipeline.core.paths import MANUAL
        import csv

        with open(MANUAL / "mohfw_projections_2020" / "table21_population_1march_thousands.csv", newline="") as f:
            rows = list(csv.DictReader(f))
        india = next(r for r in rows if r["code"] == "IN")
        for y in ("2011", "2026"):
            total = sum(int(r[y]) for r in rows if r["code"] != "IN")
            self.assertLess(abs(total - int(india[y])) / int(india[y]), 0.001, y)
        for name in ("table21_gsdp_current_lakh.csv", "table19_pc_nsdp_current_rupees.csv"):
            years, table = rbi_gsdp.read_table(MANUAL / "rbi_hsis_2026" / name)
            self.assertEqual(len(table), 34, name)


if __name__ == "__main__":
    unittest.main()
