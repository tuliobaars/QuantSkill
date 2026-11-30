#!/usr/bin/env python3
"""One-off seed: create inst/extdata/question_bank.xlsx (the authoring workbook).

Sources
  1. interview_dataset.xlsx  -> sheet "Q-Master DB" (909 open interview questions)
  2. data-raw/seed/*.txt     -> auto-gradable and interview items written for QuantSkill

After seeding, the authoring workbook is the single source of truth. Edit it
and run `data-raw/build.R` (or `data-raw/build.py`) to export parquet + the 3 apps.
Re-running this script OVERWRITES the workbook (use --force). To add new seed
files or categories to an existing workbook, use update_bank.py instead.
"""
from __future__ import annotations

import argparse
import re
import sys
from datetime import date
from pathlib import Path

import ftfy
import pandas as pd

sys.path.insert(0, str(Path(__file__).parent))
from bank_workbook import ITEM_COLUMNS, add_tag, parse_seed, seed_item_rows, write_workbook  # noqa: E402
from categories import CATEGORIES, MOVED_ITEMS, SECTION_MAP, TAGGED_ITEMS  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SEED_DIR = ROOT / "data-raw" / "seed"
SRC_XLSX = ROOT / "data-raw" / "interview_dataset.xlsx"
OUT_XLSX = ROOT / "inst" / "extdata" / "question_bank.xlsx"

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
            "difficulty_rating": norm_difficulty(r["Difficulty"])[0],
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


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--force", action="store_true", help="overwrite an existing workbook")
    ap.add_argument("--source", type=Path, default=SRC_XLSX, help="interview dataset with the 'Q-Master DB' sheet")
    ap.add_argument("--out", type=Path, default=OUT_XLSX, help="workbook to write")
    args = ap.parse_args()
    if args.out.exists() and not args.force:
        sys.exit(f"{args.out} exists. It is the source of truth now. Use --force to re-seed, "
                 "or update_bank.py to add new seed items.")

    seed_rows: list[dict] = []
    for f in sorted(SEED_DIR.glob("*.txt")):
        items = parse_seed(f)
        for i in items:
            seed_rows += seed_item_rows(i)
        print(f"  {f.name:<22} {len(items):>4} items")
    for r in seed_rows:
        if r["id"] in MOVED_ITEMS:
            r["category"], r["topic"], r["status"] = MOVED_ITEMS[r["id"]]
    open_rows, log = migrate_master(args.source)
    for r in seed_rows + open_rows:
        if r["id"] in TAGGED_ITEMS:
            r["tags"] = add_tag(r.get("tags", ""), TAGGED_ITEMS[r["id"]])
    print(f"  Q-Master DB            {len(open_rows):>4} open items")
    for m in log:
        print("   -", m)
    rows = seed_rows + open_rows
    ids = [r["id"] for r in rows]
    dup = {i for i in ids if ids.count(i) > 1}
    if dup:
        sys.exit(f"Duplicate ids after seeding: {sorted(dup)}")
    today = date.today().isoformat()
    changelog = [(today, "Seeded from interview_dataset.xlsx (Q-Master DB) + QuantSkill seed items")]
    changelog += [(today, m) for m in log]
    write_workbook(rows, [dict(c) for c in CATEGORIES], changelog, args.out)
    print(f"Wrote {args.out} with {len(rows)} items")


if __name__ == "__main__":
    main()
