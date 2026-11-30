# quantskill: skills, measured.

Self-reported skill levels are generous, so a "7 out of 10" says little. **quantskill measures** what people
can actually do in twelve areas, in three groups:

- **Programming & Engineering:** R, SAS, Git, Shiny, Software Engineering (including pipelines and orchestration
  with Snakemake, {targets}, Make and Nextflow, and CI/CD), Internal Tools & Platform (Posit, Quarto, containers, pharmaverse)
- **Clinical & Regulatory:** CDISC Standards, Clinical Trials (including survival trial design and biomarkers),
  Trial Phases I–IV, PK/PD, ICH Guidelines
- **Collaboration:** Async Collaboration (troubleshooting, help requests and reprex, error mapping, async-first escalation)

It uses adaptive, auto-scored questions, **multi-step problem-solving scenarios** in every area, confidence stakes,
and a PDF report organised by skill category. Everything is reported as a **score from 0 to 10** with a margin of error.

It is an **R package**. One front-end ships three ways:

| Mode | How | Good for |
|---|---|---|
| **Shiny** | `quantskill::run_app()` / `quantskill_app()` | Team use: answer keys stay on the server; answers are graded, saved per session and archived server-side. |
| **Quarto** | `qs_export_quarto()` (or `inst/quarto/`) | Publishing with Quarto; edit the team's own guidance in markdown. |
| **Standalone HTML** | `qs_export_html()` (or `inst/html/quantskill.html`) | One offline file: email it, host it anywhere. |

![Landing page](man/figures/landing.jpeg)

**Videos** (in `media/`): a 30-second teaser (`QuantSkill_teaser_30s.mp4`) and a 60-second launch film with
voice-over (`QuantSkill_launch_60s.mp4`, with a captioned version and an `.srt`). Both are cut from real footage of the app.
See [`media/README.md`](media/README.md); the pipeline is in `dev/video/`.

---

<!-- taiga:begin -->
## Feature tour

| | | |
|---|---|---|
| ![Landing](docs/features/01-landing.jpg)<br>**Landing** | ![Adaptive question](docs/features/03-question.jpg)<br>**Adaptive question** | ![Multi-step scenario](docs/features/04-scenario.jpg)<br>**Multi-step scenario** |
| ![Results](docs/features/06-results.jpg)<br>**Results** | ![Team dashboard](docs/features/08-team-dashboard.jpg)<br>**Team dashboard** | ![Landing, dark](docs/features/02-landing-dark.jpg)<br>**Landing, dark** |

*Screenshots from the shipped front end, made by a script.* All 10 screenshots, with captions: [docs/DESIGN.md](docs/DESIGN.md).

### Delivery formats

| Format | Status | Entry point |
|---|---|---|
| Shiny | ✓ | `run_app()`, `quantskill_app()`, `app.R` |
| Quarto | ✓ | `qs_export_quarto()`, `inst/quarto/quantskill.qmd` |
| HTML | ✓ | `qs_export_html()`, `inst/html/quantskill.html` |

Design system: **Lumen** (cinematic, high-contrast, glass-driven), from the **taiga** R package in [`../taiga-design-system/`](../taiga-design-system/README.md): styleguide, requirements, tokens and the Shiny · Quarto · HTML delivery model (`taiga::taiga_guide()`, `taiga::taiga_export_html()`…). This project's page is [docs/DESIGN.md](docs/DESIGN.md).

<!-- taiga:end -->

## Install and run

```r
# from the source folder (or a .tar.gz built with R CMD build)
install.packages(c("shiny", "jsonlite", "nanoparquet"))      # nanoparquet is optional but recommended
install.packages(".", repos = NULL, type = "source")          # or remotes::install_local(".")

library(quantskill)
run_app(results_dir = "~/quantskill-results", admin_code = "change-me")
```

Development without installing: `pkgload::load_all(); run_app()`. Tests: `devtools::test()`.

### Deploy (Posit Connect, Shiny Server, shinyapps.io)

`app.R` in the package root is the deployment entry point:

```r
pkgload::load_all(".", export_all = FALSE, helpers = FALSE, attach_testthat = FALSE, quiet = TRUE)
quantskill::quantskill_app()
```

Deploy the folder (`rsconnect::deployApp()`), or install the package on the server and use
`library(quantskill); quantskill_app()` in a one-line `app.R`. Configure with environment variables:

| Variable | Meaning |
|---|---|
| `QUANTSKILL_RESULTS` | **Persistent** folder for sessions, results, PDFs and logs. On Connect, point it to storage that survives redeployments. |
| `QUANTSKILL_ADMIN_CODE` | Unlocks the server team view and the archive download. When unset, the team view is off. |
| `QUANTSKILL_BANK` | Optional: a folder with your own question bank (see `qs_build_bank()`). |
| `QUANTSKILL_SECURE` | `false` sends answer keys to the browser. Not recommended. |

---

## Nothing is lost when someone disconnects

In the Shiny app, persistence is **per assessment session and server-side**, with no dependence on the Shiny session.

1. When someone locks in their self-ratings, the assessment is registered on the server under its session id
   (`results/sessions/<id>.json`). They also get a **resume code** such as `K7QM-2DXP`.
2. **Every answer is graded and written to disk at once.** Each write merges with what is already there (two tabs
   never overwrite each other) and is atomic (temp file + rename). After every answer the browser also sends its
   copy of the session (`<id>.snapshot.json`), and keeps one in the browser.
3. A "Saved" indicator in the quiz shows the state (saving / saved / offline).

| What happens | What the app does |
|---|---|
| Short network drop | Shiny reconnects to the same server session (`session$allowReconnect(TRUE)` on Connect/Shiny Server). A banner shows while offline; on reconnection the browser re-attaches and the indicator turns green. |
| Page closed, browser crash, server restart | Reopen the app and press **Resume**. The browser re-attaches (`attach`) and the server reloads everything it graded from disk. |
| Another device | **Continue on another device** → enter the resume code. The server returns the saved session plus its own log of graded answers. Answers graded after the last snapshot (lost mid-flight) are recovered from that log. |
| Never comes back | The session stays `in_progress` in `qs_sessions()`, with progress and last activity, and can be resumed later. |
| Tampering | At the end the server re-scores from **its own** grading log and flags any mismatch (`verified = FALSE`). |

| Saved indicator and resume code | Continue on another device | Connection lost |
|---|---|---|
| ![resume code](man/figures/resume_code.jpeg) | ![continue](man/figures/continue_device.jpeg) | ![offline](man/figures/offline_banner.jpeg) |

Interviews are saved the same way, after every grade and note, to `results/interviews/<id>.json`.
The standalone HTML and Quarto modes have no server; they keep progress in the browser (localStorage)
and resume from the home page on the same device.

---

## Retrieving and archiving results (for the admin / test giver)

Everything is plain files in one folder (`QUANTSKILL_RESULTS`):

```
results/
  sessions/<id>.json              one per assessment: status, resume code, progress, every graded answer
  sessions/<id>.snapshot.json     the browser's last copy (used to resume)
  sessions/codes/<CODE>           resume code -> session id
  completed/<time>_<name>_<id>.json   finished result: browser payload + server block (re-scored 0-10 scores, problem solving, verified flag)
  interviews/<id>.json            interviews (plan, grades, notes, summary)
  pdf/*.pdf                       copy of every PDF report people downloaded
  responses.csv                   one row per graded answer of finished assessments (for item analysis)
  audit.log                       one JSON line per event: start, attach, resume, disconnect, finish, interview, admin
```

There are three ways to get at it:

1. **In the app:** *Team* → **Load from server** with the admin code. You get the dashboard, the reality-check scatter,
   the heatmap, CSV export, a team PDF (filter by team first) and **Download full archive (.tar.gz)**.
2. **From R on the server** (Connect: a scheduled Quarto/R Markdown report, or the console on Workbench):

   ```r
   library(quantskill)
   dir <- "/data/quantskill-results"
   qs_results(dir)            # one row per person x area: 0-10 score, range, level, self-rating, gap, problem solving
                              # qs_results(dir, "wide") for one row per person
   qs_sessions(dir)           # every assessment incl. unfinished ones: progress, resume code, connections
   qs_responses(dir)          # every graded answer (item analysis / recalibration)
   qs_interviews(dir)         # interviews: answers rated 0-5, interview score 0-10
   qs_audit(dir)              # event log
   qs_archive(dir, "quantskill-2026-Q1.tar.gz")              # everything + CSV exports in one file
   qs_archive(dir, "quantskill-2026-Q1.tar.gz", clean = TRUE) # ...then clear finished material (unfinished stays)
   ```
3. **Files:** back up the folder like any other data (rsync, storage snapshots). JSON and CSV, no database.

A worked example with 50 simulated people in 10 teams is in [`examples/simulated-cohort/`](examples/simulated-cohort/README.md).
It contains the server folder exactly as the app wrote it, the admin exports, the archive, the individual
PDFs and the team PDFs.

Results saved before version 2.3 (levels 1-5) are converted when they are read: the stored ability estimates give the
0-10 score exactly, and a 1-5 self-rating *v* becomes 2*v* − 1, the middle of its band (`scale = "upgraded"` in
`qs_results()`). The Team page and the history on the home page do the same.

![Team dashboard loaded from the server](man/figures/team_server.jpeg)

---

## What people experience

1. **Predict.** Before any question, each person rates themselves from 0 to 10 in each area, against concrete level
   descriptions. The rating is locked.
2. **Prove.** Adaptive questions (they get harder as you get them right), each locked in with a **confidence stake**
   (Guess ×1, Fairly sure ×2, Certain ×3, or "I don't know"). Half-way through each area comes a **multi-step
   scenario** that unfolds one locked decision at a time: a branch "14 commits behind devel" whose rebase stops on an
   `renv.lock` conflict, a SAS log with two notes to prioritise, a validator finding, a protocol and SAP that disagree,
   a colleague's "it's broken, can we call?". Streaks, badges, level reveals and confetti keep it fun.
3. **Report.** Reality-check radar (self vs measured, both 0–10), scores with 95% ranges, a **problem-solving score**
   with its facets, topic breakdown, calibration, "focus next", and **one PDF with a section per skill category**
   including a full question review (scenarios step by step).

![Question](man/figures/question.jpeg)
![A multi-step scenario](man/figures/scenario.jpeg)
![Results](man/figures/results.jpeg)

| PDF report: cover | PDF report: one section per skill category |
|---|---|
| ![PDF cover](man/figures/pdf_cover.jpeg) | ![PDF category page](man/figures/pdf_category.jpeg) |

Also included: **Interview mode** (scope, blocks per topic, seeded draw, extra questions, printable script, live rating
of each answer on a 0–5 rubric, keys 0–5, S to skip; area and overall scores 0–10; results PDF) and the **Team dashboard**
(import exported result files, or load them from the server; scores, gaps and problem solving per person and area).

## How skill is measured (short version)

| Ingredient | What it does |
|---|---|
| Auto-scored items | Single choice, select-all (hits − false alarms), ordering (pairwise concordance), situational judgement (expert-keyed partial credit) and multi-step scenarios (the mean of their steps, each step best-answer or partial credit). Nothing is self-graded. |
| 3PL IRT + EAP | Ability θ is re-estimated after each answer, so scores are comparable across people who saw different questions. |
| Adaptive selection | The next question comes from the most informative difficulty tier, rotating topics. Each item's difficulty comes from its nine-point rating (or a calibrated value). Half-way through an area a scenario is preferred, and every area includes at least one problem-solving item. |
| Score 0–10 | θ is mapped piecewise-linearly to 0–10; the levels are two-point bands whose edges are the old cut-points (θ −1.0 / −0.25 / 0.8 / 1.5): Novice 0–2, Developing 2–4, Proficient 4–6, Advanced 6–8, Expert 8–10. Each score has a 95% range. |
| Problem solving | Items tagged with a facet (`ps:errors`, `ps:ambiguity`, `ps:recovery`, `ps:troubleshooting`) and all scenarios are scored together across areas, on the same 0–10 scale, with a breakdown by facet. |
| Calibration | Certainty-based marking (+1/0, +2/−2, +3/−6) makes overconfidence visible; it never changes the score. |
| Interviews | Each answer is rated 0–5 (no answer, major gaps, partial, adequate, good, excellent); an area's interview score is 2 × the mean rating. |

In the simulated cohort, measured scores correlate strongly with the simulated true scores.
The exact figures are in the cohort README.

## The question bank

`inst/extdata/question_bank.xlsx` is the authoring workbook: **771 auto-scored questions (including 37 multi-step
scenarios with 107 steps) and 1,052 interview questions** (with expected responses), with dropdown validation, a README
sheet and a `difficulty_guide` sheet.

| Area | Group | Auto-scored (Easy / Moderate / Advanced) | Scenarios | Problem-solving items | Interview | Topics |
|---|---|---|---|---|---|---|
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

Problem-solving items include the scenarios. In version 2.3, Software Engineering gained **Pipelines & Orchestration**
(Snakemake rules, wildcards and DAGs, `MissingInputException`/`MissingOutputException`, {targets} and Make, Nextflow
`-resume`, orchestrators) and **CI/CD** (GitHub Actions, `R CMD check` in CI, build matrices, caches keyed on
`renv.lock`, secrets and forks, artifacts, pinning actions, deploying to Connect). Git gained internals, bisect, rerere,
submodules and recovery; Shiny gained UI, HTML dependencies and JavaScript input bindings; Clinical Trials gained
survival trial design and biomarkers and surrogate endpoints. Several of these were written from the reference books
listed in `dev/literature/README.md` (Pro Git, Granjon's *Outstanding User Interfaces with Shiny*, Wu's survival trial
design, Rabbee's biomarker book and Cook's introduction to clinical trials).

**Multi-step scenarios.** A scenario is a short situation that unfolds over two to four decisions. Each decision is
locked in before the situation moves on (so a later step cannot give away an earlier one), some steps have partial
credit, and the debrief explains the whole path. In the workbook a scenario is one row of type `scenario` (the
situation and debrief) plus one row of type `step` per decision, with ids `<scenario id>.1`, `.2`, …

**Difficulty ratings.** Every item has a tier (Easy / Moderate / Advanced) and a `difficulty_rating` on a nine-point
scale: `E-`, `E`, `E+`, `M-`, `M`, `M+`, `A-`, `A`, `A+`. The rating sets the item's starting IRT difficulty
(`irt_b`, tier ± 0.4 logits, from −1.65 to +1.65), so items spread across all five levels instead of sitting on three
points. A calibrated `irt_b` in the workbook always wins, so replace the expert ratings with estimates from
`qs_responses()` once you have data. The `difficulty_guide` sheet explains what each rating means.

To use your own version:

```r
file.copy(file.path(qs_bank_dir(), "question_bank.xlsx"), "my_bank.xlsx")  # edit in Excel
qs_build_bank("my_bank.xlsx", "my_bank")      # validates, writes parquet + JSON (+ a test-wiseness audit)
run_app(bank_dir = "my_bank")                 # or QUANTSKILL_BANK=my_bank
qs_export_html("quantskill.html", bank_dir = "my_bank")
```

The **Internal Tools & Platform** items are a *starter set* (Posit, Quarto, containers and package repositories,
pharmaverse, validated environments). Add your in-house tools. The CDISC items that used to be part of it now live in **CDISC Standards** (same ids).

Regulatory content (ICH, FDA, EMA, CDISC versions) changes over time. The items added in v2.2 and v2.3 are tagged
`source = "QuantSkill v2.2 seed"` / `"QuantSkill v2.3 seed"`, so subject-matter experts can filter them in the workbook
and review them before rollout.

### Adding many items at once (maintainers)

New content can be drafted in the small text format of `data-raw/seed/*.txt` (see `data-raw/seed/README.md`) and
merged into the workbook without touching existing rows:

```bash
python3 data-raw/update_bank.py            # dry run: what would be added, moved or updated
python3 data-raw/update_bank.py --write    # apply (add --sync-categories to refresh category rows)
python3 data-raw/audit_bank.py             # coverage per area, difficulty spread, length give-aways (incl. scenario steps), PDF-safe text
Rscript data-raw/build.R                   # or python3 data-raw/build.py: validate and rebuild the apps
```

## Package layout

```
DESCRIPTION, NAMESPACE, LICENSE   package metadata (License is a placeholder: set your terms)
R/                 run_app.R, ui.R, server.R (protocol: qs_handle), store.R (persistence), admin.R,
                   engine.R (grading + IRT), bank.R, build_bank.R, export.R, json.R
inst/app/www/      front-end (quantskill.js / .css) served by Shiny
inst/extdata/      question bank: xlsx (authoring), parquet (export), json (app bundle), categories
inst/html/         standalone app + page template;  inst/quarto/  Quarto document + includes
man/               documentation (man/figures: README images)
tests/testthat/    unit and protocol tests (R/JS engine parity, disconnect/resume, admin, build)
app.R              deployment entry point                        (ignored by R CMD build)
srcjs/             front-end sources                              (ignored by R CMD build)
data-raw/          seed files, bank seeding/updating/audit and the full build (build.R / build.py)  (ignored)
dev/               browser + webR test suite, cohort simulation, video pipeline (ignored)
examples/          demo results and the simulated cohort          (ignored)
media/             teaser + launch videos, captions, posters      (ignored; rebuilt by dev/video/make.py)
legacy/            the original interview-builder app             (ignored)
```

Front-end development: edit `srcjs/`, then `Rscript data-raw/build.R` (or `python3 data-raw/build.py`) regenerates
`inst/app/www`, `inst/html` and `inst/quarto`. The full development suite is `bash dev/tests/run_all.sh`.
It covers the build, parquet, engine simulation, package checks + testthat (run in webR), build parity,
a Shiny-mode cohort trial replayed through the R server, and browser end-to-end tests.

## Limitations

- Item difficulties are expert ratings (nine-point scale for the v2.2 and v2.3 items, tier defaults for the older ones).
  Re-estimate them from `qs_responses()` after 30–50 people. Scenarios enter the ability estimate as one item with
  fractional credit; their difficulty deserves a check against data too.
- The problem-solving score is based on fewer items than an area score (typically one or two per area), so read its
  range, not just the number.
- The clinical and regulatory items reflect guidance as written at the time (for example ICH E6(R3), E9(R1)) and should
  be reviewed by your subject-matter experts and when guidance changes.
- In the HTML and Quarto modes, answer keys are in the page source. Use Shiny when integrity matters.
- The package was verified with webR (base R in WebAssembly) plus a Shiny stand-in, and in Chromium against the real
  front-end. Run `devtools::check()` and a real `run_app()` once on your own R installation before deploying.
