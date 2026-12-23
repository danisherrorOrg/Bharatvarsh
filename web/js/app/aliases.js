// Other names people type: former official names, and common spellings. Key: the name on the map (city, district or
// state; "name, state" for a district whose name two states share); value: what else finds it. Renamed cities whose Census name differs are found by that name too (`full`).
const ALIASES = {
  Mumbai: "Bombay", Kolkata: "Calcutta", Chennai: "Madras", Bengaluru: "Bangalore", "Bengaluru Urban": "Bangalore",
  "Bengaluru Rural": "Bangalore Rural", "Bengaluru South": "Ramanagara Ramanagaram", Gurugram: "Gurgaon", Nuh: "Mewat", Sribhumi: "Karimganj", Keralam: "Kerala", Prayagraj: "Allahabad",
  Varanasi: "Banaras Benares Kashi", Vadodara: "Baroda", Pune: "Poona", Kochi: "Cochin Ernakulam", Thiruvananthapuram: "Trivandrum",
  Kozhikode: "Calicut", Kollam: "Quilon", Alappuzha: "Alleppey", Thrissur: "Trichur", Palakkad: "Palghat", Kannur: "Cannanore",
  Changanassery: "Changanacherry", Mysuru: "Mysore", Mangaluru: "Mangalore", "Dakshina Kannada": "Mangalore Mangaluru South Canara",
  Belagavi: "Belgaum", Ballari: "Bellary", Kalaburagi: "Gulbarga",
  Shivamogga: "Shimoga", Tumakuru: "Tumkur", Hosapete: "Hospet",
  "Hubballi-Dharwad": "Hubli", "Robertson Pet": "KGF Kolar Gold Fields", Kodagu: "Coorg", Udhagamandalam: "Ooty Ootacamund Nilgiris", "The Nilgiris": "Ooty",
  Tiruchirappalli: "Trichy Tiruchi Trichinopoly", Thoothukkudi: "Tuticorin Thoothukudi", Thanjavur: "Tanjore", Kanniyakumari: "Kanyakumari Cape Comorin",
  Puducherry: "Pondicherry Pondy", Visakhapatnam: "Vizag Vishakhapatnam", Vijayawada: "Bezawada", Rajamahendravaram: "Rajahmundry",
  Machilipatnam: "Masulipatnam", Kadapa: "Cuddapah YSR", Anantapur: "Anantapuramu", Hyderabad: "Secunderabad", Odisha: "Orissa",
  Uttarakhand: "Uttaranchal", Brahmapur: "Berhampur", Baharampur: "Berhampore", Baleshwar: "Balasore", Kendujhar: "Keonjhar", Khordha: "Khurda Bhubaneswar",
  "Chhatrapati Sambhajinagar": "Aurangabad", Dharashiv: "Osmanabad", Ahilyanagar: "Ahmednagar Ahmadnagar",
  Ahmedabad: "Amdavad", Ahmadabad: "Ahmedabad Amdavad", Nashik: "Nasik", Bid: "Beed", Bharuch: "Broach", Kachchh: "Kutch",
  Morvi: "Morbi", Dohad: "Dahod", Mahesana: "Mehsana", Vijayapura: "Bijapur", Narmadapuram: "Hoshangabad",
  Murwara: "Katni", Ayodhya: "Faizabad", Kanpur: "Cawnpore", Hathras: "Mahamaya Nagar",
  Amroha: "Jyotiba Phule Nagar", Kasganj: "Kanshiram Nagar", Samli: "Shamli",
  Bhadohi: "Sant Ravidas Nagar", "Pt. Deen Dayal Upadhyaya Nagar": "Mughalsarai DDU Nagar", "Gautam Buddha Nagar": "Noida Greater Noida",
  Hardwar: "Haridwar", Garhwal: "Pauri Garhwal", Shimla: "Simla", Mohali: "SAS Nagar", "Sahibzada Ajit Singh Nagar": "Mohali SAS Nagar",
  Rupnagar: "Ropar", "Shahid Bhagat Singh Nagar": "Nawanshahr", Muktsar: "Sri Muktsar Sahib", Jalandhar: "Jullundur", Firozpur: "Ferozepur",
  Badgam: "Budgam", Baramula: "Baramulla", Punch: "Poonch", "Leh(Ladakh)": "Leh Ladakh", Delhi: "New Delhi Dilli",
  Guwahati: "Gauhati", Sivasagar: "Sibsagar", Nagaon: "Nowgong", "Dima Hasao": "North Cachar Hills", Haora: "Howrah", Hugli: "Hooghly Chinsurah",
  Barddhaman: "Burdwan Bardhaman", "Paschim Barddhaman": "Asansol Burdwan Bardhaman", "Koch Bihar": "Cooch Behar", Darjiling: "Darjeeling",
  "English Bazar": "Malda", Maldah: "Malda", Puruliya: "Purulia", Medinipur: "Midnapore", "Paschim Medinipur": "West Midnapore", "Purba Medinipur": "East Midnapore",
  Gaya: "Bodh Gaya", Motihari: "East Champaran", "Purba Champaran": "East Champaran Motihari", "Pashchim Champaran": "West Champaran Bettiah",
  Arrah: "Ara Bhojpur", Chapra: "Chhapra Saran", Munger: "Monghyr", Jamshedpur: "Tatanagar", Medininagar: "Daltonganj",
  "Purbi Singhbhum": "East Singhbhum Jamshedpur", "Pashchimi Singhbhum": "West Singhbhum Chaibasa", Panaji: "Panjim", Mormugao: "Vasco da Gama", Margao: "Madgaon",
  "Raigarh, Maharashtra": "Raigad", "Kadapa(YSR)": "Cuddapah",
  Shupiyan: "Shopian", Bandipore: "Bandipora", Anugul: "Angul", Balangir: "Bolangir", Kheri: "Lakhimpur Kheri",
  "Port Blair": "Sri Vijaya Puram", "Sri Vijaya Puram": "Port Blair", Haridwar: "Hardwar", Chikkamagaluru: "Chikmagalur", "South Andaman": "Port Blair", "Durg-Bhilainagar": "Bhilai", "Bokaro Steel City": "Bokaro", Hanumakonda: "Hanamkonda Warangal Urban",
};

/** The other names of a city, state or district ("" when it has none), for the search box and the tables of the advisors. */
export const aliasOf = (name, state = null) => (state && ALIASES[`${name}, ${state}`]) || ALIASES[name] || "";

// The same in Hindi: former names, and spellings the Hindi names of the data (Wikidata's) do not have.
const HINDI = {
  Prayagraj: "इलाहाबाद", Narmadapuram: "होशंगाबाद", Varanasi: "बनारस काशी", Ahilyanagar: "अहमदनगर",
  "Chhatrapati Sambhajinagar": "औरंगाबाद संभाजीनगर", Dharashiv: "उस्मानाबाद", Mumbai: "बंबई बॉम्बे मुंबई", Kolkata: "कलकत्ता",
  Chennai: "मद्रास", Bengaluru: "बैंगलोर बंगलौर बेंगलूर", "Bengaluru Urban": "बैंगलोर बंगलौर बेंगलूर", Keralam: "केरल", Sribhumi: "करीमगंज", "Bengaluru South": "रामनगर रामनगरम", Gurugram: "गुड़गांव गुडगांव", Nuh: "मेवात", Vadodara: "बड़ौदा", Pune: "पूना",
  Kochi: "कोचीन", Thiruvananthapuram: "त्रिवेंद्रम", Kozhikode: "कालीकट", Mysuru: "मैसूर मैसुरु", Mangaluru: "मंगलौर", Belagavi: "बेलगाम", Ballari: "बेल्लारी",
  Kalaburagi: "गुलबर्गा", Vijayapura: "बीजापुर", Shivamogga: "शिमोगा", Tumakuru: "तुमकुर", Tiruchirappalli: "त्रिची तिरुचिरापल्ली", Thoothukkudi: "तूतीकोरिन", Thanjavur: "तंजौर", Puducherry: "पांडिचेरी",
  Visakhapatnam: "विशाखापट्टनम विशाखापत्तनम विजाग", Rajamahendravaram: "राजमुंदरी", Ayodhya: "फैजाबाद", Delhi: "दिल्ली नई दिल्ली", Odisha: "उड़ीसा", Uttarakhand: "उत्तरांचल", Haora: "हावड़ा",
  Guwahati: "गौहाटी", Hardwar: "हरिद्वार", Shimla: "सिमला", Indore: "इंदौर", "Pt. Deen Dayal Upadhyaya Nagar": "मुगलसराय", "Sri Vijaya Puram": "पोर्ट ब्लेयर", Panaji: "पणजी पंजिम", Baleshwar: "बालासोर", Darjiling: "दार्जिलिंग",
  Kasganj: "कासगंज", Hathras: "हाथरस", Amroha: "अमरोहा", "Gautam Buddha Nagar": "नोएडा", Jamshedpur: "टाटानगर", Kachchh: "कच्छ", Nashik: "नासिक", Hisar: "हिसार",
};
/** The other Hindi names of a city, state or district. */
export const hindiAliasOf = (name, state = null) => (state && HINDI[`${name}, ${state}`]) || HINDI[name] || "";

// Rivers under the names people type; the map has OpenStreetMap's. Hindi ones where they differ too.
const RIVERS = {
  Ganga: "Ganges", Kaveri: "Cauvery", Tapi: "Tapti, ताप्ती", Koshi: "Kosi, कोसी", Yamuna: "Jamuna, Jumna", Son: "Sone", Narmada: "Nerbudda, Rewa", Bharathapuzha: "Nila, Bharathappuzha", Penna: "Pennar, Penner",
  Hooghly: "Hugli, हुगली", Sharda: "Kali, Mahakali", Ghaghara: "Karnali, Gogra, सरयू, घाघरा", Indus: "Sindhu, सिंध", Sutlej: "Satluj", Jhelum: "Vitasta", Chenab: "Chandrabhaga", Ravi: "Iravati", Beas: "Vyas",
  Brahmaputra: "Tsangpo, Siang", Teesta: "Tista", Subarnarekha: "Swarnarekha", Gomti: "Gomati", Manjira: "Manjra", Damodar: "Damuda", Sabarmati: "साबरमती",
};
/** The other names of a river, with commas between them. */
export const riverAliasOf = (name) => RIVERS[name] || "";
