"""NIRF 2025, Overall category: the Ministry of Education's National Institutional Ranking Framework.

The ranking page is plain HTML: each row holds the institute id, name, city, state, score and rank.
https://www.nirfindia.org/Rankings/2025/OverallRanking.html refuses scripts (HTTP 403), so the page is read from the
Internet Archive's capture of 15 October 2026, which lists the same 100 institutions as the live page (checked
2026-12-20). The Archive returns the page as the site sent it, gzip-compressed.
"""

from __future__ import annotations

import gzip
import html
import re

from ..core.source import Source, SourceInfo

YEAR = 2025
PAGE = f"https://www.nirfindia.org/Rankings/{YEAR}/OverallRanking.html"
URL = f"http://web.archive.org/web/20261015075354id_/{PAGE}"
FILE = f"overall_{YEAR}.html"
_ROW = re.compile(r"<td>(IR-[A-Z]-[A-Z]-\d+)</td>\s*<td>\s*([^<]+?)\s*<div.*?</table>\s*</div>\s*</td>\s*"
                  r"<td>([^<]*)</td>\s*<td>([^<]*)</td>\s*<td>([^<]*)</td>\s*<td>([^<]*)</td>", re.S)


def parse(text: str) -> list[dict]:
    out = []
    for nid, name, city, state, score, rank in _ROW.findall(text):
        clean = lambda s: " ".join(html.unescape(s).split())  # noqa: E731
        out.append({"id": nid, "name": clean(name), "city": clean(city), "state": clean(state),
                    "score": float(score) if score.strip() else None,
                    "rank": int(rank) if rank.strip().isdigit() else None})
    return out


class Nirf(Source):
    info = SourceInfo(
        id="nirf",
        title=f"NIRF India Rankings {YEAR}: Overall",
        publisher="National Institutional Ranking Framework, Ministry of Education, Government of India",
        homepage=PAGE,
        license="Government of India publication (GODL-India); attribution: NIRF, Ministry of Education. "
        "Campus positions: Wikipedia (CC BY-SA 4.0) and Wikidata (CC0)",
        description=f"The top 100 higher-education institutions of NIRF {YEAR}'s Overall ranking, with city, state and "
        "score (teaching, research, graduation outcomes, outreach and perception, out of 100). Institutions apply to "
        "be ranked, so some are not in it.",
        used_for=["Wonders: great universities"],
    )

    def fetch(self, force=False):
        self.download(URL, FILE, force=force)

    def process(self):
        raw = (self.raw_dir / FILE).read_bytes()
        if raw[:2] == b"\x1f\x8b":
            raw = gzip.decompress(raw)
        rows = parse(raw.decode("utf-8", errors="replace"))
        if len(rows) < 50:
            raise ValueError(f"NIRF page parsed into only {len(rows)} rows: has its layout changed?")
        return {"vintage": f"NIRF {YEAR}, Overall", "_files": [FILE], "year": YEAR, "institutions": rows}
