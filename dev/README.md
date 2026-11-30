# Development tooling (not part of the built package)

```bash
cd dev/tests && npm install && cd ../..      # webR: runs the R code without a local R installation
pip install pandas openpyxl pyarrow pypdf pdfplumber playwright duckdb && playwright install chromium
bash dev/tests/run_all.sh                     # full suite (about 20 minutes)
```

| Path | What |
|---|---|
| `tests/check_package.R` | Static checks (DESCRIPTION, NAMESPACE, ASCII, Rd via `tools::checkRd`, usage vs formals) and the testthat suite through `testthat_shim.R` (webR). With a local R use `devtools::check()`. |
| `tests/mock_json.R` | Stand-in for jsonlite in webR (the real package uses jsonlite). |
| `tests/test_build_parity.py`, `tests/test_r_build.py` | R and Python builds produce identical banks, bundles and pages. |
| `tests/e2e_browser.py` | Browser end-to-end tests of the standalone HTML (0–10 self-ratings, scenarios step by step, problem-solving score, 0–5 interview ratings, PDFs). `--shots` keeps screenshots in `tests/_shots/`. |
| `tests/make_engine_fixtures.cjs` | Regenerates `tests/testthat/fixtures/engine_cases.json` from the JS engine (grading, scenarios, EAP, the 0–10 scale). |
| `tests/sim_engine.cjs` | Monte-Carlo check of the adaptive engine (level hit rates and mean error on the 0–10 scale). |
| `tests/simulate_team.cjs` | Writes the synthetic results in `examples/demo-results/` (schema `quantskill/result@2`). |
| `tests/test_parquet.py` | The parquet export is consistent (including scenarios and problem-solving tags) and readable by duckdb. |
| `simulate/cohort.py` | 50 synthetic people (10 teams, all twelve areas) in Chromium against the real front-end in Shiny mode; records every message. `--trial` runs the five connection events only. |
| `simulate/replay.R` | Replays the recording through the real server (`qs_handle()`) and runs the admin tools. |
| `simulate/team_reports.py`, `simulate/summarise.py` | Team PDFs through the Team page (admin flow) and the cohort README. |
| `make_man.py` | Writes `man/*.Rd` (mirrors the roxygen comments; run `devtools::document()` if roxygen2 is available). |

Question bank authoring (in `data-raw/`, see `data-raw/seed/README.md`):

| Path | What |
|---|---|
| `update_bank.py` | Merges new items from `seed/*.txt` into `inst/extdata/question_bank.xlsx` (dry run by default; `--write`, `--sync-categories`). Idempotent. |
| `audit_bank.py` | Read-only audit: validation, coverage per area and difficulty rating, longest/shortest-option cues, characters the PDF cannot print. |
| `bank_workbook.py` | Shared seed parser and workbook writer used by `seed_bank.py` and `update_bank.py`. |
| `categories.py` | Category metadata (labels, groups, colours, self-rating levels), `MOVED_ITEMS`, `TAGGED_ITEMS` (problem-solving facets on existing items) and the rating scale. |

Regenerate the example cohort:

```bash
node dev/tests/webr_run.mjs dev/simulate/make_init.R dev/simulate/r_env.R dev/tests/mock_json.R R inst/extdata \
  --out=dev/simulate/_init.json                # the R server's secure bank payload, served during the run
python3 dev/simulate/cohort.py --users 50 --workers 4
node dev/tests/webr_run.mjs dev/simulate/replay.R dev/simulate/r_env.R dev/tests/mock_json.R R inst/extdata \
  dev/simulate/_replay.jsonl --outdir=examples/simulated-cohort/server-results \
  --outdir=examples/simulated-cohort/admin-exports --outdir=examples/simulated-cohort/archive
python3 dev/simulate/team_reports.py && python3 dev/simulate/summarise.py
python3 dev/screens.py                         # README screenshots (man/figures, docs/screenshots)
```
