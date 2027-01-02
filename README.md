# Bharatvarsh: India as a strategy game, built from real data

**Live: [bharatvarsh-seven.vercel.app](https://bharatvarsh-seven.vercel.app)**

![India drawn as a 4X strategy map: painted hex terrain, rivers, state names and bronze city banners](docs/images/hero.jpg)

A visualizer (not a game) that draws the **real** India like a turn-based strategy map. Hex terrain comes from elevation
and land-cover data. Cities have yield banners built from the census and state GDP. Resources are real power plants, coalfields,
mines and oil and gas fields. Highways, railways, ports, airports and wonders sit on the tiles. There are lenses, a City View
with citizens and districts, and a council of Advisors for slicing the data. Every number traces back to a public source in
the in-app **Almanac**.

It is a static site: plain ES modules and Canvas 2D, with no framework, no npm and no build step. The data is built
by a small Python pipeline that uses only the standard library, from public downloads that need no API keys.

Bharatvarsh is a fork of [usaciv](https://karpathy.ai/usaciv) by Andrej Karpathy (MIT licence), which draws the United States
the same way.

<table>
  <tr>
    <td><img src="docs/images/himalaya.jpg" alt="The north: the snow peaks of Ladakh, forests in Jammu and Kashmir, Himachal Pradesh and Uttarakhand, and the fields of Punjab"></td>
    <td><img src="docs/images/deccan.jpg" alt="The Deccan at mid zoom: red-soil fields, the green Western Ghats, highways, railways and the city banners of Mumbai, Pune, Hyderabad and Nagpur"></td>
  </tr>
  <tr>
    <td><img src="docs/images/city-view.jpg" alt="The City View of Bengaluru: its hexes and districts on the map, and rows of citizens by industry, age and education"></td>
    <td><img src="docs/images/lens-literacy.jpg" alt="The literacy lens: districts coloured by the share of people aged 7 and over who can read and write"></td>
  </tr>
</table>

## What's in it

- **The map.** India within its official boundary, on about 4,900 land hexes: snow peaks in Ladakh, dunes in the Thar, salt in the Rann of
  Kutch, crop patchwork on the northern plain, red soil on the Deccan, wet green mountains in the Western Ghats, mangroves
  in the Sundarbans. Coasts and lakes are smoothed. Cities grow from towns into skylines, and 13 have
  their landmark in front: India Gate, Howrah Bridge, Charminar, Hawa Mahal and others. All art is drawn in code.
- **Study.** Geography by chapters, in English and Hindi: where India is, physical features, rivers, climate, forests, farming,
  minerals and people. Every step of a lesson moves the map to what it speaks of, names it there and links its sources. Each chapter ends in
  questions and has memory cards that come back after some days, notes to print and a list of your own mistakes. Progress stays in the browser.
  **Pick your class** (6 to 12, `#study=class9`) lists the geography chapters of the NCERT books of 2026–27, each with the lessons, lenses and layers
  that go with it, then quizzes, and can run its maps by itself on a classroom screen. No teacher has checked the matching yet.

  ![A lesson: arrows on the map show the two branches of the monsoon over the rainfall of India](docs/images/study.jpg)
- **India in 3D.** The whole country as a relief model you can turn, with five views (Himalaya, Ganga plain, North-east, Ghats, Deccan) and
  three cuts that show the heights from side to side; or its states and districts as columns, as high as their figures.

  ![India in 3D: the Himalaya above the northern plains](docs/images/india-3d.jpg)
- **A plain page for every place.** Each state, district and city has a light page in English and Hindi with its figures, their years and sources, two small
  maps and a link to the big map: [the list](https://bharatvarsh-seven.vercel.app/places/index.html). For slow phones, screen readers and search engines.
- **Illustrated city maps.** All 468 cities of the site, and Jaisalmer, as drawn picture maps: their real streets, water, hills and walls
  (OpenStreetMap, Overture Maps), their best known places, a fact about the city with its source, and its figures. Sixteen of them
  (Jodhpur, Jaipur, Udaipur, Varanasi, Delhi, Agra and others) have our own drawing of each landmark; in the others a temple, a fort or a station is drawn as one of its kind.

  ![The illustrated map of Jodhpur: blue houses under Mehrangarh Fort, with numbered landmarks](docs/images/city-map.jpg)
- **Yields.** The top bar and the city banners show Food, Production, Gold, Science and Culture. Gold is state GDP (GSDP) from
  the RBI Handbook. The others are main workers by industry from the Census of India 2011. Click a yield for a report with
  leaderboards. Money is in ₹ lakh and crore, with a switch that shows US$ beside it.
- **Cities.** The 468 urban agglomerations and towns of 1 lakh people or more, under the names in use today.
- **Tile improvements.** Highways (with National Highway numbers), railways, the major ports (by cargo) and the 85
  airports with 1 lakh passengers a year or more (Agatti, the 86th, is on an island too small for a hex). Turn them on and off from the **Map** menu.
- **Resources.** The biggest power plants, coalfields, and oil and gas fields, and 19 major metal-mining centres.
- **Factories.** All 21 working oil refineries with their capacity (PPAC), and 16 integrated steel plants, 22 car plants, 16
  cement towns and 19 textile centres, each checked against Wikipedia. They are resource sites, so the Resources switch shows them.
- **Stations, metros and harbours.** 4,256 railway stations with their codes, the best known named first; 22 metro and rapid
  transit systems with their lines in their own colours and about 950 stations; and 92 smaller ports and fishing harbours
  beside the 12 Major Ports. Each has its own switch.
- **Towns.** 2,189 towns of 15,000 people or more that are not part of a census city, from GeoNames, the bigger ones first as
  you zoom in.
- **Canals and waterfalls.** 318 named canals of 20 km or more (the Indira Gandhi, Narmada and Buckingham canals …) and 440
  named waterfalls, with a height where one is known (Dudhsagar 310 m, Jog 253 m), as part of the water layer.
- **Explore.** Guided stories; quizzes that ask you to find a place, name it, say which is higher or guess the animal, with a round of your own mistakes; two places or two lenses side by
  side; "Find the animals" for children; a white outline map of India to print, with names or blank; and bigger text for a projector.
- **Cards you can use.** Each district and state has its own card: figures with their year and source, what is there, the rain of the next
  7 days, a one-page brief to print, a citation, and a table of the state's districts to download as CSV.
- **Wonders.** 81 wonders, each chosen by a published rule: all 45 World Heritage Sites, the largest national parks and the top 20
  institutions of the NIRF ranking.
- **Lenses.** Colour every district by literacy, poverty, density, growth, religion, health, household amenities, land cover,
  floods, landslides, cyclones, earthquakes, the six physical divisions, main language, main crop, rainfall, the monsoon, heat and cold, how rain and temperature have changed since 1961–1990, how child health has changed since 2019–21, schooling, vaccination, household size, life expectancy, groundwater, how far the nearest hospital, station, airport and seaport are, night lights, unemployment, women at work, graduates, visits by tourists, the people of 2025 and more: 85 in all. The legend is a histogram you can brush, and it states the caveats.
- **Mountains.** 391 named peaks and 102 passes (Khardung La, Nathu La, the ghats of the Western Ghats) with their heights, and
  the names of the ranges and plateaus written along them. Turn them on and off from the **Map** menu. Click a peak's triangle for
  its facts, and "See it in 3D" there for the ground within 18 km of it: a block you can turn and tilt, at true scale or with the heights stretched ×2 or ×3,
  with a height ruler. The heights are the Terrain Tiles' (NASA's SRTM in India, about 250 m apart).

  ![The 3D view of K2: "See it in 3D" on the card of the peak opens its ground as a snowy block that turns, then grows taller at ×3](docs/images/peak-3d.gif)
- **Forests, protected areas and wildlife.** The outlines of 526 national parks, wildlife sanctuaries and tiger, biosphere and other
  reserves and 305 named forests (191 reserved or protected) from OpenStreetMap; which of 22 animals (tiger, Asiatic lion, rhino,
  elephant, gaur and others) have been seen in each park, from open GBIF records; and 194 zoos, safari parks and botanical gardens
  and 606 city parks. Search an animal to see where it has been seen. Four switches in the **Map** menu.
- **Pilgrimage and heritage.** 7,963 sacred places, temples, mosques, dargahs, gurdwaras, churches, Jain and Buddhist sites,
  ashrams, forts, palaces and monuments from Wikidata: every one with an English Wikipedia article, the 4,611 the Archaeological
  Survey of India catalogues, and 242 places of a pilgrimage list. They are coloured by faith (forts and monuments in stone), and
  the best known show first. Search one of 15 pilgrimage circuits (Char Dham, the Jyotirlingas, Shakti shrines, Sapta Puri, Panch
  Kedar, Panch Badri, Panch Prayag, Braj, Ashtavinayak, Pancha Bhoota Sthalams, Arupadai Veedu, the 108 Divya Desams, Chota Char
  Dham, Panj Takht, the Buddhist holy sites) to see only its sites.
- **City View.** Click a city:
  - Its **citizens** appear as rows of little figures by industry, age and education.
  - Its **districts** come from what its workers specialise in: Campus, Commercial hub, Industrial zone, Government plaza and
    others. It gets a city-type badge such as "Tech city" (Bengaluru), "Craft town" (Varanasi) or "Mining town" (Dhanbad).
  - It also shows the workforce, resource sites, peer cities and the city's hexes on the map.
- **Advisors.** Docked dashboards for Economy, Prosperity & Homes, Commerce, Energy & Resources, People, Knowledge, Culture and Land,
  each linked both ways with the map. The **Explorer** turns any column of states, cities or 736 districts into
  a table and a scatter plot, and highlights your selection on the map. **Better than expected** lists the districts that do better than their
  homes and towns explain, in reading, births, children's growth and cooking fuel, with the method and its limits (`#advisor=beyond`).
- **Explore** (the compass in the top bar).
  - **Show me around**: six short steps on how the map works, each with something to try.
  - **Surprise me** jumps to a district that stands out. Every district's card says in one sentence what stands out about it, and lists up to four
    districts like it, which one button puts side by side (`web/js/app/standoutModel.js`).
  - **My state's ranks**: choose your state once and see its rank and figure on about 60 measures in one table, beside the highest, the average and
    the lowest state. Press a measure for all the states in order. The choice stays in the browser and marks your state in the other rankings (`#ranks=KL`).
  - **A lens as a table**: every district by the lens that is on, sorted, searched and saved as CSV (`#lens=literacy&list=1`). The legend marks India's
    figure and names the highest and the lowest places.
  - **Leave it running**: for a classroom or an exhibition, the map goes by itself from lens to district to city; who touches it has it to themselves (`#running=1`).
  - **Age pyramid**: men and women of each age in India, a state or a district, in 2011, with India's own drawn over it (`#ages=KL`).
  - **India in the world**: India's rank, figure and share on ten measures (people, GDP, life expectancy, harvest and more), beside the highest, the
    average and the lowest country. Press a measure for all the countries in order. Also in the top bar's reports and in Study (`#world=gdp`).
  - **Sail down a river.** Press a river: it glows and its card opens. "Sail this river" puts a boat on it that follows the river's real course
    and stops at the cities and towns on its banks; each lights up and the card tells about it. Pause, go to the next stop, or pull the
    boat along the slider. About 670 rivers can be sailed; Explore lists the best known (`#sail=Ganga`).

    ![A boat on the Ganga at Varanasi, with the city lit up and its card](docs/images/sail.jpg)
  - **Follow a raindrop.** Press anywhere in India: a drop falls there, runs down to the nearest river, and the boat takes it on to the sea, the border, the
    Rann or the sand. Three drops on the hill of Amarkantak go three ways (`#rain=1780.4,1753.0`). The idea is [River Runner](https://ksonda.github.io/global-river-runner)'s; the ways are worked out here.
  - Ten **guided stories**: four trips, the Ganga, the monsoon, the peaks, school and poverty, the road to freedom, and temples
    carved out of rock. The way is drawn on the map with numbered stops; a story can play by itself and be read aloud by a voice of
    the device (English or Hindi, where it has one), and ends with a question. The statistics in them are worked out from the map's data.
  - **Great lives** (`#story=lives`): nineteen people, from the Buddha to Kalam, followed across the map stop by stop with a slider through the years.
    Every stop has its date and a source, and uncertain dates say so.
  - **Quizzes**: find or name ten places on a map with its names hidden, compare two, guess the animal, or practise what you got wrong.
  - **My India**: press "I have been here" on any card. The map colours your states, counts your cities and fills sets such as the
    twelve Jyotirlingas and the World Heritage Sites, and makes a picture to share. The marks stay in your browser.
  - **Mystery district of the day**: one hidden district, the same for everyone until midnight in India, and six guesses. Each miss shows the distance,
    the direction and a clue; the result can be shared as coloured squares (`#mystery=today`).
  - **Games** (`#game=menu`): battle cards of states, cities or districts against the computer, guess what a coloured map shows, guess a number with a
    slider, and put eight cities into the shortest round trip.
  - **Compare two places**: any two states, districts or cities, side by side.
  - **Your city in 2050**: hot days, warm nights, mean temperature and rain in the past, now and around 2050, if emissions fall fast or keep rising,
    always with the range of the climate models, and the city whose climate today is most like it: Delhi's becomes like Agra's (`#future=hot,rise,2050`).
  - **Cities growing since 1975** (`#growing=india`, under "Things that move" and on each city's card): the ground under buildings as satellites saw it, in steps of five years to 2020. Play it for all
    India on the map, or for any of the 468 cities as a picture in which the colour says when each spot was built over (`#growing=07-500100000`).
  - **Things that move** (`#moving=1`): a menu of what plays over time. Its own are the **trains through a day**: some 4,900 trains by the timetable of
    2016, with a clock, three speeds and the way of each train (`#trains=08:30`, `#trains=12301`).
  - **People since 1901**: how full each district was in the twelve censuses from 1901 to 2011, with a slider and a play button, and the count of India,
    a state or the district you press (`#people=1951`, `#people=1951,RJ`). The cards of states and districts have the same bars.
  - **Cyclones year by year**: the 148 cyclones of both seas since 1990 move over the map, at three speeds. Pull the slider to a year, or follow a
    well-known one such as Phailin or Amphan (`#cyclones=2020`).
  - **Hear the languages**: press a place to hear hello, water and the name of its state in the language most people there speak, each written in its own
    script, or play one word in every language in turn. Volunteers of Lingua Libre recorded them; where a language has no free recording, the page says so (`#hear=telugu`).
  - **Cricket grounds** (Map menu, off at first): 30 grounds in use for international matches, with the year of the first and the seats.
  - **India through the ages**: sixteen eras from the Indus cities to the Republic, each with its realms, capitals and the sites of its time. The old
    borders are drawn by hand from written descriptions and are approximate (`#era=mauryas`).
  - **From Gondwana to the Himalaya**: a globe to turn, on which India leaves the South Pole's neighbourhood, crosses the ocean and meets Asia, in nine
    steps that explain the coal, the Deccan and the earthquakes (`#drift=66`, an age in million years). Also in Study. Positions are estimates.
  - **True size**: lay a state over another state, India or any of 173 countries, both at one scale, then drag and turn it, and send the
    picture. Rajasthan is about as large as Germany (`#size=RJ-DEU`).
  - **Two lenses side by side**, with a line to drag between them.
  - **Two measures in one map**: any two lenses of numbers, each in thirds of the districts, in nine colours (`#two=literacy,sex_ratio`). Press a
    colour to see only its districts. It works with the patterns for colour-blind readers.
  - **Where would suit you?** Fifteen sliders, from cool summers to a big city nearby, each from "not at all" to "a lot". The map shows how well every
    district matches and numbers the ten best, each with its figures and how many it has; a missing one is left out, never counted as zero (`#suit=summer3,literacy2`).
- **Hindi.** The button हिन्दी (or `?lang=hi` in the address) turns the interface, the stories, the Almanac, the notes and
  sources, and the names of places, power plants, mines and factories to Hindi. The longer notes of some advisors and the
  publishers' licence texts are still in English.
- **Sharing and navigation.**
  - Every view has a link (the URL hash holds it), and share images are rendered off-screen.
  - Share makes a wide, square or tall picture, or a poster of one district with a QR code (`web/js/ext/picture/`).
  - A welcome card on the first visit says what the map is and where to start.
  - Search with `/` finds about 24,500 places (every city, district, site, station, river and peak on the map) and the
    lenses: words in any order, a district or state added ("taj mahal agra"), station and airport codes, old names (Bombay,
    Madras, Calcutta…), Hindi names of the main places, and small misspellings. A place opens a card with links to read more.
  - Press `?` for keyboard help.
  - Works on phones, and without internet: Explore › "Use without internet" puts it on the home screen and keeps a copy on the device (about 8 MB
    to download, 32 MB kept; city maps and peaks once opened). A new version replaces the copy by itself.
- **Art gallery** at `/dev/art.html`: every terrain, city, water, icon, banner and map-layer specimen at four zoom
  levels, for working on the art.
- **Trailer maker** at `/dev/trailer.html`: renders a 30-second 1080p MP4 trailer of the map frame by frame,
  entirely in the browser (WebCodecs H.264 and AAC, and a small hand-written MP4 writer, with no tools to install).
  Its soundtrack is an original score synthesised in code with the Web Audio API and timed to the cuts
  (`web/dev/trailer/score.js`). The shots, captions, title and URL are in `web/dev/trailer/storyboard.js`.

## Quick start

You need [uv](https://docs.astral.sh/uv/), which fetches a suitable Python for you (3.11+). Nothing else needs
installing.

```bash
uv run python -m pipeline serve        # http://127.0.0.1:8765
```

The built data (`web/data/`, about 65 MB, most of it the city maps and the 3D views of the peaks) is included, so that is all it takes to run it. `web/` is a self-contained
static site that you can upload to any static host (Netlify, S3, GitHub Pages…).

To make a deploy package:

```bash
uv run python -m pipeline package      # → bharatvarsh.zip: one file to upload
```

`bharatvarsh.zip` unzips to a `bharatvarsh/` folder: `web/` without the dev pages, plus the code's licence. The in-app help
links to the source code on GitHub, https://github.com/danisherrorOrg/Bharatvarsh. If you host it at another address,
put that address in `web/index.html` (the social-card tags), in `SITE_URL` in `web/js/app/share.js` (printed on share images), in `SITE` in `pipeline/pages/__init__.py` and in
`web/dev/trailer/storyboard.js`, and package again. The live site is on Vercel, which builds the package
and publishes it on every push to `main`, and a preview of every pull request (`vercel.json`, `pipeline/vercel_build.sh`). It runs `check` but not the
tests: merge only what GitHub's tests have passed. To deploy by hand, from the package (Vercel keeps its own files there; `package` leaves them, and writes a `.vercelignore` so that its login token is not uploaded):

```bash
cd dist/bharatvarsh
vercel link --yes --project bharatvarsh   # only the first time: `package` keeps the link
vercel deploy --prod
```

`python -m pipeline package` first runs `check` and the tests, and makes nothing if either fails. In the package the code and the data are in a folder
named by their content (`v/<hash>/`), which browsers may keep for a year; only `index.html` is asked for again. `vercel.json` in the
package sets that and the security headers (`pipeline/site_headers.py`).

Only the package can be kept on a device, not the preview of `web/`: `offline.json` in that folder lists its files. `web/sw.js` answers from
the copy and `web/js/app/offline/copy.js` makes and replaces it. `index.html` is asked of the network first, so a release shows at once. Never just
delete `sw.js`: browsers that have it would keep it. To switch it off, publish one that removes its caches (`bharatvarsh-copy-…`) and calls
`self.registration.unregister()`.

**Releases and rolling back.** GitHub runs the tests on every push (`.github/workflows/tests.yml`). Tag what you deploy, so that each
live version can be found again:

```bash
git tag -a v1.1 -m "What changed"
git push origin v1.1
```

If a deploy is bad, `vercel rollback` puts the previous one back at once (https://vercel.com/docs/instant-rollback); revert the commit on `main` too. To go back
further, check out an older tag, run `package` and deploy that.

To rebuild the data from the original publishers:

```bash
uv run python -m pipeline all          # download (cached) → process → build web/data/*.json → check
```

The first full run downloads about 470 MB into `data/raw/` (not in the repository). Later runs reuse the cache. A few tables that their
publishers serve only as PDF, or that block scripts, are transcribed in `data/manual/`; its README says how each was made.

## How to use the illustrated city maps

On a computer ([video, MP4](docs/videos/city-maps-computer.mp4)):

![Video: opening the city maps on a computer, choosing Srinagar, moving, zooming, reading about a place and the city](docs/videos/city-maps-computer.gif)

On a phone ([video, MP4](docs/videos/city-maps-phone.mp4)):

![Video: the same on a phone, with taps, a drag, a two-finger zoom and the list at the bottom](docs/videos/city-maps-phone.gif)

1. **Open one.** On the live site, https://bharatvarsh-seven.vercel.app, choose Explore → Illustrated city maps. Or type "city map" in the
   search box, or click a city on the map and press "Illustrated map".
2. **Choose a city.** Press the city's name at the top (key `/`), type a city or a state, in English or Hindi, and press Enter. There are 469 cities.
3. **Move about.** Drag to move. Zoom with the wheel, with two fingers, or with `+` and `−`. The arrow keys move the map too, and `H` shows all of it.
   On a phone there are no `+` and `−` buttons: use two fingers, and the square button to see all of it.
4. **Read about a place.** Press a number on the picture or a name in the list. The card has the name in both languages, a fact where we have
   a checked one, and the page it comes from. `‹` and `›` go to the previous and the next place.
5. **Read about the city.** On a phone, first tap the bar at the bottom to open the list. Below the list of places are a fact about the city, with its source, and its figures.
6. **Keep it.** The save button makes a picture of the whole map with the list of its places.
7. **Share it.** The address names the city and the place: `#citymap=jodhpur`, `#citymap=jodhpur.clock-tower`.
8. **Close it** with ✕ or `Esc`.

The maps are pictures, not maps to find your way with: streets, water, hills and walls are real, but only some of the houses are drawn, and the places
are drawn much larger than they are. If a place is wrong, correct it in `data/manual/city_maps/` (`data/manual/README.md` says how).

## How it works

```
pipeline/
  core/       shared plumbing: cached downloads with a provenance manifest (fetch.py), the Source base class,
              projection (geo.py), hex grid (hexgrid.py), atomic JSON IO (store.py)
  sources/    one module per data source: fetch() raw files, process() → data/interim/<id>.json
  build/      builders that put the sources onto the hex map → web/data/*.json
  check.py    validates web/data against docs/DATA_CONTRACTS.md and prints a data-quality report
tests/        unittest suite (standard library only)
web/
  js/         main.js (app shell), camera, hex grid (mirrors pipeline/core/hexgrid.py),
              render/ (map layers, banners, off-screen snapshots) and render/art/ (all the tile art),
              ui/ (panels, lenses, Almanac, minimap), app/ (app API, search, sharing, URL state),
              ext/ (extensions: City View, Advisors, Explore, map layers), i18n/ (Hindi)
  data/       the generated JSON the browser loads
  dev/        the art gallery, the social card and the trailer maker
data/manual/  tables copied by hand from PDFs, with their sources
docs/         DATA_CONTRACTS.md: the shape of every web/data file, shared by pipeline and browser
```

The flow is always **source → interim → builder → web/data**:

- **Sources** know nothing about hexes or the UI. Each one turns a publisher's files into tidy JSON. Any `Source`
  subclass with a `SourceInfo` is discovered automatically.
- **Builders** put that data onto the shared hex grid (16 km from centre to corner, in an Albers equal-area projection). They declare
  `REQUIRES` and `PRODUCES`, run in dependency order and are skipped when they are up to date. A builder may define
  `check(web_dir)` to add its own lines to the data-quality report.
- **`catalog`** writes `sources.json` from the source registry and the download manifests (URL, sha256, size and
  date of every file). That is the Almanac's bibliography, so provenance stays accurate automatically.
- **`check`** is the gate: every line is PASS, NOTE, WARN or FAIL, and any FAIL exits 1.

The browser side has a small app API (`web/js/app/api.js`, documented in `docs/DATA_CONTRACTS.md`). The City View,
the Advisors and the map layers are all **extensions** built on it, and so can anything you add:
- `registerStaticLayer` draws into the cached map.
- `registerOverlay` draws per frame.
- `registerMode` and `ui.dock` give you a docked screen.
- `addMapToggle` adds a switch to the Map menu.
- `loadData` lazy-loads a data file.
- `setHighlight` links a view to the map.

### Commands

```bash
uv run python -m pipeline list                        # sources and builders (in build order)
uv run python -m pipeline fetch [source …]            # download raw files (cached; --force re-downloads)
uv run python -m pipeline process [source …]          # raw → data/interim/<source>.json
uv run python -m pipeline build [builder …]           # interim → web/data; up-to-date builders are skipped
uv run python -m pipeline build cities --deps         # …also run the builders `cities` depends on
uv run python -m pipeline build --force               # rebuild everything
uv run python -m pipeline check                       # validate web/data + data-quality report (exit 1 on FAIL)
uv run python -m pipeline all [--offline]             # fetch + process + build + check
uv run python -m pipeline serve [--port 8765]         # serve web/
uv run python -m pipeline package                     # bharatvarsh.zip: the site to upload (static files only)
uv run python -m unittest discover -s tests           # tests (test_browser needs Google Chrome; set CHROME to its path if it is not found)
```

`--offline` never touches the network: it uses the newest complete cached release of each source.

### Adding a data source

1. Create `pipeline/sources/<name>.py` with a `Source` subclass. Give it a `SourceInfo` (title, publisher,
   license, description, what it's used for), a `fetch()` that calls `self.download(url, filename)`, and a
   `process()` that returns a dict.
2. Use it from a builder: extend an existing one or add a module to `pipeline/build/` with `REQUIRES`, `PRODUCES`
   and `build()`. A new lens is just another entry in `lenses.json`. Document any new file shape in
   `docs/DATA_CONTRACTS.md`, and add the source and its licence to `web/DATA-LICENCES.txt` (a test checks that it is there).
3. Run `uv run python -m pipeline fetch <name> && uv run python -m pipeline process <name> && uv run python -m pipeline build --deps <builder> && uv run python -m pipeline check`.

### Adding a district lens

Say the new source `new_source` gives a share for each district, by district name:

1. **Source:** `pipeline/sources/new_source.py`, as above, whose `process()` returns
   `{"vintage": "2024", "districts": [{"state": "IN-RJ", "name": "Jaipur", "share": 0.41}, …]}`.
2. **Column:** in `pipeline/build/counties.py`, add `("new_col", "new_source", "share")` to the `by_name` loop (it matches
   the names through `district_names.py`; add spellings to `ALSO` there, never guess a district) and a `_field("new_col", …)`
   with its label, unit, format, source and description. No match is `null`, never `0`.
3. **Lens:** in `pipeline/build/lenses.py`, add `"new_col": ("new_col", {"group": …, "name": …, "ramp": […], "source": "new_source", …})`
   to `DISTRICT_LENSES`.
4. **Contract and check:** add the column and the lens to `docs/DATA_CONTRACTS.md`, and the lens id to the list in `pipeline/check.py`.
5. **Page:** the lens menu, legend, tooltip and Explorer pick it up by themselves. Add the id to `DISTRICT_LENS` in
   `web/js/ext/advisors/core/provenance.js` so that the Explorer can show it on the map, and its Hindi to `web/js/i18n/`.
6. **Run** `uv run python -m pipeline fetch new_source`, then `process`, `build` and `check`, and the tests, which name
   anything still missing (a credit in `web/DATA-LICENCES.txt`, a Hindi name, a `null` column).

`crop_cotton` (`des_apy`) and `mpi_poor` (`niti_mpi`) are two lenses made this way.

`fetch` compares every download with the checksum in `web/data/sources.json` and says when a publisher has changed a file
since the published data was built.

## Data sources

All are public and none needs an API key: 79 sources in all. The Almanac (open it from the top bar) lists the exact
files, URLs, checksums and caveats.

| Source | Publisher | Used for |
|---|---|---|
| States/UTs and districts (ADM1, ADM2) | geoBoundaries, from DataMeet India and Pathways Data | Land vs. water, state borders, district lookup |
| Countries (India point-of-view file), lakes, rivers | Natural Earth | Neighbouring countries, lakes, rivers |
| Plate model of the last billion years (Merdith et al. 2021) | EarthByte Group, University of Sydney (CC BY 3.0) | From Gondwana to the Himalaya |
| Countries of the world, 1:10m (India point-of-view file) | Natural Earth | True size: countries to compare with |
| World Development Indicators | World Bank (CC BY 4.0) | India among the countries of the world |
| HydroLAKES v1.0 | HydroSHEDS (CC BY 4.0) | Every lake, tank and reservoir of 10 hectares or more |
| Dams and barrages | Wikidata (CC0), © OpenStreetMap contributors (ODbL) | Dams |
| Rivers, snapshot of 1 January 2021 | © OpenStreetMap contributors (ODbL) | Rivers and lake names |
| Roads and railroads, 1:10m | Natural Earth | Highways, railways |
| National Highway numbers | OpenStreetMap contributors | Highway numbers in the tooltips |
| ETOPO1 via ERDDAP | NOAA NCEI | Relief, hill-shading, ocean depth |
| WorldCover 2021 v200 | European Space Agency | Land cover; sharing out urban people between districts |
| Census 2011: Primary Census Abstract | Registrar General & Census Commissioner, India | Cities, population, literacy, Food yield |
| Census 2011: B-04, workers by industry | Registrar General & Census Commissioner, India | Production, Science and Culture yields, city districts |
| Census 2011: A-02, population since 1901 | Registrar General & Census Commissioner, India | Growth 2001–2011 lens |
| Census 2011: C-01, religious communities | Registrar General & Census Commissioner, India | Religion lenses |
| Census 2011: C-16, mother tongue | Registrar General & Census Commissioner, India | Language lenses, languages of each district |
| Census 2011: HL-06, 07, 08, 12, houselisting | Registrar General & Census Commissioner, India | Household amenities lenses |
| Census 2011: C-14 City, C-08 City | Registrar General & Census Commissioner, India | Citizens by age and education |
| Census 2011 table A-1: people of each sub-district | Office of the Registrar General & Census Commissioner; districts of the sub-districts: LGD, copy by India Data Portal | 2011 people of the districts made since 2011 |
| Census 2011 district map | DataMeet India community | Not used now: outlines from two sources differ by kilometres |
| Population Projections 2011–2036 | National Commission on Population, MoHFW | Population 2026 (≈), growth since 2011 |
| Handbook of Statistics on Indian States 2025-26 | Reserve Bank of India, from MoSPI | Gold yield (GSDP 2024-25; 2023-24 for Ladakh and Nagaland), income per person |
| NFHS-5 (2019–21) district fact sheets | IIPS for the Ministry of Health and Family Welfare | Health lenses |
| NFHS-6 (2023–24, provisional) fact sheets | IIPS; district sheets as CSV by [Nabin Kumar Patra](https://github.com/nabinpatra007/nfhs6-district-data-india), Puducherry by [Sravan Pallapothu](https://github.com/sravanpallapothu/nfhs-public-dashboard) | Stunting, births in hospital and their change since 2019–21; age, schooling, internet, insurance, vaccination, women in paid work |
| Census 2011 houselisting abstract, copied by [pigshell/india-census-2011](https://github.com/pigshell/india-census-2011) | Registrar General of India | One-room homes, rented homes, internet at home |
| Handbook of Statistics on Indian States, tables 4, 7, 54, 56 and 107 | Reserve Bank of India, from SRS, the Ministry of Agriculture and CGWB | Infant deaths, life expectancy, irrigated farmland, groundwater |
| Census 2011, table C-14, from a copy on GitHub | Registrar General of India | Age pyramids |
| RBI Handbook 2025-26, tables 13 and 178 | Reserve Bank of India, from the Ministry of Tourism | Visits by tourists by state, 2024 |
| GHS-POP R2023A, 2025 (a modelled estimate) | European Commission, Joint Research Centre | People of 2025 by district (≈) |
| Periodic Labour Force Survey, annual report 2025 | National Statistics Office, MoSPI | Unemployment, people at work, women at work, workers on farms, graduates, by state |
| NFHS-5 (2019–21) state fact sheets | IIPS; CSV by [Pratap Vardhan and Bhanu K](https://github.com/pratapvardhan/NFHS-5) | Health figures of the states |
| Multidimensional Poverty Index 2023 | NITI Aayog | Poverty lens |
| Local Government Directory (LGD) district codes | Ministry of Panchayati Raj, copy by India Data Portal | District codes in the CSV files |
| District Flood Severity Index (1967–2023) | IIT Delhi, from IMD records | Flood lens |
| Lingua Libre recordings, on Wikimedia Commons | The speakers, each named on the page | Hear the languages |
| Indian Railways timetable of 2016: stations, trains, schedules | DataMeet (CC0) | Trains through a day |
| IBTrACS v04r01, North Indian Ocean | NOAA NCEI, from IMD best tracks | Cyclone lens, cyclones year by year |
| Earthquake catalogue (ComCat), M5+ | U.S. Geological Survey | Earthquake lens |
| Crop area, production and yield (APY), 2017-18 to 2022-23 | Directorate of Economics & Statistics, MoA&FW, via India Data Portal (ODC-By 1.0) | Crop lenses, biggest crops of each district |
| Decadal variation in population since 1901 (table A-2) | Census of India 2011, from the copy of [India Civ](https://github.com/0xanto/india-civ) (MIT) | People since 1901 |
| CMIP6 0.25-degree climate projections, from NASA NEX-GDDP-CMIP6 | World Bank Climate Change Knowledge Portal (CC BY 4.0) | Your city in 2050 |
| GHS-BUILT-S R2023A, built-up surface 1975–2020 | European Commission, Joint Research Centre (CC BY 4.0) | Cities growing since 1975 |
| CRU CL 2.0, 1961–1990 climate means | Climatic Research Unit, University of East Anglia (ODbL) | Rainfall, monsoon and temperature lenses |
| Hindi names of districts, towns, rivers, stations and sites | Wikidata (CC0) | Hindi search and interface |
| Peaks and mountain passes | Wikidata (CC0) | Peaks and passes |
| Terrain Tiles, zoom 9 (SRTM, GMTED2010, ETOPO1) | AWS Open Data; USGS, NOAA | The 3D view of each peak |
| CRU TS 4.10 monthly precipitation and temperature, 1901–2025 | Climatic Research Unit, University of East Anglia (ODbL) | Rain and temperature of 1991–2020 and their change; a droughts lens that is worked out but not shown (the grid misses most dry years) |
| Canals and waterfalls | © OpenStreetMap contributors (ODbL), Wikidata (CC0) | Canals, waterfalls |
| Streets, water, walls and buildings of 469 cities, December 2026 | © OpenStreetMap contributors, Overture Maps Foundation (ODbL) | Illustrated city maps |
| Railway stations with an Indian Railways code | Wikidata (CC0) | Stations |
| Hospitals | OpenStreetMap (ODbL), by the Humanitarian OpenStreetMap Team | How far to the nearest |
| Every railway station, and airports with passenger flights | Wikidata (CC0); Airports Authority of India | How far to the nearest |
| Places of worship, forts, palaces, ASI monuments; pilgrimage circuits | Wikidata (CC0); circuits from Wikipedia's lists | Pilgrimage and heritage |
| Metro lines and stations, ports and harbours | © OpenStreetMap contributors (ODbL), Wikidata (CC0) | Metros, harbours |
| Geography regions, 1:10m | Natural Earth | Names of mountain ranges and plateaus |
| Global Power Plant Database v1.3 | World Resources Institute | Power plants |
| Coal Directory of India 2024-25 | Coal Controller's Organisation | Coalfields |
| Ready Reckoner FY 2025-26 | Petroleum Planning & Analysis Cell | Oil and gas fields |
| Metal-mining centres | Compiled from Wikipedia and USGS MRDS | Metal mines |
| Ready Reckoner FY 2025-26, Table 4.1 | Petroleum Planning & Analysis Cell | Refineries and their capacity |
| Steel, car, cement and textile sites | Compiled from Wikipedia (each row checked against an article) | Factories |
| Cargo at Major Ports 2024-25 | Ministry of Ports, Shipping and Waterways | Ports |
| Airport traffic 2024-25 | Airports Authority of India; positions from OurAirports | Airports |
| World Heritage List | UNESCO | Heritage wonders |
| National Parks of India, February 2025 | Wildlife Institute of India | Park wonders |
| India Rankings 2025, Overall | NIRF, Ministry of Education | University wonders |
| cities15000 | GeoNames | City positions; towns and their population |

### Live weather and air

The one exception to "built once into `web/data`": a city's tooltip and panel, and the **Live now** lenses, show the city's
temperature (with feels-like, humidity, rain and wind) and air quality (India's AQI, PM2.5 and PM10) **now**. The visitor's
browser fetches them, and the rain forecast of the next 7 days on the card of a city or district, from [Open-Meteo](https://open-meteo.com/) while the map is open. Open-Meteo needs no key and allows
browser requests from any site.

- **Privacy.** Open-Meteo is used only for this, and sees the visitor's IP address. The only other outside service is
  Wikimedia Commons, when a visitor plays a sound of Hear the languages. It does not run until a city is hovered or opened, a district's card is opened, or a live lens is turned on.
- **Model values, not stations.** The weather comes from forecast models, and the air from CAMS (Copernicus) model values
  about 45 km apart. The AQI is worked out in the browser with CPCB's method and breakpoints
  ([CPCB 2019 report, p. 83](https://static.pib.gov.in/WriteReadData/userfiles/NAAQS.pdf)). The station feeds, OpenAQ and
  data.gov.in's CPCB data, need an API key that a static site cannot keep secret.
- **Never old.** Every value shows its time, and anything over 2 hours old, or a failed request, reads "no live data".
- **Terms.** Open-Meteo's free API is for non-commercial use, under 10,000 calls a day, 5,000 an hour and 600 a minute, and 300,000 a
  month; the limits are per IP address and application, so people behind one shared address use them up together, and each city in a request counts as one call ([terms](https://open-meteo.com/en/terms),
  [pricing](https://open-meteo.com/en/pricing)). The browser counts its calls and stops below these limits. A commercial
  deployment needs an Open-Meteo plan, or the extension removed (`web/js/ext/live`). The data is CC BY 4.0: credit
  Open-Meteo.com (and CAMS for the air).

### Reading the map honestly

The map is drawn to be fun, but the numbers are real, so it is worth knowing where the game metaphor stops:

- **Most of it is from 2011.** The Census of India 2011 is the newest census with published results, so people, workers, literacy,
  religion and household amenities are 2011 (or 2010) figures. Figures for 2026 are official projections.
- **Districts are those of 2021.** States have made new ones since: Rajasthan, drawn here with 33, has had 41 since December 2024
  ([All India Radio](https://www.newsonair.gov.in/rajasthan-govt-announces-to-dissolve-9-out-of-17-districts-created-by-previous-govt)). The
  boundary file used here has not got the newer ones.
- **≈ marks an estimate or a projection.** India had many more districts in 2021 than in 2011. Where a district's borders changed, its
  people are the sum of the census's sub-districts that went into it (≈ for the 32 districts where one was divided), and its other census
  figures are shared out from the 2011 districts it came from, by rural and urban people. The 32, whose people are close to the census's
  count but not exact (within 9% where a count is published, but Noney's is given as 52,509 and is 36,671 here): Manipur: Noney, Tamenglong; Mizoram: Aizawl, Champhai, Hnahthial, Khawzawl, Lunglei, Saitual; Tamil Nadu: Tenkasi,
  Tirunelveli; Telangana: Adilabad, Bhadradri, Jangaon, Jayashankar, Karimnagar, Khammam, Komaram Bheem, Mahabubabad,
  Mahabubnagar, Mancherial, Medak, Mulugu, Nagarkurnool, Narayanpet, Peddapalli, Rajanna Sircilla, Rangareddy,
  Sangareddy, Siddipet, Vikarabad, Hanumakonda, Warangal.
- **A district's or city's Gold says nothing about how rich it is.** GSDP is published by state. Below that, it is the state's figure
  shared out by population, so every place in a state has the same GSDP per person.
- **A city's industries are its districts' industries.** The census tabulates them by district, so a city gets the urban mix
  of its district(s), marked ≈.
- **Yields are names given to real figures.** Food, Production, Science and Culture count main workers (six months or more of
  work in the year) by industry, where they live.
- **Positions are schematic.** Each hex is about 665 km² and shows the place it covers. District plaques show what a city
  specialises in, not where in the city. Roads and railways are generalised line work.
- **Missing data stays missing:** it is null, never 0. The census could not count people in Gilgit-Baltistan and
  Pakistan-occupied Kashmir, so those districts have terrain but no figures.
- **Some lists are incomplete or old.** Power-plant capacities are as of 2019. The metal mines have no output figures, and the largest
  zinc mine (Rampura Agucha) is missing. The steel, car, cement and textile sites are the best-known ones, with no
  capacities: no open source lists India's factories. Which stations are named first is set by how many Wikipedias have
  an article on each, not by passengers, which Indian Railways does not publish as one list. Harbours are mapped by
  volunteers: some are missing, and a "harbour" may also be a fishing harbour. A town's population is GeoNames' figure (mostly
  Census 2011); where GeoNames gives a district's figure instead, it is left blank.
- **Selections are rules, not opinions**, with one exception. The rules for wonders, ports, airports, power plants, coalfields and oil and gas
  are published inside the data files and shown in the app. The 19 metal-mining centres and the steel, car, cement and textile
  sites are hand-made lists.

### Boundaries

Every map here shows India's official boundary, including all of Jammu and Kashmir, Ladakh and Arunachal Pradesh. The outlines come from
geoBoundaries IND and Natural Earth's India point-of-view file, and `pipeline check` fails if any of 14 test points along the
northern border is not on Indian land. Hexes are 32 km from corner to corner, so the drawn line is approximate everywhere;
the map to print uses the outlines themselves, simplified (`web/data/outlines.json`).

### Credits and terms

**The code** is MIT-licensed (see [LICENSE](LICENSE), Copyright © 2026 Andrej Karpathy). That licence covers the code only.

**The data** keeps its publishers' terms. The full list, source by source, is in [`web/DATA-LICENCES.txt`](web/DATA-LICENCES.txt),
which is published with the site. In short:

| Data | Licence |
|---|---|
| Districts (geoBoundaries ADM2, Pathways Data) | **ODbL 1.0**: credit, and share derived boundary data alike |
| National Highway numbers, rivers, canals, waterfalls, protected areas, forests, zoos, metros and harbours, © OpenStreetMap contributors | **ODbL 1.0** |
| States/UTs (geoBoundaries ADM1), 2011 districts: DataMeet India | CC BY 2.5 India |
| ESA WorldCover, WRI Global Power Plant Database, GeoNames, World Bank | CC BY 4.0 |
| Animal sightings from GBIF.org (CC0 and CC BY records only; datasets listed in the licences file) | CC BY 4.0 / CC0 |
| UNESCO World Heritage List, positions from Wikipedia | CC BY-SA 4.0 |
| District Flood Severity Index, IIT Delhi | **CC BY-NC 4.0: non-commercial use only** |
| Live weather and air, Open-Meteo.com and CAMS (fetched by the browser; not in `web/data`) | CC BY 4.0; Open-Meteo's free API is **non-commercial only** |
| Census of India, NFHS-5, MoSPI and other Government of India publications | [GODL-India](https://www.data.gov.in/Godl), with credit (some name no licence themselves) |
| RBI Handbook of Statistics on Indian States | [RBI's terms](https://www.rbi.org.in/Scripts/Disclaimer.aspx): accurate reproduction, with credit |
| GHS-POP R2023A, European Commission, Joint Research Centre | [CC BY 4.0](https://registry.opendata.aws/ghs-pop/) |
| NFHS-6 fact sheets, © IIPS | [IIPS's copyright policy](https://www.iipsdata.ac.in/Copyright-Policy): free and accurate reproduction, with credit |
| NFHS-5 state tables, CSV by Pratap Vardhan and Bhanu K | [CC BY 4.0](https://github.com/pratapvardhan/NFHS-5) |
| NFHS-5 district tables converted to CSV by volunteers | CC BY 4.0 for phase 1; none stated for phase 2 |
| Census 2011 table A-1; district of each sub-district from the Local Government Directory, copy by India Data Portal | GODL-India; [ODC-By 1.0](https://ckandev.indiadataportal.com/dataset/a7419751-ac37-46ad-b938-638cda7b7b60) |
| Natural Earth, OurAirports, NOAA, USGS | Public domain |

The boundary and highway data in `web/data/` that is derived from ODbL sources is offered under the ODbL 1.0. The flood data is all in
`web/data/floods.json` and the landslide ranks in `web/data/landslides.json`: delete both files before any commercial use, and the map works without them.

The look is inspired by turn-based 4X strategy games, but every glyph, icon and texture here is original and drawn
in code. This project is not affiliated with or endorsed by any game publisher or data publisher.

## Ideas

- Census 2027 results, when they are published.
- Citizens by origin, from the census migration tables (D-series).
- Newer power-plant capacities, from the Central Electricity Authority's reports.
- A full list of mines with their output, from the Indian Minerals Yearbook.
- Indian skylines and landmarks for the city and wonder art.

Forks and experiments are welcome.
