// A QR code for an address: bytes, error correction level M (about 15% may be dirty or torn), versions 1 to 10 (213 bytes).
// Written from the description at https://www.thonky.com/qr-code-tutorial/ ; tests/test_picture_js.py compares it with codes
// another program made. No DOM.
const ECC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26]; // error correction bytes in a block, by version
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const TOTAL = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346]; // all bytes
const ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const MASKS = [(r, c) => (r + c) % 2, (r) => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2,
  (r, c) => ((r * c) % 2) + ((r * c) % 3), (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2];

// Arithmetic in GF(256) with the polynomial 0x11d.
const EXP = [], LOG = [];
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x > 255) x ^= 0x11d; }
const times = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

function correction(data, n) {
  let gen = [1];
  for (let i = 0; i < n; i++) gen = [...gen, 0].map((g, j) => g ^ times(j ? gen[j - 1] : 0, EXP[i]));
  const rest = [...data, ...Array(n).fill(0)];
  for (let i = 0; i < data.length; i++) { const by = rest[i]; for (let j = 0; j <= n; j++) rest[i + j] ^= times(gen[j], by); }
  return rest.slice(data.length);
}

/** The bytes of the code: length, text, filling, cut into blocks that take turns, then their error correction. */
function codewords(bytes, v) {
  const size = TOTAL[v - 1] - ECC[v - 1] * BLOCKS[v - 1], bits = [];
  const put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push((x >> i) & 1); };
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16);
  bytes.forEach((b) => put(b, 8));
  put(0, Math.min(4, size * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const all = [];
  for (let i = 0; i < bits.length; i += 8) all.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  for (let i = 0; all.length < size; i++) all.push(i % 2 ? 17 : 236);
  const n = BLOCKS[v - 1], short = Math.floor(size / n), blocks = [];
  for (let i = 0, at = 0; i < n; i++) { const len = short + (i >= n - (size % n) ? 1 : 0); blocks.push(all.slice(at, at += len)); }
  const fix = blocks.map((b) => correction(b, ECC[v - 1])), out = [];
  for (const set of [blocks, fix]) for (let i = 0; i <= short || i < ECC[v - 1]; i++) for (const b of set) if (i < b.length) out.push(b[i]);
  return out;
}

const remainder = (x, n, poly) => { let r = x << n; for (let i = 31; i >= n; i--) if ((r >>> i) & 1) r ^= poly << (i - n); return (x << n) | r; };

function draw(words, v, mask) {
  const n = 17 + 4 * v, m = Array.from({ length: n }, () => Array(n).fill(null));
  const set = (r, c, on) => { if (r >= 0 && c >= 0 && r < n && c < n) m[r][c] = on ? 1 : 0; };
  for (const [r0, c0] of [[3, 3], [3, n - 4], [n - 4, 3]]) for (let r = -4; r <= 4; r++) for (let c = -4; c <= 4; c++) { const d = Math.max(Math.abs(r), Math.abs(c)); set(r0 + r, c0 + c, d !== 2 && d !== 4); }
  const at = ALIGN[v - 1];
  for (const r0 of at) for (const c0 of at) if (m[r0][c0] == null) for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) set(r0 + r, c0 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
  for (let i = 8; i < n - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const format = remainder(mask, 10, 0x537) ^ 0x5412; // level M is 00
  for (let i = 0; i < 15; i++) {
    const on = (format >> i) & 1;
    if (i < 6) set(i, 8, on); else if (i < 8) set(i + 1, 8, on); else if (i === 8) set(8, 7, on); else set(8, 14 - i, on);
    if (i < 8) set(8, n - 1 - i, on); else set(n - 15 + i, 8, on);
  }
  set(n - 8, 8, 1);
  if (v >= 7) { const info = remainder(v, 12, 0x1f25); for (let i = 0; i < 18; i++) { const on = (info >> i) & 1, a = Math.floor(i / 3), b = n - 11 + (i % 3); set(a, b, on); set(b, a, on); } }
  let k = 0;
  for (let right = n - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right = 5; // the dotted line
    for (let i = 0; i < n; i++) for (const c of [right, right - 1]) {
      const r = up ? n - 1 - i : i;
      if (m[r][c] != null) continue;
      const bit = k < words.length * 8 ? (words[k >> 3] >> (7 - (k & 7))) & 1 : 0;
      k++;
      m[r][c] = bit ^ (MASKS[mask](r, c) === 0 ? 1 : 0);
    }
  }
  return m;
}

/** How hard a pattern is to read: long runs, full squares, false corners, too dark or too light. */
function penalty(m) {
  const n = m.length, turned = m.map((_, c) => m.map((r) => r[c]));
  let p = 0, dark = 0;
  for (const g of [m, turned]) for (const row of g) {
    const s = row.join("");
    for (const run of s.match(/0{5,}|1{5,}/g) ?? []) p += run.length - 2;
    for (let i = 0; i + 11 <= n; i++) if (/^(10111010000|00001011101)/.test(s.slice(i, i + 11))) p += 40;
  }
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { dark += m[r][c]; if (r && c && m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1]) p += 3; }
  return p + 10 * Math.floor(Math.abs((dark / (n * n)) * 100 - 50) / 5);
}

/** The code of `text` as rows of 0 and 1 (1: dark), without its white border. `mask`: one of the eight patterns, else the easiest to read. */
export function qrCode(text, mask = null) {
  const bytes = [...new TextEncoder().encode(text)];
  const v = TOTAL.findIndex((t, i) => bytes.length + (i < 9 ? 2 : 3) <= t - ECC[i] * BLOCKS[i]) + 1;
  if (!v) throw new Error(`too long for the QR code: ${bytes.length} bytes`);
  const words = codewords(bytes, v);
  if (mask != null) return draw(words, v, mask);
  return MASKS.map((_, k) => draw(words, v, k)).map((m) => [penalty(m), m]).sort((a, b) => a[0] - b[0])[0][1];
}
