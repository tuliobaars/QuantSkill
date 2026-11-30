#!/usr/bin/env python3
"""One-off seed: create bank/question_bank.xlsx (the authoring workbook).

Sources
  1. interview_dataset.xlsx  -> sheet "Q-Master DB" (909 open interview questions)
  2. build/seed/*.txt        -> new auto-gradable items written for QuantSkill

After seeding, the authoring workbook is the single source of truth. Edit it
and run `build/build.py` (or `build/build.R`) to export parquet + the 3 apps.
Re-running this script OVERWRITES the workbook (use --force).
"""
from __future__ import annotations

import argparse
import re
import sys
from datetime import date
from pathlib import Path

import ftfy
import pandas as pd
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

sys.path.insert(0, str(Path(__file__).parent))
from categories import CATEGORIES, CATEGORY_IDS, SECTION_MAP  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SEED_DIR = ROOT / "build" / "seed"
SRC_XLSX = ROOT / "interview_dataset.xlsx"
OUT_XLSX = ROOT / "bank" / "question_bank.xlsx"

LETTERS = "ABCDEF"
DIFF = {"E": "Easy", "M": "Moderate", "A": "Advanced"}
ITEM_COLUMNS = [
    "id", "status", "category", "topic", "difficulty", "type", "prompt", "code", "code_lang",
    "option_a", "option_b", "option_c", "option_d", "option_e", "option_f",
    "correct", "option_scores", "explanation", "expected_response",
    "irt_a", "irt_b", "spa1", "spa2", "clinical_relevance", "format", "interview_priority",
    "source", "source_id", "source_section", "tags", "notes",
]


# --------------------------------------------------------------------------- #
# 1. Parse the seed DSL
# --------------------------------------------------------------------------- #
def parse_seed(path: Path) -> list[dict]:
    """Parse the small text DSL used in build/seed/*.txt (see README there)."""
    items: list[dict] = []
    category = prefix = None
    status = "active"
    topic = "General"
    counters: dict[str, int] = {}
    cur: dict | None = None
    field = None  # which text field continuation lines belong to
    in_code = False

    def close():
        nonlocal cur
        if cur is not None:
            items.append(cur)
        cur = None

    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.rstrip("\n")
        if in_code:
            if line.strip() == "```":
                in_code = False
            else:
                cur["code"] = (cur["code"] + "\n" + line) if cur["code"] else line
            continue
        if line.startswith("%category"):
            close(); category = line.split()[1]; status = "active"; continue
        if line.startswith("%prefix"):
            prefix = line.split()[1]; continue
        if line.startswith("%status"):
            status = line.split()[1]; continue
        if line.startswith("@topic"):
            close(); topic = line[len("@topic"):].strip(); continue
        if line.startswith("=== "):
            close()
            d, t = line[4:].split()[:2]
            counters[prefix] = counters.get(prefix, 0) + 1
            cur = {
                "id": f"{prefix}-{counters[prefix]:03d}", "status": status, "category": category,
                "topic": topic, "difficulty": DIFF[d], "type": t, "prompt": "", "code": "",
                "code_lang": "", "options": [], "correct": [], "scores": [], "explanation": "",
                "expected_response": "",
            }
            field = None
            continue
        if cur is None:
            continue
        s = line.strip()
        if s.startswith("```"):
            in_code = True
            cur["code_lang"] = s[3:].strip() or "text"
            continue
        if s.startswith("T: "):
            cur["topic"] = s[3:].strip(); field = None; continue
        if s.startswith("Q: "):
            cur["prompt"] = s[3:].strip(); field = "prompt"; continue
        if s.startswith("E: "):
            cur["explanation"] = s[3:].strip(); field = "explanation"; continue
        if s.startswith("A: "):
            cur["expected_response"] = s[3:].strip(); field = "expected_response"; continue
        if s.startswith("* "):
            cur["correct"].append(len(cur["options"])); cur["options"].append(s[2:].strip()); field = None; continue
        if s.startswith("- "):
            cur["options"].append(s[2:].strip()); field = None; continue
        m = re.match(r"^(\d+)\.\s+(.*)$", s)
        if m and cur["type"] == "order":
            cur["options"].append(m.group(2).strip()); cur["correct"].append(len(cur["options"]) - 1); continue
        m = re.match(r"^\[([0-9.]+)\]\s+(.*)$", s)
        if m and cur["type"] == "sjt":
            cur["scores"].append(float(m.group(1))); cur["options"].append(m.group(2).strip()); continue
        if s and field:
            cur[field] += " " + s
    close()
    return items


def seed_item_to_row(it: dict) -> dict:
    opts = it["options"]
    if len(opts) > 6:
        raise ValueError(f"{it['id']}: max 6 options")
    row = {c: "" for c in ITEM_COLUMNS}
    row.update({k: it[k] for k in ("id", "status", "category", "topic", "difficulty", "type",
                                   "prompt", "code", "code_lang", "explanation", "expected_response")})
    for i, o in enumerate(opts):
        row[f"option_{LETTERS[i].lower()}"] = o
    t = it["type"]
    if t in ("single", "multi", "order"):
        row["correct"] = ",".join(LETTERS[i] for i in it["correct"])
    elif t == "sjt":
        best = max(range(len(opts)), key=lambda i: it["scores"][i])
        row["correct"] = LETTERS[best]
        row["option_scores"] = ",".join(f"{s:g}" for s in it["scores"])
    row["source"] = "QuantSkill v2 seed"
    row["source_id"] = it["id"]
    row["format"] = {"sjt": "scenario", "order": "procedure"}.get(t, "concept" if t != "open" else "interview")
    row["interview_priority"] = "core"
    return row


# --------------------------------------------------------------------------- #
# 2. Migrate the Q-Master DB (open interview questions)
# --------------------------------------------------------------------------- #
def clean_text(x) -> str:
    if x is None or (isinstance(x, float) and pd.isna(x)):
        return ""
    s = ftfy.fix_text(str(x), uncurl_quotes=False)
    s = s.replace("\r\n", "\n").replace("\r", "\n").replace("\u00a0", " ")
    s = re.sub(r"[ \t]+\n", "\n", s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()


def norm_difficulty(x: str) -> str:
    y = str(x).strip().lower()
    if y.startswith("eas"):
        return "Easy"
    if y.startswith("mod"):
        return "Moderate"
    if y.startswith("adv") or y.startswith("diff") or y.startswith("hard"):
        return "Advanced"
    raise ValueError(f"Unknown difficulty: {x!r}")


def migrate_master(path: Path) -> tuple[list[dict], list[str]]:
    df = pd.read_excel(path, sheet_name="Q-Master DB")
    log: list[str] = []
    rows: list[dict] = []
    seen: dict[str, int] = {}
    for _, r in df.iterrows():
        sid = clean_text(r["Question ID"])
        section = clean_text(r["Section"])
        if section not in SECTION_MAP:
            raise KeyError(f"Unmapped section: {section!r}")
        cat, topic = SECTION_MAP[section]
        seen[sid] = seen.get(sid, 0) + 1
        new_id = sid if seen[sid] == 1 else f"{sid}-{chr(ord('a') + seen[sid] - 1)}"
        if new_id != sid:
            log.append(f"Duplicate Question ID {sid} (section '{section}') re-keyed as {new_id}")
        row = {c: "" for c in ITEM_COLUMNS}
        row.update({
            "id": new_id, "status": "active", "category": cat, "topic": topic,
            "difficulty": norm_difficulty(r["Difficulty"]), "type": "open",
            "prompt": clean_text(r["Question"]), "expected_response": clean_text(r["Expected Response"]),
            "spa1": clean_text(r["SPA1"]), "spa2": clean_text(r["SPA2"]),
            "clinical_relevance": clean_text(r["Clinical Relevance"]), "format": clean_text(r["Format"]),
            "interview_priority": clean_text(r["Interview Priority"]),
            "source": "interview_dataset.xlsx / Q-Master DB", "source_id": sid,
            "source_section": section, "tags": clean_text(r["Group ID"]),
        })
        rows.append(row)
    fixed = sum(1 for _, r in df.iterrows() for v in r.values if isinstance(v, str) and ("â" in v or "Ã" in v))
    log.append(f"Repaired mojibake in {fixed} cells (UTF-8 read as Windows-1252)")
    return rows, log


# --------------------------------------------------------------------------- #
# 3. Write the authoring workbook
# --------------------------------------------------------------------------- #
HEADER_FILL = PatternFill("solid", fgColor="1D1D1F")
HEADER_FONT = Font(color="FFFFFF", bold=True)

README = [
    ("QuantSkill question bank: authoring workbook", ""),
    ("", ""),
    ("Workflow", "1) Edit the 'items' sheet.  2) Run  Rscript build/build.R  (or python3 build/build.py).  "
                 "3) The build validates every row and regenerates bank/question_bank.parquet, "
                 "the standalone HTML app, the Quarto include files and the Shiny www/ assets."),
    ("", ""),
    ("Column", "Meaning"),
    ("id", "Unique, stable identifier. Never reuse an id for a different question (results refer to it)."),
    ("status", "active = used in the app | starter = used, but flagged as a generic starter item to be replaced by "
               "team-specific content | draft = exported to parquet but NOT used | retired = kept for history only."),
    ("category", "One of: " + ", ".join(CATEGORY_IDS) + "  (see the 'categories' sheet)."),
    ("topic", "Sub-area inside the category. Used for per-topic feedback in the PDF."),
    ("difficulty", "Easy | Moderate | Advanced. Sets the default IRT difficulty (irt_b)."),
    ("type", "single = one correct option | multi = select all that apply | order = put options in the right order | "
             "sjt = situational judgement, partial credit per option | open = interviewer-scored question."),
    ("prompt", "Question text. Use `backticks` for inline code and **double asterisks** for bold."),
    ("code / code_lang", "Optional code block shown under the prompt (code_lang: r, bash, yaml, sql, text...)."),
    ("option_a … option_f", "Answer options (2–6). Display order is shuffled in the app."),
    ("correct", "single: the correct letter (B) | multi: all correct letters (A,C,D) | "
                "order: the letters in the correct sequence (C,A,D,B) | sjt: the best letter (informational) | open: empty."),
    ("option_scores", "sjt only: score per option in 0–1, comma separated, in option order (1,0.5,0.25,0)."),
    ("explanation", "Shown after answering and in the PDF report. Explain WHY; it is how people learn."),
    ("expected_response", "Open questions: what a strong answer contains (shown to the interviewer)."),
    ("irt_a / irt_b", "Optional overrides for discrimination and difficulty (logit scale). Leave blank to use the defaults; "
                      "re-estimate them from collected responses later (results/responses.csv)."),
    ("spa1, spa2, clinical_relevance, format, interview_priority", "Metadata carried over from the original Q-Master DB."),
    ("source / source_id / source_section", "Provenance (original workbook, original Question ID and section)."),
    ("", ""),
    ("Quality checklist", "• One clearly correct answer (or a clear best answer for sjt). • Distractors are plausible and of "
                          "similar length. • Avoid 'all of the above' and negations. • Test understanding, not trivia. "
                          "• Explanations teach. • Ask a colleague to answer it blind before activating it."),
]


def write_workbook(rows: list[dict], log: list[str], out: Path) -> None:
    wb = Workbook()
    ws = wb.active
    ws.title = "README"
    for r in README:
        ws.append(list(r))
    ws.column_dimensions["A"].width = 34
    ws.column_dimensions["B"].width = 140
    ws["A1"].font = Font(bold=True, size=16)
    for row in ws.iter_rows(min_row=1, max_row=ws.max_row):
        for c in row:
            c.alignment = Alignment(wrap_text=True, vertical="top")
    ws["A5"].font = ws["B5"].font = Font(bold=True)

    # items
    wi = wb.create_sheet("items")
    wi.append(ITEM_COLUMNS)
    for r in rows:
        wi.append([r.get(c, "") for c in ITEM_COLUMNS])
    widths = {"id": 12, "status": 9, "category": 10, "topic": 26, "difficulty": 11, "type": 8, "prompt": 70,
              "code": 40, "explanation": 60, "expected_response": 60}
    for i, c in enumerate(ITEM_COLUMNS, start=1):
        wi.column_dimensions[get_column_letter(i)].width = widths.get(c, 22)
        cell = wi.cell(row=1, column=i)
        cell.fill, cell.font = HEADER_FILL, HEADER_FONT
    wi.freeze_panes = "C2"
    wi.auto_filter.ref = f"A1:{get_column_letter(len(ITEM_COLUMNS))}{wi.max_row}"
    n = wi.max_row + 500
    col = {c: get_column_letter(i + 1) for i, c in enumerate(ITEM_COLUMNS)}
    for name, values in {
        "status": "active,starter,draft,retired",
        "category": ",".join(CATEGORY_IDS),
        "difficulty": "Easy,Moderate,Advanced",
        "type": "single,multi,order,sjt,open",
    }.items():
        dv = DataValidation(type="list", formula1=f'"{values}"', allow_blank=False)
        dv.error, dv.errorTitle = f"Choose one of: {values}", "Invalid value"
        wi.add_data_validation(dv)
        dv.add(f"{col[name]}2:{col[name]}{n}")

    # categories
    wc = wb.create_sheet("categories")
    ccols = ["category_id", "label", "short", "color", "color2", "order", "tagline",
             "level_1", "level_2", "level_3", "level_4", "level_5"]
    wc.append(ccols)
    for c in CATEGORIES:
        wc.append([c[k] for k in ccols])
    for i, c in enumerate(ccols, start=1):
        wc.column_dimensions[get_column_letter(i)].width = 48 if c.startswith("level") or c == "tagline" else 16
        wc.cell(row=1, column=i).fill, wc.cell(row=1, column=i).font = HEADER_FILL, HEADER_FONT

    # template
    wt = wb.create_sheet("template")
    wt.append(ITEM_COLUMNS)
    example = {c: "" for c in ITEM_COLUMNS}
    example.update({
        "id": "TLS-101", "status": "draft", "category": "tools", "topic": "<Your internal tool>",
        "difficulty": "Moderate", "type": "single",
        "prompt": "Where does the team's <tool> store its run logs by default?",
        "option_a": "<correct answer>", "option_b": "<plausible distractor>",
        "option_c": "<plausible distractor>", "option_d": "<plausible distractor>",
        "correct": "A", "explanation": "<why A is right and where to learn more>",
        "source": "<author>", "notes": "Copy this row into 'items', fill in, set status = active.",
    })
    wt.append([example[c] for c in ITEM_COLUMNS])
    for i, _ in enumerate(ITEM_COLUMNS, start=1):
        wt.cell(row=1, column=i).fill, wt.cell(row=1, column=i).font = HEADER_FILL, HEADER_FONT
        wt.column_dimensions[get_column_letter(i)].width = 22

    # changelog
    wl = wb.create_sheet("changelog")
    wl.append(["date", "change"])
    wl.append([date.today().isoformat(), "Seeded from interview_dataset.xlsx (Q-Master DB) + QuantSkill v2 seed items"])
    for m in log:
        wl.append([date.today().isoformat(), m])
    wl.column_dimensions["A"].width, wl.column_dimensions["B"].width = 12, 120

    out.parent.mkdir(parents=True, exist_ok=True)
    wb.save(out)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--force", action="store_true", help="overwrite an existing workbook")
    args = ap.parse_args()
    if OUT_XLSX.exists() and not args.force:
        sys.exit(f"{OUT_XLSX} exists. It is the source of truth now. Use --force to re-seed.")

    seed_rows: list[dict] = []
    for f in sorted(SEED_DIR.glob("*.txt")):
        items = parse_seed(f)
        seed_rows += [seed_item_to_row(i) for i in items]
        print(f"  {f.name:<22} {len(items):>4} items")
    open_rows, log = migrate_master(SRC_XLSX)
    print(f"  Q-Master DB            {len(open_rows):>4} open items")
    for m in log:
        print("   -", m)
    rows = seed_rows + open_rows
    ids = [r["id"] for r in rows]
    dup = {i for i in ids if ids.count(i) > 1}
    if dup:
        sys.exit(f"Duplicate ids after seeding: {sorted(dup)}")
    write_workbook(rows, log, OUT_XLSX)
    print(f"Wrote {OUT_XLSX.relative_to(ROOT)} with {len(rows)} items")


if __name__ == "__main__":
    main()
