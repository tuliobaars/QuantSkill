#!/usr/bin/env python3
"""Authoring audit of the question bank (read-only).

    python3 data-raw/audit_bank.py                    # summary of the shipped workbook
    python3 data-raw/audit_bank.py --xlsx my.xlsx     # another workbook
    python3 data-raw/audit_bank.py --list             # also list every flagged item

Checks, per category:
  * validation errors and warnings (same rules as the build)
  * coverage: auto-scored items per difficulty tier and per difficulty_rating, topics
  * test-wiseness: how often the correct option is the longest one, and what
    "always pick the longest option" would score compared with chance
  * characters the PDF report cannot print (it uses WinAnsi fonts)
Exit status 1 if there are validation errors or unprintable characters.
"""
from __future__ import annotations

import argparse
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import build as B  # noqa: E402
from categories import RATING_B  # noqa: E402

# Characters the PDF writer (srcjs/js/50-pdf.js) can print or transliterate.
CP1252 = {8364, 8218, 402, 8222, 8230, 8224, 8225, 710, 8240, 352, 8249, 338, 381, 8216, 8217, 8220, 8221, 8226, 8211,
          8212, 732, 8482, 353, 8250, 339, 382, 376}
TRANSLIT = set("\u2192\u2190\u2194\u21d2\u2265\u2264\u2260\u2248\u2212\u2011\u2010\u03b8\u03c3\u03bc\u2713\u2714\u2717"
               "\u2718\u2605\u00a0\u2009\u202f\u200b\ufe0f\u2026\u25b2\u25bc\u2191\u2193\u00b1")


# Items that contain such characters on purpose (the question is about them).
ALLOWED = {"G1S1052": {"\ufffd"}}   # asks about mojibake such as the replacement character


def unprintable(text: str) -> set[str]:
    bad = set()
    for ch in text or "":
        c = ord(ch)
        if c in (9, 10, 13) or 32 <= c < 127 or 160 <= c <= 255 or c in CP1252 or ch in TRANSLIT:
            continue
        bad.add(ch)
    return bad


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--xlsx", type=Path, default=B.XLSX)
    ap.add_argument("--list", action="store_true")
    args = ap.parse_args()
    items, cats = B.read_workbook(args.xlsx)
    rows, errors, warns = B.validate_and_resolve(items, cats)
    raw = {str(r["id"]): r for r in items.to_dict("records")}
    print(f"{args.xlsx.name}: {len(rows)} items, {len(errors)} error(s), {len(warns)} warning(s)")
    for e in errors[:40]:
        print("  ERROR", e)
    for w in warns[:40]:
        print("  warn ", w["id"], w["warning"])

    live = [r for r in rows if r["status"] in ("active", "starter")]
    order = [B.txt(c) for c in cats.sort_values("order", key=lambda s: s.astype(float))["category_id"]]
    by_cat = defaultdict(list)
    for r in live:
        by_cat[r["category_id"]].append(r)

    print("\nCoverage (auto-scored items; interview items in the last column)")
    print(f"  {'category':<10}{'auto':>6}{'E':>5}{'M':>5}{'A':>5}  {'ratings E- E E+ M- M M+ A- A A+':<40}{'topics':>7}{'b mean':>8}{'open':>6}")
    for cid in order:
        rs = by_cat.get(cid, [])
        auto = [r for r in rs if r["auto_gradable"]]
        tiers = Counter(r["difficulty"][0] for r in auto)
        rat = Counter(B.txt(raw[r["id"]].get("difficulty_rating")).upper() or r["difficulty"][0] for r in auto)
        bmean = sum(r["irt_b"] for r in auto) / max(len(auto), 1)
        print(f"  {cid:<10}{len(auto):>6}{tiers['E']:>5}{tiers['M']:>5}{tiers['A']:>5}  "
              f"{' '.join(f'{rat[k]:>2}' for k in RATING_B):<40}{len({r['topic'] for r in auto}):>7}"
              f"{bmean:>8.2f}{len(rs) - len(auto):>6}")

    print("\nTest-wiseness (single, sjt and scenario steps): how often the best option is the longest / the shortest, and what "
          "'always pick the longest' would score (all should be near chance)")
    flagged = []
    for cid in order:
        got = chance = n = longest = shortest = 0.0
        for r in by_cat.get(cid, []):
            for uid, opts, best, sc in B.choice_units(r):
                lens = [len(o) for o in opts]
                pick = lens.index(max(lens))
                got += sc[pick] if sc else float(pick == best)
                chance += (sum(sc) / len(sc)) if sc else 1 / len(opts)
                n += 1
                others = [l for i, l in enumerate(lens) if i != best]
                if lens[best] > max(others):
                    longest += 1
                    flagged.append((lens[best] / max(others), uid, opts[best]))
                if lens[best] < min(others):
                    shortest += 1
        if n:
            print(f"  {cid:<10} n={int(n):>3}  longest {100 * longest / n:>3.0f}%  shortest {100 * shortest / n:>3.0f}%  "
                  f"pick-longest {100 * got / n:>3.0f}% (chance {100 * chance / n:.0f}%)")

    bad = []
    for r in rows:
        text = " ".join(str(r.get(k) or "") for k in ("prompt", "code", "explanation", "expected_response", "options_json",
                                                        "answer_json", "topic", "tags"))
        u = unprintable(text) - ALLOWED.get(r["id"], set())
        if u:
            bad.append((r["id"], "".join(sorted(u))))
    cat_text = " ".join(" ".join(str(v) for v in c.values) for _, c in cats.iterrows())
    if unprintable(cat_text):
        bad.append(("categories", "".join(sorted(unprintable(cat_text)))))
    print(f"\nCharacters the PDF cannot print: {len(bad)} item(s)" + (": " + ", ".join(f"{i} {c!r}" for i, c in bad[:20]) if bad else ""))

    if args.list and flagged:
        print("\nCorrect option strictly longest (ratio to the longest distractor):")
        for ratio, iid, opt in sorted(flagged, reverse=True):
            print(f"  {ratio:.2f} {iid}: {opt}")
    return 1 if errors or bad else 0


if __name__ == "__main__":
    sys.exit(main())
