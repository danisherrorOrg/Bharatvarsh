"""Words of the plain pages (pipeline/pages) in English and Hindi. What the app says in Hindi is read from its own word lists, so that a crop,
a language or a source has one Hindi name on the site; only what the app does not have is written here."""

from __future__ import annotations

import re
from functools import lru_cache

from ..core.paths import WEB

PAIR = re.compile(r'(?:"((?:[^"\\]|\\.)*)"|\b([A-Za-z_]\w*))\s*:\s*"((?:[^"\\]|\\.)*)"')
FIRST = ("names.hi.js", "ui.hi.js")

# Languages and mother tongues of the census which the app shows in English, by their sound. "A/B" are the census's two names of one.
LANGUAGES = {
    "Anal": "अनाल", "Angami": "अंगामी", "Ao": "आओ", "Arabic": "अरबी", "Balti": "बाल्टी", "Bauti": "बउटी", "Bishnupuriya": "बिष्णुप्रिया", "Chakma": "चकमा",
    "Chakru/Chokri": "चाखेसांग चोकरी", "Chang": "चांग", "Chungli": "चुंगली", "Dimasa": "दिमासा", "English": "अंग्रेज़ी", "Halam": "हलाम", "Hmar": "हमार", "Jatapu": "जातापु",
    "Kabui": "काबुई", "Karbi/Mikir": "कार्बी", "Khezha": "खेझा", "Khiemnungan": "खियामनिउंगन", "Kisan": "किसान", "Koch": "कोच", "Kodava": "कोडवा", "Kokbarak": "कोकबोरोक",
    "Konyak": "कोन्याक", "Kuki": "कुकी", "Lahnda": "लहंदा", "Lakher": "लाखेर", "Liangmei": "लियांगमेई", "Limbu": "लिंबू", "Lotha": "लोथा", "Mao": "माओ", "Mara": "मारा",
    "Maring": "मरिंग", "Mising": "मिसिंग", "Mogh": "मोग", "Monpa": "मोनपा", "Nicobarese": "निकोबारी", "Nissi/Dafla": "न्यीशी", "Nocte": "नोक्ते", "Other Angami": "अन्य अंगामी",
    "Other Mishmi": "अन्य मिश्मी", "Paite": "पाइते", "Paola": "पाओला", "Pashto": "पश्तो", "Pawi": "पावी", "Phom": "फोम", "Pnar/Synteng": "प्नार", "Pochury": "पोचुरी",
    "Purkhi": "पुरिग", "Rabha": "राभा", "Rai": "राई", "Rengma": "रेंगमा", "Rongmei": "रोंगमेई", "Sangtam": "संगतम", "Savara": "सावरा", "Sema": "सेमा", "Shina": "शीना",
    "Tagin": "तागिन", "Talgalo": "तलगालो", "Tangkhul": "तांगखुल", "Tangsa": "तांगसा", "Thado": "थाडो", "Wancho": "वांचो", "Yimchungre": "यिमचुंगर", "Zeliang": "ज़ेलियांग", "Zemi": "ज़ेमी",
}

# Well-known other names and spellings, by the name on the map. Part of those the search box knows (web/js/app/aliases.js).
ALSO = {
    "Mumbai": "Bombay", "Kolkata": "Calcutta", "Chennai": "Madras", "Bengaluru": "Bangalore", "Bengaluru Urban": "Bangalore Urban", "Bengaluru Rural": "Bangalore Rural",
    "Bengaluru South": "Ramanagara", "Gurugram": "Gurgaon", "Nuh": "Mewat", "Sribhumi": "Karimganj", "Keralam": "Kerala", "Prayagraj": "Allahabad", "Varanasi": "Banaras, Kashi",
    "Vadodara": "Baroda", "Pune": "Poona", "Kochi": "Cochin", "Thiruvananthapuram": "Trivandrum", "Kozhikode": "Calicut", "Kollam": "Quilon", "Alappuzha": "Alleppey",
    "Thrissur": "Trichur", "Palakkad": "Palghat", "Kannur": "Cannanore", "Mysuru": "Mysore", "Mangaluru": "Mangalore", "Belagavi": "Belgaum", "Ballari": "Bellary",
    "Kalaburagi": "Gulbarga", "Shivamogga": "Shimoga", "Tumakuru": "Tumkur", "Hosapete": "Hospet", "Hubballi-Dharwad": "Hubli-Dharwad", "Kodagu": "Coorg",
    "Udhagamandalam": "Ooty, Ootacamund", "Tiruchirappalli": "Trichy", "Thoothukkudi": "Tuticorin", "Thanjavur": "Tanjore", "Kanniyakumari": "Kanyakumari",
    "Puducherry": "Pondicherry", "Visakhapatnam": "Vizag", "Rajamahendravaram": "Rajahmundry", "Kadapa": "Cuddapah", "Odisha": "Orissa", "Uttarakhand": "Uttaranchal",
    "Brahmapur": "Berhampur", "Baharampur": "Berhampore", "Baleshwar": "Balasore", "Kendujhar": "Keonjhar", "Khordha": "Khurda", "Chhatrapati Sambhajinagar": "Aurangabad",
    "Dharashiv": "Osmanabad", "Ahilyanagar": "Ahmednagar", "Ahmadabad": "Ahmedabad", "Nashik": "Nasik", "Bid": "Beed", "Kachchh": "Kutch", "Morvi": "Morbi", "Dohad": "Dahod",
    "Mahesana": "Mehsana", "Vijayapura": "Bijapur", "Narmadapuram": "Hoshangabad", "Ayodhya": "Faizabad", "Samli": "Shamli", "Bhadohi": "Sant Ravidas Nagar",
    "Pt. Deen Dayal Upadhyaya Nagar": "Mughalsarai", "Hardwar": "Haridwar", "Garhwal": "Pauri Garhwal", "Sahibzada Ajit Singh Nagar": "Mohali", "Rupnagar": "Ropar",
    "Shahid Bhagat Singh Nagar": "Nawanshahr", "Badgam": "Budgam", "Baramula": "Baramulla", "Punch": "Poonch", "Haora": "Howrah", "Hugli": "Hooghly", "Koch Bihar": "Cooch Behar",
    "Darjiling": "Darjeeling", "Maldah": "Malda", "Puruliya": "Purulia", "Purba Champaran": "East Champaran", "Pashchim Champaran": "West Champaran",
    "Purbi Singhbhum": "East Singhbhum", "Pashchimi Singhbhum": "West Singhbhum", "Panaji": "Panjim", "Shupiyan": "Shopian", "Bandipore": "Bandipora", "Anugul": "Angul",
    "Balangir": "Bolangir", "Kheri": "Lakhimpur Kheri", "Chikkamagaluru": "Chikmagalur", "Robertson Pet": "Kolar Gold Fields (KGF)",
}


@lru_cache(maxsize=1)
def app_words() -> dict[str, str]:
    """English → Hindi, from the app's word lists; the names and the interface before the long texts."""
    out: dict[str, str] = {}
    for file in sorted((WEB / "js" / "i18n").glob("*.hi.js"), key=lambda f: (f.name not in FIRST, f.name)):
        for quoted, bare, hi in PAIR.findall(file.read_text(encoding="utf-8")):
            out.setdefault((quoted or bare).replace('\\"', '"'), hi.replace('\\"', '"'))
    return out


OWN = {**LANGUAGES, "Pakistan-occupied Kashmir": "पाकिस्तान अधिकृत कश्मीर", "Gilgit-Baltistan": "गिलगित-बाल्टिस्तान"}


def hindi(text: str) -> str | None:
    return OWN.get(text) or app_words().get(text)


def shares(text: str, lang: str) -> str:
    """ "Malayalam 82%; Tamil 17%" as a list with commas, in the language of the page."""
    parts = []
    for part in text.split("; "):
        name, share = re.fullmatch(r"(.+?)((?: (?:<1|\d+)%)?)", part).groups()
        parts.append(((hindi(name) or name) if lang == "hi" else name) + share)
    return ", ".join(parts)
