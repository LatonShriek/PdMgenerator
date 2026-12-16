#!/usr/bin/env python3
# Ogni categoria semantica del Fascicolo deve avere almeno il DOPPIO delle parole richieste, non rare:
# >= 2N esemplari con frequenza d'uso Zipf >= 2.5, di cui almeno N con Zipf >= 3.0 (N = richieste della settimana).
# Serve: pip install wordfreq. Uso: python3 tools/audit-categorie.py   (esce con errore se qualcosa non passa)
# L'appartenenza delle parole alla categoria è scritta a mano in tools/categorie-esemplari.txt.
import re, sys, pathlib
from wordfreq import zipf_frequency
root = pathlib.Path(__file__).resolve().parent.parent
src = (root / 'js/engine/engine.js').read_text(encoding='utf-8')
body = src[src.index('const CATEGORY_POOL = {'):]
body = body[:body.index('\n};')]
pool = {int(w): [x.replace('\\u2019', '\u2019') for x in re.findall(r"'([^']+)'", l)] for w, l in re.findall(r"^\s*(\d+): \[(.*)\],?$", body, re.M)}
ex = {}
for line in (root / 'tools/categorie-esemplari.txt').read_text(encoding='utf-8').splitlines():
    if ':' in line and not line.startswith('#'):
        name, words = line.split(':', 1)
        ex[name] = list(dict.fromkeys(w.strip() for w in words.split(',') if w.strip()))
bad = 0
for week in sorted(pool):
    n = min(8, max(5, 5 + week // 4))
    for c in pool[week]:
        z = [zipf_frequency(w, 'it') for w in ex.get(c, [])]
        usable, common = sum(v >= 2.5 for v in z), sum(v >= 3.0 for v in z)
        if usable < 2 * n or common < n:
            bad += 1
            print(f'settimana {week} | {c} | usabili {usable}/{2*n} | frequenti {common}/{n}')
    print(f'# settimana {week}: {len(pool[week])} categorie', file=sys.stderr)
sys.exit(1 if bad else 0)
