#!/usr/bin/env python3
"""Incremental update of the authoring workbook (inst/extdata/question_bank.xlsx).

    python3 data-raw/update_bank.py                      # dry run: report what would change
    python3 data-raw/update_bank.py --write              # apply the changes
    python3 data-raw/update_bank.py --write --sync-categories

What it does (idempotent, so running it twice changes nothing the second time):
  1. Adds the categories from categories.py that are missing from the 'categories' sheet.
     With --sync-categories, existing category rows are overwritten with categories.py
     (label, group, colours, order, tagline, level descriptions).
  2. Moves the items listed in categories.MOVED_ITEMS to their new category and topic.
     Ids never change.
  3. Appends the items from data-raw/seed/*.txt whose id is not in the workbook yet.
     Existing rows are never overwritten: the workbook is the source of truth.
  4. Fills a blank difficulty_rating from the seed file (or from the difficulty tier).
  5. Adds the tags in categories.TAGGED_ITEMS to existing items (e.g. problem-solving facets).
  6. Rewrites the README, difficulty_guide and dropdown lists, and adds changelog lines.

Then run  Rscript data-raw/build.R  (or python3 data-raw/build.py) to rebuild the app.
"""
from __future__ import annotations

import argparse
import sys
from collections import Counter
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from bank_workbook import add_tag, parse_seed, read_workbook, seed_item_rows, write_workbook  # noqa: E402
from categories import CATEGORIES, CATEGORY_COLUMNS, MOVED_ITEMS, TAGGED_ITEMS  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
XLSX = ROOT / "inst" / "extdata" / "question_bank.xlsx"
SEED_DIR = ROOT / "data-raw" / "seed"


def update(rows: list[dict], cats: list[dict], seed_rows: list[dict], sync: bool) -> list[str]:
    """Apply the update in place; return human-readable changelog lines."""
    log: list[str] = []

    # 1. categories -------------------------------------------------------------
    by_id = {c["category_id"]: c for c in cats}
    added_cats = []
    for c in CATEGORIES:
        want = {k: str(c.get(k, "")) for k in CATEGORY_COLUMNS}
        have = by_id.get(c["category_id"])
        if have is None:
            cats.append(want); by_id[c["category_id"]] = want; added_cats.append(c["category_id"])
        elif sync:
            changed = [k for k in CATEGORY_COLUMNS if str(have.get(k, "")) != want[k]]
            if changed:
                have.update(want)
                log.append(f"Category '{c['category_id']}' updated: {', '.join(changed)}")
    for c in cats:
        c.setdefault("group", "")
    cats.sort(key=lambda c: float(c.get("order") or 0))
    if added_cats:
        log.append(f"Added categories: {', '.join(added_cats)}")

    # 2. moved items ------------------------------------------------------------
    moved = []
    for r in rows:
        if r["id"] in MOVED_ITEMS:
            cat, topic, status = MOVED_ITEMS[r["id"]]
            if (r["category"], r["topic"], r["status"]) != (cat, topic, status):
                moved.append(f"{r['id']} ({r['category']}/{r['topic']} -> {cat}/{topic})")
                r["category"], r["topic"], r["status"] = cat, topic, status
    if moved:
        log.append(f"Moved {len(moved)} items (ids unchanged): " + "; ".join(moved))

    # 3. new seed items -----------------------------------------------------------
    have_ids = {r["id"] for r in rows}
    seed_by_id = {s["id"]: s for s in seed_rows}
    new = [s for s in seed_rows if s["id"] not in have_ids]
    for s in new:
        if s["id"] in MOVED_ITEMS:
            s["category"], s["topic"], s["status"] = MOVED_ITEMS[s["id"]]
    rows.extend(new)
    if new:
        kind = {"open": "interview", "scenario": "scenario", "step": "scenario step"}
        per = Counter((s["category"], kind.get(s["type"], "auto-scored")) for s in new)
        log.append(f"Added {len(new)} items from data-raw/seed: " +
                   ", ".join(f"{c} {n} {k}" for (c, k), n in sorted(per.items())))

    # 4. difficulty ratings -----------------------------------------------------------
    filled = 0
    for r in rows:
        if r.get("difficulty_rating") or r.get("type") == "step":
            continue
        s = seed_by_id.get(r["id"])
        rating = s["difficulty_rating"] if s and s["difficulty"] == r["difficulty"] else (r["difficulty"][:1] if r["difficulty"] else "")
        if rating:
            r["difficulty_rating"] = rating; filled += 1
    if filled:
        log.append(f"Filled difficulty_rating for {filled} items (tier letter unless a finer seed rating exists)")

    # 5. tags on existing items (e.g. problem-solving facets) ------------------------------
    tagged = []
    for r in rows:
        if r["id"] in TAGGED_ITEMS:
            new = add_tag(r.get("tags", ""), TAGGED_ITEMS[r["id"]])
            if new != r.get("tags", ""):
                r["tags"] = new; tagged.append(r["id"])
    if tagged:
        log.append(f"Tagged {len(tagged)} existing items: " + ", ".join(f"{i} ({TAGGED_ITEMS[i]})" for i in tagged))
    return log


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--xlsx", type=Path, default=XLSX, help="workbook to update (default: the shipped bank)")
    ap.add_argument("--seed-dir", type=Path, default=SEED_DIR)
    ap.add_argument("--write", action="store_true", help="write the workbook (default: dry run)")
    ap.add_argument("--sync-categories", action="store_true", help="overwrite category rows with categories.py")
    args = ap.parse_args()

    rows, cats, changelog = read_workbook(args.xlsx)
    seed_rows: list[dict] = []
    for f in sorted(args.seed_dir.glob("*.txt")):
        for i in parse_seed(f):
            seed_rows += seed_item_rows(i)
    dup = [k for k, v in Counter(s["id"] for s in seed_rows).items() if v > 1]
    if dup:
        sys.exit(f"Duplicate ids in the seed files: {sorted(dup)}")
    n0 = len(rows)
    log = update(rows, cats, seed_rows, args.sync_categories)
    if not log:
        print(f"{args.xlsx.name}: up to date ({n0} items, {len(cats)} categories)")
        return 0
    print(f"{args.xlsx.name}: {n0} -> {len(rows)} items, {len(cats)} categories")
    for m in log:
        print("  -", m if len(m) < 300 else m[:297] + "...")
    if not args.write:
        print("Dry run: nothing written. Use --write to apply.")
        return 0
    today = date.today().isoformat()
    write_workbook(rows, cats, changelog + [(today, m) for m in log], args.xlsx)
    print(f"Wrote {args.xlsx}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
