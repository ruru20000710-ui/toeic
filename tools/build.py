"""Assemble day files from content batches, validate, write site/data/*.json."""
import json, glob, importlib.util, sys, re, os
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
from collections import Counter

OLD = json.load(open(os.path.join(HERE, 'content', 'days_001_003_base.json'), encoding='utf-8'))
def load(p):
    spec = importlib.util.spec_from_file_location(p, p); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m

mods = [load(p) for p in sorted(glob.glob(os.path.join(HERE, 'content', 'b[0-9]*.py')))]
EXTRA = {}; DAYS = []
for m in mods:
    EXTRA.update(getattr(m, 'EXTRA', {})); DAYS += getattr(m, 'DAYS', [])

def W(a): return dict(zip(['w','kk','pos','zh','ex','exZh','col'], a))
def Q(a, i): d = dict(zip(['part','pid','q','opts','ans','focus','zh','exp','why'], a)); d['id'] = 'q%d' % i; return d

days = []
for i, b in enumerate(OLD['BANK']):
    n = i + 1; ex = EXTRA[n]
    words = [{k: w[k] for k in ['w','kk','pos','zh','ex','exZh','col']} for w in b['words']] + [W(w) for w in ex['words']]
    qs = [dict(part=q['part'], pid=q.get('pid',''), q=q['q'], opts=q['opts'], ans=q['ans'], focus=q['focus'], zh=q['zh'], exp=q['exp'], why=q['why']) for q in b['qs']]
    p2 = [q for q in qs if q['part']==2]; p5 = [q for q in qs if q['part']==5]; p7 = [q for q in qs if q['part']==7]
    add = [Q(a,0) for a in ex['qs']]
    qs = p2 + [q for q in add if q['part']==2] + p5 + [q for q in add if q['part']==5] + p7 + [q for q in add if q['part']==7]
    for j, q in enumerate(qs): q['id'] = 'q%d' % (j+1)
    days.append(dict(n=n, grammar=b['grammar'], words=words, passages=b['passages'], qs=qs))
for d in DAYS:
    g = d['grammar']; g['examples'] = [dict(en=e[0], zh=e[1]) for e in g['examples']]
    days.append(dict(n=d['n'], grammar=g, words=[W(w) for w in d['words']],
                     passages=[dict(id=p[0], part=p[1], text=p[2]) for p in d['passages']],
                     qs=[Q(a, j+1) for j, a in enumerate(d['qs'])]))
days.sort(key=lambda d: d['n'])

# ---- balance answer positions (rotate options + their explanations together) ----
import hashlib
cnt = Counter()
for d in days:
    for q in d['qs']:
        if q['part'] == 2 or re.search(r'\([A-D]\)', q['exp'] + ''.join(q['why'])): continue
        no = len(q['opts']); h = int(hashlib.md5((str(d['n']) + q['q']).encode()).hexdigest(), 16)
        low = min(cnt[i] for i in range(no)); cands = [i for i in range(no) if cnt[i] == low]
        t = cands[h % len(cands)]; k = (q['ans'] - t) % no
        q['opts'] = q['opts'][k:] + q['opts'][:k]; q['why'] = q['why'][k:] + q['why'][:k]; q['ans'] = t; cnt[t] += 1

# ---- validate ----
err = []
seen = Counter(); stems = Counter(); tags = Counter()
for d in days:
    n = d['n']
    if len(d['words']) != 10: err.append(f'D{n}: {len(d["words"])} words')
    if len(d['qs']) != 10: err.append(f'D{n}: {len(d["qs"])} qs')
    tags[d['grammar']['tag']] += 1
    for w in d['words']:
        seen[w['w'].lower()] += 1
        if not re.fullmatch(r'\[[^\]]+\]', w['kk']): err.append(f'D{n} kk {w["w"]}: {w["kk"]}')
        for k in ['pos','zh','ex','exZh']:
            if not w.get(k): err.append(f'D{n} {w["w"]} missing {k}')
    pids = {p['id'] for p in d['passages']}
    for q in d['qs']:
        stems[q['q'] if q['part'] not in (6,) else f'{n}{q["q"]}'] += 1
        no = len(q['opts'])
        if q['part'] == 2 and no != 3: err.append(f'D{n} {q["id"]} P2 opts {no}')
        if q['part'] != 2 and no != 4: err.append(f'D{n} {q["id"]} opts {no}')
        if not 0 <= q['ans'] < no: err.append(f'D{n} {q["id"]} ans')
        if len(q['why']) != no: err.append(f'D{n} {q["id"]} why {len(q["why"])}/{no}')
        elif not q['why'][q['ans']].startswith('✔') or sum(w.startswith('✔') for w in q['why']) != 1: err.append(f'D{n} {q["id"]} ✔ mismatch')
        if q['part'] in (6,7) and q['pid'] not in pids: err.append(f'D{n} {q["id"]} pid')
        if q['part'] == 5 and '____' not in q['q']: err.append(f'D{n} {q["id"]} no blank')
    for p in d['passages']:
        if p['part'] == 6:
            for k in (1,2,3):
                if f'--[{k}]--' not in p['text']: err.append(f'D{n} passage missing [{k}]')
dup = [w for w, c in seen.items() if c > 1]; dups = [s for s, c in stems.items() if c > 1 and not s.startswith(('What is','Blank'))]
if dup: err.append('dup words: ' + ', '.join(dup))
if dups: err.append('dup stems: ' + ' | '.join(dups))
if [t for t, c in tags.items() if c > 1]: err.append('dup tags')
ns = [d['n'] for d in days]
if ns != list(range(1, len(days)+1)): err.append(f'day numbers {ns}')
ansdist = Counter(q['ans'] for d in days for q in d['qs'] if q['part']!=2)
print('days', len(days), 'words', sum(seen.values()), 'answer positions', dict(ansdist))
if err: print('\n'.join(err)); sys.exit(1)

# ---- merge every LESSONS_PER_DAY lessons into one study day (30 words, 3 grammar topics) ----
# Question ids keep the lesson number (L4q3), so saved progress survives.
LESSONS_PER_DAY = 3
if len(days) % LESSONS_PER_DAY:
    print(f'{len(days)} lessons: not a multiple of {LESSONS_PER_DAY}'); sys.exit(1)
lessons, days = days, []
for s in range(0, len(lessons), LESSONS_PER_DAY):
    grp = lessons[s:s+LESSONS_PER_DAY]; qs = []
    for l in grp:
        pre = 'L%d' % l['n']
        for p in l['passages']: p['id'] = pre + p['id']
        for q in l['qs']:
            q['id'] = pre + q['id']
            if q['pid']: q['pid'] = pre + q['pid']
        qs += l['qs']
    qs.sort(key=lambda q: q['part'])  # stable: lesson order is kept within a part
    days.append(dict(n=len(days)+1, grammar=[l['grammar'] for l in grp], words=[w for l in grp for w in l['words']],
                     passages=[p for l in grp for p in l['passages']], qs=qs))

# ---- write in 30-day files ----
files = []
for s in range(0, len(days), 30):
    chunk = days[s:s+30]; f = 'days-%03d-%03d.json' % (chunk[0]['n'], chunk[-1]['n'])
    json.dump(chunk, open(os.path.join(ROOT, 'data', f), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    files.append(f)
for old in glob.glob(os.path.join(ROOT, 'data', 'days-*.json')):
    if os.path.basename(old) not in files: os.remove(old)
json.dump({'files': files, 'days': len(days)}, open(os.path.join(ROOT, 'data', 'manifest.json'), 'w', encoding='utf-8'), ensure_ascii=False)
print('wrote', files)
