# Reference literature

The PDFs in this folder are the reference books used to draft part of the v2.3 question bank. They are **not**
part of the repository (`dev/literature/*.pdf` is in `.gitignore`); keep your own licensed copies here.

| Book | Used for (v2.3 seed items) |
|---|---|
| Scott Chacon and Ben Straub, *Pro Git* (2nd ed., Apress, CC BY-NC-SA 3.0) | Git internals (objects, annotated tags, reflog, `HEAD^2`), `-s ours` vs `-X ours`, rerere, bisect, submodules, unrelated histories, `.gitignore` on tracked files; the Git scenarios (`data-raw/seed/git.txt`, `scenarios.txt`) |
| David Granjon, *Outstanding User Interfaces with Shiny* (CRC Press, 2022) | Shiny UI, HTML and dependencies: `tags`, `www/`, `htmlDependency()`, bslib themes, custom input bindings (`subscribe`, `receiveMessage`, `getRatePolicy`), `renderUI()` vs update functions, `shiny:connected` (`data-raw/seed/shiny.txt`) |
| Jianrong Wu, *Statistical Methods for Survival Trial Design* (CRC Press, 2018) | Survival trial design: events drive the sample size, Kaplan–Meier median and censoring, loss to follow-up, non-proportional hazards and delayed effects, RMST, cure models, competing risks (`data-raw/seed/clinical.txt`) |
| Nusrat Rabbee, *Biomarker Analysis in Clinical Trials with R* (CRC Press, 2020) | Biomarkers and surrogate endpoints: prognostic vs predictive, diagnostic accuracy, enrichment and stratified designs, multiplicity, cut-point selection, Prentice criteria, meta-analytic surrogacy (`clinical.txt`) |
| Jonathan A. Cook, *An Introduction to Clinical Trials* (Oxford University Press, 2023) | Explanatory vs pragmatic trials and PRECIS-2, restricted randomisation, baseline testing, pilot and feasibility studies, missing data, CONSORT, RoB 2 (`clinical.txt`) |

Items were written in our own words from the concepts in these books (no text is copied), and carry
`source = "QuantSkill v2.3 seed"` in the workbook so that subject-matter experts can review them.
