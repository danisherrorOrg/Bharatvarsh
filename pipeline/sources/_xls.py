"""A tiny reader for legacy Excel 97-2003 workbooks (.xls, BIFF8 inside an OLE2 compound file), standard library only.

Not a source itself (no Source subclass), so the registry ignores it. It reads cell values only (text and numbers,
no formats or formulas' text): enough for the Census of India tables, which are published as .xls. Formats:
[MS-CFB] (compound file) and [MS-XLS] (BIFF8 records), https://learn.microsoft.com/en-us/openspecs/office_file_formats/.
"""

from __future__ import annotations

import struct
from pathlib import Path

_FREE, _END = 0xFFFFFFFF, 0xFFFFFFFE


def _cfb_stream(data: bytes, names=("Workbook", "Book")) -> bytes:
    """The bytes of the first named stream of a compound file."""
    if data[:8] != b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1":
        raise ValueError("not an OLE2 compound file")
    sec = 1 << struct.unpack_from("<H", data, 0x1E)[0]
    mini = 1 << struct.unpack_from("<H", data, 0x20)[0]
    n_fat, dir_start, mini_cut, minifat_start, n_minifat, difat_start, n_difat = struct.unpack_from("<I I 4x I I I I I", data, 0x2C)
    difat = list(struct.unpack_from("<109I", data, 0x4C))
    s = difat_start
    while n_difat and s not in (_FREE, _END):
        vals = struct.unpack_from(f"<{sec // 4}I", data, 512 + s * sec)
        difat += vals[:-1]
        s = vals[-1]
        n_difat -= 1
    fat: list[int] = []
    for s in difat[:n_fat]:
        fat += struct.unpack_from(f"<{sec // 4}I", data, 512 + s * sec)

    def chain(start, table, size, read):
        out, s, seen = [], start, set()
        while s not in (_FREE, _END) and s < len(table) and s not in seen:
            seen.add(s)
            out.append(read(s))
            s = table[s]
        return b"".join(out)[:size] if size is not None else b"".join(out)

    def big(s):
        return data[512 + s * sec: 512 + (s + 1) * sec]

    directory = chain(dir_start, fat, None, big)
    entries = []
    for off in range(0, len(directory) - 127, 128):
        nlen = struct.unpack_from("<H", directory, off + 64)[0]
        name = directory[off: off + max(nlen - 2, 0)].decode("utf-16-le")
        start, size = struct.unpack_from("<I I", directory, off + 116)
        entries.append((name, directory[off + 66], start, size))
    root = entries[0]
    ministream = chain(root[2], fat, root[3], big)
    minifat: list[int] = []
    if n_minifat:
        raw = chain(minifat_start, fat, None, big)
        minifat = list(struct.unpack_from(f"<{len(raw) // 4}I", raw))
    for want in names:
        for name, kind, start, size in entries:
            if kind == 2 and name == want:
                if size < mini_cut:
                    return chain(start, minifat, size, lambda s: ministream[s * mini: (s + 1) * mini])
                return chain(start, fat, size, big)
    raise KeyError(f"no {names} stream")


def _rk(v: int) -> float:
    if v & 2:
        x = float(v >> 2 if not v & 0x80000000 else (v >> 2) - (1 << 30))
    else:
        x = struct.unpack("<d", struct.pack("<Q", (v & 0xFFFFFFFC) << 32))[0]
    return x / 100 if v & 1 else x


class _Reader:
    """Reads BIFF8 unicode strings that may run across CONTINUE record boundaries."""

    def __init__(self, chunks: list[bytes]):
        self.chunks, self.i, self.pos = chunks, 0, 0

    def _need(self):
        while self.pos >= len(self.chunks[self.i]):
            self.i += 1
            self.pos = 0

    def take(self, n: int) -> bytes:
        out = b""
        while n:
            self._need()
            c = self.chunks[self.i]
            part = c[self.pos: self.pos + n]
            out += part
            self.pos += len(part)
            n -= len(part)
        return out

    def string(self) -> str:
        nchars = struct.unpack("<H", self.take(2))[0]
        flags = self.take(1)[0]
        runs = struct.unpack("<H", self.take(2))[0] if flags & 8 else 0
        ext = struct.unpack("<I", self.take(4))[0] if flags & 4 else 0
        wide, text = flags & 1, []
        left = nchars
        while left:
            self._need()
            avail = len(self.chunks[self.i]) - self.pos
            if self.pos == 0 and self.i and text:  # a CONTINUE starts with a fresh flags byte
                wide = self.take(1)[0] & 1
                avail -= 1
            n = min(left, avail // (2 if wide else 1)) or 1
            raw = self.take(n * (2 if wide else 1))
            text.append(raw.decode("utf-16-le" if wide else "latin-1"))
            left -= n
        self.take(4 * runs + ext)
        return "".join(text)


def xls_sheets(path: Path) -> dict[str, dict[tuple[int, int], str | float]]:
    """{sheet name: {(row, col): value}} for every worksheet (0-based row/col; text as str, numbers as float)."""
    wb = _cfb_stream(Path(path).read_bytes())
    recs, pos = [], 0
    while pos + 4 <= len(wb):
        rid, n = struct.unpack_from("<HH", wb, pos)
        recs.append((rid, wb[pos + 4: pos + 4 + n], pos))
        pos += 4 + n
    sst: list[str] = []
    sheets_at: dict[int, str] = {}
    for k, (rid, body, _) in enumerate(recs):
        if rid == 0x85:  # BOUNDSHEET
            off = struct.unpack_from("<I", body)[0]
            nlen, flag = body[6], body[7]
            sheets_at[off] = body[8: 8 + nlen * (2 if flag & 1 else 1)].decode("utf-16-le" if flag & 1 else "latin-1")
        elif rid == 0xFC:  # SST (+ CONTINUE records)
            chunks = [body[8:]]
            j = k + 1
            while j < len(recs) and recs[j][0] == 0x3C:
                chunks.append(recs[j][1])
                j += 1
            r = _Reader(chunks)
            for _ in range(struct.unpack_from("<I", body, 4)[0]):
                sst.append(r.string())
    out: dict[str, dict] = {}
    cur = None
    for rid, body, at in recs:
        if rid == 0x809 and at in sheets_at:  # BOF of a worksheet
            cur = out.setdefault(sheets_at[at], {})
        elif cur is None:
            continue
        elif rid == 0xFD:  # LABELSST
            r, c, _, i = struct.unpack_from("<HHHI", body)
            cur[(r, c)] = sst[i]
        elif rid == 0x203:  # NUMBER
            r, c, _, v = struct.unpack_from("<HHHd", body)
            cur[(r, c)] = v
        elif rid == 0x27E:  # RK
            r, c, _, v = struct.unpack_from("<HHHI", body)
            cur[(r, c)] = _rk(v)
        elif rid == 0xBD:  # MULRK
            r, c = struct.unpack_from("<HH", body)
            for k in range((len(body) - 6) // 6):
                cur[(r, c + k)] = _rk(struct.unpack_from("<I", body, 6 + 6 * k)[0])
        elif rid == 0x204:  # LABEL (old-style inline string)
            r, c, _, n = struct.unpack_from("<HHHH", body)
            flag = body[8]
            cur[(r, c)] = body[9: 9 + n * (2 if flag & 1 else 1)].decode("utf-16-le" if flag & 1 else "latin-1")
        elif rid == 0x06 and body[12:14] != b"\xff\xff":  # FORMULA with a cached number
            r, c, _ = struct.unpack_from("<HHH", body)
            cur[(r, c)] = struct.unpack_from("<d", body, 6)[0]
        elif rid == 0x0A:  # EOF of this sheet
            cur = None
    return out


def xls_rows(path: Path, sheet: str | None = None) -> list[list]:
    """The rows of one worksheet (the first if None) as lists, '' for empty cells."""
    sheets = xls_sheets(path)
    cells = sheets[sheet] if sheet is not None else next(iter(sheets.values()))
    if not cells:
        return []
    nr = max(r for r, _ in cells) + 1
    nc = max(c for _, c in cells) + 1
    rows = [[""] * nc for _ in range(nr)]
    for (r, c), v in cells.items():
        rows[r][c] = v.strip() if isinstance(v, str) else v
    return rows
