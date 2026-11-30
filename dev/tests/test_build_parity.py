"""R build (data-raw/build.R, run in webR) vs Python build: identical validation + resolved bank."""
import json, subprocess, sys, math
from pathlib import Path
import pandas as pd
ROOT = Path(__file__).resolve().parents[2]
items = pd.read_excel(ROOT / 'inst/extdata/question_bank.xlsx', sheet_name='items', dtype=str, keep_default_na=False, na_values=[])
cats = pd.read_excel(ROOT / 'inst/extdata/question_bank.xlsx', sheet_name='categories', dtype=str, keep_default_na=False, na_values=[])
items.to_csv(ROOT / 'dev/tests/_items.csv', index=False); cats.to_csv(ROOT / 'dev/tests/_cats.csv', index=False)
(ROOT / 'dev/tests/_build_parity.R').write_text('''
source("dev/simulate/r_env.R")
rd <- function(f) read.csv(f, colClasses = "character", na.strings = character(0), encoding = "UTF-8", check.names = FALSE)
v <- qs_validate_items(rd("dev/tests/_items.csv"), rd("dev/tests/_cats.csv"))
cat("ERRORS", length(v$errors), "\\n"); cat("WARNINGS", nrow(v$warnings), "\\n")
cat(qs_testwise_audit(v$rows), "\\n")
r <- v$rows[, c("id","status","category_id","category","topic","difficulty","difficulty_rank","type","n_options","options_json","answer_json","option_scores_json","irt_a","irt_b","irt_c","code","explanation")]
writeLines(enc2utf8(qs_to_json(lapply(r, I))), "dev/tests/_rows.json", useBytes = TRUE)
''')
p = subprocess.run(['node', 'dev/tests/webr_run.mjs', 'dev/tests/_build_parity.R', 'R', 'dev/simulate/r_env.R', 'dev/tests/mock_json.R', 'inst/extdata', 'dev/tests/_items.csv', 'dev/tests/_cats.csv', '--out=dev/tests/_rows.json'],
                   cwd=ROOT, capture_output=True, text=True)
for f in ['_items.csv', '_cats.csv', '_build_parity.R']: (ROOT / 'dev' / 'tests' / f).unlink()
out = p.stdout
print('\n'.join(l for l in out.splitlines() if not l.startswith('ROW'))); print(p.stderr[-2000:])
cols = json.loads((ROOT / 'dev/tests/_rows.json').read_text(encoding='utf-8')); (ROOT / 'dev/tests/_rows.json').unlink()
rrows = {cols['id'][i]: {k: cols[k][i] for k in cols} for i in range(len(cols['id']))}
py = pd.read_parquet(ROOT / 'inst/extdata/question_bank.parquet').set_index('id')
bad = 0
def same(a, b):
    if (a is None or (isinstance(a, float) and math.isnan(a))) and (b is None or (isinstance(b, float) and math.isnan(b))): return True
    return a == b
for iid, r in rrows.items():
    q = py.loc[iid]
    for k in ['status', 'category_id', 'category', 'topic', 'difficulty', 'type', 'code', 'explanation']:
        if not same(r[k], q[k] if not pd.isna(q[k]) else None): bad += 1; print('DIFF', iid, k, repr(r[k])[:60], repr(q[k])[:60]) if bad < 10 else None
    for k in ['difficulty_rank', 'n_options']:
        if int(r[k]) != int(q[k]): bad += 1; print('DIFF', iid, k, r[k], q[k])
    for k in ['irt_a', 'irt_b', 'irt_c']:
        if abs(float(r[k]) - float(q[k])) > 1e-9: bad += 1; print('DIFF', iid, k, r[k], q[k])
    for k in ['options_json', 'answer_json', 'option_scores_json']:
        a = json.loads(r[k]) if r[k] else None; b = json.loads(q[k]) if isinstance(q[k], str) else None
        if a != b: bad += 1; print('DIFF', iid, k, str(a)[:80], str(b)[:80]) if bad < 20 else None
print(f'compared {len(rrows)} items (python parquet has {len(py)}): {bad} differences')
sys.exit(0 if bad == 0 and len(rrows) == len(py) else 1)
