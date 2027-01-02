"""Hindi names of places → names_hi.json (docs/DATA_CONTRACTS.md). The browser loads it in the Hindi interface, or when
somebody types Hindi in the search box.

Names are Wikidata's Hindi labels: a district's by its name and state (district_names.py: old and new names are the same
district), a city's or town's by its GeoNames place, everything else by its Wikidata id. A place without a label is left out.
"""

from __future__ import annotations

import csv
import json
import re
from pathlib import Path

from ..core.geo import MapProjection
from ..core.paths import MANUAL, WEB_DATA
from ..core.store import load_interim, load_interim_payload, write_web
from .district_names import match
from .official_names import DISTRICTS as RENAMED
from .health import norm

REQUIRES = ["_world", "wikidata_hindi_names", "geonames_cities", "osm_nature", "osm_canals_falls", "cities.json", "search.json"]
PRODUCES = ["names_hi.json"]
PARKS = MANUAL / "national_parks" / "list.csv"  # the national parks' names in Hindi, for their outlines

# Districts Wikidata names in another way, or not in Hindi: (name on the map, state) → its Hindi name, written by hand.
BY_HAND = {
    ("Anantapur", "IN-AP"): "अनंतपुर", ("Nagaon", "IN-AS"): "नगांव", ("Central", "IN-DL"): "मध्य दिल्ली", ("East", "IN-DL"): "पूर्वी दिल्ली",
    ("North", "IN-DL"): "उत्तरी दिल्ली", ("North East", "IN-DL"): "उत्तर पूर्वी दिल्ली", ("North West", "IN-DL"): "उत्तर पश्चिमी दिल्ली",
    ("South", "IN-DL"): "दक्षिणी दिल्ली", ("South East", "IN-DL"): "दक्षिण पूर्वी दिल्ली", ("South West", "IN-DL"): "दक्षिण पश्चिमी दिल्ली",
    ("West", "IN-DL"): "पश्चिमी दिल्ली", ("Bhiwani", "IN-HR"): "भिवानी", ("Palwal", "IN-HR"): "पलवल",
    ("Mumbai", "IN-MH"): "मुंबई शहर", ("Hnahthial", "IN-MZ"): "ह्नाथियाल",
    ("Khawzawl", "IN-MZ"): "खॉज़ॉल", ("Saitual", "IN-MZ"): "सैतुअल", ("Mahe", "IN-PY"): "माहे", ("Yanam", "IN-PY"): "यानम",
    ("Ganganagar", "IN-RJ"): "श्रीगंगानगर", ("Jayashankar", "IN-TS"): "जयशंकर भूपालपल्ली", ("Komaram Bheem", "IN-TS"): "कोमरम भीम आसिफ़ाबाद",
    # Wikidata's label is another language's spelling, an older name, or has the word "district" in it.
    ("Sehore", "IN-MP"): "सीहोर", ("Dhar", "IN-MP"): "धार", ("Kamle", "IN-AR"): "कामले", ("Hailakandi", "IN-AS"): "हैलाकांदी", ("Darrang", "IN-AS"): "दरांग",
    ("Dima Hasao", "IN-AS"): "दीमा हसाओ", ("Balrampur", "IN-CG"): "बलरामपुर-रामानुजगंज", ("Kabeerdham", "IN-CG"): "कबीरधाम", ("Amethi", "IN-UP"): "अमेठी",
    ("Pilibhit", "IN-UP"): "पीलीभीत", ("Bathinda", "IN-PB"): "बठिंडा", ("Dhaulpur", "IN-RJ"): "धौलपुर", ("Thanjavur", "IN-TN"): "तंजावुर",
    ("Kancheepuram", "IN-TN"): "कांचीपुरम", ("Chengalputtu", "IN-TN"): "चेंगलपट्टु", ("Wayanad", "IN-KL"): "वायनाड", ("Lohardaga", "IN-JH"): "लोहरदगा",
    ("Raigarh", "IN-CG"): "रायगढ़", ("Dadra & Nagar Haveli", "IN-DH"): "दादरा और नगर हवेली",
}
BY_HAND.update({(name, state): hi for (state, _), (name, hi) in RENAMED.items()})
# Wikidata gives the caves near Vidisha the Hindi name of the caves near Bhubaneswar, and those only half of theirs.
RESERVES = {"r13414729", "r11278141", "r9466981"}  # outlines of a whole tiger reserve, which is more than its national park
PLACES_BY_HAND = {
    "Q4250472": "उदयगिरि गुफाएं, विदिशा",  # https://en.wikipedia.org/wiki/Udayagiri_Caves
    "Q3536413": "उदयगिरि और खंडगिरि गुफाएं",  # https://en.wikipedia.org/wiki/Udayagiri_and_Khandagiri_Caves
    # Names Wikidata has in part ("गंगोत्री" for its temple), misspelt or not at all.
    "Q105226862": "कोलार बांध",
    "Q6427062": "कोलार बांध",
    "Q5101315": "चिंतामन गणेश मंदिर",
    "Q129900205": "गोपाल मंदिर",
    "Q31345903": "गोपाल मंदिर, झाबुआ",
    "Q6374068": "कसबा गणपति मंदिर",
    "Q818612": "गंगोत्री मंदिर",
    "Q222267": "भगवती अम्मन मंदिर, कन्याकुमारी",
    "Q2286867": "ज्वाला जी मंदिर, ज्वालामुखी",
    "Q3630554": "तुंगनाथ",
    "Q455167": "अमरनाथ मंदिर",
    "Q3380656": "रामप्पा मंदिर",
    "Q2502406": "विरुपाक्ष मंदिर",
    "Q4955510": "ब्रह्मा मंदिर, पुष्कर",
    "Q1801200": "लक्ष्मण मंदिर",
    "Q3517561": "होयसलेश्वर मंदिर",
    "Q3595240": "महालक्ष्मी मंदिर",
    "Q6774201": "मार्तंड सूर्य मंदिर",
    "Q14565670": "रामनाथस्वामी मंदिर, रामेश्वरम",
    "Q1268294": "द्वारकाधीश मंदिर",
    "Q2723631": "शनि शिंगणापुर",
    "Q9375937": "तिरुमला वेंकटेश्वर मंदिर",
    "Q535970": "कालीघाट काली मंदिर",
    "Q611371": "वैष्णो देवी मंदिर",
    "Q2721992": "महाकालेश्वर ज्योतिर्लिंग",
    "Q2767976": "मल्लिकार्जुन मंदिर, श्रीशैलम",
    "Q5101323": "चिंतामणि मंदिर, थेऊर",
    "Q15646113": "काल भैरव मंदिर",
    "Q30593549": "सीहोर रेलवे स्टेशन",
    "Q6164506": "जटाशंकर",  # the one at Pachmarhi; the Hindi label is that of Jatashankar Dham in Chhatarpur
    "1259602": "पिपरिया",
    # Kanchenjunga is spelt as its national park is; the search box knows Wikidata's कंचनजंघा too (web/js/app/aliases.js). Dams, peaks, passes
    # and falls with written facts that have no Hindi label.
    "Q1940209": "हीराकुंड बांध", "Q7227766": "पौंग बांध", "Q5092629": "चेरुतोनी बांध", "Q7641875": "सूपा बांध", "Q26797712": "श्रीराम सागर बांध",
    "Q4900535": "भद्रा बांध", "Q16136767": "कुलमावु बांध", "Q56234945": "कक्की बांध", "Q5987627": "इडमलयार बांध", "Q7828341": "तोतलाडोह बांध",
    "Q6078930": "इसापुर बांध", "Q107802607": "काबिनी बांध", "Q97276962": "पानम बांध", "Q7290656": "राणा प्रताप सागर बांध",
    "Q1872594": "सुबनसिरी लोअर बांध", "Q7898997": "ऊपरी वर्धा बांध", "Q4901532": "भवानीसागर बांध", "Q109974875": "चांडिल बांध",
    "Q7130315": "पंचेत बांध", "Q7700920": "तेनुघाट बांध", "Q22952129": "इंद्रावती बांध", "Q7524285": "सिंगूर बांध", "Q5678703": "हसदेव बांगो बांध",
    "Q3531035": "मट्टुपेट्टी बांध", "Q13119860": "माजलगांव बांध", "Q6965574": "नारायणपुर बांध", "Q16347133": "हारंगी बांध",
    "Q6094688": "इटियाडोह बांध", "Q8051454": "येलदरी बांध", "Q6425230": "कोडसल्ली बांध", "Q7508153": "सिद्धेश्वर बांध", "Q61372493": "आनतोड बांध",
    "Q5521182": "गंगरेल बांध", "Q82019": "कंचनजंगा", "Q8068919": "ज़ेमू गैप पीक", "Q7514300": "सिल्बरज़ाकेन", "Q1148854": "के12",
    "Q19843294": "श्री कैलाश", "Q846263": "शिवलिंग", "Q3695181": "मुल्लयनगिरि", "Q24935574": "अर्मा कोंडा", "Q136480899": "मिग ला",
    "Q86664879": "उमलिंग ला", "Q866573": "मार्सिमिक ला", "Q15193974": "ऑडेन्स कॉल", "Q3306248": "डोंगखा ला", "Q278581": "बोरासू दर्रा",
    "Q16901102": "ताम्हिनी घाट", "Q7194763": "पिन पार्वती दर्रा", "Q1307768": "लिंक सर", "Q6444117": "कुन", "Q1061929": "चांगबंग",
    "n9310868898": "घाघरी झरना", "n5879022826": "कैथरीन झरना", "n5356356021": "आड्यनपारा झरना", "n7436711305": "बाणासुर मीनमुट्टी झरना",
    "n2013145764": "चर्पा झरना", "n7569733916": "एझरकुंड झरना", "n8226747760": "कडवुपुझा",
    # Tiger reserves and national parks, by their OpenStreetMap id.
    "w683363598": "नागार्जुनसागर-श्रीशैलम बाघ अभयारण्य", "r9466981": "सुंदरबन बाघ अभयारण्य", "w71890925": "सिमलीपाल-हदगढ़ बाघ अभयारण्य",
    "w669642430": "उदंती-सीतानदी बाघ अभयारण्य", "r9471841": "मानस बाघ अभयारण्य", "r9474607": "दुधवा बाघ अभयारण्य",
    "r21376802": "धौलपुर-करौली बाघ अभयारण्य", "w682980216": "कॉर्बेट बाघ अभयारण्य", "r9472154": "नवेगांव-नागझिरा बाघ अभयारण्य",
    "r2640060": "वाल्मीकि बाघ अभयारण्य", "w670975581": "कवल बाघ अभयारण्य", "w669356833": "पचमढ़ी वन्यजीव अभयारण्य",
    "r9312342": "संजय-दुबरी बाघ अभयारण्य", "r9477458": "मुकुंदरा बाघ अभयारण्य", "r9473198": "बोर बाघ अभयारण्य",
    "r9482054": "कुद्रेमुख राष्ट्रीय उद्यान", "r8777786": "गोविंद पशु विहार राष्ट्रीय उद्यान", "r21656435": "चांदोली राष्ट्रीय उद्यान",
    "r19877145": "सिखना ज्वहलाओ राष्ट्रीय उद्यान", "w666695328": "इंदरकिला राष्ट्रीय उद्यान", "r13836969": "देवा वटाला राष्ट्रीय उद्यान",
    "w278769809": "राजीव गांधी राष्ट्रीय उद्यान",
    # Airports, by their code.
    "GOX": "मनोहर अंतरराष्ट्रीय हवाई अड्डा", "SXR": "श्रीनगर अंतरराष्ट्रीय हवाई अड्डा", "IXC": "शहीद भगत सिंह अंतरराष्ट्रीय हवाई अड्डा",
    "VNS": "लाल बहादुर शास्त्री अंतरराष्ट्रीय हवाई अड्डा", "PAT": "जय प्रकाश नारायण हवाई अड्डा",
    "IDR": "देवी अहिल्याबाई होल्कर अंतरराष्ट्रीय हवाई अड्डा", "CCJ": "कालीकट अंतरराष्ट्रीय हवाई अड्डा",
    "ATQ": "श्री गुरु राम दास जी अंतरराष्ट्रीय हवाई अड्डा", "CJB": "कोयंबटूर अंतरराष्ट्रीय हवाई अड्डा", "IXB": "बागडोगरा हवाई अड्डा",
    "VTZ": "अल्लूरी सीताराम राजू अंतरराष्ट्रीय हवाई अड्डा", "NAG": "डॉ. बाबासाहेब आंबेडकर अंतरराष्ट्रीय हवाई अड्डा",
    "RPR": "स्वामी विवेकानंद हवाई अड्डा", "IXR": "बिरसा मुंडा हवाई अड्डा", "IXE": "मंगलुरु अंतरराष्ट्रीय हवाई अड्डा",
    "TRZ": "तिरुचिरापल्ली अंतरराष्ट्रीय हवाई अड्डा", "DED": "जॉली ग्रांट हवाई अड्डा, देहरादून", "STV": "सूरत अंतरराष्ट्रीय हवाई अड्डा",
    "IXZ": "वीर सावरकर अंतरराष्ट्रीय हवाई अड्डा", "UDR": "महाराणा प्रताप हवाई अड्डा", "IXJ": "जम्मू हवाई अड्डा",
    "BHO": "राजा भोज अंतरराष्ट्रीय हवाई अड्डा", "IXA": "महाराजा बीर बिक्रम हवाई अड्डा, अगरतला", "IMF": "बीर टिकेंद्रजीत अंतरराष्ट्रीय हवाई अड्डा",
    "IXM": "मदुरै हवाई अड्डा", "VGA": "विजयवाड़ा अंतरराष्ट्रीय हवाई अड्डा", "CNN": "कन्नूर अंतरराष्ट्रीय हवाई अड्डा",
    "BDQ": "वडोदरा अंतरराष्ट्रीय हवाई अड्डा", "IXL": "कुशोक बकुला रिम्पोछे हवाई अड्डा, लेह", "AYJ": "महर्षि वाल्मीकि अंतरराष्ट्रीय हवाई अड्डा",
    "HSR": "राजकोट अंतरराष्ट्रीय हवाई अड्डा", "IXD": "प्रयागराज हवाई अड्डा", "JDH": "जोधपुर हवाई अड्डा", "TIR": "तिरुपति अंतरराष्ट्रीय हवाई अड्डा",
    "GOP": "गोरखपुर हवाई अड्डा", "DIB": "डिब्रूगढ़ हवाई अड्डा", "SAG": "शिरडी अंतरराष्ट्रीय हवाई अड्डा", "IXU": "औरंगाबाद हवाई अड्डा",
    "DBR": "दरभंगा हवाई अड्डा", "RDP": "काज़ी नज़रुल इस्लाम हवाई अड्डा", "AJL": "लेंगपुई हवाई अड्डा", "RJA": "राजमुंदरी हवाई अड्डा",
    "IXS": "सिलचर हवाई अड्डा", "JLR": "जबलपुर हवाई अड्डा", "HBX": "हुब्बल्ली हवाई अड्डा", "ISK": "नासिक अंतरराष्ट्रीय हवाई अड्डा",
    "IXG": "बेलगावी हवाई अड्डा", "DMU": "दीमापुर हवाई अड्डा", "GWL": "ग्वालियर हवाई अड्डा", "GAY": "गया हवाई अड्डा", "KNU": "कानपुर हवाई अड्डा",
    "JRG": "झारसुगुड़ा हवाई अड्डा", "DGH": "देवघर हवाई अड्डा", "TCR": "तूतीकोरिन हवाई अड्डा", "DHM": "कांगड़ा हवाई अड्डा", "BHJ": "भुज हवाई अड्डा",
    "HGI": "डोनी पोलो हवाई अड्डा, ईटानगर", "JGA": "जामनगर हवाई अड्डा", "AGR": "आगरा हवाई अड्डा", "KLH": "कोल्हापुर हवाई अड्डा",
    "VAJJ": "जुहू हवाई अड्डा", "JRH": "जोरहाट हवाई अड्डा", "NDC": "नांदेड़ हवाई अड्डा", "SXV": "सेलम हवाई अड्डा", "BEK": "बरेली हवाई अड्डा",
    "JSA": "जैसलमेर हवाई अड्डा", "SHL": "शिलांग हवाई अड्डा", "RQY": "राष्ट्रकवि कुवेम्पु हवाई अड्डा, शिवमोगा", "DIU": "दीव हवाई अड्डा",
    "PGH": "पंतनगर हवाई अड्डा",
    # Lakes, by their id in waters.json.
    "15304": "टिहरी जलाशय", "15510": "लोकटक झील", "1498": "तवा जलाशय", "177895": "तवा जलाशय", "1500": "सरदार सरोवर", "-38562": "वेंबनाड झील", "-8492954": "वेंबनाड झील",
    # Well-known places that Wikidata has no Hindi label for: their own name, written in Hindi.
    "Q26809085": "सुकवां-ढुकवां बांध", "Q6433784": "कोटा बैराज", "Q7292982": "रानी महल, झांसी", "Q97100874": "रानी महल", "Q97946013": "रानी महल",
    "10400291": "रोसड़ा", "Q23808412": "खुदनेश्वर स्थान, मोरवा", "Q130751207": "कोडयार-1 बांध", "Q130751204": "पिल्लूर बांध",
    "Q130751206": "ऊपरी अलियार बांध", "Q130751198": "ऊपरी भवानी बांध", "Q7037490": "निलवंडे बांध", "Q7292620": "रंगानदी बांध",
    "Q7966994": "वान बांध, अकोला", "Q130600384": "चक्रा बांध", "Q7227882": "पोनमुडी बांध", "Q5986057": "इचाड़ी बांध", "Q61372507": "पंबा बांध",
    "Q7530696": "सिरुवानी बांध", "Q7461442": "शहानूर बांध", "Q7021500": "नेय्यार बांध", "Q124757979": "पायकारा बांध", "Q5102364": "चित्री बांध",
    "Q48728488": "सेर्वालार बांध", "Q4740201": "अमरावती बांध", "Q4761692": "अनेर बांध", "Q13111293": "कुंडला बांध", "Q33267449": "पेचिपारै बांध",
    "Q11024729": "धरोई बांध", "Q31367984": "मणिमुथार बांध", "Q7261329": "पूर्णा बांध", "Q7426132": "सातनूर बांध", "Q5071317": "चंद्रभागा बांध",
    "Q124747111": "अलियार बांध", "Q13111065": "कल्लारकुट्टी बांध", "Q7229110": "पोपटखेड़ बांध", "Q15232178": "कद्रा बांध", "Q4682459": "आढ़ला बांध",
    "Q6786153": "माताटीला बांध", "Q7289490": "रामगंगा बांध (कालागढ़)", "1506": "चिल्का झील", "-2810519": "इंदिरा सागर", "-1624070": "पुलिकट झील",
    "1524": "श्रीशैलम जलाशय", "1484": "गांधी सागर", "1502": "हीराकुंड जलाशय", "1487": "गोविंद बल्लभ पंत सागर", "1488": "बाणसागर जलाशय",
    "1504": "उकाई जलाशय", "1526": "तुंगभद्रा जलाशय", "1509": "श्रीराम सागर", "1503": "रेंगाली जलाशय", "1400": "पैंगोंग त्सो",
    "1507": "नाथ सागर जलाशय", "-22825270": "सांभर झील", "1513": "उजनी जलाशय", "1519": "नागार्जुन सागर", "1423": "महाराणा प्रताप सागर",
    "14989": "वुलर झील", "1521": "अलमट्टी जलाशय", "1408": "मंगला जलाशय", "1481": "राणा प्रताप सागर", "15194": "गोबिंद सागर", "1373": "अक्साई चिन झील",
    "1496": "बरगी जलाशय", "1413": "त्सो मोरीरी", "1534": "लिंगनमक्की जलाशय", "-8974910": "कडाणा जलाशय", "1542": "स्टेनली जलाशय",
    "-1583399": "नल सरोवर", "1511": "निज़ाम सागर", "1512": "बालीमेला जलाशय", "1508": "इंद्रावती जलाशय", "1515": "सिंगूर झील",
    "1497": "हसदेव बांगो जलाशय", "15761": "भद्रा जलाशय", "15715": "बसव सागर", "15736": "सूपा जलाशय", "15692": "कोयना जलाशय",
    "Q733577": "सैन थोम बेसिलिका", "Q542756": "हाजी अली दरगाह", "Q2942482": "से कैथेड्रल", "Q2942478": "सांता क्रूज़ बेसिलिका",
    "Q2032778": "सीदी सैयद मस्जिद", "Q2983384": "हज़रत निज़ामुद्दीन दरगाह", "Q2031965": "जामिया मस्जिद", "Q3043543": "लेह महल",
    "Q1267941": "मट्टनचेरी महल", "Q1436463": "सेंट फ़िलोमेना कैथेड्रल", "Q4812686": "अटाला मस्जिद, जौनपुर", "Q4879428": "बेडसे गुफाएं",
    "Q3814353": "बीदर क़िला", "Q2090440": "शांति स्तूप", "Q2669049": "सीदी बशीर मस्जिद", "Q2758009": "जामा मस्जिद, अहमदाबाद",
    "Q4179295": "मोती मस्जिद", "Q1061529": "चामुंडेश्वरी मंदिर", "Q3380670": "चौमहल्ला महल", "Q6362859": "कांगड़ा क़िला, हिमाचल प्रदेश",
    "Q6732703": "महाबत मक़बरा", "Q6912006": "मयूरेश्वर मंदिर, मोरगांव", "Q2292183": "नामग्याल मठ", "Q4362303": "संभाजीनगर गुफाएं",
    "Q7461608": "शाही पुल, जौनपुर", "Q867066": "थिकसे मठ", "Q2705908": "अलची मठ", "Q5686078": "हयात बख़्शी मस्जिद", "Q6214734": "जोगेश्वरी गुफाएं",
    "Q6353337": "कालका मंदिर", "Q3595830": "मालिक दीनार मस्जिद", "Q19894140": "मूरिश मस्जिद, कपूरथला", "Q12069185": "सीरी क़िला",
    "Q3485360": "शिशुपालगढ़", "Q4704598": "सेंट जोसेफ़ कैथेड्रल", "Q16900897": "सुनहरी मस्जिद", "Q2088516": "दिस्कित मठ",
    "Q6123161": "जहांगीर महल, ओरछा", "Q6480027": "लाल बंगला", "Q24882966": "मदीना मस्जिद, शिलांग", "Q24931006": "रुक्मिणी देवी मंदिर",
    "Q3535254": "थाउज़ेंड लाइट्स मस्जिद", "Q7825964": "तोरणा क़िला", "Q7935940": "विशालाक्षी मंदिर", "Q7962402": "वालकेश्वर मंदिर",
    "Q17560898": "आली मस्जिद", "Q13110298": "अलुवा महादेव मंदिर", "Q11914956": "बड़ा गुंबद", "1265973": "कोटकपूरा", "11184435": "श्रीरामपुर",
    "1268775": "झुमरी तिलैया", "1271949": "फ़रीदकोट", "1260390": "परलाखेमुंडी", "1270417": "हांसी", "10209444": "सारणी", "7302847": "पालवंचा",
    "9408449": "श्रीकालहस्ती", "1266966": "खड़कवासला", "11184442": "सावरकुंडला", "10400284": "बेनीपुर", "8223970": "विरुधाचलम", "7279597": "बड़बिल",
    "6990539": "बीना", "1274496": "चौमूं", "1271558": "गढ़चिरौली", "1263859": "मंडी डबवाली", "1253251": "वेंकटगिरि", "9072827": "तोडुपुझा",
    "8741053": "राजगांगपुर", "11184474": "रामपुरा फूल", "1261910": "नंजनगुड", "8741024": "सुनाबेड़ा", "n838576797": "होगेनक्कल जलप्रपात",
    "Q14772349": "मेट्टूर बांध", "Q3444765": "अलमट्टी बांध", "Q3536409": "लिंगनमक्की बांध",
    "Q31859022": "कृष्णराज सागर बांध",
    "15555": "कोलार बांध जलाशय", "178014": "कोलार बांध जलाशय", "176835": "रामगढ़ ताल",
    "n2362286107": "गिरा जलप्रपात",
}
# Rivers without a Hindi label: https://www.gktoday.in/hindi/तवा-नदी/ (Denwa), https://studyhub.net.in/mp-gk/study-of-the-drainage-system-of-narmada-river-in-madhya-pradesh/
# (Dudhi), https://www.indianemployees.com/news/details/मुख्यमंत्री-श्री-चौहान-ने-मोरण्ड-गंजाल-सिंचाई-परियोजना-को-दी-स्वीकृति (Morand, Ganjal), https://hi.wikipedia.org/wiki/कोसी_नदी
RIVERS_BY_HAND = {
    "Sharavati": "शरावती", "Idamalayar": "इडमलयार", "Cheruthony": "चेरुतोनी", "Kakki": "कक्की", "Pykara": "पायकारा", "Machkund": "मचकुंड",
    "Kolab": "कोलाब",
    "Gandak": "गंडक", "Kaveri": "कावेरी", "Manjira": "मांजरा", "Tapi": "तापी", "Tapti": "ताप्ती", "Penganga": "पैनगंगा", "Ramganga": "रामगंगा",
    "Rapti": "राप्ती", "Yarlung Tsangpo": "यारलुंग त्सांगपो", "Kunwari": "क्वारी", "Ghaggar": "घग्गर", "Bagmati": "बागमती", "Purna": "पूर्णा",
    "Sengur": "सेंगुर", "Rind": "रिंद", "Sina": "सीना", "Ghataprabha": "घटप्रभा", "Vedavati": "वेदवती", "Watrak": "वात्रक", "Gopat": "गोपद",
    "Disang": "दिसांग", "Kundu": "कुंदू", "Dudhana": "दुधना", "Meshwa": "मेश्वो", "Gundlakamma": "गुंडलकम्मा", "Bharathapuzha": "भारतपुझा",
    "Nagavali": "नागावली", "Adan": "अडाण", "Chandrabhaga": "चंद्रभागा", "Chitravati": "चित्रावती", "Shaksgam": "शक्सगाम", "Pandu": "पांडु",
    "Maneru": "मानेरु", "Tavi": "तवी", "Dwarakeshwar": "द्वारकेश्वर", "Sonar": "सोनार", "Ong": "ओंग", "Suru": "सुरू", "Koel": "कोयल",
    "Spiti": "स्पीति", "Baghain": "बागैन", "Jam": "जाम", "Arpa": "अरपा", "Salandi": "सालंदी", "Anas": "अनास", "Manipur": "मणिपुर",
    "Bearma": "ब्यारमा", "Karwan": "करवन", "Manar": "मन्याड", "Burhner": "बुढ़नेर", "Panzara": "पांझरा", "Baniar": "बंजर", "Umiam": "उमियम",
    "Chhoti Kali Sindh": "छोटी काली सिंध", "Warna": "वारणा", "Kollidam": "कोल्लिडम", "Nayar": "नयार", "Thoubal": "थौबल", "Achenkovil": "अचनकोविल",
    "Kothari": "कोठारी", "Lakshmanatirtha": "लक्ष्मणतीर्थ", "Bandia": "बांडिया", "Kharun": "खारुन", "Amaravathi": "अमरावती", "Doyang": "दोयांग",
    "Mindhola": "मिंढोला", "Morel": "मोरेल", "Narangi": "नारंगी", "Atrai": "आत्रेयी", "Morhar": "मोरहर", "Suk Tel": "सुकतेल", "Asan": "आसन",
    "Manu": "मनु", "Chandra": "चंद्रा", "Kayadhu": "कयाधु", "Terna": "तेरणा", "Jamuna": "जमुना", "Mashi": "माशी", "Dehing": "दिहिंग", "Dikhu": "दिखू",
    "Ken": "केन", "Sindh": "सिंध", "Sip": "सीप", "Ajnal": "अजनाल", "Ambar": "अंबर", "Aami": "आमी", "Rohini": "रोहिणी",
    "East Bahgul": "पूर्वी बहगुल",
    "Panchane": "पंचाने",
    "Tyao": "त्याओ",
    "Tuivai": "तुइवाई",
    "Tizu": "तिज़ू",
    "Diyung": "दियुंग",
    "Suheli": "सुहेली",
    "Tuichawng": "तुइचौंग",
    "Tuichang": "तुइचांग",
    "Sagileru": "सगिलेरु",
    "Goi": "गोई",
    "Pedda Vagu": "पेद्दा वागु",
    "Handri": "हांद्री",
    "Parvan": "परवन",
    "Hiranyakeshi": "हिरण्यकेशी",
    "Karo": "कारो",
    "Hanle": "हनले",
    "Harohar": "हरोहर",
    "Katepurna": "काटेपूर्णा",
    "Maski": "मस्की",
    "Panam": "पानम",
    "Shivna": "शिवना",
    "Sher": "शेर",
    "Som": "सोम",
    "Kim": "किम",
    "Mullamari": "मुल्लामारी",
    "Bewas": "बेवस",
    "Fulahar": "फुलहर",
    "Paisuni": "पैसुनी",
    "Suvarnamukhi": "सुवर्णमुखी",
    "Denwa": "देनवा", "Dudhi": "दूधी", "Morand": "मोरंड", "Ganjal": "गंजाल", "Koshi": "कोसी", "Kosi": "कोसी"}
CITY_KM = 15.0  # a GeoNames place of the city's name this near it is the city
# Known names: `check` fails when one is lost or wrong. (list, key: a district and its state, else the id or the name)
KNOWN = [("districts", ("Vidisha", "IN-MP"), "विदिशा"), ("rivers", "Betwa", "बेतवा"), ("places", "Q9141", "ताजमहल")]


# Spellings that Wikidata's labels have wrong, and the right ones.
SLIPS = [("उद्दान", "उद्यान"), ("अभ्यारण्य", "अभयारण्य"), ("अभ्यारण", "अभयारण्य"), ("बहूद्देशीय", "बहुउद्देशीय"), ("राष्ट्रिय", "राष्ट्रीय"), ("बाँध", "बांध"),
         ("बांधवगढ ", "बांधवगढ़ ")]


def tidy(label: str) -> str:
    """A label without the known slips, and without a word or a name said twice: "झांसी, झांसी"."""
    for wrong, right in SLIPS:
        label = label.replace(wrong, right)
    label = re.sub(r"^(.+), \1$", r"\1", label.strip())
    return re.sub(r"(जलाशय|बांध|मंदिर|झील|नदी|उद्यान|किला) \1(?=\s|$)", r"\1", label)


def of_the_place(label: str) -> str:
    """Wikidata's item of a town is now and then that of its district: "विजयपुर जिला" is the town of विजयपुर."""
    return tidy(re.sub(r"\s+(?:जिला|ज़िला)$", "", label))


def district_labels(rows: list[dict], counties: list[dict]) -> list[str | None]:
    """Per district of world.json: its Hindi name, or None. Two items of one name (an old district and a new one) are the
    same name; when their Hindi differs the first is kept."""
    first: dict[tuple, dict] = {}
    for r in rows:
        first.setdefault((r["state"], norm(r["name"]) + "".join(re.findall(r"\d", r["name"]))), r)
    found = match(list(first.values()), [{"code": c["code"], "name": c["name"], "state_code": c["state"]} for c in counties], {})
    return [BY_HAND.get((c["name"], c["state"])) or (recs[0]["hi"] if recs and how == "district" else None)
            for c, (recs, how) in ((c, found[c["code"]]) for c in counties)]


def city_labels(cities: list[dict], geo: list[dict], places: dict[str, str], proj) -> dict[str, str]:
    by_name: dict[str, list] = {}
    for p in geo:
        if str(p["id"]) in places:
            for n in {p["name"], p["ascii"], *p["alt"]}:
                by_name.setdefault(norm(n), []).append((p, proj(p["lon"], p["lat"])))
    out = {}
    for c in cities:
        near = [p for p, (x, y) in by_name.get(norm(c["name"]), []) if (x - c["x"]) ** 2 + (y - c["y"]) ** 2 <= CITY_KM ** 2]
        if near:
            out[c["id"]] = of_the_place(places[str(max(near, key=lambda p: p["population"])["id"])])
    return out


def park_names() -> dict[str, str]:
    with PARKS.open(encoding="utf-8", newline="") as f:
        return {r["map_id"]: r["hi"] for r in csv.DictReader(f) if r["map_id"] and r["map_id"] not in RESERVES}


def build() -> None:
    payload = load_interim_payload("wikidata_hindi_names")
    data, world = payload["data"], load_interim("_world")
    counties = json.loads((WEB_DATA / "world.json").read_text())["counties"]
    cities = json.loads((WEB_DATA / "cities.json").read_text())
    search = json.loads((WEB_DATA / "search.json").read_text())
    places = data["places"]
    nature, falls = load_interim("osm_nature"), load_interim("osm_canals_falls")["falls"]
    wikidata = {r["id"]: r["wikidata"] for rows in (*(v for v in nature.values() if isinstance(v, list)), falls)
                for r in rows if isinstance(r, dict) and r.get("wikidata")}
    col = {c: k for k, c in enumerate(search["columns"])}
    ids, rivers, by_hand = {}, {}, {**park_names(), **PLACES_BY_HAND}
    for r in search["rows"]:
        i, name = r[col["id"]], r[col["name"]]
        if r[col["kind"]] in ("river", "canal") and (name in data["rivers"] or name in RIVERS_BY_HAND):
            rivers[name] = tidy(RIVERS_BY_HAND.get(name) or data["rivers"][name])
        elif i is not None and not r[col["kind"]].startswith("r:"):
            hi = by_hand.get(str(i)) or places.get(str(i)) or places.get(wikidata.get(i))
            if hi:
                ids[str(i)] = of_the_place(hi)
    out = {"version": 1, "vintage": payload["vintage"], "sources": ["wikidata_hindi_names"], "districts": district_labels(data["districts"], counties),
           "cities": city_labels(cities, load_interim("geonames_cities")["places"], places, MapProjection(**world["projection"])),
           "rivers": dict(sorted(rivers.items())), "places": dict(sorted(ids.items()))}
    print(f"    {sum(1 for d in out['districts'] if d)} of {len(counties)} districts, {len(out['cities'])} of {len(cities)} cities, "
          f"{len(rivers)} rivers, {len(ids)} other places")
    write_web("names_hi.json", out, ascii=False)


def check(web_dir) -> list[tuple[str, str]]:
    path = Path(web_dir) / "names_hi.json"
    if not path.exists():
        return [("NOTE", "names_hi.json missing; Hindi names not checked")]
    doc = json.loads(path.read_text(encoding="utf-8"))
    counties = json.loads((Path(web_dir) / "world.json").read_text())["counties"]
    labels = [*(d for d in doc["districts"] if d), *(v for k in ("cities", "rivers", "places") for v in doc[k].values())]
    bad = [v for v in labels if not re.search(r"[\u0900-\u097F]", v) or re.search(r"[A-Za-z]", v)]
    out = [("FAIL", f"names_hi.json: {len(bad)} names not in Hindi ({bad[:3]})") if bad or len(doc["districts"]) != len(counties)
           else ("PASS", f"names_hi.json: {len(labels)} Hindi names well formed")]
    at = {(c["name"], c["state"]): k for k, c in enumerate(counties)}
    wrong = [hi for kind, key, hi in KNOWN if len(labels) > 1000  # the whole map, not the tests' small one
             and (doc["districts"][at[key]] if kind == "districts" and key in at else doc[kind].get(key) if kind != "districts" else hi) != hi]
    out.append(("FAIL", f"names_hi.json: known names lost: {wrong}") if wrong else ("PASS", "names_hi.json: the known names are right"))
    return out
