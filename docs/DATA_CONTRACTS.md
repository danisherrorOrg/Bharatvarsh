# Data contracts (v2)

The pipeline (Python) and the browser (web/js) agree on these files in `web/data/`. Change a contract here first, then on
both sides. All coordinates are **map km**: Albers equal-area (spherical; India parameters: standard parallels 12°N and 28°N,
origin 20°N 82°E), origin top-left, y **down** (see `pipeline/core/geo.py`). The map is the projected rectangle that
encloses the lon/lat window `MAP_BBOX` = lon 66–99°E, lat 5–38°N.
Per-cell arrays have length `grid.cols * grid.rows`, with index `row * cols + col` (pointy-top, odd-r layout, see
`pipeline/core/hexgrid.py` ⇄ `web/js/hex.js`). `null` always means "no data". Never write `0` as a stand-in for "unknown".

## Pipeline conventions

* **Sources** (`pipeline/sources/*.py`) are discovered automatically: any `Source` subclass with `info = SourceInfo(...)`.
  `process()` returns a dict. It may include `"vintage"` (str) and `"_files"` (list of raw-file paths relative to
  `data/raw/<id>/` that this processing actually used; the Almanac cites only those).
* **Builders** (`pipeline/build/*.py`) are discovered automatically: a module with `REQUIRES`, `PRODUCES` and `build()`.
  They run in dependency order. Interims made by builders start with `_`. Helpers without `build()` (e.g. `economy.py`) are fine.
* The **`_world` interim** (made by `world`) holds: `grid`, `projection` (`MapProjection` kwargs), `owner`, `county`,
  `county_samples` (7 district indices per Indian cell, `[]` for other cells; sample 0 = centre), `states` (state/UT code
  list, same order as world.json states), `counties` (district code list), `water`, `cover`, `pct` (same as world.json).
  Builders that need to know whether a cell is land must use `owner[cell] >= 0`.
* **Pending (transitional).** `PENDING` in `pipeline/sources/__init__.py` and `pipeline/build/__init__.py` lists the
  sources and builders waiting for a replacement (none now), with the `TODO.md` phase that brings it. With no names, `fetch`/`process`/`build` (and `all`) skip them,
  `sources.json` leaves them out, and `pipeline check` reports a missing output of a pending builder as a NOTE.
* Python is **standard library only**. Downloads go through `Source.download()` (or `Source.download_prefix()` for the
  leading block of a big sorted file), which cache them and record provenance in `data/raw/<id>/manifest.json`;
  `Source.discard(rel_path)` forgets a cached file that turned out to be bad. All three wrap `core.fetch`.
* Under `--offline` (`core.fetch.OFFLINE`, `Source.offline`) sources skip discovery requests and use the newest complete
  cached data; a download of a file that is not cached raises `OfflineError`.
* **Builder checks.** Any module in `pipeline/build/` may define `check(web_dir: Path) -> list[(level, message)]`, level one
  of `PASS`, `NOTE`, `WARN`, `FAIL`. `pipeline check` discovers and runs them after its own checks (section "builder
  checks", each line prefixed with the module name), so a new builder never edits `pipeline/check.py`. Rules: read only
  `web_dir` (tests point it at a tiny synthetic dataset); report a **missing output as a NOTE** (never WARN/FAIL: the unit
  tests run every discovered check against a dataset without your files); a check that raises is reported as a FAIL.
  Validate your file's shape against this document (keys, types, null rules, cell ranges against world.json) and add a
  short data-quality summary (counts, coverage) as PASS/NOTE lines.

## What a full India build must contain

`pipeline check` FAILs when the files are well formed but are not all of India (`check_india`; the figures are in `check.INDIA`):

* every web file a builder PRODUCES exists and holds data (a pending builder's file excepted), and none is hollow: at least
  200 resources, 1,200 road and rail links, 13 ports, 75 airports, 75 wonders, 10,000 lakes, 1,000 rivers, 800 dams, every lens of the table below;
* 28 states and 8 union territories, by name; 736 district records (735 districts, one of them split in two, see world.json
  `counties`); between them the districts' `census_2011` names all 640 districts of 2011;
* the Census 2011 population, 1,210,854,977, exactly in nation.json and within 1,000 people as the sum of states.json and
  of counties.json; the same for the 2026 projections (within 20,000) and for Food, Production, Science and Culture, and
  for the states' `jobs`, `employed`, `workers` and `households`; each state's literacy is 50–100%; each
  state's population is the sum of its districts'; the districts' urban, SC and ST shares average to the nation's;
* `gdp` equals `yields.gold` everywhere; `nation.gdp` is the sum of the `gdp` of the `gdp_states` states that report
  `gdp_year`, and lies in ₹250–700 lakh crore; each state's `pc_nsdp` × `population_2026` is 0.7–1.05 of its `gdp`; only
  DH and LD have no `gdp`; at least 30 states report `gdp_year`; `currency` is `INR`;
* 468 cities (298 urban agglomerations and 170 towns), each of at least 1 lakh people and on a hex of its own state (but for
  Puducherry, whose hex is drawn as Tamil Nadu), Delhi alone the `capital`, every district's `cell` in its own state (but for Diu, Mahe,
  Puducherry and Yanam), `metro` true for the urban agglomerations only;
* the two district records without census data have null in every census, survey and index column; no other column is null
  for more than 20 districts (`city` excepted) or 0 throughout; no lens is null on more than 10% of land hexes, and elevation
  is known for 99% of them, the highest between 4,500 and 8,600 m;
* the Indian land hexes add up to India's area, 32,87,263 km² (https://www.indexmundi.com/india/geography_profile.html),
  within 0.5% (25 hexes). With the boundary rule (world.json) this fails a build whose outline has lost territory.

## world.json

```jsonc
{
  "version": 2,
  "grid": {"radius": 16, "cols": 136, "rows": 157},
  "width": 3733.6, "height": 3730.1, "margin": 0,
  "projection": {    // required. map km ⇄ lon/lat. x_albers = x + min_x - margin, y_albers = max_y + margin - y
    "min_x": -1810.4, "max_y": 2064.4, "margin": 0,
    "albers": {"lat1": 12, "lat2": 28, "lat0": 20, "lon0": 82}   // degrees; sphere of radius 6371.0088 km
  },
  "owner":  [int],   // -1 water, -2 foreign land (Pakistan, China, Nepal, Bangladesh, Sri Lanka…), >=0 index into states
  "county": [int],   // index into counties (districts), -1 if none
  "elev":   [int],   // metres. Land: mean of land samples only. Water: mean of the hex's ETOPO samples below sea
                     // level (its depth, <= 0); lakes: min(mean, 0). null where ETOPO has no samples (a few sea hexes at the
                     // map's edge)
  "elev_max": [int], // optional: metres, the highest land sample in the hex (0 for water); the art uses it for snow
  "water":  [int],   // 0 land, 1 ocean, 2 coast (next to land or shallower than 200 m), 3 lake (incl. coastal lagoons)
  "relief": [int],   // 0 flat, 1 hills, 2 mountains, 3 peaks (alpine). 0 for water. A hex whose lower 60% of land
                     // samples is flat lowland (spread < 60 m, under 400 m) is eased one class (valley floors)
  "cover":  [int],   // land-cover id (see tables.cover). 0 = none (water, foreign land). null = Indian land without
                     // land-cover samples (Lakshadweep: its islands are smaller than the sample spacing)
  "pct": {           // share of the cell's land samples, 0..100 ints (Indian cells; 0 elsewhere; null where cover is null)
    "forest": [int], "crop": [int], "pasture": null, "grass": [int], "shrub": [int],
    "wetland": [int], "developed": [int]
  },
  "tables": {
    "water":  [{"id": 0, "name": "Land"}, {"id": 1, "name": "Ocean", "color": "#1b4266", "rule": "..."}, ...],
    "relief": [{"id": 0, "name": "Flat", "rule": "..."}, ...],
    "cover":  [{"id": 1, "key": "forest_deciduous", "name": "Broadleaf forest", "color": "#4f7a35", "worldcover": [10], "rule": "..."}, ...],
    "notes":  {"water": "...", "relief": "...", "cover": "..."}
  },
  "states":   [{"code": "IN-UP", "abbr": "UP", "name": "Uttar Pradesh", "type": "state"}],   // all 36 states/UTs
  "counties": [{"code": "76128533B75548370501185", "name": "Ashoknagar", "state": "IN-MP"}], // all 736 district records
  "rivers":   [{"name": "Ganga", "rank": 3, "pts": [x0, y0, x1, y1, ...]}]   // clipped to the map; lake centrelines only where they cross land hexes
}
```

* **`states`**: the 36 states and union territories, sorted by name. `code` is the ISO 3166-2:IN code, `abbr` its part
  after `IN-`, `type` is `"state"` or `"ut"`. Every state/UT owns at least one hex (small UTs and island groups are forced
  onto the map, see `tables.notes.water`).
* **Names** of `states` and `counties` (and of the rows of states.json and counties.json) are today's official ones
  (`pipeline/build/official_names.py`): Keralam, Prayagraj. Inside the pipeline the boundary file's own names are used.
* **`counties`**: the 735 districts (geoBoundaries ADM2, 2021) as 736 records, sorted by state code then name. The
  source's one polygon over Gilgit-Baltistan and Pakistan-occupied Kashmir is two records with the same outline,
  "Gilgit-Baltistan (no district data)" in Ladakh (code = its shapeID) and "Pakistan-occupied Kashmir (no district
  data)" in Jammu and Kashmir (shapeID + `-JK`); a point of the outline belongs to the record of the state whose
  polygon holds it (`india_boundaries.SPLIT_BY_STATE`). A hex's district is the one at its centre point, then any
  district that owns no hex takes the hex of its own state where it covers most of the seven sample points, from a
  district that keeps another (`world.give_districts_a_hex`); `check` NOTEs the districts still without a hex. The key names
  `county` / `counties` come from usaciv and are kept so `web/` needs no renaming; the UI calls them districts. `code` is the geoBoundaries
  shapeID (geoBoundaries carries no LGD codes; Census 2011 figures are matched by outline, see counties.json); `state`
  is the state/UT `code` whose polygon holds the district (four corrected by hand, `india_boundaries.STATE_OVERRIDE`).
* **Boundary rule.** The map must show India's official boundary. `pipeline check` (the world builder's `check()`) FAILs
  unless Gilgit (74.31E, 35.92N), Aksai Chin (79.3E, 35.2N), Tawang (91.86E, 27.59N) and the other `world.BOUNDARY_POINTS`
  (Muzaffarabad, Mirpur, Skardu, Hunza, Shaksgam, Siachen, Demchok, Walong…) fall on Indian land hexes.

Cover ids (fixed): 0 none · 1 forest_deciduous (broadleaf forest) · 2 forest_evergreen (conifer forest) · 3 forest_mixed ·
4 scrub (scrub & desert) · 5 grassland · 6 pasture · 7 cropland · 8 wetland · 9 urban · 10 barren · 11 ice · 12 mangrove.
Dominant cover per cell = the largest group among its ESA WorldCover land samples (permanent water 80 is ignored). A cell
is **urban** if WorldCover built-up (50) ≥ 30% of land samples. Tree cover (10) is conifer (2) at a mean elevation of
2,000 m or more, else broadleaf (1). WorldCover has no mixed-forest or pasture class, so ids 3 and 6 are never written,
and `pct.pasture` is `null` (not measured, not zero). Moss and lichen (100) counts as grassland; mangroves (95) count as `pct.wetland` only.

## cities.json

A list sorted by population, descending: the Census 2011 **urban agglomerations** (UAs) and the **towns outside any
UA** of 1 lakh (100,000) people or more, 298 + 170 = 468 cities (`pipeline/build/cities.py`).

```jsonc
{
  "id": "27-501300000",           // Census 2011 state code + "-" + UA code (UA) or town code (town); unique
  "name": "Mumbai", "full": "Greater Mumbai UA",   // name in use today; the Census 2011 name
  "kind": "ua",                   // "ua" | "town"
  "states": ["MH"], "metro": true, "capital": false,   // states: abbr of the state/UT it lies in. metro: kind == "ua".
                                                       // capital: the national capital (Delhi UA)
  "x": 861.9, "y": 2143.0,        // position of the main town (GeoNames, or POSITION in cities.py), map km
  "cell": 12135,                  // land cell (owner >= 0), unique per city where possible; banners anchor here
  "population": 18394912,         // Census 2011 (1 March 2011)
  "population_2026": 21167025,    // ≈ population × its state's projected growth 2011 → 2026, or null
  "households": 4190812, "employed": 6832935, "workers": 7310492,   // employed = main workers; workers = main + marginal
  "yields": {"food": 60356, "production": 2268331, "gold": 7566125264148, "science": 576088, "culture": 669724},  // any may be null
  "jobs": {"cultivators": 24095, "...": null},   // main workers per industry (nation.json industries)
  "jobs_estimated": true,         // jobs other than cultivators/agricultural labourers are ≈ (see below)
  "literacy": 0.8978, "sex_ratio": 863, "urban_share": null, "sc_share": 0.0722, "st_share": 0.0143, "census_year": 2011,
  "median_income": null, "median_rent": null, "home_value": null, "unemployment": null, "rent_burden": null,  // no Indian source by city, state or district: always null
  "gdp": 7566125264148, "gdp_year": "2024-25",   // ₹ (INR), current prices; Indian fiscal year
  "gdp_estimated": true,          // true = a share of the state's GSDP (by population), ≈
  "gdp_by_industry": null, "gdp_undisclosed": null,   // not published for India: null
  "growth": null, "growth_years": [2011, 2026],      // no city projections: growth is null for cities
  "towns": ["Greater Mumbai", "..."],                // the UA's member towns (Census names), first = main town
  "districts_2011": ["517", "518", "519"],           // Census 2011 district codes the UA lies in (a member town
                                                     // spanning districts, code "000" in the Census, is split
                                                     // over them: census2011.SPLIT_000)
  "district": "76128533B...",                        // the district its main town stands in, by the town's own position
  "counties": ["76128533B..."],                      // world.json district codes under the footprint, sorted
  "footprint": [12135],                              // land cells of the city, sorted (see below)
  "pop_series": null,                                // no yearly series for Indian cities: null
  "ranks": {"population": 1, "gdp": 2, "growth": null,
            "food": 3, "production": 1, "gold": 2, "science": 1, "culture": 1},     // 1 = top; null if value null
  "peers": ["07-500100000", "..."]                   // ids of the 5 cities closest in population
}
```

* **Numbers.** Every count is the Census's own for the UA or town (Primary Census Abstract 2011, source
  `census2011_pca`), except: **jobs** other than cultivators and agricultural labourers are not tabulated for UAs, so the
  city's other main workers are split in the proportions of the urban B-04 main workers of its 2011 district(s),
  weighted by its people in each (≈, `jobs_estimated`); **Gold** is the state's GSDP × the city's share of the
  state's 2011 population (≈, `gdp_estimated`). Food, Production, Science and Culture follow nation.json `yields`.
* **`footprint`**: the banner `cell` plus, for a city of 10 lakh or more (1 ring) or 50 lakh or more (2 rings), the
  neighbouring Indian land hexes that are at least 30% built up (world.json `pct.developed`). Never empty.
* **`ranks`**: rank among all cities, 1 = highest, for `population`, `gdp`, `growth` and each yield key. `null` where the
  value is null; non-null ranks are a permutation of 1..N, ties broken by population. There is no rank for GSDP per person: a
  city's Gold is its state's GSDP per person × its people, so every city of a state has the same.
* **`peers`**: the 5 other cities whose population is closest to this one's, by ratio (|log(p / q)|), nearest first.

**Growth** (states and `nation.nation`): `growth = projected population 2026 / the same table's 2011 figure − 1` (0.1756 =
+17.56%), `growth_years = [2011, 2026]`, from the NCP/MoHFW *Population Projections 2011–2036* (source
`population_projections`): a projection (≈), not a count. Cities have `growth: null` (there are no city projections)
but the same `growth_years`. `check` fails if a state or the nation has no growth while `growth_years` is set.

## states.json

A list in the same order as world.json `states` (all 36 states and union territories), each with the same economic
fields as a city plus `code`, `abbr`, `name`, `type` (`"state"` | `"ut"`), `pc_nsdp` (per capita Net State Domestic
Product, ₹, current prices, same year as `gdp_year`; RBI table 19), `population_2026` (≈ projection),
`growth`/`growth_years` (as above), `ranks: {yieldKey: 1..36}` (1 = largest; null where the yield is null) and
`label: {x, y, angle, size}`. Census figures are the sums of the state's current districts (counties.json), i.e.
Census 2011 on the borders of 2021. Only `population` of Telangana and Andhra Pradesh is the published count on today's borders: the
map's outlines still have in Telangana the mandals (1,90,304 people) that went to Andhra Pradesh in 2014. `mpi_poor` is NITI Aayog's own state headcount (not a mean of districts); `tap_water` and
`latrine` are shares of the state's households, from the houselisting tables of 2010. These three are 0..1, and nation.json `nation`
has them too. `stunting`, `institutional_births`, `clean_fuel` and `sanitation` (0..1, null where missing) are the state's own NFHS-5 fact sheet's
(`nfhs5_districts`), not means of its districts. `gdp` is the state's GSDP (RBI Handbook of Statistics on Indian States, table 21) for
the newest year most states report (2024-25), an earlier year where a state has not reported it (`gdp_year` says
which); `null` for Dadra and Nagar Haveli and Daman and Diu, and Lakshadweep, which RBI does not cover.
`gdp_estimated` is `false` (`null` where `gdp` is). `label` is an optional suggested anchor for the big state name: `angle` in degrees clockwise,
`size` a suggested font height in map km, clamped to 14..110 km. The 14 km minimum can exceed very small UTs, so the
frontend should still clamp or hide those labels.

Also, per state:

```jsonc
"land": {"forest": 0.171, "crop": 0.697, "pasture": null, "grass": 0.075, "shrub": 0.035, "wetland": 0.0,
         "developed": 0.019},   // Telangana; or null (no hexes with land-cover samples)
"energy": {"unit": "MW", "total": 7489, "by_type": {"nuclear": 0, "hydro": 0, "coal_plant": 6700, "solar": 789, "...": 0},
           "sites": {"coal_plant": 4, "solar": 3, "...": 0}, "note": "..."}   // both have every MW type; null if resources.json is missing
```

```jsonc
"capitals": [   // main capital first; every state/UT has at least one (source `capitals`)
  {"name": "Mumbai", "role": "capital", "note": null, "x": 452.3, "y": 1903.4, "cell": 12345, "city": "27-501300000", "district": 361},
  {"name": "Nagpur", "role": "winter", "note": "The legislature's winter session sits here", "x": …, "y": …, "cell": …, "city": "27-500800000"}
]
```

* **`capitals`**: `role` is `capital` | `summer` | `winter` | `joint` | `legislature`. `x`/`y` is the true position
  (map km), `cell` its hex, or for an island with no hex nearby (Kavaratti) the state's nearest hex. `city` is the
  cities.json id whose hexes hold it, or `null` (a capital smaller than 1 lakh people). Chandigarh is the capital of
  Punjab, Haryana and the UT itself, so it lies outside Punjab and Haryana.
* **`land`**: land-cover shares as **0..1 fractions**: the mean of world.json `pct` over the state's cells
  (`owner == index`) that have land-cover samples (`cover > 0`). Keys are world.json `pct` keys.
* **`energy`**: MW summed from resources.json items whose `cell` is in the state, for every resource type with unit
  `MW`; **only the mapped sites above each type's threshold**, so not the state's total capacity; `note` says so.
  A state with no mapped plant has zeros (a real 0 of mapped sites), not `null`.

## nation.json

```jsonc
{
  "vintage": "Census of India 2011, Primary Census Abstract", "year": 2011,
  "gdp_vintage": "RBI Handbook of Statistics on Indian States 2025-26, tables 19 and 21 (current prices); GSDP 2024-25",
  "projection_vintage": "NCP/MoHFW Population Projections 2011-2036 (July 2020), Table 21",
  "currency": "INR",
  "nation": { /* same economic shape as a city; gdp = Σ GSDP of the states that report the year, "gdp_states": 32 */ },
  "yields": [{"key": "food", "icon": "y-food", "emoji": "🌾", "label": "Food", "color": "#7fbf3f",
              "unit": "workers|inr", "industries": ["cultivators", "agri_labourers"], "description": "..."}],
  "industries": {"cultivators": "Cultivators", "...": "..."},   // jobs keys → labels (Census 2011 B-04 groups)
  "gdp_industries": {}
}
```

The yields (`pipeline/build/economy.py`): **Food** = main cultivators + main agricultural labourers (PCA);
**Production** = main workers in mining, manufacturing (household industry included) and construction (B-04);
**Gold** = GSDP in ₹ (unit `inr`); **Science** = main workers in information & communication and finance, real estate
and professional services (B-04 J, K–M); **Culture** = main workers in arts, entertainment and other services,
domestic work included (B-04 R–U, one group in the Census). Main workers worked six months or more in the year before
1 March 2011; all job counts are from 2011.

## lenses.json

Produced by `pipeline/build/lenses.py` from the district columns of counties.json (so it runs after `counties`),
the speakers of each language in `_census_districts` (`c16`, with names from `census2011_c16`), the hex land-cover
shares of `_world`, the CRU CL 2.0 climate grid (`cru_cl2`), CRU TS yearly rainfall (`cru_ts_rain`), and two hazard
interims (`ibtracs_ni`, `usgs_earthquakes`).

```jsonc
{
  "vintage": "Census of India 2011 (houselisting 2010); NFHS-5 and MPI 2019–21; ESA WorldCover 2021; IBTrACS 1990–2025; USGS ComCat",
  "groups": [{"id": "people", "name": "People"}, {"id": "knowledge", "name": "Knowledge"}, {"id": "faith", "name": "Religion"},
             {"id": "language", "name": "Language"}, {"id": "health", "name": "Health"}, {"id": "homes", "name": "Homes"},
             {"id": "farming", "name": "Farming"}, {"id": "climate", "name": "Climate"}, {"id": "land", "name": "Land"},
             {"id": "hazards", "name": "Hazards"}],
  "lenses": [{
    "id": "density", "group": "people", "name": "Population", "icon": "l-people", "emoji": "👥",
    "unit": "people / km²", "format": "int|inr|pct|signed|float|category",   // pct: 0..1 fractions; signed: a change, ≥ −1
    "scale": "log|linear", "domain": [1.8, 1500],   // 2nd-98th percentile of the hex values, computed at build time
    "ramp": ["#..", "..."], "higher_is": "good|bad|neutral",
    "source": "census2011_pca", "description": "...",
    "note": "...",                 // required: the caveat the legend always shows (year of the data, what it does not measure)
    "flat": true,                  // only where every hex shows its district's own figure: the map then draws it without hill shading
    "values": [number|null]        // per cell; null off India's land and where there is no data (never 0 for missing)
  }]
}
```

**Categorical lenses** (`"format": "category"`): each value is an integer index into `categories` (or null);
`"categories": [{"id": "hindu", "name": "Hindu", "color": "#…", "description"?: "…"}]` (≥ 2), `ramp` = the
categories' colours in the same order, `"scale": "linear"`, `"domain": [0, n - 1]` (so the ramp stops land exactly on the
colours). The legend shows swatches (click one to show only it) and tooltips show the category name. `check` enforces all
of this.

**How a hex gets its value.** Each Indian hex has 7 sample points (world.py). A district's 2011 population is spread
over its hexes by its share of sample points; a district no point hits is placed whole on its counties.json `cell`, so
the density lens conserves the census total exactly (`check`: "density conservation"). A district lens (`flat`) gives each
hex the figure of the district that holds most of it (world.json `county`), never a mean of neighbours, so that a district
is one colour and the legend is true for it. Climate lenses are the mean of the CRU grid cells (10′) under the
hex's 7 sample points. Land lenses are the hex's own WorldCover shares; hazard lenses count
events within 100 km of the hex centre (0 is a real zero on land).

**The lenses** (ids are a contract with the frontend: URLs, the lens dock's defaults `density, literacy, religion`,
the yield reports and the advisors' `DISTRICT_LENS`). Each comes from the counties.json column of the same key unless said:

| id | group | format | source | values |
|---|---|---|---|---|
| `density` | people | `int`, log | `census2011_pca` | people per km² of land, 2011 |
| `decadal_growth` | people | `signed` | `census2011_a02` | population change 2001 → 2011 on 2011 borders |
| `urban`, `sc`, `st` | people | `pct` | `census2011_pca` | urban, Scheduled Caste, Scheduled Tribe share of people |
| `sex_ratio` | people | `int` | `census2011_pca` | females per 1,000 males |
| `literacy` | knowledge | `pct` | `census2011_pca` | literates among people aged 7+ |
| `religion` | faith | `category`: `hindu, muslim, christian, sikh, buddhist, jain, other_religions` | `census2011_c01` | the religion with most people in the district ("not stated" never wins) |
| `hindu`, `muslim`, `christian`, `sikh`, `buddhist` | faith | `pct` | `census2011_c01` | share of people |
| `language` | language | `category`: the languages largest in ≥ 15 hexes or of the Eighth Schedule, then `other_languages` (always last) | `census2011_c16` | the language with most speakers summed over the hex's district parts |
| `other_language` | language | `pct` | `census2011_c16` | share of people whose language is not their district's main one |
| `main_crop` | farming | `category`: the `KINDS` of `farming.py` | `des_apy` | the main crop kind of the district(s) covering most of the hex's land |
| `crop_rice`, `crop_wheat`, `crop_millets`, `crop_pulses`, `crop_oilseeds`, `crop_cotton`, `crop_sugarcane` | farming | `pct` | `des_apy` | share of the reported crop area, mean of the hex's districts weighted by land |
| `rainfall` | climate | `int`, log | `cru_cl2` | mean yearly rainfall, mm, 1961–1990 |
| `monsoon` | climate | `pct` | `cru_cl2` | share of the year's rain falling in June–September |
| `temperature` | climate | `float` | `cru_cl2` | mean temperature of the year, °C |
| `hottest`, `coldest` | climate | `float` | `cru_cl2` | mean daily maximum of the hottest month, mean daily minimum of the coldest month, °C |
| `rainfall_recent`, `temperature_recent` | climate | `int`, `float` | `cru_ts_rain` | mean yearly rainfall (mm) and temperature (°C) of 1991–2020, on a 0.5° grid |
| `rainfall_change`, `warming` | climate | `signed`, `float` | `cru_ts_rain` | 1991–2020 against 1961–1990: share more or less rain, °C warmer |
| `stunting`, `institutional_births` | health | `pct` | `nfhs5_districts` | NFHS-5 (2019–21) |
| `clean_fuel`, `sanitation` | homes | `pct` | `nfhs5_districts` | NFHS-5 (2019–21) |
| `mpi_poor` | homes | `pct` | `niti_mpi` | people who are multidimensionally poor (NITI Aayog, NFHS-5 2019–21) |
| `electricity`, `tap_water`, `latrine`, `banking`, `phone`, `two_wheeler`, `no_assets` | homes | `pct` | `census2011_hl` | share of households, houselisting 2010 |
| `forest`, `farmland`, `developed` | land | `pct` | `worldcover` | the hex's land-cover share (`_world.pct`; farmland = `crop`, the counties.json column the advisors link to it) |
| `cyclones` | hazards | `int` | `ibtracs_ni` | storms of the 1990–2025 seasons whose track, while IMD rated it ≥ 34 kt, passed within 100 km |
| `earthquakes` | hazards | `int` | `usgs_earthquakes` | M5+ epicentres 1976–2025 within 100 km |

The two event-count hazard lenses have domain `[0, 98th percentile]`; the others the 2nd–98th percentile (the description says so).
`lenses.py` defines `check(web_dir)`: every lens has a `note` and a `source` (FAIL otherwise), the religion categories,
a coverage summary, and a NOTE for any expected lens missing.

## floods.json

Built by `pipeline/build/floods.py` from `flood_severity`. Data under **CC BY-NC 4.0** (no commercial use), so it is
kept apart from the ODbL district data: no other file may hold flood figures (`tests/test_release.py`), and deleting this one
removes them all. Optional for the browser: `web/js/floods.js` adds the lens to those of lenses.json (before the first lens of its
group) and the column to counties.json (after `mpi_poor`) as they load.

```jsonc
{
  "vintage": "India Flood Inventory v4 (1967–2023)",
  "license": "CC BY-NC 4.0 (non-commercial use only)",
  "field": {"key": "flood_severity", ...},   // like an entry of counties.json `fields`
  "values": [number|null],                   // one per counties.json row, in that order
  "lens": {"id": "floods", "group": "hazards", "format": "float", "values": [number|null], ...}   // like a lens of lenses.json
}
```

Matched to today's districts by name (`pipeline/build/district_names.py`). A value is null for twelve districts whose name another
state also has: the source gives such a name two conflicting values. The lens is the mean of the districts in the hex, weighted
by people, like the other district lenses.

## landslides.json

Built by `pipeline/build/landslides.py` from `landslide_atlas` (Landslide Atlas of India, NRSC/ISRO 2023: educational or non-profit use only, so it is apart,
like floods.json). The same shape as floods.json, added by the same functions. `field.key` is `landslide_rank`, the lens `landslides`.

Values are ranks, whole numbers from 1 (the most exposed) to 147, or null: the atlas ranks hill districts only. Its districts are those of about 2001; one made
since has the rank of the district it was part of, so a rank can appear more than once.

## nfhs6.json

Built by `pipeline/build/survey6.py` from `nfhs6_districts` (NFHS-6, 2023–24, provisional). Optional for the browser: `web/js/survey6.js` puts its
`stunting` and `institutional_births` in the place of the NFHS-5 ones of counties.json, states.json, nation.json and lenses.json as they load, each
followed by its change. Apart from those files because the results are provisional and come on IIPS's own terms.

```jsonc
{
  "vintage": "NFHS-6 (2023-24) fact sheets, provisional", "years": "2023–24", "terms": "…",
  "columns": ["stunting", "stunting_change", "institutional_births", "institutional_births_change", "nfhs6_match"],
  "fields": [{...}],                // like counties.json `fields`, in the order of columns
  "rows": [[0.386, 0.17, 0.993, 0.015, "district"]],   // one per counties.json row, in that order
  "states": {"KL": {"stunting": 0.201, "stunting_change": -0.033, ...}},   // the state's own fact sheet; no MN, which was not surveyed
  "nation": {"stunting": 0.293, ...},
  "lenses": [{...}]                 // four, like those of lenses.json
}
```

Format `points` is the change of a share (−0.062 is 6.2 percentage points less), −1..1: the two figures printed on one NFHS-6 fact sheet. It is null where
the sheet has no older figure, because the district's borders changed. `nfhs6_match` is as `nfhs_match` in counties.json.

## nearest.json

How far the nearest hospital, railway station, airport and seaport are (`pipeline/build/nearest.py`). Optional for the browser: `web/js/nearest.js` adds the
lenses, in a group of their own, and the columns to those of counties.json as they load.

```jsonc
{
  "version": 1, "vintage": {"osm_hospitals": "…", "wikidata_all_stations": "…", "flight_airports": "…"}, "sources": ["…"],
  "counts": {"near_hospital": 42831, "near_station": 9432, …},          // places measured to
  "group": {"id": "distance", "name": "Distance", "icon": "t-station"},
  "lenses": [{"id": "near_station", …}],        // like those of lenses.json: km in a straight line from the hex's centre
  "columns": ["near_hospital", "near_station", "near_airport", "near_airport_name", "near_port", "near_port_name"],
  "fields": [{...}],                            // like counties.json `fields`
  "rows": [[14, 21, 73, "Jodhpur", 485, "Navlakhi"]]   // one per counties.json row: the mean over its land, and the place nearest for most of it
}
```

Kilometres: one decimal under 10, never 0. Null where counties.json has no people (Gilgit-Baltistan, PoK). Only places in India count.

## more_lenses.json

Built by `pipeline/build/more_lenses.py` (issue 25). Optional for the browser: `web/js/moreLenses.js` puts its lenses after those of lenses.json and its
columns after those of counties.json.

```jsonc
{
  "vintage": "…", "terms": "…",
  "groups": [{"id": "work", "name": "Work and income", "icon": "y-gold", "after": "knowledge"}],   // new groups of the picker, and the group each follows
  "columns": ["age_under15", …], "fields": [{..., "group": "People"}],   // like counties.json; `group` is the Explorer's
  "rows": [[0.208, 0.147, 3.9, …]],                 // one per counties.json row, in that order
  "lenses": [
    {"id": "age_under15", …, "land": [0.21, null, …]},        // like lenses.json, but `land` for `values`: India's hexes only (owner ≥ 0), in the order of world.json
    {"id": "infant_deaths", …, "states": {"KL": 8, …}}        // one figure for a whole state or union territory; every hex of it gets that
  ]
}
```

The ids of the lenses with `land` are `columns`, in that order. Format `years` is a number of years. In the browser a lens with `states` says the state's figure
for each of its districts, and its card says so.

## newer.json

Built by `pipeline/build/newer.py` (issue 17) from `ghs_pop` and `plfs_2025`. Shaped like more_lenses.json and optional too; `web/js/newer.js` and
`web/js/moreLenses.js` put it in. What differs:

- `columns` are `density_2025` (people per km², the lens of that id) and `population_2025` (people, no lens). Both are modelled estimates.
- The other lenses (`unemployment`, `youth_unemployment`, `at_work`, `women_at_work`, `farm_workers`, `graduates`) have `states`.
- `nation` holds India's figure of each of these six, and `population_2025`. India's are the report's own, not averages of the states.

## resources.json

Built by `pipeline/build/resources.py` from `wri_gppd` (power plants), `coal_directory` (coalfields),
`ppac_oil_gas` (oil and gas production), `metal_mines` (metal mines), `ppac_refineries` (refineries) and `industry_centres`
(steel, car, cement and textile sites), placed with `pipeline/build/sites.py`.

```jsonc
{
  "types": [{"id": "nuclear", "name": "Nuclear plant", "category": "energy|mineral|agri|industry",
             "emoji": "☢️", "icon": "r-nuclear", "color": "#c77dff",
             "unit": "MW", "description": "...", "source": "wri_gppd"}],
  "items": [{"type": "nuclear", "name": "Kudankulam", "x": 1330.2, "y": 3360.0, "cell": 19088,
             "value": 2000, "detail": "started 2015 (average year of its units); ...", "state": "TN", "county": "<district code>",
             "cbsa": null}]
}
```

Type ids (rank order): `nuclear`, `uranium`, `gold`, `copper`, `lead_zinc`, `chromite`, `bauxite`, `manganese`, `iron` (metal
mines: a hand-placed list of major centres, `value` and `unit` null), `hydro`, `coal_mine` (a **coalfield**: value = geological resources in Mt), `coal_plant`,
`gas_plant`, `oil` (value = crude oil and condensate, thousand t/yr), `gas` (gross gas, MMSCM/yr), the factories (category
`industry`): `refinery` (value = installed capacity on 1 April 2026, million t of crude a year; Jamnagar's two refineries are
one site), `steel`, `car`, `cement` and `textile` (a hand-placed list like the metal mines, `value` and `unit` null), `wind`, `solar`
(both summed per hex; a named solar park spread over hexes within 60 km is one item, in its biggest hex). Power-plant capacities are WRI GPPD v1.3, i.e. the Central Electricity Authority's figures for
2019 (wind and solar: as the database lists them): the descriptions say so. Oil and gas items are PPAC's producing areas (an onshore state, a coal-bed methane state
or an offshore area), each shown at its main field; offshore areas sit on the nearest Indian coast hex (up to 12 hexes).

An item whose point is not in its `cell` (an offshore field, a site by a border, the middle of a cluster) is drawn at that hex's centre, `x`/`y`, and
keeps its true position in `"at"`: `[x, y]`; the card, its distances and its pin use `at`. Items without `at` stand at their true position.

Each item also has `"state"` (a world.json state/UT abbr: the state the source files the site under, e.g. a coalfield's
largest part or an offshore area's coast state, else the state whose official outline (geoBoundaries ADM1) holds the
site's point, else the state owning its `cell`). When the hex at the point belongs to another state, the site moves to
the nearest adjacent hex of its own state if there is one (`pipeline/build/sites.py` `locate`), so `cell` and `state`
agree except where no such hex exists (Diu airport, the offshore Mumbai High), `"county"` (the district code at the
cell's centre, or `null`) and `"cbsa"` (the id of the cities.json city whose footprint holds the cell, the most populous if
several do, else `null`; the key keeps its usaciv name). An offshore site (snapped up to 12 hexes) goes to the
nearest hex of the state it is filed under (Mumbai High → Maharashtra's coast).

Items are the meaningful sites only (thresholds are documented in each type's `description`). The frontend draws at most
one icon per cell at low zoom (the highest-ranked type wins) and may show more when zoomed in.

```jsonc
"summary": {
  "note": "Totals of the mapped sites only (each type's threshold applies) ...",
  "national": {"nuclear": {"count": 7, "value": 6780, "unit": "MW"}, "oil": {"count": 8, "value": 27884, "unit": "thousand t/yr"}},
  "states":   {"TN": {"nuclear": {"count": 2, "value": 2440, "unit": "MW"}, "...": {}}}   // only types present
}
```

`summary.national` has every type in `types`; `summary.states` has, per state abbr with at least one item, the types
present there. `value` is the sum of the items' `value` (nulls skipped). It is null for the metal mines and the hand-placed
factories, which have no figures (types whose `unit` is null).

## counties.json

One row per **district** on the map (world.json `counties` order, all 736 records; the file keeps its usaciv name so `web/`
needs no renaming, and `districts.json` already means City-view districts), **column-oriented**:

```jsonc
{
  "vintage": "Census of India 2011 on 2021 district borders (geoBoundaries); GSDP: RBI Handbook 2025-26",
  "method": "...",   // the crosswalk rules (pipeline/build/census_districts.py), for the Almanac
  "census_2011_names": {"547": "Krishna"},   // name of every 2011 district code used in the census_2011 column
  "fields": [{"key": "population", "label": "Population", "format": "int", "unit": "people", "higher_is": "neutral",
              "source": "census2011_pca", "description": "..."}],    // one entry per column, in column order
  "columns": ["code", "name", "state", "population", "population_2026", "households", "land_km2", "density",
              "literacy", "sex_ratio", "urban", "sc", "st", "decadal_growth",
              "hindu", "muslim", "christian", "sikh", "buddhist", "jain", "other_religions", "religion_not_stated",
              "religion", "language", "language_share", "other_language", "top_languages", "mother_tongue",
              "electricity", "tap_water", "latrine", "banking", "tv", "phone", "computer", "two_wheeler",
              "car", "no_assets", "stunting", "institutional_births", "clean_fuel", "sanitation", "nfhs_match",
              "nfhs_district", "mpi_poor", "mpi_match", "employed", "food", "production", "science", "culture",
              "gold", "forest", "crop", "grass", "developed", "main_crop", "top_crops", "crop_rice", "crop_wheat",
              "crop_millets", "crop_pulses", "crop_oilseeds", "crop_cotton", "crop_sugarcane", "crops_area",
              "crops_year", "crops_match", "method", "people_match",
              "census_2011", "lgd", "city", "cell"],
  "rows": [["76128533B87833640460819", "Hardwar", "UK", 1890422, 2247901, 338104, 2306, 820.0, 0.7343, 880, ...]]
}
```

`rows[i][j]` is column `columns[j]` of district i; `fields` describes each column (`fields[j].key == columns[j]`).
`format` is one of the lens formats plus `text`, `km2` and `inr` (rupees); `pct` values are **0..1 fractions**;
`signed` values are changes (fractions ≥ −1, e.g. `decadal_growth` 0.17 = +17%).

* **Census 2011 on today's districts** (`pipeline/build/census_districts.py`). A 2011 district is the map district with
  its name; outlines are not compared. A district made since 2011 has the people of the census's sub-districts that went into it
  (`census2011_subdistricts`), and every other count is apportioned by its share of the 2011 district's rural and urban people;
  each person is counted once. `people_match`: `"census"` (one 2011 district), `"counted"` (a sum of sub-districts) or
  `"estimate"` (a sub-district was divided; the population is ≈). `method`:
  `"exact"` = the district is one 2011 district (the census's own figures); `"estimate"` = its borders changed (≈);
  `null` = no census data (Gilgit-Baltistan and Pakistan-occupied Kashmir, where the Census could not count; every
  count is then null; their `land_km2` is each part's share of the shared outline). `census_2011` lists the 2011 district codes, biggest share first (names in `census_2011_names`). `lgd` is the district's code in the Local Government Directory (no two districts share one).
* `population_2026` ≈ 2011 population × the state's projected growth to 2026. `gold` ≈ the state's GSDP × the
  district's share of the state's 2011 population (null for the two UTs without GSDP). `density` = population ÷
  `land_km2` (area of the simplified geoBoundaries outline). Land shares (`forest`, `crop`, `grass`, `developed`) are
  the mean of the hex shares over the district's sample points, null for districts no sample hits.
* **Phase 5 columns.** `decadal_growth` = A-02 2011 ÷ 2001 − 1 (both on 2011 borders; a part of a split 2011
  district gets the same fraction of its parent's 2001 and 2011 people, so it keeps the parent's growth). Religion
  shares (`hindu` … `religion_not_stated`) are C-01 counts ÷ total, carried through the crosswalk like the PCA;
  `religion` is the largest of the seven religion ids (never `religion_not_stated`). Amenities (`electricity` …
  `no_assets`) are houselisting counts (HL-06/07/08/12, 2010) ÷ households. `stunting`, `institutional_births`,
  `clean_fuel`, `sanitation` are NFHS-5 (2019–21) percentages ÷ 100, matched by name (`pipeline/build/health.py`);
  `nfhs_match` is `"district"` (own fact sheet), `"merged"` (mean of the fact sheets it covers: Bhiwani with Charkhi Dadri),
  `"parent"` (the district it was carved from, ≈) or null; `nfhs_district` names the fact sheet(s).
* **Languages** (`census2011_c16`, Census 2011 table C-16, carried through the crosswalk like the PCA: rural speakers
  follow rural people, urban speakers urban people). `language` is the id of the Census language with the most
  speakers (its name in lower case with `_` for other characters: `hindi`, `other_languages`); `language_share` its share
  of people and `other_language` = 1 − `language_share`; `top_languages` names the three biggest languages with their
  shares (`"Hindi 93%; Urdu 5%; Maithili 1%"`) and `mother_tongue` the single biggest mother tongue
  (`"Bhojpuri 91%"`; `"Other Hindi"` is the Census's rest of a language).
* **Crops** (`des_apy`, DES district crop statistics via India Data Portal), matched by name like `mpi_poor`
  (`crops_match`: `"district"`, `"merged"`, `"parent"` or null). Areas are summed over the year's seasons, in the
  district's newest full year from 2017-18 to 2022-23 (`crops_year`, `"2022-23"`). `main_crop` is the kind with the
  most hectares (`pipeline/build/farming.py` `KINDS`: `rice, wheat, maize, millets, pulses, oilseeds, cotton,
  sugarcane, jute, plantation, spices, horticulture, other`); `crop_*` are kinds' shares of the reported crop area;
  `top_crops` names the three biggest single crops (`"Cotton 41%; Soybean 25%; Chickpea (gram) 12%"`); `crops_area` is
  the reported hectares, null for a `"parent"` match. Tea, coffee and rubber are not in the source.
* `mpi_poor` (`niti_mpi`, headcount ÷ 100) is matched to the map's districts by name (`pipeline/build/district_names.py`:
  own name or spelling, else merged, else the parent district). `mpi_match` (after `mpi_poor`) says which: `"district"`, `"merged"`,
  `"parent"` or null, as `nfhs_match` does; a `"parent"` figure is marked ≈.
* `city` is the cities.json id of the city holding more than half the people of the district's main 2011 parent
  district (Census UA members), else of the biggest city whose `counties` include the district, or null. `cell` (format
  `int`) is a representative Indian land cell near the district's centre, in its own state where
  possible; null if none is near (Lakshadweep).

## Optional map-layer files

Every file below is **optional for the browser**: the app works without it. A build of all of India must have them all
(`check_india`). Each owning builder validates its own file with
a `check(web_dir)` (see Pipeline conventions). Shared rules:

* Top level always has `"version": 1`, `"vintage"` (a human string, or `{part: string}`), and `"sources": [source ids]`
  (sources.json ids, so the Almanac can cite them).
* `cell` = a world.json cell index (pointy-top odd-r, `row * cols + col`); a site's `cell` is an Indian land cell
  (`owner >= 0`) unless stated. `x`, `y` = map km. `county` = a district code from world.json `counties` (or null), `cbsa`
  = a cities.json `id` (or null), `state` = the state/UT abbr (world.json `states[].abbr`).
* Money is **rupees (₹, INR)**, whole rupees (not lakh or crore) unless the key says otherwise; shares are 0..1 fractions;
  `null` = unknown, never `0`. A value that is a **lower bound** (suppressed parts left out) says so (`lower_bound: true`
  or a `suppressed` count).
* Rules that pick things (districts, wonders, routes) are published inside the file as text (`rule` / `rules`) so the UI
  and the Almanac can quote them.
* **Loading** (browser): `infrastructure`, `wonders` load eagerly right after the first frame (keep
  each **under ~300 kB**); `ext/waters` asks for `waters` when it installs, also after the first frame; `citizens`,
  `districts` load on demand with `app.loadData(name)`; `ext/mountains`, `ext/nature`, `ext/towns`, `ext/heritage` and `ext/transport`
  ask for `mountains`, `nature`, `towns`, `heritage` and `transport` after the first frame.

**`district`** of every place (a station, a heritage site, a peak, a town, a dam, a named lake, a park, a port, a power plant, a
capital …) is the district the place itself lies in: an index into world.json `counties`, worked out by `Sites.district_of`
(`pipeline/build/sites.py`) from the geoBoundaries outline, always a district of the place's `state`; a point just outside them
all takes the nearest within 10 km, else it is null. It is not the district of the place's 32 km hex, which is a neighbour's for
about one place in five. A shape that covers several districts (a lake, a forest) has that of its middle; rivers, canals and metros have none.

### citizens.json (lazy)

Per city, the citizen mix for the City View's person icons, from Census 2011, built by `pipeline/build/citizens.py`.
Figures are computed in the pipeline with **largest-remainder rounding** (each row's figures sum exactly to its
`figures` count), so the frontend only draws icons. About 600 kB: load on demand.

```jsonc
{
  "version": 1, "vintage": "Census of India 2011 (B-04, C-14 City, C-08 City)", "year": 2011,
  "sources": ["census2011_b04", "census2011_pca", "census2011_cities"],
  "figures": {"workforce": 20, "age": 10, "education": 10},   // icons per row
  "rows": {"workforce": "Main workers by industry (…, ≈)", "age": "…", "education": "…"},
  "groups": {   // the categories of each row, in display order; "lines" names the summed Census parts
    "workforce": [{"key": "farmer", "label": "Farming, plantation, forestry and fishing", "icon": "c-farmer",
                   "lines": "cultivators + agri_labourers + plantation"},
                  {"key": "maker"}, {"key": "builder"}, {"key": "trader"}, {"key": "mover"}, {"key": "service"},
                  {"key": "office"}, {"key": "official"}, {"key": "teacher"}],
    "age": [{"key": "child"}, {"key": "young"}, {"key": "midlife"}, {"key": "elder"}],          // 0–14, 15–29, 30–59, 60+
    "education": [{"key": "no_schooling"}, {"key": "below_secondary"}, {"key": "secondary"}, {"key": "diploma"}, {"key": "graduate"}]
  },
  "rule": {"specialist_high": 1.5, "specialist_low": 0.67, "min_share": 0.01, "max_high": 4, "max_low": 2, "text": "…"},
  "national": { /* a row for urban India; "specialists": [] */ },
  "cities": {"29-501300000": { /* a row */ }}   // every cities.json id; a city with no row at all → null
}
// a row:
{
  "workforce": {"total": 3396259, "counts": {"farmer": …}, "shares": {…}, "figures": {…}} | null,
  "age": {"total": …, "counts": {…}, "shares": {…}, "figures": {…}, "median": 28.2} | null,
  "education": {"total": …, "counts": {…}, "shares": {…}, "figures": {…}, "graduates": 0.274} | null,   // people 25+
  "specialists": [{"row": "workforce", "key": "office", "share": 0.148, "national": 0.056, "ratio": 2.64}],
  "reliable": true,
  "towns_counted": ["BBMP (M. Corp.+OG)"]       // the C-14/C-08 City towns summed for age and education
}
```

* **workforce**: main workers. Cultivators and agricultural labourers are the city's own (PCA); its other main workers
  are split like the urban B-04 workers of its 2011 district(s), weighted by its people in each (as cities.json
  `jobs` and districts.json): an estimate. Groups (B-04 keys): farmer = cultivators + agri_labourers + plantation;
  maker = manufacturing + manufacturing_hhi + mining; builder = construction + utilities; trader = trade + trade_hhi;
  mover = transport; service = accommodation + other_services + other_services_hhi; office = information +
  information_hhi + finance_professional; official = admin_public; teacher = education_health.
* **age** (C-14 City, five-year groups; "Age not stated" left out): child 0–14, young 15–29, midlife 30–59, elder 60+.
  `median` is interpolated linearly within its five-year group (80+ taken as 80–89).
* **education** (C-08 City, people aged 25+, "unclassified" left out): no_schooling = illiterate; below_secondary =
  literate without level + below primary + primary + middle; secondary = matric + higher secondary; diploma =
  technical + non-technical diplomas not equal to a degree; graduate = graduate and above. `graduates` = its share.
* C-14 City and C-08 City cover the 505 Class I cities (statutory towns of 1 lakh+, with outgrowths). A town uses its
  own row (by Census town code); a UA sums its member towns that are Class I cities (matched by name within the
  state); a UA of smaller towns (48 of them) has null age and education rows, never zeros.
* **national**: workforce = India's urban B-04 main workers; age and education = all 505 Class I cities together
  (the city tables have no all-India row). `specialists` compare with these: ≥ 1.5× (up to 4) or ≤ 0.67× (up to 2),
  categories under 1% in both skipped.
* There is no commute row (Census 2011 has no commuting table). Where people were born (D-series
  migration; D-03 Cities exists per state) is not fetched yet, so there is no origins row.

### districts.json (lazy)

A city's industry specialisation as strategy-game districts, from Census 2011 table B-04 (main workers by industrial
category, `census2011_b04`) and the PCA (`census2011_pca`). Built by `pipeline/build/districts.py`. About 700 kB: load
on demand. B-04 is not tabulated for urban agglomerations, so **a city's mix is the urban B-04 mix of its 2011
district(s)**, weighted by the city's people in each (as cities.json `jobs`), applied to its own main workers other than
cultivators and agricultural labourers; farm workers are the city's own PCA counts. Every city number is ≈.

```jsonc
{
  "version": 1, "vintage": "Census of India 2011, table B-04 (main workers, based on estimates)", "year": 2011,
  "sources": ["census2011_b04", "census2011_pca"],
  "rule": {"min_lq": 1.25, "min_jobs": 1000, "min_share": 0.01, "specialty_lq": 3.0, "specialty_jobs": 5000,
           "specialty_share": 0.005, "max_per_city": 5, "badge_min_lq": 1.5, "badge_lq": 6.0, "badge_share": 0.03,
           "text": "…(quote this in the UI)…", "county_note": "…"},
  "catalog": [{
    "id": "industrial_zone", "name": "Industrial zone", "icon": "d-industrial-zone", "color": "#c2643a",
    "groups": ["manufacturing", "manufacturing_hhi", "mining"],     // B-04 groups summed for the district's score
    "sub": {"manufacturing": "Factories", "manufacturing_hhi": "Household industry", "mining": "Mining & quarrying"},
    "badge": {"id": "industrial", "label": "Factory town", "labels": {"manufacturing_hhi": "Craft town", "mining": "Mining town", …}},
    "description": "…", "caveat": null
  }],
  "industries": {"manufacturing_hhi": {"title": "Manufacturing, household industry", "nat_emp": 3988614}},   // every B-04 group; nat_emp: urban India
  "national": {"emp": 116718809, "emp_total": 362611115, "avg_pay": null},   // urban / all main workers
  "cities": {"24-503800000": {                                         // Surat
    "emp": 1787170, "avg_pay": null, "counties": null,              // emp: the city's main workers (PCA)
    "top": [{"group": "manufacturing", "emp": 962411, "lq": 3.12, "avg_pay": null, "oty_pct": null, "suppressed": 0, "lower_bound": false}],   // up to 8 non-farm groups by LQ (≥ 1,000 workers)
    "districts": [{"id": "industrial_zone", "lq": 2.6, "emp": 987793, "share": 0.5527, "avg_pay": null,
                   "sub": "manufacturing", "sub_lq": 3.12, "sub_emp": 962411, "sub_lower_bound": false,
                   "via": "broad", "strength": 653990, "suppressed": 0, "lower_bound": false}],   // ≤ 5; via: "broad" | "specialty"
    "badge": {"id": "industrial", "label": "Factory town", "district": "industrial_zone", "text": "Factories: 3.1× India's urban share of workers",
              "basis": "census2011_b04"} | null
  } | null},                                                        // null: the city has no B-04 mix
  "counties": {"76128533B71485440235524": {"emp": 1481851, "districts": [["aqueduct", 1.42, 10849]]}}   // [id, lq, emp]
}
```

Districts (fixed ids, in this order; B-04 groups are NIC 2008 sections as the Census groups them):

| id | name | summed groups | specialities (`sub`) → badge label | badge id, generic label |
|---|---|---|---|---|
| campus | Campus | information, information_hhi, education_health | information → Tech city; education_health → Knowledge city | scientific, Knowledge city |
| commercial_hub | Commercial hub | trade, trade_hhi, finance_professional | trade → Market town; finance_professional → Finance city | commercial, Trading city |
| industrial_zone | Industrial zone | manufacturing, manufacturing_hhi, mining | manufacturing → Factory town; manufacturing_hhi → Craft town; mining → Mining town | industrial, Factory town |
| entertainment_complex | Entertainment complex | accommodation (hotels and restaurants) | – | entertainment, Tourist town |
| government_plaza | Government plaza | admin_public (NIC N and O, incl. defence) | – | governmental, Government town |
| aqueduct | Aqueduct & dam | utilities (NIC D and E) | – | utility, Utility town |

* **Rule** (also in `rule.text`): LQ = the city's share of main workers in the district's groups ÷ urban India's share.
  A district appears when its LQ ≥ 1.25 and it has ≥ 1,000 workers or ≥ 1% of the city's (`via: "broad"`), or when a
  speciality has LQ ≥ 3 with ≥ 5,000 workers or ≥ 0.5% of the city's, never under 1,000 (`via: "specialty"`). Ranked by
  `strength` (workers above the national norm, emp − emp/LQ, the larger of the district's and its qualifying
  speciality's); up to 5. Two cities in one 2011 district share its mix, so their districts match.
* **Badge** = the strongest district's, unless one has LQ ≥ 6 and ≥ 3% of the city's workers. It needs LQ ≥ 1.5 (or a
  speciality ≥ 3) and ≥ 1,000 workers. Labelled by the
  speciality when its LQ ≥ 3, else the generic label. A Government plaza in the national capital (cities.json
  `capital`) is "Capital city". null when that district falls short or none passes ("Diversified").
* **Map districts** (`counties`, keyed by world.json `counties[].code`): rural + urban B-04 workers carried onto today's
  districts (`_census_districts`), against India's total; same rule.
* B-04 has no pay, no yearly change and no withheld cells: `avg_pay`, `oty_pct` are null, `suppressed` 0,
  `lower_bound` false (kept so the City View reads one shape). No water-transport, air or arts group exists in B-04, so
  Harbor, Aerodrome, Theater square and Encampment are not in the catalog.

### infrastructure.json (eager)

Tile improvements: highways and railways rasterised onto hex links (no polylines), plus ports and airports as sites.
Built by `pipeline/build/infrastructure.py` from `natural_earth_roads` (NE 1:10m roads + railroads, pinned v5.1.2),
`osm_highways` (National Highway numbers, © OpenStreetMap contributors, ODbL),
`mopsw_ports` and `aai_airports` (both in `pipeline/sources/transport_hubs.py`). About 80 kB.

```jsonc
{
  "version": 1,
  "vintage": {"roads": "Natural Earth v5.1.2 (1:10m)", "highways": "OpenStreetMap, December 2026", "rail": "…", "ports": "MoPSW, cargo handled at Major Ports, April-March 2024-25 (provisional)",
              "airports": "AAI traffic news, Annexure III-C, April 2024-March 2025; OurAirports"},
  "sources": ["natural_earth_roads", "osm_highways", "mopsw_ports", "aai_airports"],
  "rules": {"roads": "…", "rail": "…", "ports": "…", "airports": "…"},   // selection rules, quotable in the UI
  "road_classes": [{"id": "major", "name": "Major highway"}, {"id": "highway", "name": "Highway"}],
  "rail_tiers": [{"id": "main", "name": "Main line"}, {"id": "secondary", "name": "Secondary line"}],
  "hubs": {"L": "10 million+ passengers", "M": "1–10 million passengers", "S": "100,000–1 million passengers"},
  "roads": [[3721, 3722, 0, "NH44"]],   // [cell a, cell b, class index, National Highways ("NH44, NH48") or null]; a < b, neighbours, unique pair
  "rail": [[3721, 3845, 0]],            // [a, b, tier index]; a < b, neighbours, unique pair
  "ports": [{"id": "Paradip", "name": "Paradip Port", "type": "coastal|inland", "rank": 1,
             "tons": 150408438, "overseas": …, "coastal": …, "tons_prev": …, "year": "2024-25",   // tonnes
             "x": …, "y": …, "cell": 9123, "county": "<district code>", "cbsa": "<city id>|null", "state": "OD"}],   // sorted by rank
  "airports": [{"id": "DEL", "name": "Indira Gandhi International Airport", "city": "New Delhi", "aai_name": "DELHI",
                "hub": "L|M|S", "passengers": 79259890, "passengers_prev": 73673708, "year": "2024-25",
                "x": …, "y": …, "cell": …, "county": …, "cbsa": …, "state": "DL"}]   // sorted by passengers, desc
}
```

* **Links** join **neighbouring** cells, at least one end on Indian land (`owner >= 0`) and neither end foreign land
  (`owner == -2`); samples inside a neighbouring country are dropped. Each line is sampled every 4 km, gaps are filled by
  a hex line walk, and a cell the line only clips at a corner is dropped. A pair appears once, with its best class.
* **Road classes**: 0 = NE roads typed "Major Highway" or marked expressway; 1 = other NE roads at scale rank ≤ 7.
  Natural Earth gives South Asian roads no route number, so a link names the National Highways that OpenStreetMap has
  in both of its hexes (most points first), or null. The tile tooltip lists them. **Rail tiers**: 0 = NE scale rank ≤ 7, 1 = 8–9. Natural Earth line work is map art, not statistics.
* **Ports**: the twelve Major Ports (MoPSW Table 1), Syama Prasad Mookerjee Port split into Kolkata Dock System
  (`KDS`, type `inland`) and Haldia Dock Complex (`HDC`); `rank` is by 2024-25 tonnes among those 13. Private and state
  ports are not in the table. **Airports**: every AAI airport with ≥ 100,000 passengers (domestic + international,
  arriving + departing); `hub` is the passenger band; `id` is the IATA code (ICAO ident if there is none). An airport whose
  island has no land hex (Agatti) is named in `rules.airports` instead.
* A site's `cell` is the Indian land cell at its point, else the nearest within 2 hexes, moved to an adjacent hex of its
  own state as for resources.json; `x`/`y` stay the true position. `state` and `county` as for resources.json (`pipeline/build/sites.py`); a port's `state` is the one it is filed under.
  `cbsa`: among the cities with a footprint cell within 2 hexes (the site's own included), the one with the least
  distance from its point to the site ÷ √population (`Sites.city_near`), so an airport 30 km out of a big city is
  that city's, not a nearer small town's; null if none.

### wonders.json (eager)

Named sites chosen by published rules, never by hand. Built by `pipeline/build/wonders.py` from `unesco_whc`
(UNESCO open data, dataset whc001), `national_parks` (Wildlife Institute of India), `nirf` (NIRF Overall ranking) and `geonames_cities` (university positions).
About 31 kB.

```jsonc
{
  "version": 1,
  "vintage": {"heritage": "UNESCO World Heritage List (45 sites in India)", "national_parks": "WII ENVIS, February 2025", "universities": "NIRF 2025, Overall"},
  "sources": ["unesco_whc", "national_parks", "nirf", "geonames_cities"],
  "rules": [   // one per rule; `text` is quotable in the UI; `kinds` lists the kinds the rule may give
    {"id": "world_heritage", "kind": "landmark", "kinds": ["natural", "landmark"], "year": 2026, "text": "…"},
    {"id": "national_parks", "kind": "natural", "kinds": ["natural"], "year": 2025, "text": "…"},
    {"id": "nirf", "kind": "university", "kinds": ["university"], "year": 2025, "text": "…"}
  ],
  "national": {"world_heritage_sites": 45, "world_heritage_year": 2026, "nirf_year": 2025, "nirf_ranked": 100},
  "wonders": [{
    "id": "whc-252",              // "whc-<UNESCO id_no>", "np-<park>" or "nirf-<NIRF institute id>"
    "name": "Taj Mahal", "short": "Taj Mahal",   // short: a heritage site up to its first ", " / ": " / " – ";
                                                 // a park without "National Park"; an institution abbreviated ("IIT Madras")
    "kind": "natural|landmark|university",       // Cultural → landmark; Natural and Mixed → natural
    "rule": "world_heritage", "rank": 4,          // world_heritage: order of inscription (oldest first); nirf: NIRF rank
    "metrics": {"inscribed": 1983, "category": "Cultural", "area_ha": null, "components": 1, "in_danger": false,
                "transboundary": null},           // nirf: {"nirf_rank", "score", "year", "city"}; national_parks: {"area_km2", "notified"}
    "x": 1419.7, "y": 1256.3, "cell": 7123, "district": 638, "cells": null,  // cells: always null for India (no park outlines yet)
    "state": "UP", "county": "<district code>|null", "cbsa": "<city id>|null", "curated": false
  }]
}
```

* **world_heritage**: every World Heritage Site in India, at its first listed component in India's window, except
  where `wonders.WHC_POSITION` corrects it (Mountain Railways: the Darjeeling Himalayan Railway, not Kalka) (a
  transboundary site, Le Corbusier's works, keeps only Chandigarh). A site whose point has no Indian land within 2
  hexes is named in the rule text instead. `area_ha` is null where UNESCO gives 0.
* **national_parks**: the 20 largest parks by notified area. One that is a World Heritage Site keeps its rank but is not
  repeated (`wonders.PARK_IS_WHS`), so ranks have gaps. Positions are by hand, a URL each; a position outside the
  park's state is a build error.
* **nirf**: the 20 highest-ranked institutions of NIRF's Overall ranking, placed at their campus
  (`wonders.CAMPUS`, from Wikipedia/Wikidata coordinates) or else at the most populous GeoNames place of their city's
  name; either must lie in NIRF's state (a build error otherwise).
* `cell` is Indian land (`owner >= 0`). If the hex at the point belongs to a state other than the one whose official
  outline holds the point (a 16 km hex at Delhi's edge can be Uttar Pradesh's), `cell` is the nearest adjacent
  hex of its own state; x/y stay the true position, where the pin stands. `state`, `county` and `cbsa` come from the cell, as in
  resources.json. Ranks are distinct within a rule. `check` fails on an unknown rule, a kind the rule does not allow,
  a non-land cell, an unknown state, district or city, or x/y more than 3 hexes from the cell.
* Front end: `ext/layers/model.js` `WONDER_MOTIF_BY_ID` picks each site's sprite by id; `ext/layers/tips.js` writes
  the tooltip.

### waters.json (after the first frame)

The water bodies, built by `pipeline/build/waters.py` and drawn by `web/js/ext/waters/`. They lie over the hexes and never
change them: `world.json` `water` alone says which hexes are water.

```jsonc
{
  "version": 1, "vintage": {"lakes": "HydroLAKES v1.0 (2016)", "rivers": "OpenStreetMap, 1 January 2021 (Geofabrik)"},
  "sources": ["hydrolakes", "osm_rivers", "dams", "osm_canals_falls", "natural_earth"],
  "unit": 0.05,                    // km per whole step of every coordinate list below
  "rules": {"lakes": "…", "rivers": "…", "dams": "…", "canals": "…", "falls": "…", "seas": "…"},
  "lake_columns": ["id", "name", "kind", "area_km2", "volume_mcm", "depth_m", "elev_m", "state", "x", "y", "district", "rings"],
  "lakes": [[<one value per column>], …],                      // largest first (the browser stops at the first too small to see)
  "rivers": [{"name": "Godavari", "length_km": 1400, "full_km": 1465, "rank": 3, "source": "osm_rivers", "parts": [[…], …]}],
  "dams": [{"id": "Q1815211", "name": "Indirasagar Dam", "x": 1246.5, "y": 1817.9, "state": "MP", "height_m": 91.4, "length_m": null,
            "opened": null, "river": "Narmada", "building": false, "lake": -2810519}],     // most prominent first
  "canals": [{"name": "Indira Gandhi Canal", "length_km": 836, "parts": [[…], …]}],          // longest first
  "falls": [{"id": "n459795464", "name": "Jog Falls", "x": 1039.42, "y": 2694.87, "state": "KA", "height_m": 253,
             "wikidata": "Q672241"}],                                         // tallest first, then those with a Wikidata item
  "seas": [{"name": "Bay of Bengal", "x": 2380.1, "y": 2540.7, "size": 150}],  // size: letter height in map km
  "lake_figures": {"15304": {"area_km2": 42, "note": null, "source": "https://…"}},           // by lake id; note: [English, Hindi] or null
  "river_facts": {"Ganga": {"source": ["Devprayag, …", "देवप्रयाग, …"], "ends": ["the Bay of Bengal", "बंगाल की खाड़ी"], "states": ["UK", …],
                            "tributaries": [["Yamuna", "यमुना"], …], "url": "https://…"}}       // texts are [English, Hindi]
}
```

* **Coordinate lists** (`rings`, `parts`): `[x0, y0, dx, dy, dx, dy, …]`, a position and then steps, all whole numbers;
  × `unit` = map km. `rings` follow the even-odd rule: inner rings are islands. They are not closed (first ≠ last point needed).
* **`lakes`**: `id` = the HydroLAKES id, or minus the OpenStreetMap id for a lake HydroLAKES lacks (then no volume or depth). `kind` is `"reservoir"`, `"lake"`, `"lagoon"` or `"unknown"` (HydroLAKES tells only
  large dams' reservoirs from lakes, so the rest count as one or the other only when a named source says which).
  `name` null = no source names it. `volume_mcm` million m³, `depth_m` mean depth: mostly modelled, null when not given,
  when the mean depth would be over 100 m (HydroLAKES has the full volume of a lake whose outline is a part of it), or when the lake is in `lake_figures`.
  `state` = the state/UT abbr at `x`, `y`, a point on the water.
* **`rivers`**: `rank` as in world.json (3 the greatest … 10), from the mapped length for `osm_rivers`. `length_km` is the
  mapped course from end to end, null for unnamed rivers and for `natural_earth` (the pieces of world.json `rivers` that no
  OpenStreetMap river follows). OpenStreetMap parts run downstream. `full_km` (only on the 29 rivers of `data/manual/river_lengths/`): the
  published length from source to mouth, the same on every piece of that river; pieces of a namesake far away have none.
* **`lake_figures`** (`data/manual/water_bodies/figures.csv`): the published area of a lake whose outline here shows only a part of it, or its dry season size. The
  card gives this area, not `area_km2`. **`river_facts`** (`data/manual/river_lengths/about.csv`): where each of the 38 rivers starts and
  ends, the states and UTs of India it crosses, from source to mouth, and its main tributaries.
* **`dams`**: `x`, `y` the true position; `lake` = the `id` of the lake it holds back, or null; a dam without a name (null) always
  has one. `building` true = under construction. Heights, lengths and opening years are null where no source gives them.
  Their switch is `dams`.
* **`canals`**: named canals of 20 km or more of mapped course, coded like `rivers`; a name in pieces more than 15 km apart is
  more than one entry. **`falls`**: `id` an OpenStreetMap node or way; `height_m` OpenStreetMap's or Wikidata's, or null (most).
  Both are drawn under the "Water bodies" switch.
* The browser draws `rivers` **instead of** world.json `rivers` while the "Water bodies" switch (`waters`) is on.

### mountains.json (after the first frame)

Peaks, passes and the names of ranges, built by `pipeline/build/mountains.py` and drawn by `web/js/ext/mountains/`. They
change no hex: a hex's height and relief are world.json's.

```jsonc
{
  "version": 1, "vintage": {"peaks": "Wikidata, December 2026", "ranges": "Natural Earth v5.1.2"},
  "sources": ["wikidata_mountains", "natural_earth_regions"],
  "rules": {"peaks": "…", "passes": "…", "ranges": "…"},
  "peaks": [{"id": "Q43512", "name": "K2", "elev_m": 8611, "x": 1299.84, "y": 296.61, "state": "LA"}],   // highest first
  "passes": [{"id": "Q866388", "name": "Khardung La", "elev_m": 5359, "x": …, "y": …, "state": "LA"}],    // highest first, then those with no height
  "ranges": [{"name": "Western Ghats", "kind": "range|plateau", "x": …, "y": …, "angle": 1.28, "length_km": 1185,
              "width_km": 228, "share_in_india": 1.0}]                                                    // longest first
}
```

* **`peaks`, `passes`**: `id` the Wikidata id; `x`, `y` the true position; `state` the state/UT of India's official outline the
  point lies in (or of the nearest Indian land hex, for a summit on the border line). `elev_m` metres; never null for a peak.
* **`ranges`**: where the label goes (`x`, `y`, a point inside India), its `angle` (radians, −π/2..π/2, clockwise from east as
  the map's y runs down; 0 for an area nearly as wide as it is long) and `length_km` / `width_km` (the extent in India along and across that axis). `share_in_india` is
  the part of Natural Earth's area for it inside India's official outline. A range's name may appear twice (Natural Earth
  draws the Western Ghats as two areas). The switch is `mountains`.

### terrain3d.json (when the map's peaks load) and terrain3d/&lt;id&gt;.json (when a peak's 3D view opens)

The ground around each peak of mountains.json, for the 3D view that opens from a peak's card. Built by
`pipeline/build/terrain3d.py` from the `terrain_tiles` source; drawn by `web/js/ext/mountains/view3d.js`. They change no hex.

```jsonc
// terrain3d.json: the index
{
  "version": 1, "vintage": "Terrain Tiles, zoom 9", "sources": ["terrain_tiles"], "rule": "…",
  "grid": 73, "step_km": 0.5, "half_km": 18.0,
  "peaks": {"Q43512": 8512}          // every peak id of mountains.json → its model summit (m)
}
// terrain3d/Q43512.json: one peak
{"version": 1, "id": "Q43512", "grid": 73, "step_km": 0.5, "summit_m": 8512, "h": [4890, 4911, …]}   // grid × grid
```

* **`h`**: whole metres on a square of side 2 × `half_km` centred on the summit's position in mountains.json, rows north to
  south and columns west to east, `step_km` apart (bilinear between the tiles' ~250 m pixels). Below 0 is the sea floor
  (the view draws sea there). Never null.
* **`summit_m`**: the highest tile pixel within 1 km of the summit's position (or the centre sample, if higher). A pixel
  averages its ground, so it is usually a little below the surveyed `elev_m`; the view says so when it is 400 m or more lower.

### nature.json (after the first frame)

Protected areas, named forests, where wild animals have been seen, and zoos and gardens, built by `pipeline/build/nature.py`
and drawn by `web/js/ext/nature/`. They change no hex: a hex's land cover (and the Tree cover lens, id `forest`) is world.json's.

```jsonc
{
  "version": 1, "vintage": {"osm": "OpenStreetMap, 21 December 2026 (Geofabrik)", "animals": "GBIF.org, December 2026"},
  "sources": ["osm_nature", "gbif_wildlife"],
  "unit": 0.05,                    // km per whole step of every coordinate list, as in waters.json
  "rules": {"areas": "…", "forests": "…", "animals": "…", "zoos": "…"},
  "area_states": {"w155466998": ["MP", "MH"]},       // areas that lie in two states or more: every state, the main one first
  "parks": [{"name": "Pench National Park", "hi": "पेंच राष्ट्रीय उद्यान", "states": ["MP", "MH"], "area": "w155466998", // id in areas, or null
             "x": 1423.0, "y": 1813.2, "source": "https://…"}],   // the published list of national parks; x, y null without a position
  "area_columns": ["id", "name", "kind", "area_km2", "state", "x", "y", "district", "wikidata", "animals", "rings"],
  "areas": [["r1234", "Kanha Tiger Reserve", "tiger_reserve", 2051.8, "MP", 1371.2, 1702.5, "Q…", ["tiger", "leopard"], [[…], …]]],
                                   // largest first
  "forest_columns": ["id", "name", "reserved", "area_km2", "state", "x", "y", "district", "rings"],
  "forests": [["w5678", "Saranda Reserved Forest", true, 820.4, "JH", …, …, [[…]]]],          // largest first
  "animals": [{"id": "tiger", "name": "Tiger", "scientific": "Panthera tigris", "sign": "🐅", "records": 2400, "areas": 90,
               "cells": [[x, y, records], …]}],                               // in order of importance; cells most records first
  "zoos": [{"id": "w91", "name": "Nehru Zoological Park", "kind": "zoo", "zoo": null, "area_km2": 1.4, "x": …, "y": …,
            "state": "TG", "wikidata": null}],                                // zoos, safaris and gardens largest first, then parks
  "ramsar": [{"id": "ramsar33", "name": "Sundarban Wetland", "hi": "सुंदरबन आर्द्रभूमि", "state": "WB", "x": 2497.1, "y": 1851.6,
              "year": 2019, "area_km2": 4230, "district": 734}]               // largest first
}
```

* **`id`**: the OpenStreetMap object, `w` (way), `r` (relation) or `n` (node) and its number. `wikidata` is its tag, or null.
* **`areas`**: `kind` is one of `tiger_reserve`, `national_park`, `wildlife_sanctuary`, `biosphere_reserve`, `elephant_reserve`,
  `conservation_reserve`, `community_reserve`, read from the name and the `protection_title` / `designation` tags. `rings` are coded
  like waters.json's (even-odd: inner rings are holes). `x`, `y` is a point inside, and `state` the state/UT it lies in.
  `area_km2` is the mapped area. A reserve contains parks and sanctuaries; each is its own row. `animals` lists the `animals` ids
  with at least one sighting inside the outline, in the `animals` order.
* **`ramsar`**: the Ramsar wetlands with a published position (`data/manual/ramsar/`): `year` of listing, `area_km2` of the listed site
  (null when not known), one point. `rules.ramsar` says which are left out.
* **`forests`**: `reserved` is true for a reserved or protected forest (by its name or tags).
* **`animals`**: `cells` pool the sightings into 10 km squares: the records' mean position and how many there are. `records` is
  their sum; `areas` the number of `areas` that list the animal; `sign` an emoji the map draws it with.
* **`zoos`**: `kind` is `zoo`, `safari`, `botanical_garden` or `park`; `zoo` is OpenStreetMap's `zoo=` tag (`petting_zoo`,
  `aviary`, `wildlife_park` …) or null; `area_km2` null for a place mapped as a point.
* The switches are `forests`, `protected`, `wildlife` and `zoos`. The hash key `animal` (an `animals` id) shows where that animal
  has been seen.

### transport.json (after the first frame)

Railway stations, metro systems and the smaller ports and fishing harbours, built by `pipeline/build/transport.py` and drawn by
`web/js/ext/transport/`. infrastructure.json's rail links, Major Ports and airports are not changed.

```jsonc
{
  "version": 1, "vintage": {"stations": "Wikidata, December 2026", "osm": "OpenStreetMap, 21 December 2026 (Geofabrik); …"},
  "sources": ["wikidata_stations", "osm_transport"],
  "unit": 0.05,                    // km per whole step of every coordinate list, as in waters.json
  "rules": {"stations": "…", "metro": "…", "harbours": "…"},
  "station_columns": ["id", "name", "code", "sitelinks", "state", "x", "y", "district"],
  "stations": [["Q235884", "Chhatrapati Shivaji Terminus", "CSMT", 56, "MH", 412.3, 2101.7]],   // most Wikipedias first
  "metros": [{"name": "Delhi Metro", "state": "DL", "x": …, "y": …, "length_km": 352.2,
              "lines": [{"name": "Pink Line", "ref": "7", "kind": "subway|light_rail|monorail", "colour": "#FC8EAC",
                         "length_km": 71.2, "parts": [[…], …]}],
              "stations": [["Rajiv Chowk", x, y], …]}],                                          // longest system first
  "harbours": [{"id": "w156026274", "name": "Mangalore Fishing Port", "kind": "port|harbour|fishing", "x": …, "y": …,
                "state": "KA", "wikidata": null}]                                            // ports, harbours, then fishing
}
```

* **`stations`**: `id` the Wikidata item; `code` Indian Railways' station code; `sitelinks` the number of Wikipedia editions with
  an article on it, the order the map names them in (a stand-in for importance, which Indian Railways publishes only zone by
  zone). `state` is the state/UT of India's official outline at the point.
* **`metros`**: one per network; `colour` is OpenStreetMap's (a CSS colour) or null; `length_km` of a line is one direction of its
  longest route, and of a system the sum of its lines. A station is listed under the system whose line passes within 1 km.
  `state` is where the middle of its lines lies (the Delhi–Meerut RRTS: UP).
* **`harbours`**: `id` an OpenStreetMap object (`w`, `n`, `r` and its number) or a Wikidata item (`Q…`). `kind` is read from the name:
  `fishing` (fishing harbour, fish landing centre), `harbour`, else `port`. A harbour within 8 km of a Major Port is not listed.
* The switches are `stations`, `metro` and `harbours`.

### names_hi.json (in the Hindi interface, or when somebody types Hindi in the search box)

Hindi names of places (`pipeline/build/names_hi.py`), from Wikidata's Hindi labels; the names of `web/js/i18n/names.hi.js` go before them.

```jsonc
{"version": 1, "vintage": "Wikidata, December 2026", "sources": ["wikidata_hindi_names"],
 "districts": ["निकोबार", null],          // in the order of world.json counties; null: not known
 "cities": {"27-501300000": "मुम्बई"},     // by cities.json id
 "rivers": {"Betwa": "बेतवा"},             // rivers and canals, by name
 "places": {"Q9141": "ताजमहल"}}            // every other row of search.json that has an id and a Hindi name, by id
```

### place_facts.json (when the first card of a place opens)

Written facts about the best known places (`pipeline/build/place_facts.py`), from `data/manual/place_facts/facts.csv`. The other facts on
a card (ranks, comparisons, the nearest city) are worked out in the browser from the layer files (`web/js/app/placeFacts.js`).

```jsonc
{"version": 1, "vintage": "December 2026",
 "facts": {"dams:Q69091": {                // map layer and id, as in a #site= link; a river in pieces under its first
   "en": ["…"], "hi": ["…"],               // the same facts, as many in each language
   "url": "https://en.wikipedia.org/wiki/Tehri_Dam"}}}  // the page they were read from
```

### cyclones.json (when "Cyclones year by year" is opened)

Every cyclone of the Bay of Bengal and the Arabian Sea, 1990–2025, hour by hour (`pipeline/build/cyclones.py`), from the source `ibtracs_ni` of the
`cyclones` lens; names and notes from `data/manual/cyclones/storms.csv`. Played by `web/js/ext/explore/cyclones.js`.

```jsonc
{"version": 1, "vintage": "…", "sources": ["ibtracs_ni"], "first_year": 1990, "last_year": 2025, "cyclonic_kt": 34, "gap_h": 24,
 "storms": [{                              // in the order they began
   "id": "2020136N10088",                  // IBTrACS storm id
   "year": 2020, "start": "2020-05-16T00:00Z",   // the first position IMD gives, UTC; `year` is its year, not IBTrACS's season
   "name": ["Amphan", "अम्फान"],            // [English, Hindi]; null for a storm without one
   "sea": "bay",                           // where its wind was strongest first: "bay" or "arabian"
   "peak_kt": 130,                         // strongest 3-minute wind, knots
   "over": ["WB"],                         // states whose hexes the centre passed over while at least `cyclonic_kt`, in that order
   "points": [[0, 2390, 2963, 25], …],     // hours after `start`, x and y (map km, may lie off the map), knots
   "note": {"en": "…", "hi": "…", "url": "https://…"}}]}  // the well known ones only
```

* Between two points more than `gap_h` hours apart the storm had died down: nothing is drawn there.
* `over` is as exact as a hex (16 km): islets without a hex of their own are missing, so an empty list does not say that India was spared.

### ages.json (when "Age pyramid" is opened)

Men and women of each age, Census of 2011 (`pipeline/build/ages.py` from the source `census_ages`). Shown by `web/js/ext/explore/pyramid.js`. Optional.

```jsonc
{"vintage": "…", "license": "…", "groups": ["0–4", …, "75–79", "80+"],   // 17 groups
 "unknown": 4489802,                                // people of India whose age is not known: in none of the lists
 "states": {"IN": [34 numbers], "AN": […], …},       // men of each group, then women. The states of today; "IN" is India
 "districts": {"001": […], …}}                       // the 640 districts of 2011, by the codes in `census_2011` of counties.json
```

The districts add up to India, and so do the states. A district of today has the sum of its districts of 2011, and the page says so where it has changed since.

### climate_2050.json (when "Your city in 2050" is opened)

What climate models say of each city and district (`pipeline/build/climate_2050.py`), from the source `climate_2050` (the extract in
`data/manual/climate_2050/`). Shown by `web/js/ext/explore/future.js`.

```jsonc
{"version": 1, "vintage": "…", "sources": ["climate_2050", "cru_cl2"],   // cru_cl2: the measured rain the models are held against
 "periods": [[1995, 2014], [2020, 2039], [2040, 2059]],                  // every figure is a mean of twenty years
 "models": {"fall": 27, "rise": 24},       // at least so many climate models are behind a figure
 "close": 1.5, "far": 2.5, "apart_km": 100,
 "city_ids": ["27-501300000", …],          // the cities of cities.json, in that order
 "cities": {"27-501300000": {
   // four rows: 1995–2014; now; around 2050 if emissions fall fast (SSP1-2.6); if they keep rising (SSP3-7.0). In each row the 10th percentile
   // of the models, their median and the 90th. "Now" is the mean of the two ways.
   "hot": [[0, 0, 2], …],                  // days a year of 35 °C and more
   "warm": [[51, 68, 80], …],              // nights a year that stay at 26 °C and more
   "temp": [[26.9, 27.0, 27.1], …],        // °C, mean of the year
   "rain": [[-10, 18, 54], …],             // % more or less than in 1995–2014: three rows, the first is now
   "twin": {"fall": {                      // the city whose climate now is nearest to this place's around 2050; "rise" likewise
     "at": [[272, 1.4], [272, 2.1], null], // [index in city_ids, distance in °C] by the low end, the median and the high end of the models; null: none within `far`
     "own": 1.1}, "rise": {…}}}},          // distance to the place's own climate now. Up to `close` two climates are much alike
 "districts": [{…}, …]}                    // the same for each district, in the order of world.json's `counties`; null without a figure
```

* `twin` is `null` where the models' rain of 1995–2014 is over 1.6 times the measured rain or under 1/1.6 of it. Such cities are nobody's twin either.
* How the distance is worked out stands at the top of the builder. A twin is at least `apart_km` away.

### eras.json (when "India through the ages" is opened)

Sixteen eras of India's history (`pipeline/build/eras.py`), from `data/manual/eras/eras.json` (texts, and outlines drawn by hand in longitude and latitude), heritage.json and
wonders.json. Shown by `web/js/ext/explore/eras.js`.

An era may carry `edicts`: `[[name_en, name_hi], x, y, "rock" | "pillar"]`, the best-known places where a king's words are
cut in stone (the Mauryas: Ashoka's edicts). In search.json a national park that lies in two states names the second one
in `also`.

```jsonc
{"version": 1, "sources": ["wikidata_heritage", "unesco_whc"],
 "eras": [{                                 // the oldest first; `years` never overlap
   "id": "mauryas", "name": ["Mauryas", "मौर्य"], "when": ["320–185 BCE", "…"],   // texts are [English, Hindi]
   "shown": ["about 250 BCE, under Ashoka", "…"],                                // the time of the outlines
   "years": [-320, -185],                   // a site built in these years is of this era; BCE is negative
   "text": ["…", "…"], "src": ["https://en.wikipedia.org/wiki/Maurya_Empire"],
   "powers": [{
     "name": ["Mauryas", "मौर्य"], "short": ["…", "…"],   // short: for the map, where the name is long (optional)
     "sure": "rough",                       // how well the outline is known: "finds" (where towns were dug up), "guess", "rough", "fair"
     "at": [1439, 1793],                    // where the name stands, map km
     "capital": [["Pataliputra", "पाटलिपुत्र"], 2124, 1419],   // missing where none is shown
     "area": [[x0, y0, x1, y1, …], …],      // closed rings, already rounded; they run out to sea, so clip them to land
     "edge": [[x0, y0, …], …],              // the parts of the rings over land, outside `states`: the lines to draw
     "states": ["JK"],                      // today's states whose hexes belong to it as well ([]: none)
     "over": true, "quiet": true}],         // over: lies on top of the realm before it; quiet: no name on the map (both optional)
   "places": [[["Taxila", "तक्षशिला"], 1022, 428], …],
   "sites": [["heritage", "Q181123", "Sanchi Stupa", 1190, 1700, "MP", null], …]}]}  // layer, id, name, x, y, state, when (as in heritage.json `built`)
```

* The outlines are approximate and the page must say so. Where a realm's border is India's official boundary of today, `states` gives it, never a hand-drawn line.
* `sites`: first those named by hand for the era, then every heritage site with a date in `years`, the best known first.

### trains.json (when "Trains through a day" is opened)

Every train of the timetable of 2016 with its way, minute by minute (`pipeline/build/trains.py`), from the source `train_timetable`. Played by
`web/js/ext/moving/trains.js`. It is a timetable, not where trains are, and the page must say so.

```jsonc
{"version": 1, "vintage": "…", "sources": ["train_timetable"], "year": 2016, "kinds": ["fast", "superfast", "express", "local"],
 "stations": [["HWH", "Howrah", 2455.5, 1762.3, "Q986105"], …],   // code, name, x and y (map km), Wikidata id (for the Hindi name) or null
 "lines": [0, 1, 1, 2, …],                   // the railway: pairs of stations next to each other
 "trains": [["12301", "Howrah – New Delhi Rajdhani Express", 0, 1447,       // number, name, kind, km (or null)
   1015,                                     // when it starts, minutes after midnight (Indian time)
   [3218, -3, 62, 17, …],   // its stations: the first, then each as a step from the one before
   [0, 6, 9, 30, …],   // minutes on the way to each station, from when it left the one before
   [0, 0, 2, …]]]}   // minutes it stands there; 0: it passes
```

* Between two stations a train is on the straight line between them, at an even speed. A station it only passes is left out where that moves it by
  no more than 2 km. Where the timetable is silent for over 15 km, the way follows `lines`.
* Left out: specials (numbers that begin with 0), slip coaches, trains with too few known stations, and everything outside India.
* The source has no days of the week, so the page runs every train every day and says so.

### outlines.json (when the map to print is opened)

The real borders of districts, states and India (`pipeline/build/outlines.py`), from geoBoundaries' districts, for paper. The map itself never uses them.

```jsonc
{"version": 1, "vintage": "…", "sources": ["india_boundaries"],
 "unit_km": 0.01,
 "lines": [[0, -1, [298411, 312077, 12, -40, …]], …],   // [district, the district on the other side or -1, x0, y0, dx, dy, dx, dy …]
 "districts": [[2998.12, 3121.4, 7.9], …],   // in the order of world.json counties: x, y of the point farthest from the border of its largest part, and how far (km)
 "states": [[2986.67, 2858.54, 11.0], …]}    // the same, in the order of world.json states
```

* A line lies between the same two districts from end to end, and each border is in the file once. Points are map km in units of `unit_km`, the first
  absolute, the others the step from the one before. A closed line repeats its first point.
* A state's border is the lines with one of its districts on one side only; India's outline is those with -1. They always close.
* Simplified by at most a thousandth of the longer side of the smallest state they touch (0.03–0.8 km). Islets under 0.5 km² are left out, unless a
  district has nothing larger. `check` fails if India's outline misses a boundary point or is more than 0.5% off the official area.

### true_size.json (when "True size" is opened)

Outlines of India, its states and 173 countries, to lay one over another (`pipeline/build/true_size.py`; drawn by `web/js/ext/trueSize/`).

```jsonc
{"version": 1, "vintage": "…", "sources": ["india_boundaries", "country_outlines"],
 "india": [{"id": "IND", "en": "India", "km2": 3281232, "at": [82.1, 22.9], "unit_km": 1.0, "rings": [[x0, y0, dx, dy, …], …]}, …],   // India, then the states of world.json by abbr
 "countries": [{"id": "DEU", "en": "Germany", "hi": "जर्मनी", "far": 1, …}, …]}   // the same keys; far: parts over 900 km from the rest are left out
```

* Every shape is in km (times `unit_km`, steps as in outlines.json) in a Lambert azimuthal equal-area projection around its own middle `at` (lon, lat),
  north up, y down. So all shapes can be drawn at one scale. The first point is not repeated; the largest ring comes first, holes are by the even-odd rule.
* `km2` is the area of the outline before it is simplified, inland waters included. Official areas differ by a few per cent.
* India and the states come from outlines.json, the countries from Natural Earth's India-view file. Countries under 2,000 km² are left out (but for
  Singapore, Hong Kong and Bahrain). `check` fails if India's outline misses a boundary point, if a country holds one, or if a shape's drawn area is off by 3%.

### voices.json (when "Hear the languages" is opened)

Words spoken in the languages of India (`pipeline/build/language_voices.py`); read by `web/js/ext/languages/model.js`.

```jsonc
{"version": 1, "vintage": "…", "sources": ["language_voices"],
 "words": [{"id": "hello", "en": "Hello", "hi": "नमस्ते", "shared": 1}, …],   // in the order shown; shared: offered for "One word, all over India"
 "licences": {"CC BY-SA 4.0": "https://…", "CC0": "https://…"},
 "languages": [{"id": "telugu", "en": "Telugu", "hi": "तेलुगु", "own": "తెలుగు",   // id: as `language` in counties.json
   "words": {"hello": {"text": "నమస్కారం", "latin": "namaskāram", "sound": "https://upload.wikimedia.org/…/….wav.mp3", "voice": "V Bhavya", "licence": "CC0", "page": "https://commons…"}},
   "states": {"TS": {…}}}]}   // the names of states, by abbr
```

* A word or a language without a free recording is left out; the page says so. `check` fails if an address, a speaker or a licence is missing.
* `sound` is the MP3 that Wikimedia Commons makes of the recording. The browser plays it from there, so the Content-Security-Policy
  (`pipeline/site_headers.py`) allows that one host.

### built_up.json (when "Cities growing since 1975" is opened) and built/&lt;city id&gt;.png (when a city is chosen in it)

The ground under buildings in steps of five years (`pipeline/build/built_up.py`), from the source `built_up` (the extract in `data/manual/built_up/`).
Shown by `web/js/ext/built/`.

```jsonc
{"version": 1, "vintage": "…", "sources": ["built_up"],
 "years": [1975, 1980, …, 2020],        // ten. Seen by satellites: 1975, 1990, 2000, 2014, 2018; the others are worked out from these
 "share": 0.1,                          // a spot of a picture counts as built over from this share of it under buildings
 "india_km2": [8278, …],                // the sum of `hexes`, one figure for each year
 "cities": {"07-500100000": {           // every city of cities.json
   "km": 38,                            // the circle looked at, around the city's place on the map: wider for more people
   "built_km2": [295.57, …],             // km² under buildings in the circle, other towns in it included
   "near": [["09-501300000", 20.4, -1.6], …]}},  // other cities in the picture, largest first: km to the east and to the south of the middle
 "hexes": {"12135": [3702, …]}}         // by hex index: hundredths of a km² under buildings. An Indian hex that is not there has none (0, not unknown)
```

* A picture is grey with 4 bits a pixel, about 93 m high and a little less wide: 0 not built over by 2020, 1 by 1975, 2 by 1980 … 10 by 2020. It reaches `km`
  to each side of the middle. In the source ground that is built over stays so, so a figure never falls.

### people_1901.json (when "People since 1901" is opened, or the bars on a state's or district's card come into view)

The people of the twelve censuses from 1901 to 2011 (`pipeline/build/people_1901.py`), from the source `people_1901` (`data/manual/people_1901/`).
Shown by `web/js/ext/moving/people.js`; the sums are in `peopleModel.js`.

```jsonc
{"version": 1, "vintage": "…", "sources": ["people_1901"],
 "years": [1901, 1911, …, 2011],           // every row below has one count for each
 "india": [238396327, …],
 "states": {"RJ": [10294090, …], …},       // by abbr. null: no count (Arunachal Pradesh before 1961)
 "districts": {"001": [110979, …], …},     // by the code of the district of 2011; on the borders of 2011 in every year
 "estimated": {"090": [0, 1, 2, 3, 4, 5]}, // the places in `years` where a district has no count of its own and its state's rest was shared out
 "was": ["638", "255;249", null, …],       // for each district of world.json's `counties`: the 2011 district(s) it was. null: never counted
 "same": [1, 0, …]}                        // 1: it still is that district; 0: made or changed since, so the figures are its former district's
```

* `check` holds 2001 and 2011 against counties.json for every district that is the same.
* No census was held in Jammu and Kashmir (with Ladakh) in 1951 and 1991 or in Assam in 1981. The Census's own figures between the counts stand there; the page marks them ≈.

### city_growth.json (soon after the start)

`pipeline/build/city_growth.py` from the `city_growth` source; read by `web/js/ext/growth/`. `{"version": 1, "vintage": "…", "sources": ["city_growth"], "years": [2001, 2011],
"people": {"27-501300000": 16434386, …}}`: the people of 2001 by the id of cities.json, whose `population` is the count of 2011. A city that is not
there has no arrow: its count is not known, or of another area than that of 2011 (Kerala's urban agglomerations, cities that more than doubled).

### place_of_day.json (when the welcome card or the Explore menu opens)

`pipeline/build/place_of_day.py` from web/data's own files; read by `web/js/ext/explore/placeOfDay.js`. `{"version": 1, "vintage": "…", "places": {"city": […], "peak": […],
"monument": […]}}`, each `{"layer": "peaks", "id": "Q1061065", "en", "hi" (or null), "state": "LA", "fact", "fact_hi"}`: the first fact of place_facts.json. The day
chooses the kind and the place.

### gondwana.json (when "From Gondwana to the Himalaya" is opened)

Where the land stood over the last 300 million years (`pipeline/build/gondwana.py` from the `plate_model` source; drawn by `web/js/ext/gondwana/`).

```jsonc
{"version": 1, "vintage": "…", "sources": ["plate_model", "india_boundaries"],
 "ages": [0, 5, …, 300],                        // million years ago, evenly spaced
 "india_plate": 501,
 "india": [[lon, lat, lon, lat, …], …],         // the official outline of today, tenths of a degree
 "names": {"africa": {"plate": 701, "at": [24, -2]}, …},   // where a name stands today (degrees), and the plate it moves with
 "plates": [{"id": 501, "turns": [[x, y, z] | null, …],    // one for each age: how to turn today's points to where they stood
             "pieces": [{"from": 250, "ring": [lon, lat, …]}, …]}, …]}   // today's coastline; from: the age it came to be, where that is later than the start
```

* A turn is the x, y, z of a unit quaternion times 10,000; w is the positive rest. `null`: the model does not say where the plate was, and it is not drawn.
* Plates that never part by more than half a degree are stored as one. Pieces under 4,000 km² are left out; lines are simplified to 18 km.
* `check` fails if India's outline misses a boundary point, if a plate is not at its place today, or if India does not go north as in the model.

### india_world.json (when "India in the world" is opened)

Ten figures of every country (`pipeline/build/india_world.py` from the `world_bank` source); read by `web/js/ext/explore/indiaWorldModel.js`, which works out the ranks.

```jsonc
{"version": 1, "vintage": "World Development Indicators, updated 2026-12-16", "sources": ["world_bank"], "rule": "…",   // how the year is chosen
 "countries": [["AF", "Afghanistan"], …],   // ISO code (JG: Channel Islands, XK: Kosovo) and the World Bank's name
 "measures": [{"key": "gdp", "unit": "usd", "kind": "total", "year": 2025, "world": 118619000000000, "values": [17000000000, null, …]}]}   // in the order of countries
```

* `unit`: `people`, `years`, `usd` (US dollars of that year, the one place where money is not in rupees), `count`, `share` (0..1), `km2`, `tonnes`.
* `kind`: `total` (India's share of `world` can be given) or `each` (a figure for one person). `world` is the World Bank's own figure, not our sum or mean.
* All countries of a measure are of the same year. `null`: the country has no figure for it.

### relief.json (when "India in 3D" is opened)

The ground of India every 4 km and its long rivers (`pipeline/build/relief.py` from the `relief_tiles` source, `outlines.json` and `waters.json`); drawn by
`web/js/ext/india3d/`, which takes the borders from `outlines.json`. It changes no hex.

```jsonc
{"version": 1, "vintage": "Terrain Tiles, zoom 7", "sources": ["relief_tiles", "india_boundaries", "osm_rivers"], "rule": "…",
 "step_km": 4, "cols": 934, "rows": 933,   // cells of the map from its north-west corner; the centre of (col, row) is ((col + .5) * step_km, (row + .5) * step_km)
 "india": [[], [270, 3], …],               // a row: [first cell, how many, …] of the cells that have a height: India's official outline and 2 cells around it
 "h": [4812, -35, 120, …],                 // their heights, row by row: metres, each the step from the one before (the first from 0); the sea by the coast is 0
 "land": [[0, 214], …],                    // a row: the cells of land of any country, only to draw the coast of the neighbours, which have no heights, names or borders
 "highest_m": 7314,
 "rivers": [{"name": "Ganga", "km": 2002, "parts": [[x0, y0, x1, y1, …]]}, …]}   // named rivers of 300 km or more, where they are in India; map km
```

* A height is the mean of its cell, so a peak is lower than its summit (Kanchenjunga is 8,586 m): the view draws the peaks of `mountains.json` with their own.
* `check` fails if a cell of India's official outline has no height, or if the grid does not cover the map of `world.json`.

### raindrop.json (when "Follow a raindrop" is opened)

Which way rain runs off the ground, and which river runs into which (`pipeline/build/raindrop.py` from the `relief_tiles` source, `outlines.json` and `waters.json`); read by
`web/js/ext/raindrop/model.js`. Worked out, not surveyed. It changes no hex.

```jsonc
{"version": 1, "vintage": "Terrain Tiles, zoom 7", "sources": ["relief_tiles", "india_boundaries", "osm_rivers"], "rule": "…",
 "step_km": 2, "cols": 1868, "rows": 1866,
 "india": [[], [540, 7], …],               // a row: [first square, how many, …] of the squares of the file: India's official outline and 3 squares around it
 "flow": "6665r…",                         // one letter for each of them, row by row
 "unit": 0.05,                             // km per whole step of the lists of points below
 "ends": ["dry", "lake:Pangong Tso", "out:BD", "rann", "sand", "sea:Arabian Sea", …],
 "joins": [[1204, 37], [-4], [88, 0, [x, y, …]], null, …],   // one for each piece of river of waters.json: its `rivers` in order, and the `parts` of each
 "arms": [[22, 569, 124, 0]]}              // [piece, point, piece, point]: the Ganga is left there for the Hooghly, which reaches the sea inside India
```

* **`flow`**: `0` to `7` the next square (`0` north, then clockwise by 45°), or where the way over the ground ends: `r` a mapped river, `s` `a` `g` `i` the Bay of Bengal,
  Arabian Sea, Gulf of Mannar and Andaman Sea, `l` a lake without an outflow, `k` the Rann of Kutch, `d` dry ground in the Thar, `P` `C` `N` `T` `B` `M` Pakistan, China, Nepal,
  Bhutan, Bangladesh, Myanmar.
* **`joins`**: `[piece, point]` the river it runs into and the point of that line (from 0) where it does, or `[-1 - k]` for `ends[k]`. A list of points (`x, y, x, y`, whole
  `unit`s, not steps) after either is the way between, where the line stops short. `null`: a coarse piece of Natural Earth abroad.
* **`ends`**: `sea:` and `lake:` with the name, `out:` with the country's ISO code, `rann`, `sand` (dries up), `dry` (the map does not know the way on).
* `check` fails if water runs in a circle, or if `joins` and the pieces of `waters.json` differ: after `build waters`, `build raindrop` too.

### citymaps.json (the list of illustrated city maps)

Every city of cities.json, and Jaisalmer, as drawn picture maps (`pipeline/build/city_maps.py` from the `city_maps` source; the screen is
`web/js/ext/cityMap/`). Pictures, not maps to measure on. The browser loads this list with the first map, and of the maps only those opened.

```jsonc
{"version": 1, "vintage": "…", "sources": ["city_maps"], "rule": "…",
 "cities": [{"slug": "jodhpur", "city": "08-501600000", "en": "Jodhpur", "hi": "जोधपुर", "state": "RJ", "places": 12, "own": true}, …]}
 // city: its id in cities.json, null for a town too small for that file (Jaisalmer); own: its landmarks were placed by hand and drawn one by one
```

`citymaps/<slug>.json`, one city. Every position is in whole metres from the picture's top left corner, x to the right and y **towards the reader**;
lines and rings are flat lists `[x0, y0, x1, y1, …]`, and an area is a list of rings (outline, then holes).

```jsonc
{"version": 1, "city": "08-501600000", "en": "Jodhpur", "hi": "जोधपुर", "state": "RJ",
 "about_en": "…", "about_hi": "…",                 // a line above the list; null for the cities that are not own
 "fact_en": "…", "fact_hi": "…", "source": "https://…",   // the fact about the city: facts.csv, layer cities
 "id": "jodhpur", "lat": 26.2915, "lon": 73.0262,  // the middle of the picture; the id is also the seed of what is made up
 "up": 0, "w": 5000, "h": 4300,                    // the compass bearing at the top (Udaipur 90, Varanasi 302); size in metres
 "step": 100, "heights": [[231, …], …],            // metres above the sea every `step` metres, rows from the far edge to the near one
 "core": […],                                      // the old town, one ring
 "main": […], "through": […], "lanes": […], "rail": […], "streams": […], "walls": […],   // lines
 "water": […], "greens": […], "woods": […],        // areas
 "houses": [x, y, a, b, turn, floors, old, …],     // in sevens: middle, sides (m, as drawn), degrees, floors (0: not known), 1 in the old town
 "places": [{"id": "mehrangarh", "art": "mehrangarh", "size": 600,   // the drawing's name ("any:temple": the general one of a kind) and width in metres; null and 0: only a number
             "kind": null,                         // what a place chosen by rule is (KIND_NAMES in cityMap/content.js); null for one placed by hand
             "lat": 26.2981, "lon": 73.0186, "x": 1741, "y": 1419, "en": "…", "hi": "…",
             "fact_en": "…", "fact_hi": "…", "source": "https://…"}]}   // no fact: null; a source without a fact is a page to read on. hi may be null for a place chosen by rule
```

* Real: streets, railways, water, city walls, parks, heights, and where and how large the chosen houses are (small ones are enlarged; most are left out).
* Made up, with a fixed seed: the colours of houses, trees, people, animals, boats and kites. The landmarks are our own drawings, much enlarged.
* `check` fails if a city that is not null is missing from `cities.json`, a place lies outside its picture, a fact lacks Hindi or a source, or a city has no fact.

### search.json (when the search box is first used)

The names of everything on the map but states, districts and cities (`pipeline/build/search_index.py`), copied from the layer files, so the
browser need not load those files to find a name. `check` fails when it no longer matches them.

```jsonc
{"version": 1,
 "columns": ["kind", "id", "name", "state", "size", "x", "y", "district", "w", "h", "also"],
 "rows": [["tomb", "Q9141", "Taj Mahal", "UP", 188, 1419.7, 1256.2, 638],                              // trailing nulls are left out
          ["airport", "DEL", "Indira Gandhi International Airport", "DL", 79259890, 1330.7, 1100.3, 146, null, null, "DEL New Delhi airport"]]}
```

* `kind`: `river`, `canal`, `reservoir`, `lake`, `lagoon`, `water` (kind not known), `dam`, `waterfall`; `peak`, `pass`, `range`, `plateau`; the
  nature.json area kinds, `ramsar`, `forest`, `reserved_forest`, `zoo`, `safari`, `botanical_garden`, `city_park`, `animal`; `station`, `metro`,
  `small_port`, `harbour`, `fishing_harbour`; `town`; the heritage.json site kinds and `circuit`; `major_port`, `airport`;
  `world_heritage`, `wonder_park`, `university`; `r:<resources.json type>`. `web/js/app/searchIndex.js` says how each reads.
* `id`: the thing's id in its own file (for `r:` its index in resources.json `items`; for a river `river:<name>`; a river with a `full_km` is one row, at its longest piece; and `river:<name>:<n>` for
  the n-th of a name in waters.json), null where that file has none.
* `size`: its measure, null when not known: km (river, canal, range, metro), km² (lakes, areas, forests, zoos), m (dam, waterfall, peak,
  pass), people (town), tonnes (major_port), passengers (airport), Wikipedias with an article (station, heritage sites), protected areas
  it was seen in (animal), sites (circuit), the type's unit (`r:`).
* `x`, `y`: map km; with `w`, `h` the centre and size of its box. `also`: other words that find it (a station's code, an airport's city);
  for a river the states it runs through, by abbreviation ("MP MH GJ"; as published for the great rivers, else from the hexes its line crosses);
  for a Ramsar wetland its Hindi name; for a town, a port or a heritage site its other names, with commas between them ("Golden Temple, Swarna Mandir").
* Left out: things with no name, river pieces under a tenth of the longest river of that name, and a wonder within 5 km of a
  heritage site of the same name. A mountain range drawn in several pieces is one row.

### towns.json (after the first frame)

Towns of 15,000 people or more that are not one of cities.json's census cities, built by `pipeline/build/towns.py` from
`geonames_cities` and drawn by `web/js/ext/towns/` (switch `towns`).

```jsonc
{
  "version": 1, "vintage": "GeoNames cities15000", "sources": ["geonames_cities"],
  "rule": "…",
  "columns": ["id", "name", "population", "state", "x", "y", "district"],
  "towns": [[1264728, "Luckeesarai", 99979, "BR", 1903.2, 1352.8, 91], …]      // biggest first; a null population last of all
}
```

* `id` is the GeoNames id. `population` is GeoNames' figure (mostly Census 2011), or **null** where GeoNames gives 100,000 or
  more: every town that big is one of the cities, so such a figure is a district's or a city's. A null is ranked as 15,000.
* A place is left out if it is a city or one of a city's member towns (by name), lies on one of a city's hexes, is a section
  of another place (GeoNames PPLX) or, with a figure of 100,000 or more, lies within 30 km of a city.

### heritage.json (after the first frame)

Pilgrimage and heritage sites, built by `pipeline/build/heritage.py` from `wikidata_heritage` (the extract and hand-made
circuit list in `data/manual/heritage/`) and drawn by `web/js/ext/heritage/` (switch `heritage`). About 0.76 MB (240 kB gzipped).

```jsonc
{
  "version": 1, "vintage": "Wikidata and Wikipedia, December 2026", "sources": ["wikidata_heritage"],
  "columns": ["id", "name", "kind", "sitelinks", "state", "x", "y", "asi", "whs", "circuits", "listed", "district", "note"],
  "kinds": {"temple": {"label": "Temple", "group": "hindu"}, …},   // group: hindu, muslim, sikh, christian, buddhist,
                                                                   // jain, jewish, or heritage (fort, palace, tomb, monument, museum, shared)
  "circuits": [{"id": "jyotirlinga", "name": "The twelve Jyotirlingas", "faith": "Hindu",
                "source": "https://en.wikipedia.org/wiki/Jyotirlinga",
                "unmapped": [{"name": "Bhavishya Badri", "why": "no published position"}]}, …],   // 18 circuits
  "built": {"Q9141": ["1631", ["Islamic architecture", "Mughal architecture"], ["Shah Jahan"]], …}, // 833 of the 7,967 sites: when begun or
        // built (a year, "1650s", "c13" = 13th century, or null), styles, founders or dynasty, as Wikidata has them (built.csv); no entry: it says nothing
  "rules": {"sites": "…", "circuits": "…"},
  "sites": [["Q9141", "Taj Mahal", "tomb", 180, "UP", 1419.7, 1256.3, "N-UP-A12", true, [], false, 638, null], …]  // most Wikipedias first
}
```

* `id` is the Wikidata item. `kind` is one of `kinds`: from the item's class (temple, mosque, dargah, gurdwara, church,
  synagogue, jain, buddhist, palace, fort; a "church" named as an ashram is an `ashram`; a sacred town, confluence or hill
  of the pilgrimage list is a `place`), else, for a monument the ASI catalogues, from the words of its class (`tomb`),
  else `monument`. A temple or monument with "Jain" or "Buddhist" in its name takes that kind, and `corrections.csv` sets the
  best known by hand (`shared`: a site of several faiths, as Ellora). `sitelinks` is how many Wikipedias have an article on it: the order the map draws them in.
* `asi` is the ASI monument number (Wikidata P1371) or **null**; `whs` is true when Wikidata lists the item as a World Heritage
  Site or a part of one (the sites themselves are wonders.json's); `circuits` lists the circuit ids it belongs to (`[]`: none);
  `listed` is true for a circuit member or another place of the pilgrimage list (`data/manual/heritage/pilgrimage.csv`), which
  the map shows from a middle zoom. An id starting `h-` is a hand-placed site with no Wikidata item.
* `note` is one sentence for the card, or **null**: a rival place of the same shrine, or which faiths a `shared` site belongs to.
* A circuit's `unmapped` names its members that have no point: no published position, not on Earth, or outside India's
  official boundary.
* `state` is the state/UT of India's official outline at the point; a point just off the outline takes the state of the
  nearest Indian land hex within two hexes, and one with none is left out.
* `check` fails on an unknown kind, state or circuit, a point off the map, a repeated id, an order that is not most
  Wikipedias first, a circuit member that is not `listed`, a malformed `unmapped`, or a circuit with no site.

## Plain pages (places/…, made when the site is packaged)

`pipeline/pages/` writes HTML from the files above, and nothing else, into the package; the preview server makes a page when it is asked for one. None is in
web/. `places/index.html`, `places/<state>.html`, `places/<state>/<district>.html`, `places/<state>/cities/<city>.html`, the same under `places/hi/`, the ground
of the maps as `places/map/<state>.svg` and `places/map/india.svg`, and `sitemap.xml` and `robots.txt`. A name in an address is in lower case with a hyphen for
everything but letters and digits: `slug()` in `pipeline/pages/__init__.py` and in `web/js/app/placePage.js` must stay the same. The two districts without a census
have no page. A column renamed in counties.json or a sister file must be renamed in `pipeline/pages/figures.py`.

## Live data (fetched by the browser; never in web/data)

The weather and air of each city **now** come from Open-Meteo, a free service that needs no key and allows browser
requests from any site (CORS). The visitor's browser fetches them while the map is open (`web/js/ext/live`), so no
file in `web/data` holds them and `pipeline check` never sees them. The rule: **a value is shown only if its
time is no more than 2 hours old.** A failed request, a refused one (over the call budget) or an older value shows
"no live data", never an old number. Every value is shown with its time (IST).

* Weather: `https://api.open-meteo.com/v1/forecast`, `current=` temperature_2m, apparent_temperature,
  relative_humidity_2m, precipitation, wind_speed_10m, wind_direction_10m, `timeformat=unixtime`. These are model
  values (15-minute steps interpolated from hourly ones for India), not station readings.
* Air: `https://air-quality-api.open-meteo.com/v1/air-quality`, `current=pm2_5,pm10` plus `hourly=` pm2_5, pm10,
  nitrogen_dioxide, sulphur_dioxide, ozone, carbon_monoxide with `past_hours=24&forecast_hours=1`: 25 hourly values
  ending at the current hour, all in μg/m³. They are CAMS model values, about 45 km apart and updated a few times a day.
* The AQI is India's National AQI (CPCB), worked out in the browser (`ext/live/model.js` `naqi`) from those values: PM2.5,
  PM10, NO2 and SO2 as 24-hour means, and O3 and CO as 8-hour means (CO in mg/m³). Each value gets a sub-index from CPCB's
  breakpoints, and the AQI is the highest of them. It needs at least 3 pollutants, one of them PM2.5 or PM10.
  In the Severe band (401–500) CPCB gives no upper concentration, so the AQI is shown as "401+".
* The rain of the next 7 days (`daily=precipitation_sum,precipitation_probability_max&forecast_days=7`, Indian days), one call for the
  one city or district whose card is open; kept in memory for 3 hours, not in `localStorage`. A forecast, so the 2-hour rule does not apply.
* Each city gets one location per request. Open-Meteo counts each location as one call, and its free,
  non-commercial limits are 600 calls a minute, 5,000 an hour and 10,000 a day, per IP address. The browser keeps a count
  in `localStorage` (`bharatvarsh.live.calls`) and stops below them, at 500, 4,000 and 8,000.

Records the extension keeps per city id (in memory and in `localStorage` `bharatvarsh.live.cache`):

```jsonc
{
  "weather": {"time": 1797920100000, "interval": 900,   // ms since 1970 (start of the model step); step in seconds
              "temp": 30.7, "feels": 31.9, "humidity": 34, // °C, °C, %
              "precip": 0.0, "wind": 2.3, "wind_dir": 252}, // mm in the step before `time`; km/h at 10 m; degrees it
                                                           // blows from. Any value may be null.
  "air": {"time": 1797919200000, "interval": 3600,
          "pm25": 149.5, "pm10": 169.5,                    // μg/m³, this hour
          "aqi": 312, "above": false, "category": 4,        // above: Severe, shown "401+"; category 0 Good … 5 Severe
          "dominant": "pm25", "pollutants": 6},             // the pollutant with the highest sub-index; how many counted
  "weatherAt": 1797920463000, "airAt": 1797920463000,      // when each was last asked for (even if it failed)
  "weatherFailed": false, "airFailed": false
}
```

**Lenses.** `web/js/live.js` `withLiveLenses(lensFile, size)` adds a group `live` ("Live now") and two lenses, whose
`values` (one per cell) start as all null. `ext/live` fills them while one of them is on: a land hex gets the value
of the nearest city whose position is within 50 km of the hex's centre, if that value is fresh. Every other hex is null.

| id | format | values |
|---|---|---|
| `live_temperature` | `float`, `°C`, domain [-10, 45] | the air temperature now |
| `live_aqi` | `category`: `good, satisfactory, moderate, poor, very_poor, severe` | the CPCB AQI category now |

Both have `source: "open_meteo"`, which is not in sources.json because nothing is downloaded at build time, so they
carry `source_label`, the text the legend shows in place of the source's title and vintage. `note` is rewritten with the
time span of the values shown.

## sources.json

A list of `{id, title, publisher, homepage, license, description, used_for, vintage, files: [{file, url, retrieved, sha256, bytes}]}`.
`files` lists only files the latest `process()` used (`_files`), or every manifest entry if the source didn't say. A file
saved by `download_prefix()` has a `partial` note in the manifest, and its `sha256`/`bytes` describe the saved part.

## Browser module boundaries (web/js)

* `world.js`: `prepareWorld(world, cities, extras) → w` with `w.grid`, `w.raw`, `w.stateColor[]`, `w.cityByCell: Map<cell, city>`;
  `applyLens(w, lens, band = null)` sets `w.colors`/`w.rgb`; exports `WATER = -1`, `FOREIGN = -2`.
* `camera.js`: `Camera` with `fit()`, `toScreen()`, `toWorld()`, `zoomAt()`, `panBy()`, `centerOn()`, `flyTo(x, y, scale, ms)`,
  `step(dt) → bool stillMoving`, `view()`.
* `render/*`: map drawing and banners. `main.js` owns input, state and wiring. `ui/*` owns DOM panels.
* The `state` object (owned by `main.js`, read by `render/*`): `cities`, `lens` (a lenses.json lens or null = terrain),
  `band` (`[t0, t1]` in normalised lens units 0..1, or null: cells outside are dimmed, see `applyLens`), `hoverCell`,
  `selectedCity` (a city object or null), `selectedState` (a state index, abbr, code or `{index|abbr|code}`, or null;
  resolved with `world.js` `stateIndex(w, ref)`), `showResources`.
* `render/snapshot.js`: `renderToCanvas(target, cam, w, state, nation, opts) → {cam, hits}` draws a full frame off-screen
  (share images, OG cards) without touching the on-screen cache. `target` is a canvas, OffscreenCanvas or 2D context;
  `opts`: `banners = true`, `overlay = true`, `dpr = 1`, `fit = "contain"|"cover"|"same"`, or an explicit `scale`, `x`, `y`.

## Browser extension API (window.__app; main.js "extension API", app/api.js)

Extensions live in `web/js/ext/<name>/index.js` and export `install(app)`; `ext/index.js` loads `cityView`, `advisors`,
`layers` (roads, rail, ports, airports and wonders), `waters` (lakes, rivers, sea names), `mountains`, `nature`
(forests, protected areas, wildlife, zoos), `transport` (railway stations, metros, harbours), `towns`, `cityMap`
(`app.cityMap.open(slug, place)`: an illustrated city map, `#citymap=jodhpur.clock-tower`), `india3d`
(`app.india3d.open({mode, look, section, lens, level})`: India as a relief model) and `live` (the weather and air now, see "Live data"). The API:

**Data.**
* `app.data.<name>`: the core files (`world`, `cities`, `states`, `nation`, `lenses`, `resources`, `sources`) are loaded
  before anything runs. Optional files: `undefined` until loaded, `null` when missing (404) or invalid.
* `app.loadData(name) → Promise<data | null>`: loads `data/<name>.json` once (cached promise; later calls return the same
  promise) and sets `app.data[name]`. Emits `"data"` `{name, data}` when it arrives. `infrastructure`,
  `wonders` are requested automatically right after the first frame; `citizens`, `districts` (and
  `counties`) only when something calls `loadData`. `app.loadCounties()` = `app.loadData("counties")`.

**Static map layers** (art that belongs in the cached map, drawn once per cache render):

```js
const off = app.registerStaticLayer({
  id: "roads",                 // unique; registering the same id again replaces the layer
  z: 55,                       // where it draws among the built-in steps (app.layerZ / render/map.js Z)
  draw(ctx, vp, w, o) {},      // required. ctx starts in world km (saved/restored around the call)
  visible() { return on; },    // optional; false = not drawn, not hit-tested (part of the cache key)
  sig() { return "v1"; },      // optional; any string that changes when the art must re-render (cache key)
  noLens: true, // optional: draws nothing while a lens is on, so it is not asked for hits then either
  minRpx: 6, maxRpx: Infinity, // optional zoom range in hex radius css px (drawn when minRpx <= Rpx < maxRpx)
  hit(xKm, yKm, Rpx) { return item | null; },   // optional hover / click test, pointer in world km
  tooltip(item) { return "<b>html</b>" | {text: "plain"} | null; },  // optional; a string is HTML: escape data yourself
  click(item, ev) { return true; },             // optional; true consumes the click (see below)
  warm(ctx, vp, w, o) {},      // optional; paint sprites for vp's zoom in idle time (stamps may land anywhere)
  snapshot: true,              // default true: drawn into share images too
  keepClean: false,            // true: still drawn with the labels hidden (C), which hides every other layer; only for the
                               // land itself (lakes, forests), never names, icons or routes
});
off();   // or app.unregisterStaticLayer("roads" | layer)
```

* `o` = `{Rpx, s, dpr, lod, lens, selectedCity, showResources, snapshot, app, cells, range: {r0, r1, c0, c1},
  world(), screen(), toScreen(x, y) → [css px]}`. `cells` are the visible cell indices; `o.screen()` switches ctx to
  screen css px of the cache canvas (use `o.toScreen`), `o.world()` back. Use sprites (`render/art/sprites.js`
  getSprite/drawSprite) for anything richer than a few paths.
* Built-in z steps: `WATER 10`, `LAND 20` (land tiles), `GRID 30`, `GLYPHS 40` (terrain), `RIVERS_BORDERS 50`, `CITIES 60`
  (city tiles), `FOG 70` (edge mist), `RESOURCES 80` (screen-space icons), `LABELS 90` (state names). A layer with z
  between two steps draws after the lower one; equal to a step = right after it. Suggested slots: 45 terrain
  improvements, **55 roads and rail**, 58 protected-land hatching, **65 sites** (ports, airports,
  wonders, plaques).
* The cache key includes every layer's id, `visible()` and `sig()`, so toggling or restyling re-renders the cache and
  nothing else does. Errors in `draw`/`hit`/`sig`/... are logged once per layer and the layer is skipped.
* **Performance**: nothing may animate continuously (an idle map draws no frames); keep each layer under ~3 ms per cache
  render at typical zooms (time it with `drawStatic(..., {layers: app.staticLayers(), timings: T})`: it reports
  `layer:<id>`); precompute geometry once (not per draw); cull to `vp`.
* `app.staticLayers()` lists the registered layers; `app.hitLayer(mx, my)` (screen css px) → `{layer: id, item} | null`.

**Hover and click.** The hover tooltip asks the layers (highest z first, only those drawn at the current zoom) after the
city banners: the first non-null `hit()` wins and its `tooltip(item)` is shown (the cell tooltip otherwise). The
`"hover"` event payload is `{cell, city, resource, x, y, layer, item}` (`layer` = id or null). A click builds
`ev = {cell, city, resource, state, x, y, pointerType, layer, item}`; outside a mode the layer's `click(item, ev)` goes
first (true consumes it), then the `"mapclick"` handlers, then the default (select city/state). While a mode is active
(City View, advisors) the `"mapclick"` handlers go first and the layer's `click` only after them.

**Map toggles.** `app.ui.addMapToggle({id, label, icon, get() → bool, set(on), title?, default?}) → remove()`: a switch
in the "Layers" menu of the lens dock, under its first two rows, Resources and Hide labels (one button + a small menu, so it fits phones). `set` is
yours (flip the state your layer's `visible()` reads); main redraws. **Every switch starts off** (`set(false)` when it is
added; `default` is ignored), so the first view is a clean map. The hash key `layers` lists the switches that are on
(`#layers=roads,rail,wonders`, `layers=none`) and is written only while some switch is on; switches
added after load are set from it, and ids whose extension has not loaded yet stay in the URL. `app.ui.mapToggles()` →
`[{id, label, on}]`. `app.ui.setMapToggle(id, on) → bool` switches one from code exactly as the menu would (redraw,
hash), e.g. an advisor's "show roads and rail" button; false if no toggle has that id (yet).

**URL.** Core keys: `lens`, `city` (cities.json id), `state`, `district` (a world.json district code, with `state`), `at`, plus extension keys (`advisor`, `layers`, ...).
* `#state=` accepts an ISO 3166-2 code (`IN-KL`), its two letters (`KL`, `kl`) or a state name; a link keeps the form it
  was opened with.
* `at=x,y,z`: `x`, `y` = the map-km point at the centre of the screen (rounded), and `z` = **log2(camera scale ÷
  home-fit scale)**, the zoom relative to the "whole country fits" view: `0` = home framing, `1` = twice as close,
  negative = zoomed out past it. It is relative so a link frames the same area on any screen size; it is *not* the
  absolute scale (css px per km) that `app.flyTo(x, y, scale)` and `camera.scale` use. Convert with
  `scale = fitScale × 2^z`. `at` is written only once the user (or an extension) has moved the camera.
* The Explore screens' hash keys: `story` (`ganga.2`, story and step), `compare` (`s:JK,s:KL`; `s:` a state, `d:` a district,
  `c:` a city) and `lens2` (the lens right of the split line, with `lens` on the left), and `two` (`literacy,sex_ratio`: two lenses in one map, without `lens`) and `suit` (`summer3,rain-2`: "Where would suit you?", what matters and how much, 1 to 3, with a minus for the opposite; `none` for nothing yet). The language is not in the hash but
  in the query (`?lang=hi`).
* `future`: `hot,rise,2050,33-500100000` ("Your city in 2050": `hot`, `warm`, `temp` or `rain`; `fall` or `rise`; `past`, `now` or `2050`; a city id or the code of a district, or none).
* `growing`: `india`, `india,1990`, `07-500100000` or `07-500100000,1990` ("Cities growing since 1975": all India or a city id, and a year of built_up.json; without one it is 2020, and a city plays from 1975).
* `moving=1`: the menu "Things that move" (`ext/moving`). `trains`: `08:30` (all trains at that time) or `12301` (one train, by its number in trains.json).
* `people`: `1951`, or `1951,RJ` (a census, and a state by its abbr or a district by its code; "People since 1901").
* `cyclones`: `1999` (a year, all its storms) or `1999298N12099` (one storm, by its id in cyclones.json).
* `layers=cricket` and `site=cricket:Q2035004`: the cricket grounds, by Wikidata item. They are not a data file: `web/js/ext/cricket/grounds.js`.
* `era`: `mauryas`, an era of eras.json ("India through the ages").
* `mine=1`: the page "My India" (`ext/myIndia`). The marks are never in the address or in a file, only in the browser (`localStorage`
  `bharatvarsh.been`: `{v: 1, been: [{k, n, s, x, y, w}]}`, see `ext/myIndia/model.js`).
* `ages=IN`, a state's letters (`ages=KL`) or the code of a district: "Age pyramid" (`ext/explore/pyramid.js`).
* `world=all`, or the key of a measure (`world=gdp`): "India in the world" (`ext/explore/indiaWorld.js`), the table or every country in order.
* `hear=telugu`, `hear=telugu.TS` (with a state) or `hear=all`: "Hear the languages" (`ext/languages`), by the ids of voices.json.

* `offline=1`: "Use without internet" (`ext/explore/offline.js`).
* `drift=66`: "From Gondwana to the Himalaya" (`ext/gondwana`), at an age in million years (0 to 300). It may stand over a lesson of Study.
* `size=RJ-DEU`: "True size" (`ext/trueSize`), the place that is moved and the one it lies on, by their ids in true_size.json.
* When the hash is written: during a fly-to the link names the **destination** right away (within one 350 ms debounce
  of the flight starting); after a pan or wheel zoom it catches up 350 ms after the camera settles; `app.setMode`
  writes it on the next task. Lens, selection and mode changes push a history entry (Back undoes them); camera moves
  replace the current one. `app.hash.flush()` writes immediately (Share calls it before copying).

**Optional state and debug handles** (not data contracts; don't rely on them from other extensions without asking):
* `state.cityBadges`: an optional `Map<city id, {label, color: "#rrggbb"}>` that `render/banners.js` reads to draw a
  city-type tab on banners that show their yield row. Filled by `ext/cityView` from districts.json; absent = no tabs.
* `app.cityView.model`: read-only getter on the City View's current model (debugging).
* `app.mapArt = {model, on, layers}`: added by `ext/layers` for debugging. `model` holds `ports`,
  `airports`, `wonders`, each item `{data (the json row), cell, x, y}`. The layers' hit items have the shape
  `{kind: "port"|"airport"|"wonder", data}`; the
  advisors rely on that shape for map-to-dashboard links, so keep it.

**Who reads which fields.** The advisors read the counties.json columns by name, districts.json
`cities` and `counties`, and citizens.json `cities`; the City View reads citizens.json, districts.json and infrastructure.json `cbsa`. Update `web/js/ext/advisors` and `web/js/ext/cityView`
when renaming a field in those files.

**City info.** `app.registerCityInfo({id, tooltip(city) → html | ""})` adds a line to the city tooltip; the string
is HTML, so escape data yourself. Registering the same id again replaces it. `app.registerCellInfo({id, tooltip(cell,
x, y) → html | ""})` does the same for the hex tooltip, under the district line; `x`, `y` is the pointer in map km (the
nature layer names the protected area and forest there). `app.rehover()` redraws the tooltip
under the pointer, for example when data the line shows has just arrived. `app.refreshLens()` repaints the current lens
after its `values` (or `note`) changed in place.

**Lenses.** Legend ticks print numbers only (plus short units: %, ₹, /km²); a longer `unit` is printed once under
the ticks, so keep `unit` a plain phrase ("people / km²"), not part of the number. `lens.note` is shown in the legend; `format: "category"` lenses get a swatch legend (see lenses.json).
