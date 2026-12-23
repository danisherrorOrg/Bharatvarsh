# Bharatvarsh: four rounds of tester feedback

23 December 2026

The site’s average score rose from 6.4 to 7.3 out of 10 over four rounds. The goal of 9 is not reached. All testers were simulated by Claude, so the scores are a guide, not real users’ opinions. Each round had 12 different people. The faults from round 4 were fixed afterwards, and nobody has scored the site since.

| Round | Average | What the testers met first |
| --- | --- | --- |
| 1 | 6.4 | Faded Compare, a legend over the phone map, search misses |
| 2 | 6.8 | English in the Hindi site, only two places in Compare, wrong facts |
| 3 | 6.8 | Missing towns and tribes, lost rows in Compare, old power figures |
| 4 | 7.3 | Lists cut short, power plants missing from a search, state totals |

## Scores in round 4

| Tester | Score | Main complaint | Now |
| --- | --- | --- | --- |
| Founder choosing a city | 8 | Airport and neighbouring cities unclear | Fixed |
| Data journalist | 8 | Telangana and Andhra Pradesh totals | State totals fixed, district figures open |
| Blind keyboard user | 8 | Stories lose the keyboard focus | Fixed |
| Web designer | 7.5 | Map label and panel show different numbers | Fixed |
| Child of 10 | 7.5 | Searching an animal opens no card | Fixed |
| District planning officer | 7.5 | Density, a missing neighbour, a missing mine | Fixed; density is now labelled as calculated |
| Energy analyst | 7 | Site search leaves out power plants | Fixed |
| Traveller | 7 | Amer Fort and Kalka Shimla open wrong places | Fixed |
| Geography teacher | 7 | Jagged outlines on printed maps | Open |
| UPSC student | 7 | Tribes, reserves and lists incomplete | Mostly fixed |
| Farmer, Hindi | 6.5 | Crop names open wrong places | Fixed; some river names still English |
| Grandmother, Hindi | 6.5 | Small letters in City View, no temple list | Fixed |

## What still holds the score down

- **Old data.** Most figures on people and work are from the 2011 census, the newest there is.
- **Printed maps.** Smooth outlines need a new boundary file, built where the raw data is kept.
- **Soil map.** Teachers and students ask for it. The site has only short notes on the soil types.
- **Travel planning.** There are no routes, travel times or best months for each state.
- **Hindi names.** Many small rivers, monuments and temples have none yet.
- **District figures in Telangana and Andhra Pradesh.** They still follow the borders from before 2014, and the state cards say so.

## Not tested

- The live website. All rounds used the newest code in a cloud browser.
- Live weather, which the cloud network blocks.
- A real screen reader, and real people.

The changes are in [pull request 2](https://github.com/danisherrorOrg/Bharatvarsh/pull/2). The full list with sources is in its `TODO.md`, Phase 17.
