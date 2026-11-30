"""data-raw/build.R (run in webR with the workbook sheets exported to CSV) must produce the same
front-end bundle and embedded bank as data-raw/build.py."""
import json, re, subprocess, shutil, sys
from pathlib import Path
import pandas as pd
ROOT = Path(__file__).resolve().parents[2]
T = ROOT / "dev" / "tests"
for sheet in ("items", "categories"):
    pd.read_excel(ROOT / "inst/extdata/question_bank.xlsx", sheet_name=sheet, dtype=str, keep_default_na=False, na_values=[]).to_csv(T / f"_{sheet}.csv", index=False)
build = (ROOT / "data-raw/build.R").read_text(encoding="utf-8")
start, end = build.index("if (requireNamespace(\"pkgload\""), build.index("read_text <- function")
build = build[:start] + build[end:]          # package code is loaded by the harness instead
(T / "_build.R").write_text(build, encoding="utf-8")
(T / "_run_build.R").write_text('''
source("dev/tests/mock_json.R")
system.file <- function(..., package = "base") { if (identical(package, "quantskill")) { p <- file.path("inst", ...); if (file.exists(p)) normalizePath(p) else "" } else base::system.file(..., package = package) }
read_excel_shim <- function(path, sheet, ...) read.csv(paste0("dev/tests/_", sheet, ".csv"), colClasses = "character", na.strings = character(0), check.names = FALSE, encoding = "UTF-8")
for (f in sort(list.files("R", pattern = "\\\\.R$", full.names = TRUE))) {
  txt <- readLines(f, encoding = "UTF-8")
  txt <- gsub("jsonlite::", "mockjson_", txt, fixed = TRUE)
  txt <- gsub("readxl::read_excel", "read_excel_shim", txt, fixed = TRUE)
  txt <- gsub('requireNamespace("readxl", quietly = TRUE)', "TRUE", txt, fixed = TRUE)
  eval(parse(text = txt, encoding = "UTF-8"), envir = globalenv())
}
source("dev/tests/_build.R")
dir.create("dev/tests/_rbuild", showWarnings = FALSE)
for (f in c("inst/app/www/quantskill.js", "inst/app/www/quantskill.css", "inst/html/quantskill.html", "inst/quarto/_quantskill-body.html", "inst/extdata/question_bank.json"))
  file.copy(f, file.path("dev/tests/_rbuild", basename(f)), overwrite = TRUE)
''', encoding="utf-8")
p = subprocess.run(["node", "dev/tests/webr_run.mjs", "dev/tests/_run_build.R", "dev/tests/_build.R", "R", "srcjs", "inst", "DESCRIPTION",
                    "dev/tests/mock_json.R", "dev/tests/_items.csv", "dev/tests/_categories.csv", "--outdir=dev/tests/_rbuild"],
                   cwd=ROOT, capture_output=True, text=True)
print("\n".join(l for l in (p.stdout + p.stderr).splitlines() if not l.startswith("WARNING: incomplete"))[-1500:])
R = T / "_rbuild"
strip = lambda s: re.sub(r"built \d{4}-\d{2}-\d{2}", "built X", s)
ok = True
def check(cond, msg): 
    global ok; ok &= bool(cond); print(("  ok   " if cond else "  FAIL ") + msg)
check(strip((R / "quantskill.js").read_text()) == strip((ROOT / "inst/app/www/quantskill.js").read_text()), "JS bundle identical to the Python build")
check((R / "quantskill.css").read_text() == (ROOT / "inst/app/www/quantskill.css").read_text(), "CSS identical")
def bank_of(html):
    m = re.search(r'id="quantskill-bank">(.*?)</script>', html, re.S); return json.loads(m.group(1))
rb, pb = bank_of((R / "quantskill.html").read_text()), bank_of((ROOT / "inst/html/quantskill.html").read_text())
def norm(b):
    it = dict(b["items"])
    for k in ("options_json", "answer_json", "option_scores_json"):
        it[k] = [json.loads(v) if v else None for v in it[k]]        # JSON-in-JSON: compare values, not spacing
    return it
check(norm(rb) == norm(pb), f"standalone HTML embeds the same {len(pb['items']['id'])} items")
check(rb["categories"] == pb["categories"], "same categories")
check('data-mode="html"' in (R / "quantskill.html").read_text(), "standalone HTML template applied")
check(norm(bank_of((R / "_quantskill-body.html").read_text())) == norm(pb), "Quarto include embeds the same bank")
for f in ["_items.csv", "_categories.csv", "_build.R", "_run_build.R"]: (T / f).unlink()
shutil.rmtree(R)
sys.exit(0 if ok else 1)
