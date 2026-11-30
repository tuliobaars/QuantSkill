#!/usr/bin/env bash
# QuantSkill development test suite (run from the package root).
# Needs: python3 (pandas, openpyxl, pyarrow, pypdf, playwright + chromium), node >= 18 and
# `npm install` in dev/tests (webR: R compiled to WebAssembly, so no local R is required).
# With a local R you can also run: Rscript -e 'devtools::test()' and R CMD check.
set -euo pipefail
cd "$(dirname "$0")/../.."
W="node dev/tests/webr_run.mjs"
step() { printf '\n\033[1m== %s\033[0m\n' "$1"; }
step "1. Build: validate bank, export parquet, assemble Shiny / HTML / Quarto assets"; python3 data-raw/build.py
step "2. Parquet export";                                   python3 dev/tests/test_parquet.py
step "3. Adaptive engine simulation";                       node dev/tests/sim_engine.cjs | grep -E "pool|n=|Personas|perfect|wrong|easy"
step "4. Package checks + testthat suite (webR)";           $W dev/tests/check_package.R DESCRIPTION NAMESPACE R man tests inst dev/tests/mock_json.R dev/tests/testthat_shim.R | tee /tmp/qs_check.log | grep -E "==|PROBLEM|FAIL|ERRO|TESTS|STATIC"
grep -q "STATIC PROBLEMS: 0" /tmp/qs_check.log && grep -q " 0 failed, 0 errors" /tmp/qs_check.log
step "5. R validation == Python build, and data-raw/build.R == data-raw/build.py (webR)"
python3 dev/tests/test_build_parity.py
python3 dev/tests/test_r_build.py
step "6. Shiny mode: the R server's bank payload for the current bank (webR) ..."
$W dev/simulate/make_init.R dev/simulate/r_env.R dev/tests/mock_json.R R inst/extdata --out=dev/simulate/_init.json | grep -E "init written"
step "   ... trial cohort (reload, device switch, blip, abandon) ..."; python3 dev/simulate/cohort.py --trial --workers 5
step "   ... replayed through the real R server (webR)";   $W dev/simulate/replay.R R inst/extdata dev/simulate/r_env.R dev/tests/mock_json.R dev/simulate/_trial/_replay.jsonl \
     --env=QS_REPLAY_LOG=dev/simulate/_trial/_replay.jsonl --env=QS_REPLAY_OUT=dev/simulate/_trial/server --env=QS_REPLAY_EXPORTS=dev/simulate/_trial/exports \
     --env=QS_REPLAY_ARCHIVE=dev/simulate/_trial/archive | tee /tmp/qs_replay.log | grep -E "messages by kind|failures|admin exports"
grep -q "failures: 0 | finished: 4 | verified: 4" /tmp/qs_replay.log
step "7. Browser end-to-end (standalone HTML)";             python3 dev/tests/e2e_browser.py
rm -rf dev/simulate/_trial
printf '\n\033[1;32mAll test steps passed.\033[0m\n'
