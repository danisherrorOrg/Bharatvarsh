"""web/js/app/searchIndex.js over the built search.json, and the label placer web/js/render/labels.js (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "search_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class SearchJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.got = json.loads(subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True, check=True).stdout)

    def test_every_row_can_be_found(self):
        self.assertEqual(self.got["unknown"], [])
        self.assertEqual(self.got["entries"], self.got["rows"])
        self.assertTrue(self.got["weights"])

    def test_the_district_is_the_places_own(self):  # not that of the 32 km hex it lies on
        self.assertEqual(self.got["districts"], ["South East", "Raigarh", "Idukki"])

    def test_names_and_codes(self):
        self.assertEqual(self.got["taj"], [{"kind": "tomb", "sub": "Tomb · <UP>", "layer": "heritage", "toggle": "heritage"}])
        self.assertEqual(self.got["delhi"], "Indira Gandhi International Airport")
        self.assertEqual(self.got["station"], "New Delhi (NDLS)")

    def test_picking_goes_there_and_opens_the_card(self):
        self.assertEqual(self.got["calls"], [
            ["toggle", "heritage", True], ["fly", 4], ["card", "heritage", "Q9141"],
            ["toggle", "waters", True], ["fit"], ["card", "lakes", "river:Ganga"],
            ["animal", "tiger"],
            ["resources", True], ["fly", 4], ["card", "resources", "202"]])

    def test_labels(self):
        lab = self.got["labels"]
        self.assertEqual(lab["important"], ["BIG"])  # the less important name gives way
        self.assertEqual(lab["apart"], ["one", "two"])
        self.assertEqual(lab["twice"], ["Jaipur"])  # one place, one name
        self.assertEqual(lab["river"], ["Ganga", "Ganga"])
        self.assertEqual(lab["banner"], [])  # neither under a city's banner nor its name again
        self.assertEqual(self.got["weight"], [0, 9.9, 9.9])

    def test_what_the_search_box_finds(self):
        first = {
            # questions: which states, what grows, near a place, a city over time, two places
            "per capita income": "lens:Income per person", "richest states": "lens:Income per person", "income": "lens:Income per person", "crops": "lens:Main crop", "main crop": "lens:Main crop", "food": "lens:Main crop",
            "things to see near Hyderabad": "city:Hyderabad", "places near Madurai": "city:Madurai", "Ahmedabad growth": "both:Ahmedabad: growth since 1975", "compare Pune and Nagpur": "both:Compare Pune and Nagpur",
            "Kerala vs Tamil Nadu": "both:Compare Keralam and Tamil Nadu", "गोरखपुर और लखनऊ की तुलना": "both:Compare Gorakhpur and Lucknow", "Rameswaram": "temple:Ramanathaswamy Temple", "rameshwaram": "temple:Ramanathaswamy Temple",
            "Victoria Memorial": "city_park:Victoria Memorial Garden", "rainfall by year": "lens:Rainfall", "irrigation": "lens:Irrigated farmland", "भूजल": "lens:Groundwater used up", "population growth": "topic:Population: a lesson",
            # in Hindi: a town, a river, a crop inside a group, an everyday word, lenses, a place with its kind, a kind of thing
            "विदिशा": "city:Vidisha", "बेतवा": "river:Betwa", "सोयाबीन": "lens:Oilseeds", "बारिश": "lens:Rainfall", "गेहूँ": "lens:Wheat",
            "सूखा": "lens:Rainfall", "वर्षा": "lens:Rainfall", "बेतवा नदी": "river:Betwa", "ताजमहल": "tomb:Taj Mahal", "झरना": "waterfall:Elephant Falls",
            # a district with its word, an everyday word, regions, topics, old names, and words that no single thing has
            "गया जिला": "district:Gaya", "कुपोषण": "lens:Stunting", "थार": "region:Thar Desert", "siachen": "region:Siachen Glacier", "baga beach": "beach:Baga Beach",
            "ganges": "river:Ganga", "cauvery": "river:Kaveri", "gdp": "topic:GDP and income", "unesco": "topic:World Heritage Sites", "bharat": "topic:India",
            "kerala": "state:Keralam", "gurgaon": "city:Gurugram", "literacy rate bihar": "both:Literacy, Bihar", "train from delhi to agra": "city:Delhi",
            # places, peoples and soils without borders, circuits in Hindi, and the great river before the district named after it
            "beach": "beach:Mandarmani Beach", "समुद्र तट": "beach:Mandarmani Beach", "bodh gaya": "buddhist:Mahabodhi Temple", "बोधगया": "buddhist:Mahabodhi Temple", "gaya": "city:Gaya",
            "चार धाम": "circuit:Char Dham", "kshipra": "river:Shipra", "longest river": "river:Ganga", "narmada": "river:Narmada", "haora": "district:Haora",
            "zoji la": "pass:Zojila Pass", "palghat gap": "pass:Palakkad Gap Pass", "thal ghat": "pass:Kasara ghat", "bor ghat": "pass:Bhor Ghat", "bomdi la": "region:Bomdi La",
            "western ghats": "range:Western Ghats", "पश्चिमी घाट": "range:Western Ghats", "cardamom hills": "region:Cardamom Hills", "indira point": "region:Indira Point",
            "ten degree channel": "region:Ten Degree Channel", "konkan railway": "region:Konkan Railway", "darjeeling himalayan railway": "world_heritage:Mountain Railways of India",
            "hinjewadi": "region:Hinjawadi", "khavda": "region:Khavda", "startups": "topic:Jobs and work", "santhal": "region:Santhal", "gond": "region:Gond", "bhil": "region:Bhil",
            "toda": "region:Toda", "munda": "region:Munda", "oraon": "region:Oraon", "khasi": "region:Khasi", "naga": "region:Naga", "jarawa": "region:Jarawa", "laterite": "region:Laterite soil", "ramsar": "ramsar:Deepor Beel", "phumdis": "ramsar:Loktak Lake", "chilika": "lagoon:Chilika Lake",
            # small towns by their old and new names; two spellings; the famous thing before one that only starts alike
            "manali": "town:Manali", "mcleodganj": "town:McLeod Ganj", "akrani": "town:Dhadgaon", "bhairunda": "town:Nasrullāhganj", "सिहोर": "city:Sehore", "सीहोर जिला": "district:Sehore",
            "नंदुरबार": "city:Nandurbar", "नंदूरबार": "city:Nandurbar", "महाकाल मंदिर": "temple:Mahakaleshwar Jyotirlinga", "kashi": "city:Varanasi", "tigr": "animal:Tiger", "tigra": "dam:Tigra Dam",
            "konyak": "region:Konyak", "english speakers": "lens:Main language", "best beaches": "beach:Baga Beach", "Ramsar sites in Kerala": "ramsar:Vembanad-Kol Wetland", "केरल के मंदिर": "temple:Sabarimala temple complex",
            "Kochi to Goa": "city:Kochi", "उज्जैन से पुणे": "city:Ujjain", "jammu and kashmir": "state:Jammu and Kashmir", "sangai": "national_park:Keibul Lamjao National Park", "best time to visit": "lens:Rainfall",
            # a crop or an everyday word before a place that only starts like it, but not before one of that very name
            "चना": "lens:Pulses", "पेयजल": "lens:Tap water", "bajra": "lens:Millets", "dal": "lake:Dal Lake", "jungle": "lake:Jungle Safari Lake", "rain": "lens:Rainfall",
            # other names, and the better-known thing first
            "golden temple": "gurdwara:Harmandir Sahib", "vijayanagara": "monument:Hampi", "devagiri": "fort:Daulatabad Fort", "sohra": "town:Cherrapunji",
            "mahabaleshwar": "town:Mahabaleshwar", "omkareshwar": "temple:Omkareshwar Temple", "elephant": "animal:Asian elephant",
            "Amer Fort": "palace:Amber Fort", "Kalka Shimla railway": "region:Kalka–Shimla Railway", "hill stations in kerala": "town:Munnar", "मूंग": "lens:Pulses", "ganna": "lens:Sugarcane", "केदारनाथ": "temple:Kedarnath Temple",
            "Bom Di La": "region:Bomdi La", "Kosi river": "river:Koshi", "lion": "animal:Asiatic lion", "monkey": "animal:Lion-tailed macaque", "passes in himachal": "pass:Borasu Pass", "rivers in kerala": "topic:Rivers of Keralam",
            "tiger reserves in madhya pradesh": "wildlife_sanctuary:Noradehi WLS", "garo": "region:Garo", "biggest dams": "dam:Tehri Dam", "पिपरिया": "town:Pipariā", "तवा बांध": "reservoir:Tawa Reservoir", "photu la": "pass:Fotu La", "मंदिर": "temple:Elephanta Caves",
            # the lists of Study, the eras, lives, space and festivals
            "highest peak": "topic:Highest peaks of India", "national parks": "topic:National parks by state", "maurya": "topic:Mauryas", "ashoka": "topic:Ashoka", "chola": "topic:Cholas", "gandhi": "topic:Mahatma Gandhi", "isro": "topic:India's road to space", "chandrayaan": "topic:India's road to space", "छठ": "topic:A year of festivals",
            "राष्ट्रीय उद्यान": "topic:National parks by state", "मध्य प्रदेश की नदियां": "topic:Rivers of Madhya Pradesh", "सबसे ऊंची चोटी": "topic:Highest peaks of India", "सोनपुर मेला": "region:Sonepur Mela", "हरिहरनाथ": "region:Sonepur Mela",
            "waterfall": "waterfall:Elephant Falls", "delhi": "state:Delhi", "hydrabad": "city:Hyderabad", "taj mahal agra": "tomb:Taj Mahal",
        }
        got = json.loads(subprocess.run(["node", str(SCRIPT.with_name("search_box_cases.mjs")), *first], capture_output=True, text=True, check=True).stdout)
        self.assertEqual({q: (r[0] if r else None, v) for (q, r), v in zip(got.items(), first.values()) if (r[0] if r else None) != v}, {})

    def test_what_the_map_has_no_data_on(self):
        words = ["गेहूं भाव", "खाद", "मंडी", "jute", "peacock", "मोर", "खाना", "मंडी भाव", "उपज", "स्कूल", "school", "crime rate bihar"]
        quiet = ["मोरबी", "मंडीदीप", "mandi", "भावनगर", "karikili bird sanctuary", "chenab", "delhi public school", "सिंचाई", "भूजल"]
        js = "const m=await import(process.argv[1]);const a=process.argv.slice(2);console.log(JSON.stringify(a.map(q=>[!!m.noDataOn(q),m.withoutNoData(q)])))"
        got = json.loads(subprocess.run(["node", "--input-type=module", "-e", js, str(SCRIPT.parents[2] / "web/js/app/topics.js"), *words, *quiet],
                                        capture_output=True, text=True, check=True).stdout)
        self.assertEqual([k for k, _ in got], [True] * len(words) + [False] * len(quiet))
        self.assertEqual(got[words.index("crime rate bihar")][1], "rate bihar")
        self.assertEqual(got[words.index("मंडी भाव")][1], "")


if __name__ == "__main__":
    unittest.main()
