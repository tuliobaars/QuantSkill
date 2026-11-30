#!/usr/bin/env Rscript
# ===========================================================================
#  Development build (run from the package root):
#     Rscript data-raw/build.R            validate bank + rebuild every target
#     Rscript data-raw/build.R --check    validate only
#
#  inst/extdata/question_bank.xlsx  ->  inst/extdata/{question_bank.parquet, question_bank.json,
#                                                     categories.json, validation_report.csv}
#  srcjs/js/*.js, srcjs/css/*.css   ->  inst/app/www/quantskill.{js,css}     (Shiny)
#  srcjs/index.html                 ->  inst/html/template.html
#                                       inst/html/quantskill.html           (standalone)
#                                       inst/quarto/_quantskill-*.html      (Quarto includes)
#  Mirrors data-raw/build.py. Needs readxl and nanoparquet (or arrow).
# ===========================================================================
args <- commandArgs(trailingOnly = FALSE)
f <- sub("^--file=", "", args[grep("^--file=", args)])
root <- if (length(f)) normalizePath(file.path(dirname(f), ".."), winslash = "/") else normalizePath(".", winslash = "/")
if (!file.exists(file.path(root, "DESCRIPTION"))) stop("Run from the package root: Rscript data-raw/build.R")

if (requireNamespace("pkgload", quietly = TRUE)) {
  pkgload::load_all(root, export_all = TRUE, helpers = FALSE, quiet = TRUE)
} else {
  for (r in sort(list.files(file.path(root, "R"), pattern = "\\.R$", full.names = TRUE))) sys.source(r, envir = globalenv())
}

read_text <- function(p) { x <- readChar(p, file.info(p)$size, useBytes = TRUE); Encoding(x) <- "UTF-8"; x }
assemble_js <- function() {
  files <- sort(list.files(file.path(root, "srcjs", "js"), pattern = "\\.js$", full.names = TRUE), method = "radix")
  parts <- vapply(files, function(f) paste0("/* ---- ", basename(f), " ---- */\n", read_text(f)), "")  # same layout as build.py
  js <- paste0("/*! QuantSkill | skills, measured | built ", format(Sys.Date()), " */\n(function () {\n",
               paste(parts, collapse = "\n"), "\n})();\n")
  if (grepl("</script", js, ignore.case = TRUE) || grepl("<!--", js, fixed = TRUE)) stop("JS bundle contains '</script' or '<!--'")
  js
}
assemble_css <- function() {
  files <- sort(list.files(file.path(root, "srcjs", "css"), pattern = "\\.css$", full.names = TRUE), method = "radix")
  paste(vapply(files, read_text, ""), collapse = "\n")
}

check_only <- "--check" %in% commandArgs(trailingOnly = TRUE)
ext <- file.path(root, "inst", "extdata")
res <- qs_build_bank(file.path(ext, "question_bank.xlsx"), ext, check_only = check_only)
if (!isTRUE(res$ok)) { if (!interactive()) quit(status = 1) else stop("Bank has errors") }
if (!check_only) {
  www <- file.path(root, "inst", "app", "www")
  qs_write_atomic(assemble_js(), file.path(www, "quantskill.js"))
  qs_write_atomic(assemble_css(), file.path(www, "quantskill.css"))
  tpl <- file.path(root, "inst", "html", "template.html")
  file.copy(file.path(root, "srcjs", "index.html"), tpl, overwrite = TRUE)
  qs_export_html(file.path(root, "inst", "html", "quantskill.html"), ext, www = www, template = tpl)
  qs_export_quarto(file.path(root, "inst", "quarto"), ext, www = www)
  message("Front-end assembled: inst/app/www, inst/html/quantskill.html, inst/quarto includes")
}
