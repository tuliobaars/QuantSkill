# quantskill 2.3.0

## Scores on a 0–10 scale

* Every score is now a **number from 0 to 10** with a 95% range: areas, the overall profile, self-ratings and the new
  problem-solving score. Ability θ is mapped piecewise-linearly; the five levels are two-point bands whose edges are the
  former cut-points (Novice 0–2, Developing 2–4, Proficient 4–6, Advanced 6–8, Expert 8–10), so a score and its level
  always agree. New `qs_score10()` and `qs_band()`; `qs_score_category()` returns `score`, `ciLow`, `ciHigh`, `level`,
  `levelName`, `bankPct`, `selfRating` and `gap`. The R server rounds exactly like the browser (half up).
* Self-ratings use an 11-point picker (0–10) with the level descriptions as bands. Gaps are in points; a gap within
  ±1 point counts as well judged.
* **Interview answers are rated 0–5** (no answer, major gaps, partial, adequate, good, excellent; keys 0–5, S skips)
  instead of correct/partial/wrong; an area's interview score is 2 × the mean rating (0–10). The script PDF has 0–5 boxes.
* Results saved before 2.3 (schema `quantskill/result@1`, levels 1–5) are converted exactly from their stored ability
  estimates wherever they are read (home page history, Team page, `qs_results()` with `scale = "upgraded"`); a 1–5
  self-rating *v* becomes 2*v* − 1. Old interviews count correct / partial / wrong as 5 / 2.5 / 0.
  New results use `quantskill/result@2` and `quantskill/interview@2`.
* `qs_results()` gains `score`, `ci_low`, `ci_high`, `level`, `level_name`, `problem_solving` and `scale` (the wide
  format has `<area>_score` instead of `<area>_level_value`); `qs_interviews()` gains `rated`, `mean_rating` and `score`.

## Problem solving in every area

* **Multi-step scenarios**: a new item type that unfolds over two to four locked decisions (some with partial credit),
  scored as the mean of its steps, with a step-by-step review in the feedback and the PDF. 37 scenarios (107 steps),
  three or four per area: a branch 14 commits behind `devel` with an `renv.lock` conflict during the rebase, divergent
  branches on `git pull`, a join warning, R vs SAS rounding, SAS missing values in `WHERE`, a Connect start-up failure
  and rollback, a CI time-zone failure and an R CMD check codoc mismatch, an outdated README build command, a Quarto
  render that only works in the IDE, XPT name limits, protocol vs SAP populations, IWRS stratification errors,
  confirmed vs unconfirmed ORR, NCA lambda z and AUC-method QC differences, expedited reporting clocks, a CAPA after a
  submitted CSR error, and async help requests.
* Items can be tagged with a **problem-solving facet** (`ps:errors`, `ps:ambiguity`, `ps:recovery`,
  `ps:troubleshooting`, in the new `tags` column). 128 items (including the scenarios) are tagged, in every area. The
  adaptive test prefers a scenario half-way through each area and makes sure each area has a problem-solving item;
  the results page, the PDF and the Team page show a problem-solving score (0–10) with its facets, and the server
  re-scores it (`problemSolving` in the server block, `problem_solving` in `qs_results()`).
* New badge: *Problem solver* (problem-solving score 7 or more).

## Question bank

* **771 auto-scored** (was 607) and **1,052 interview** questions (was 1,034).
* Software Engineering: **Pipelines & Orchestration** (Snakemake, {targets}, Make, Nextflow, orchestrators) and
  **CI/CD** (GitHub Actions, R CMD check, matrices, caches, secrets, artifacts, pinned actions, deployment).
* Git internals and recovery (Pro Git); Shiny UI, HTML dependencies and input bindings (Granjon); survival trial
  design (Wu), biomarkers and surrogate endpoints (Rabbee) and trial methodology (Cook) in Clinical Trials; Quarto,
  containers and more pharmaverse packages in Internal Tools & Platform; error messages and ambiguous or outdated
  instructions in every area. See `dev/literature/README.md`.
* Workbook: new types `scenario` and `step` and a `tags` column (Python and R builds, dropdowns, README sheet). Seed
  format: `=== <rating> scenario`, `--- step` blocks, `G: ps:<facet>` lines; `categories.TAGGED_ITEMS` tags existing items.
* The audit counts scenario steps in the option-length check, and the new items were balanced so that "pick the
  longest option" scores 25% against 26% by chance overall.

## Housekeeping

* Removed the stale v2.0 copies (`bank/`, `build/`, `src/`, `dist/`, `www/`, `quarto/`, old `tests/*.py`, macOS
  metadata); the full `interview_dataset.xlsx` now lives in `data-raw/` (it replaces a truncated copy).
* Reference PDFs live in `dev/literature/` and are not committed.
* Fixed: a selected self-rating in the shaded bands (0–1, 4–5, 8–10) was drawn white on white.
* `dev/screens.py` regenerates the README screenshots; the cohort simulation retries a person once after a browser
  timing flake, can re-run named people (`--rerun`), records the self-ratings in `profiles.csv`, and writes a
  thinned replay log (`_replay.jsonl`) so that the R replay stays fast.
* Tests: R/JS parity for scenario grading and the 0–10 scale, scenario build and validation tests, server grading of
  scenarios and problem-solving re-scoring, 0–5 interviews, upgraded legacy results; the browser test plays scenarios
  step by step; the cohort simulation covers all twelve areas.
* Demo results, the simulated cohort, screenshots and videos regenerated.

# quantskill 2.2.0

* **Six new skill areas**, grouped on the landing and set-up pages as *Programming & Engineering*,
  *Clinical & Regulatory* and *Collaboration*:
  SAS Programming, CDISC Standards, Clinical Trials, Trial Phases I–IV, PK/PD and ICH Guidelines.
  Each has 44–58 auto-scored questions across 5–8 topics, interview questions with expected responses
  (every topic supports full Easy + Moderate + Advanced interview blocks), self-rating level descriptions,
  an icon and a badge.
* **Async Collaboration expanded** with troubleshooting and self-unblocking, help requests and reprex, error mapping
  and triage, and async-first escalation (42 new auto-scored and 13 new interview questions; 73 and 21 in total).
* The question bank grows from 275 to **607 auto-scored** and from 923 to **1,034 interview** questions.
  Two original interview questions that had no expected response (G1S1077, G1S1401) now have one, so the bank
  validates without warnings.
* The Async Collaboration self-rating levels and tagline were reworded to cover troubleshooting and help requests,
  and the Internal Tools & Platform tagline no longer mentions CDISC.
* **Nine-point difficulty ratings** (`E-` … `A+`): a new `difficulty_rating` column in the workbook sets `irt_b`
  (tier ± 0.4 logits) unless a calibrated `irt_b` is given; the build checks that the rating matches the tier.
  New `difficulty_guide` sheet. Mirrored in `qs_build_bank()` (R) and `data-raw/build.py`.
* The CDISC items of *Internal Tools & Platform* moved to *CDISC Standards* (ids unchanged). Results recorded before
  the update keep their original category.
* Categories have an optional `group` column (passed to the app; used for quick selection and grouping).
* Front-end: icons for the new areas, denser hero orbit, grouped bento, group quick-select and "Clear" on the
  set-up page, SAS and SAS-log syntax highlighting (log lines wrap), completionist badge for "every area" (not a fixed six),
  PDF summary table on its own page when there are more than six areas, fixed overlapping labels in the team PDF.
* Authoring tools: `data-raw/update_bank.py` (incremental, idempotent merge of seed files into the workbook),
  `data-raw/audit_bank.py` (coverage, rating spread, longest/shortest-option cues, PDF-safe characters) and a shared
  `data-raw/bank_workbook.py`. `seed_bank.py` gains `--source` and `--out`.
* Version strings aligned (the front-end reported 2.0.0).
* Development suite: tests cover the twelve areas, rating validation and group quick-select; `run_all.sh`
  regenerates the R server's bank payload before the Shiny-mode trial (it used to reuse a stale file); the interview
  e2e test waits for the app instead of fixed sleeps; the engine simulation includes a nine-point rated pool.

# quantskill 2.1.0

* **R package structure**: `run_app()`, `quantskill_app()` (deployment), `qs_config()`, documented API,
  testthat suite, assets under `inst/`, sources in `srcjs/` and `data-raw/`, `app.R` for Connect.
* **Server-side persistence per assessment session**: every answer is graded and written to
  `results/sessions/<id>.json` immediately; browser snapshots; resume codes to continue on another device;
  automatic re-attach after reloads and reconnections (`session$allowReconnect(TRUE)`); answers lost
  mid-flight are recovered from the server log; disconnects recorded in `results/audit.log`.
* Interviews are saved on the server after every grade (`results/interviews/`).
* **Admin tools**: `qs_results()`, `qs_sessions()`, `qs_responses()`, `qs_interviews()`, `qs_audit()`,
  `qs_archive()`; archive download from the Team page for admins.
* Bank tools in the package: `qs_build_bank()`, `qs_export_html()`, `qs_export_quarto()`.
* Fixed: `qs_to_json()` wrote an invalid `{"":}` for empty named lists; numbers are written without padding.
* Simulated cohort of 50 people (`examples/simulated-cohort/`, generator in `dev/simulate/`).
* Promo videos in `media/`: a 30 s teaser and a 60 s launch film with voice-over, captions (SRT and burned-in
  versions) and posters. They are cut from deterministic 60 fps recordings of the real app, with original
  synthesised music. The pipeline is `dev/video/` (`python3 dev/video/make.py`), and a human voice-over can be dropped in.

# quantskill 2.0.0

* Adaptive, gamified assessment (HTML, Quarto, Shiny), interview mode, team dashboard, PDF reports,
  question bank with 275 auto-scored and 923 interview items, parquet export.
