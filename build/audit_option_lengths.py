"""List items whose correct option is the longest one (a test-wiseness give-away).

    python3 build/audit_option_lengths.py          # summary
    python3 build/audit_option_lengths.py list     # every affected item with its correct option and longest distractor
"""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import build as B
items, cats = B.read_workbook(B.XLSX)
rows, _, _ = B.validate_and_resolve(items, cats)
out = []
for r in rows:
    if r['type'] not in ('single', 'sjt') or r['status'] not in ('active', 'starter'): continue
    opts = json.loads(r['options_json']); ans = json.loads(r['answer_json'])[0]
    L = [len(o) for o in opts]
    others = sorted([l for i, l in enumerate(L) if i != ans], reverse=True)
    if L[ans] > others[0]:
        out.append((L[ans] / others[0], r['id'], opts[ans], opts[[i for i in range(len(L)) if i != ans and L[i] == others[0]][0]]))
out.sort(reverse=True)
mode = sys.argv[1] if len(sys.argv) > 1 else 'summary'
import collections
print('correct strictly longest:', len(out))
for thr in (1.0, 1.05, 1.1, 1.2, 1.3):
    print(f'  margin > {int((thr-1)*100):2d}%:', sum(1 for o in out if o[0] > thr))
if mode == 'list':
    for m, i, c, d in out:
        print(f'{m:.2f} {i}\n   C: {c}\n   D: {d}')
