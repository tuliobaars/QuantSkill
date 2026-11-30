#!/usr/bin/env python3
"""QuantSkill build: authoring workbook -> parquet + HTML + Quarto + Shiny assets.

    python3 build/build.py            # validate, export, assemble everything
    python3 build/build.py --check    # validate only

Inputs   bank/question_bank.xlsx  (sheets: items, categories)
         src/js/*.js, src/css/*.css, src/index.html
Outputs  bank/question_bank.parquet      all items (any status), tidy columns
         bank/question_bank.json         app bundle (active + starter items)
         bank/categories.json            category metadata (used by the Shiny server)
         bank/validation_report.csv      warnings for authors
         dist/quantskill.html            1) standalone single-file app
         quarto/_quantskill-head.html    2) Quarto include files
         quarto/_quantskill-body.html
         www/quantskill.{js,css}         3) Shiny static assets

An equivalent R implementation lives in build/build.R.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).parent))
from categories import DIFFICULTY_B, TYPE_A  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
XLSX = ROOT / "bank" / "question_bank.xlsx"
LETTERS = "ABCDEF"
STATUSES = {"active", "starter", "draft", "retired"}
TYPES = {"single", "multi", "order", "sjt", "open"}
DIFFS = {"easy": "Easy", "moderate": "Moderate", "advanced": "Advanced"}
DIFF_RANK = {"Easy": 1, "Moderate": 2, "Advanced": 3}

PARQUET_COLUMNS = [
    "id", "status", "category_id", "category", "topic", "difficulty", "difficulty_rank", "type",
    "auto_gradable", "prompt", "code", "code_lang", "n_options", "options_json", "answer_json",
    "option_scores_json", "explanation", "expected_response", "irt_a", "irt_b", "irt_c",
    "spa1", "spa2", "clinical_relevance", "format", "interview_priority",
    "source", "source_id", "source_section", "tags", "bank_version", "built_at",
]
BUNDLE_COLUMNS = [
    "id", "status", "category_id", "topic", "difficulty", "type", "prompt", "code", "code_lang",
    "options_json", "answer_json", "option_scores_json", "explanation", "expected_response",
    "irt_a", "irt_b", "irt_c", "spa1", "spa2", "clinical_relevance", "format", "interview_priority",
    "source_id", "source_section",
]


class BankError(Exception):
    pass


def txt(v) -> str:
    if v is None or (isinstance(v, float) and math.isnan(v)):
        return ""
    s = str(v).replace("\r\n", "\n").replace("\r", "\n").strip()
    return "" if s.lower() == "nan" else s


def num(v):
    s = txt(v)
    if not s:
        return None
    return float(s)


def guess_c(t: str, n: int) -> float:
    if t == "single":
        return round(1 / max(n, 2), 4)
    if t == "sjt":
        return 0.2
    if t == "order":
        return round(max(0.02, 1 / math.factorial(max(n, 2))), 4)
    if t == "multi":
        return 0.05
    return 0.0


def validate_and_resolve(items: pd.DataFrame, cats: pd.DataFrame):
    errors: list[str] = []
    warns: list[dict] = []
    cat_ids = set(cats["category_id"])
    cat_label = dict(zip(cats["category_id"], cats["label"]))
    out: list[dict] = []
    seen: dict[str, int] = {}
    prompts: dict[str, str] = {}

    def err(row, msg):
        errors.append(f"items row {row}: {msg}")

    def warn(row, iid, msg):
        warns.append({"row": row, "id": iid, "warning": msg})

    for i, r in items.iterrows():
        row = i + 2  # excel row number
        iid = txt(r.get("id"))
        if not iid and not txt(r.get("prompt")):
            continue  # blank line
        if not iid:
            err(row, "missing id"); continue
        if iid in seen:
            err(row, f"duplicate id '{iid}' (also row {seen[iid]})"); continue
        seen[iid] = row
        status = txt(r.get("status")).lower() or "active"
        if status not in STATUSES:
            err(row, f"{iid}: status '{status}' not in {sorted(STATUSES)}")
        cat = txt(r.get("category")).lower()
        if cat not in cat_ids:
            err(row, f"{iid}: category '{cat}' not in categories sheet {sorted(cat_ids)}")
        diff = DIFFS.get(txt(r.get("difficulty")).lower())
        if not diff:
            err(row, f"{iid}: difficulty '{txt(r.get('difficulty'))}' must be Easy/Moderate/Advanced")
        t = txt(r.get("type")).lower()
        if t not in TYPES:
            err(row, f"{iid}: type '{t}' not in {sorted(TYPES)}"); continue
        prompt = txt(r.get("prompt"))
        if not prompt:
            err(row, f"{iid}: empty prompt")
        key = ("open|" if t == "open" else "auto|") + re.sub(r"\W+", " ", prompt.lower()).strip()
        if key in prompts and status in ("active", "starter"):
            warn(row, iid, f"same prompt as {prompts[key]}")
        prompts.setdefault(key, iid)

        raw_opts = [txt(r.get(f"option_{l.lower()}")) for l in LETTERS]
        last = max([k for k, o in enumerate(raw_opts) if o] or [-1])
        opts = raw_opts[: last + 1]
        if any(not o for o in opts):
            err(row, f"{iid}: options must be contiguous (no empty option before a filled one)")
        n = len(opts)
        correct = [c.strip().upper() for c in re.split(r"[,;\s]+", txt(r.get("correct"))) if c.strip()]
        answer, scores = None, None
        if t != "open":
            if n < 2:
                err(row, f"{iid}: {t} items need at least 2 options")
            bad = [c for c in correct if len(c) != 1 or c not in LETTERS[:n]]
            if bad:
                err(row, f"{iid}: 'correct' has invalid letters {bad} (options A–{LETTERS[max(n - 1, 0)]})")
            idx = [LETTERS.index(c) for c in correct if c in LETTERS[:n]]
            if t == "single":
                if len(idx) != 1:
                    err(row, f"{iid}: single items need exactly one correct letter")
                answer = idx[:1]
            elif t == "multi":
                if not idx:
                    err(row, f"{iid}: multi items need at least one correct letter")
                if len(idx) == 1:
                    warn(row, iid, "multi item with a single correct option (consider type=single)")
                if len(idx) == n:
                    warn(row, iid, "every option is correct")
                answer = sorted(set(idx))
            elif t == "order":
                if sorted(idx) != list(range(n)):
                    err(row, f"{iid}: order items need every letter exactly once in 'correct' (e.g. C,A,B,D)")
                answer = idx
            elif t == "sjt":
                try:
                    scores = [float(x) for x in re.split(r"[,;\s]+", txt(r.get("option_scores"))) if x]
                except ValueError:
                    scores = []
                if len(scores) != n:
                    err(row, f"{iid}: sjt items need one option_score per option ({n}), got {len(scores)}")
                elif any(s < 0 or s > 1 for s in scores):
                    err(row, f"{iid}: option_scores must be between 0 and 1")
                elif max(scores) < 1:
                    warn(row, iid, "no option scores 1 (best answer should score 1)")
                answer = [max(range(len(scores)), key=lambda k: scores[k])] if scores else idx[:1]
            if not txt(r.get("explanation")):
                warn(row, iid, "no explanation (shown as feedback, strongly recommended)")
            for o in opts:
                if re.search(r"\b(all|none) of the above\b", o, re.I):
                    warn(row, iid, f"avoid '{o}'")
            if n >= 3 and t in ("single", "multi"):
                lens = [len(o) for o in opts]
                ci = answer[0] if answer else 0
                if t == "single" and lens[ci] > 2.2 * (sum(lens) - lens[ci]) / (n - 1):
                    warn(row, iid, "correct option is much longer than the distractors (a give-away)")
        else:
            if not txt(r.get("expected_response")):
                warn(row, iid, "open question without expected_response")
        try:
            a = num(r.get("irt_a"))
            b = num(r.get("irt_b"))
        except ValueError:
            err(row, f"{iid}: irt_a / irt_b must be numeric"); a = b = None
        out.append({
            "id": iid, "status": status, "category_id": cat, "category": cat_label.get(cat, cat),
            "topic": txt(r.get("topic")) or "General", "difficulty": diff, "difficulty_rank": DIFF_RANK.get(diff),
            "type": t, "auto_gradable": t != "open", "prompt": prompt, "code": txt(r.get("code")) or None,
            "code_lang": (txt(r.get("code_lang")) or "r") if txt(r.get("code")) else None,
            "n_options": n if t != "open" else 0,
            "options_json": json.dumps(opts, ensure_ascii=False) if t != "open" else None,
            "answer_json": json.dumps(answer) if answer is not None else None,
            "option_scores_json": json.dumps(scores) if scores else None,
            "explanation": txt(r.get("explanation")) or None,
            "expected_response": txt(r.get("expected_response")) or None,
            "irt_a": a if a is not None else TYPE_A[t],
            "irt_b": b if b is not None else DIFFICULTY_B.get(diff, 0.0),
            "irt_c": guess_c(t, n),
            **{k: (txt(r.get(k)) or None) for k in ("spa1", "spa2", "clinical_relevance", "format",
                                                   "interview_priority", "source", "source_id",
                                                   "source_section", "tags")},
        })
    return out, errors, warns


def testwise_audit(rows: list[dict]) -> str:
    """How well would 'always pick the longest option' score? Should be close to chance."""
    got = chance = n = 0.0
    for r in rows:
        if r["type"] not in ("single", "sjt") or r["status"] not in ("active", "starter"):
            continue
        opts, ans = json.loads(r["options_json"]), json.loads(r["answer_json"])[0]
        sc = json.loads(r["option_scores_json"]) if r["option_scores_json"] else None
        lens = [len(o) for o in opts]
        pick = lens.index(max(lens))
        got += sc[pick] if sc else float(pick == ans)
        chance += (sum(sc) / len(sc)) if sc else 1 / len(opts)
        n += 1
    return (f"Test-wiseness audit: 'pick the longest option' would score {100 * got / max(n, 1):.0f}% "
            f"(chance {100 * chance / max(n, 1):.0f}%). Keep these close.")


def read_workbook(path: Path):
    if not path.exists():
        raise BankError(f"{path} not found. Run build/seed_bank.py once to create it.")
    items = pd.read_excel(path, sheet_name="items", dtype=object, keep_default_na=False, na_values=[])
    cats = pd.read_excel(path, sheet_name="categories", dtype=object, keep_default_na=False, na_values=[])
    cats = cats[cats["category_id"].map(txt) != ""].copy()
    cats["category_id"] = cats["category_id"].map(lambda x: txt(x).lower())
    return items, cats


def categories_json(cats: pd.DataFrame) -> list[dict]:
    out = []
    for _, c in cats.iterrows():
        out.append({
            "category_id": txt(c["category_id"]), "label": txt(c["label"]), "short": txt(c["short"]),
            "color": txt(c["color"]), "color2": txt(c["color2"]), "order": int(float(txt(c["order"]) or 0)),
            "tagline": txt(c["tagline"]), **{f"level_{k}": txt(c[f"level_{k}"]) for k in range(1, 6)},
        })
    return out


def safe_json(obj) -> str:
    """JSON that is safe to inline inside <script> (no '<' at all)."""
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False).replace("<", "\\u003c")


def assemble_js() -> str:
    parts = []
    for f in sorted((ROOT / "src" / "js").glob("*.js")):
        parts.append(f"/* ---- {f.name} ---- */\n" + f.read_text(encoding="utf-8"))
    js = ("/*! QuantSkill | skills, measured | built " + datetime.now(timezone.utc).strftime("%Y-%m-%d") +
          " */\n(function () {\n" + "\n".join(parts) + "\n})();\n")
    if "</script" in js.lower() or "<!--" in js:
        raise BankError("JS bundle contains '</script' or '<!--', which would break inlining")
    return js


def assemble_css() -> str:
    return "\n".join(f.read_text(encoding="utf-8") for f in sorted((ROOT / "src" / "css").glob("*.css")))


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true", help="validate the workbook only")
    args = ap.parse_args()

    items, cats = read_workbook(XLSX)
    rows, errors, warns = validate_and_resolve(items, cats)
    pd.DataFrame(warns, columns=["row", "id", "warning"]).to_csv(ROOT / "bank" / "validation_report.csv", index=False)
    print(f"Validated {len(rows)} items: {len(errors)} error(s), {len(warns)} warning(s) "
          f"(see bank/validation_report.csv)")
    if errors:
        print("\n".join("  ERROR " + e for e in errors[:50]))
        return 1
    print(testwise_audit(rows))
    if args.check:
        return 0

    built = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    digest = hashlib.sha1(json.dumps(rows, sort_keys=True, default=str).encode()).hexdigest()[:8]
    version = datetime.now(timezone.utc).strftime("%Y.%m.%d") + "-" + digest
    df = pd.DataFrame(rows)
    df["bank_version"], df["built_at"] = version, built
    df = df[PARQUET_COLUMNS]
    for c in ("difficulty_rank", "n_options"):
        df[c] = df[c].astype("Int32")
    df["auto_gradable"] = df["auto_gradable"].astype(bool)
    for c in ("irt_a", "irt_b", "irt_c"):
        df[c] = df[c].astype(float)

    import pyarrow as pa
    import pyarrow.parquet as pq
    schema = pa.schema([
        (c, pa.int32() if c in ("difficulty_rank", "n_options") else pa.bool_() if c == "auto_gradable"
         else pa.float64() if c.startswith("irt_") else pa.string()) for c in PARQUET_COLUMNS
    ])
    table = pa.Table.from_pandas(df, schema=schema, preserve_index=False)
    table = table.replace_schema_metadata({
        "quantskill.bank_version": version, "quantskill.built_at": built,
        "quantskill.categories": json.dumps(categories_json(cats), ensure_ascii=False),
    })
    pq.write_table(table, ROOT / "bank" / "question_bank.parquet", compression="snappy",
                   data_page_version="1.0", version="2.6")

    live = df[df["status"].isin(["active", "starter"])]
    bundle = {
        "schema": "quantskill/bank@1", "version": version, "built": built, "secure": False,
        "categories": categories_json(cats),
        "items": {c: [None if (isinstance(v, float) and math.isnan(v)) else v for v in live[c].tolist()]
                  for c in BUNDLE_COLUMNS},
    }
    (ROOT / "bank" / "question_bank.json").write_text(json.dumps(bundle, ensure_ascii=False), encoding="utf-8")
    (ROOT / "bank" / "categories.json").write_text(json.dumps(categories_json(cats), ensure_ascii=False, indent=1), encoding="utf-8")

    js, css = assemble_js(), assemble_css()
    bank_tag = f'<script type="application/json" id="quantskill-bank">{safe_json(bundle)}</script>'
    (ROOT / "www").mkdir(exist_ok=True)
    (ROOT / "www" / "quantskill.js").write_text(js, encoding="utf-8")
    (ROOT / "www" / "quantskill.css").write_text(css, encoding="utf-8")

    tpl = (ROOT / "src" / "index.html").read_text(encoding="utf-8")
    html = (tpl.replace("<!--QS:CSS-->", f"<style>\n{css}\n</style>")
               .replace("<!--QS:BANK-->", bank_tag)
               .replace("<!--QS:JS-->", f"<script>\n{js}\n</script>"))
    (ROOT / "dist").mkdir(exist_ok=True)
    (ROOT / "dist" / "quantskill.html").write_text(html, encoding="utf-8")

    (ROOT / "quarto").mkdir(exist_ok=True)
    (ROOT / "quarto" / "_quantskill-head.html").write_text(
        "<!-- generated by build/build.py; do not edit -->\n"
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
        f"<style>\n{css}\n</style>\n", encoding="utf-8")
    (ROOT / "quarto" / "_quantskill-body.html").write_text(
        "<!-- generated by build/build.py; do not edit -->\n" + bank_tag + f"\n<script>\n{js}\n</script>\n",
        encoding="utf-8")

    n_auto = int(live["auto_gradable"].sum())
    print(f"Bank {version}: {len(df)} items in parquet | app uses {len(live)} ({n_auto} auto-scored, "
          f"{len(live) - n_auto} interview)")
    for p in ["bank/question_bank.parquet", "bank/question_bank.json", "bank/categories.json", "dist/quantskill.html",
              "quarto/_quantskill-head.html", "quarto/_quantskill-body.html", "www/quantskill.js", "www/quantskill.css"]:
        print(f"  wrote {p:<32} {(ROOT / p).stat().st_size / 1024:8.1f} KB")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except BankError as e:
        sys.exit(f"ERROR: {e}")
