# Simulated cohort: 50 people, 10 teams, 12 skill areas

Synthetic people (names are invented) who took the assessment **in Shiny mode**: the real front-end in Chromium, and every message replayed through the real R server code (`qs_handle()`), so `server-results/` is exactly what the app writes on a server. All scores are on the 0-10 scale (levels are two-point bands: Novice 0-2, Developing 2-4, Proficient 4-6, Advanced 6-8, Expert 8-10). Regenerate with `dev/simulate/` (see the package README).

| | |
|---|---|
| People | 50 in 10 teams |
| Finished assessments | 47 (all verified by the server: True) |
| Still in progress (abandoned) | 3 (resumable with their code, see `admin-exports/sessions.csv`) |
| Graded answers | 3255, of which 440 multi-step scenarios |
| Disconnects / reconnections / device switches | 12 / 7 / 4 |
| PDF reports | 47 individual (`reports/<team>/`), 11 team (`team-reports/`) |
| Measurement check | true vs measured score: r = 0.75, mean abs. error 1.17 points, 83% within 2 points, true score inside the reported range 95% |
| Problem-solving score | 47 people, mean 4.3 / 10 (range 0.9-6.7) |

## By team

| Team | Finished | Self-rating | Measured | Gap (self - measured) | Overrated by 1+ point | Problem solving |
|---|---|---|---|---|---|---|
| Biostatistics | 5 | 4.7 | 4.6 | +0.1 | 22% | 4.5 |
| Clinical Data Standards | 5 | 7.8 | 5.6 | +2.2 | 74% | 5.5 |
| Data Engineering | 5 | 4.9 | 4.7 | +0.2 | 37% | 5.3 |
| Data Science | 4 | 7.0 | 3.8 | +3.2 | 85% | 2.9 |
| Graduate Programme | 5 | 5.8 | 2.9 | +2.9 | 81% | 2.3 |
| Platform & DevOps | 5 | 4.8 | 3.7 | +1.1 | 52% | 4.8 |
| QC & Validation | 5 | 6.5 | 5.4 | +1.1 | 59% | 5.0 |
| Remote Delivery Hub | 4 | 4.3 | 4.0 | +0.3 | 46% | 3.4 |
| Shiny Apps | 5 | 5.3 | 4.1 | +1.2 | 49% | 4.4 |
| Statistical Programming | 4 | 7.5 | 4.3 | +3.2 | 85% | 4.5 |

## By area

| Area | People | Measured (mean) | Self-rating (mean) | Gap |
|---|---|---|---|---|
| R Programming | 47 | 4.9 | 6.2 | +1.4 |
| SAS Programming | 35 | 3.9 | 5.6 | +1.7 |
| Git & Version Control | 29 | 4.4 | 5.5 | +1.1 |
| Shiny | 29 | 3.6 | 4.8 | +1.2 |
| Software Engineering | 32 | 4.9 | 6.2 | +1.3 |
| Internal Tools & Platform | 38 | 5.0 | 6.5 | +1.5 |
| CDISC Standards | 34 | 4.5 | 6.0 | +1.4 |
| Clinical Trials | 31 | 3.9 | 5.7 | +1.8 |
| Trial Phases I–IV | 30 | 4.4 | 5.4 | +1.0 |
| PK/PD | 31 | 3.4 | 4.7 | +1.3 |
| ICH Guidelines | 29 | 4.3 | 5.4 | +1.1 |
| Async Collaboration | 47 | 4.9 | 6.1 | +1.2 |

## By behaviour (persona)

| Persona | People | Mean gap | Calibration labels |
|---|---|---|---|
| calibrated | 14 | +0.5 | Well calibrated 13, Underconfident 1 |
| honest | 7 | +0.6 | Well calibrated 7 |
| overconfident | 12 | +3.4 | Overconfident 10, Well calibrated 2 |
| speedrunner | 7 | +3.0 | Overconfident 6, Well calibrated 1 |
| underconfident | 7 | -1.2 | Well calibrated 5, Underconfident 2 |

## Connection events

| Person | Event | Outcome |
|---|---|---|
| Carmen Vogel | reload after 14 answers | finished, 40/40 answers, 2 connections, verified: TRUE |
| Esther Kowalski | blip after 7 answers | finished, 32/32 answers, 2 connections, verified: TRUE |
| Farah Jovanovic | abandon after 8 answers | in_progress, 8/25 answers, 1 connections, verified: NA |
| Greta Yilmaz | switch after 6 answers | finished, 56/56 answers, 2 connections, verified: TRUE |
| Hugo Ferreira | reload after 4 answers | finished, 20/20 answers, 2 connections, verified: TRUE |
| Jia Nakamura | reload after 12 answers | finished, 96/96 answers, 2 connections, verified: TRUE |
| Mateo Iyer | reload after 8 answers | finished, 56/56 answers, 2 connections, verified: TRUE |
| Priya Fischer | reload after 12 answers | finished, 20/20 answers, 2 connections, verified: TRUE |
| Sven Abe | abandon after 5 answers | in_progress, 5/96 answers, 1 connections, verified: NA |
| Tara Hoffmann | switch stale after 10 answers | finished, 72/72 answers, 2 connections, verified: TRUE |
| Tomas Ivanova | switch after 12 answers | finished, 56/56 answers, 2 connections, verified: TRUE |
| Umar Olsen | abandon after 13 answers | in_progress, 13/96 answers, 1 connections, verified: NA |
| Wei Eriksen | blip after 14 answers | finished, 96/96 answers, 2 connections, verified: TRUE |
| Yara Santos | switch after 9 answers | finished, 96/96 answers, 2 connections, verified: TRUE |

Events: *reload* = page closed and reopened (new Shiny session, same browser); *switch* = continued on another device with the resume code; *switch stale* = the last checkpoint never reached the server before switching (the answer is recovered from the server's log); *blip* = network drop and reconnection; *abandon* = never came back.

## Folder contents

- `server-results/`: the app's results folder as written on the server (sessions, completed results, PDFs, responses.csv, audit.log)
- `admin-exports/`: what `qs_results()` (long and wide), `qs_sessions()`, `qs_responses()` and `qs_audit()` return, as CSV
- `archive/`: the `.tar.gz` produced by `qs_archive()` (also downloadable by admins from the Team page)
- `reports/<team>/`: the PDF each person downloaded; `team-reports/`: team PDFs from the Team page
- `profiles.csv`: ground truth of the simulation (true 0-10 score per area, persona, self-ratings, events, measured scores)
