// What people type in the search box that is not a name on the map: a topic ("GDP", "World Heritage"), a part of the site
// ("quiz"), a region without borders or a beach (regionCards.js); and the things the map has no data on, with the nearest
// thing it does have. No DOM, so tests/test_search_js.py reads the lists in Node.
import { HILL_WORDS } from "./aliases.js";
import { GLOSSARY_WORDS } from "./glossary.js";
import { HISTORY_TOPICS } from "./historyTopics.js";
import { LIST_TOPICS } from "./listTopics.js";
import { regionItems } from "./regionCards.js";

const advisor = (id) => (app) => app.setMode("advisor", { id });
const explore = (id, what) => (app) => app.explore?.[id].open(what);
const lens = (id) => (app) => app.setLens(app.lensById.get(id));
const study = (id) => (app) => app.explore?.study.open(id);

// [name, Hindi, what it is, other words with commas between them, what it does]
const TOPICS = [
  ...LIST_TOPICS,
  ...HISTORY_TOPICS,
  ["GDP and income", "GDP और आय", "Economy advisor", "gdp, gsdp, income, per capita income, economy, richest state, अर्थव्यवस्था, जीडीपी, आय, आमदनी", advisor("economy")],
  ["Jobs and work", "काम और रोज़गार", "Economy advisor", "jobs, work, employment, workers, occupation, software, startup, startups, it jobs, it sector, it industry, सॉफ्टवेयर, स्टार्टअप, रोज़गार, नौकरी, काम", advisor("economy")],
  ["Power and electricity", "बिजली", "Energy advisor", "power, energy, power plants, installed capacity, installed capacity by state, power sites by state, sites, solar, wind power, thermal power, बिजलीघर, ऊर्जा, सौर ऊर्जा", advisor("energy")],
  ["Minerals and mines", "खनिज और खदानें", "Coalfields, mines and oil on the map", "minerals, mineral, mines, mine, mining, coal, iron ore, bauxite, manganese, copper, mica, ore, ores, natural resources, resources, खनिज, खनिज संपदा, खदान, खदानें, खान, खानें, खनन, कोयला, लौह अयस्क, बॉक्साइट, अभ्रक, अयस्क, संसाधन, प्राकृतिक संसाधन", (app) => {
    app.clearSelection(); app.home();
    app.ui.setMapToggle("plants", false); // the power plants would hide the mines
    for (const m of ["iron", "coal", "bauxite", "manganese", "metals", "oil"]) app.ui.setMapToggle(`mine-${m}`, true);
  }],
  ["World Heritage Sites", "विश्व धरोहर स्थल", "Culture advisor", "unesco, world heritage, unesco sites, heritage sites, monuments, यूनेस्को, धरोहर, विश्व धरोहर", advisor("culture")],
  ["Universities", "विश्वविद्यालय", "Culture advisor", "university, universities, colleges, nirf, iit, iits, विश्वविद्यालय, कॉलेज", advisor("culture")],
  ["Population and census", "जनसंख्या और जनगणना", "People advisor", "census, people, population of india, census 2011, जनगणना, आबादी, जनसंख्या", advisor("people")],
  ["Poverty and homes", "ग़रीबी और घर", "Prosperity advisor", "poverty, poor, housing, homes, standard of living, ग़रीबी, गरीबी, घर", advisor("prosperity")],
  ["Education and literacy", "शिक्षा और साक्षरता", "Knowledge advisor", "education, schools, school, graduates, students, शिक्षा, पढ़ाई, स्कूल", advisor("knowledge")],
  ["Farming and land", "खेती और ज़मीन", "Land advisor", "farming, agriculture, land use, soil, crops, tea, tea gardens, coffee, rubber, spices, खेती, कृषि, ज़मीन, मिट्टी, चाय, चाय बागान, कॉफ़ी, रबड़, मसाले", advisor("land")],
  ["Trade, ports and airports", "व्यापार, बंदरगाह और हवाई अड्डे", "Commerce advisor", "trade, commerce, exports, ports, airports, व्यापार, निर्यात", advisor("commerce")],
  ["Districts doing better than expected", "उम्मीद से बेहतर ज़िले", "Advisors", "better than expected, beyond expectation, strengths, positive deviance, success stories, outliers, surprising districts, उम्मीद से बेहतर, कामयाब ज़िले", advisor("beyond")],
  ["Rank and filter every number", "हर संख्या का क्रम और छंटाई", "Explorer advisor", "table, tables, data, ranking, rank, statistics, data table, आंकड़े, तालिका", advisor("explorer")],
  ["The highest mountains", "सबसे ऊंचे पहाड़", "A guided story", "mountain, mountains, highest mountain, himalaya, himalayas, पहाड़, हिमालय, सबसे ऊंचा पहाड़", (app) => app.explore?.stories.open("peaks")],
  // What school books call things: each opens its chapter of Study.
  ["Illustrated city maps", "चित्रों वाले शहर के नक्शे", "Explore", "illustrated map, city map, city maps, picture map, tourist map, old city, walled city, blue city, pink city, चित्र नक्शा, शहर का नक्शा, पुराना शहर, नीली नगरी, गुलाबी नगरी", (app) => app.cityMap?.open()],
  ["Study: lessons on the map", "पढ़ाई: नक्शे पर पाठ", "Explore", "study, learn, lesson, lessons, geography, ncert, syllabus, revision, flashcards, memory cards, exam, पढ़ाई, पाठ, भूगोल, सीखें, परीक्षा, पाठ्यक्रम", study()],
  ["Class 6: geography", "कक्षा 6: भूगोल", "The chapters of the school books", "class 6, class 6 geography, class 6 social science, class 6 sst, grade 6, standard 6, 6th class, 6th geography, ncert class 6, cbse class 6, कक्षा 6, कक्षा 6 भूगोल", study("class6")],
  ["Class 7: geography", "कक्षा 7: भूगोल", "The chapters of the school books", "class 7, class 7 geography, class 7 social science, class 7 sst, grade 7, standard 7, 7th class, 7th geography, ncert class 7, cbse class 7, कक्षा 7, कक्षा 7 भूगोल", study("class7")],
  ["Class 8: geography", "कक्षा 8: भूगोल", "The chapters of the school books", "class 8, class 8 geography, class 8 social science, class 8 sst, grade 8, standard 8, 8th class, 8th geography, ncert class 8, cbse class 8, कक्षा 8, कक्षा 8 भूगोल", study("class8")],
  ["Class 9: geography", "कक्षा 9: भूगोल", "The chapters of the school books", "class 9, class 9 geography, class 9 social science, class 9 sst, grade 9, standard 9, 9th class, 9th geography, ncert class 9, cbse class 9, कक्षा 9, कक्षा 9 भूगोल", study("class9")],
  ["Class 10: geography", "कक्षा 10: भूगोल", "The chapters of the school books", "class 10, class 10 geography, class 10 social science, class 10 sst, grade 10, standard 10, 10th class, 10th geography, ncert class 10, cbse class 10, कक्षा 10, कक्षा 10 भूगोल", study("class10")],
  ["Class 11: geography", "कक्षा 11: भूगोल", "The chapters of the school books", "class 11, class 11 geography, class 11 social science, class 11 sst, grade 11, standard 11, 11th class, 11th geography, ncert class 11, cbse class 11, कक्षा 11, कक्षा 11 भूगोल", study("class11")],
  ["Class 12: geography", "कक्षा 12: भूगोल", "The chapters of the school books", "class 12, class 12 geography, class 12 social science, class 12 sst, grade 12, standard 12, 12th class, 12th geography, ncert class 12, cbse class 12, कक्षा 12, कक्षा 12 भूगोल", study("class12")],
  ["Where India is", "भारत की स्थिति", "A chapter of Study", "location, latitude, longitude, indian standard time, ist, neighbours, neighbouring countries, land border, borders, coastline, अक्षांश, देशांतर, स्थिति, विस्तार, मानक समय, पड़ोसी देश, सीमा", study("location")],
  ["Physical features", "भौतिक स्वरूप", "A chapter of Study", "physical features, physiography, physical divisions, relief, himadri, himachal, shiwalik, shivalik, bhabar, terai, khadar, bhangar, duns, purvanchal, purvanchal hills, coastal plains, peninsular plateau, northern plains, भौतिक स्वरूप, भौतिक विभाग, हिमाद्रि, शिवालिक, भाबर, तराई, पूर्वांचल, तटीय मैदान, प्रायद्वीपीय पठार, उत्तरी मैदान", study("physical")],
  ["Drainage: rivers and lakes", "अपवाह: नदियां और झीलें", "A chapter of Study", "drainage, drainage system, river system, river systems, himalayan rivers, peninsular rivers, delta, estuary, river basin, tributaries, अपवाह, अपवाह तंत्र, नदी तंत्र, प्रायद्वीपीय नदियां, डेल्टा, ज्वारनदमुख", study("rivers")],
  ["Climate and seasons", "जलवायु और ऋतुएं", "A chapter of Study", "climate, seasons, loo, rain shadow, western disturbance, western disturbances, retreating monsoon, mango showers, kalbaisakhi, जलवायु, ऋतु, ऋतुएं, वृष्टि छाया, पश्चिमी विक्षोभ, लौटता मानसून, काल बैसाखी", study("climate")],
  ["Natural vegetation and wildlife", "प्राकृतिक वनस्पति और वन्यजीव", "A chapter of Study", "natural vegetation, vegetation, deciduous forest, evergreen forest, mangrove, mangroves, thorn forest, biosphere reserve, biosphere reserves, project tiger, chipko, प्राकृतिक वनस्पति, पर्णपाती वन, सदाबहार वन, मैंग्रोव, जीवमंडल निचय, चिपको", study("forests")],
  ["Soils and crop seasons", "मिट्टियां और फसलों की ऋतुएं", "A chapter of Study", "soils, alluvial soil, black soil, regur, red soil, kharif, rabi, zaid, jhum, shifting cultivation, green revolution, white revolution, जलोढ़ मिट्टी, काली मिट्टी, रेगुर, खरीफ, रबी, ज़ायद, झूम, हरित क्रांति, श्वेत क्रांति", study("farming")],
  ["Industry and energy", "उद्योग और ऊर्जा", "A chapter of Study", "industries, industry, iron and steel, steel plants, gondwana coal, mineral belts, thermal power, renewable energy, उद्योग, इस्पात, गोंडवाना कोयला, नवीकरणीय ऊर्जा", study("minerals")],
  ["Population: a lesson", "जनसंख्या: एक पाठ", "A chapter of Study", "population density, population growth, migration, urbanisation, urbanization, scheduled languages, eighth schedule, प्रवास, नगरीकरण, जनसंख्या घनत्व, आठवीं अनुसूची", study("people")],
  ["Quiz: find the place", "प्रश्नोत्तरी: जगह खोजें", "Explore", "quiz, game, games, test, play, क्विज़, खेल, प्रश्नोत्तरी", explore("quiz")],
  ["Mystery district of the day", "आज का रहस्यमय ज़िला", "Explore", "mystery, mystery district, guess, guess the district, daily game, game, games, puzzle, globle, wordle, worldle, रहस्य, पहेली, खेल, ज़िला पहचानो", explore("mystery")],
  ["Games: battle cards and guessing", "खेल: तुरुप के पत्ते और अनुमान", "Explore", "game, games, play, battle cards, trump cards, top trumps, card game, guess the topic, guess the number, round trip, travelling salesman, खेल, तुरुप, पत्ते, अनुमान, चक्कर", explore("games")],
  ["Place of the day", "आज की जगह", "Explore", "today, place of the day, daily, today's map, आज, रोज़, आज की जगह", explore("today")],
  ["Surprise me", "चौंकाइए", "Explore", "surprise, random, random place, random district, discover, discover something, anything, lucky, चौंकाओ, कोई भी जगह, कुछ नया", explore("surprise")],
  ["Show me around", "साइट की सैर", "How this map works", "help, how to use, how to, guide, tutorial, tour of the site, start, beginner, मदद, कैसे इस्तेमाल करें, सैर, गाइड", explore("tour")],
  ["Guided stories", "कहानियां", "Explore", "story, stories, tour, trip, trips, itinerary, tourism, travel, कहानी, कहानियां, यात्रा, घूमना, पर्यटन", explore("stories")],
  ["Great lives", "महान जीवन", "Explore", "biography, biographies, great people, freedom fighters, history, buddha, gautama buddha, ashoka, shankaracharya, guru nanak, mirabai, meera, akbar, shivaji, lakshmibai, rani of jhansi, savitribai phule, tagore, rabindranath tagore, vivekananda, birsa munda, gandhi, mahatma gandhi, sarojini naidu, ramanujan, ambedkar, subhas chandra bose, netaji, bhagat singh, abdul kalam, जीवनी, महापुरुष, स्वतंत्रता सेनानी, इतिहास, बुद्ध, अशोक, शंकराचार्य, गुरु नानक, मीराबाई, अकबर, शिवाजी, लक्ष्मीबाई, झांसी की रानी, सावित्रीबाई फुले, रवींद्रनाथ ठाकुर, टैगोर, विवेकानंद, बिरसा मुंडा, गांधी, महात्मा गांधी, सरोजिनी नायडू, रामानुजन, आंबेडकर, अंबेडकर, सुभाष चंद्र बोस, नेताजी, भगत सिंह, अब्दुल कलाम", explore("stories", "lives")],
  ["Follow a raindrop to the sea", "बूंद के साथ समुद्र तक", "Explore", "raindrop, drop rain, river runner, watershed, water divide, drainage divide, catchment, where does rain go, बूंद, जल विभाजक", explore("rain")],
  ["My India", "मेरा भारत", "Mark the places you have been", "my india, been, visited, places i have been, bucket list, travel map, checklist, घूमी हुई जगहें, मेरा भारत", explore("mine")],
  ["Compare two places", "दो जगहों की तुलना", "Explore", "compare, comparison, vs, versus, तुलना", explore("compare")],
  ["From Gondwana to the Himalaya", "गोंडवाना से हिमालय तक", "A globe of the last 30 crore years", "gondwana, gondwanaland, continental drift, plate tectonics, tectonic plates, pangaea, pangea, tethys, indian plate, deccan traps, how the himalaya formed, ancient earth, dinosaurs, earthquakes, गोंडवाना, महाद्वीपीय विस्थापन, प्लेट विवर्तनिकी, टेथिस, हिमालय कैसे बना, डायनासोर", explore("drift")],
  ["True size", "असली आकार", "Lay a state over another state or a country", "true size, size, area, how big, how large, bigger, overlay, size comparison, countries, largest state, आकार, क्षेत्रफल, कितना बड़ा, देश, असली आकार", explore("size")],
  ["Two measures in one map", "एक नक्शे में दो आंकड़े", "Explore", "bivariate, bivariate map, two lenses, two measures, correlation, relation, nine colours, overlay, दो लेंस, दो आंकड़े, संबंध", explore("two")],
  ["Where would suit you?", "आपके लिए कौन सी जगह?", "Explore", "where to live, best place to live, best district, match, sliders, suits me, move, retire, relocate, कहां रहें, रहने की जगह, पसंद", explore("suit")],
  ["My state's ranks", "मेरे राज्य के स्थान", "Explore", "my state, state ranks, state ranking, rank of my state, best state, मेरा राज्य, राज्यों का क्रम, राज्य का स्थान", explore("mystate")],
  ["Trains through a day", "दिन भर की ट्रेनें", "Explore", "train, trains, railway timetable, train timetable, timetable, rajdhani, shatabdi, duronto, vivek express, moving, animation, animations, things that move, ट्रेन, ट्रेनें, रेलगाड़ी, समय-सारणी, राजधानी एक्सप्रेस", (app) => app.explore?.moving.trains.open()],
  ["Age pyramid", "आयु पिरामिड", "Explore", "age pyramid, population pyramid, ages, age groups, age structure, age distribution, demographic dividend, demography, median age, young people, old people, elderly, youth, जनसंख्या पिरामिड, आयु पिरामिड, आयु वर्ग, उम्र, युवा, बुज़ुर्ग", explore("ages")],
  ["India in the world", "दुनिया में भारत", "Explore", "world, world rank, india rank, rank of india, countries, other countries, gdp rank, gdp of india, life expectancy, internet users, imports, science articles, दुनिया, विश्व, भारत का स्थान, दूसरे देश, जीवन प्रत्याशा, आयात", explore("world")],
  ["Hear the languages", "भाषाएं सुनिए", "Explore", "language, languages, hear, listen, sound, audio, pronunciation, hello, speak, voice, mother tongue, भाषा, भाषाएं, सुनो, उच्चारण, आवाज़, बोली", explore("hear")],
  ["Cities growing since 1975", "1975 से बढ़ते शहर", "Explore", "city growth, urban growth, urban sprawl, sprawl, urbanisation, urbanization, built-up, built up area, timelapse, time lapse, satellite, 1975, expansion, growing cities, शहरों का फैलाव, शहरीकरण, शहर की बढ़त, उपग्रह, निर्मित क्षेत्र", explore("grow")],
  ["Your city in 2050", "2050 में आपका शहर", "Explore", "2050, future, climate change, global warming, future climate, hot days, warm nights, heat, heatwave, heat wave, emissions, projection, twin city, जलवायु परिवर्तन, भविष्य, ग्लोबल वार्मिंग, गर्म दिन, गर्म रातें, लू", explore("future")],
  ["People since 1901", "1901 से अब तक लोग", "Explore", "1901, population since 1901, population history, population growth since 1901, census 1951, old census, census since 1901, decadal variation, time lapse, animation, पुरानी जनगणना, जनसंख्या का इतिहास, जनसंख्या वृद्धि", explore("people")],
  ["Cyclones year by year", "साल-दर-साल चक्रवात", "Explore", "cyclone, cyclones, storm, storms, hurricane, typhoon, super cyclone, phailin, amphan, fani, hudhud, tauktae, biparjoy, cyclone tracks, animation, चक्रवात, तूफ़ान, तूफान", explore("cyclones")],
  ["India through the ages", "युगों में भारत", "Explore", "history, era, eras, ages, timeline, empire, empires, dynasty, kingdom, ancient india, medieval, indus valley, harappa, maurya, ashoka, gupta, chola, delhi sultanate, vijayanagara, mughal, maratha, british raj, princely states, इतिहास, युग, साम्राज्य, राजवंश, सिंधु घाटी, मौर्य, अशोक, गुप्त, चोल, मुग़ल, मुगल, मराठा, ब्रिटिश राज", explore("eras")],
  ["Find the animals", "जानवर खोजें", "Explore", "animals, animal, wildlife, जानवर, पशु, वन्यजीव", explore("animals")],
  ["Play", "खेलें", "Every game and quiz", "play, games, game, fun, kids, children, quiz, quizzes, battle cards, खेल, खेलें, बच्चे, बच्चों के खेल", explore("games")],
  ["India in numbers", "आंकड़ों में भारत", "People, output, literacy: each with its ranking", "india in numbers, india in figures, national figures, key figures, population of india, totals, भारत के आंकड़े, देश के आंकड़े, भारत की जनसंख्या", (app) => app.reports.open("population")],
  ["Map to print", "छापने का नक्शा", "Explore", "print, outline map, blank map, worksheet, map to print, outline, छापना, प्रिंट", explore("print")],
  ["My district poster", "मेरे ज़िले का पोस्टर", "Explore", "poster, my district, share, picture, image, whatsapp, instagram, status, qr code, पोस्टर, मेरा ज़िला, चित्र, तस्वीर, फ़ोटो", (app) => app.explore?.picture.open("poster")],
  ["Cricket grounds", "क्रिकेट मैदान", "Explore", "cricket, cricket stadium, stadium, stadiums, sports, क्रिकेट, स्टेडियम, खेल", (app) => { app.ui.setMapToggle("cricket", true); app.home(); }],
  ["Roads and highways", "सड़कें और राजमार्ग", "On the map, seen from close by", "road map, highway map, national highways, सड़कों का नक्शा, राष्ट्रीय राजमार्ग", (app) => {
    app.ui.setMapToggle("roads", true);
    const { x, y, scale } = app.cam;
    app.flyTo(x, y, Math.max(scale, 1.2)); // from far away the roads are not drawn
  }],
  ["Counts in millions", "गिनती मिलियन में", "Switch between lakh, crore and million, billion", "million, millions, billion, billions, western numbers, international numbers", (app) => app.switchMillions?.()],
  ["Almanac", "ज्ञानकोश", "What every number means and where it comes from", "almanac, sources, data sources, help, about, licence, स्रोत, मदद", (app) => app.pedia?.open()],
  ["Hard words", "कठिन शब्द", "Almanac", GLOSSARY_WORDS, (app) => app.pedia?.open("Hard words")],
  ["A lens as a table", "लेंस की तालिका", "Explore", "table, csv, download, download data, spreadsheet, excel, list of districts, all districts, तालिका, सूची, डाउनलोड", explore("table")],
  ["Use without internet", "बिना इंटरनेट के", "Explore", "offline, without internet, no internet, install, install app, app, download app, add to home screen, home screen, save the map, no signal, ऑफ़लाइन, ऑफलाइन, इंस्टॉल, ऐप, बिना इंटरनेट, होम स्क्रीन", explore("offline")],
  ["Leave it running", "अपने-आप चलने दें", "Explore", "kiosk, exhibition, classroom, slideshow, screensaver, autoplay, museum, display, smart board, प्रदर्शनी, कक्षा, स्लाइड शो", explore("kiosk")],
  ["India", "भारत", "The whole country", "bharat, bharatvarsh, hindustan, whole india, भारत, हिंदुस्तान, इंडिया, भारतवर्ष", (app) => { app.clearSelection(); app.home(); }],
  ["Weather now", "अभी का मौसम", "Rain, temperature and air, live", "weather, weather today, forecast, aqi, air quality, pollution, मौसम, प्रदूषण, वायु प्रदूषण", (app) => {
    const l = [...app.lensById.values()].find((x) => x.live);
    l ? app.setLens(l) : lens("temperature")(app);
  }],
];

// Asked for, and not here: what the nearest thing is. The words are matched whole, anywhere in what was typed.
const NO_DATA = [
  [/\b(elections?|votes?|voting|politics|political|party|parties|mp|mla|chief minister|parliament|constituency)\b|चुनाव|राजनीति|मुख्यमंत्री|सांसद|विधायक/, "elections and politics", "The People and Economy advisors have who lives in each place and what they work at.", "चुनाव और राजनीति", "लोग और अर्थव्यवस्था सलाहकार बताते हैं कि हर जगह कौन रहता है और क्या काम करता है।"],
  [/\b(crimes?|murders?|theft|safety|police)\b|अपराध|पुलिस|सुरक्षा/, "crime", "A place's card has its people, homes and schools.", "अपराध", "जगह के कार्ड में लोग, घर और शिक्षा के आंकड़े हैं।"],
  [/\b(rents?|salary|salaries|wages?|house prices?|property|cost of living)\b|किराया|वेतन|तनख़?्वाह/, "rents or wages", "Compare two places shows what the open data has on cities.", "किराया या वेतन", "दो जगहों की तुलना में शहरों के उपलब्ध आंकड़े हैं।"],
  [/\b(food|cuisine|recipes?|dishes|dance|music|hotels?|restaurants?)\b|खाना|भोजन|व्यंजन|नृत्य|संगीत|होटल/, "dishes, music or hotels", "The crop lenses show which food grows where, and A year of festivals is a guided story.", "व्यंजन, संगीत या होटल", "फ़सल के लेंस दिखाते हैं कि कौन सा अनाज कहां उगता है, और त्योहारों का साल एक कहानी है।"],
  [/^(schools?|school list|school near me|स्कूल|विद्यालय)$/, "single schools", "Literacy is a lens, and the Knowledge advisor says how far people studied.", "अलग-अलग स्कूलों", "साक्षरता एक लेंस है, और लोग कहां तक पढ़े, यह ज्ञान सलाहकार में है।"],
  [/\b(mandi (price|rate|bhav|bhaav)s?|crop prices?|msp|market prices?)\b|मंडी (के )?(भाव|दाम|रेट)|(^| )(भाव|दाम|मंडी रेट|समर्थन मूल्य)( |$)|^मंडी$|^मंडियां$|\b(wheat|rice|paddy|onion|tomato|soybean|cotton) (price|rate|bhav)s?\b/, "crop prices", "What grows where is in the crop lenses and the Land advisor.", "फसलों के भाव", "कहां क्या उगता है, यह फसल के लेंस और भूमि सलाहकार में है।"],
  [/\b(yields?|crop production|productivity)\b|उपज|पैदावार/, "crop yields", "The crop lenses show how much of the land each crop takes.", "उपज", "फसल के लेंस दिखाते हैं कि कितनी ज़मीन पर कौन सी फसल है।"],
  [/\b(fertili[sz]ers?|urea|dap|manure)\b|(^| )(खाद|यूरिया|उर्वरक|डीएपी)( |$)/, "fertiliser", "What grows where is in the crop lenses and the Land advisor.", "खाद", "कहां क्या उगता है, यह फसल के लेंस और भूमि सलाहकार में है।"],
  [/\b(tea|coffee|rubber|spices?)\b(?! coast)|(^| )(चाय|कॉफ़?ी|कॉफ़ी|रबड़|मसाले)( |$)/, "tea, coffee, rubber or spices", "The big field crops are lenses, and the Land advisor has them by state.", "चाय, कॉफ़ी, रबड़ या मसालों", "बड़ी फसलों के लेंस हैं, और भूमि सलाहकार में राज्यों के हिसाब से आंकड़े हैं।"],
  [/\bmica\b|अभ्रक/, "mica mines", "The other minerals have their mines on the map.", "अभ्रक की खदानों", "दूसरे खनिजों की खदानें नक्शे पर हैं।"],
  [/\bjute\b|जूट|पटसन/, "jute", "The other crops are lenses, and Main crop shows what grows most.", "जूट", "दूसरी फसलों के लेंस हैं, और मुख्य फसल दिखाता है कि सबसे ज़्यादा क्या उगता है।"],
  [/\b(peacocks?|peafowl|birds?(?! (sanctuary|park))|sparrows?|parrots?)\b|(^| )मोर($| )|^पक्षी$|^चिड़िया$/, "peacocks and most other birds", "Find the animals lists the animals that are here, and parks and wetlands are on the map.", "मोर और ज़्यादातर पक्षियों", "जो जानवर यहां हैं, वे जानवर खोजें में हैं। उद्यान और आर्द्रभूमि नक्शे पर हैं।"],
  [/\b(trek(king|s)?|hik(e|es|ing))\b|ट्रेक(िंग)?/, "treks and walking routes", "The peaks, passes and hill stations are on the map.", "ट्रेकिंग के रास्तों", "चोटियां, दर्रे और हिल स्टेशन नक्शे पर हैं।"],
  [/\b(best time to visit|when to visit)\b|घूमने का सही समय/, "the best time to visit", "These lenses show how wet, hot and cold each place gets.", "घूमने के सबसे अच्छे समय", "ये लेंस दिखाते हैं कि हर जगह कितनी बारिश, गर्मी और सर्दी होती है।"],
  [/\b(caste census|obc|brahmin|jati|gotra)\b|जाति/, "single castes", "The census counts Scheduled Castes and Scheduled Tribes: both are lenses.", "अलग-अलग जातियां", "जनगणना अनुसूचित जाति और जनजाति गिनती है: दोनों लेंस हैं।"],
];
const PVTG_WORDS = "pvtg, pvtgs, particularly vulnerable tribal group, particularly vulnerable tribal groups, primitive tribes, विशेष पिछड़ी जनजाति, विशेष रूप से कमज़ोर जनजातीय समूह";
const MINES = "mine, mines, mining, minerals, mineral, खनिज, खनिज संपदा, खदान, खदानें, खान, खानें, खनन";
/** The kinds of thing a region or town answers to: "hill stations" and "PVTG" list them. */
const asksOf = (r) => (r.beach ? "बीच, समुद्र तट, समुद्र तट बीच, seaside, sea beach" : r.town && /^(Hill|Mountain|Ski)/.test(r.sub) ? HILL_WORDS : r.pvtg ? PVTG_WORDS
  : /^Ghat /.test(r.sub) ? "ghats, varanasi ghats, ghats of varanasi, ghats in varanasi, banaras ghats, ghats of banaras, kashi ghats, वाराणसी के घाट, बनारस के घाट, काशी के घाट" : "");
/** [English, Hindi] on a thing the map has no data on, or null. `q`: what was typed, in lower case. */
export function noDataOn(q) {
  const hit = NO_DATA.find(([re]) => re.test(q));
  return hit ? [`There is no data on ${hit[1]} here. ${hit[2]}`, `यहां ${hit[3]} के आंकड़े नहीं हैं। ${hit[4]}`] : null;
}

// Asked for in words that the map answers in another way: [words, in English, in Hindi, what comes first: lenses by id, topics by name].
const HINTS = [
  [/\b(hospitals?|doctors?|clinics?|medical)\b|अस्पताल|डॉक्टर|क्लिनिक/, "Single hospitals and doctors are not on the map. The lens Nearest hospital shows how far away the nearest hospital is.",
    "अलग-अलग अस्पताल और डॉक्टर नक्शे पर नहीं हैं। सबसे पास का अस्पताल कितनी दूर है, यह लेंस दिखाता है।", ["near_hospital", "institutional_births"]],
  [/\b(wasting|wasted|underweight)\b|दुबलापन|कम वज़न|कम वजन/, "Wasting (too thin) and underweight are not here yet. The nearest is Stunting: children too short for their age.",
    "दुबलापन और कम वज़न के आंकड़े अभी यहां नहीं हैं। सबसे पास का लेंस ठिगनापन है: उम्र के हिसाब से छोटा क़द।", ["stunting", "stunting_change"]],
  [/\b(child(ren)?('s)?|kids?|bab(y|ies)|infants?) an?a?emi[ac]\b|\ban?a?emi[ac] (in |of |among )?(child(ren)?|kids|babies|infants)\b|बच्चों में (ख़ून|खून) की कमी|बच्चों में एनीमिया/, "Anaemia in children is not here yet. The nearest are Stunting, which is about children, and Anaemia in women.",
    "बच्चों में ख़ून की कमी के आंकड़े अभी यहां नहीं हैं। सबसे पास के लेंस ठिगनापन (बच्चों का) और महिलाओं में ख़ून की कमी हैं।", ["stunting", "anaemia_women"]],
  [/^(annual |yearly )?(rain|rainfall|monsoon)( data| figures| history)?,? (by|for|of|in|every|each|per) (each |every |the |all )?(years?|(19|20)\d\d)$|^(year[- ]?(wise|ly)|(19|20)\d\d) (rain|rainfall|monsoon)$|^(rain|rainfall|monsoon) (19|20)\d\d$|(हर साल|साल दर साल|सालाना) (की |के )?(बारिश|वर्षा)|^(बारिश|वर्षा) (19|20)\d\d/,
    "Rain for single years is not here: the open rainfall data is too coarse for it and misses about two dry years in three. The averages of 1961–1990 and 1991–2020 are, and the change between them.",
    "अलग-अलग सालों की बारिश यहां नहीं है: खुले वर्षा आंकड़े इसके लिए बहुत मोटे हैं और तीन में से लगभग दो सूखे साल नहीं पकड़ते। 1961–1990 और 1991–2020 के औसत और उनके बीच का बदलाव यहां हैं।", ["rainfall", "rainfall_recent", "rainfall_change"]],
  [/^(the )?(roads?|highways?|expressways?|motorways?|road network|सड़क|सड़कें|राजमार्ग|हाईवे|एक्सप्रेसवे)( map)?( (in|of) .+)?$/, "The map draws the main roads and highways when you come close. It has no figures on roads and plans no routes.",
    "पास जाने पर नक्शा मुख्य सड़कें और राजमार्ग दिखाता है। सड़कों के आंकड़े या रास्ते यहां नहीं हैं।", ["Roads and highways", "near_station", "near_airport"]],
  [/^(in )?(millions?|billions?|lakhs?( to millions?)?|crores?( to millions?)?|मिलियन|बिलियन)$/, "1 million = 10 lakh. 1 billion = 100 crore.", "1 मिलियन = 10 लाख। 1 बिलियन = 100 करोड़।", ["Counts in millions"]],
];
/** {text: [English, Hindi], first: [lens ids and topic names]} for such words, or null. `q`: what was typed, in lower case. */
export function hintOn(q) {
  const hit = HINTS.find(([re]) => re.test(q.trim()));
  return hit ? { text: [hit[1], hit[2]], first: hit[3] } : null;
}

/** What was typed without the words the map has no data on: "crime rate bihar" → "rate bihar". */
export const withoutNoData = (q) => NO_DATA.reduce((s, [re]) => s.replace(new RegExp(re, "g"), " "), q).replace(/\s+/g, " ").trim();

/** Search entries for initSearch().add(). `projection`: world.json's. */
export function topicEntries(projection) {
  return [
    ...TOPICS.map(([name, hi, sub, also, pick]) => ({ kind: "topic", name, hiName: hi, sub, otherNames: also, asks: name === "Minerals and mines" ? MINES : LIST_TOPICS.indexOf(TOPICS.find((t) => t[0] === name)) >= 0 && !/ (in|of) (?!India)/.test(name) ? also : "", icon: "pedia", size: 0.9, pick })),
    ...regionItems(projection).map((r) => ({ kind: r.beach ? "beach" : r.town ? "town" : "region", name: r.name, hiName: r.hi, sub: r.sub, otherNames: r.also, icon: r.beach ? "r-hydro" : "terrain", size: r.town ? 0.9 : 0.5, x: r.x, y: r.y,
      label: r.beach ? "Beach" : null, asks: asksOf(r), pick: (app) => app.openSite("regions", r.id, { fly: true, focus: true }) })),
  ];
}
