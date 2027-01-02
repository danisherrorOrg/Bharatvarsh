# Hand-made source files

Some publishers can't be downloaded by a script: they serve PDF only or put a bot challenge in front of their files.
Their tables are transcribed here once, checked against the original, and committed, so builds stay repeatable.
A source in `pipeline/sources/` reads each folder and records the original URL and the file's sha256 in its
`data/raw/<id>/manifest.json`.

## `rbi_hsis_2026/`: RBI *Handbook of Statistics on Indian States* 2025-26 (published 30 Nov 2026)

Page: https://www.rbi.org.in/Scripts/AnnualPublications.aspx?head=Handbook%20of%20Statistics%20on%20Indian%20States
(source of the figures: National Statistics Office, MoSPI; base year 2011-12). RBI's file server answers scripts
with a JavaScript bot challenge, so the two PDF tables were opened in a browser on 2026-12-20, their text extracted
(the PDF's ToUnicode maps; the PDF writes some state names in a shifted font: "/DGDNK" is Ladakh, "2GLVKD" Odisha,
":HVW %HQJDO" West Bengal) and copied here, second page only (2019-20 to 2025-26). "-" (not available) is empty.

* `table21_gsdp_current_lakh.csv`: Table 21, Gross State Domestic Product at current prices, ₹ lakh.
  https://rbidocs.rbi.org.in/rdocs/Publications/PDFs/21T_HSI30112026B2176F7EF3CF41DE8C1CE6E29A4D542D.PDF
* `table19_pc_nsdp_current_rupees.csv`: Table 19, per capita Net State Domestic Product at current prices, ₹.
  https://rbidocs.rbi.org.in/rdocs/Publications/PDFs/19T_HSI301120262C92F15AEEF74E37AF1C738D6216C223.PDF

Not in the tables: Dadra and Nagar Haveli and Daman and Diu, Lakshadweep. Jammu & Kashmir from 2019-20 is the
union territory (without Ladakh).

## `mohfw_projections_2020/`: *Population Projections for India and States 2011–2036*

Report of the Technical Group on Population Projections, National Commission on Population, Ministry of Health &
Family Welfare (July 2020): https://nhm.gov.in/New_Updates_2018/Report_Population_Projection_2019.pdf (268 pages).
The PDF's text layer splits many numbers into pieces ("12,|267"), so the one table used was copied by hand on
2026-12-20 and checked (the states and UTs add up to the India row within rounding):

* `table21_population_1march_thousands.csv`: consolidated Table 21 (report pages 259–260), projected total
  population as on 1 March of 2011, 2016, 2021, 2026, 2031 and 2036, persons, in thousands. States on today's
  boundaries (Telangana and Ladakh separate); Dadra & Nagar Haveli and Daman & Diu are separate rows, coded
  `IN-DH/DNH` and `IN-DH/DD` here, and add up to today's IN-DH. "Uttaranchal" is Uttarakhand. The 2011 column is
  the Census count.

## `coal_directory_2025/`: *Coal Directory of India 2024-25* (Coal Controller's Organisation, Ministry of Coal)

Page: https://coalcontroller.gov.in/coal-directory-india. PDF (266 pages):
https://www.coalcontroller.gov.in/files/annual_coal_directories_document/28-11-2025a-stc.pdf

* `table2_3_coal_resources_mt.csv`: Table 2.3, field-wise inventory of geological resources of coal as on 1 April 2025
  (Geological Survey of India), million tonnes, summed over coal type and depth for each state and field. Made on
  2026-12-20 by `parse_table2_3.py` from the PDF's text layer (pypdf, a one-off tool outside the pipeline). Names the
  PDF splits over two lines are joined (`Umrer-Makardhokra`, `Namchik-Namphuk`, `Balphakram-Pendenguru`, `Makum`), and
  the one row that leaves "Proved" blank (Madhya Pradesh, Sohagpur, semi coking, 300-600 m) is read as 0, as the
  state total says. Every state total and the all-India total (400,715.45 Mt) match the table.
* `coalfield_positions.csv`: one point per coalfield of at least 2,000 Mt, from Wikidata (CC0) or, where Wikidata has
  none, the Wikipedia coordinate of the town the field is named after; the URL is on each row. No coordinate could be
  found for Aurangabad, Sonhat and Tatapani-Ramkola, so they are not mapped (the type's description names them).

## `ppac_rr_2026/`: *PPAC Ready Reckoner* FY 2025-26 (Petroleum Planning & Analysis Cell, MoPNG)

PDF: https://ppac.gov.in/download.php?file=rep_studies/1784899305_The_PPAC_Ready_Reckoner_FY_2025%E2%80%9326_Final.pdf
(the state-wise Excel files on ppac.gov.in need a login). Copied on 2026-12-20 from the PDF's text layer:

* `table2_5a_crude_oil_tmt.csv`: Table 2.5A, state-wise crude oil production including condensate, thousand tonnes,
  2019-20 to 2025-26 (onshore states and the three offshore areas). The rows add up to the table's totals (32,170 in
  2019-20, 27,954 in 2025-26).
* `table3_5a_natural_gas_mmscm.csv`: Table 3.5A, state-wise natural gas production, gross, MMSCM (onshore states,
  coal-bed methane states, ONGC's offshore "Mumbai High + Eastern Offshore" and "Private / JVCs" offshore). The rows add
  up to the table's onshore (9,733) and offshore (25,043) totals for 2025-26.
* `field_positions.csv`: where each producing area is drawn: its main field, or the town its fields are run from
  (Wikipedia / Wikidata coordinate; URL and a note on each row).
* `table4_1_refineries.csv`: Table 4.1, each refinery's installed capacity on 1 April 2026 (provisional, MMTPA) and the crude
  oil it processed in 2024-25 and 2025-26 (MMT), with the company group the table files it under. Copied on 2026-12-22. The
  capacities add up to the table's All India 258.1; the processing columns to 268.8 and 271.9, against the table's 268.6
  and 272.0 (each row is rounded). Where each refinery is drawn is in `industry/positions.csv`.

## `mopsw_ports_2025/`: cargo handled at Major Ports, April-March 2024-25 (Ministry of Ports, Shipping and Waterways)

shipmin.gov.in does not answer from here, so the PDF was read from the Internet Archive's capture of
https://shipmin.gov.in/sites/default/files/Report%20Monthly%20Major%20Port%20March%202025.pdf on 2026-12-20.

* `table1_major_ports_cargo_tonnes.csv`: Table 1 (port-wise cargo, tonnes): overseas, coastal and total for April-March
  2024-25, and the 2023-24 total. Syama Prasad Mookerjee Port is kept as its two dock systems (KDS Kolkata, HDC Haldia).
  The ports add up to the table's total (853,568,537 t in 2024-25; 819,004,011 t in 2023-24), and overseas + coastal =
  total on every row.
* `port_positions.csv`: one point per port, Wikipedia or Wikidata (URL on each row); New Mangalore at Panambur.

## `aai_traffic_2025/`: Airports Authority of India, traffic news, Annexure III, March 2025

aai.aero now serves only a JavaScript app, so the PDF was read from the Internet Archive's capture of
https://www.aai.aero/sites/default/files/traffic-news/Mar2k25Annex3.pdf (28 April 2025) on 2026-12-20.

* `annex3c_total_passengers.csv`: Annexure III-C, total passengers (domestic + international) per airport, April-March
  2024-25 and 2023-24, made by `parse_annex3c.py` from the PDF's text layer. 140 airports; they add up to the table's
  grand total (411,784,852 in 2024-25; 376,426,164 in 2023-24).

## `census_subdistricts/`: where each sub-district of 2011 is now

The people of a district made since 2011 are the sum of the census's sub-districts in it (`pipeline/sources/census_subdistricts.py`).
Made on 2026-12-23.

* `lgd_subdistricts.csv`: the sub-districts (tehsils, taluks, mandals, circles) with a 2011 census code and the Local Government
  Directory code of their district, from India Data Portal's copy (https://ckandev.indiadataportal.com/dataset/lgd-codes, ODC-By 1.0).
* `placed.csv`: by hand, the 49 sub-districts that directory gives no 2011 code for, or that moved after the map's borders
  of 2021. `why` names the Wikipedia article whose count the sum then equals, or the reason.
* `published.csv`: the 2011 people of 89 new districts as their Wikipedia articles give them, mostly from the District Census
  Handbooks, read on 2026-12-23. Used to check the sums. Where `exchange_with_2011` names a 2011 district, a sub-district or a group of
  towns was divided, and people move between the new district and the rest of that one until the count is this (Kalimpong's own town;
  Guru Har Sahai, which was under Jalalabad in 2011). Empty: no 2011 count was found (Saitual and Khawzawl).

## `lgd/`: district codes of the Local Government Directory (Ministry of Panchayati Raj)

* `districts.csv`: the 765 districts with their LGD code, state and Census 2011 code, from India Data Portal's copy
  (https://ckandev.indiadataportal.com/dataset/lgd-codes, ODC-By 1.0) on 2026-12-23. The 2011 codes are the publisher's; the
  map does not use them. The directory's own download page (https://lgdirectory.gov.in/downloadDirectory.do) needs a captcha.

## `niti_mpi_2023/`: *National Multidimensional Poverty Index: A Progress Review 2023* (NITI Aayog)

PDF: https://www.niti.gov.in/sites/default/files/2023-08/India-National-Multidimensional-Poverty-Index-2023.pdf

* `districts.csv`: headcount ratio, intensity and MPI of 707 districts for 2015-16 (NFHS-4) and 2019-21 (NFHS-5), from the
  "Overview of Districts" tables. Made on 2026-12-21 by `parse_overview.py` from the PDF's text layer (pypdf, a one-off
  tool outside the pipeline); `pdf_page` is on each row. The districts per state match NFHS-5's 707, and headcount ×
  intensity equals the MPI on every row, within rounding. Assam's table sits hidden under Bihar's page in the text layer;
  Ernakulam's headcount is printed as 0.00%.
* `states.csv`: the same figures for the 36 states and union territories ("Overview of States and UTs", PDF page 64) and
  for India (the snapshot on PDF page 17). Read on 2026-12-23 from the PDF's text layer by the position of each number;
  headcount × intensity equals the MPI on every row, within rounding.

## `nfhs6_2024/`: NFHS-6 (2023-24) state fact sheets (IIPS, May 2026)

PDF: https://www.nfhsiips.in/nfhsuser/assets/National%20Family%20Health%20Survey%20(NFHS-6)%202023-2024%20Fact%20Sheets.pdf

* `states.csv`: stunting and institutional births, NFHS-6 and NFHS-5 totals, for India and the 35 states and union territories surveyed (not
  Manipur). Read on 2027-01-01 from the PDF's text layer (`pdftotext -layout`, a one-off outside the pipeline); `pdf_page` is on each row.
  Checked: the NFHS-5 column equals the NFHS-5 state file's in 69 of 70 figures (Andaman and Nicobar's births: 98.9 here, 99.0 there).

The same PDF's women who worked and were paid in cash are in `state_lenses/nfhs6_women_paid.csv`, read and laid out in the same way on 2027-01-01.

How the volunteer's district file (`pipeline/sources/nfhs6.py`) was checked against the official figures, on 2027-01-01. The district PDFs themselves
are behind a guest form that asks for a name, phone number and e-mail, so they were not opened:

* Chandigarh, Lakshadweep, and Dadra and Nagar Haveli and Daman and Diu, whose tables are in the PDF above too: all equal.
* The NFHS-5 figure on each new sheet against our NFHS-5 table: 1,344 of 1,360 equal. The other 16 are Delhi's North, North East, North West, South,
  South East and South West, and Uttar Pradesh's Mahoba and Mahrajganj: the same figures, each under a neighbour's name. The older sheets have
  the names mixed up; `TRUE_NAME` in `pipeline/sources/nfhs5.py` puts them right and says how it was found. With it all 1,360 are equal.
* Its four tables named "Dadra & Nagar Haveli And Daman & Diu" are the union territory and its three districts, told apart by their NFHS-5 figures.
* It lacks one of the 715 districts surveyed: Puducherry (its parser took it for the union territory's own table).

* `puducherry.csv`: that district, copied on 2027-01-02 from the public table behind Sravan Pallapothu's NFHS dashboard
  (https://github.com/sravanpallapothu/nfhs-public-dashboard, no licence stated; the table's address is `PY_URL` in `pipeline/sources/nfhs6.py`), where it is
  called "Pondicherry". He read IIPS's state compendiums of the same sheets on his own. Checked: in the 691 districts that have one name in
  both tables, all 4,963 figures of the indicators used here are equal. The district is not the union territory: stunting 13.7% against 16.6%.
  The NFHS-5 figures are those of the district's NFHS-5 sheet, because this table does not have what the new sheet prints beside them.
  Full vaccination is blank: the table lacks it for most districts.

## `landslide_atlas/`: districts by exposure to landslides (issue 25)

`exposure_rank.csv` is table 3 (pages 60 and 61) of NRSC/ISRO's *Landslide Atlas of India*, 2023, https://www.isro.gov.in/media_isro/pdf/LandslideAtlas_2023.pdf, read from
the PDF's text layer on 2027-01-01: every rank from 1 to 147 once. Names are as printed; of the states, "Uttaranchal", "J&K" and "Karnatka" are written in full.

## `state_lenses/`: figures that exist for whole states only (issue 25)

Four tables of RBI's *Handbook of Statistics on Indian States*. RBI's server refuses scripts, so on 2027-01-01 they were read through a web page reader, not from
the PDF's text layer, and each was read twice with different questions; both readings gave the same numbers.

* `infant_mortality_2024.csv`: edition 2025-26, table 4 (SRS Bulletin), deaths under one year per 1,000 live births. The smaller states' are of 2022–24.
  https://rbidocs.rbi.org.in/rdocs/Publications/PDFs/4T_HSI30112026F0BCEB4E566B4896AF35CA626413553C.PDF
* `life_expectancy_2019_23.csv`: edition 2024-25, table 7 (SRS Abridged Life Tables 2019-23), years at birth. https://www.rbi.org.in/Scripts/PublicationsView.aspx?id=23456
  The table for 2020-24 (edition 2025-26) was not found at a readable address. Every total lies between the men's and the women's figure.
* `irrigation_2022_23.csv`: edition 2024-25, tables 56 and 54 (Land Use Statistics at a Glance), thousand hectares. https://www.rbi.org.in/Scripts/PublicationsView.aspx?id=23505
  and https://www.rbi.org.in/Scripts/PublicationsView.aspx?id=23503. The states add up to 79,287 and 140,645, the printed All India totals, which also hold the
  territories not listed, are 79,312 and 140,705. The provisional 2023-24 column is not used: Maharashtra's irrigated area goes from 3,095 to 6,496 in it.
* `groundwater_2024.csv`: edition 2024-25, table 107 (Central Ground Water Board), billion cubic metres and per cent. https://rbi.org.in/Scripts/PublicationsView.aspx?id=23556
  The states add up to the All India row (406.19 and 245.63), and each percentage is the one amount over the other, within rounding.
* `nfhs6_women_paid.csv`: see `nfhs6_2024/` above.
* `tourist_visits_2024.csv`: edition 2025-26, tables 13 (visits from India, million) and 178 (from abroad, lakh), Ministry of Tourism. Read 2 January 2027. The states
  add up to 2,948.21 and 208.2; the printed All India figures are 2,948.19 and 208.228. The addresses are in `pipeline/sources/tourist_visits.py`.

## `census_ages/`: men and women by age in the 640 districts of 2011 (issue 25)

* `districts.csv`: Census 2011, table C-14, made on 2 January 2027 from `censusindia.gov.in/census_age.csv` of https://github.com/mihirs16/Census-of-India-2011-Dataset, a copy of
  the Census's tables (the Census's own site dropped our connections). Only the rows of whole districts were kept.
- Checked before the villages and towns were left out: men and women add up to persons, villages and towns to the total, the ages to all ages, and the districts to
  their state and to India (1,210,854,977), all exactly. `pipeline/build/ages.py` also compares the 556 unchanged districts with the population in `counties.json`.

## `metal_mines/`: major metal-mining centres

* `positions.csv`: 19 centres, compiled on 2026-12-21. `position_source` is the page the coordinate comes from (Wikipedia
  or USGS MRDS); `evidence` is a page that says what is mined there. Barbil-Joda is placed at the town of Barbil,
  Panchpatmali at the middle of its South Block lease. Rampura Agucha (zinc) has no reliable published position, so it is left out.

## `climate_2050/`: the climate of the past, now and around 2050 over India (CC BY 4.0)

`grid.json.gz`, made on 2027-01-01 by `make_grid.py` (in the folder; its docstring has the addresses and the licences) from 86 files of the World
Bank's Climate Change Knowledge Portal: for each 0.25-degree square under the map's land, hot days, warm nights, temperatures and rain.

## `built_up/`: the ground under buildings, 1975 to 2020 (CC BY 4.0)

Made on 2027-01-02 by `make_extract.py` (in the folder; its docstring has the addresses, the licence and the method) from ten files of the European
Commission's Global Human Settlement Layer, 30 GB, read in pieces over the net in under a minute. `cities.zip`: a picture of each city, in which
step of five years each spot was first built over. `india.json.gz`: the km² of each year around each city and in each hex. Run it again when
cities.json gets a new city, or the hex grid changes.

## `cru_ts/`: each year's rainfall and temperature over India, 1901-2025 (CRU TS 4.10, ODbL)

Made on 2026-12-22 by `make_rain.py` (in the folder; its docstring gives the file's layout and the checks) from the 210 MB
monthly precipitation file of CRU TS 4.10.

* `annual_rain.csv`: for each 0.5-degree cell with its centre or a corner inside India's official outline (1,311), the sum of
  each year's twelve months in whole mm, 1901 to 2025.
* `annual_temperature.csv` (2026-12-23, the same script on the 165 MB temperature file): each year's mean temperature in °C.

## `industry/`: refineries, steel plants, car plants, cement and textile centres

Made on 2026-12-22 by `make_positions.py` (in the folder; its docstring gives the rules). No open dataset lists India's
factories with positions (OpenStreetMap tags few by product, Wikidata has about a hundred, and the Global Energy Monitor's
steel and cement trackers state no open licence), so the sites are a hand-made list, each checked against Wikipedia:

* `centres_list.csv`: the list: for each site its type, name, state, the English Wikipedia article its position comes from
  (the plant's own where it has a coordinate, else its town's), and an article that must contain a keyword saying what is
  made there (a car plant: its town's name in the maker's article; a cement town: "cement" in the town's article).
  The refineries are the 22 of PPAC's Table 4.1 that are running (Jamnagar's two share a row).
* `positions.csv`: what the script wrote: every row whose position page has a coordinate and whose evidence page has the
  keyword (all 94), with both URLs. Rows that failed were changed by hand (another page) or dropped; dropped: the cement
  towns Maihar, Neemuch, Yerraguntla, Mattampally, Jhinkpani and Dalla, whose articles do not mention cement.

## `mountains/`: peaks and passes of India (Wikidata, CC0)

Made on 2026-12-22 by `make_mountains.py` (in the folder; its docstring gives the rules) from the Wikidata Query Service,
https://query.wikidata.org/. Kept: what lies inside India's official boundary and has an article in the English Wikipedia.

* `peaks.csv`: mountains, hills and volcanoes with a height, highest first. Anamudi's height is from
  https://en.wikipedia.org/wiki/Anamudi (Wikidata gave 2,236 m).
* `passes.csv`: mountain passes and ghats; `elev_m` is empty where Wikidata has none. Corrected by hand (`FIX` in the script, with sources): the
  heights of Shipki La and Umling La, the positions of Shipki La and Tamhini Ghat. Khambatki Ghat is left out: no source has its position.

## `heritage/`: places of worship, forts, palaces, protected monuments and pilgrimage places (Wikidata, CC0)

Made on 2026-12-22 by `make_heritage.py` (in the folder; its docstring gives the rules) from the Wikidata Query Service,
https://query.wikidata.org/, and the English Wikipedia's API (article titles to Wikidata items, and coordinates).

* `corrections.csv`: by hand (2026-12-23), read by `pipeline/sources/heritage.py`: a better `kind` for well-known sites (`shared`:
  several faiths; `leave_out`: a duplicate), a better `lon`/`lat`, and a `note` for the card where tradition names a rival place.
  Each row has its source. A site whose own position is wrong everywhere is shown at its town, and its note says so. The new rows of the Jain, Chishti and Saint Thomas circuits and Haji Ali were
  added to `sites.csv` the same day by the script's rules, without running every query again.
* `built.csv`: read from the same query service on 2026-12-23 for the sites of `sites.csv`: `when` (P571 inception: a year, a
  decade `1650s` or a century `c13`; left empty when Wikidata gives two dates or one before the common era), `style` (P149) and `by`
  (P112 founder, or a dynasty in P2348 time period). Volunteers' data, and Wikidata has it for only 834 of the 7,967 sites; labels
  that name no style ("Hindu temple", "architecture of India") are left out.
  Three years below 100 (Golconda Fort "12") are centuries typed as years; the process step drops them.
* `circuits.csv`: by hand, the eighteen pilgrimage circuits, each with the English Wikipedia article its members are taken
  from: Char Dham, the twelve Jyotirlingas (Vaidyanath at Deoghar and Nageshvara at Dwarka, where tradition names other
  places too), Chota Char Dham, major Shakti shrines (Shakti Peethas and other great goddess temples; Dakshineswar is not a
  Peetha), Sapta Puri, Panch Kedar, Panch Badri (https://en.wikipedia.org/wiki/Sapta_Badri), Panch Prayag, Braj, Ashtavinayak,
  Pancha Bhoota Sthalams, Arupadai Veedu, the Divya Desams, Panj Takht, the Buddhist holy sites in India (Lumbini is in Nepal), the Jain siddhakshetras, the shrines of the Chishti Sufis
  named in https://en.wikipedia.org/wiki/Chishti_Order that have a published position, and the seven churches of Saint Thomas.
* `pilgrimage.csv`: by hand, the members of those circuits (not the Divya Desams) by English Wikipedia title, and with an
  empty `circuit` the other major pilgrimage places that must be on the map. `name` and `kind` replace Wikidata's where given
  (`place`: a sacred town, confluence or hill; a temple without its own article is placed by its town's article, as for
  Jwala Ji at Jawalamukhi, Bahuchara Mata at Becharaji and the Bhagavathy Amman temple at Kanyakumari). `lon`/`lat` with
  `position_source` place a member that has no article or no coordinates (Yogadhyan Badri; Triveni Sangam, at the Kumbh
  Mela's coordinates).
* `divya_desams.csv`: what the script read from the table of https://en.wikipedia.org/wiki/Divya_Desam: the number, the
  temple's article, its name and the table's coordinates (several shrines can share a number or an article).
* `unmapped.csv`: the members with no place on the map and why: Bhavishya and Vriddha Badri (no published position), Kshir
  Sagar and Vaikuntha (celestial), Muktinath (in Nepal).
* `sites.csv`: what the script wrote, most Wikipedias first: `kind`, `sitelinks` (Wikipedias with an article), `en` (1 if
  the English Wikipedia has one, or the place is on the pilgrimage list), `asi` (the ASI monument number, P1371), `whs` (1 if
  Wikidata lists it as a World Heritage Site or part of one), `circuits` (space-separated circuit ids) and `listed` (1 if on
  the pilgrimage list or a circuit).

## `national_parks/`: positions of the largest national parks

* `positions.csv`: one point per park, Wikipedia or Wikidata (URL on each row), for the 20 largest parks that are not
  World Heritage Sites. `park` is the name in the Wildlife Institute of India table (`pipeline/sources/national_parks.py`).
  Wikipedia puts Gangotri at 31.63 N, inside Tibet, so Wikidata's point is used.

## `osm_national_highways/`: National Highway numbers (© OpenStreetMap contributors, ODbL 1.0)

* `highways.csv`: the centre, to 0.01°, of each OpenStreetMap road whose `ref` is a current National Highway number.
  Made in December 2026 by `make_highways.py` from the Overpass API (https://wiki.openstreetmap.org/wiki/Overpass_API).

## `city_maps/`: the ground and landmarks of the illustrated city maps (Overture Maps and OpenStreetMap, ODbL 1.0)

* `<city>.json`: streets, railways, water, walls, parks, chosen buildings and heights of the first sixteen cities, in metres of the picture. Made in December
  2026 by `make_city_maps.py` from Overture Maps' release 2026-12-16.0 (https://docs.overturemaps.org/) and the Terrain Tiles. The script needs
  pyarrow and shapely, so it is a one-off tool, not part of the pipeline: `fetch <folder>`, then `make <folder> [city …]`.
* `landmarks.json`: written by hand. Positions are of the buildings in OpenStreetMap; `size` is how wide the drawing is, in metres of the map;
  `art` names the drawing in `web/js/ext/cityMap/art/`. Each fact is in our own words from the Wikipedia page in `source`, read in December 2026;
  a place without one has `null`. After a change of `size` or position run `make` again (it clears the houses around a drawing).
* `more_places.json` and `more_<state>.json.gz`: the same for the other 453 cities, chosen by rule. `choose_places.py` picks the frame, the old
  town and up to twelve places a city from OpenStreetMap and the Overture places in the extract, Wikidata and our heritage list; `name_places.py`
  adds the drawing and the Hindi name, word by word from `hindi_words.txt` (null when a word is not in it). Then `make <folder> <city …>` and
  `bundle <folder>`, which packs the ground by state.
* `corrections.json`: what a reading of all 453 maps on 25 December 2026 found wrong in that choice, city by city: moved frames, places dropped,
  fields changed, and known sights added with a fact from a Wikipedia article. Their position is Wikidata's or, where that is missing or wrong (the
  Vishnupad Temple in Gaya was 18 km off), OpenStreetMap's; `item` is then `osm:<city>:<name>`. **To correct a place, write it here**
  and run `correct_places.py`, which applies the file to `more_places.json` and fills in Hindi names; it gives the same answer however often it is run.
  A year is told only when it is confirmed in the place's Wikipedia article (`how`: founded, opened or built). Then `make` and `bundle` as above
  (`fetch` first where the frame moved), and `python -m pipeline fetch city_maps`, `process city_maps` and `build city_maps`.

## `water_bodies/`: lakes and rivers of India

Two extracts made on 2026-12-21 by `make_water_bodies.py` (in the folder; its docstring gives the rules) from about 1 GB of
downloads. Coordinates are whole 1/10,000 degrees: each line starts with a position, then steps.

* `lakes.csv`: water bodies of 10 hectares or more inside India's official boundary. Positive ids are HydroLAKES v1.0
  (CC BY 4.0, https://www.hydrosheds.org/products/hydrolakes); negative ids are lakes and reservoirs only OpenStreetMap has.
  `name_source` says where the name is from: `osm`, `wikidata` (CC0), `hydrolakes`, or `hand` (`NAMES` in the script).
  A `volume_mcm` or `depth_m` that is not given is empty.
* `figures.csv`: by hand (2026-12-23): the published area of lakes whose outline above is only a part of them (Tehri, Sardar Sarovar,
  Gobind Sagar, Vembanad, Loktak), or show it at its dry season size (Wular, Chilika), from the Wikipedia page in `source`. `pipeline/build/water_facts.py` reads it.
* `rivers.csv`: OpenStreetMap ways of class "river" (ODbL, © OpenStreetMap contributors), from Geofabrik's snapshot of
  1 January 2021, https://download.geofabrik.de/asia/india/india-210101-free.shp.zip, joined by name.

HydroRIVERS was not used: its licence does not allow the data to be handed on as a file of its own.
* `dams.csv`: dams and barrages in India: Wikidata's (CC0; ids `Q…`), and OpenStreetMap's that Wikidata lacks (ODbL; ids `osm…`).
  `lake` is the `id` in `lakes.csv` of the water at the dam, `river` the river crossed (Wikidata's, else the longest one in
  `rivers.csv` within 500 m). Heights over 261 m were altitudes and are left empty; Tehri's is from
  https://en.wikipedia.org/wiki/Tehri_Dam. Idukki Dam is on the Periyar (https://en.wikipedia.org/wiki/Idukki_Dam), not the
  Cheruthony as in Wikidata: changed by hand on 2026-12-23. `building` 1 = under construction according to Wikidata.

Canals and waterfalls, made on 2026-12-22 by `make_canals.py` (in the folder; its docstring gives the rules) from Geofabrik's
India snapshot of 21 December 2026 (ODbL, © OpenStreetMap contributors), with a few waterfall heights from Wikidata (CC0):

* `canals.csv`: every named canal of 20 km or more of mapped course inside India, its pieces joined by name (318).
* `waterfalls.csv`: every named waterfall inside India (462); `height_from` says whether a height is OpenStreetMap's or
  Wikidata's. The pipeline leaves out 22 whose name only describes a fall ("10m falls", "small Waterfall").

## `river_lengths/`: how long the great rivers are

`lengths.csv`: the full length of 38 rivers, source to mouth, from the Wikipedia page in `url` (read on 23 December 2026). Sources
differ by some percent on most rivers. `pipeline/build/river_lengths.py` puts them on the map's rivers, whose own lengths are only
those of the mapped pieces. The Barak's is the length to its split into the Surma and the Kushiyara.

`about.csv`: for the same rivers, where each starts and ends, the Indian states and union territories it crosses from source to mouth,
and its main tributaries, from the Wikipedia page in `url` (read on 23 December 2026). The Hindi is ours. Read by `pipeline/build/water_facts.py`.

In `water_bodies/rivers.csv` and `dams.csv` OpenStreetMap's and Wikidata's "Subarnarheka" was corrected by hand to Subarnarekha
(https://en.wikipedia.org/wiki/Subarnarekha_River). The Kaveri's states in `about.csv` are those it runs through, not those of its basin.

## `ramsar/`: wetlands of international importance

`sites.csv`: 87 of the 103 Ramsar sites of Wikipedia's *List of Ramsar sites in India* (https://en.wikipedia.org/wiki/List_of_Ramsar_sites_in_India,
read on 23 December 2026: name, state, area, year). `position_source` says where the position is from: the Ramsar Sites Information Service's
summary, or the outline this map has of the same place. 16 are left out because no position was found.

## `nature/`: forests, protected areas, zoos and gardens (OpenStreetMap) and wild animals (GBIF)

Made on 2026-12-22 by `make_nature.py` (in the folder; its docstring gives the rules). "In India" means inside India's official
outline. Coordinates of outlines are whole 1/10,000 degrees, as in `water_bodies/`: each ring starts with a position, then
steps; rings are joined with `|`.

* `protected_areas.csv`, `forests.csv`, `zoos.csv`: from Geofabrik's India snapshot of 21 December 2026,
  https://download.geofabrik.de/asia/india/india-261221.osm.pbf (1.7 GB; ODbL, © OpenStreetMap contributors), read with
  pyosmium (a one-off tool outside the pipeline: `uv run --with osmium`). Overpass was not used: its public servers were
  overloaded on the day. `kind` in `protected_areas.csv` is read from the name, `protection_title` and `designation` tags
  (`DESIGNATIONS` in the script); `reserved` in `forests.csv` is 1 for a reserved or protected forest.
* `wildlife.csv`, `datasets.csv`: GBIF occurrences (https://www.gbif.org/developer/occurrence), queried through the API:
  one row per animal, place (0.01°) and dataset, with the number of records and the newest year; and the datasets with
  their publisher and licence. Only CC0 1.0 and CC BY 4.0 records are used; CC BY asks for the credit in `datasets.csv`.

## `transport/`: railway stations, metro systems, ports and harbours

Made on 2026-12-22 by `make_transport.py` (in the folder; its docstring gives the rules) from Geofabrik's India snapshot of
21 December 2026 (ODbL, © OpenStreetMap contributors) and the Wikidata Query Service (CC0). "In India" means inside India's
official outline. Coordinates of lines are whole 1/10,000 degrees: a position, then steps; parts joined with "|".

* `stations.csv`: Wikidata's stations with an Indian Railways code (P5696), a position and an English Wikipedia article, with
  the number of Wikipedia editions that have an article on each (`sitelinks`), most first.
* `metro_lines.csv`: every route relation of a metro, light rail or monorail (and the Delhi–Meerut RRTS, which OpenStreetMap
  tags as a metro), one row per line of a network; `length_km` is the longest single route of the line (one direction).
* `metro_stations.csv`: stations tagged station=subway, light_rail or monorail, with their network tag.
* `harbours_osm.csv`: named ports, harbours and fishing harbours of OpenStreetMap (`DROP` in the script lists five names
  taken out by hand: a business, a shop, a town, an archaeological site and a nameless "city harbour").
* `harbours.csv`: `harbours_osm.csv` and the ports of Wikidata that OpenStreetMap lacks (`source` says which); the pipeline
  reads this one.

## `services/`: where the nearest hospital, station, airport and port are

Made on 2027-01-01; the docstring of each script gives its rules. Positions are Wikidata's (CC0), the hospitals' OpenStreetMap's (ODbL).

* `stations.csv` (`make_stations.py`): every station with an Indian Railways code, with or without a Wikipedia article, that is not closed or being built.
* `airports.csv` (`make_airports.py`): airports with 1,000 passengers or more in AAI's table of 2024-25, without those that lost their flights and with
  the seven opened since; `since` is the page that says so.
* `hospitals.csv` (`make_hospitals.py`): where OpenStreetMap has a hospital or a Community Health Centre, positions only, from the extract of
  9 October 2026 on the Humanitarian Data Exchange (Geofabrik's own server drops the connection from the cloud).
* `seaports.csv`: four ports that `transport/harbours.csv` lacks, by hand.

## `capitals/`: capitals of the states and union territories

* `capitals.csv`: one row per capital of each of the 36 states and UTs, from Wikipedia's *List of state and union
  territory capitals in India* (https://en.wikipedia.org/wiki/List_of_state_and_union_territory_capitals_in_India,
  read 2026-12-22, revision 1392334954). `role` is `capital`, `summer`, `winter` (a winter capital, or the seat of the
  legislature's winter session: Nagpur, Belagavi), `joint` (Kargil) or `legislature` (Porvorim, Goa's assembly seat).
  A state's first row is its main capital. Positions are GeoNames points (the same as `geonames_cities`) or, for the
  four places GeoNames' list lacks (Dispur, Porvorim, Gairsain, Kavaratti), the coordinates on their Wikipedia
  pages; the URL is on each row. Chandigarh is listed three times: for Punjab, Haryana and the UT itself.
  Port Blair is written Sri Vijaya Puram, its name since September 2024.

## `hindi_names/`: Hindi names of places

Made on 2026-12-22 by `make_hindi_names.py` (in the folder; its docstring gives the rules) from the Hindi labels of the Wikidata Query
Service (CC0). Labels not in Devanagari are left out, and so are words in brackets.

* `districts.csv`: India's districts (Wikidata's Q1149652) with the ISO code of their state; "ज़िला" at the end is taken off.
* `places.csv`: stations, peaks, passes, dams, waterfalls, heritage sites, parks and zoos of the other extracts, by Wikidata id, and towns
  by GeoNames id.
* `rivers.csv`: rivers by their English name; a name whose rivers have different Hindi names is left out.

## `cyclones/`: names and notes of the cyclones

- `storms.csv`: IBTrACS storm id, name in English and Hindi, and for the well known ones a note in both languages with the page it was read from
  (English Wikipedia, 1 January 2027). Five storms from before names were given carry the name they are known by. IBTrACS's double names
  (`MAHASEN:VIYARU`) are cut to the one in use. `pipeline/build/cyclones.py` fails if a storm with a name is missing here.

## `plfs_2025/`: work figures of the states

- `states.csv`: percentages from the annual report of the Periodic Labour Force Survey, January to December 2025 (National Statistics Office, read
  1 January 2027; the address of the PDF is in `pipeline/sources/plfs.py`). Usual status (principal and subsidiary), villages and towns together.
  Taken from the PDF's text layer with `pdftotext -layout`: table 16.0 (labour force), 17.0 (people at work) and 18.0 (unemployment) for ages 15 and
  over, 18.0 for ages 15 to 29, table 8 (schooling: graduates and higher, ages 15 and over, read 2 January 2027), and table 27 (industry of the people at work: farming, forestry and fishing; factories).
- Checked: the shares of tables 8 and 27 add up to 100 in every state, and unemployment is 1 − people at work ÷ labour force within the rounding of the
  tables. `pipeline/sources/plfs.py` repeats the second check on every run.

## `eras/`: India's history in sixteen eras

* `eras.json`: the texts in English and Hindi, in our own words, and the realms of each era with outlines in longitude and latitude. The outlines were
  drawn by hand on 1 January 2027 from what the Wikipedia pages named in `src` (and the page of each realm) say of its extent: rivers, towns and neighbours. No map was
  traced, and the historical-basemaps data (GPL-3.0) was not used. `sure` says how well an outline is known. `sites` are ids of heritage.json and
  wonders.json that belong to the era but have no date in Wikidata. `site_eras.csv` names the era of dated sites that the date alone would file wrongly. `pipeline/build/eras.py` turns it into `eras.json`.

## `place_facts/`: written facts about the best known places

* `facts.csv`: one fact a row, in English and in Hindi, in our own words, with the page it was read from (mostly the place's English
  Wikipedia article; read 2026-12-23). `layer` and `id` are the place's, as in a `#site=` link. Where a page contradicts itself, the fact
  is left out. `pipeline/build/place_facts.py` turns it into `place_facts.json`.

## `language_words/`: which recording is used for each word

* `words.csv`: one row a word of a language: its ISO 639-3 code, the word (`state:TS` is the name of a state), its spelling, its sound in Latin
  letters and the file on Wikimedia Commons. Found on 1 January 2027 by asking Lingua Libre's query service (https://lingualibre.org/sparql) for
  the usual word, in its own script. Of several recordings the one whose speaker has most of the words was taken, so that a language is
  mostly one voice. Languages with few recordings have other words instead. The Latin spellings and meanings are ours; no speaker has checked them.
* Searched and not found (no recording at all): Mizo, Khasi, Dogri, Rajasthani, Marwari, Awadhi, Magahi, Sindhi, Kurukh. Kashmiri has one recording, whose
  meaning could not be confirmed, so it is left out.

## `city_growth/`: people of cities in 2001

* `cities_2001.csv`: read on 2027-01-01 from the tables of City Population (CC BY 3.0, https://www.citypopulation.de/en/help/termsofuse/), one page for
  each state, which give the census counts of 1991, 2001 and 2011 (the page is on each row). Only rows whose count of 2011 equals `population` in
  cities.json to the last person were taken. Not there: Ranchi and Chandigarh (another count of 2011), Vasai-Virar and Greater Noida (none of 2001).

## `people_1901/`: people of districts and states since 1901

* `districts.csv` (640 districts of 2011) and `states.csv` (India, 36 states and territories): the twelve censuses from 1901 to 2011, made on 2027-01-02 by
  `make_tables.py` (in the folder; its docstring has the addresses) from a copy of the Census of India's table A-2. An empty field is "N.A." in the table.
* Checks: the 556 districts that are the same today have the people of 2011 and the growth since 2001 of our own Census tables, every one. The districts add up
  to India's count in 1971, 1991, 2001 and 2011, and the states in every census from 1941. The tables of 37 districts in the English Wikipedia, which cite the
  Census, have 419 counts: 417 are the same, and Nadia and Murshidabad differ by about 1,000 in 1941.
* The states add up to 21,599 people fewer than India in 1901, 70,744 fewer in 1911, 16,456 more in 1921 and 8,240 more in 1931; the reason is not known.

## Corrections made by hand (January 2027)

Each row has the page it was checked against in `source`.

* `dates.csv` in `heritage/`: dates and builders of monuments that Wikidata has wrong ("-" empties a field, an empty field leaves it).
* `districts.csv` in `heritage/`: the district of sites by a border that the district outlines put on the wrong side, from the site's own Wikidata item or article.
* `dam_fixes.csv` in `water_bodies/`: dams whose river, state, district, position or height was wrong, dams that were missing, and doubles to leave out.
* `area_fixes.csv` in `nature/`: protected areas with a wrong name, kind or state.
* `list.csv` in `national_parks/`: the national parks of https://en.wikipedia.org/wiki/List_of_national_parks_of_India with their states, the
  outline on this map (`map_id`, OpenStreetMap) or else a position (Wikidata, CC0). Pench is one row with two states; India counts it twice.
