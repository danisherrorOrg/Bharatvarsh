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
