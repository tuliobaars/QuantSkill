# QuantSkill: design and delivery

QuantSkill belongs to the **Lumen** framework (cinematic, high-contrast, glass-driven) of the Taiga design system. Its dialect: **Daylight glass**.

- Framework styleguide: [`../../taiga-design-system/inst/guides/lumen/STYLEGUIDE.md`](../../taiga-design-system/inst/guides/lumen/STYLEGUIDE.md) (in R: `taiga::taiga_guide("lumen-styleguide")`)
- Requirements for new projects: [`../../taiga-design-system/inst/guides/lumen/REQUIREMENTS.md`](../../taiga-design-system/inst/guides/lumen/REQUIREMENTS.md)
- Delivery model (Shiny · Quarto · HTML): [`../../taiga-design-system/inst/guides/DELIVERY_MODEL.md`](../../taiga-design-system/inst/guides/DELIVERY_MODEL.md)
- Extracted tokens: [`../../taiga-design-system/inst/extdata/tokens/QuantSkill.json`](../../taiga-design-system/inst/extdata/tokens/QuantSkill.json) (in R: `taiga::taiga_extracted("QuantSkill")`), contrast: [`contrast.md`](../../taiga-design-system/inst/extdata/tokens/contrast.md)

## Look

Light by default (`#fbfbfd`, text `#1d1d1f`, accent `#0071e3`) with a true-black dark theme; drifting colour blobs, glass cards and navigation (`blur(20px) saturate(160–180%)`), pill buttons, display type `clamp(52px, 9.2vw, 112px)` at −.045em, per-area category colours, gamified feedback (XP, streaks, badges, confetti).

| | |
|---|---|
| Where the look lives | `srcjs/css/quantskill.css` (source) → `inst/app/www/`, `inst/html/`, `inst/quarto/` (built by `data-raw/build.{R,py}`) |
| Token scope | `.qs` |
| Custom properties | 75 |
| `backdrop-filter` / gradients / keyframes | 18 / 33 / 26 |
| Font stacks | `var(--font)`, `var(--mono)` |
| Component namespaces (most used) | `qs`, `is`, `tk`, `b3`, `shiny`, `b1`, `b2`, `outer` |

## Feature screenshots

Captured from the app's own shipped front end (inst/html/quantskill.html (standalone build of srcjs/)), driven in Chromium at 1440 × 900 and 2× DPR.

Files: `docs/features/*.jpg` (2880 × 1800), with titles, captions and provenance in `docs/features/manifest.json`. Regenerate: `python3 taiga-design-system/tools/screens/quantskill.py`.

| | |
|---|---|
| ![Landing](features/01-landing.jpg)<br>**Landing**: Hero with the twelve skill areas orbiting the headline; glass nav, drifting colour blobs. | ![Landing, dark](features/02-landing-dark.jpg)<br>**Landing, dark**: The same page in the true-black dark theme. |
| ![Adaptive question](features/03-question.jpg)<br>**Adaptive question**: An adaptive R question with code, answered with a confidence stake (low / mid / high). | ![Multi-step scenario](features/04-scenario.jpg)<br>**Multi-step scenario**: A Git scenario: each decision is locked in before the situation moves on. |
| ![Scenario debrief](features/05-feedback.jpg)<br>**Scenario debrief**: Feedback after the last decision: the whole path explained, with partial credit. | ![Results](features/06-results.jpg)<br>**Results**: Predicted vs measured on a 0-10 scale with a margin of error, per skill area. |
| ![Results by area](features/07-results-areas.jpg)<br>**Results by area**: Area scores, problem-solving scores and the reality-check view. | ![Team dashboard](features/08-team-dashboard.jpg)<br>**Team dashboard**: 47 completed assessments from the simulated cohort: self-rating vs measured, per person and area. |
| ![Interview mode](features/09-interview.jpg)<br>**Interview mode**: Live interview: questions with expected responses and a 0-5 rubric per answer. | ![PDF report](features/10-pdf-report.jpg)<br>**PDF report**: Cover of the PDF report, organised by skill category. |

## Delivery formats: Shiny · Quarto · HTML

Every Taiga project specifies the triple-format delivery model (one front end, three hosts). Status for QuantSkill:

| Format | Status | Entry point | What it gives |
|---|---|---|---|
| Shiny | ✓ shipped | `run_app()`, `quantskill_app()`, `app.R` | Answer keys stay on the server; answers graded, saved per session and archived; resume codes. |
| Quarto | ✓ shipped | `qs_export_quarto()`, `inst/quarto/quantskill.qmd` | The same front end inside a document; the team's own guidance in markdown. |
| HTML | ✓ shipped | `qs_export_html()`, `inst/html/quantskill.html` | One offline file; answer keys are in the page source (use Shiny when integrity matters). |

Capability matrix:

| Capability | Shiny | Quarto | HTML |
|---|---|---|---|
| Runs without a server | – | ✓ | ✓ |
| Server-side computation / secrets | ✓ | – | – |
| Persistence across sessions and devices | ✓ | browser only | browser only |
| Author commentary around the tool | – | ✓ | – |
| Works offline / e-mailable | – | with `embed-resources` | ✓ |

