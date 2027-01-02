# TODO: build Bharatvarsh (India only) from usaciv

This plan converts this project, **Bharatvarsh**, a fork of Karpathy's **usaciv** (MIT licence), from the contiguous
United States to **India only**. Work through the phases in order and tick each box. A phase is done when its **Done when** line is true.

The project has two halves, and this plan touches both:

- **`pipeline/`** (Python, standard library only) downloads public data and writes `web/data/*.json`.
  Every one of its 31 data sources is American, so most of the work is here.
- **`web/`** (plain ES modules, Canvas 2D) draws whatever is in `web/data/*.json`. The map engine is generic,
  but labels, units, panels and the terrain art assume the US.

The data flow is always **source → `data/interim/<id>.json` → builder → `web/data/*.json` → `check`**.
The shapes of the files in `web/data/` are defined in `docs/DATA_CONTRACTS.md`. Change that file first whenever a
shape changes.

---

## 0. Decisions already made (from the feasibility research, 2026-12-20)

Each source below was downloaded and checked on 2026-12-20, except where the table says it wasn't.

| Need | India source | Checked | Notes |
|---|---|---|---|
| Elevation / relief | NOAA ETOPO1 via ERDDAP `etopo180` | ✅ | Use the **upwell.pfeg.noaa.gov** mirror. `coastwatch.pfeg.noaa.gov` (the one in `etopo.py`) timed out. Highest sample near Everest is 5,855 m. |
| Country outline | Natural Earth `ne_10m_admin_0_countries_ind.geojson` (India point of view) | ✅ | Includes all of J&K, Ladakh, Aksai Chin and Arunachal Pradesh. **Do not use** the default `ne_10m_admin_0_countries`. |
| States / UTs (replaces US states) | geoBoundaries `gbOpen/IND/ADM1` (or Natural Earth admin-1, filter `adm0_a3 == "IND"`) | ✅ | 36 states/UTs. geoBoundaries ADM1 also matches India's official outline. Licence CC BY 2.5 India. |
| Districts (replaces US counties) | geoBoundaries `gbOpen/IND/ADM2` (source: LGD / Pathways Data, 2021) | ✅ | 735 districts. Licence ODbL 1.0, so give credit and keep derived data open. |
| Neighbours (Pakistan, China, Nepal, Bhutan, Bangladesh, Myanmar, Sri Lanka) | Natural Earth 1:50m countries (India POV file) | ✅ | Drawn as "foreign" hexes, like Canada and Mexico are now. |
| Rivers, lakes | Natural Earth 1:10m / 1:50m | ✅ | Same files the US version uses, with a new bounding box. |
| Roads | Natural Earth `ne_10m_roads` | ✅ | About 1,400 segments in India's bounding box. Has no `sov_a3 == "IND"` rows, so filter by bbox and clip to India's land. National Highway numbers: OpenStreetMap (ODbL). |
| Railways | Natural Earth `ne_10m_railroads` | ✅ | Filter by bbox and clip. |
| Cities | Natural Earth `ne_10m_populated_places` (`ADM0_A3 == "IND"`) plus Census 2011 town populations | ✅ | |
| Power plants | WRI Global Power Plant Database v1.3 | ✅ | 1,589 Indian plants: 851 solar, 253 coal, 233 hydro, 108 wind, 68 gas, 50 biomass, 17 oil, 9 nuclear. Optional upgrade: CEA plant list. |
| Airports | OurAirports `airports.csv` (`iso_country == "IN"`) | ✅ | Thin: only 9 large/medium. Rank by AAI annual traffic statistics instead. |
| Land cover (replaces NLCD) | ESA WorldCover 2021 v200 (public S3) | ⚠️ | 102 tiles of 3°×3°, ~100 MB each (~10 GB). See Phase 3 for options. |
| State GDP (Gold yield) | RBI *Handbook of Statistics on Indian States* (GSDP), MoSPI | ✅ site reachable | Usually Excel files. Download once and convert to CSV by hand. |
| District population, workers, literacy | Census of India 2011 (Primary Census Abstract) | ✅ site reachable | Census 2011 is still the newest; Census 2027 results are not out yet. Census 2011 has 640 districts, but today there are 735 (see Phase 4.3). |
| Jobs by industry | PLFS (MoSPI) at state level; Census 2011 B-series by district | not downloaded | No district-level yearly equivalent of the US ACS. |
| Health, wellbeing | NFHS-5 (2019–21) district fact sheets | not downloaded | Replaces CDC PLACES. |
| Disasters | EM-DAT (free account) or NDMA reports; IMD cyclone tracks | not downloaded | Replaces FEMA / NOAA billion-dollar. |
| Universities | AISHE; NIRF rankings | not downloaded | Replaces IPEDS / NSF HERD. |
| Heritage "wonders" | UNESCO World Heritage list (India); ASI monuments of national importance | not downloaded | Replaces NPS parks and landmarks. |
| National parks | Wildlife Institute of India (ENVIS table, February 2025) | ✅ | 106 parks with year and area; read from the Internet Archive. |
| Ports | Indian Ports Association traffic (major ports) | not downloaded | Replaces USACE principal ports. |
| Mines / coal | Ministry of Coal and Indian Bureau of Mines (Indian Minerals Yearbook) | not downloaded | |

**Features to drop or simplify** because no open Indian data exists for them:
- **Military:** India doesn't publish base locations or troop counts. Remove the layer and the Military advisor (Phase 6).
- **Trade routes:** there's no FAF5 equivalent. Drop them, or show the Dedicated Freight Corridors and major-port traffic.
- **Faith lens:** use Census 2011 religion by district instead of the US Religion Census.
- **Veterans and broadband lenses:** drop them.

**The boundary rule (legal, non-negotiable):** every map, minimap, share image and og-image must show India's
official boundary. Use only the India-POV Natural Earth file or geoBoundaries IND. Add a `check` line that fails if
the points below fall outside India's land: Gilgit (74.31E, 35.92N), Aksai Chin (79.3E, 35.2N) and Tawang
(91.86E, 27.59N).

---

## Phase 1: Set up the fork

- [x] Copy the project to a new folder or a git branch named `india`. Keep `LICENSE` and the credit to the original usaciv.
      (done 2026-12-20: branch `india` from `main` at `5e88a2f`; `LICENSE` and the README credit are unchanged.)
- [x] Rename the project to **Bharatvarsh** (done 2026-12-20): `pyproject.toml`, `uv.lock`, `.gitignore`,
      `pipeline/package.py` (`bharatvarsh.zip`, `bharatvarsh-source.zip`), `pipeline/__main__.py`, `web/index.html`
      (title, top-bar brand, social tags), `web/js/app/help.js`, `web/js/app/share.js` (`SITE_URL` empty until hosted),
      `web/dev/trailer/storyboard.js`, and the `README.md` heading.
- [x] Run the tests to make sure the US version passes before you change anything: `uv run python -m unittest discover -s tests`.
      (done 2026-12-20: 176 tests, all OK.)
- [x] Make a list of US terms to replace (`state`, `county`, `FIPS`, `GEOID`, `CBSA`, `metro`, `$`, `ACS`, `BEA`…).
      (done 2026-12-20.) The list is kept in the repo at **`docs/us_terms.txt`**, not `/tmp`, because Phase 7 works
      through it. Its header gives the three greps used to regenerate it:
      A, the narrow grep `fips|geoid|cbsa|county|lower 48|conus` over `pipeline web/js docs`: 23 files in `web/js`,
      65 files in all. `ext/advisors/core/data.js` has the most (46), then `ext/cityView/screen.js`,
      `ext/advisors/views/culture.js` and `military.js` (11 each).
      B, the broader web grep, which adds `united states|acs|bea|census bureau|metro(s)|counties`: 37 files in
      `web/js`. C: money in `web/js` (`$` amounts, `money(`, `dollars(`, `usd`), a starting point only.
      `state` is not grepped: the word is too common in code. Phase 7 deletes the file.

**Done when:** the fork exists, the US tests pass and you have the list of US terms.

---

## Phase 2: Projection and hex grid

- [x] `pipeline/core/geo.py`: set the `Albers` parameters for India: `lat1=12, lat2=28, lat0=20, lon0=82`.
      Update the module docstring. (done 2026-12-20: they are the defaults, stored in `ALBERS_INDIA`.)
- [x] `AlbersEllipsoid` (EPSG:5070) is used only to read NLCD. Delete it, or replace it with whatever the new
      land-cover raster needs. WorldCover is in plain lon/lat (EPSG:4326), so it may need no projection at all.
      (decided 2026-12-20: **delete it in Phase 3**, together with `nlcd.py` and the NLCD block in `world.py` that
      still uses it. WorldCover tiles are "3x3 degree tiles as Cloud Optimized GeoTIFFs (COGs) in EPSG:4326",
      https://esa-worldcover.org/en/data-access, so `proj.inverse` gives the lon/lat to look up directly.)
- [x] Choose the hex size. India's land area is ~3.29 M km², against ~8.1 M km² for the lower 48. At the current
      `HEX_RADIUS_KM = 25` India would get only ~2,000 land hexes. **Use `HEX_RADIUS_KM = 16`**, which gives ~5,000,
      about as dense as the US map. Set it in `pipeline/build/world.py`.
      (done 2026-12-20: the grid is 136 × 157 = 21,352 hexes, about 4,900 of them Indian land. The US grid was
      117 × 90 = 10,530, so the browser draws about twice as many cells: watch frame times in Phase 7.)
- [x] `web/js/hex.js` mirrors `pipeline/core/hexgrid.py`. Keep both identical. The grid size is read from
      `world.json`, so check for constants hard-coded in either file.
      (done 2026-12-20: neither file has grid constants, and neither changed. `hex.js` matches all 1,045 cases in the
      new fixture, checked with Node. One hard-coded US copy was found elsewhere: `web/js/render/art/terrain.js` had
      its own Albers parameters and a `SHIPPED_PROJ` fallback for the 25 km US grid. Now `world.json` carries
      `projection` (with `albers` parameters, see `DATA_CONTRACTS.md`) and `terrain.js` reads it, so nothing needs
      syncing. Until Phase 3 rebuilds `world.json`, the US file has no `projection`, so the US-only art (mesas,
      basin-and-range, township fields) falls back to its "no projection" behaviour.)
- [x] Recreate `tests/fixtures/hex_cases.json` with `tests/make_hex_fixture.py`. Update `tests/test_hexgrid.py`.
      (done 2026-12-20: fixture grid is 16 km, 12 × 9, with 69 rounding ties; `test_hexgrid` uses the production
      grid computed from `MAP_BBOX` and `HEX_RADIUS_KM`. New `tests/test_geo.py` covers the projection.)
- [x] Set the map's bounding box to lon 66–99, lat 5–38. That covers India, the Andaman and Nicobar Islands,
      Lakshadweep, and a margin into its neighbours and the sea. Andaman sits far to the east: either keep it in the
      main map, or plan an inset (as the US README plans for Alaska and Hawaii).
      (done 2026-12-20: `MAP_BBOX` in `geo.py`; `MapProjection.fit` makes the map the projected rectangle that
      encloses it, so `world.py` no longer fits the map to the state outlines and `MARGIN_KM` is 0. **Andaman and
      Nicobar stay in the main map, no inset**: Indira Point (93.84E, 6.75N) is well inside the grid.)
      Because Albers parallels curve, that rectangle reaches lon 62.3–103.0, lat 4.1–38.7 (the 38.7°N top is the
      middle of its top edge; the top corners are at about 37.6°N), and the
      hex grid (`HexGrid.covering` adds a column and a row) reaches **lon 62.1–103.3, lat 3.8–38.9** counting hex
      corners. Phase 3 data windows must cover the grid, not just the box (see `etopo.py` and `natural_earth.py`).

**Done when:** `test_hexgrid` passes, and a point at Delhi (77.2E, 28.6N) projects into the grid and back within 1 km.
(done 2026-12-20: `tests/test_geo.py` `test_delhi_round_trip`; 181 tests pass.)

Note: `Albers()` now defaults to India. `pipeline/sources/mirta.py` (US military, deleted in Phase 6) uses it only for
polygon areas, which a spherical Albers keeps correct whatever its parameters. The US `world` build is not expected
to work again: Phase 3 replaces its sources.

---

## Phase 3: The map (`world` builder): terrain, land and water, states, districts

New or rewritten sources in `pipeline/sources/` (one `Source` subclass per file, each with a `SourceInfo`):

- [x] **`etopo.py`:** set `LAT, LON = (3, 40), (61, 104)` and change the host to `upwell.pfeg.noaa.gov`.
      (Not `(5, 38), (66, 99)`: the hex grid reaches lon 62.1–103.3, lat 3.8–38.9, see Phase 2. Hexes with no
      samples become "deep ocean", which would be wrong on the land in the top corners.)
      (done 2026-12-20: upwell first, coastwatch as a fallback mirror. **`STRIDE` is 3 (~5.5 km), not 5**: at 16 km
      hexes stride 5 gave only ~8 samples per hex and the Western Ghats read as flat; stride 3 gives ~23, as the US
      map had at 25 km. The file is 21.8 MB. Highest sample in the window 8,266 m;
      highest in an Indian hex 7,406 m.)
- [x] **`india_boundaries.py`** (replaces `census_boundaries.py`, now deleted): download geoBoundaries IND ADM1 and ADM2
      (simplified GeoJSON). Get the URLs from the API: `https://www.geoboundaries.org/api/current/gbOpen/IND/ADM1/`
      and `.../ADM2/`, fields `simplifiedGeometryGeoJSON` and `gjDownloadURL`.
      Write interim states (`code`, `name`, `type`: state or UT) and districts (`code`, `name`, `state_code`).
      (done 2026-12-20: 36 states/UTs (8 UTs), 735 districts. **IDs:** geoBoundaries carries **no LGD codes** and ADM2
      has no parent state. States use **ISO 3166-2:IN** codes (`IN-UP`), with three geoBoundaries codes corrected to
      the current list (`IN-MA`→`IN-MZ`, `IN-DD`→`IN-DH`, `IN-TG`→`IN-TS`; https://en.wikipedia.org/wiki/ISO_3166-2:IN).
      Districts use the geoBoundaries `shapeID` for now, and their state is the ADM1 polygon that holds them, except
      four whose simplified outlines miss it (`STATE_OVERRIDE`: Dadra and Nagar Haveli, Yanam, Phek, and Kamrup
      Metropolitan added in Phase 4). Names are whitespace-cleaned; "Hydrabad" → Hyderabad; the source's unnamed
      ("DATA NOT AVAILABLE") polygon over Gilgit-Baltistan and PoK is two district records since 2026-12-21:
      "Gilgit-Baltistan (no district data)" in Ladakh and "Pakistan-occupied Kashmir (no district data)" in Jammu and
      Kashmir (`SPLIT_BY_STATE`), as India's official map puts PoK in J&K. Before that, PoK's 10 J&K hexes reported a
      Ladakh district.
      **LGD codes move to Phase 4.3**, where the 2011 → current district crosswalk needs them anyway. → Phase 4.3
      matched by outline instead; no LGD codes needed.)
- [x] **`natural_earth.py`:** set `BBOX = (61.0, 3.0, 104.0, 40.0)` (covers the hex grid, see Phase 2). Use `ne_10m_admin_0_countries_ind` for country
      outlines. The comments mention Canada and Mexico: change them to India's neighbours.
      (done 2026-12-20; river names Ganges/Godävari/Mahäna Nadï are written Ganga/Godavari/Mahanadi. The 1:50m
      rivers have only ~10 Indian rivers (no Kaveri, Tapi, Chambal…); the 1:10m file has more. Optional upgrade for
      Phase 7. Neither the 1:50m nor the 1:10m lakes file has Chilika: see the lagoon rule below.)
      `NaturalEarthRoads` now takes the India bounding box (Phase 6).
- [x] **Land cover (replaces `nlcd.py`, now deleted).** Pick one option:
  - [ ] **A:** a one-off script using `rasterio`. Not needed: see B.
  - [x] **B (chosen 2026-12-20):** decode the COG overviews with `zlib` and `struct` in pure Python.
        `pipeline/sources/worldcover.py`. Each WorldCover tile keeps its smallest overview (562 × 562 px, ~590 m,
        one DEFLATE tile) inside its first ~95 kB at most, so `fetch` makes **one 128 kB range request per tile** (102 tiles,
        ~13 MB in all, instead of ~10 GB) and `process` resamples by nearest neighbour to a 1 arc-minute grid.
        So the standard-library rule holds with no exception. The overviews were built by ESA; the file does not say
        with which resampling (the codes are all valid classes).
  - [ ] **C:** use a coarser global product. Not needed.
- [x] Rewrite the cover table in `pipeline/build/world.py` (`COVER`, `COVER_NOTE`) for WorldCover classes:
      10 tree cover, 20 shrubland, 30 grassland, 40 cropland, 50 built-up, 60 bare/sparse, 70 snow/ice,
      80 water, 90 herbaceous wetland, 95 mangroves, 100 moss/lichen.
      **Keep the cover `id`s fixed by `DATA_CONTRACTS.md`**, or change the contract and `web/js/terrain.js`
      together. Add a **Mangrove** cover for the Sundarbans; it needs new art (Phase 7).
      Forests can't be split into deciduous, conifer and mixed from WorldCover. Use elevation as a proxy
      (conifer above ~2,000 m in the Himalaya), or merge them into one forest cover.
      (done 2026-12-20: ids 0–11 kept; **12 `mangrove` added** in the contract, `check.py`, `web/js/terrain.js`
      and `render/art/terrain.js`, which draws it with the marsh art until Phase 7. Tree cover is "Broadleaf forest"
      (id 1) below a hex mean of 2,000 m and "Conifer forest" (id 2) above. Ids 3 (mixed) and 6 (pasture) are never
      written. Moss/lichen counts as grassland, and mangroves count in `pct.wetland` only.)
- [x] `pipeline/build/world.py`:
  - [x] `REQUIRES = ["india_boundaries", "natural_earth", "etopo", "worldcover"]`.
  - [x] Delete `AlbersEllipsoid` from `pipeline/core/geo.py` with the NLCD block (decided in Phase 2).
        (done; the unused KML reader `read_kml_placemarks` went too.)
  - [x] Remove `CONUS_EXCLUDE`. Keep every state and UT, including islands. Decide whether the island UTs
        (Andaman and Nicobar, Lakshadweep) get their own hexes: islands smaller than a hex may vanish. Force at
        least one land hex per island group.
        (done: a state/UT that wins no hex gets the hex at its largest part's centroid (Chandigarh, Lakshadweep,
        Puducherry), and in the two island UTs every island ≥ 100 km² whose centre hex is water becomes land
        (4 in the Andaman and Nicobar Islands). 4,939 Indian land hexes; every state/UT has at least one.
        A forced hex's elevation is at least 0 m, and if none of its points hits a district it takes its state's
        nearest one. Lakshadweep's hex is too small an island for any WorldCover land point, so its cover is 0.)
  - [x] Check the water rules still work for the Rann of Kutch (a salt marsh, seasonally flooded), the Sundarbans
        delta, Chilika Lake and the Gulf of Khambhat. Tune `TIDAL_SEA_SHARE` if needed.
        (done: `TIDAL_SEA_SHARE` unchanged. The Rann is land (inside Gujarat, above sea level; WorldCover marks it
        water, which the cover ignores). The Sundarbans are land with Mangrove cover. The Gulf of Khambhat is water.
        **New lagoon rule:** a land hex that touches the sea and is ≥ 60% WorldCover permanent water becomes a lake.
        It turns 6 hexes into lakes: Chilika, two at Kori Creek (really tidal creeks), the Kollam backwaters, one
        hex of the Godavari delta and one of Mumbai harbour. The inner Rann has no sea neighbour, so it stays land.)
  - [x] Check the relief thresholds. The Himalaya will give many `PEAKS` hexes; that's correct.
        Make sure the Western Ghats read as hills or mountains and the Deccan plateau as flat or hills.
        (done with stride 3: thresholds unchanged. Above 2,000 m: 403 peaks, 59 mountains. Western Ghats crest:
        29 mountains, 25 hills, 18 flat (the Maharashtra plateau rim). Deccan interior: 447 flat, 34 hills.
        Ganga plain and Thar: flat.)
  - [x] Rewrite every text in `WATER_NOTE`, `RELIEF_NOTE`, `COVER_NOTE` and the rule strings, which mention
        Census, NLCD and the Chesapeake.
- [x] Update `world.json` in `docs/DATA_CONTRACTS.md` (states → states/UTs, counties → districts, ID format).
      (done: states are `{code, abbr, name, type}`, districts `{code, name, state}`. The keys `county`/`counties`
      stay, so `web/` needs no renaming; the UI calls them districts. `web/js/world.js` and `main.js` now resolve a
      state by `code`, so links read `#state=IN-RJ`.)
- [x] Add a `check()` to the world builder for the **boundary rule** in Phase 0.
      (done: it FAILs unless Gilgit, Aksai Chin and Tawang are Indian land hexes, or if a state/UT has no hex;
      `tests/test_world_boundary.py`.)
- [x] `pipeline/check.py`: require `world.json` `projection` with `min_x`, `max_y`, `margin` and
      `albers {lat1, lat2, lat0, lon0}` (added in Phase 2; the US file lacks it, so this waits for the rebuild).

**Transition scaffold (added 2026-12-20).** The US sources and builders that later phases replace are listed in
`PENDING` (`pipeline/sources/__init__.py`, `pipeline/build/__init__.py`) with their phase. `all`/`fetch`/`process`/
`build` with no names skip them, `sources.json` leaves them out, and `check` reports their missing outputs as NOTEs.
Their stale US files were removed from `web/data/` (US cities on the India grid made no sense), and `main.js` loads
`cities.json` and `nation.json` as optional. **Each later phase removes its entries from both `PENDING` lists.**
The pending builders' `check()`s for districts read `code` (or the US `geoid`).

**Done when:** `uv run python -m pipeline all --offline` builds `world.json`, the check passes, and `serve` shows
India's outline, the Himalaya, the Thar desert, the Ganga plain and the Deccan, with state colours and rivers.
**This is the first milestone: show it before continuing.**
(done 2026-12-20: `all --offline` builds `world.json` and `sources.json`; `check`: 6 pass, 0 warn, 0 fail (NOTEs
only for pending files), boundary rule PASS; 194 tests pass (178 after Phase 6 deleted the US tests; 190 after the 2026-12-21 audit). `serve` shows the official outline, including
Gilgit-Baltistan and Aksai Chin, with all of the above. Left for later phases: the state panel still says "metro" and
"36 mapped states + DC" (Phase 7), and `check.py`'s county-coverage line still talks of ACS (Phase 8).
An independent review (a second agent) re-ran everything and checked the boundary points with its own projection
code; its findings were fixed: a Python 3.11 syntax error, three districts in the wrong state, the unnamed
Gilgit-Baltistan district, the Lakshadweep hex without a district, and wrong numbers in notes. Tests now cover
the WorldCover reader, the cover rules, district states, `PENDING`, and the lagoon and forced-island rules
(`mark_lagoons`, `force_small_land` in `world.py`). Accepted as is: Puducherry's one forced hex is at Karaikal, its
largest part in geoBoundaries, not Puducherry town; the two Kori Creek hexes are tidal creeks drawn as lake. Also
accepted (2026-12-21): the enclaves Yanam, Mahe, Daman and Diu are far smaller than a hex and lie inside hexes of
Andhra Pradesh, Kerala and Gujarat, so they own no hex. Their figures are in the state panel's "Small districts" list since 2026-12-21.)

---

## Phase 4: Cities, states, districts and yields ✅

Sources added (all in `pipeline/sources/`, listed in `web/data/sources.json`): `census2011_pca` (Primary Census
Abstract, districts and UAs, NADA catalogues 6191 and 45261, https://censusindia.gov.in/nada/index.php/catalog),
`census2011_b04` (B-04 main workers by industry, one .xls per state, catalogues 43037–43071; read with the stdlib
reader `_xls.py`), `rbi_gsdp` and `population_projections` (transcribed by hand into `data/manual/`, see
`data/manual/README.md`: RBI's server blocks scripted downloads and the projection PDF has no usable text layer),
`datameet_districts_2011` (2011 outlines, used only for the crosswalk, never drawn) and `geonames_cities`.

### 4.1 Cities (`cities.py` → `cities.json`, `nation.json`)
- [x] Replace US metros (CBSA) with Census 2011 **Urban Agglomerations** (UAs) of 1 lakh+ people.
      UA member towns play the part that metro member counties play now. → 298 UAs + 170 towns outside any UA
      (468 cities). Ids are `<2011 state code>-<UA or town code>` (UA codes repeat across states). Delhi UA is the
      capital. Names in use today replace old census names (`DISPLAY_NAME`: Mumbai, Bengaluru, Prayagraj, …;
      `DISPLAY_NAME_BY_ID` since 2026-12-21 for renames a shared name rules out of the by-name table: Chhatrapati
      Sambhajinagar (not Aurangabad, Bihar), Dharashiv, Vijayapura, Hosapete, Ayodhya, Narmadapuram,
      Pt. Deen Dayal Upadhyaya Nagar, Rajamahendravaram, and Ambala Cantonment / Ambala City for the two "Ambala"s).
- [x] Positions: Natural Earth populated places or Census town coordinates. → GeoNames cities15000 (Census
      gives no coordinates), matched by name inside the UA's own state; 7 hand positions (`POSITION`: 6 from English Wikipedia
      coordinates, Ballia from Wikidata; URLs in `cities.py`).
- [x] Population: Census 2011, plus projections from the MoHFW/NCP *Population Projections for India and States
      2011–2036* report. Label projections with ≈. → `population_2026` ≈ (state growth applied to the city);
      cities have `growth: null` (no city projections); states and the nation have growth 2011 → 2026.
- [x] Remove the dependency on `census_gazetteer`, `acs_1yr`, `cbsa_delineation` and `pep_population`.
      → `bea_gdp.py`, `pep.py`, `build/yields.py`, `build/growth.py` deleted. The other three were deleted in Phase 6;
      nothing is pending any more.

### 4.2 Yields: redefine the five game yields for India (`pipeline/build/economy.py`)
Every yield must trace to a public number. Write the rules into the data files, as the US version does.
- [x] **Gold** = GSDP (state, from RBI/MoSPI). → RBI Handbook of Statistics on Indian States 2025-26, table 21,
      current prices, newest year most states report (2024-25; Ladakh and Nagaland 2023-24; none for DH and LD).
      Districts and cities: the state GSDP × their share of the state's 2011 people (Census on today's borders, so
      a state's districts add up to its GSDP), marked ≈ (`gdp_estimated`).
      **Not done:** District Domestic Product where states publish it (no single machine-readable source found;
      revisit if a state DDP table is wanted).
- [x] **Food** = cultivators + agricultural labourers (Census 2011 PCA main workers).
- [x] **Production** = household industry + other workers in manufacturing → plus mining and construction
      (B-04 sections B, C, F), to stay close to the US "goods-producing" yield.
- [x] **Science / Culture** → Science = B-04 J (information & communication) + K–M (finance, real estate,
      professional); Culture = B-04 R–U (arts, entertainment, other services, domestic work: one group in the
      Census). B-04 is from the census's sample of households, so it is close to but not exactly the PCA count.
- [x] Note in the Almanac that most job counts are from **2011**. → in each yield's `description` (nation.json)
      and the panels' source lines. City jobs other than farming are ≈ (the district's urban B-04 mix).

### 4.3 States (`states.py` → `states.json`) and districts (`counties.py` → `counties.json`)
- [x] States: GSDP and per-capita NSDP (RBI), population, literacy, sex ratio, urban share.
- [x] Districts: Census 2011 PCA on today's 735 districts. → No LGD crosswalk is downloadable (and geoBoundaries
      has no LGD codes), so `build/census_districts.py` matches by outline instead: rural people follow area,
      urban people follow WorldCover built-up land, only into the 2011 state's successor states; each person is
      counted once (state totals match the census within 0.6%). `method` is `exact` (289), `estimate` ≈ (445) or
      null (Gilgit-Baltistan and PoK, no census). Written in `counties.json` `method` and DATA_CONTRACTS.md.
      Known gap: Andhra Pradesh / Telangana are off by about ±0.5%. (Fixed 2026-12-21: Ladakh got ≈ 3.5 lakh
      people instead of 2.74 lakh because J&K districts leaked into Kargil's outline; J&K's 2011 districts now
      count only in their own UT, `census_districts.districts_2011`, so Ladakh = Leh + Kargil exactly. Fixed
      2026-12-21: the districts themselves were still split wrongly, Kargil 1.29 lakh and Leh 1.45 lakh instead of
      1.41 and 1.33, because 8% of DataMeet's Kargil outline falls in geoBoundaries' Leh. Both are unchanged since
      2011, so `census_districts.UNCHANGED_2011` pins them 1:1 and they are now `exact`.)
      (Fixed 2026-12-21: Census UA member towns that span districts (Greater Mumbai, Delhi DMC, GHMC, Imphal,
      Siliguri) carry district code "000", so their people were left out of the city job mix (Mumbai's came from
      Thane alone). `census2011.SPLIT_000` lists the districts each spans and the share is split by the urban people
      not held by other towns (Hyderabad district filled first). Mumbai's finance and professional jobs went from
      3.22 to 3.81 lakh and manufacturing from 20.9 to 18.0 lakh. A district's `city` is now first the city holding
      most of its 2011 parent's people, so Mumbai and Puducherry districts are linked to their cities.)
      (Fixed 2026-12-21: a district's hex was the one at the hex's centre point only, so 24 districts owned no hex
      and could not be clicked. `world.give_districts_a_hex` gives each the hex of its own state it covers most,
      from a district that keeps another hex: Mumbai Suburban, Kolkata, Chennai, Gurgaon and 4 more. 16 remain
      (9 of Delhi's 11 districts, Mumbai, Thoubal, and the enclaves above); `check` NOTEs them and the state panel
      lists them as buttons ("Small districts").)
      (Fixed 2026-12-21: DataMeet's 2011 outlines for Manipur are mislabelled: the Jiribam exclave is called Imphal West
      and both Imphals are drawn as Imphal East, so Imphal West's 5.18 lakh people were given to Jiribam and Pherzawl.
      `census_districts.replace_wrong_outlines` corrects it (Jiribam 42,838 people, Imphal West 5.42 lakh). The names
      of the other 638 outlines were checked and match.)
- [x] Decide whether to keep the file name `counties.json` → kept; the screen says "district".
- [x] Kamrup Metropolitan (Guwahati) was assigned to Meghalaya by its centroid: fixed in
      `india_boundaries.STATE_OVERRIDE` (Phase 3 bug found by the crosswalk).

### 4.4 Formatting money and numbers (`web/js/format.js`)
- [x] Use ₹ and Indian grouping (lakh / crore: `₹12.3 lakh cr`). The optional US$ toggle is moved to Phase 7
      (it needs a dated exchange rate and a settings control).
      (Fixed 2026-12-21: 99,99,999 read "100 lakh" instead of "1 cr", `compact` had no grouping in crore ("₹1688 cr"
      on banners), a negative read "₹-2.5 lakh", and the City View printed Gold with "$". `format.js` now moves a
      rounded value up a unit and groups whole numbers; `ext/cityView/fmt.js` re-exports it. `tests/test_format_js.py`
      runs the cases with Node, skipped if Node is missing.)
- [x] Population can be in lakh/crore or million → lakh/crore everywhere (`1.84 cr`, `60 lakh`, `12,34,567`).

Panels: the state panel shows the state (literacy, sex ratio, urban, SC/ST, GSDP, NSDP per person, ≈ 2026
population, ranks among 36) and, for the clicked district, its yields, people and how its figures were made. The
city panel shows the same people rows, ≈ GDP and its member towns. The US amenities rows (incomes, rents) are gone.
(Fixed 2026-12-21: the top bar's Gold report still tested for unit `"usd"`, so with `"inr"` it was built as a jobs
report ("94153962.6% of the employed") and the top bar showed Gold without ₹. `ui/yieldReport.js` now treats
`"inr"` as money; the report gives GSDP per person on the 2026 projection, ranks states by RBI's per-capita NSDP,
and has no per-person city ranking, as a city's GSDP is its state's shared by population.)

**Done when:** city banners show real Indian cities with all five yields, and clicking a state or district shows
its panel with numbers and sources. ✅ (`check`: 0 fail, 0 warn.)

---

## Phase 5: Lenses (`lenses.py` → `lenses.json`) ✅ (droughts: built in Phase 12, hidden since Phase 15)

Replace the US lenses with Indian ones at **district** level. Each lens needs its source, year and caveat text.
→ 29 lenses in 7 groups. Each district value is a counties.json column (so the district panel and Explorer get it
too), spread to hexes by population like the US version; every lens has a `source` and a legend caveat (`note`).
New sources (all in `pipeline/sources/`): `census2011_c01`, `census2011_a02`, `census2011_hl` (NADA catalogue,
one file per 2011 state, like B-04; https://censusindia.gov.in/nada/index.php/catalog/11361, /43333, /8576),
`nfhs5_districts`, `ibtracs_ni`, `usgs_earthquakes`. C-01, A-02 and the houselisting counts go through the
2011 → 2021 district crosswalk (`census_districts.py`); their India totals match the census.

- [x] Literacy rate (Census 2011) → `literacy`.
- [x] Sex ratio (Census 2011; NFHS-5) → `sex_ratio` from the census (the NFHS-5 figure is not mapped).
- [x] Urbanisation share (Census 2011) → `urban`.
- [x] Population density and decadal growth 2001–2011 (Census) → `density`, `decadal_growth` (table A-02, 2001
      recast to 2011 borders; new lens/column format `signed`). The extremes are real census results (Longleng
      −55%, Kurung Kumey +113%).
- [x] Scheduled Castes / Scheduled Tribes share (Census 2011) → `sc`, `st`.
- [x] Religion (Census 2011 C-01). Replaces the faith lenses. Say clearly that this is self-reported census data.
      → `religion` (largest, categorical) and `hindu`, `muslim`, `christian`, `sikh`, `buddhist` shares; the caveat
      says self-reported. Jain and other shares are counties.json columns only.
- [x] Health (NFHS-5 district fact sheets): stunting, institutional births, clean cooking fuel, improved sanitation.
      Replaces CDC PLACES. → IIPS publishes PDFs only; the CSV conversion github.com/SaiSiddhardhaKalla/NFHS
      (all 707 districts, pinned commit; no licence file, figures are IIPS's) agrees exactly with Pratap Vardhan's
      CC BY phase-1 conversion on 340 districts. Matched by name (`build/health.py`: 705 own, 1 merged (Bhiwani + Charkhi Dadri), 28 from the
      district they were carved from, the PoK polygon null). **Open:** ask the converter for a licence, or swap in
      an official machine-readable file if IIPS/data.gov.in publishes one.
- [x] Household amenities (Census 2011 houselisting): electricity, tap water, latrine, assets. → HL-06/07/08/12:
      `electricity`, `tap_water`, `latrine`, `banking`, `phone`, `two_wheeler`, `no_assets` lenses (+ `tv`,
      `computer`, `car` columns). Counted in 2010, which the caveat says.
- [x] Land cover shares (from Phase 3, same as now) → `forest`, `farmland`, `developed` (WorldCover).
- [x] Disasters (EM-DAT or NDMA): floods, cyclones, droughts by state or district. Replaces FEMA.
      → EM-DAT needs a login and NDMA has no data files, so two hazard lenses from open event lists instead:
      `cyclones` (IBTrACS North Indian basin, IMD winds ≥ 34 kt, 1990–2025, tracks within 100 km) and `earthquakes`
      (USGS ComCat M5+, 1976–2025, within 100 km).
      Floods (2026-12-21): the `floods` lens shows the District Flood Severity Index (IMD floods 1967–2023,
      https://zenodo.org/records/16994648). Its licence is CC BY-NC 4.0; kept because the site is
      for non-commercial use only (decided 2026-12-21). **Remove the lens before any commercial use.**
      Twelve districts that share a name with one in another state are blank, as the source mixes them up.
      **Not done: droughts.** A district SPEI-12 dataset (https://zenodo.org/records/24445534) was tried and dropped: its
      recent years look wrong (1981–90 has 24.5% of months in drought, 2016–25 only 9%; Karnataka in September 2018
      comes out wetter than normal). IMD's gridded rainfall would allow an own index.
      → Done 2026-12-22 (Phase 12): the `droughts` lens counts the years of 1976–2025 with rainfall 25% or more below
      the 1971–2020 mean, from CRU TS 4.10 (ODbL), not IMD's gridded rainfall, whose terms were not checked here.
      `disasters.py` (FEMA/NOAA) was deleted in Phase 6.
- [x] Remove: veterans, broadband, US income and poverty measures. (The MPI from NITI Aayog's *National
      Multidimensional Poverty Index* report can replace poverty at district level.) → all US lenses gone;
      `usrc_2020` and `cdc_places` deleted. MPI: the `mpi_poor` lens, column and
      district-panel row (NFHS-5, 2019–21), transcribed from NITI Aayog's PDF into `data/manual/niti_mpi_2023/`.
- [x] Update `web/js/ui/lenses.js` and `web/js/ext/advisors/core/lenses.js` wherever lens IDs are hard-coded.
      → default lenses `density, literacy, religion`; `signed` and `inr` formats; advisors' `COUNTY_LENS` map,
      `yieldReport.js` `LENS_FOR`, source ids in `core/lenses.js`, icon aliases. The advisor views that read the
      old lenses (`culture.js`, `military.js`) are rewritten or removed in Phase 7 / Phase 6.
      (Fixed 2026-12-21: more US lens ids were left: the People advisor offered `age` and `foreign_born` (now
      Literacy and Religion), `core/data.js` pointed Income and Home value at `income`/`home`, and the Explorer's
      default columns were US ones (now population, density, literacy, urban; GDP for states and cities). The Gold
      yield was listed as "Gold workers" because only unit "usd" was treated as money. District lenses now say that
      Gilgit-Baltistan and PoK have no data, and the hazard lenses' domain is a whole number from 0.)

**Done when:** every lens draws, its histogram legend can be brushed, and it shows a caveat and a source. ✅
(Checked in Chrome on 2026-12-20: all 29 lenses colour the map, show their caveat and source line, and the ramp
drag sets a band; `check`: 0 fail, 0 warn; tests pass.)

---

## Phase 6: Resources, infrastructure, wonders, optional layers

- [x] **Resources (`resources.py`):** WRI power plants (replaces `eia_860m`). Coal fields and mines from the
      Ministry of Coal / IBM (replaces `eia_coal`, `msha_mines`). Oil and gas basins from DGH India (replaces
      `eia_shale_plays`). Keep the same `resources.json` shape.
      → Same shape, 213 sites in 9 types. `wri_gppd` (GPPD v1.3, CC BY 4.0: capacities are CEA's 2019 figures, the
      database is no longer updated, which every type's description says; wind and solar lists are incomplete).
      `coal_directory`: Coal Directory of India 2024-25 Table 2.3 (field-wise resources, PDF only, transcribed with a
      parse script, all state totals match), 20 coalfields ≥ 2,000 Mt at Wikidata positions (Aurangabad, Sonhat,
      Tatapani-Ramkola have no published position and are named, not mapped). `ppac_oil_gas`: DGH publishes no
      machine-readable basin data, so PPAC Ready Reckoner 2025-26 Tables 2.5A/3.5A (state-wise oil and gas
      production, which PPAC sources from ONGC, OIL and DGH) instead: 8 oil and 10 gas producing areas at their
      main field (hand positions with URLs in `data/manual/ppac_rr_2026/`). Shared site placement in
      `build/sites.py`; items carry `state`, `county` (district code) and `cbsa` (a cities.json id).
      (Fixed 2026-12-21: `state` came from the hex owner, so 12 border plants and 4 airports were filed under a
      neighbouring state, e.g. Farakka under JH. `Sites.locate` now moves a site to an adjacent hex of the state
      whose official outline holds it, or of its source's state, and `state` follows the outline; `tests/test_sites.py`.)
      (Fixed 2026-12-21, audit: GPPD puts Solapur STPP (1,320 MW) in Himachal Pradesh; `wri_gppd.COORD_FIX` moves it
      to Solapur, Maharashtra (Wikipedia coordinates). Mumbai High snapped to the nearest land hex of any state, at
      Diu in Gujarat; an offshore site now snaps to the nearest hex of the state it is filed under. A solar
      park spread over nearby hexes is now one item: NP Kunta (was three), Bhadla and Pavagada; `merge_parks`.)
      Metal mines (2026-12-21): 19 major centres on a hand-placed list (`metal_mines`: iron, copper, lead-zinc, bauxite,
      chromite, manganese, gold, uranium), without output figures. USGS MRDS has 781 Indian records but many positions
      are wrong, so it is not used in bulk. Left out: Rampura Agucha, for want of a reliable position.
      **Open:** a full mine list with output (IBM's Indian Minerals Yearbook is PDF-only with no mine positions). Newer plant capacities need CEA's installed-capacity reports.
- [x] **Infrastructure (`infrastructure.py`):** roads and railways from Natural Earth clipped to India.
      Ports: the 12 major ports, ranked by Indian Ports Association cargo tonnage. Airports: OurAirports positions
      ranked by AAI passenger traffic. Rename "Interstates" to "National Highways".
      → Roads (1,414 links) and rail (1,458 links) from Natural Earth, stopped at the border. IPA's site did not answer,
      so ports come from MoPSW's March 2025 monthly report, Table 1 (`mopsw_ports`, 2024-25 tonnes; Kolkata and Haldia
      docks apart: 13 sites). Airports: AAI Annexure III-C 2024-25 passengers (`aai_airports`, 140 airports matched to
      OurAirports; the 85 with ≥ 100,000 passengers are mapped; Agatti's island has no land hex and is named in the
      rule). Both PDFs were read from Internet Archive captures (shipmin.gov.in times out; aai.aero is a JS app) and
      transcribed into `data/manual/`. National Highways: Natural Earth's South Asian roads have no
      name, route number or country, so the classes are "Major highway" (NE type Major Highway / expressway) and
      "Highway"; the numbers come from OpenStreetMap (2026-12-21, `osm_highways`, ODbL: credit
      "© OpenStreetMap contributors"): 1,273 of the 1,414 links carry one or more, shown in the tile tooltip.
      (Fixed 2026-12-21: a port or airport was linked to a city (`cbsa`) only if its own hex was in the city's
      footprint, so Bengaluru, Hyderabad, Jaipur, Lucknow and 9 more airports and 2 ports had none. `Sites.city_near`
      now picks, among cities within 2 hexes, the least distance ÷ √population: 81 of 85 airports and all 13 ports.)
- [x] **Wonders (`wonders.py`):** write a published selection rule, for example: "all UNESCO World Heritage Sites
      in India + the top N national parks by area + the top N NIRF institutions". Replace `nps_*`, `ipeds`, `herd`
      and `nhl_landmarks` with `unesco_whc`, `wdpa_india` and `nirf`.
      → Two rules: all 45 World Heritage Sites (`unesco_whc`, from UNESCO's open-data portal
      https://data.unesco.org/explore/dataset/whc001/ (CC BY-SA 4.0), because whc.unesco.org answers scripts with 403;
      37 landmarks, 8 natural) and the NIRF 2025 Overall top 20 (`nirf`; nirfindia.org answers scripts with 403, so the
      page is read from the Internet Archive's 15 October 2026 capture, which matches the live page). A site whose
      16 km hex belongs to the next state moves to an adjacent hex of its own state (Humayun's Tomb, Fatehpur Sikri).
      US sources `nps`, `nps_visits`, `ipeds`, `nsf_herd`, `nrhp_nhl` deleted. National parks
      (2026-12-21): the 20 largest by notified area (`national_parks`), 16 shown and 4 already there as World Heritage
      Sites. The WII ENVIS table is read from the Internet Archive. Tried before that: WDPA's
      India download (https://www.protectedplanet.net/country/IND, 534 MB) splits parks into hundreds of unnamed
      fragments ("Phalut2", "Sabarkum9") with no usable area; Wikidata gives an area for only 75 of 132 parks.
      Sprites: Indian sites reuse
      the nearest US motif (`ext/layers/model.js`) until Phase 7 draws Indian ones.
      (Fixed 2026-12-21: NIRF institutions sat on their city's point, the five Delhi ones on one spot and IIT
      Hyderabad 40 km from its Kandi campus; `wonders.CAMPUS` places 16 of the 20 at their campus coordinates
      (Wikipedia/Wikidata). Mountain Railways of India was in Haryana (UNESCO lists Kalka first); `WHC_POSITION`
      puts it at the Darjeeling Himalayan Railway, the 1999 inscription. Heritage sites moved to an adjacent hex of
      their own state still sit at that hex's centre, up to ~16 km off.)
- [x] **City districts (`districts.py`):** the US version uses BLS QCEW location quotients. Use the Census 2011
      industrial categories of workers per UA, or the Economic Census 2013 (6th) establishment counts by district.
      Rename badges for India (for example "IT city" for Bengaluru, "Textile city" for Surat).
      → Census 2011 B-04 main workers. B-04 is not tabulated per UA, so a city's mix is the urban mix of its 2011
      district(s) applied to its own main workers (≈). Six districts (Campus, Commercial hub, Industrial zone,
      Entertainment complex, Government plaza, Aqueduct); badges include Tech city (Bengaluru, Hyderabad, Chennai),
      Craft town (household industry: Varanasi), Mining town (Dhanbad), Market town. B-04 has no group for water
      transport, aviation or the arts, so Harbor, Aerodrome and Theater square are gone; transport (NIC H) has no
      district yet ("Rail town" would need an icon: Phase 7). No "Textile city": B-04 does not split manufacturing.
      Map districts get the same rule on rural + urban workers. `bls_qcew` deleted. The advisors now key district rows
      by `code` (counties.json), not `geoid`.
- [x] **Citizens (`citizens.py`):** rebuild from Census 2011 tables: age (C-13), education (C-08), workers
      (B-series), migration (D-series). Drop the US commute fields, or use Census 2011 "distance to work" (B-28).
      → New source `census2011_cities`: the city versions of the tables, C-14 City (five-year age groups,
      https://censusindia.gov.in/nada/index.php/catalog/1640) and C-08 City (education by age,
      https://censusindia.gov.in/nada/index.php/catalog/2392), for the 505 Class I cities; a UA sums its member towns
      that are Class I cities (420 of 468 cities have age and education). Workforce: the B-04 industry mix (≈), as in
      districts.json. Commute dropped. **Not done: migration.** D-03 Cities ("migrants by place of last residence",
      one file per state, catalogue entries 10938-10967) would give an origins row; not fetched yet.
- [x] **Military:** delete `military.py`, the `mirta`, `dmdc` and `oldcc` sources, `web/js/ext/advisors/views/military.js`,
      its Map-menu toggle, and `tests/test_military.py`.
      → Done, with the Military advisor, its columns in the advisors' data model, the eager load in `main.js` and the
      City View's military.json request. The fort and restricted-ground art (`render/art/sites.js`, the inert `forts`
      and `restricted` layers in `ext/layers/layers.js`, the art gallery's samples) and the US trailer
      (`web/dev/trailer/`) still mentioned it: removed later in Phases 6 and 7.
- [x] **Trade:** delete `trade.py` and `faf5`, its view code and `tests/test_trade.py`. Or replace them with a
      static Dedicated Freight Corridor layer.
      → Deleted, with the Trade routes map toggle, its layer, tooltip and arc art (`render/art/improvements.js`), and
      the gallery samples. The Commerce advisor now shows only major ports and airports. No DFC layer (no open data).
- [x] **Disasters (`disasters.py`):** rebuild on the Phase 5 hazard sources (`ibtracs_ni`, `usgs_earthquakes`), or
      delete it with the FEMA/NOAA sources and the Disasters advisor view; the lenses already cover the map.
      → Deleted `disasters.py`, `openfema.py`, `noaa_billion.py`, their tests and the Disasters section of the Culture
      advisor (whose tiles and wonder lists now read the UNESCO/NIRF fields). The Cyclones and Earthquakes lenses
      (`hazards.py`) cover the map.
- [x] Delete every US source file left in `pipeline/sources/`. Delete or rewrite its test.
      → Deleted `acs.py`, `cbsa_delineation.py`, `census_gazetteer.py` and `tests/test_offline_fetch.py` (it tested the
      ACS fetch; rewritten 2026-12-21 for `india_boundaries`, so a source's `--offline` fetch is tested again). `check.py` now takes district populations only from `counties.json`. Both `PENDING` lists are empty
      but kept for later replacements.

**Done when:** the Map menu toggles roads, rail, ports, airports, power plants and wonders, and none of them shows
outside India.
(done 2026-12-20, checked by script over the built files and by running `ext/layers/model.js` in Node: every road and
rail link, resource, port, airport and wonder is drawn on an Indian cell; `chooseCell` no longer moves a site onto a
foreign hex (it had put Amritsar and Agartala airports in Pakistan and Bangladesh). The Map menu has separate Roads,
Railways, Ports, Airports, Power plants and Wonders switches; Power plants hides the MW resource types from the
resource overlay, which the Resources button (R) still shows or hides as a whole. The fort and range layers, their
art and the City View Encampment code are deleted; the Culture advisor's US Faith/Amenities sections are replaced by
a Census 2011 religion section. Left for Phase 7: the US trailer (`web/dev/trailer/`, which still reads
`military.json` and the `m-*` icons in `icons.js`) and the faith/amenities rollups in `advisors/core/data.js`.)

### Audit of Phases 1–6 (2026-12-21)

Five read-only checks (one per phase group) re-ran the tests and `check` and probed the built data. Everything ticked
was done; the bugs they found are fixed above (marked "Fixed 2026-12-21"), plus: the User-Agent sent to data hosts
and the browser key for recent lenses still said `civ-usa` / `civusa` (the key is now
`bharatvarsh`, the User-Agent a generic `open-data-pipeline/0.1`), and stale US comments
in `world.py`, `terrain.js`, `share.js` and `_resource_util.py`. The rest was fixed the same day:

- [x] **Unknown is null, not 0:** Lakshadweep's land cover, `pct.pasture` (WorldCover has no pasture class) and the
      elevation of a hex without ETOPO samples. `check` fails if an unknown cover is not null.
- [x] NP Kunta Solar Park is one item. (Mundra TPP and Mundra UMPP are two real plants that share a hex: kept.)
- [x] The 16 districts without a hex open from the state panel ("Small districts").
- [x] First look at the site in a browser (headless Chrome, desktop size): the map, the new lenses, Delhi's and
      Puducherry's panels, and the Energy, Culture and Land advisors load with no console errors. Fixed: the fifth yield
      tile of a district was cut off. Seen and left for Phase 7: the Land advisor still says "Lower 48" and "NLCD 2021",
      advisors write workers as "15.0M", and a district panel lists its 2011 parents by census code, not name.

---

## Phase 7: Front end (`web/`)

- [x] **Labels:** State → State/UT, County → District, Metro → City (UA) in the panels, tooltips, Almanac, City View,
      advisors and map labels. `counties.json` gained `census_2011_names`, so a district panel names its 2011 parents.
- [x] **Advisors (`web/js/ext/advisors/views/`):** nine remain (Economy, People, Prosperity, Knowledge, Energy, Land,
      Commerce, Culture, Explorer), rewritten for the Indian fields. Military is gone.
- [x] **Explorer:** works with the State/UT, City and District columns.
- [x] **US$ toggle:** a switch in the Gold report ("Show US$ beside ₹ in panels and reports"), remembered in the browser. One rate
      for every figure, `USD_RATE` in `web/js/format.js`: US$1 = ₹92.3532, the RBI reference rate (FBIL) of 21 December
      2026, from https://www.rbi.org.in/. Table cells, axis ticks, yield tiles and the top bar stay in ₹ only, for lack of room.
- [x] **Terrain art:** `web/js/regions.js` sorts each hex into a landscape region (by eye, style only), which sets a
      light colour tint (`world.js`) and the art (`render/art/terrain.js`): snow peaks where the highest sample is above
      5,000 m, dunes and khejri trees in the Thar, cracked salt in the Rann of Kutch, small dense fields on the northern
      plain, red soil and flat-topped hills on the Deccan, steep green mountains in the Western Ghats, mangroves on
      creeks in the Sundarbans, wooded hills in the Northeast. The Great Basin, Colorado Plateau, centre-pivot and
      cactus art is deleted. The gallery has a new "Regions of India" section with real crops of the map.
- [x] **City art (`render/art/city.js`):** done in Phase 14 for 13 cities; the others keep the generic skylines. Indian wonders still
      reuse the nearest existing motif (`ext/layers/model.js`). "Rail town" has no icon of its own either.
- [x] **Search (`app/search.js`):** states, districts and cities, with other spellings for about 145 places (Bombay, Madras,
      Calcutta, Bangalore, Gurgaon, Vizag, Trichy…).
- [x] **Almanac (`ui/pedia.js`)** and **Help (`app/help.js`)**: texts rewritten; the source-zip link is `bharatvarsh-source.zip`,
      which exists only in the package made by `pipeline package`, not under `serve`.
      (Changed 2026-12-22: the repository is public, so the Help links to https://github.com/danisherrorOrg/Bharatvarsh
      instead, and `pipeline package` no longer puts a source zip on the site.)
- [x] **Branding:** new `og-image.png` with India's official outline, drawn by the new `web/dev/og.html`. The trailer
      (`web/dev/trailer/`) is rebuilt for India: Himalaya, Mumbai, three lenses, Chennai's map layers, Bengaluru's City
      View, the road and rail network. The `m-*` icons are deleted.
- [x] **Site address** (2026-12-21): in `web/index.html` (canonical, `og:url`, absolute `og:image` / `twitter:image`), in `SITE_URL`
      in `web/js/app/share.js` and in `web/dev/trailer/storyboard.js`.
- [x] **Minimap** and **share images**: all of India with the Andaman and Nicobar Islands and Lakshadweep is in frame (no
      inset). The home share image left almost no room below Great Nicobar; it has a wider margin now.
- [x] **Mobile:** tested at 390 × 844 (home, state, city, City View, advisor, lens). The home view cropped Gujarat and
      Arunachal Pradesh; it now shows the whole country.
- [x] Deleted `docs/us_terms.txt`. What still matches its greps is deliberate (the contract names `county`, `counties`,
      `cbsa`) or belongs to Phase 8 (`check.py`'s ACS comments) and Phase 9 (`README.md`).

**Done when:** nothing on screen says US, $, county, FIPS, ACS, BEA or Census Bureau. Check with
`grep -rniE "united states|county|fips|\\\$[0-9]|acs|bea\\b" web/js web/index.html`. Every remaining match must be deliberate.
(2026-12-21: 482 matches of the broader grep at the start; the 13 left of this one are the US$ switch, the contract name `raw.county`,
"facs"/"cul-de-sacs" and a regular expression. Checked in headless Chrome, not on a real phone.)

A second agent checked Phase 7 (2026-12-21) and its findings were fixed the same day: Kurnool was given to Telangana
(now `cities.STATE_OF`, with a test); the trailer cropped Ladakh's northern edge; at 768 px the minimap covered Kerala and
advisor numbers were cut off; "Raigad" found Raigarh in Chhattisgarh; a chosen district was lost on reload (the link
now has `district=`) and was not outlined on the map; GSDP ranks said "of 36" when 34 report it. City types now
need a clear lead (`BADGE_MIN_LQ` 1.5 in `pipeline/build/districts.py`, and 1,000 workers): Mumbai was a "Government town"
at ×1.4 and Nagda a "Tourist town" on 699 workers; both are "Diversified" now, like 278 of the 468 cities.

---

## Phase 8: Data contracts, checks and tests ✅

- [x] Update `docs/DATA_CONTRACTS.md` for every changed file shape. All 12 files were compared with it key by key; the examples now
      hold real rows (Mumbai, Surat, Telangana), and a new section says what a full India build must contain.
      `tests/test_contracts.py` fails if the district columns, lenses, resource types, city districts or yields drift from it.
- [x] `pipeline/check.py`: `check_india` compares the build with the `INDIA` table (states, districts, the 640 districts of 2011,
      people, cities, GSDP, land area within 0.5%, all 12 files and lenses) and with itself: nation = Σ states = Σ districts, GSDP
      against income per person, every city on a hex of its state. The list is in `docs/DATA_CONTRACTS.md`. The **boundary check**
      (since Phase 3, in the world builder's `check()`) tests 14 points now, not 3. A malformed file is a FAIL, not a crash.
- [x] Rewrite or delete the tests. Most were rewritten with their builders in Phases 4–6, and `test_military`, `test_trade`,
      `test_gdp_fill` and `test_growth` were already deleted. `test_county_lenses` is now `test_lenses`, and the toy
      dataset in `test_check.py` no longer uses Alabama, Alaska and Canada.
- [x] Small, hand-made India fixture: `tests/mini_india.py` (Telangana and Andhra Pradesh, 3 districts, one 2011 district
      split in two; rectangles and round numbers, not real data). `tests/test_mini_india.py` runs **every** builder on it, then `check`.
      It found a bug: a lens with one value everywhere got a colour domain of zero width (`lenses.percentile_domain`).
- [x] Run everything (2026-12-21): 246 tests pass; `pipeline all --offline` exits 0 with 63 PASS, 0 WARN, 0 FAIL. No figure in the
      rebuilt data changed, only three texts: the energy note (it quoted the US version's thresholds) and the Forest
      lens and column (they said mangroves count as forest; they count as wetland).

**Done when:** all tests pass and `pipeline check` shows only PASS and NOTE lines. (done 2026-12-21)

A second agent checked Phase 8 (2026-12-21) by breaking the code and the data on purpose; its findings were fixed the same day: the boundary check missed the loss of Hunza,
the Siachen, most of Aksai Chin or Walong as long as its three points stayed; `check` passed with a state's people null
or two states' GSDP swapped; the tests missed swapped district columns; about ten contract lines were out of date.
Its 115 code changes were replayed after the fixes: the tests catch 110 (60 before) and `check` two more; the other three
change no output. Still not caught: two districts of one state whose whole rows are swapped (nothing in the build says which is which).

---

## Phase 9: Docs, licences, release ✅

- [x] Rewrite `README.md`: five India screenshots in `docs/images/` (2400 × 1350; the US ones are deleted), the 30 sources,
      "Reading the map honestly", the boundaries, and the terms of the data.
- [x] **Credits:** `web/DATA-LICENCES.txt` lists the licence and credit of all 30 sources; it is published with the site and
      linked from Help and from the Almanac's new "Credits & licences" page. `tests/test_release.py` fails if a source is missing
      from it, or if the data names a source that the Almanac does not have.
  - The original MIT licence is kept unchanged (also as `LICENSE.txt` on the site), and usaciv is credited.
  - geoBoundaries ADM2 is **ODbL 1.0**: credited, and the derived boundary data is offered under the ODbL.
  - ADM1 is CC BY 2.5 India.
  - Natural Earth is public domain.
  - WRI GPPD is CC BY 4.0.
  - ESA WorldCover is CC BY 4.0.
  - National Highway numbers are © OpenStreetMap contributors, **ODbL 1.0**.
  - The flood index is **CC BY-NC 4.0** (non-commercial). A share image of the flood lens now prints this credit.
  - OurAirports is public domain.
  - RBI: its own terms, not GODL (https://www.rbi.org.in/Scripts/Disclaimer.aspx).
  - Census of India, NFHS and MoSPI: the Government Open Data Licence – India (GODL, https://www.data.gov.in/Godl), with
    credit. Not every publication names a licence itself; the licence file says so.
- [x] **Boundary check** on the packaged site (served locally), `og-image.png` and share images (2026-12-21): the 14 points of
      `world.BOUNDARY_POINTS` were plotted on a downloaded share image and all lie inside the outline; `dev/og.html` still draws
      the committed og-image.
- [x] `uv run python -m pipeline package` builds `bharatvarsh.zip` (7 MB). Fixed: the source zip left out `data/manual/`, so nobody
      could rebuild the data from it. Share images were still named `united-states-….png`; they are `bharatvarsh-….png` now.
- [x] **Host the site:** https://bharatvarsh-seven.vercel.app (Vercel, project `bharatvarsh`, 2026-12-21), deployed from `dist/bharatvarsh/` with
      the Vercel CLI; the commands are in the README. Not deployed on push at first; since 2026-12-23 the repository is public and
      connected to Vercel, and a push to `main` goes live (`vercel.json`).
- [x] The boundary on the live site was checked again (2026-12-21), with a share image downloaded from it.

A second agent checked Phase 9 (2026-12-21) and its findings were fixed the same day: the licence file missed four files with ODbL
district codes and some Wikipedia positions, and put RBI under GODL; Port Blair, Hardwar and Chikmagalur still had their old
names; the README overstated the metal mines; the district panel gave no source for its poverty figure; the source zip left out
this file; and `tests/test_release.py` missed 7 of 15 deliberate breakages.
The CC BY-NC flood figures sat in the same files as the ODbL district data; they are now in `web/data/floods.json` alone
(`pipeline/build/floods.py`, `web/js/floods.js`), which can be deleted for commercial use.

**Done when:** the site is live, every number traces to a source in the Almanac, and the map shows India's official boundary.

---

## Phase 10: Easier to use and understand ✅

Found by using the whole site in Chrome (2026-12-21). Everything worked and the figures matched `web/data`; these are about
finding things and understanding them, most important first.

- [x] **Phones:** Advisors, Share, Help and Almanac are more than 400 px off the right edge of the top bar.
      Fixed: phones have a two-line bar, with search and all four buttons above the yields.
- [x] **Top-bar numbers:** "18.2 cr" beside a wheat ear means farm workers, but only a tooltip says so. Panels just say "Food".
      Fixed: a caption under every number, and under every yield in the city, state, district and City View panels (`yieldCounts` in `format.js`).
- [x] **US$ switch:** it reloads the page and closes the report, and the report's headline and rankings stay in ₹ only.
      Fixed: the page still reloads (every panel formats its own money), but the report opens again, with US$ in its headline and rankings.
- [x] **Advisors button:** an icon without a label on most screens.
      Fixed: labelled above 1,200 px; the brand text gives way first.
- [x] **Lens menu:** eight names are cut off ("Scheduled C…", "Scheduled Tr…") beside empty space.
      Fixed: names wrap, and the groups fill two even columns.
- [x] **First visit:** nothing says what the map is or where to start.
      Fixed: a welcome card with three places to start (`app/welcome.js`). It opens once, not on shared links; Help opens it again.
- [x] **Search:** a misspelling ("hydrabad") finds nothing.
      Fixed: close spellings are offered when nothing matches as typed (`app/fuzzy.js`, `tests/test_fuzzy_js.py`).
- [x] **Literacy lens:** its text shows raw census column codes ("P_LIT ÷ (TOT_P − P_06)").
      Fixed in `lenses.py` and `counties.py`; the rebuild changed only these two texts.
- [x] **`pipeline serve`:** it sends no `Cache-Control`, so Chrome mixed old cached files with new ones after an edit.
      Fixed: `Cache-Control: no-cache`.

- [x] **Busy map:** names, banners, icons and routes cover the land. (2026-12-22)
      Fixed: a "Clean map" switch (C, kept in the link as `clean=1`) leaves only terrain, water, rivers, lakes, forests and the
      borders; layers stay on it only when marked `keepClean`.
- [x] **Minimap:** it could only jump to a point. (2026-12-22)
      Fixed: a drag on the minimap draws a box of any size and the map shows that area; a drag inside a small view box still moves it.

**Done when:** each fix is seen working in the browser, and all tests and `pipeline check` pass. (done and deployed 2026-12-21)

---

## Phase 11: All the water bodies ✅

The map had a few dozen coarse rivers and only the lakes big enough to fill a hex.

- [x] **Lakes:** every lake, tank and reservoir of 10 hectares or more in its real outline: HydroLAKES (CC BY 4.0,
      https://www.hydrosheds.org/products/hydrolakes), plus those only OpenStreetMap has (Indira Sagar, Pulicat, Vembanad, Sambhar).
- [x] **Rivers:** OpenStreetMap's, joined by name, with Natural Earth's where the India extract has none. HydroRIVERS was
      tried and dropped: its licence forbids handing the data on as a file (HydroSHEDS Technical Documentation v1.4).
- [x] **Names** of seas, rivers and lakes on the map, in tooltips, in the search box and in the Almanac; a "Water bodies" switch.
- [x] **Dams:** 900 or so from Wikidata and OpenStreetMap, each linked to its reservoir and river, with their own switch.
What the layer still lacks is listed in Phase 13.

**Done when:** the layer is seen working in the browser, and all tests and `pipeline check` pass.

---

## Phase 12: What the map still lacks

Listed 2026-12-21 by comparing `web/data` with what a map of India could show. **No source below has been checked yet, except
where an item says so.** For each item, first find a source and confirm its licence allows handing the data on, then write it in the item with its URL.

**First batch:** these make the regions look and feel different from each other. Do them in this order.

- [x] **Crops:** rice, wheat, cotton, sugarcane, tea, spices and others by district. The map counts farm workers but not what they grow.
      Done 2026-12-22. Source `des_apy`: Directorate of Economics & Statistics (MoA&FW) crop area, production and yield, via India
      Data Portal, https://ckan.indiadataportal.com/dataset/area-production-yield-apy (ODC-By 1.0). Each district's newest year
      with at least 80% of the crops reported (2017-18 to 2022-23; Andhra Pradesh up to 2021-22, before its 26 districts). In the
      district panel ("Biggest crops") and as lenses: `main_crop` (13 kinds) and the shares of rice, wheat, millets, pulses, oilseeds,
      cotton and sugarcane. **Not covered:** tea, coffee and rubber, which DES leaves to the commodity boards (so Darjiling shows
      rice and Kodagu black pepper); the lens descriptions say so. 19 districts have no row (Delhi, city districts, PoK, G-B).
- [x] **Languages:** the main mother tongue of each district, next to the religion lens.
      Done 2026-12-22. Source `census2011_c16`: Census 2011 table C-16 (GODL-India), https://censusindia.gov.in/nada/index.php/catalog/10191,
      carried onto today's districts like the other 2011 tables. Lenses `language` (the largest language; Eighth Schedule
      languages always have their own colour) and `other_language`; the district panel lists the languages and the largest
      mother tongue within them (Bhojpuri under Hindi in Saran).
- [x] **Climate:** yearly rainfall, the monsoon, hot and cold regions. These are long-term averages; today's weather is under "Live".
      Done 2026-12-22. Source `cru_cl2`: CRU CL 2.0 (New et al. 2002), 10′ grid of 1961–1990 means,
      https://crudata.uea.ac.uk/cru/data/hrg/ (ODbL: the lens values are listed as derived in DATA-LICENCES.txt). Lenses `rainfall`,
      `monsoon` (June–September share), `temperature`, `hottest` and `coldest`. WorldClim was not used: its licence does not allow
      the data to be handed on (https://www.worldclim.org/about.html).
- [x] **Mountains and passes:** named peaks, ranges (Himalaya, Western Ghats, Aravalli) and passes (Khardung La).
      Done 2026-12-22. Peaks and passes (`wikidata_mountains`, CC0): 391 peaks and 102 passes inside India's official boundary with
      an English Wikipedia article, extracted once by `data/manual/mountains/make_mountains.py` from https://query.wikidata.org/.
      Range and plateau names (`natural_earth_regions`, public domain): Natural Earth 1:10m geography regions,
      https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-physical-labels/. Drawn by `web/js/ext/mountains/` with a
      "Mountains" switch, search and an Almanac list (`mountains.json`). Natural Earth's "Salt Range" area is left out: it lies
      north-east of the real range, which is in Pakistan's Punjab. Later: Wikidata's heights differ from the Survey of India's by
      a few metres in places, and many passes (most ghats) have no height.
- [x] **3D view of each peak:** click a peak to see the ground within 18 km of it as a block you can turn, at true scale or
      with heights ×2/×3, with a height ruler and the surveyed height. Done 2026-12-22. ETOPO1 (the hexes' source) is too coarse
      (~1.8 km at best on ERDDAP, ~5.5 km as sampled), so the `terrain_tiles` source fetches Terrain Tiles (Terrarium PNG, zoom 9,
      ~250 m pixels, SRTM in India) from https://registry.opendata.aws/terrain-tiles/: 178 tiles, ~15 MB raw, decoded with zlib.
      `pipeline/build/terrain3d.py` writes `terrain3d.json` and one 73×73 grid per peak in `web/data/terrain3d/` (391 files,
      ~10 MB; ~11 kB each gzipped), fetched only when a view opens. Model summits are a median 107 m below Wikidata's heights; a few
      are 1–2 km below where Wikidata's position is off the summit (Naga Hills is a range, Dunagiri, Lohar Deo); the view says so.
      Later: passes in 3D; a peak's 3D view from the search box and the Almanac list.

**Live: temperature and air of each place**

Rule: only live data, at most 1–2 hours old. The browser fetches it when the map is open; it is never built into `web/data`. Every
value shows its time, and a value older than 2 hours, or a failed request, shows "no live data", never an old number.

- [x] **Choose the source.** Open-Meteo, checked 2026-12-22. It needs no key and allows browser requests (CORS
      `access-control-allow-origin: *`). The station feeds need a key that a static site cannot hide: OpenAQ v3 answers
      401 without `X-API-Key`, and data.gov.in's CPCB data answers 400 "Authorization field missing". So the values are model
      estimates and are labelled so everywhere. Weather comes in 15-minute steps interpolated from hourly ones
      (https://open-meteo.com/en/docs). Air comes as hourly CAMS global values, about 45 km apart
      (https://open-meteo.com/en/docs/air-quality-api). Each value carries its model time, and the 2-hour rule is applied to that.
      - Calls: each location in a request costs one call (a two-city request answered `X-RateLimit-Cost: 2.0`). The free limits
        are 600 a minute, 5,000 an hour and 10,000 a day per IP address, non-commercial only, CC BY 4.0
        (https://open-meteo.com/en/terms, https://open-meteo.com/en/pricing). One pass over all 468 cities is 468 calls for
        weather and 468 for air, so the browser asks for all of them only while a live lens is on. It asks 100 at a time, at
        most once per 30 min (weather) or 60 min (air) per city. It counts its calls in localStorage and stops at 500, 4,000 and
        8,000, and it pauses on a 429 or a low `X-RateLimit-Remaining`.
      - AQI: India's National AQI, worked out in the browser from CAMS PM2.5, PM10, NO2, SO2 (24-hour means), O3 and CO (8-hour
        means) with CPCB's breakpoints (CPCB, National Ambient Air Quality Status & Trends 2019, p. 83:
        https://static.pib.gov.in/WriteReadData/userfiles/NAAQS.pdf). Severe is shown as "401+".
      - The Help, the README, the city panel and DATA-LICENCES.txt (section 7) say the browser contacts Open-Meteo, which
        sees the visitor's IP address, and give the CC BY 4.0 credit (Open-Meteo.com and CAMS).
- [x] **Temperature now** (with feels-like, humidity, rain and wind) for cities: in the city tooltip, the city panel and
      the City View (`web/js/ext/live`), and the lens **Temperature now** (group "Live now", `web/js/live.js`). A hex takes the
      value of the nearest city within 50 km; others have none.
- [x] **Air quality now** (AQI with its category and main pollutant, PM2.5 and PM10) in the same places, and the lens
      **Air quality now** (CPCB categories). Model: `web/js/ext/live/model.js`, tested by `tests/test_live_js.py`.
      - [ ] Later: values between cities (an Open-Meteo grid) would colour all of India, but a 32 km grid is about 5,000
        points, over the hourly limit. It would need a coarser grid or a cache server.

**Forests, wildlife, parks and zoos**

All four done 2026-12-22, in one file, `nature.json`, drawn by `web/js/ext/nature/` with the switches Forests, Protected areas,
Wildlife, and Zoos and gardens. A reserve covers many hexes, so it adds a line to the hex tooltip (the new `app.registerCellInfo`)
and does not hide it. Extracts by `data/manual/nature/make_nature.py`.

- [x] **Forests:** named forests and reserved forests with their outlines.
      Source `osm_nature`: every named `landuse=forest` / `natural=wood` area of 2 km² or more in Geofabrik's India snapshot of
      21 December 2026, https://download.geofabrik.de/asia/india/ (ODbL), read with pyosmium as a one-off tool. 305 forests,
      191 of them reserved or protected forests (by name or tags). Overpass was tried first; its public servers were overloaded.
      - [ ] Later: OpenStreetMap names few of India's forests. The Forest Survey of India's maps are not open data.
- [x] **National parks, wildlife sanctuaries, tiger reserves and biosphere reserves** with boundaries.
      Same source: 526 named areas of 1 km² or more (400 sanctuaries, 84 national parks, 36 tiger reserves, 2 biosphere,
      3 conservation and 1 community reserve), the kind read from the name, `protection_title`, `designation` and
      `protect_class` tags. Eco-sensitive zones, buffers, core zones and proposed areas are left out.
      - [ ] Later: the Wildlife Institute of India counts 1,134 protected areas (February 2025,
        https://wiienvis.nic.in/Database/Protected_Area_854.aspx), so many are missing from OpenStreetMap, and only 2 biosphere
        reserves and no elephant reserve have outlines there. WDPA (Protected Planet) has more, but its terms do not allow
        handing the data on without permission (https://www.protectedplanet.net/en/legal).
- [x] **Wildlife:** which animals live where, shown with the parks.
      Source `gbif_wildlife`: GBIF occurrences since 2000 (https://www.gbif.org/developer/occurrence) of 23 animals, only
      observations placed to within 10 km and only records under CC0 or CC BY (not CC BY-NC); 5,201 records of 22 animals
      from 23 datasets, credited in DATA-LICENCES.txt. A protected area lists the animals with a sighting inside it (85 areas
      have one); search an animal, or `#animal=tiger`, to see its sightings. The Kashmir stag has no open record.
      - [ ] Later: the records are thin and lean on the Anamalai Hills surveys; most iNaturalist records are CC BY-NC, and a
        CC0 dataset of 2,300 tiger sightings places them only to 20-40 km. The tiger census (NTCA) and the elephant reserves
        (Project Elephant) are PDFs, worth transcribing by hand.
- [x] **Zoos** and safari parks, city parks and botanical gardens.
      Same OSM source: 111 zoos, 11 safari parks, 72 botanical gardens and 606 named city parks of 5 hectares or more.
- [x] Sources looked at: OpenStreetMap (Geofabrik) and GBIF are used. Wikidata was not needed: OSM's `wikidata` tags are kept in the file.

**Also useful**

- [x] **Factories:** steel plants, oil refineries, car plants, cement and textile centres.
      Done 2026-12-22, as five resource types (category `industry`, under the Resources switch). Refineries (`ppac_refineries`):
      all 22 working ones of PPAC's Ready Reckoner FY 2025-26, Table 4.1, with their capacity on 1 April 2026 (Jamnagar's two
      as one site; the Cauvery Basin Refinery, at 0 while it is rebuilt, is not drawn). Steel, car, cement and textile
      (`industry_centres`): a hand-made list like the metal mines, no figures, each site placed at a Wikipedia coordinate and
      kept only where a Wikipedia article says what is made there (`data/manual/industry/make_positions.py`): 16 integrated
      steel plants, 22 car plants, 16 cement towns, 19 textile centres. No open dataset was found: OpenStreetMap tags few
      factories by product, Wikidata has about a hundred in India, and the Global Energy Monitor's steel and cement trackers
      state no open licence on their pages.
      - [ ] Later: capacities of the steel and cement plants (company annual reports, or the Joint Plant Committee).
- [x] **Railway stations and metro systems:** tracks are drawn, but not the major stations or the city metros.
      Done 2026-12-22 in a new transport.json (`pipeline/build/transport.py`, `web/js/ext/transport/`, switches "Stations" and
      "Metro"). Stations (`wikidata_stations`): Wikidata's 4,256 stations with an Indian Railways code (P5696,
      https://www.wikidata.org/wiki/Property:P5696), a position and an English Wikipedia article, CC0; named in order of how
      many Wikipedias have an article on each, as Indian Railways' NSG categories are published only zone by zone as PDFs and
      platform counts (P1103) are on 85 items only. Metros (`osm_transport`): every metro, monorail and RRTS route relation
      in Geofabrik's India snapshot of 21 December 2026 (ODbL), 22 systems, 54 lines (lengths one direction: Delhi 352 km),
      953 stations within 1 km of a line; ways tagged as being built are left out.
      - [ ] Later: passenger numbers of the busiest stations, if Indian Railways publishes them as one table.
- [x] **Smaller towns:** only 468 cities are shown.
      Done 2026-12-22 in towns.json (`pipeline/build/towns.py`, `web/js/ext/towns/`, switch "Towns"): 2,189 places of 15,000
      or more from GeoNames cities15000 (CC BY 4.0, https://download.geonames.org/export/dump/), the source the cities are
      already placed with, leaving out the cities, their member towns, places on a city's hexes and sections (PPLX). GeoNames
      gives some places a district's figure (Kallakurichi 1.7 million): every town of 100,000 or more is one of the census
      cities, so such a figure is null, and such a place within 30 km of a city is dropped as a suburb (Pimpri, Gajuwaka).
      A town's name is left to a railway station of the same name when that station is drawn.
      - [ ] Later: Census 2011 town populations (Town Directory / PCA by town) instead of GeoNames', and towns under 15,000.
- [x] **Canals and waterfalls:** the Indira Gandhi Canal, Jog Falls and others, as part of the water layer.
      Done 2026-12-22 (`osm_canals_falls`, in waters.json and `web/js/ext/waters/canals.js`, under the "Water bodies"
      switch): 318 named canals of 20 km or more and 440 named waterfalls from Geofabrik's India snapshot of 21 December 2026
      (ODbL). Heights from OpenStreetMap, else Wikidata (CC0; P2048): only 33 falls have one, so most show without.
      - [ ] Later: heights of the best-known falls from their Wikipedia articles.
- [x] **Droughts and landslides**, next to cyclones, floods and earthquakes (droughts are also open in Phase 5).
      Hidden since 2026-12-23, because its rainfall grid misses most dry years (Phase 15, "Drought lens").
      Droughts done 2026-12-22: the `droughts` hazard lens, from CRU TS 4.10 monthly precipitation 1901–2025
      (https://crudata.uea.ac.uk/cru/data/hrg/, ODbL; Harris et al. 2020, https://doi.org/10.1038/s41597-020-0453-3),
      kept as yearly totals for India's 1,311 half-degree cells (`data/manual/cru_ts/`). A dry year is one with rainfall
      25% or more below the 1971–2020 mean, IMD's line for a moderate drought; the lens counts them in 1976–2025.
      Checked: India's driest years in the grid are 1918, 1972, 2002 and 1987, the known drought years; Gujarat and
      Rajasthan have the most dry years. The grid exaggerates swings on the west coast (Goa), which the lens says.
      **Landslides dropped.** NASA's Global Landslide Catalog (https://catalog.data.gov/dataset/global-landslide-catalog-export)
      is a one-time export of 2016, of rain-triggered slides found in the news, and its export asks users to agree to
      "Terms and Conditions" that are not published where it can be read (checked 2026-12-22; gpm.nasa.gov/landslides
      returns 404). ISRO's Landslide Atlas of India and the GSI inventory (Bhukosh) give no open licence.
      Taken up again on 2027-01-01 with the atlas's own terms (no commercial use), in a file of its own: see issue 25 below.
- [x] **Smaller ports and fishing harbours:** only 13 ports are shown.
      Done 2026-12-22 in transport.json (`osm_transport`, switch "Harbours"): 92 ports and harbours beside the Major Ports
      (53 ports, 20 harbours, 19 fishing harbours): OpenStreetMap's named ones (Geofabrik's India snapshot of 21 December
      2026, ODbL), tagged as ports or harbours or named so, with 24 ports only Wikidata has (CC0). A harbour within 8 km of
      a Major Port is part of it. Fishing harbours are told apart only by their name, so the 19 are surely too few.
      - [ ] Later: an official list of fishing harbours (Department of Fisheries; source and licence not yet checked).
      - [ ] Later: cargo of the non-major ports (state maritime boards publish it, each its own way).

**Culture and public life**

- [x] **States, UTs and their capitals:** every state and UT with its capital, including second capitals.
      Done 2026-12-22. Source `capitals`: Wikipedia, https://en.wikipedia.org/wiki/List_of_state_and_union_territory_capitals_in_India
      (revision 1392334954), hand-copied to `data/manual/capitals/capitals.csv` with a position per row from GeoNames, or from
      Wikipedia for Dispur, Porvorim, Gairsain and Kavaratti. Second capitals included: summer and winter (J&K, Himachal,
      Uttarakhand), the legislature's winter session (Nagpur, Belagavi), Kargil (joint, Ladakh) and Porvorim (Goa's assembly).
      In states.json `capitals`. On the map as gold stars (switch `capitals`), in the state panel, and in a "States & UTs"
      list in the top bar. **Not included:** High Court seats (judicial capitals), because the flattened copy of the
      Wikipedia table did not show them reliably.
- [x] **Pilgrimage and heritage sites:** more temples, mosques, gurdwaras, forts and UNESCO sites; there are 37 landmarks now.
      Done 2026-12-22 in heritage.json (`pipeline/build/heritage.py`, `web/js/ext/heritage/`, switch "Heritage", Almanac page
      "Heritage"). Source `wikidata_heritage` (CC0), extracted once by `data/manual/heritage/make_heritage.py` from
      https://query.wikidata.org/: 7,963 sites inside India's official boundary, being every temple, mosque, dargah, gurdwara,
      church, synagogue, Jain and Buddhist site, fort and palace with an English Wikipedia article, plus every item with an ASI
      monument ID (P1371, https://www.wikidata.org/wiki/Property:P1371; 4,611 sites). Ordered by how many Wikipedias have an article.
      Left out by hand (`LEAVE_OUT`): Babri Masjid and Fort Church, Bangalore (demolished), and the Line of Control (filed under
      fortifications). Wikidata's P576 is not used for this, because it is also set on buildings that stand. Wikidata's church
      class takes in Hindu ashrams, which are therefore told apart by name (20 ashrams).
      **Pilgrimage list** (2026-12-22, from a Hindu pilgrimage bucket list the user supplied; every place checked): 15 circuits
      by hand from their Wikipedia articles (`circuits.csv`, `pilgrimage.csv`, URLs in `data/manual/README.md`): Char Dham, 12
      Jyotirlingas, Chota Char Dham, 11 major Shakti shrines, Sapta Puri, Panch Kedar, Panch Badri, Panch Prayag, Braj, Ashtavinayak,
      Pancha Bhoota Sthalams, Arupadai Veedu, the 108 Divya Desams (read from the table of https://en.wikipedia.org/wiki/Divya_Desam;
      103 sites, as several share a temple), Panj Takht and the 3 Buddhist holy sites; plus 70 other places of the list (temples of
      every region, sacred towns, Triveni Sangam, Arunachala, Gangasagar). All 242 are `listed` and show from a middle zoom.
      Searching a circuit shows only its sites. Not on the map: Bhavishya and Vriddha Badri (no published position), the two
      celestial Divya Desams, and Muktinath, Mount Kailash, Lake Mansarovar and Hinglaj (outside India's official boundary). The
      sacred rivers on the list were already drawn with the water.
      **Not done:** UNESCO's Tentative List: UNESCO's open-data portal (https://data.unesco.org/) has only the inscribed sites
      (`whc001`), and whc.unesco.org refuses scripts.
      - [ ] Later: all 51 Shakti Peethas (their lists differ between traditions; the map has the 11 major shrines), and positions
        for Bhavishya and Vriddha Badri.
      - [ ] Later: three temples without articles of their own sit at their town's point (Jwala Ji, Bahuchara Mata, Kanyakumari's
        Bhagavathy Amman).
      - [ ] Later: many ASI monuments carry the ASI's own generic names ("Ancient Mound", "Kos Minar"), and the kind of 1,823 of
        them is only "monument". The Lotus Temple (Bahá'í) is coloured as a Hindu temple.
- [ ] **Festivals, food and crafts:** for example products with a GI tag (Darjeeling tea, Banarasi sarees).
- [ ] **Elections:** Lok Sabha constituencies and results.
- [ ] **Hospitals and colleges:** 20 universities are shown, and no hospitals.

**Done when:** each item is on the map with its source credited, or is dropped here with the reason; and all tests and
`pipeline check` pass.

---

## Phase 13: Gaps in what is already there

- [ ] **Dams:** 917 are shown; the National Register of Large Dams lists several thousand. About two thirds have no height, nearly
      all lack an opening year, and about 170 have no name. Wikidata does not always mark a dam that was only planned: Kishau
      and Tummidihetti were taken out by hand (`NOT_BUILT` in `make_water_bodies.py`), and there may be others.
- [ ] **Lakes:** Kolleru Lake has no outline in either source. About 13,600 small tanks have no name. Ponds under 10 hectares
      and streams are left out.
- [ ] **Age of the water data:** most lake outlines date from around 2000 and the rivers from January 2021, so newer
      reservoirs may be missing.
- [ ] **Old people data:** much of it is from Census 2011. Replace it when Census 2027 results are published (see Known risks).
- [x] **City pictures:** 13 cities have a landmark of their own (Phase 14); the others use generic skylines.

**Done when:** each gap is closed, or is noted here as one that no open source can close.

---

## Phase 14: Easier to find and read

Found by using the live site in Chrome (2026-12-22) at desktop size, and at phone and tablet sizes in a frame, not on a real phone.
Features were added faster than ways to find and read them, so do this before adding more layers. Work from the top.

**Broken: fix first**

- [x] **Top bar:** Help and Almanac run off the right edge. Measured: both at 1414 and 1920 px, the Almanac at 1440 and 1512 px;
      1024–1366, 1536 and 1620–1728 px fit. Probably since the "States & UTs" button was added. Check every width from 701 to 1920 px.
      Done 2026-12-22: `js/ui/topbarFit.js` measures the bar and drops its least useful parts one step at a time until
      it fits, instead of fixed widths. Checked in headless Chrome every 25 px from 701 to 1976 px: no button is cut
      off.
- [x] **Empty lens button on phones:** `.lens-quick .lens-btn:not(.active) span` in `style.css` hides the label, and also the emoji that
      stands in for a missing icon. 16 lenses have no icon in `icons.js`: Sex ratio, Scheduled Castes, Scheduled Tribes, Stunting,
      Institutional births, Clean cooking fuel, Improved sanitation, Electricity, Tap water, Latrine at home, Banking, Phone,
      Two-wheeler, No assets, Earthquakes and Air quality now. The groups Health, Homes and Live now have none either.
      Done 2026-12-22: 15 new icons (Scheduled Castes and Tribes share one), and icons for the three groups; the emoji
      stand-in is no longer hidden. `tests/test_ui_js.py` fails if a lens has no icon.
- [x] **One icon for three buttons:** Map, Clean map and Terrain look the same on phones. Give each its own.
      Done 2026-12-22: a pin on a map, a struck-out eye and hills.
- [x] **Gold report, Cities, Per person** shows only "No data". Hide that choice for cities (`ui/yieldReport.js`).
      Done 2026-12-22: a ranking with nothing in the open tab is not offered.
- [x] **`test_staleness` fails on Linux** (1 of 309 tests, Python 3.10). Probably files written in the same clock tick: `is_stale` in
      `pipeline/__main__.py` compares with `>=`. Not checked on macOS.
      Done 2026-12-22: it was a timestamp tie. `is_stale` now compares nanosecond times with `>`.

**Improve what is there**

- [x] **Search, what it covers:** airports, ports, wonders, power plants, mines and factories are not in it ("refinery" and "IIT Bombay" find
      nothing; "airport" finds one railway halt), nor are the lenses ("literacy", "rainfall").
      Done 2026-12-22: the new `search.json` (`pipeline/build/search_index.py`) holds the 24,496 names of every layer,
      and the lenses are in the list too. `check` fails when it no longer matches the layer files.
- [x] **Search, how it matches:** words in any order and across name and state ("taj mahal agra"), and Hindi names ("दिल्ली").
      The "nothing matches" text should name everything that can be searched.
      Done 2026-12-22: all the words in any order, over name, district, state and kind ("temple madurai"); station and
      airport codes (NDLS, DEL); Hindi names of the states, about 180 cities and some sites, rivers and seas
      (`js/i18n/names.hi.js`).
- [x] **After a search:** mark the place found and open its card (a peak: its 3D view). Nanda Devi lands unmarked in a crowd of peaks.
      Done 2026-12-22: a pin marks the place and its card opens. A peak's card has a "See it in 3D" button, so the map
      stays in view first.
- [x] **Site cards:** a click on a heritage site opens the district panel. Open a small card instead: name, kind, state, circuit, and a
      link to its Wikipedia article or Wikidata item.
      Done 2026-12-22: one card for every layer (`js/ui/siteCard.js`): heritage, capitals, towns, peaks, passes,
      stations, harbours, ports, airports, named lakes, dams, waterfalls, parks, zoos and wonders. It links to
      Wikipedia, Wikidata or UNESCO where the data says there is a page, opens the district, and is kept in the link
      (`#site=heritage:Q9141`). Rivers, canals and metro lines keep only a tooltip: a click there opens the district.
- [x] **Labels:** each layer places its names on its own, so with many layers on they overlap, and a capital is named twice (Jaipur,
      Patna: banner and star). One shared label placer with priorities.
      Done 2026-12-22: `js/render/labels.js` places the names of all layers together, the most important first, clear
      of the banners, and names a place once. Range and state names are still drawn on their own.
- [x] **Map menu:** 19 switches in one list, the last six below the scroll at 820 px high. Group them (transport, nature, water, culture) and
      add presets such as "Pilgrimage" and "Wildlife".
      Done 2026-12-22: five sections in two columns, four presets (Pilgrimage, Wildlife, Travel, Mountains and rivers)
      and "Turn all off".
- [x] **City Gold:** it is the state's GSDP shared out by people, so Mumbai, Pune and Nagpur all get ₹4.11 lakh each per person. The report says
      so, but the banners show it without ≈. Add the ≈, or weight it by the job mix (still an estimate). `ranks.gdp_per_capita` in `cities.json`
      orders these equal values by rounding error (Nagpur 144, Mumbai 148, Pune 151): drop it, or give ties one rank.
      Done 2026-12-22: ≈ on the banners, the city panel and the ranking. `ranks.gdp_per_capita` is gone from
      `cities.json`.
- [x] **First load:** about 2.2 of 3 MB (gzipped) is for layers that start switched off, 1.5 MB of it `waters.json`. They load now because search
      needs their names: build a small search index, and fetch each layer when it is switched on or picked from search.
      Done 2026-12-22: the six big layer files load when a layer is switched on, or when a search, a link or the
      Almanac needs one. `search.json` (0.5 MB gzipped) loads when the search box is first used.
- [x] **Lens legend:** the description is cut after three lines (and hidden on phones). Add "more", and a "no data" key.
      Done 2026-12-22: a + opens the whole text, on phones too, and the legend counts the hexes without data.

**New features**

- [x] **Compare two places** side by side (states, districts or cities).
      Done 2026-12-22: in the new Explore menu (`ext/explore/compare.js`), with the advisors' figures; the link keeps
      the pair.
- [x] **Two lenses together:** a swipe or a scatter plot, such as literacy against poverty.
      Done 2026-12-22: two lenses with a line to drag between them (`ext/explore/split.js`). A scatter plot was
      already in the Explorer advisor.
- [x] **Guided stories** of 5–6 steps, such as "Follow the Ganga" or "The twelve Jyotirlingas".
      Done 2026-12-22: five stories of 3–6 steps in English and Hindi: the Ganga, the monsoon, the peaks, the
      Jyotirlingas, school and poverty. Their statistics are worked out from the map's data.
- [x] **Quiz:** "Find this district".
      Done 2026-12-22: ten questions on states, districts or cities, with the map's names hidden while it runs.
- [x] **Hindi interface**, then other languages.
      Done 2026-12-22: a language button and `?lang=hi`: buttons, menus, panels, stories, all states, the main cities
      and places. Still in English: the Almanac, long lens descriptions, the advisors' notes and most names of
      districts and sites. The texts are in `js/i18n/` and need a reading by a native speaker before release. No other
      language yet.
- [x] **Indian city art** for the biggest cities: the open "City art" item in Phase 7.
      Done 2026-12-22: `render/art/landmarks.js` draws 12 landmarks for 13 cities: Delhi, Mumbai, Kolkata, Chennai,
      Hyderabad, Bengaluru, Jaipur, Agra, Amritsar, Lucknow, Madurai, Varanasi and Thanjavur. They replace the
      American capitol that Delhi's tile still had.

**Done when:** each fix is seen working in the browser at phone, laptop and 1920 px widths, each new feature is built or dropped here with
the reason, and all tests and `pipeline check` pass.

---

## Phase 15: Feedback from 13 test users

Collected 2026-12-22 on the live site (the key files matched commit 7bbe646). **The testers were 13 AI agents, each playing one person;
no real person was asked.** Good for finding faults and unclear words; weak evidence of what real people want, so show the site to a few real
users (a teacher and a Hindi reader first) before building the bigger wishes. The phone testers used a 390×800 frame, not a real phone.

**[C]** = checked again afterwards in the browser, the data or the code. Everything else is one tester's report: repeat it before fixing it.

| Tester | Score | In short |
|---|---|---|
| Teacher, Class 9–10, Lucknow | 7 | The monsoon story and crop map teach well; text too small for a projector |
| Class 12 student, Patna (phone) | 6.5 | Loves the quiz and Compare; mines and steel plants are hard to find |
| Master's student, development economics | 7 | Good for exploring and for sources; no way to take the data out |
| Research engineer, geospatial | 7.5 | Well documented; no standard district codes, no export |
| Climate scientist | 7 | Honest notes; would not show the drought lens |
| Historian | 6 | Impressive list of monuments; wrong districts and faiths |
| State minister (invented) | 6 | Would prepare with it, not quote from it: years are missing beside numbers |
| Farmer, Vidisha (Hindi, phone) | 4 | "It does not know the word विदिशा" |
| Bank clerk, Indore (phone) | 6.5 | Fun to compare cities; no help for planning a trip |
| Nurse with a colour-blind daughter | 6.5 | Loved the animals and 3D; colours and medical words are hard |
| Textile shop owner, Surat | 6 | Half-empty advisor pages; cannot rank the districts of one state |
| Senior software engineer | 7.5 | Careful work; failed downloads are silent, zooming stutters |
| Principal engineer | 7 | Not ready for a big audience: hosting limits, no CI; stop adding layers |

Average 6.5. **Liked most:** Compare, the quiz's feedback ("That was Nagaland, about 48 km away"), the guided stories, the notes that say what a
number does not mean, live weather with its time and source, and old city names in search.

**Wrong or broken: fix first**

- [x] **Wrong district on place cards [C]** (historian, bank clerk, shop owner, nurse). The card and the search list take the district of the 32 km hex
      (`openDistrict.at` and `districtAt` in `web/js/main.js`), not of the place. Measured against the geoBoundaries outlines: about 1,455 of
      7,625 heritage sites (19%) name the wrong district, 299 of them one in another state. Fatehpur Sikri → Bharatpur, Lotus Temple → Gautam Buddha
      Nagar, Raigad Fort → Pune. Stations, ports and peaks use the same lookup (Hazira Port → Navsari, Anamudi → Coimbatore). Work out the district in the
      pipeline from the coordinates and store it with the place; add a `check` for some known places.
      Done 2026-12-22: `Sites.district_of` (`pipeline/build/sites.py`) finds the geoBoundaries outline a place lies in (or the nearest within
      10 km, in its own state); every layer file and `search.json` stores it, and the card and the search list read it. 1,783 of 7,963 heritage
      sites had named another district. Known places are checked in `search_index.py`.
      Retest 2026-12-23: Mahi Bajaj Sagar Dam stood in Pratapgarh; it is in Banswara now (`DAM_DISTRICTS` in `pipeline/build/waters.py`), and the Jain
      temple of Kohima in Kohima.
- [x] **Advisor lists are blank in some browsers [C]** (minister, shop owner). In Chrome on this Mac `.adv-bar` and `.adv-link` are `display: none`, so "What India
      does", "What a home has", "Income by state" and others are only headings. A test element named `adv-banner` is hidden too and one named
      `zzz-banner` is not, so it is almost surely an ad blocker's rule. Rename the `adv-` classes, and test with a blocker on.
      Done 2026-12-22: the classes are `cn-` now. With the blocker of this Mac's Chrome acting on the live site, a test element of each old name
      is hidden there and one of each new name is not.
- [x] **Hindi search [C for सूखा]** (farmer). विदिशा, बेतवा, सोयाबीन and बारिश find nothing, nor do गेहूं, सूखा and वर्षा, which are names of lenses in the Hindi menu.
      `app/search.js` looks only in `names.hi.js`. Add the Hindi lens names, crops and all districts, and turn the "Nothing here matches" text into Hindi.
      Done 2026-12-23: `names_hi.json` (new builder and source, Wikidata labels, CC0) has Hindi names for 734 of 736 districts, 442 of 468 cities, 295
      rivers and 7,884 places; lens and crop words and the "nothing matches" text are Hindi too. Loaded only when someone types Hindi or uses the
      Hindi interface. Seen in Chrome: विदिशा gives the town, the district and the station.
      Retest 2026-12-23: old and variant names were missing (इलाहाबाद, होशंगाबाद, बनारस, इन्दौर, मुम्बई, हजीरा); added in `web/js/app/aliases.js`.
- [x] **Drought lens [C]** (scientist). It shows 1 dry year in 1976–2025 at Latur and Nanded, but 7 at Pune and Raigad. The CRU grid has Latur only 8% and 13% below
      normal in 2014 and 2015, while the 2015 Marathwada drought is well documented (https://eprints.iisc.ac.in/55334), with the region 47% short of
      rain by mid-August (https://indiaenvironmentportal.org.in/news-clippings/rains-elusive-marathwada-stares-at-grave-farm-crisis).
      Compare with IMD's gridded rainfall (check its licence); until then hide the lens or say this in its note. Also check whether
      IMD's 25% line is meant for the season and not the whole year.
      Done 2026-12-23: the lens is hidden (`HIDDEN` in `pipeline/build/lenses.py`; 46 lenses are left). Compared cell by cell with the India
      Meteorological Department's own 1° rainfall, CRU smooths the dry years away: Latur 1 against 9, Nanded 1 against 10, Beed 3 against 10, over all
      cells 3.6 against 10.6 on average. IMD's data would be right, but its page (https://www.imdpune.gov.in/cmpg/Griddata/Rainfall_1_NetCDF.html)
      gives no open licence, so it is not used. Owner: ask IMD for permission if the lens should come back.
      Retest 2026-12-23: a search for "drought" or सूखा and an old `#lens=drought` link now say why the lens is gone.
- [x] **Built lens file is older than the code [C].** The drought note about Goa is in `pipeline/build/lenses.py` but not in `web/data/lenses.json`, so it is not on the
      site either. A rebuild adds it, and also changes values in the four rainfall and temperature lenses: look at why. Make `check` fail on a stale file.
      Done 2026-12-23: `pipeline build` writes a hash of each builder's code to `pipeline/build/stamps.json`, and `check` fails with the command to
      run when a `web/data` file was made by older code. A rebuild changed only the drought note: the reported change in the four rainfall and
      temperature lenses did not reproduce.
- [x] **Faith and kind of heritage sites [C]** (historian). Ajanta is a Hindu "Temple", Badami is "Jain temple" (mostly Hindu caves), and 56 sites with "Jain" in
      their name count as Hindu. Sanchi, Karla, Bhaja and Kanheri are plain "Monument". Correct the best known by hand, and use the name as a hint.
      Done 2026-12-23: 170 sites have another kind now. `data/manual/heritage/corrections.csv` sets the best known by hand, each with its source
      (Ajanta, Sanchi, Karla, Bhaja and Kanheri are Buddhist; Badami, Ellora and five others are the new kind "Site of several faiths"), and a temple
      or monument with "Jain" or "Buddhist" in its name takes that kind.
      Retest 2026-12-23: the two Gommateshwara statues and Adinatha Basti are Jain now, Deekshabhoomi is Buddhist; Kumbhalgarh is dated 1458.
- [x] **Old card stays after a new search [C in the code]** (farmer, scientist, bank clerk, nurse). Picking a river or a power plant moves the map, but the last place's card
      stays open; with a city panel open, a station's card does not show. `onPick` in `main.js` should close what is open first.
      Done 2026-12-23: `onPick` closes the card or panel first. Seen in Chrome: Mumbai, then New Delhi station, the Betwa, the Taj Mahal and Kochi
      Refinery, each alone.
      Retest 2026-12-23: steel and power plants and rivers now open a card of their own from the search.
- [x] **Downloaded image of a category lens [C in the code]** (teacher). Main crop gets a blended colour bar, "≤ Rice … ≥ Other crops". Draw the named swatches (`app/share.js`).
      Done 2026-12-23: the image has a box of named swatches (seen for crops and languages).
      Retest 2026-12-23: the picture lacked the legend's patterns, ignored Clean map and named only the state of a district; all three fixed.
- [x] **Downloaded image names the wrong sources [C in the code]** (teacher). `CREDIT` in `app/share.js` is one fixed line, so rainfall does not credit CRU nor crops
      the Ministry of Agriculture. Take it from the lens's own source.
      Done 2026-12-23: each lens source has its own credit line, and a test fails when a lens has none.
- [x] **A failed download is silent [C in the code]** (both software engineers). `loadJSON(…, optional)` turns every error into `null` and the layer stays empty until a reload.
      Show "Could not load, retry"; treat only a 404 as missing.
      Done 2026-12-23: only a 404 counts as missing. Anything else shows "Could not load …" with Retry, and the layer appears when it works (seen with
      a blocked request).
      Retest 2026-12-23: the messages gave file names; they are in plain words now, also when the map itself cannot load, and weather has a Retry too
      (all in `web/dev/smoke.js`).
- [x] **Invisible sites react to the mouse [C in the code]** (senior engineer). Under a lens `heritage` draws nothing, but `hit()` still answers. Check capitals, mountains and transport too.
      Done 2026-12-23: `heritage`, peaks, harbours and wildlife have the flag `noLens` and are skipped under a lens. Capitals draw their stars under a
      lens, so they still answer.
- [x] **Second live lens can fail [C in the code]** (principal engineer). One lens asks for 468 cities and the limit is 500 calls a minute, so opening the other within
      a minute marks its cities as failed for 10 minutes. Wait and go on instead (`ext/live`).
      Done 2026-12-23: requests wait for the minute's allowance and then go on (unit test with a fake clock).
- [x] **Quiz:** it stays zoomed in after an answer, so the next place can be off screen (teacher, student). It also opens behind an open advisor on a
      phone, and stays up when a shared link is opened. Go back to all of India for each question.
      Done 2026-12-23: every question about a state or city starts from all of India (a district's from its state); the quiz closes an open advisor,
      and a link opened during it ends it. Seen in Chrome.
      Retest 2026-12-23: the river quiz outlined far-away rivers of the same name (another Kaveri near Gujarat); fixed (`bigRivers`).
- [x] **State filters** (master's student, minister, shop owner). In the Explorer "Bihar" finds nothing, only "BR" does. In Prosperity "Rajasthan" finds nothing, and "RJ" also finds
      Darjiling. Accept names, or offer a list.
      Done 2026-12-23: filters and table searches read a state by its code or its name, and the Explorer offers a list of states. "RJ" gives
      Rajasthan's 33 districts only. Seen in Chrome.
      Retest 2026-12-23: the table's own search takes the present names too (Prayagraj, Ballari, Gurugram, Bengaluru).
- [x] **Smaller faults:**
      Done 2026-12-23: all eight, below.
      - [x] Wiki markup in a station's name: "Godavari railway station ([[Rajamahendravaram]]) Rajahmundry)" [C].
            Done 2026-12-23: four station names cleaned in `pipeline/sources/transport.py`.
      - [x] West Jaintia Hills is 0% urban and East Jaintia Hills 12.4% [C]; Jowai town should be in the west.
            Done 2026-12-23: Jowai was in the right place, but the crosswalk shares out a split district's townspeople by built-up land and saw none
            there. A new district with no urban people but a GeoNames town of 15,000 or more in it now gets the town's people (`place_towns`): seven
            districts, among them Sipahijula, Unokoti and Kondagaon. West Jaintia Hills is 14.6% urban, East 0%. (10.4% since the people
            are counted from the sub-districts.)
      - [x] Density legend: the last two labels overlap at 1414 px.
            Done 2026-12-23: labels that would touch are left out (the ends always stay).
      - [x] Explorer's column chooser: Escape closes the whole advisor, and a click elsewhere does not close the chooser.
            Done 2026-12-23: both close only the chooser.
      - [x] In a peak's 3D view, Escape closes the card behind it first.
            Done 2026-12-23: Escape closes the 3D view and leaves the card open.
      - [x] The PIB link in Prosperity is dark blue on dark blue, and long source lines are cut off.
            Done 2026-12-23: links in the advisors are gold and long source lines wrap.
      - [x] Phones: an open site card covers the Map menu; "Population" overlaps "Literacy" in City View > Compare.
            Done 2026-12-23: the card steps aside while the Map menu or the lens picker is open; the column headings fit (both seen at 375 px).
      - [x] README: the Almanac does not list checksums; it says 46 sources, `sources.json` has 49; the package does not have "the source inside".
            Done 2026-12-23: the Almanac lists each file's SHA-256; the README says 50 sources (a test compares it with `sources.json`) and that the
            package holds the static files only.

**Make clearer**

- [x] **Year and ≈ beside the number** (minister, master's student). Compare shows "Tap water 40.7%" with no year; it is from 2010. The Explorer's rows and chart do not mark
      estimates or figures copied from a parent district.
      Done 2026-12-23: each figure in Compare and in the Explorer carries its year and ≈ where it is an estimate or taken from the parent district;
      hollow rings mark estimates in the scatter. `web/js/ext/advisors/core/provenance.js`, tests in `tests/js/panel_cases.mjs`.
      Retest 2026-12-23: "The census's own figures" stood under an estimated GSDP; the text now says which is which. The names of the 32 districts
      whose people are an estimate are in the README, the Almanac and the Explorer.
- [x] **District card first** (farmer, student, shop owner). A district opens under its state's name and figures. Give it its own heading, show the value of
      the lens that is on, and list what is there (sites, stations, dams). Add tap water, sanitation and two-wheelers.
      Done 2026-12-23: a click opens the district's own card (`openDistrictPanel` in `web/js/ui/statePanel.js`): its name, the state as a button, the
      value of the lens that is on, its figures and what is there. Seen in Chrome.
      Retest 2026-12-23: the number of people was apportioned in 445 districts, many of them never changed. It is now the census's count in 556
      districts and the sum of its sub-districts in 146; 32 are estimates (Noney is furthest off: 36,671 against a given 52,509). A card opened by a
      link to a city had no weather; fixed.
- [x] **State panel** (minister). Add poverty, water and sanitation. Use NITI Aayog's own state poverty figures instead of recomputing them from districts
      (reported as 15.31% against our ≈15.2% for Rajasthan: check).
      Done 2026-12-23: "Poverty and homes" with NITI Aayog's own state figures (Rajasthan 15.3%, tap water 40.6%, latrine 35.0%), each beside India's.
      New check `quality_state_poverty` compares them with the districts.
      Retest 2026-12-23: health figures were means of the districts (Kerala stunting 22.9%); they are the state's own from NFHS-5 now (23.4%).
- [x] **"On today's borders"** (minister). The districts are those of 2021; Rajasthan has 41 since December 2024, not our 33 (reported, check). Say "2021 borders".
      Done 2026-12-23: the texts say "borders of 2021". Rajasthan has had 41 districts since December 2024
      (https://www.newsonair.gov.in/rajasthan-govt-announces-to-dissolve-9-out-of-17-districts-created-by-previous-govt); the map keeps the 33 of
      2021, because no open outline of the new ones was found.
- [x] **Layers that need zooming in [C for roads and railways]** (student, shop owner). Roads, railways, iron ore and steel plants draw nothing at a wide zoom. Say "zoom in to see them".
      Done 2026-12-23: "Zoom in to see the roads and the railways", with a button that does it, also when a resource filter shows nothing
      (`web/js/ui/mapHints.js`).
- [ ] **Hindi still in English** (farmer): crop and language names, weather labels, lens notes and units, station cards. Wording: "प्रति 1,000 पुरुषों पर महिलाएं"; "माउस रखें"
      makes no sense on a phone; soybean is hidden inside "तिलहन".
      Done 2026-12-23: about 150 more texts (crops, languages, weather, units, lens notes, buttons) in `web/js/i18n/ui.hi.js`. The long lens
      descriptions and the Almanac stay in English.
      Retest 2026-12-23: district names, the Explorer, Compare, the reports, units, all lens descriptions and heritage facts are Hindi now. Still
      English: see Phase 16.
- [x] **Colours** (nurse, scientist, teacher). With simulated red-green colour blindness the air quality, religion, language and crop categories run together: add patterns
      or a safer palette. The temperature scale leaves the plains one orange. Dark means worse for floods but bright does for droughts, cyclones and
      earthquakes. Rice and wheat share colours on different scales.
      Done 2026-12-23: patterns on the hexes and in the legend of the lenses with categories, with a switch; darker means worse on every hazard lens;
      one hue for each crop; the temperature scale has nine colours over the range the plains use.
- [x] **Plain words** (nurse, bank clerk). Say what stunting is in one sentence, what an AQI number means for going outside (CPCB's own wording), and what
      the five numbers on a city banner are.
      Done 2026-12-23: stunting in one sentence, CPCB's own words for each AQI band (https://static.pib.gov.in/WriteReadData/userfiles/NAAQS.pdf) in
      the city card and the legend, and the five numbers of a banner in Help.
- [x] **"Forest" in Compare** (student). Kerala's 94.5% is tree cover seen by satellite, plantations probably included. Call it "tree cover".
      Done 2026-12-23: it is "Tree cover" everywhere, and the description says that plantations count.
- [x] **Search order and missing names** (historian, scientist, bank clerk, nurse). Not found: Golden Temple (Amritsar), Vijayanagara (Hampi), Devagiri, Cherrapunji, Sohra, Mahabaleshwar town,
      "NH 48". "omkareshwar" lists the power plant before the temple, and "elephant" the Elephanta Caves before the animal. Rank "waterfall" by distance from the map.
      Done 2026-12-23: all found now (Cherrapunji and Mahabaleshwar were below the 15,000 people of the town list; "NH 48" frames the road). The
      temple comes before the power plant, the animal before the caves, and "waterfall" lists the nearest to the middle of the map. Tests in
      `tests/js/search_box_cases.mjs`.
      Retest 2026-12-23: also found now: JNPT, Shravanabelagola, Brihadisvara, Lepakshi, Belur, Howrah Junction; "Mundra port" offers the town and its
      plants, because the harbour data has no such port.
- [x] **Heritage, said fairly** (historian). Say where a site is disputed or has rivals (Vaidyanath, Nageshvara). 13 of 15 circuits are Hindu; add Jain, Sufi and
      Christian ones; Haji Ali and Nizamuddin dargahs are missing [C]. The "twelve Jyotirlingas" story visits four. Explain the name Bharatvarsh in About.
      Done 2026-12-23: the cards of Vaidyanath, Parli Vaijnath, Nageshvara and Aundha Nagnath name the rival place. Three circuits are new: the Jain
      siddhakshetras, the shrines of the Chishti Sufis and the seven churches of Saint Thomas (members with no known place are listed as such). Both
      dargahs are on the map, the story visits all twelve, and the Almanac explains the name Bharatvarsh.
- [x] **Easier to read and tap:** bigger text for a projector, bigger buttons on phones, a close button that does not scroll away, a "whole India" button.
      Done 2026-12-23: "Bigger text" in the Explore menu, larger buttons on touch screens, a close button that stays in its corner, and "Whole of
      India" (also the H key).
      Retest 2026-12-23: Bigger text was hidden above 700 px and cut lens names, and the close button covered values on a phone; both fixed.
      Explanations open with a tap.
- [x] **Keyboard** (senior engineer). Focus is lost after picking a search result and after opening the two lenses; the map cannot be used without a mouse.
      Done 2026-12-23: a cross marks the middle of the map, arrows move it, the place under it is read out and Enter opens its card with the focus on
      it; the two-lens view takes the focus and gives it back.
      Retest 2026-12-23: the focus was lost when a card closed; it goes back to where it was, or to the map.

**Before promoting it widely** (principal, senior and research engineers)

- [ ] **Hosting:** a visit is about 108 requests and 1.26 MB, and nothing is cached between visits (`max-age=0`). Vercel's free plan has 1 million requests a month
      (https://vercel.com/docs/plans/hobby), so about 9,000 first visits. Check the plan, use versioned file names with long caching, set usage alerts.
      Open 2026-12-23: the package puts the code and data in a folder named by its content, cached for a year, so a second visit asks for little more
      than `index.html` (`pipeline/package.py`, `site_headers.py`). It takes effect at the next deploy, which is the owner's. Also the owner's: usage
      alerts, and the plan. Hobby gives the first 1 million CDN requests and 100 GB a month and is for personal, non-commercial use
      (https://vercel.com/docs/plans/hobby).
- [ ] **Open-Meteo:** the free limit is per IP address, so people behind one shared address use it up together, and there is also a monthly limit
      (300,000 calls, https://open-meteo.com/en/terms) that the README leaves out. One shared, cached fetch would solve both; check the terms first.
      Open 2026-12-23: the README now gives the 300,000 calls a month. A shared, cached fetch needs a server function, which this static site has none
      of: the owner's decision. The terms (https://open-meteo.com/en/terms) count by IP address and application, allow caching (CC BY 4.0), and warn
      that apps on Vercel may be limited sooner, because many share its addresses.
- [x] **CI and releases [C: no `.github`]:** run the tests and `check` on every push, tag releases, write down how to roll back. `package` should refuse to run when they fail.
      Done 2026-12-23: `.github/workflows/tests.yml` runs `check` and the tests on every push (both pass on a copy without `data/raw` and
      `data/interim`; it first runs on GitHub when this is pushed). `package` refuses when either fails. README "Releases and rolling back" has the
      steps for tags and rollbacks.
      Retest 2026-12-23: still not run on GitHub, because nothing has been pushed.
- [ ] **Browser tests:** nothing tests `main.js` (1,537 lines). Start with five smoke tests, then split the file.
      Done 2026-12-23: six smoke tests in `web/dev/smoke.js` (open `/dev/smoke.html`), run by `tests/test_browser.py` in headless Chrome on `web/`
      and on the packaged site. The map hints, the sprite warm-up, the keyboard cross and the place actions moved out of `main.js` into files of their
      own (1,751 → 1,630 lines); the tests caught one mistake in that move. More can follow the same way.
      Retest 2026-12-23: there are 12 smoke tests now, on the real clock (the old way of running them could fail by chance). Splitting `main.js` is
      not finished: it has 1,673 lines, more than after the first split.
- [x] **Speed:** a full redraw takes 120–175 ms while zooming (measured with other tabs busy, so repeat it).
      Done 2026-12-23: measured again in a tab in front, 2x screen, 90 wheel steps: a redraw takes 40 ms on average and 86 ms at most (120-175 ms not
      reproduced), the longest frame 169 ms. Nothing changed.
      Retest 2026-12-23: a tester saw 167-267 ms hitches while panning at `#at=1884,1727,1.75`. Not reproduced: the longest frame was 60-78 ms on a 2x
      screen and 138 ms with the processor slowed four times. The cause of what is left: when a pan runs past the prepared 160 px margin the whole
      view is drawn again (about 7,500 small terrain pictures). Moving the finished part over instead would need a second canvas of the full size,
      about 34 MB on a 2x screen, to save about 20 ms; running short of memory is a likely cause of the blank map, so it
      stays as it is.
- [ ] **Security headers and error reports:** none today.
      Open 2026-12-23: the headers are done: a content security policy, nosniff, a referrer and a permissions policy, sent by the preview server and
      written into the package's `vercel.json` (live at the next deploy). Error reports need a service that receives them, which would be a second
      outside party that sees visitors: the owner's decision. Help links to the GitHub issues page meanwhile.
- [x] **Reuse:** LGD and Census codes for districts, compare downloads with the recorded checksums, a worked example of adding a district lens, and a second look at
      the licences (`search.json` is not on the ODbL list; RBI's "without modification" against our shared-out GSDP).
      Done 2026-12-23: LGD codes (`lgd` in `counties.json` and the CSV, 734 of 736 districts; the other two are Gilgit-Baltistan and PoK), beside the
      Census 2011 codes; `fetch` says when a download differs from the checksum in `sources.json`; README "Adding a district lens"; `search.json` is
      on the ODbL list, and the licence file says that district and city GDP are our estimates and not RBI's. Whether RBI is content with that is for
      the owner to ask RBI.
      Retest 2026-12-23: the NFHS-5 state file (CC BY 4.0) and the sub-district directory (ODC-By 1.0) are credited in the README and
      `web/DATA-LICENCES.txt`. Older and still open: the volunteer's file for phase 2 of the NFHS-5 districts states no licence.

**New features asked for**, most asked first. None is decided.

- [x] **Download the table as CSV**, with year, source and an "estimate" column: master's student, research engineer, shop owner.
      Done 2026-12-23: in the Explorer, with the year and source in each heading and an estimate column.
      Retest 2026-12-23: the Explorer's level, columns and filters are in the link now, the name column stays in place, and a cue shows that there are
      more columns.
- [x] **"Near this place"** with distances (temples, waterfalls, parks, station, dam), and a link to a maps app: bank clerk, farmer.
      Done 2026-12-23: on every place card and city panel, with distances and a Google Maps link (`web/js/app/around.js`).
- [x] **One-page state or district brief** to print, with the year and source on each line; in Hindi as "मेरा ज़िला": minister, farmer.
      Done 2026-12-23: "One-page brief to print" on both cards, "मेरा ज़िला" in Hindi (`web/js/ui/brief.js`).
- [x] **Classroom pack:** big-text mode, a white printable map and a blank one, quiz sets for ports, steel plants, rivers and parks: teacher, student.
      Done 2026-12-23: bigger text; "Map to print" in Explore, white, with names, blank, or with rivers; quizzes on rivers, national parks, the 13
      major ports and the steel plants.
      Retest 2026-12-23: Kaveri was missing on the map to print; it is there now.
- [x] **"Cite this"** on a lens or number: master's student, minister.
      Done 2026-12-23: "Cite this view" in the share menu and "Cite these figures" on the cards copy the sources, years and link.
      Retest 2026-12-23: "Cite this view" left out the place on an open card and the Explorer's sources; both are in it now.
- [x] **Rank the districts of one state** by several measures: shop owner, minister.
      Done 2026-12-23: "Rank the districts of …" on the state and district cards opens the Explorer with only that state and five measures.
      Retest 2026-12-23: on a phone the ranking opened behind the card; fixed.
- [ ] **Climate and farming:** 1991–2020 averages and the change since 1961–1990, a soil lens, a 5–7 day rain forecast: scientist, teacher, farmer.
      Open 2026-12-23: done: lenses for the rainfall and temperature of 1991-2020 and their change since 1961-1990, from CRU TS 4.10
      (`annual_temperature.csv` is new), and "Rain, next 7 days" on city and district cards (Open-Meteo). Still open: the soil lens. ISRIC SoilGrids
      (files.isric.org, maps.isric.org) did not answer from this computer in several tries on 2026-12-23, and the copy on Zenodo is about 100 separate
      rasters; nothing was made up in its place.
- [x] **Share a picture** from the phone's own share menu ("Indore beats Bhopal"): bank clerk.
      Done 2026-12-23: "Send a picture" in the share menu, on devices whose browser can share files.
      Retest 2026-12-23: tried only with a desktop browser's emulated phone, never from a real phone's share menu.
- [x] **Period and dynasty** on heritage cards, and a children's animal page: historian, nurse.
      Done 2026-12-23: the cards show when a site was begun, its style and its founder or dynasty where Wikidata has them: 833 of 7,967 sites
      (`data/manual/heritage/built.csv`). "Find the animals" in Explore is a page for children on the 22 animals, from the GBIF sightings.
      Retest 2026-12-23: the year of Rani Rupamati's Mosque was dropped, because it contradicts the founder named and the sources disagree.

**Suggested order:** the wrong districts, the blank advisor lists, Hindi search and the drought lens; then the rest of "Wrong or broken"; then CI and hosting;
then CSV and "Near this place". The principal engineer's advice is to add no new layers until then.

**Done when:** every item under "Wrong or broken" is fixed or dropped here with the reason, the fixes are seen working in the browser, and all tests and `pipeline check` pass. (done 2026-12-23,
in commit `376cb5e` on the branch `phase-15`: 350 tests, 117 checks. 38 of the 44 items are ticked; the 6 open ones are not under "Wrong or broken".)

**Status 2026-12-23:** the retest by 13 simulated testers gave 7.0/10 on average (first round 6.5). Not deployed: the live site is still the version before this phase.

**Open, and what remains of each:**

- Hindi still in English: the advisors' longer notes (Phase 16).
- Browser tests: only the splitting of `main.js`.
- Climate and farming: only the soil lens.
- Hosting: the next deploy, usage alerts and a look at the plan. The owner's.
- Open-Meteo: whether to add a server function for one shared, cached fetch. The owner's decision.
- Security headers and error reports: the headers go live with the next deploy; whether to use an outside service for error reports is the owner's decision.

---

## Phase 16: After the retest by 13 simulated test users

Retest scores: average 7.0/10 (first round 6.5/10). The single scores were not passed on, so only the averages are here. The faults it found are noted
at their Phase 15 items ("Retest 2026-12-23"). Two faults had no item there: district populations (see "District card first") and a map that went blank;
it now paints itself again when Chrome drops its canvases (`web/js/render/recover.js`), and a broken `#at=` link no longer loses the map.

**Known limits**

- The drought lens is hidden. IMD's own rainfall would do, but needs its permission.
- The people of 32 districts are estimates (≈), named in the README and the Almanac.
- The blank map was reproduced only by stopping Chrome's graphics process. What the testers met may have had another cause.
- The panning hitch of 167-267 ms was not reproduced (Phase 15, "Speed").

**Release what is done** (each step is the owner's)

- [x] Bring `phase-15` into `main` and push it. The repository is public. Pushing deploys nothing. (done 2026-12-23)
- [x] See the tests pass on GitHub: this will be their first run there. (passed 2026-12-23, run 51221902500)
- [x] Deploy `dist/bharatvarsh/` (README, "To make a deploy package") and tag the version. The security headers and the year-long caching start with this deploy.
      (deployed and tagged `v15` 2026-12-23; the live site sends the CSP and HSTS headers, and files under `v/` are served with
      `max-age=31536000, immutable`. `vercel link` leaves a `.env.local` with an OIDC token in the package; a `.vercelignore`
      (`.env*`, `.vercel`) was added by hand so it is not uploaded, and `/.env.local` answers 404. `package` should write that file itself.)
- [ ] Look at the live site afterwards: India's boundary, the district populations, a second visit that loads from the cache.

**Still open**

- [x] Hindi, still in English: the explanations of the Explorer's columns and the notes under its table, the lists of member towns on city cards, the
      names of people and of power plants, mines and factories, source citations and publishers' names, the Commerce section on roads and railways,
      and the Almanac.
      Done 2026-12-23: `web/js/i18n/notes.hi.js` (notes and sources), `places.hi.js` (names) and `pedia.hi.js` (the Almanac's running text). A test
      (`tests/test_panels_js.py`) names any of these texts that changes in the data without its Hindi. Licence wording stays in English on
      purpose: it is the publisher's own.
- [ ] Hindi, still in English: the longer notes of the other advisors (energy, economy, people, prosperity, knowledge, land, culture).
- [ ] A Hindi reader's check of the new texts and of the small towns' names, which were transliterated by hand from the Census's English spelling.
- [ ] Split `web/js/main.js` further (1,673 lines).
- [ ] Noney's 2011 people: 36,671 here, 52,509 on Wikipedia without a source. Saitual and Khawzawl have no published count. Needs the District Census Handbook
      of Tamenglong or a state publication.
- [ ] Soil lens: ISRIC SoilGrids did not answer on 2026-12-23 (Phase 15, "Climate and farming"). Try again before looking for another source.
- [x] README says to run `vercel link` after each `package`. That is no longer needed: `package` keeps the link now. (done 2026-12-23; `package` also writes
      the `.vercelignore` that keeps `.env.local` out of a deploy)
- [ ] Try "Send a picture" and the cards on a real phone.

**Wishes**, not decided

- [x] Browse heritage by period (issue 18: "India through the ages")
- [ ] A list of stops for each circuit
- [ ] More nearby places on a card
- [ ] Mandi prices
- [ ] Anaemia lens
- [x] A list of missed answers after the quiz (done 2026-12-23, Phase 17)

**Done when:** the new version is live and looked at, and every item under "Still open" is done or dropped here with the reason.

---

## Phase 17: Twelve more simulated visitors

The testers' reports: `docs/feedback/2026-12-23-round-1-findings.md` and `docs/feedback/2026-12-23-four-rounds.md`.

Tested 2026-12-23 on the newest code in a cloud browser, not on the live site: 6.4/10 on average.

- [x] Compare: the figures stayed faded after a place was picked. Two cities now also compare age, degrees, work and airport.
- [x] Phones: the legend of a lens with categories covered two thirds of the screen. It is one row that scrolls; + shows the rest.
- [x] Search: Ganges, GDP, UNESCO, Siachen, beaches, regions, the Tropic of Cancer, "literacy rate Bihar"; Hindi कुपोषण and गया जिला. What the map has
      no data on (elections, crime, rents) is said, with the nearest thing (`web/js/app/topics.js`).
- [x] Hindi names on the map for the cities that had none (297 of 468).
- [x] Today's names of 26 districts, and Keralam (`pipeline/build/official_names.py`); the old names still find them.
- [x] Rivers: the full length beside the mapped one, and one search result instead of three pieces (`pipeline/build/river_lengths.py`).
- [x] Two waterfalls with a Russian and a Chinese name are left out.
- [x] Animals: no more "seen in 0 protected areas"; the parks known for an animal are named apart from the records (`web/js/ext/nature/homes.js`).
- [x] Energy: the country's installed capacity of 2026 beside the mapped sites of about 2019.
- [x] Screen reader: a change of lens and the steps of a story are read out. "Near this place" scrolls into sight.
- [x] Wishes: three trips in Guided stories, a quiz of the day, the missed answers after a quiz, an icon for the map to print.

**Second test, twelve fresh simulated visitors, 2026-12-23: 6.8/10.** Fixed since:

- [x] Hindi: all advisors, cards, City View, Compare and the print brief (`advisors.hi.js`, `cityview.hi.js`). Source names and many small temples, forts and
      lakes have no Hindi yet.
- [x] Compare takes two to four places, with CSV and sources. District cards show the state, India and the rank in the state.
- [x] Keyboard and screen reader: focus follows what opens and closes, skip links, a heading, and every pick is announced.
- [x] Facts: Vishnupad, Shipki La, Panchpatmali, the Tehri and Sardar Sarovar reservoirs, Vindhyachal and others (sources in `data/manual`).
- [x] Energy: installed capacity by state and fuel of August 2026 (CEA).
- [x] Cards for beaches, mountain ranges, regions, peoples, soils and 87 Ramsar wetlands; fuller river cards; district names on the map.
- [x] Quiz: easy level, peaks and passes. Print one state. Animal facts with IUCN status.
- [ ] 16 Ramsar wetlands and Khambatki Ghat have no sourced position. The rings of peoples and soils are placed roughly.

**Third test, twelve new simulated visitors, 2026-12-23: 6.8/10 again,** with other problems than before. Fixed since:

- [x] Search: both Hindi spellings of every district, 50 hill stations and small towns (Manali, McLeod Ganj), peoples, passes and islands; famous places
      first, Enter does not open a weak guess, and two places give the straight-line distance.
- [x] Facts: published lengths of mountain ranges, what 29 passes join, nine more rivers, Idukki Dam, the two areas of Wular and Chilika. A chariot in
      Bangladesh that was listed under Meghalaya is gone.
- [x] Compare: no rows lost when a state joins districts; languages and state income for cities; CEA power; a printed table.
- [x] State cards: sights, beaches, parks, rivers, wetlands, passes and peoples. District cards: crops, rain and rivers first.
- [x] Advisors: the coal column, CSV of the power tables, Explorer rows by keyboard, short CSV headers, no ranking of cities by a shared-out GSDP.
- [x] Brief: date, notes, neighbours, state and India figures. Map to print: smaller rivers of a state, always one page.
- [x] Animal and mines quizzes, quiz of one state's districts; animal dots open their park; Back closes what is open.
- [x] Bengaluru on the first view, names under all icons, spoken lens values, the pin clear of the card.
- [ ] No source found for the best months of each state, nor for the positions of Kufri, Mawlynnong, Guptkashi, Chopta and Yelagiri.
- [ ] A soil map (Phase 15, item 42), route planning, and Hindi names of many small rivers and monuments.

**Fourth test, twelve new simulated visitors, 2026-12-23: 7.3/10.** Fixed since (not yet tested by new visitors):

- [x] Telangana and Andhra Pradesh have the people of their borders since 2014 (3,50,03,674 and 4,95,77,103). Districts and shares stay on the map's
      outline, and the cards say so. The growth to 2026 is worded as a projection.
- [x] Energy: the site search knows states, so no power plant is lost from the list or its CSV; coal and gas totals from the CEA.
- [x] The tooltip shows the district's own figure, as its panel does. Density says it is by the map's area.
- [x] Search: Amer Fort, Kalka Shimla, hill stations, crops in Hindi, animals open their card, Char Dham lists its temples; 12 more peoples; tiger reserves.
- [x] Vizag's airport: the traffic of 2024-25 was at the old airport. Dam cards agree with their reservoirs.
- [x] Bigger text no longer pushes the menu off the screen, and reaches City View. The site's name is on the page.
- [x] Lists on the cards have "Show all"; map switches for mines, passes and Ramsar wetlands; the brief lists every neighbour and the district's mines.
- [x] Stories and map moves by keyboard; quiz answers name the mine or animal and show both places; short citations have the year of the data.
- [x] Smooth outlines on the map to print, from geoBoundaries' own borders (`pipeline/build/outlines.py`, `web/data/outlines.json`, 0.5 MB, loaded only for
      this page). Every district has its number at its true place, also the small ones that have no hex. Done 2026-12-23.
- [ ] District figures on Andhra Pradesh's and Telangana's borders of today: needs the census table of the mandals moved in 2014.
- [ ] The Census's own density of each district: no source found with all of them.

**Done when:** a new round of simulated visitors has tried it and what they find is fixed or written down here.

---

## Phase 18: Facts on every card

Asked for 2026-12-23: whatever one clicks on the map should say something about itself.

- [x] A "Facts" list on every card: rank on the map and in the state, comparisons, what stands on a river, the nearest city, the position. Worked
      out from the map's own files (`web/js/app/placeFacts.js`), so a gap in the data gives no fact.
- [x] A card for what had none: rivers, unnamed lakes, canals, metro lines, named forests, protected areas (a click inside) and the names of mountain
      ranges. The district is a button on the card.
- [x] "Did you know?": written facts in English and Hindi with their source, for 607 of the best known places (`data/manual/place_facts/facts.csv`).
- [x] Found on the live site 2026-12-23: a click on a peak opened its 3D view and never its facts, so the card opens now, with "See it in 3D" on
      it; and rivers drawn in pieces (Indus, Chenab, Brahmaputra) had lost their "Did you know?".
- [ ] Written facts for the places not so well known: about 7,800 heritage sites, 4,200 stations, 850 dams and 400 falls have only worked-out facts.
- [ ] Roads, railway lines and the names of seas have no card.
- [ ] A Hindi reader's check of the written facts.

**Done when:** a Hindi reader has looked at the written facts, and the open items are done or dropped here with the reason.

---

## Phase 19: Study material and India in 3D

Asked for 2026-12-23: look at the site as new and as long-time visitors, mend what they find, and make it cleaner, more interesting, 3D and
good to study with. Ten simulated visitors (Claude, not real people): eight before the work (6.0 to 7.5, average 6.9), two others after it
(7 and 7.5). Different people, so the two numbers are not a before and after. Report: `docs/feedback/2026-12-24-study-and-3d.md`.

- [x] **Study** (`web/js/ext/study`): eight chapters, each with a lesson of 6 or 7 steps on the map, memory cards, questions with reasons and
      notes to print, in English and Hindi. `tests/test_study_js.py` checks every lens, place, switch and source, and that both languages
      give the same figures. Names and arrows on the map: `web/js/ext/explore/stepMarks.js`.
- [x] **India in 3D** (`web/js/ext/india3d`): the relief of the country, five views, three cuts, and states or districts as columns.
- [x] A lens of the six physical divisions, worked out from height and place (`web/js/app/physio.js`); its edges are rough and it says so.
- [x] Quizzes: name the place, which is higher, which animal am I, practise my mistakes.
- [x] The search box finds the words of school books (drainage, bhabar, kharif, rain shadow …) and opens their chapter.
- [x] The faults the eight visitors found: wrong facts on cards, Hindi, search words, the tablet layout and others (see the report).
- [x] A panel on the left no longer hides the west of India: lessons, stories and quizzes frame the map in the room beside it.
- [ ] `web/data/names_hi.json` was changed by hand to match `pipeline/build/names_hi.py`, and its line in `pipeline/build/stamps.json` too,
      because the raw Wikidata files were not there. Run `uv run python -m pipeline build names_hi` where they are, and compare.
- [ ] A Hindi reader's check of the chapters and of the names of about 24 rivers and peaks that were written by ear.
- [ ] A geography teacher's check of the chapters. They were checked against Wikipedia and a few other pages, not against the NCERT books.
- [ ] India in 3D on a real phone, with two fingers: only tried in a cloud browser without a graphics card.
- [ ] More chapters: transport and trade; history and heritage; hazards. A soil map is still missing (no open data found).
- [ ] Nepal and Tibet are flat in the 3D model, because the heights cover India only.

**Done when:** the readers' checks and the phone test are done, and the open chapters are written or dropped here with the reason.

---

## Phase 20: Illustrated city maps

Asked for 2026-12-24, after a photo of a drawn wall map of Jodhpur: the same idea for our cities, Jodhpur first. The photographed map belongs to
its makers, so nothing is copied from it: streets are open data and every drawing is our own.

- [x] Sixteen cities: Jodhpur, Jaipur, Udaipur, Varanasi, Amritsar, Hyderabad, Madurai, Kochi, then Delhi, Agra, Mumbai, Kolkata, Lucknow,
      Mysuru, Jaisalmer, Puducherry (`web/js/ext/cityMap`, `#citymap=jodhpur`). Real streets, water, hills and walls (Overture Maps,
      OpenStreetMap); 206 places, 189 of them drawn, with 159 different drawings.
- [x] Facts in English and Hindi with a source for 192 of the places; ways in from the Explore menu, the search box and the city's card.
- [x] Save as a picture with the list of places.
- [ ] Facts for the 14 places without one (Gaitor, Isarlat, Namo Ghat, Ranisar and others): no page we could read says anything of them.
- [ ] A look by people who know the cities: which houses of Jodhpur are blue is a guess, and the landmarks are simplified.
- [ ] A Hindi reader's check of the facts and names.
- [ ] On a real phone: only tried in a cloud browser.
- [x] All the other cities (asked for 2026-12-25): 453 more, so every city of cities.json has a map. Their frame and up to twelve places are chosen by
      rule (`data/manual/city_maps/choose_places.py`: OpenStreetMap, Overture places, Wikidata, our heritage list); 31 general drawings, one for each
      kind of place; colours by region (`cityMap/regions.js`).
- [x] A fact in English and Hindi with its Wikipedia page for each of the 469 cities (`place_facts/facts.csv`, layer `cities`), shown beside the map and in
      the city's panel, with its figures; a searchable list of the cities by state.
- [x] The maps and facts checked and corrected (asked for 2026-12-25), against Wikipedia, Wikidata and OpenStreetMap. All 469 city facts read
      again, eight reworded or corrected. On the 453 maps chosen by rule: 217 wrong, closed or doubled places out, 154 known sights in (Marina Beach, Vidhana
      Soudha, Lingaraja Temple and others), 19 frames moved, names and kinds corrected, and a year told only where the article confirms it.
      The changes are in `data/manual/city_maps/corrections.json`; Hindi names for all but 11 places. How to use the maps: README.
- [x] A second check (asked for 2026-12-25), for what the first could not see: famous sights that Wikidata has in the wrong spot, and places without a
      Wikidata item. 47 known sights in (Vishnupad Temple in Gaya, Jamia Masjid and Hari Parbat in Srinagar, Barabati Fort, Cooch Behar Palace, Ibrahim
      Rauza and others); the forts of Alwar, Satara and Adoni and the Kakinada Port station moved to where they stand; seven places out that stand
      elsewhere; a wildlife sanctuary by Junagadh no longer drawn as a lake; the facts of Jhunjhunu, Hindaun, the Taj Mahal and Udaipur's City Palace reworded.
- [x] How to use the maps, as two short videos, on a computer and on a phone (`docs/videos/`, shown in the README).
- [ ] Places chosen by rule: a local's look at whether they are the best known ones (small towns have few).
- [ ] Drawings of their own for the famous buildings of the other cities, for example the Brihadeeswarar Temple and the Gol Gumbaz.

**Done when:** the checks by readers and on a phone are done, and the open drawings are made or dropped here with the reason.

---

## Phase 21: Easier to explore

Asked for 2026-12-25: go on, mend other things, and make the tour and the use of the site more comfortable, interesting and easy to understand.

- [x] **Show me around** (`explore/siteTour.js`): six steps that point at the controls, ask to try each, and notice when it was done. First on the
      welcome card, in Explore, in Help and in the search box. The map is given back as it was.
- [x] The welcome card is shorter: the tour, then eight short buttons, now with the city pictures.
- [x] **Guided stories** (`stories.js`, data in `storyData.js`): a first page with the whole way on the map, numbered stops to press, a wipe with the
      finger, "Play" (goes on by itself, stops when the map is touched), "Listen" (only voices of the device: `ui/voice.js`), a question at the end
      with the next story, and a mark on what was followed. The list is in three groups. Study has "Listen" and the wipe too.
- [x] On a phone a story never showed the card of its place, so the facts, and the 3D view that the K2 step told people to open, could not be
      reached. Now "More about this place" and "See it in 3D", a small India that shows where the stop is, and the colours of a lens.
- [x] The Explore menu ran off the foot of small screens; it scrolls now.
- [x] Two new stories: The road to freedom, and Carved out of rock. Checked against Wikipedia (pages named in `storyDataMore.js`).
- [ ] "Listen" with the voices of a real phone: only tried with a stand-in, because the cloud browser has none.
- [ ] A Hindi reader's check of the new texts.

**Done when:** both checks are done.

---

## Phase 22: Boat journeys down the rivers

Asked for 2026-12-25: click a river, it glows, a boat follows its path, and the cities it passes light up or show their card.

- [x] The river whose card is open glows, with light that runs downstream for a moment (`ext/waters/glow.js`). The great rivers can be clicked from
      farther out, by a finger less exactly, and also while the switch "Water bodies" is off.
- [x] "Sail this river" on the card, and "Sail down a river" in Explore (`explore/sail.js`, address `#sail=Ganga`): the boat, Play and Pause, Next
      and Back, twice as fast, a slider. It waits when the map is touched; with reduced motion it does not set out by itself.
- [x] The course (`ext/waters/course.js`): the pieces of a river joined where they are no more than 60 km apart, cut to the part in India. The Ganga
      goes on by the Hooghly to the sea. Stops: cities within 5 to 14 km by their size, and bigger towns where no city is near.
- [ ] A real phone, and a Hindi reader's check of the new texts.
- [ ] Facts for the towns on the way: only the cities have one.

**Done when:** the check on a phone and by a reader are done.

---

## Phase 23: Shown on other sites

Asked for 2026-12-25, after https://github.com/danisherrorOrg/Bharatvarsh/issues/7.

- [x] EarthCiv (https://earthciv.org), a world map that lists maps in the style of usaciv, may open Bharatvarsh inside its own page. The security
      headers of 2026-12-23 had stopped that. The sites that may do so are `MAY_EMBED` in `pipeline/site_headers.py`; all others are still refused.

## Issue 35: Pictures shaped for a phone

Asked for 2027-01-01, https://github.com/danisherrorOrg/Bharatvarsh/issues/35 (`web/js/ext/picture/`).

- [x] Share makes a picture in three shapes, shown before it is saved or sent: 1600×900, 1080×1080 and 1080×1920.
- [x] "My district" poster: its shape on the map of India, its three best ranks, a fact and a QR code to its page. It opens from a
      district's card, the compass menu and the search box. 249 districts have no written fact: theirs names their languages.
- [x] All of it in English and Hindi, the wide picture too, which was in English only.

---

## Issue 37: Battle cards and guessing games

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/37. In Explore, in the quiz's menu and in the search box; address `#game=menu, cards, topic, number, trip`.
The menu and the panel are in `explore/games.js`, each game in a file of its own, the rules in `gamesModel.js`.

- [x] Battle cards: ten cards each of states, the 60 biggest cities or districts, six measures; the computer sees only its own card. A place without all six has no card.
- [x] Guess the topic: eight maps without a legend, four answers each; two maps that look alike never stand side by side. Religion, caste and tribe are left out.
- [x] Guess the number: eight figures of states, cities and peaks on a slider, 100 points each.
- [x] Shortest round trip: eight cities, straight lines over the round earth, compared with the best of all 2,520 orders.
- [ ] A Hindi reader's check of the new texts.

---

## Issue 33: My India, the places you have been

- [x] "I have been here" on the card of every place, city, district and state, and in the City View (`web/js/ext/myIndia`).
- [x] The page My India in Explore (`#mine=1`): the states in colour, counts of states and cities, and sets: capitals, Char Dham, the twelve
      Jyotirlingas, World Heritage Sites, tiger reserves (the 35 of 58 on the map) and hill stations. One mark counts wherever it belongs:
      Amber Fort for Rajasthan and for the Hill Forts of Rajasthan.
- [x] A picture to save or share, drawn in the browser on the official borders. The marks stay in the browser (`localStorage`).

---

## Issue 31: A mystery district every day

- [x] One hidden district a day, the same for everyone until midnight in India; none comes twice in about 590 days (`explore/mystery.js`, rules and clues in
      `mysteryModel.js`, address `#mystery=today`). In Explore, in the quiz's menu beside "Today's ten" and in the search box.
- [x] Six guesses, typed or pressed on the map. A miss is coloured by its distance and shows km, an arrow and "closer", and opens a clue: where it lies, its
      land, its people, what is there, and last its state and first letter.
- [x] At the end its card opens (on a phone by a button), and the squares can be shared without giving the answer away. The day counts for the quiz's days in a
      row; a district that was not found is among the mistakes to practise.
- [ ] A Hindi reader's check of the new texts.

---

## Issue 30: From Gondwana to the Himalaya

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/30, after the Ancient Earth globe.

- [x] A plate model that allows reuse: Merdith et al. 2021 of the EarthByte Group. https://www.earthbyte.org/?p=10100 puts the group's data under CC BY 3.0 and
      lists this model among it. It is the version in the palaeomagnetic frame, so its latitudes are those that old rocks recorded.
- [x] A globe to turn and nine steps from 30 crore years ago to today, in English and Hindi, ending on our 3D Himalaya (`web/js/ext/gondwana/`, `#drift=66`).
      It is in the list of Study, in the lessons on coal, the Himalaya and the plateau, in Explore and in the search box.
- [x] The page says that the positions are estimates and the coastlines today's. India is the official outline, and `check` fails if a boundary point is missing.
- [ ] A Hindi reader's and a geologist's or teacher's check of the texts.

---

## Issue 27: True size, a state laid over another place

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/27, after https://thetruesize.com/.

- [x] Pick up a state (or India) and lay it over another state or one of 173 countries: drag it, turn it, swap the two (`web/js/ext/trueSize/`, `#size=RJ-DEU`).
      A sentence says how they compare, and buttons offer the places closest in size. In Explore, in the search box and as a button in Compare.
- [x] Every outline is equal-area around its own middle (`true_size.json`). India and the states are the official outline, the countries Natural Earth's
      India-view file, and `check` fails if one of them holds land of India.
- [x] A square picture to save or send, in English and Hindi.
- [ ] A Hindi reader's check of the new texts and the names of the countries.

---

## Issue 23: What stands out about a district

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/23, after Samvev, a map of Scandinavia.

- [x] One sentence on every district's card: the figure in which it is farthest from the others, beside India's and with its place among the
      districts (`web/js/app/standoutModel.js`). Worked out in the browser from files that were there already.
- [x] "Districts like this one": up to four, the closest in land, climate, crops, people, work and homes together, with what both share, and a
      button that compares them. At most two are from one state, and parts of one 2011 district do not count, because they share its figures.
- [x] "Surprise me" in Explore, in the search box and on the card: another district each time.

Religion and caste are left out of all three on purpose. A figure that is only the parent district's is never said to stand out.

## Issue 16: Pick your state, see its rank on everything

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/16, after EarthCiv's World Rankings.

- [x] "My state's ranks" in Explore, in the search box and on every state's card: one table with the state's rank, its figure, and the highest,
      the average and the lowest state for each of 61 measures (`web/js/ext/explore/myState.js`). Worked out in the browser from files that were there already.
- [x] A press on a measure shows all the states in order, with the state marked.
- [x] The state is chosen once, kept in the browser, and marked in the other rankings: the advisors' tables and bars, and the reports of the
      top bar, which show it below the first eight when it is not among them (`web/js/app/myState.js`). A link to another state's table does not change the choice.

The average counts every state once, so it is not India's figure; the page says so. The mapped power plants are left out (only the big ones are
mapped), and the installed capacity is used instead. Religion and caste are in the table, but not in the sentence above it.

## Issue 17: Newer figures than 2011

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/17. Every figure keeps its year beside it.

- [x] Terms of NFHS-6 (2023–24): IIPS's copyright policy (https://www.iipsdata.ac.in/Copyright-Policy) allows free, accurate reproduction with credit. The
      stricter notice on the survey's data request form is for its unit-level records, which are not used. See `web/DATA-LICENCES.txt`.
- [x] The volunteer's district file checked against the official figures: `data/manual/README.md`, `nfhs6_2024`.
- [x] Stunting and births in hospital are NFHS-6's now, for districts, states and India, with two new lenses for the change since 2019–21
      (`pipeline/build/survey6.py`, `web/data/nfhs6.json`, `web/js/survey6.js`). Manipur was not surveyed and is empty.
- [ ] Clean cooking fuel and improved sanitation stay at NFHS-5: the NFHS-6 fact sheets do not print them. Look again when the full report is out.
- [x] Puducherry district, missing in the first volunteer's file, is from a second one's (`data/manual/README.md`, `nfhs6_2024/puducherry.csv`), for stunting,
      births, age, schooling, internet and insurance. Its share of fully vaccinated children is not in that table and stays empty.
- [x] Delhi (six districts), Mahoba and Mahrajganj: their NFHS-5 sheets carry a neighbour's name, and the newer sheets are right (the evidence is at the top of
      `pipeline/sources/nfhs5.py`). Stunting, births, clean fuel, sanitation and anaemia of NFHS-5 are under the right names now.
- [x] 2025 population by district and hex from GHS-POP, read from its copy on AWS (https://registry.opendata.aws/ghs-pop/), because the JRC's own server was
      unavailable. A modelled estimate: most states are within 8% of the official projection, but Keralam is 27% above it, and small districts can be far off.
- [x] Work figures by state from PLFS 2025 (`pipeline/build/newer.py`, `web/data/newer.json`, `web/js/newer.js`).

---

## Issue 25: More lenses

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/25. 22 lenses, 20 of them in a file of their own (`pipeline/build/more_lenses.py`, `web/data/more_lenses.json`,
`web/js/moreLenses.js`). How the tables were read and checked: `data/manual/README.md`, `state_lenses`.

- [x] Women with 10 or more years of school, full vaccination and health insurance (NFHS-6, 2023–24), anaemia in women (NFHS-5: the new sheets print none).
- [x] Infant deaths (2024) and life expectancy (2019–23), by state. The life table of 2020–24 is out (RBI Handbook 2025-26, table 7): put it in when its address is known.
- [x] Household size, one-room homes, rented homes, internet at home (Census 2011), and women who have used the internet (NFHS-6).
- [x] Income per person, and irrigated farmland and groundwater used up (the water stress of the issue), by state.
- [x] People under 15 and over 60, by district (NFHS-6).
- [x] Women in paid work, by state (NFHS-6).
- [x] Unemployment and the labour force survey's own rate of women at work (PLFS 2025): done with issue 17, in `web/data/newer.json`.
- [x] Night lights (2024), by district: VIIRS pictures in the public domain, averaged by a project on GitHub. They follow how densely people live (rank correlation 0.81 over 556 districts).
- [x] Landslides: the rank of 147 hill districts in ISRO's Landslide Atlas of India, in `landslides.json` (no commercial use). NASA's catalog is no longer on data.nasa.gov.
- [x] Graduates, by state (PLFS 2025, table 8), in `newer.json`. Not by district: the Census's table C-08 is on censusindia.gov.in, which drops connections from the
      cloud, and the one copy found elsewhere counts 7% too many literate people (Bihar 23%).
- [x] Tourism: visits by Indian and by foreign tourists in 2024, by state (RBI Handbook 2025-26, from the Ministry of Tourism).
- [x] Age pyramid of India, every state and every district (`#ages=IN`, `web/js/ext/explore/pyramid.js`, `ages.json`), Census 2011, table C-14.

---

## Issue 15: India in the world

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/15, after EarthCiv's page on India.

- [x] `india_world.json`: ten measures of every country from the World Bank's API (`pipeline/sources/world_bank.py`, `pipeline/build/india_world.py`).
      `uv run python -m pipeline fetch world_bank --force`, then `process` and `build india_world`, brings newer figures.
- [x] "India in the world" (`web/js/ext/explore/indiaWorld.js`, `#world=all`): India's rank, its figure, its share of the world, and the highest, the
      average and the lowest country. A press on a measure lists every country in order. English and Hindi.
- [x] It opens from Explore, the search box, the national reports of the top bar (India has no other card) and three lessons of Study.

All countries are compared in the same year. A newer one waits until at least 90% as many countries have a figure as in the years before, and for totals until the ten highest do:
in December 2026 the exports of 2025 still lacked the United States and Japan, which would have put India 8th instead of 11th.

---

## Issue 26: Follow a raindrop to the sea

https://github.com/danisherrorOrg/Bharatvarsh/issues/26

- [x] `raindrop.json` (`pipeline/build/raindrop.py`): the way of water over the ground in squares of 2 km, and which river runs into which. Our own heights
      and rivers; nothing of River Runner's data.
- [x] "Follow a raindrop" in Explore, "Drop rain here" on the card of a place, address `#rain=x,y` (`web/js/ext/raindrop/`): the drop, then the boat of
      `explore/sail.js`. Honest endings: lakes without an outflow, the Rann, dry ground, the border. The last six ways stay on the map in the colour of their sea.
- [ ] A real phone, and a Hindi reader's check of the new texts.

---

## Issue 42: Two measures in one map

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/42, after https://kankan.seolcoding.com/, a map of South Korea.

- [x] Any two lenses of numbers, each cut into a low, a middle and a high third of the districts, in nine colours (`web/js/ext/explore/two.js`,
      `#two=literacy,sex_ratio`). The legend is a square with the number of districts in each colour; its corners are said in words.
- [x] Press a colour: only its districts stay on the map, with their names. The pointer gives both figures.
- [x] The nine colours stay apart for the three kinds of colour blindness (measured in `tests/test_two_js.py`), and each has a pattern of its own.

Lenses of categories (religion, language, main crop) and the live weather cannot be cut into thirds, so they are not offered.

---

## Issue 21: People since 1901

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/21, after India Civ (https://0xanto.github.io/india-civ/).

- [x] Source: the Census's table A-2. censusindia.gov.in drops connections from the cloud, so it is read from the copy in
      https://github.com/0xanto/india-civ (MIT) and checked against our own Census tables and Wikipedia's (`data/manual/README.md`).
- [x] People per km² of every district in twelve censuses, with a slider and a play button, and the count of India, a state or a district (`#people=1951,RJ`).
- [x] Districts that were split: the Census worked the older counts out on the borders of 2011. A district made since 2011 shows its former district's figures and says so.
- [x] Districts without a count of their own (48 in the early censuses, Assam's in 1981) have a marked estimate; those without any (Arunachal Pradesh before 1961) stay grey.
- [x] The same bars on the cards of states and districts.
- [ ] A Hindi reader's check.

---

## Issue 32: Things that move

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/32, after the map of Poland (https://softonsofa.com/pol-civ/).

- [x] The timetable checked: https://github.com/datameet/railways is CC0 by its README, of August 2016, with 5,208 trains. It has no days of the week.
- [x] A menu "Things that move" in Explore (`web/js/ext/moving/`, `#moving=1`): the trains, the cyclones (issue 20), the boats and the raindrop.
- [x] Trains through a day (`trains.json`, `#trains=08:30`, `#trains=12301`): 4,883 trains by the clock with play, pause and three speeds, by kind, each with
      its way and its stations. The page says that it is the timetable of 2016 and not where the trains are.
- [x] The people of India since 1901 (issue 21), by a line in `THINGS` of `ext/moving/index.js`.
- [x] Looked for a newer timetable. The newest of the Ministry of Railways on data.gov.in (https://www.data.gov.in/catalog/indian-railways-train-time-table) is of
      1 November 2017 and holds only trains that can be reserved, so no passenger or local trains. One year newer but with fewer trains: not used.
- [ ] A Hindi reader's check.

---

## Issue 39: Great lives as journeys

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/39, after the Jiangshan Atlas (https://www.chinamap.app/). In Explore, in Guided
stories and in the search box; addresses `#story=lives` and `#story=life-gandhi.3`. The texts are in `explore/livesEarly.js`, `livesRebels.js` and
`livesModern.js`, their shape in `livesData.js`, the slider and the traveller in `lives.js`; `stories.js` plays them.

- [x] Nineteen lives in 138 stops, English and Hindi: the ten of the issue, and Akbar, Shivaji, Savitribai Phule, Tagore, Birsa Munda, Naidu, Ramanujan, Bhagat Singh and Kalam.
- [x] A date and a source on every stop (pages of the English Wikipedia, read for it on 2027-01-01). Uncertain dates say "about", and a note says why.
- [x] A slider through the years; a traveller walks from stop to stop, and goes by boat to what lies beyond the map.
- [ ] A Hindi reader's check of the new texts, and a historian's look at the disputed dates.

---

## Issue 22: Places doing better than expected

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/22, after the "Strengths" of https://0xanto.github.io/india-civ/.

- [x] An advisor of its own, "Better than expected" (`#advisor=beyond&expected=fuel`): four lists (literacy, births in a health facility, stunting, clean
      cooking fuel), each in one plain sentence with its method and limits beside it, and its districts outlined on a map in five colours.
- [x] What to expect: a straight line in two conditions, homes with a television (2010) and people in towns (2011), `core/beyondModel.js`. Not the poverty
      index, which is partly made of births, children's growth and cooking fuel. Only districts with a figure of their own are compared.
- [ ] A Hindi reader's check of the new texts.

Literacy is of men and women together: the built data has no literacy of women by district.

---

## Issue 34: Where would suit you?

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/34, after https://spainciv.djinnfoundry.com/, https://soneifos.github.io/tunisiaciv/ and https://fixedoxygen.github.io/CHINACIV/.

- [x] Fifteen things to choose, each from "not at all" to "a lot" (`web/js/ext/explore/suit.js`, `#suit=summer3,rain-2`); rain, winters and crowds can be
      asked for either way. The map is coloured by the match, and the ten best districts are listed and numbered on it.
- [x] A missing figure is left out, never counted as zero; each district says how many of the figures it has. Under two thirds of the weight: grey, not ranked.
- [x] The page says what is not covered (rents, jobs, safety, air, schools) and that it is not advice. Religion, caste and language are left out on purpose.
- [ ] A Hindi reader's check of the new texts.

---

## Issue 40: Your city in 2050

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/40, after EU Civ (https://kalfasyan.github.io/eu-civ/).

- [x] Source, licence and size checked. NASA's NEX-GDDP-CMIP6 is CC0 (https://registry.opendata.aws/nex-gddp-cmip6), but daily and huge. The World Bank's
      twenty-year means of the same models are CC BY 4.0 (https://datacatalog.worldbank.org/search/dataset/0042297): 0.6 GB read once, 0.9 MB kept.
- [x] Hot days, warm nights, mean temperature and rain of 468 cities and 736 districts in 1995–2014, now and around 2050, for two ways emissions may go
      (`#future=hot,rise,2050`). The range of the models stands under every figure.
- [x] The city that has such a climate today, also by the coolest and the warmest models. The page says so when no city fits, when the place stays most like
      itself, and when the models' rain is too far from the measured rain to say (12 cities, such as Srinagar and Shillong).
- [x] Three steps in time, not every year: the yearly files mix the climate with one year's weather, and how the smoothed ones were made is not written down.
- [ ] A Hindi reader's check of the new texts.

---

## Issue 20: Cyclones year by year

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/20, after the map of Bangladesh (https://softonsofa.com/bgd-civ/).

- [x] The 148 cyclones of the Bay of Bengal and the Arabian Sea, 1990–2025, move year after year with a slider and three speeds
      (`web/js/ext/explore/cyclones.js`, `cyclones.json`, `#cyclones=1999`). It starts in 1990, where IMD's winds are complete, as in the Cyclones lens.
- [x] 86 named storms and five known by another name; 24 have a note with its source. Each can be followed by itself.
- [x] A step on cyclones in the climate chapter of Study, with a button that plays the one of Odisha 1999.
- [x] Power plants by year were checked and left out: WRI's database has an opening year for 496 of its 1,589 Indian plants, for 4 of 851
      solar and none of 108 wind plants, so the wind and the sun would seem never to have come.

---

## Issue 29: Hear the languages

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/29, after Radio Garden (https://en.wikipedia.org/wiki/Radio_Garden).

- [x] Which languages have free recordings: 22 have some on Lingua Libre, 12 of them hello or water; each has its licence and speaker
      (`data/manual/language_words/words.csv`). Most languages of the north-east, Kashmiri and Dogri have none, and the page says so.
- [x] Press a place with the Main language lens on and hear hello, water and the state's name, written in its own script (`web/js/ext/languages/`).
- [x] One word in every language in turn, with the word written over the map.
- [x] The sounds play straight from Wikimedia Commons, the owner's choice of 2027-01-01: Commons refuses to send them to a cloud machine, even one
      that names itself and its page, so no copy is kept on the site.
- [ ] Keep copies on the site instead, as the issue asked: download the files named in voices.json on an ordinary computer.
- [ ] Gujarati, Punjabi, Assamese, Nepali and Konkani lack hello and water: look again when somebody has recorded them.
- [ ] A speaker's check of the words and their Latin spelling, language by language.

---

## Issue 18: India's history, era by era

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/18.

- [x] The outlines: historical-basemaps is GPL-3.0 (https://github.com/aourednik/historical-basemaps), so 57 outlines of realms were drawn by hand
      (`data/manual/eras/eras.json`). Soft edges and broken lines show that they are approximate, each says how well it is known, and the official boundary stays.
- [x] A strip of sixteen eras along the foot of the map, each with its realms, capitals, a text in both languages and its sources (`#era=mauryas`).
- [x] The heritage sites of each era light up and are listed: the dates come from Wikidata, and those of note without one were named by hand.
- [ ] A historian's check of the outlines and the texts (checked against Wikipedia only).
- [x] Cricket grounds as places with cards: 30 of the 31 in use (`web/js/ext/cricket/`, switch off at first). The new ground at Kotambi, Vadodara, waits for a
      published position.

---

## Issue 19: Small touches

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/19, after EarthCiv (https://earthciv.org).

- [x] Arrows on the city plates for the growth of 2001–11, two from a quarter upwards, with the years in the tip and on the card (`web/js/ext/growth/`).
      They are on 430 of the 468 cities. The others would tell of new borders and not of growth: Kerala's urban agglomerations, which were drawn
      anew for 2011, and cities that more than doubled. Four have no count of 2001 that fits. The counts are from City Population (CC BY 3.0); the
      Census's own table (A-04) could not be downloaded.
- [x] The year of every figure in the top bar.
- [x] "Place of the day" on the welcome card and in Explore: a city, a peak or a monument with its fact, the same for everyone until midnight in India.

---

## Issue 36: How far is the nearest station, airport, port or hospital?

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/36, after https://jspinoza.github.io/mapa-servicios-chile/.

- [x] Lenses and a section on each district's card: the nearest hospital, railway station, airport and seaport in a straight line (`pipeline/build/nearest.py`,
      `nearest.json`, `web/js/nearest.js`, `#lens=near_airport`). Also in the printed brief, the Explorer and "Two measures".
- [x] The stations on the map are only those with a Wikipedia article (4,256); the distance counts all 9,432 that Wikidata knows. The airports are the
      124 with passenger flights at the end of 2026, not only the 85 busiest. Ports that are planned or still being built are left out, each with its page.
- [x] Hospitals: 42,823 positions of OpenStreetMap (ODbL) and eight on the islands from official lists, from https://data.humdata.org/dataset/hotosm_ind_health_facilities, without animal,
      eye, dental, skin and AYUSH hospitals and without the smaller health centres (`data/manual/services/make_hospitals.py`). Of 1,185 hospitals
      in Wikidata, 92% have one within 5 km. The list is thin in Arunachal Pradesh, Bihar, Tripura and Ladakh, and the lens says so. The government's own
      directory (https://www.data.gov.in/catalog/hospital-directory-national-health-portal) has positions too, but its file server refuses a
      download from the cloud (403): with it, downloaded by hand, the gaps could be closed.
- [ ] A Hindi reader's check of the new texts.

---

## Issue 43: Small improvements seen on other maps

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/43, which names the map each idea is from.

- [x] A title from a place's work: about 80 written by hand, each read on the Wikipedia page that the card links (`web/js/app/placeTitles.js`), the rest from the
      district's crops and workers, with the figure beside it. 108 districts of mixed work and the cities without a clear trade have none.
- [x] Each district, city and state shows its own best rank (`placeBest.js`, `honours.js`). Nothing on religion or caste.
- [x] The legend marks India's figure and names the three highest and lowest places. Where India has no published figure here it is an average (≈) and says
      of what; lenses for which an average says nothing (counts of cyclones, groundwater) have none.
- [x] Any lens as a table with a CSV (`web/js/ext/explore/lensTable.js`, `#lens=literacy&list=1`).
- [x] The Explorer says how strong the link is (rank correlation) and that it does not prove a cause, and has eight ready-made questions (`core/relation.js`, `core/questions.js`).
- [x] The Almanac says what each source covers and whether a newer edition is due (`web/js/app/sourceStatus.js`, checked on 1 January 2027: look at it again
      when a source changes), and has a page of hard words (`glossary.js`).
- [x] "Leave it running" for a classroom or an exhibition (`kiosk.js`, `#running=1`).
- [ ] The cargo of the major ports in 2025–26 is out: put it in place of 2024–25.
- [ ] A Hindi reader's check of the new texts.

---

## Issue 38: A plain page for every place

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/38, after the atlas pages beside the map of Poland (https://softonsofa.com/pol-civ/atlas/).

- [x] A page for each of 36 states and union territories, 734 districts and 468 cities, and a list of them all, in English and Hindi (`pipeline/pages/`).
      Each figure has its year and a numbered link to its source, and where there is one the state's and India's figure and the rank.
- [x] Two small maps on each, drawn from `outlines.json`, so with India's official boundary. No script and one shared map file: about 7 KB to load, and 9 KB once for India.
- [x] Made when the site is packaged, from web/data as it then is: they are not in the repository, and a corrected figure is corrected there too.
- [x] Links both ways: from a page to the place on the big map, and from each card, the help and the first links of the map to the pages. `sitemap.xml` for search engines.
- [ ] Tell Google Search Console and Bing of the sitemap: needs the owner's account.
- [ ] A Hindi reader's check, above all of the names of 65 small languages written here by sound (`pipeline/pages/words.py`).

---

## Issue 41: On the home screen, and without internet

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/41, after https://edmorais.github.io/Portugaciv/ and https://kangwang176.github.io/chinaciv/chinaciv-offline.html.

- [x] A web app manifest with icons, and "Use without internet" in Explore (`#offline=1`): install the site, keep a copy, remove it. The installed app makes
      its copy by itself. Nobody else downloads anything for it (`web/js/ext/explore/offline.js`).
- [x] The copy holds the whole map with every lens, Study, stories and games: about 8 MB to download and 32 MB on the device, which the panel says.
      City maps (24 MB in all), peaks in 3D and the plain pages are kept once opened. Weather and the sounds of the languages need internet.
- [x] A new version shows at once, since `index.html` always comes from the network when there is one, and then replaces the copy, fetching only the files that
      changed. A page left open is told of it. A download that breaks off leaves the older copy whole.
- [x] `web/dev/offline.js` keeps the package, cuts the server off and opens it again, in every test run.
- [ ] Try it on a real iPhone and a real Android phone: so far only in Chromium. An app on an iPhone's home screen has to be opened once with internet.
- [ ] A Hindi reader's check of the new texts.

---

## Issue 28: Cities growing since 1975

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/28, after Google Earth's Timelapse.

- [x] Source and licence checked. The European Commission's own server was down; its public bucket on Amazon has the same files under CC BY 4.0
      (https://registry.opendata.aws/ghs-built-s/). Only India's pieces are read: 2.8 MB kept of 30 GB.
- [x] All India on the map, from 1975 to 2020 in steps of five years, with a play button (`#growing=india,1990`).
- [x] Each of the 468 cities as a picture, coloured by when each spot was built over, with a button on the city's card (`#growing=07-500100000`).
- [x] The page says which years satellites saw and which were worked out from them. The years after 2020 are projections and left out.
- [x] The list of large cities that spread most starts from 1990: the coarse pictures of 1975 miss small places, and made Nashik grow 14 times.
- [ ] A Hindi reader's check of the new texts.

---

## Checks across the issues

- [x] The Explore menu had grown to 33 entries in one list. It has six headings now: three columns on a wide screen, folded on a phone. The cyclones, the boat and
      the raindrop stand only under "Things that move". A new part goes into `COLUMNS` in `web/js/ext/explore/index.js`; a browser test fails if it is in no menu.
- [x] The table of a lens and the Explorer's table both used `table=` in the address, so a link to one of them could be lost. The lens's is `list=1` now, and
      `app.hash.register` refuses a key that is taken.
- [x] Back closed the card of a peak with its 3D view, when the view was opened while the map was still flying there. The card now has its own
      entry first (`web/js/app/api.js`), with a test in `web/dev/smoke.js`. The same race made an older browser test fail at random.

---

## Milestones at a glance

1. **Map only** (Phases 1–3): terrain, states, districts and rivers for India. *Estimate: 2–4 days.*
2. **Living map** (Phases 4 and 6): cities with yields, power plants, roads, rail, ports, airports, wonders. *About 1–2 weeks.*
3. **Full app** (Phases 5, 7 and 8): lenses, advisors, City View, art, tests. *About 2–3 more weeks.*
4. **Release** (Phase 9).
5. **Better, not bigger** (Phases 10–16): easier to use, water, nature and heritage, and two rounds of feedback. Phase 15 is done but not live yet.

## Known risks

- **Data is old:** Census 2011 is the newest. Swap in Census 2027 results when they are published; the source
  modules make that a one-file change per source.
- **District boundaries changed** between 2011 and today (Phase 4.3).
- **Indian government portals** (censusindia.gov.in, mospi.gov.in, rbi.org.in, data.gov.in) often serve Excel or
  PDF files, change their URLs, or need an API key. Download them once by hand into `data/raw/manual/`, record the
  sha256 in the manifest, and let `fetch()` use the cached copy. This keeps builds repeatable.
- **Land cover** is the biggest download (Phase 3). Do it once, offline.
- **Boundary compliance** (Phase 0). Never ship a build that fails the boundary check.

---

## Issue 24: Pick your class

Asked for in https://github.com/danisherrorOrg/Bharatvarsh/issues/24, after the map of South Korea at https://kankan.seolcoding.com/.

- [x] The geography chapters of the NCERT books of Classes 6 to 12 for 2026–27. ncert.nic.in could not be opened from the cloud, so each list was compared on
      two or more other pages on 2 January 2027: the board's syllabus (https://cbseacademic.nic.in), NCERT's audio books (https://ciet.ncert.gov.in), the Delhi
      government's syllabus (https://edustud.nic.in) and school sites. All of them are in `web/js/ext/study/classes.js` and on the page. The second parts of
      Classes 7, 8 and 9 stand on school sites alone.
- [x] Each chapter with the lessons, lenses, layers and other parts of this map that go with it, and quizzes for the class (`#study=class9`). Where the map has
      nothing, as for most of world geography, the page says so. Only titles are NCERT's; no text is copied.
- [x] Hands-free for a classroom screen: the lenses of the class one after another (`#running=class9`).
- [ ] A geography teacher's look at the matching. The page says that there has been none.
- [ ] April 2027: read the lists again. New books of Classes 10 and 11 are due for 2027–28 (https://www.learnify.bh/blog/new-ncert-textbooks-class-1-to-12).
      From 1 April the page says by itself that the books may have changed.
- [ ] The titles of the Hindi editions: the page shows the English ones in Hindi, too, because the Hindi lists were not compared.

**Done when:** a teacher has looked at the matching and the lists are those of the running school year.

---

## Fresh visitors, January 2027

Two rounds of 12 new simulated visitors (played by Claude, not real people), before and after the fixes: 7.2 and 7.25 of 10, with crowding down from
3.6 to 3.0 of 5. The aim of 9 was not reached. Report: `docs/feedback/2027-01-02-two-rounds.md`.

- [x] A calmer first screen, phone header, welcome, Explore menu and one panel at a time.
- [x] Faults in facts: dates of monuments, districts of cities, dams, true positions, lists of sights by age.
- [x] Plain questions in search, "Worth seeing", women's figures, lists to remember, a history chapter, blank river map.
- [ ] Score the fixes of the second round: nobody has tested them yet.
- [ ] Move `web/js/corrections.js` into the builders when GeoNames and UNESCO can be read: `wonders.json` and `names_hi.json` cannot be built from
      the cloud. `cities.json` was corrected with the builder's own functions for the same reason.
- [ ] Build these once more from their sources: counties, lenses, floods, landslides, more_lenses, towns, transport, newer, survey6. The code of their
      builders changed and their mark in `stamps.json` was renewed without a full build.
- [ ] One crop alone, women's literacy, newer electricity figures, yields and prices: no open data by district found yet.

**Noted for the next two steps.** Phones: the first screen asks for 305 files, about 2.2 MB compressed, of which 1.2 MB is code in many small files (measured on a local copy, 2 January 2027; no timing on a real phone).
Search engines: the visitors came by link, so nothing was learned there.

**Done when:** a new round has scored the site as it is now, and the files above have been built from their sources.
