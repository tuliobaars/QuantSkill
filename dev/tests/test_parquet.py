"""The exported parquet is self-consistent and readable by independent engines (pyarrow, duckdb)."""
import json, sys
from pathlib import Path
import pyarrow.parquet as pq
ROOT = Path(__file__).resolve().parents[2]
path = ROOT / 'inst' / 'extdata' / 'question_bank.parquet'
t = pq.read_table(path); df = t.to_pandas()
fails = []
def check(c, m): print(('  ok   ' if c else '  FAIL ') + m); (None if c else fails.append(m))
check(t.num_rows == len(df) > 1000, f'{t.num_rows} rows')
check(df['id'].is_unique, 'ids are unique')
check(set(df['type']) <= {'single', 'multi', 'order', 'sjt', 'open', 'scenario'}, 'types valid (step rows are folded into their scenario)')
check(set(df['difficulty']) == {'Easy', 'Moderate', 'Advanced'}, 'difficulties valid')
import pandas as pd
cats = pd.read_excel(ROOT / 'inst' / 'extdata' / 'question_bank.xlsx', sheet_name='categories', dtype=str)
cat_ids = set(cats['category_id'].dropna())
check(set(df['category_id']) == cat_ids, f'{len(cat_ids)} categories, all with items')
check(set(df['difficulty_rank'].dropna().astype(int)) == {1, 2, 3}, 'difficulty ranks 1-3')
auto_b = df[df.auto_gradable]
check(auto_b['irt_b'].between(-1.7, 1.7).all() and auto_b['irt_b'].nunique() >= 9, 'irt_b within the nine-point rating scale')
auto = df[df.auto_gradable]
ok = True
for _, r in auto.iterrows():
    opts, ans = json.loads(r.options_json), json.loads(r.answer_json)
    if r.type == 'scenario':
        good = (len(opts) == len(ans) == r.n_options >= 2 and 0 < r.irt_c < 1 and all(
            len(st['options']) >= 2 and 0 <= k['best'] < len(st['options']) and st['prompt'] and
            (k['scores'] is None or (len(k['scores']) == len(st['options']) and max(k['scores']) == 1))
            for st, k in zip(opts, ans)))
        if not good: ok = False; print('   bad scenario', r.id)
        continue
    if len(opts) != r.n_options or not all(0 <= a < len(opts) for a in ans): ok = False; print('   bad', r.id)
    if r.type == 'order' and sorted(ans) != list(range(len(opts))): ok = False
    if r.type == 'sjt' and len(json.loads(r.option_scores_json)) != len(opts): ok = False
check(ok, f'{len(auto)} auto-scored items (incl. {int((auto.type == "scenario").sum())} scenarios): options/answers/scores consistent')
ps = df[df['tags'].fillna('').str.contains('ps:')]
check(ps['category_id'].nunique() == len(cat_ids) and set(ps.loc[ps.type == 'scenario', 'category_id']) == cat_ids,
      f'{len(ps)} problem-solving items, with scenarios, in every category')
check(df.loc[~df.auto_gradable, 'expected_response'].notna().mean() > 0.99, 'open items carry expected responses')
md = t.schema.metadata
mcats = json.loads(md[b'quantskill.categories'])
check(b'quantskill.bank_version' in md and len(mcats) == len(cat_ids) and all(c.get('group') for c in mcats),
      'schema metadata: version + categories (with groups)')
try:
    import duckdb
    n = duckdb.sql(f"select count(*) from read_parquet('{path}') where auto_gradable").fetchall()[0][0]
    check(n == len(auto), f'duckdb reads the file ({n} auto items)')
except ImportError:
    print('  skip duckdb not installed')
print(df.groupby(['category_id', 'type']).size().unstack(fill_value=0).to_string())
sys.exit(1 if fails else 0)
