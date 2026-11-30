# Seed files

These text files contain the drafts of the auto-scored questions and the QuantSkill interview questions:

| Files | Release | Content |
|---|---|---|
| `r.txt`, `git.txt`, `shiny.txt`, `software.txt`, `tools.txt`, `async.txt` (items up to ASY-031), `interview_open.txt` (up to ASYO-008, TLSO-006) | v2.0 | the original 275 auto-scored and 14 interview questions |
| `sas.txt`, `cdisc.txt`, `clinical.txt`, `phases.txt`, `pkpd.txt`, `ich.txt`, the end of `async.txt` and of `interview_open.txt` | v2.2 | 332 auto-scored and 111 interview questions for SAS, CDISC, Clinical Trials, Trial Phases I–IV, PK/PD, ICH and the async troubleshooting skills |
| `scenarios.txt` and the `%source QuantSkill v2.3 seed` sections at the end of the other files | v2.3 | 37 multi-step scenarios, 127 auto-scored and 18 interview questions: pipelines and orchestration (Snakemake, {targets}, Make, Nextflow), CI/CD, Git internals and recovery, Shiny UI and input bindings, survival trial design, biomarkers, trial methodology, Quarto and containers, and error-message / ambiguous-instruction items in every area (see `dev/literature/README.md`) |

The authoring workbook `inst/extdata/question_bank.xlsx` is the **source of truth**. The seed files are how new
content is drafted and merged:

- `python3 data-raw/update_bank.py --write` appends the items whose id is not in the workbook yet (existing rows are
  never overwritten), adds missing categories, applies `MOVED_ITEMS` from `categories.py` and fills blank
  `difficulty_rating` cells. Run it without `--write` first for a dry run.
- `python3 data-raw/seed_bank.py --force --source interview_dataset.xlsx` rebuilds the whole workbook from the seed
  files and the original Q-Master interview dataset. It overwrites any edits made in the workbook, so it is for
  provenance and disaster recovery only. The original dataset is `data-raw/interview_dataset.xlsx`.

After editing an item in the workbook, do not expect the seed file to follow: edit the workbook, not these files,
once an item has been merged.

## Format

```
%category r          # category id for the following items
%prefix   R          # id prefix (R-001, R-002, …); numbering continues within a file
%status   starter    # optional; default active (reset by %category)
%source   QuantSkill v2.2 seed   # optional; written to the 'source' column (default "QuantSkill v2 seed")
@topic Data Manipulation
=== M+ single        # difficulty rating + type (single|multi|order|sjt|open|scenario)
T: Optional topic override
G: ps:errors         # optional tags; ps:<facet> marks a problem-solving item (see below)
Q: Question text with `inline code` and **bold**
```r
optional code block (r, sas, log, bash, yaml, sql, text)
```
* correct option          (single / multi: one or more)
- distractor
1. first step             (order: options listed in the correct order)
[0.5] option text         (sjt: score per option, 0–1)
A: expected response      (open questions)
E: explanation shown after answering
```

### Multi-step scenarios

```
=== M+ scenario
G: ps:recovery
Q: The situation, shown above every step (markdown; one optional code block may follow)
E: The debrief, shown after the last step
--- step
Q: What do you do first?
```text
optional code block for this step
```
* best option             (one option marked *, or...)
- other option
E: Why, shown in the step-by-step review
--- step
Q: Then what?
[1] best option           (...partial credit per option, 0-1, like sjt)
[0.5] acceptable option
[0] poor option
E: ...
```

A scenario needs at least two steps. It becomes one workbook row of type `scenario` (id `GIT-SC-001`) followed by one
row of type `step` per decision (ids `GIT-SC-001.1`, `GIT-SC-001.2`, …). It is scored as the mean of its steps. Write
each step so that it does not give away the answer to the previous one: the app shows the situation, the earlier
decisions the person locked in, and the new step.

### Problem-solving facets

`G: ps:<facet>` tags an item (or a whole scenario) as problem solving. The facets are `errors` (reading error
messages, warnings and logs), `ambiguity` (ambiguous, conflicting or outdated instructions), `recovery` (conflicts,
undo, incidents) and `troubleshooting` (narrowing down a failure systematically). Existing workbook items are tagged
through `TAGGED_ITEMS` in `data-raw/categories.py`. The app computes a problem-solving score from all tagged items.

### Difficulty ratings

The difficulty rating is the tier letter (`E`, `M`, `A` for Easy, Moderate, Advanced) with an optional `-` or `+`
step: `E-`, `E`, `E+`, `M-`, `M`, `M+`, `A-`, `A`, `A+`. Each step is 0.4 logits, so the starting IRT difficulty
runs from −1.65 (`E-`) to +1.65 (`A+`). See the `difficulty_guide` sheet of the workbook for what each rating means.

Ids are numbered in order within a file for each prefix. To add items to an existing prefix, **append** them at the
end of the file (never insert them in the middle, which would renumber the items after them).

## Writing checklist

- One clearly correct answer (or a clear best answer for sjt), and an explanation that teaches why.
- Distractors that are plausible and similar in length. Run `python3 data-raw/audit_bank.py`: in each area the correct
  option should be the longest (and the shortest) in roughly a quarter of the single-choice items and scenario steps,
  not more, not less. Expert answers tend to be longer ("X, then Y, and check Z"): trim them, or give distractors the
  same amount of detail.
- Only characters the PDF report can print (the audit lists any others; write "lambda z", not the Greek letter).
- Rate by the skill needed, not by obscurity. Every area needs items at both ends of the scale.
