// Other names people type: former official names, and common spellings. Key: the name on the map (city, district or
// state; "name, state" for a district whose name two states share); value: what else finds it. Renamed cities whose Census name differs are found by that name too (`full`).
const ALIASES = {
  Mumbai: "Bombay", Kolkata: "Calcutta", Chennai: "Madras", Bengaluru: "Bangalore", "Bengaluru Urban": "Bangalore",
  "Bengaluru Rural": "Bangalore Rural", "Bengaluru South": "Ramanagara Ramanagaram", Gurugram: "Gurgaon", Nuh: "Mewat", Sribhumi: "Karimganj", Keralam: "Kerala", Prayagraj: "Allahabad",
  Ujjain: "Simhastha Singhast Avantika", Amethi: "Chhatrapati Shahuji Maharaj Nagar", Varanasi: "Banaras Benares Kashi", Vadodara: "Baroda", Pune: "Poona", Kochi: "Cochin Ernakulam", Thiruvananthapuram: "Trivandrum",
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
  Morvi: "Morbi", Dohad: "Dahod", Mahesana: "Mehsana", Vijayapura: "Bijapur", Narmadapuram: "Hoshangabad Hosangabad",
  Murwara: "Katni", Ayodhya: "Faizabad", Kanpur: "Cawnpore", Hathras: "Mahamaya Nagar",
  Amroha: "Jyotiba Phule Nagar", Kasganj: "Kanshiram Nagar", Samli: "Shamli",
  Bhadohi: "Sant Ravidas Nagar", "Pt. Deen Dayal Upadhyaya Nagar": "Mughalsarai DDU Nagar", "Gautam Buddha Nagar": "Noida Greater Noida",
  Hardwar: "Haridwar", Garhwal: "Pauri Garhwal", Shimla: "Simla", Mohali: "SAS Nagar", "Sahibzada Ajit Singh Nagar": "Mohali SAS Nagar",
  Rupnagar: "Ropar", "Shahid Bhagat Singh Nagar": "Nawanshahr", Muktsar: "Sri Muktsar Sahib", Jalandhar: "Jullundur", Firozpur: "Ferozepur",
  Badgam: "Budgam", Baramula: "Baramulla", Punch: "Poonch", "Leh(Ladakh)": "Leh Ladakh", Delhi: "New Delhi Dilli",
  Guwahati: "Gauhati", Sivasagar: "Sibsagar", Nagaon: "Nowgong", "Dima Hasao": "North Cachar Hills", Haora: "Howrah", Hugli: "Hooghly Chinsurah",
  Barddhaman: "Burdwan Bardhaman", "Paschim Barddhaman": "Asansol Burdwan Bardhaman", "Koch Bihar": "Cooch Behar", Darjiling: "Darjeeling",
  "English Bazar": "Malda", Maldah: "Malda", Puruliya: "Purulia", Medinipur: "Midnapore", "Paschim Medinipur": "West Midnapore", "Purba Medinipur": "East Midnapore",
  Motihari: "East Champaran", "Purba Champaran": "East Champaran Motihari", "Pashchim Champaran": "West Champaran Bettiah",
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
  Prayagraj: "इलाहाबाद", Narmadapuram: "होशंगाबाद होसंगाबाद", Ujjain: "सिंहस्थ सिंहस्थ कुंभ अवंतिका", Amethi: "छत्रपति शाहूजी महाराज नगर", "Dima Hasao": "उत्तर कछर", Kabeerdham: "कवर्धा", Bathinda: "भटिंडा", Dhule: "धूलिया", Varanasi: "बनारस काशी", Ahilyanagar: "अहमदनगर",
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

// Places the map has under another spelling, by id (search.json): passes and gaps, a railway, a town.
const PLACES = {
  Q867075: "Zoji La, Zojila, ज़ोजि ला, ज़ोजिला", Q3245982: "Palghat Gap, Palakkad Gap, पालघाट दर्रा, पालक्काड दर्रा", Q6374022: "Thal Ghat, Thul Ghat, थाल घाट, कसारा घाट", Q4902044: "Bor Ghat, Borghat, Khandala Ghat, बोर घाट, भोर घाट",
  Q547332: "Shipkila, शिपकी ला", Q499714: "Nathula, नाथू ला, नाथुला", Q866388: "Khardungla, खारदुंग ला", Q633415: "Rohtang La, रोहतांग",
  ramsar15: "phumdis, Loktak wetlands, लोकटक की आर्द्रभूमि, फुमदी",
  Q2721992: "Mahakal, Mahakal Temple, Mahakal Mandir, Mahakaleshwar, Mahakaleshwar Temple, Mahakaleshwar Mandir, महाकाल, महाकाल मंदिर, महाकालेश्वर मंदिर, महाकालेश्वर, उज्जैन महाकाल",
  1261721: "Bhairunda, Bherunda, Nasrullaganj, भैरूंदा, भैरुंदा, नसरुल्लागंज", // renamed in 2023: https://en.wikipedia.org/wiki/Nasrullaganj
  "w666320344": "sangai, brow-antlered deer, dancing deer, floating national park, संगाई, सांगाई", "w126704884": "hangul, kashmir stag, हंगुल, कश्मीरी हिरण",
  IXZ: "Port Blair airport", Q2675874: "Photu La, Fatu La, फोटू ला, फोतू ला", // https://en.wikipedia.org/wiki/Fotu_La
  Q456817: "Amer Fort, Amer Palace, Amber Palace, Amer, आमेर, आमेर किला, आमेर का किला, आमेर महल", Q866014: "Kedarnath, Kedarnath Dham, केदारनाथ, केदारनाथ धाम, केदारनाथ मंदिर",
  1259602: "Pipariya, Pipariya Madhya Pradesh, पिपरिया", // the reservoir: the map's data has no separate dam (https://en.wikipedia.org/wiki/Tawa_Dam)
  1498: "Tawa Dam, Tawa, तवा बांध, तवा जलाशय",
  Q14565670: "Rameswaram, Rameshwaram, Rameswaram Temple, Rameshwaram Temple, Rameswaram Jyotirlinga, रामेश्वरम, रामेश्वरम मंदिर", // it stands in the town
  w728977814: "Victoria Memorial, Victoria Memorial Kolkata, विक्टोरिया मेमोरियल", // the garden round the hall: the map's lists have no row for the hall itself
  Q82019: "Kangchenjunga, Kanchendzonga, Khangchendzonga, कंचनजंघा, कंचनजुंगा", // Wikidata's other Hindi spelling
  // Children's words for the animals of the map: the nearest one it has.
  tiger: "tigers, बाघ, व्याघ्र", lion: "lions, lion, शेर, सिंह", elephant: "elephants, elephant, हाथी", lion_tailed_macaque: "monkey, monkeys, macaque, बंदर, वानर", king_cobra: "snake, snakes, cobra, सांप, नाग, कोबरा",
  gharial: "crocodile, crocodiles, मगरमच्छ, मगर, घड़ियाल", rhino: "rhino, rhinos, गैंडा", barasingha: "deer, हिरण, बारहसिंगा", sloth_bear: "bear, bears, भालू", dolphin: "dolphin, dolphins, डॉल्फिन", dhole: "wild dog, जंगली कुत्ता", gaur: "bison, गौर",
  "whc-944": "Darjeeling Himalayan Railway, Toy train, दार्जिलिंग हिमालयी रेल, टॉय ट्रेन", "whc-1056": "Bodh Gaya, बोधगया",
};
/** The other names of a place by its id, with commas between them. */
export const placeAliasOf = (id) => PLACES[id] || "";

// Hill stations among the cities and the towns (GeoNames ids) of the map, from https://en.wikipedia.org/wiki/Hill_station; the others are in regionList.js.
export const HILL_WORDS = "hill station, hill stations, hillstation, hillstations, हिल स्टेशन, पहाड़ी नगर, पर्वतीय स्थल";
export const HILL_CITIES = new Set(["Shimla", "Darjiling", "Gangtok", "Shillong", "Udhagamandalam"]);
const HILL_TOWNS = new Set([1262463, 1262117, 1266425, 1278974, 1262374, 1264491, 1274406]); // Munnar, Nainital, Kodaikanal, Almora, Mussoorie, Mahabaleshwar, Cherrapunji
export const isHillTown = (id) => HILL_TOWNS.has(id);

// The pilgrimage circuits of heritage.json in Hindi.
export const CIRCUITS_HI = {
  char_dham: "चार धाम", jyotirlinga: "बारह ज्योतिर्लिंग", chota_char_dham: "छोटा चार धाम", shakti: "प्रमुख शक्तिपीठ और देवी मंदिर", sapta_puri: "सप्त पुरी", panch_kedar: "पंच केदार", panch_badri: "पंच बदरी", panch_prayag: "पंच प्रयाग",
  braj: "ब्रज (84 कोस परिक्रमा)", ashtavinayak: "अष्टविनायक", pancha_bhoota: "पंचभूत स्थल", arupadai_veedu: "अरुपडै वीडु (मुरुगन के छह धाम)", divya_desam: "दिव्य देशम", panj_takht: "पंज तख़्त", buddhist: "बौद्ध तीर्थ",
  jain: "जैन सिद्धक्षेत्र", chishti: "चिश्ती सूफ़ियों की दरगाहें", st_thomas: "संत थॉमस के सात गिरजाघर",
};

// Rivers under the names people type; the map has OpenStreetMap's. Hindi ones where they differ too.
const RIVERS = {
  Ganga: "Ganges, longest river, longest river in India, सबसे लंबी नदी", Shipra: "Kshipra, Sipra, क्षिप्रा, शिप्रा", Kaveri: "Cauvery", Tapi: "Tapti, ताप्ती", Koshi: "Kosi, Kosi river, कोसी, कोसी नदी", Yamuna: "Jamuna, Jumna", Son: "Sone", Narmada: "Nerbudda, Rewa", Bharathapuzha: "Nila, Bharathappuzha", Penna: "Pennar, Penner",
  Hooghly: "Hugli, हुगली", Sharda: "Kali, Mahakali", Ghaghara: "Karnali, Gogra, सरयू, घाघरा", Indus: "Sindhu, सिंध", Sutlej: "Satluj", Jhelum: "Vitasta", Chenab: "Chandrabhaga", Ravi: "Iravati", Beas: "Vyas",
  Brahmaputra: "Tsangpo, Siang", Teesta: "Tista", Subarnarekha: "Swarnarekha", Gomti: "Gomati", Manjira: "Manjra", Damodar: "Damuda", Sabarmati: "साबरमती",
};
/** The other names of a river, with commas between them. */
export const riverAliasOf = (name) => RIVERS[name] || "";
