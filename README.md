# quantskill: skills, measured.

**Stop relying on generous "7 out of 10" self-ratings. `quantskill` objectively measures what clinical programmers and biostatisticians can actually do across 12 areas—using 3PL IRT adaptive testing, unfolding multi-step scenarios, confidence stakes, and structured interviews.**

Every examinee receives a **0–10 score with a 95% confidence interval**, a self-vs-measured reality-check radar, a cross-area **problem-solving score**, and a sectioned **PDF report**. One R package ships the exact same front-end three ways: **Shiny Server**, **Quarto**, and **Single-File Offline HTML**.

![quantskill landing page](docs/features/01-landing.jpg)

---

## What It Measures (12 Areas · 3 Groups)

- **Programming & Engineering**: R, SAS, Git & Version Control, Shiny, Software Engineering (Snakemake, `{targets}`, Make, Nextflow, CI/CD), Internal Tools & Platform (Posit, Quarto, containers, pharmaverse)
- **Clinical & Regulatory**: CDISC Standards, Clinical Trials (survival design, biomarkers), Trial Phases I–IV, PK/PD, ICH Guidelines
- **Collaboration**: Async Collaboration (reprex, troubleshooting, error mapping, escalation)

Powered by **771 auto-scored questions** (including **37 unfolding multi-step scenarios** with 107 locked decisions) and **1,052 structured interview prompts** in an editable Excel workbook (`inst/extdata/question_bank.xlsx`).

---

## Why quantskill

- **Psychometrically Sound (3PL IRT + EAP)** — Questions adapt to each person's ability in real time, so scores are comparable even when two teammates see different items.
- **Real-World Problem Solving, Not Trivia** — Mid-way through every area, multi-step scenarios unfold one locked decision at a time (e.g., rebasing a branch behind `devel` on an `renv.lock` conflict, triaging SAS log notes, or resolving a protocol/SAP mismatch).
- **Confidence Calibration** — Certainty-based stakes (`Guess ×1`, `Fairly sure ×2`, `Certain ×3`, or *"I don't know"*) surface blind spots and overconfidence without distorting the core skill score.
- **Crash-Proof Server Persistence** — Every answer is graded and written atomically to disk. Browser crashes, network drops, or switching laptops recover instantaneously via a short resume code (`K7QM-2DXP`), with anti-tamper server re-scoring on finish.
- **Interview Mode & Team Analytics** — Run seeded, rubric-scored live interviews (`0–5` keys) and inspect whole cohorts via the Team Dashboard, reality-check scatter, heatmap, and one-click `.tar.gz` archives.

---

## Architecture

![How quantskill works](docs/images/architecture.svg)

---

## Experience & Outputs

### 1. Predict → Prove (Adaptive Questions & Unfolding Scenarios)

Examinees lock in concrete 0–10 self-ratings first, then face adaptive questions with confidence stakes and unfolding multi-step clinical/engineering scenarios.

| Adaptive Question & Confidence Stakes | Unfolding Multi-Step Scenario |
|---|---|
| ![Adaptive question](docs/features/03-question.jpg) | ![Multi-step scenario](docs/features/04-scenario.jpg) |

### 2. Report & Team Dashboard

Instant reality-check radar (self vs. measured), problem-solving facet breakdown, calibration insights, and an admin-gated Team Dashboard loaded straight from server storage.

| Individual Results & Radar | Server-Backed Team Dashboard |
|---|---|
| ![Results](docs/features/06-results.jpg) | ![Team dashboard](docs/features/08-team-dashboard.jpg) |

### 3. Sectioned Category PDF Reports

Every completed assessment generates a clean PDF with a dedicated section per skill category and full step-by-step scenario debriefs.

| PDF Report: Cover | PDF Report: Per-Category Deep-Dive |
|---|---|
| ![PDF cover](man/figures/pdf_cover.jpeg) | ![PDF category page](man/figures/pdf_category.jpeg) |

*See all screenshots (including Dark Mode and Cross-Device Resume) in the [Screenshot Gallery](docs/GALLERY.md) and promo videos in [media/README.md](media/README.md).*

---

## Delivery Formats

| Mode | Status | Entry Point | Best For |
|---|---|---|---|
| **Shiny** | Ready | `run_app()`, `quantskill_app()`, `app.R` | Teams & hiring: answer keys stay server-side; atomic resume & cohort archives |
| **Quarto** | Ready | `qs_export_quarto()`, `inst/quarto/quantskill.qmd` | Publishing with custom markdown guidance |
| **Offline HTML** | Ready | `qs_export_html()`, `inst/html/quantskill.html` | Single offline file: email or host anywhere |

Design system: **Lumen** (high-contrast, glass-driven), from the **taiga** design system ([docs/DESIGN.md](docs/DESIGN.md)).

---

## Quick Start

```r
install.packages(c("shiny", "jsonlite", "nanoparquet"))  # nanoparquet optional but recommended
install.packages(".", repos = NULL, type = "source")

library(quantskill)
run_app(results_dir = "~/quantskill-results", admin_code = "change-me")
```

Export portable versions or analyze server results from R:

```r
qs_export_html("quantskill.html")                 # standalone single-file HTML
qs_export_quarto("quantskill_site")               # Quarto site
qs_results("~/quantskill-results")                # tidy 0-10 scores, 95% intervals & gaps
qs_archive("~/quantskill-results", "cohort.tar.gz")
```

Development without installing: `pkgload::load_all(); run_app()`. Run unit tests with `devtools::test()` or the full suite (webR + Chromium E2E) via `bash dev/tests/run_all.sh`.

---

## Documentation

- **[Reference Guide](docs/REFERENCE.md)** — Posit Connect deployment, env vars, crash-proof resume mechanics, admin archiving, 3PL IRT methodology, full 12-area question bank breakdown, custom bank authoring, and limitations
- **[Screenshot Gallery](docs/GALLERY.md)** — Full visual tour including Dark Mode, Resume Codes, and Offline Banner
- **[Design System Notes](docs/DESIGN.md)** — Lumen design tokens and UI specifications
- **[Simulated 50-Person Cohort](examples/simulated-cohort/README.md)** — Complete worked server directory, archives, and team PDFs
- **[Videos](media/README.md)** — 30-second teaser and 60-second narrated launch film (with captions)
