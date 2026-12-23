// The parks and sanctuaries of the map that are, or are a part of, one of India's tiger reserves: OpenStreetMap often has only the
// park. The 58 reserves, their year and the parks they are made of: https://en.wikipedia.org/wiki/Tiger_reserves_of_India
// (read in December 2026). No DOM: tests/test_nature_js.py checks that every name is on the map.
export const RESERVES = 58;
// Area of nature.json by name: [the reserve, its first year under Project Tiger]
export const TIGER_RESERVES = {
  "Bandipur National Park": ["Bandipur", 1973], "Jim Corbett National Park": ["Corbett", 1973], "Kanha National Park": ["Kanha", 1973], "Manas National Park": ["Manas", 1973],
  "Melghat WLS": ["Melghat", 1973], "Gugamal National Park": ["Melghat", 1973], "Betla National Park": ["Palamau", 1973], "Ranthambhore National Park": ["Ranthambore", 1973], "Simlipal National Park": ["Similipal", 1973],
  "Periyar National Park": ["Periyar", 1978], "Sariska National Park": ["Sariska", 1978], "Buxa National Park": ["Buxa", 1982], "Buxa WLS": ["Buxa", 1982], "Nagarjuna Sagar-Srisailam WLS": ["Amrabad", 2014],
  "Dudhwa National Park": ["Dudhwa", 1987], "Kishanpur WLS": ["Dudhwa", 1987], "Valmiki National park": ["Valmiki", 1989], "Pench National Park": ["Pench (Maharashtra)", 1998], "Pench WLS": ["Pench (Madhya Pradesh)", 1992],
  "Bandhavgarh National Park": ["Bandhavgarh", 1993], "Panna National Park": ["Panna", 1994], "Satpura National Park": ["Satpura", 1999], "Bori WLS": ["Satpura", 1999],
  "Kaziranga National Park": ["Kaziranga", 2008], "Mudumalai National Park": ["Mudumalai", 2008], "Nagarahole National Park": ["Nagarhole", 2008],
  "Chandoli National Park": ["Sahyadri", 2009], "Koyna Wildlife Sanctuary": ["Sahyadri", 2009], "Biligiri Ranganatha Swamy Temple (BRT) Wildlife Sanctuary": ["Biligiri Ranganatha Temple", 2010],
  "Mukundra Hills NP": ["Mukundra Hills", 2013], "Nawegaon National Park": ["Nawegaon-Nagzira", 2013], "Nagzira WLS": ["Nawegaon-Nagzira", 2013], "Bor WLS": ["Bor", 2014], "Orang National Park": ["Orang", 2016],
  "Srivilliputhur Grizzled Squirrel Wildlife Sanctuary": ["Srivilliputhur-Megamalai", 2021], "Megamalai WLS": ["Srivilliputhur-Megamalai", 2021], "Ramgarh Vishdhari WLS": ["Ramgarh Vishdhari", 2022], "Ranipur WLS": ["Ranipur", 2022],
  "Noradehi WLS": ["Veerangana Durgavati", 2023], "Veerangana Durgavati Wildlife Sanctuary": ["Veerangana Durgavati", 2023], "Guru Ghasidas National Park": ["Guru Ghasidas-Tamor Pingla", 2024], "Tamor Pingla WLS": ["Guru Ghasidas-Tamor Pingla", 2024],
  "Ratapani Wildlife Sanctuary": ["Ratapani", 2024], "Madhav National Park": ["Madhav", 2024],
};
/** The reserves in Hindi. */
export const RESERVES_HI = {
  Bandipur: "बांदीपुर", Corbett: "कॉर्बेट", Kanha: "कान्हा", Manas: "मानस", Melghat: "मेलघाट", Palamau: "पलामू", Ranthambore: "रणथंभौर", Similipal: "सिमलीपाल", Periyar: "पेरियार", Sariska: "सरिस्का", Buxa: "बक्सा", Amrabad: "अमराबाद",
  Dudhwa: "दुधवा", Valmiki: "वाल्मीकि", "Pench (Maharashtra)": "पेंच (महाराष्ट्र)", "Pench (Madhya Pradesh)": "पेंच (मध्य प्रदेश)", Bandhavgarh: "बांधवगढ़", Panna: "पन्ना", Satpura: "सतपुड़ा", Kaziranga: "काज़ीरंगा", Mudumalai: "मुदुमलाई",
  Nagarhole: "नागरहोल", Sahyadri: "सह्याद्रि", "Biligiri Ranganatha Temple": "बिलिगिरि रंगनाथ मंदिर", "Mukundra Hills": "मुकुंदरा हिल्स", "Nawegaon-Nagzira": "नवेगांव-नागझिरा", Bor: "बोर", Orang: "ओरांग",
  "Srivilliputhur-Megamalai": "श्रीविल्लिपुथुर-मेगामलाई", "Ramgarh Vishdhari": "रामगढ़ विषधारी", Ranipur: "रानीपुर", "Veerangana Durgavati": "वीरांगना दुर्गावती", "Guru Ghasidas-Tamor Pingla": "गुरु घासीदास-तमोर पिंगला", Ratapani: "रातापानी", Madhav: "माधव",
};
/** [reserve, year] of a protected area, or null. */
export const tigerReserveOf = (name) => TIGER_RESERVES[name] || null;
