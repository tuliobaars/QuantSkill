# Seed files (one-off)

These text files contain the **original drafts of the 275 auto-scored questions** (and 14 new interview
questions) that `build/seed_bank.py` merged with `interview_dataset.xlsx` to create
`bank/question_bank.xlsx`. They are kept for provenance only: **edit the workbook, not these files**.
Re-running `seed_bank.py --force` would overwrite the workbook.

Format:

```
%category r          # category id for the following items
%prefix   R          # id prefix (R-001, R-002, …)
%status   starter    # optional; default active
@topic Data Manipulation
=== M single         # difficulty E|M|A  +  type single|multi|order|sjt|open
T: Optional topic override
Q: Question text with `inline code` and **bold**
```r
optional code block
```
* correct option          (single / multi: one or more)
- distractor
1. first step             (order: options listed in the correct order)
[0.5] option text         (sjt: score per option, 0–1)
A: expected response      (open questions)
E: explanation shown after answering
```
