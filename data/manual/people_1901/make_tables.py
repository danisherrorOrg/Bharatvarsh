"""districts.csv and states.csv: the people of every district and state of 2011 in the twelve censuses from 1901 to 2011.

They are the Census of India's table A-2, "Decadal variation in population since 1901"
(https://censusindia.gov.in/nada/index.php/catalog/43333, and one page per state after it). The Census's site drops connections from
where this was made, so the figures come from the copy in the project India Civ (MIT licence, Copyright (c) 2026 0xAnto), at a fixed commit:
https://github.com/0xanto/india-civ/blob/df7546f15feb65fa73a3b1e2802e050bedf344b3/data/normalized/census_district_series.json
and census_state_series.json beside it. Nothing is changed but the layout and the states' codes. An empty field is "N.A." in the table.

The row IN is India as the Census prints it, 1901-1981 from https://archive.nptel.ac.in/content/storage2/courses/109104044/lecture18/18_4.htm
(table 6.2); from 1991 it is the sum of the states.

    python data/manual/people_1901/make_tables.py <folder with the two JSON files>
"""

import csv
import json
import sys
from pathlib import Path

HERE, YEARS = Path(__file__).parent, range(1901, 2012, 10)
CODES = {"CT": "CG", "OR": "OD", "TG": "TS", "UT": "UK"}
INDIA = [238396327, 252093390, 251321213, 278977238, 318660580, 361088090, 439234771, 548159652, 683329097]


def table(rows, key):
    out = {}
    for r in rows:
        out.setdefault(key(r), {})[r["year"]] = r["population"]
    return {k: ["" if v[y] is None else v[y] for y in YEARS] for k, v in out.items()}


def write(name, head, rows):
    with open(HERE / name, "w", encoding="utf-8", newline="") as f:
        csv.writer(f, lineterminator="\n").writerows([[*head, *YEARS], *rows])


if __name__ == "__main__":
    read = lambda name: json.loads((Path(sys.argv[1]) / name).read_text(encoding="utf-8"))["rows"]  # noqa: E731
    districts = table(read("census_district_series.json"), lambda r: (f"{r['censuscode']:03}", CODES.get(r["state"], r["state"]), r["name"]))
    states = table(read("census_state_series.json"), lambda r: CODES.get(r["state"], r["state"]))
    total = [sum(v[i] or 0 for v in states.values()) for i in range(len(YEARS))]
    write("districts.csv", ["code", "state", "name"], [[*k, *v] for k, v in sorted(districts.items())])
    write("states.csv", ["state"], [["IN", *INDIA, *total[len(INDIA):]], *([k, *v] for k, v in sorted(states.items()))])
