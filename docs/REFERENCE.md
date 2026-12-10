# quantskill Reference Guide

Detailed documentation for deployment, crash-proof persistence, admin archiving, psychometric scoring, the 12-area question bank, custom authoring, package layout, and limitations.

---

## Deploying to Posit Connect, Shiny Server & shinyapps.io

`app.R` in the package root is the ready-to-deploy entry point:

```r
pkgload::load_all(".", export_all = FALSE, helpers = FALSE, attach_testthat = FALSE, quiet = TRUE)
quantskill::quantskill_app()
```

Deploy directly via `rsconnect::deployApp()`, or install the package on the server and use a one-line `app.R`: `library(quantskill); quantskill_app()`. Configure via environment variables:

| Variable | Purpose |
|---|---|
| `QUANTSKILL_RESULTS` | **Persistent** folder for sessions, completed results, PDFs, and logs (point to durable storage on Posit Connect) |
| `QUANTSKILL_ADMIN_CODE` | Unlocks the server Team view and archive download (team view stays disabled when unset) |
| `QUANTSKILL_BANK` | Optional path to a custom question bank built with `qs_build_bank()` |
| `QUANTSKILL_SECURE` | Set to `false` only to expose answer keys to the browser (not recommended) |

---

## Crash-Proof Session Persistence & Recovery

In Shiny mode, persistence is **per assessment session and server-side**, independent of the Shiny WebSocket session:

1. Locking in self-ratings registers `results/sessions/<id>.json` and issues a **resume code** (e.g., `K7QM-2DXP`).
2. **Every answer is graded and written atomically** (temp file + rename, merged so multiple tabs never overwrite each other), alongside a browser snapshot (`<id>.snapshot.json`) and a live **Saved / Saving / Offline** indicator.

| Failure Scenario | Recovery Behavior |
|---|---|
| Short network drop | Shiny auto-reconnects (`session$allowReconnect(TRUE)`), offline banner displays, browser re-attaches cleanly |
| Closed tab, crash, server restart | Reopen app and click **Resume** — server reloads all graded answers from disk |
| Switching devices | Click **Continue on another device** and enter the resume code; mid-flight answers are recovered from the server grading log |
| Abandoned session | Remains `in_progress` in `qs_sessions()` with progress and last activity for later resumption |
| Client tampering | Server re-scores from its own grading log upon completion and flags discrepancies (`verified = FALSE`) |

Interviews persist identically after every grade and note to `results/interviews/<id>.json`. Standalone HTML and Quarto modes persist locally via browser `localStorage`.

---

## Retrieving & Archiving Results

All state is stored as plain files under `QUANTSKILL_RESULTS` (no database required):

```
results/
  sessions/<id>.json                  status, resume code, progress, every graded answer
  sessions/<id>.snapshot.json         latest browser snapshot for resume
  sessions/codes/<CODE>               resume code -> session id lookup
  completed/<time>_<name>_<id>.json   browser payload + server-verified 0-10 scores & problem solving
  interviews/<id>.json                interview plan, 0-5 grades, notes, summary
  pdf/*.pdf                           archived copies of every downloaded PDF report
  responses.csv                       one row per graded answer of completed assessments (for item calibration)
  audit.log                           JSON-lines audit trail (start, attach, resume, disconnect, finish, interview, admin)
```

Retrieve results three ways:
1. **In-app Team Dashboard**: *Team* → **Load from server** with admin code → reality-check scatter, heatmap, CSV export, filtered team PDF, and **Download full archive (`.tar.gz`)**.
2. **Programmatically from R**:

```r
library(quantskill)
dir <- "/data/quantskill-results"

qs_results(dir)              # person x area: 0-10 score, 95% range, level, self-rating, gap, problem solving ("wide" supported)
qs_sessions(dir)             # all sessions including in-progress, resume codes & connection counts
qs_responses(dir)            # item-level graded answers for psychometric recalibration
qs_interviews(dir)           # interview ratings (0-5) & overall scores (0-10)
qs_audit(dir)                # structured event log
qs_archive(dir, "quantskill-2026-Q1.tar.gz")               # full backup + CSV exports
qs_archive(dir, "quantskill-2026-Q1.tar.gz", clean = TRUE) # archive and clear finished material (in-progress kept)
```

3. **Direct file backup**: Sync `QUANTSKILL_RESULTS` with `rsync` or storage snapshots.

*Pre-v2.3 results (levels 1–5) auto-upgrade on read (`scale = "upgraded"`): stored ability estimates map directly to 0–10, and 1–5 self-ratings convert via $2v - 1$.* See a complete 50-person, 10-team cohort example in [examples/simulated-cohort/](../examples/simulated-cohort/README.md).

---

## Psychometric Measurement Model

| Component | How It Works |
|---|---|
| **Auto-scored item types** | Single choice, select-all (hits − false alarms), ordering (pairwise concordance), situational judgement (expert-keyed partial credit), and multi-step scenarios (mean across locked steps) |
| **3PL IRT + EAP** | Ability $\theta$ is re-estimated after every item so scores remain comparable across examinees seeing different adaptive items |
| **Adaptive selection** | Picks the most informative difficulty tier while rotating topics; inserts a multi-step scenario mid-area and guarantees problem-solving coverage |
| **0–10 Score & Levels** | Piecewise-linear mapping from $\theta$ cut-points (−1.0 / −0.25 / 0.8 / 1.5) into 2-point bands: **Novice** (0–2), **Developing** (2–4), **Proficient** (4–6), **Advanced** (6–8), **Expert** (8–10), with 95% intervals |
| **Problem Solving** | Cross-area 0–10 score across all scenarios and items tagged `ps:errors`, `ps:ambiguity`, `ps:recovery`, `ps:troubleshooting` |
| **Confidence Calibration** | Certainty-based marking (`×1`: +1/0, `×2`: +2/−2, `×3`: +3/−6) exposes overconfidence without distorting the skill score |
| **Interview Mode** | Structured 0–5 rubric per answer (shortcuts `0`–`5`, `S` to skip); area score = $2 \times \text{mean rating}$ |

---

## Question Bank (12 Areas)

`inst/extdata/question_bank.xlsx` holds **771 auto-scored items (including 37 multi-step scenarios with 107 steps) and 1,052 interview questions** with expected responses, dropdown validation, README, and `difficulty_guide` sheets.

| Area | Group | Auto-scored (E / M / A) | Scenarios | Problem-Solving | Interview | Topics |
|---|---|---:|---:|---:|---:|---:|
| R Programming | Programming & Engineering | 96 (21 / 53 / 22) | 3 | 11 | 546 | 11 |
| SAS Programming | Programming & Engineering | 65 (15 / 35 / 15) | 3 | 16 | 18 | 9 |
| Git & Version Control | Programming & Engineering | 60 (12 / 31 / 17) | 3 | 16 | 63 | 7 |
| Shiny | Programming & Engineering | 59 (10 / 30 / 19) | 3 | 10 | 54 | 7 |
| Software Engineering | Programming & Engineering | 77 (18 / 39 / 20) | 4 | 14 | 258 | 6 |
| Internal Tools & Platform | Programming & Engineering | 35 (5 / 20 / 10) | 3 | 7 | 4 | 6 |
| CDISC Standards | Clinical & Regulatory | 59 (13 / 33 / 13) | 3 | 7 | 16 | 6 |
| Clinical Trials | Clinical & Regulatory | 82 (16 / 44 / 22) | 3 | 5 | 24 | 9 |
| Trial Phases I–IV | Clinical & Regulatory | 55 (10 / 31 / 14) | 3 | 6 | 15 | 6 |
| PK/PD | Clinical & Regulatory | 56 (8 / 28 / 20) | 3 | 6 | 18 | 7 |
| ICH Guidelines | Clinical & Regulatory | 49 (8 / 26 / 15) | 3 | 5 | 15 | 6 |
| Async Collaboration | Collaboration | 78 (14 / 42 / 22) | 3 | 25 | 21 | 9 |

### Difficulty Ratings & Customizing the Bank

Items carry a 9-point difficulty rating (`E-`, `E`, `E+`, `M-`, `M`, `M+`, `A-`, `A`, `A+`) mapping to starting IRT difficulties (`irt_b` from −1.65 to +1.65 logits). Empirically calibrated `irt_b` values always override expert ratings. Version 2.2/2.3 additions are tagged via `source = "QuantSkill v2.2 seed"` / `"QuantSkill v2.3 seed"` for SME review.

```r
file.copy(file.path(qs_bank_dir(), "question_bank.xlsx"), "my_bank.xlsx")
qs_build_bank("my_bank.xlsx", "my_bank")      # validates, audits test-wiseness, writes parquet + JSON
run_app(bank_dir = "my_bank")                 # or QUANTSKILL_BANK=my_bank
qs_export_html("quantskill.html", bank_dir = "my_bank")
```

Maintainers batch-authoring items via `data-raw/seed/*.txt`:

```bash
python3 data-raw/update_bank.py            # dry run
python3 data-raw/update_bank.py --write    # apply (--sync-categories to sync category rows)
python3 data-raw/audit_bank.py             # coverage, difficulty spread, length cues & PDF-safe text check
Rscript data-raw/build.R                   # or python3 data-raw/build.py: validate and rebuild all 3 targets
```

---

## Package Layout & Development

| Path | Contents |
|---|---|
| `R/` | `run_app.R`, `ui.R`, `server.R` (`qs_handle`), `store.R`, `admin.R`, `engine.R` (grading + IRT), `bank.R`, `build_bank.R`, `export.R`, `json.R` |
| `inst/app/www/` | Compiled Shiny front-end (`quantskill.js` / `.css`) |
| `inst/extdata/` | Authoring workbook (`xlsx`), exported `parquet`, app `json`, categories |
| `inst/html/`, `inst/quarto/` | Standalone HTML & Quarto delivery templates |
| `srcjs/`, `data-raw/` | Front-end sources, seed authoring & build scripts (`build.R` / `build.py`) |
| `tests/testthat/`, `dev/` | Unit/protocol tests (R/JS engine parity, disconnect/resume, admin) + `bash dev/tests/run_all.sh` (webR + Chromium E2E) |
| `examples/`, `media/` | 50-person simulated cohort & promotional videos ([media/README.md](../media/README.md)) |

---

## Limitations & Notes

- **Initial calibration**: Item difficulties start as expert ratings; recalibrate `irt_b` from `qs_responses()` after 30–50 examinees.
- **Problem-solving sample size**: Typically draws 1–2 items per area—always read the 95% confidence interval alongside the point score.
- **Regulatory currency**: ICH (e.g., E6(R3), E9(R1)) and CDISC items should be reviewed by SMEs as guidance evolves.
- **Client-side modes**: HTML and Quarto exports embed answer keys in page source; use Shiny mode when assessment integrity matters.
- **R installation check**: Verified via webR + Shiny stand-in and Chromium E2E; run `devtools::check()` and a live `run_app()` once on your target R environment before production deployment.
