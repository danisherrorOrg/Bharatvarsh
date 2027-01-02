"""The district card, "near this place", CSV and "cite this" (web/js/app/around.js, cite.js, ui/facts.js, provenance.js; needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "panel_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class PanelsJs(unittest.TestCase):
    maxDiff = None

    @classmethod
    def setUpClass(cls):
        run = subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True)
        assert run.returncode == 0, run.stderr
        cls.got = json.loads(run.stdout)

    def test_near(self):
        near = dict(self.got["near"])
        self.assertEqual(self.got["unknownKinds"], [])
        self.assertTrue(self.got["sorted"])
        self.assertEqual([n for items in near.values() for n, _ in items].count("Fatehpur Sikri"), 1)  # the fort and the World Heritage Site are one
        self.assertIn("Fatehpur Sikri", [n for n, _ in near["World Heritage Sites"]])
        self.assertNotIn("Taj Mahal", [n for items in near.values() for n, _ in items])
        self.assertEqual(self.got["km"], ["under 1 km", "3.1 km", "42 km"])
        self.assertRegex(self.got["maps"], r"^https://www\.google\.com/maps/search/\?api=1&query=27\.17\d*,78\.04\d*$")

    def test_what_is_in_a_district(self):
        agra = {g: names for g, _, names in self.got["agra"]}
        self.assertIn("Taj Mahal", sum(agra.values(), []))

    def test_facts_say_their_year_and_their_estimates(self):
        j, u, r = self.got["jaipur"], self.got["palghar"], self.got["rajasthan"]
        self.assertEqual(j["literacy"], ["75.5%", "2011", False, None])
        self.assertEqual(j["tap_water"][1:3], ["2010", False])
        self.assertTrue(u["literacy"][2])  # its borders changed
        self.assertEqual((u["population"][2], self.got["jangaon"]["population"][2]), (False, True))  # counted; a mandal was divided
        self.assertFalse(u["mpi_poor"][2])  # NITI's own figure
        self.assertEqual(r["mpi_poor"], ["15.3%", "2019–21", False, "15.0%"])  # NITI Aayog: 15.31% and 14.96%
        self.assertEqual(self.got["years"], ["2010", "2019–21"])
        self.assertIsNone(self.got["own"])
        self.assertIn("carved from", self.got["parent"])

    def test_a_district_beside_its_state_and_india(self):
        b = self.got["beside"]
        self.assertEqual(b["literacy"], ["70.5%", "69.3%", "73.0%", "22/52"])
        self.assertEqual(b["population"][1:3], [None, None])  # a count has only a rank
        self.assertIsNone(b["population_2026"][3])  # shared out from the state's
        self.assertEqual(self.got["rank"], [{"n": 2, "of": 3, "words": "lowest of 3 districts"}, None, None])

    def test_the_advisors_figures(self):
        self.assertEqual(self.got["gdpYear"][:2], [" (2023-24)", ""])  # a year is said only when it is another
        self.assertEqual(self.got["installed"]["off"], 0)  # a state's fuels add up to its total
        self.assertEqual(self.got["find"], [["MP"], ["MP"], ["KL"], []])
        self.assertEqual(len(set(self.got["colours"])), len(self.got["colours"]))

    def test_hindi_of_the_city_view(self):
        trade, unknown, level, rank, note = self.got["cityHindi"]
        self.assertEqual(trade, "मुंबई के कामगारों में 7 में से 1 व्यापार या मरम्मत में हैं (शहरी भारत: 6 में से 1)")
        self.assertEqual((level, rank), ("लगभग भारत जितना (943)", "52 ज़िलों में स्थान 3"))
        self.assertEqual((unknown, note), (None, None))  # nothing half translated

    def test_lens_in_a_district(self):
        own, mean, most, none = self.got["lens"]
        self.assertEqual((own["value"], own["own"]), (0.7551, True))
        self.assertEqual((mean["value"], mean["hexes"]), (2, 2))
        self.assertEqual(most["value"], 1)
        self.assertIsNone(none)

    def test_csv(self):
        head, jaipur, palghar, odd, gap, about, literacy, *_, end = self.got["csv"]
        self.assertTrue(head.startswith("\ufeffCode,District,State,"))
        self.assertIn(",Literacy,", head)  # short: the unit, year and source stand under the table
        self.assertEqual((gap, about), ("", "Column,Unit,Year,Source"))
        self.assertRegex(literacy, r"^Literacy,.*7\+.*,2011,census2011_pca$")
        self.assertEqual(self.got["csvBlank"], ["Main crop,Main crop: year", ","])  # no year without a figure
        self.assertIn("Literacy: estimate", head)
        self.assertIn("apportioned", palghar)
        self.assertNotIn("apportioned", jaipur)
        self.assertIn('"\'=SUM(A1), ""x"""', odd)  # never run as a formula
        self.assertEqual(end, "")

    def test_india_and_the_state_beside_a_district(self):
        b = self.got["besideAll"]
        self.assertRegex(b["electricity"][1], r"^≈ \d+\.\d%$")
        self.assertEqual(b["electricity"][2], "67%")
        self.assertTrue(b["density"][1] and b["density"][2])
        power = self.got["power"]
        self.assertEqual(power["cea_total"], ["67,792 MW", "31 Aug 2026", False, "5,54,544 MW"])
        self.assertEqual(self.got["ceaSum"], [554545, 554544])  # the fuels, rounded one by one, and the whole
        self.assertEqual(self.got["noted"], [True, False])

    def test_official_people_of_the_two_states_and_plain_notes(self):
        # Telangana and Andhra Pradesh without and with the mandals of 2014, and the growth beside them is of those people.
        self.assertEqual(self.got["official"], [[35_003_674, True], [49_577_103, True]])
        self.assertEqual(self.got["codeWords"], [])
        self.assertEqual(self.got["atWork"], [["Mines", 1], ["Big industry", 1]])

    def test_the_energy_filter_in_the_address(self):
        self.assertEqual(self.got["filter"], ["", "solar|500|RJ", "none"])
        self.assertEqual(self.got["filterBack"], [["wind", "solar"], ["solar"], 500, "RJ", 0, None, []])

    def test_nameless_sites_come_last(self):
        self.assertEqual(self.got["nameless"], [3, ["Red Fort"], ["Ancient Mound"]])

    def test_cite(self):
        self.assertEqual(self.got["cite"], "Literacy. Data: P, T, 2011. Shown by Bharatvarsh, https://x.example/#lens=literacy (seen 23 December 2026).")

    def test_hindi(self):
        self.assertEqual(self.got["hindiMissing"], [])  # every name, unit, note, category and description of the lenses
        self.assertEqual(self.got["hindiFacts"], ["1631 में शुरू या बना · इस्लामी वास्तुकला, मुग़ल वास्तुकला · संस्थापक: शाहजहां",
                                                  "2015 में चालू (इकाइयों का औसत साल); 2018 में 5,562 GWh बिजली बनाई", "जनसंख्या 2026 ≈", None])  # nothing half translated
        self.assertEqual(self.got["hindi"], ["≈ मराठी 82%, हिंदी 10%, उर्दू 7%", "सोयाबीन 47%, चना 30%", "793 मिमी सालाना",
                                             "राजस्थान के ज़िलों का क्रम", "प्रति 1,000 पुरुषों पर महिलाएं"])

    def test_hindi_of_the_notes_sources_and_names(self):
        self.assertEqual(self.got["noHindi"], [])  # add the missing line to web/js/i18n/notes.hi.js or places.hi.js
        self.assertEqual(self.got["repeatNotes"], [])  # translating Hindi again changes nothing
        port, ranchi, districts, licences, unknown, unknown_list, literacy = self.got["hindiNotes"]
        self.assertEqual((port, ranchi), ("पारादीप बंदरगाह: 15 करोड़ टन", "रांची नगर समूह"))
        self.assertTrue(districts.startswith("736 में से 178 ज़िले 2011 के बाद बने"))
        self.assertEqual((licences, literacy), (". आंकड़ों के लाइसेंस:", "साक्षरता, 2011"))
        self.assertEqual((unknown, unknown_list), (None, None))  # an unknown name is never half translated


if __name__ == "__main__":
    unittest.main()
