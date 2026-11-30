"""Shared helpers for the authoring workbook (inst/extdata/question_bank.xlsx).

Used by seed_bank.py (one-off full seed) and update_bank.py (incremental,
in-place updates such as adding categories and new seed items).

  parse_seed(path)        seed DSL (data-raw/seed/*.txt) -> list of item dicts
  seed_item_to_row(item)  item dict -> workbook row (ITEM_COLUMNS)
  read_workbook(path)     workbook -> (rows, categories, changelog)
  write_workbook(...)     rows + categories + changelog -> formatted workbook
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

import pandas as pd
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

sys.path.insert(0, str(Path(__file__).parent))
from categories import (CATEGORY_COLUMNS, DIFFICULTY_B, RATING_B, RATING_TIER,  # noqa: E402
                        TYPE_A)

LETTERS = "ABCDEF"
DIFF = RATING_TIER
ITEM_COLUMNS = [
    "id", "status", "category", "topic", "difficulty", "difficulty_rating", "type", "prompt", "code", "code_lang",
    "option_a", "option_b", "option_c", "option_d", "option_e", "option_f",
    "correct", "option_scores", "explanation", "expected_response",
    "irt_a", "irt_b", "spa1", "spa2", "clinical_relevance", "format", "interview_priority",
    "source", "source_id", "source_section", "tags", "notes",
]
SEED_SOURCE = "QuantSkill v2 seed"


# --------------------------------------------------------------------------- #
# Seed DSL
# --------------------------------------------------------------------------- #
def parse_seed(path: Path) -> list[dict]:
    """Parse the small text DSL used in data-raw/seed/*.txt (see the README there).

    The item header is `=== <rating> <type>`, where the rating is the difficulty
    tier E / M / A with an optional - or + step (E-, E, E+, M-, M, M+, A-, A, A+).
    """
    items: list[dict] = []
    category = prefix = None
    status = "active"
    source = SEED_SOURCE
    topic = "General"
    counters: dict[str, int] = {}
    cur: dict | None = None
    field = None  # which text field continuation lines belong to
    in_code = False

    scen = None

    def close():
        nonlocal cur, scen
        if scen is not None:
            items.append(scen)
        scen = None
        cur = None

    for lineno, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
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
        if line.startswith("%source"):
            source = line[len("%source"):].strip() or SEED_SOURCE; continue
        if line.startswith("@topic"):
            close(); topic = line[len("@topic"):].strip(); continue
        if line.startswith("=== "):
            close()
            rating, t = line[4:].split()[:2]
            if rating not in RATING_B:
                raise ValueError(f"{path.name}:{lineno}: unknown difficulty rating {rating!r} "
                                 f"(use one of {', '.join(RATING_B)})")
            counters[prefix] = counters.get(prefix, 0) + 1
            cur = {
                "id": f"{prefix}-{counters[prefix]:03d}", "status": status, "category": category,
                "topic": topic, "difficulty": DIFF[rating[0]], "rating": rating, "type": t, "prompt": "",
                "code": "", "code_lang": "", "options": [], "correct": [], "scores": [], "explanation": "",
                "expected_response": "", "source": source, "line": lineno, "file": path.name, "tags": "",
                "steps": [],
            }
            scen = cur          # a scenario item; "--- step" switches cur to a new step inside it
            field = None
            continue
        if cur is None:
            continue
        s = line.strip()
        if s == "--- step":
            if scen is None or scen["type"] != "scenario":
                raise ValueError(f"{path.name}:{lineno}: '--- step' outside a scenario item")
            step = {"type": "step", "prompt": "", "code": "", "code_lang": "", "options": [], "correct": [],
                    "scores": [], "explanation": ""}
            scen["steps"].append(step)
            cur = step; field = None
            continue
        if s.startswith("G: "):
            (scen or cur)["tags"] = s[3:].strip(); field = None; continue
        if s.startswith("```"):
            if cur.get("code"):
                raise ValueError(f"{path.name}:{lineno}: only one code block per item (or per scenario step)")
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
        if m and cur["type"] in ("sjt", "step"):
            cur["scores"].append(float(m.group(1))); cur["options"].append(m.group(2).strip()); continue
        if s and field:
            cur[field] += " " + s
    close()
    return items


def seed_item_rows(it: dict) -> list[dict]:
    """Workbook rows for one seed item: one row, or a scenario row followed by its step rows."""
    if it["type"] != "scenario":
        return [seed_item_to_row(it)]
    if len(it["steps"]) < 2:
        raise ValueError(f"{it['id']} ({it['file']}:{it['line']}): a scenario needs at least 2 steps")
    parent = seed_item_to_row({**it, "options": [], "correct": [], "scores": []})
    rows = [parent]
    for k, st in enumerate(it["steps"], start=1):
        if len(st["options"]) < 2:
            raise ValueError(f"{it['id']}.{k}: a step needs at least 2 options")
        row = {c: "" for c in ITEM_COLUMNS}
        row.update({"id": f"{it['id']}.{k}", "status": it["status"], "category": it["category"], "topic": it["topic"],
                    "difficulty": it["difficulty"], "type": "step", "prompt": st["prompt"], "code": st["code"],
                    "code_lang": st["code_lang"], "explanation": st["explanation"],
                    "source": it.get("source", SEED_SOURCE), "source_id": f"{it['id']}.{k}", "format": "scenario step"})
        for i, o in enumerate(st["options"]):
            row[f"option_{LETTERS[i].lower()}"] = o
        if st["scores"]:
            row["option_scores"] = ",".join(f"{v:g}" for v in st["scores"])
            row["correct"] = LETTERS[max(range(len(st["scores"])), key=lambda i: st["scores"][i])]
        else:
            if len(st["correct"]) != 1:
                raise ValueError(f"{it['id']}.{k}: mark exactly one option with '*' (or give [scores])")
            row["correct"] = LETTERS[st["correct"][0]]
        rows.append(row)
    return rows


def seed_item_to_row(it: dict) -> dict:
    opts = it["options"]
    if len(opts) > 6:
        raise ValueError(f"{it['id']}: max 6 options")
    row = {c: "" for c in ITEM_COLUMNS}
    row.update({k: it[k] for k in ("id", "status", "category", "topic", "difficulty", "type",
                                   "prompt", "code", "code_lang", "explanation", "expected_response")})
    row["difficulty_rating"] = it["rating"]
    for i, o in enumerate(opts):
        row[f"option_{LETTERS[i].lower()}"] = o
    t = it["type"]
    if t in ("single", "multi", "order"):
        row["correct"] = ",".join(LETTERS[i] for i in it["correct"])
    elif t == "sjt":
        best = max(range(len(opts)), key=lambda i: it["scores"][i])
        row["correct"] = LETTERS[best]
        row["option_scores"] = ",".join(f"{s:g}" for s in it["scores"])
    row["source"] = it.get("source", SEED_SOURCE)
    row["source_id"] = it["id"]
    row["tags"] = it.get("tags", "")
    row["format"] = {"sjt": "scenario", "order": "procedure", "scenario": "multi-step scenario"}.get(
        t, "concept" if t != "open" else "interview")
    row["interview_priority"] = "core"
    return row


def add_tag(tags: str, tag: str) -> str:
    """Add a tag to a ';'-separated tags string (no duplicates)."""
    have = [t.strip() for t in re.split(r"[;,]", tags or "") if t.strip()]
    return "; ".join(have + [tag]) if tag not in have else (tags or "")


def parse_seed_dir(seed_dir: Path) -> list[dict]:
    rows: list[dict] = []
    for f in sorted(seed_dir.glob("*.txt")):
        for i in parse_seed(f):
            rows += seed_item_rows(i)
    return rows


# --------------------------------------------------------------------------- #
# Read the workbook
# --------------------------------------------------------------------------- #
def _s(v) -> str:
    if v is None or (isinstance(v, float) and pd.isna(v)):
        return ""
    return str(v)


def read_workbook(path: Path) -> tuple[list[dict], list[dict], list[tuple[str, str]]]:
    """Items, categories and changelog as plain Python values (everything as text)."""
    x = pd.ExcelFile(path)
    items = pd.read_excel(x, "items", dtype=str, keep_default_na=False, na_values=[])
    rows = [{c: _s(r.get(c, "")) for c in ITEM_COLUMNS} for r in items.to_dict("records")]
    rows = [r for r in rows if r["id"] or r["prompt"]]
    cats = pd.read_excel(x, "categories", dtype=str, keep_default_na=False, na_values=[])
    categories = [{c: _s(r.get(c, "")) for c in CATEGORY_COLUMNS} for r in cats.to_dict("records") if _s(r.get("category_id"))]
    log: list[tuple[str, str]] = []
    if "changelog" in x.sheet_names:
        cl = pd.read_excel(x, "changelog", dtype=str, keep_default_na=False, na_values=[])
        log = [(_s(r.get("date")), _s(r.get("change"))) for r in cl.to_dict("records")]
    return rows, categories, log


# --------------------------------------------------------------------------- #
# Write the workbook
# --------------------------------------------------------------------------- #
HEADER_FILL = PatternFill("solid", fgColor="1D1D1F")
HEADER_FONT = Font(color="FFFFFF", bold=True)


def readme_rows(category_ids: list[str]) -> list[tuple[str, str]]:
    return [
        ("QuantSkill question bank: authoring workbook", ""),
        ("", ""),
        ("Workflow", "1) Edit the 'items' sheet.  2) Run  Rscript data-raw/build.R  (or python3 data-raw/build.py), or "
                     "qs_build_bank() for your own copy.  3) The build validates every row and regenerates "
                     "inst/extdata/question_bank.parquet, the standalone HTML app, the Quarto include files and the "
                     "Shiny www/ assets."),
        ("", ""),
        ("Column", "Meaning"),
        ("id", "Unique, stable identifier. Never reuse an id for a different question (results refer to it). "
               "Scenario steps use '<scenario id>.<step number>' (GIT-SC-001.1, GIT-SC-001.2, ...)."),
        ("status", "active = used in the app | starter = used, but flagged as a generic starter item to be replaced by "
                   "team-specific content | draft = exported to parquet but NOT used | retired = kept for history only."),
        ("category", "One of: " + ", ".join(category_ids) + "  (see the 'categories' sheet)."),
        ("topic", "Sub-area inside the category. Used for per-topic feedback in the PDF."),
        ("difficulty", "Easy | Moderate | Advanced. The tier used by the adaptive engine and for XP."),
        ("difficulty_rating", "Optional finer rating inside the tier: E-, E, E+, M-, M, M+, A-, A, A+ (the letter must match "
                              "the difficulty). Sets irt_b when irt_b is blank. See the 'difficulty_guide' sheet."),
        ("type", "single = one correct option | multi = select all that apply | order = put options in the right order | "
                 "sjt = situational judgement, partial credit per option | scenario = a multi-step scenario: this row holds "
                 "the situation (prompt, optional code) and the debrief (explanation), with no options | step = one decision "
                 "of a scenario (prompt, optional code, options, correct letter or option_scores, explanation); steps take "
                 "their category and topic from the scenario and are asked in order, each locked in before the next | "
                 "open = interviewer-scored question (rated 0-5 in interviews)."),
        ("prompt", "Question text. Use `backticks` for inline code and **double asterisks** for bold."),
        ("code / code_lang", "Optional code block shown under the prompt (code_lang: r, sas, log, bash, yaml, sql, text...)."),
        ("option_a … option_f", "Answer options (2–6). Display order is shuffled in the app."),
        ("correct", "single: the correct letter (B) | multi: all correct letters (A,C,D) | "
                    "order: the letters in the correct sequence (C,A,D,B) | sjt: the best letter (informational) | open: empty."),
        ("option_scores", "sjt and step rows: score per option in 0–1, comma separated, in option order (1,0.5,0.25,0)."),
        ("explanation", "Shown after answering and in the PDF report. Explain WHY; it is how people learn."),
        ("expected_response", "Open questions: what a strong answer contains (shown to the interviewer)."),
        ("irt_a / irt_b", "Optional overrides for discrimination and difficulty (logit scale). Leave blank to use the defaults "
                          "(irt_b from difficulty_rating, else from difficulty); re-estimate them from collected responses "
                          "later (results/responses.csv). A calibrated irt_b always wins over the rating."),
        ("spa1, spa2, clinical_relevance, format, interview_priority", "Metadata carried over from the original Q-Master DB."),
        ("source / source_id / source_section", "Provenance (original workbook or seed release, original id and section)."),
        ("tags", "Optional, comma separated. ps:errors, ps:ambiguity, ps:recovery or ps:troubleshooting mark a "
                 "problem-solving item (reading errors and logs, ambiguous or outdated instructions, conflicts and recovery, "
                 "systematic troubleshooting): these items and all scenarios give the problem-solving score."),
        ("", ""),
        ("categories sheet", "One row per skill area: id, label, short label, group (used to group areas on the landing and "
                             "set-up pages), colours, order, tagline and the five self-rating level descriptions."),
        ("Scores", "Results are reported from 0 to 10 per area. The five levels are two-point bands: Novice 0-2, "
                   "Developing 2-4, Proficient 4-6, Advanced 6-8, Expert 8-10 (see the 'difficulty_guide' sheet)."),
        ("", ""),
        ("Quality checklist", "• One clearly correct answer (or a clear best answer for sjt). • Distractors are plausible and of "
                              "similar length. • Avoid 'all of the above' and negations. • Test understanding, not trivia. "
                              "• Explanations teach. • Ask a colleague to answer it blind before activating it. "
                              "• Regulatory content (ICH, FDA, EMA, CDISC versions) changes: review it when guidance is revised."),
    ]


LEVEL_OF_B = [(-1.0, "Novice"), (-0.25, "Developing"), (0.8, "Proficient"), (1.5, "Advanced"), (99, "Expert")]
RATING_TEXT = {
    "E-": "Vocabulary and recognition: what a term, file or tool is.",
    "E": "Core facts used every day; a Developing person usually gets it right.",
    "E+": "An everyday task with one small trap (a default, a common mistake).",
    "M-": "Applying a rule in a straightforward, typical situation.",
    "M": "Applying the concept in realistic work; a Proficient person usually gets it right.",
    "M+": "Work situations with a subtle detail, or interpreting output or a log.",
    "A-": "Edge cases and diagnosis: why something silently goes wrong.",
    "A": "Multi-step reasoning, design trade-offs or less common but important methods.",
    "A+": "Expert judgement: rare pitfalls, strategy, or combining several areas.",
}


def _score10(theta: float) -> float:
    """The app's 0-10 score for an ability value (srcjs/js/20-engine.js score10)."""
    knots = [(-2.5, 0), (-1.0, 2), (-0.25, 4), (0.8, 6), (1.5, 8), (2.5, 10)]
    if theta <= knots[0][0]: return 0.0
    if theta >= knots[-1][0]: return 10.0
    for (t0, s0), (t1, s1) in zip(knots, knots[1:]):
        if theta <= t1: return round(s0 + (theta - t0) / (t1 - t0) * (s1 - s0), 1)
    return 10.0


def _level_for(b: float) -> str:
    for cut, name in LEVEL_OF_B:
        if b < cut:
            return name
    return "Expert"


def write_workbook(rows: list[dict], categories: list[dict], changelog: list[tuple[str, str]], out: Path) -> None:
    category_ids = [c["category_id"] for c in sorted(categories, key=lambda c: float(c.get("order") or 0))]
    wb = Workbook()
    ws = wb.active
    ws.title = "README"
    for r in readme_rows(category_ids):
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
    widths = {"id": 12, "status": 9, "category": 10, "topic": 26, "difficulty": 11, "difficulty_rating": 9, "type": 8,
              "prompt": 70, "code": 40, "explanation": 60, "expected_response": 60}
    for i, c in enumerate(ITEM_COLUMNS, start=1):
        wi.column_dimensions[get_column_letter(i)].width = widths.get(c, 22)
        cell = wi.cell(row=1, column=i)
        cell.fill, cell.font = HEADER_FILL, HEADER_FONT
    wi.freeze_panes = "C2"
    wi.auto_filter.ref = f"A1:{get_column_letter(len(ITEM_COLUMNS))}{wi.max_row}"
    n = wi.max_row + 500
    col = {c: get_column_letter(i + 1) for i, c in enumerate(ITEM_COLUMNS)}
    for name, values, blank in [
        ("status", "active,starter,draft,retired", False),
        ("category", ",".join(category_ids), False),
        ("difficulty", "Easy,Moderate,Advanced", False),
        ("difficulty_rating", ",".join(RATING_B), True),
        ("type", "single,multi,order,sjt,scenario,step,open", False),
    ]:
        dv = DataValidation(type="list", formula1=f'"{values}"', allow_blank=blank)
        dv.error, dv.errorTitle = f"Choose one of: {values}", "Invalid value"
        wi.add_data_validation(dv)
        dv.add(f"{col[name]}2:{col[name]}{n}")

    # categories
    wc = wb.create_sheet("categories")
    wc.append(CATEGORY_COLUMNS)
    for c in categories:
        wc.append([c.get(k, "") for k in CATEGORY_COLUMNS])
    for i, c in enumerate(CATEGORY_COLUMNS, start=1):
        wc.column_dimensions[get_column_letter(i)].width = 48 if c.startswith("level") or c == "tagline" else 16
        wc.cell(row=1, column=i).fill, wc.cell(row=1, column=i).font = HEADER_FILL, HEADER_FONT

    # difficulty guide
    wg = wb.create_sheet("difficulty_guide")
    wg.append(["difficulty_rating", "difficulty", "irt_b", "50% point (no guessing) falls in level", "What the item asks for",
               "score (0-10) at irt_b"])
    for k, b in RATING_B.items():
        wg.append([k, RATING_TIER[k[0]], b, _level_for(b), RATING_TEXT[k], _score10(b)])
    wg.append([])
    wg.append(["Notes"])
    for t in [
        "Rate by the skill the question needs, not by how obscure the fact is. Trivia is not 'Advanced'.",
        "Level cut-points on the ability scale (theta): Novice < -1.0 <= Developing < -0.25 <= Proficient < 0.8 <= "
        "Advanced < 1.5 <= Expert. irt_b is the ability at which someone has a 50% chance before guessing.",
        "Reported scores (0-10) map theta piecewise-linearly: -2.5 -> 0, -1.0 -> 2, -0.25 -> 4, 0.8 -> 6, 1.5 -> 8, "
        "2.5 -> 10, so each level is a two-point band.",
        "Scenarios: rate the whole scenario (the situation and all its steps). It enters the ability estimate as one "
        "item with fractional credit (the mean of its steps).",
        f"Defaults without a rating: Easy {DIFFICULTY_B['Easy']}, Moderate {DIFFICULTY_B['Moderate']}, "
        f"Advanced {DIFFICULTY_B['Advanced']}. Discrimination (irt_a) defaults by type: "
        + ", ".join(f"{k} {v}" for k, v in TYPE_A.items()) + ".",
        "Each category needs items across the whole scale: the adaptive test can only separate Advanced from Expert "
        "with A and A+ items, and Novice from Developing with E- and E items.",
        "After 30-50 people, re-estimate irt_a and irt_b from results/responses.csv and write them into the item rows.",
    ]:
        wg.append([t])
    for i, w in enumerate([18, 12, 8, 36, 90, 18], start=1):
        wg.column_dimensions[get_column_letter(i)].width = w
        wg.cell(row=1, column=i).fill, wg.cell(row=1, column=i).font = HEADER_FILL, HEADER_FONT

    # template
    wt = wb.create_sheet("template")
    wt.append(ITEM_COLUMNS)
    example = {c: "" for c in ITEM_COLUMNS}
    example.update({
        "id": "TLS-101", "status": "draft", "category": "tools", "topic": "<Your internal tool>",
        "difficulty": "Moderate", "difficulty_rating": "M", "type": "single",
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
    for d, m in changelog:
        wl.append([d, m])
    wl.column_dimensions["A"].width, wl.column_dimensions["B"].width = 12, 120

    out.parent.mkdir(parents=True, exist_ok=True)
    wb.save(out)
