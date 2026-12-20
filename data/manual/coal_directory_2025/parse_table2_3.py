import re, csv, sys
lines = open(sys.argv[1]).read().splitlines()
TYPES = r'(Prime Coking|Medium Coking|Semi Coking|Non Coking|High Sulphur|Total)'
pat = re.compile(r'^\s*(?P<pre>.*?)\s*' + TYPES + r'\s+(?P<rest>.*)$')
STATES = ['West Bengal', 'Jharkhand', 'Bihar', 'Madhya Pradesh', 'Chhattisgarh', 'Uttar Pradesh', 'Maharashtra', 'Odisha',
          'Andhra Pradesh', 'Telangana', 'Sikkim', 'Assam', 'Arunachal Pradesh', 'Meghalaya', 'Nagaland']
FIX = {'hokra': 'Umrer-Makardhokra', 'COALFIELDS Makum': 'Makum', 'phuk': 'Namchik-Namphuk', 'denguru': 'Balphakram-Pendenguru'}
state = field = None
acc, order = {}, []
for ln in lines:
    s = ln.strip()
    if s == 'Arunachal':
        state = 'Arunachal Pradesh'; continue
    m = pat.match(ln)
    if not m:
        continue
    pre, typ, rest = m.group('pre').strip(), m.group(2), m.group('rest').split()
    for st in STATES:
        if pre.startswith(st):
            state, pre = st, pre[len(st):].strip(); break
    if pre.startswith('Pradesh'):
        pre = pre[7:].strip()
    if typ == 'Total':
        continue
    if pre:
        field = FIX.get(pre, pre)
    vals = [float(x) for x in rest if re.match(r'^[\d.]+$', x)]
    if len(vals) == 3:  # Sohagpur MP semi coking 300-600: the PDF leaves "Proved" blank (state total: 0.00)
        vals = [0.0, *vals]
    p, i, f, t = vals[-4:]
    d = acc.setdefault((state, field), [0, 0, 0, 0])
    for k, v in enumerate((p, i, f, t)):
        d[k] += v
    if (state, field) not in order:
        order.append((state, field))
w = csv.writer(sys.stdout, lineterminator='\n')
w.writerow(['state', 'field', 'proved_mt', 'indicated_mt', 'inferred_mt', 'total_mt'])
for k in order:
    w.writerow([*k, *(f'{v:.2f}' for v in acc[k])])
print('TOTAL', round(sum(v[3] for v in acc.values()), 2), file=sys.stderr)
