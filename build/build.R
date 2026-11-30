#!/usr/bin/env Rscript
# ===========================================================================
#  QuantSkill build (R)
#    bank/question_bank.xlsx  ->  bank/question_bank.parquet
#                                 bank/question_bank.json, bank/categories.json
#                                 bank/validation_report.csv
#                                 dist/quantskill.html            (1) standalone
#                                 quarto/_quantskill-*.html       (2) Quarto includes
#                                 www/quantskill.{js,css}         (3) Shiny assets
#
#  Usage (from the project root):
#    Rscript build/build.R            validate + export + assemble
#    Rscript build/build.R --check    validate only
#
#  Needs: readxl, and nanoparquet (preferred) or arrow for the parquet export.
#  Mirrors build/build.py (either one can be used).
# ===========================================================================

qs_root <- function() {
  args <- commandArgs(trailingOnly = FALSE)
  f <- sub("^--file=", "", args[grep("^--file=", args)])
  if (length(f)) return(normalizePath(file.path(dirname(f), ".."), winslash = "/"))
  if (file.exists(file.path("build", "build.R"))) return(normalizePath(".", winslash = "/"))
  if (file.exists("build.R") && file.exists(file.path("..", "app.R"))) return(normalizePath("..", winslash = "/"))
  stop("Run this script from the project root, e.g.  Rscript build/build.R")
}

QS_LETTERS  <- c("A", "B", "C", "D", "E", "F")
QS_STATUSES <- c("active", "starter", "draft", "retired")
QS_TYPES    <- c("single", "multi", "order", "sjt", "open")
QS_DIFF     <- c(easy = "Easy", moderate = "Moderate", advanced = "Advanced")
QS_DIFF_B   <- c(Easy = -1.25, Moderate = 0, Advanced = 1.25)
QS_TYPE_A   <- c(single = 1.5, multi = 1.7, order = 1.5, sjt = 1.1, open = 1.3)
QS_PARQUET_COLUMNS <- c(
  "id", "status", "category_id", "category", "topic", "difficulty", "difficulty_rank", "type",
  "auto_gradable", "prompt", "code", "code_lang", "n_options", "options_json", "answer_json",
  "option_scores_json", "explanation", "expected_response", "irt_a", "irt_b", "irt_c",
  "spa1", "spa2", "clinical_relevance", "format", "interview_priority",
  "source", "source_id", "source_section", "tags", "bank_version", "built_at")

qs_txt <- function(x) {
  if (is.null(x) || length(x) == 0 || is.na(x)) return("")
  s <- gsub("\r\n?", "\n", as.character(x))
  s <- trimws(s)
  if (tolower(s) == "nan") "" else s
}
qs_na <- function(s) if (nzchar(s)) s else NA_character_

qs_guess_c <- function(type, n) {
  switch(type,
    single = round(1 / max(n, 2), 4),
    sjt = 0.2,
    order = round(max(0.02, 1 / factorial(max(n, 2))), 4),
    multi = 0.05,
    0)
}

#' Validate the items sheet and resolve it into the parquet schema.
#' @return list(rows = data.frame, errors = character, warnings = data.frame)
qs_validate_items <- function(items, cats) {
  errors <- character()
  warns <- list()
  cat_ids <- tolower(vapply(cats$category_id, qs_txt, ""))
  cat_label <- stats::setNames(vapply(cats$label, qs_txt, ""), cat_ids)
  out <- list(); seen <- list(); prompts <- list()
  err  <- function(row, m) errors <<- c(errors, sprintf("items row %d: %s", row, m))
  warn <- function(row, id, m) warns[[length(warns) + 1]] <<- data.frame(row = row, id = id, warning = m, stringsAsFactors = FALSE)
  g <- function(r, col) if (col %in% names(r)) qs_txt(r[[col]]) else ""

  for (i in seq_len(nrow(items))) {
    r <- items[i, , drop = FALSE]; row <- i + 1L
    id <- g(r, "id")
    if (!nzchar(id) && !nzchar(g(r, "prompt"))) next
    if (!nzchar(id)) { err(row, "missing id"); next }
    if (!is.null(seen[[id]])) { err(row, sprintf("duplicate id '%s' (also row %d)", id, seen[[id]])); next }
    seen[[id]] <- row
    status <- tolower(g(r, "status")); if (!nzchar(status)) status <- "active"
    if (!status %in% QS_STATUSES) err(row, sprintf("%s: status '%s' must be one of %s", id, status, paste(QS_STATUSES, collapse = "/")))
    cat <- tolower(g(r, "category"))
    if (!cat %in% cat_ids) err(row, sprintf("%s: category '%s' not in the categories sheet", id, cat))
    diff <- unname(QS_DIFF[tolower(g(r, "difficulty"))])
    if (length(diff) == 0 || is.na(diff)) { err(row, sprintf("%s: difficulty '%s' must be Easy/Moderate/Advanced", id, g(r, "difficulty"))); diff <- NA_character_ }
    type <- tolower(g(r, "type"))
    if (!type %in% QS_TYPES) { err(row, sprintf("%s: type '%s' not in %s", id, type, paste(QS_TYPES, collapse = "/"))); next }
    prompt <- g(r, "prompt")
    if (!nzchar(prompt)) err(row, sprintf("%s: empty prompt", id))
    key <- paste0(if (type == "open") "open|" else "auto|", trimws(gsub("\\W+", " ", tolower(prompt), perl = TRUE)))
    if (!is.null(prompts[[key]]) && status %in% c("active", "starter")) warn(row, id, paste("same prompt as", prompts[[key]]))
    if (is.null(prompts[[key]])) prompts[[key]] <- id

    raw_opts <- vapply(tolower(QS_LETTERS), function(l) g(r, paste0("option_", l)), "")
    filled <- which(nzchar(raw_opts))
    opts <- if (length(filled)) raw_opts[seq_len(max(filled))] else character()
    if (any(!nzchar(opts))) err(row, sprintf("%s: options must be contiguous (no empty option before a filled one)", id))
    n <- length(opts)
    correct <- toupper(strsplit(g(r, "correct"), "[,;[:space:]]+")[[1]])
    correct <- correct[nzchar(correct)]
    answer <- NULL; scores <- NULL
    if (type != "open") {
      if (n < 2) err(row, sprintf("%s: %s items need at least 2 options", id, type))
      valid <- QS_LETTERS[seq_len(max(n, 1))]
      bad <- correct[!correct %in% valid]
      if (length(bad)) err(row, sprintf("%s: 'correct' has invalid letters %s", id, paste(bad, collapse = ",")))
      idx <- match(correct[correct %in% valid], QS_LETTERS) - 1L
      if (type == "single") {
        if (length(idx) != 1) err(row, sprintf("%s: single items need exactly one correct letter", id))
        answer <- idx[1]
      } else if (type == "multi") {
        if (!length(idx)) err(row, sprintf("%s: multi items need at least one correct letter", id))
        if (length(idx) == 1) warn(row, id, "multi item with a single correct option (consider type=single)")
        if (length(idx) == n) warn(row, id, "every option is correct")
        answer <- sort(unique(idx))
      } else if (type == "order") {
        if (!identical(sort(idx), seq_len(n) - 1L)) err(row, sprintf("%s: order items need every letter exactly once in 'correct'", id))
        answer <- idx
      } else if (type == "sjt") {
        sc <- suppressWarnings(as.numeric(strsplit(g(r, "option_scores"), "[,;[:space:]]+")[[1]]))
        sc <- sc[!is.na(sc)]
        if (length(sc) != n) err(row, sprintf("%s: sjt items need one option_score per option (%d), got %d", id, n, length(sc)))
        else if (any(sc < 0 | sc > 1)) err(row, sprintf("%s: option_scores must be between 0 and 1", id))
        else if (max(sc) < 1) warn(row, id, "no option scores 1 (best answer should score 1)")
        scores <- sc
        answer <- if (length(sc)) which.max(sc) - 1L else idx[1]
      }
      if (!nzchar(g(r, "explanation"))) warn(row, id, "no explanation (shown as feedback, strongly recommended)")
      for (o in opts) if (grepl("\\b(all|none) of the above\\b", o, ignore.case = TRUE)) warn(row, id, sprintf("avoid '%s'", o))
      if (n >= 3 && type %in% c("single", "multi") && length(answer)) {
        lens <- nchar(opts); ci <- answer[1] + 1L
        if (type == "single" && lens[ci] > 2.2 * (sum(lens) - lens[ci]) / (n - 1))
          warn(row, id, "correct option is much longer than the distractors (a give-away)")
      }
    } else if (!nzchar(g(r, "expected_response"))) warn(row, id, "open question without expected_response")

    a <- suppressWarnings(as.numeric(g(r, "irt_a"))); b <- suppressWarnings(as.numeric(g(r, "irt_b")))
    if ((nzchar(g(r, "irt_a")) && is.na(a)) || (nzchar(g(r, "irt_b")) && is.na(b))) err(row, sprintf("%s: irt_a / irt_b must be numeric", id))
    code <- g(r, "code")
    out[[length(out) + 1]] <- data.frame(
      id = id, status = status, category_id = cat, category = if (cat %in% cat_ids) unname(cat_label[cat]) else cat,
      topic = if (nzchar(g(r, "topic"))) g(r, "topic") else "General",
      difficulty = diff, difficulty_rank = as.integer(match(diff, QS_DIFF)), type = type, auto_gradable = type != "open",
      prompt = prompt, code = qs_na(code), code_lang = if (nzchar(code)) (if (nzchar(g(r, "code_lang"))) g(r, "code_lang") else "r") else NA_character_,
      n_options = if (type != "open") as.integer(n) else 0L,
      options_json = if (type != "open") qs_to_json(I(unname(opts))) else NA_character_,
      answer_json = if (!is.null(answer)) qs_to_json(I(as.integer(answer))) else NA_character_,
      option_scores_json = if (length(scores)) qs_to_json(I(scores)) else NA_character_,
      explanation = qs_na(g(r, "explanation")), expected_response = qs_na(g(r, "expected_response")),
      irt_a = if (is.na(a)) unname(QS_TYPE_A[type]) else a,
      irt_b = if (is.na(b)) unname(if (is.na(diff)) 0 else QS_DIFF_B[diff]) else b,
      irt_c = qs_guess_c(type, n),
      spa1 = qs_na(g(r, "spa1")), spa2 = qs_na(g(r, "spa2")), clinical_relevance = qs_na(g(r, "clinical_relevance")),
      format = qs_na(g(r, "format")), interview_priority = qs_na(g(r, "interview_priority")),
      source = qs_na(g(r, "source")), source_id = qs_na(g(r, "source_id")), source_section = qs_na(g(r, "source_section")),
      tags = qs_na(g(r, "tags")), stringsAsFactors = FALSE)
  }
  rows <- if (length(out)) do.call(rbind, out) else NULL
  warnings <- if (length(warns)) do.call(rbind, warns) else data.frame(row = integer(), id = character(), warning = character())
  list(rows = rows, errors = errors, warnings = warnings)
}

#' How well would "always pick the longest option" score? Keep close to chance.
qs_testwise_audit <- function(rows) {
  live <- rows[rows$type %in% c("single", "sjt") & rows$status %in% c("active", "starter"), , drop = FALSE]
  if (!nrow(live)) return("Test-wiseness audit: no single-choice items.")
  got <- 0; chance <- 0
  for (i in seq_len(nrow(live))) {
    opts <- qs_parse_json_strings(live$options_json[i])
    ans <- as.integer(gsub("[^0-9]", "", live$answer_json[i]))
    sc <- if (!is.na(live$option_scores_json[i])) as.numeric(strsplit(gsub("[][]", "", live$option_scores_json[i]), ",")[[1]]) else NULL
    pick <- which.max(nchar(opts)) - 1L
    got <- got + (if (!is.null(sc)) sc[pick + 1] else as.numeric(pick == ans))
    chance <- chance + (if (!is.null(sc)) mean(sc) else 1 / length(opts))
  }
  sprintf("Test-wiseness audit: 'pick the longest option' would score %.0f%% (chance %.0f%%). Keep these close.",
          100 * got / nrow(live), 100 * chance / nrow(live))
}

#' Parse a JSON array of strings written by qs_to_json (no jsonlite needed).
qs_parse_json_strings <- function(x) {
  if (requireNamespace("jsonlite", quietly = TRUE)) return(jsonlite::fromJSON(x))
  inner <- sub("^\\[\"", "", sub("\"\\]$", "", x))
  parts <- strsplit(inner, "\",\"", fixed = TRUE)[[1]]
  parts <- gsub("\\u003c", "<", parts, fixed = TRUE)
  gsub("\\\\(.)", "\\1", parts)
}

qs_read_text <- function(path) paste(readLines(path, encoding = "UTF-8", warn = FALSE), collapse = "\n")
qs_write_text <- function(text, path) {
  dir.create(dirname(path), recursive = TRUE, showWarnings = FALSE)
  writeBin(charToRaw(enc2utf8(text)), path)
}
qs_replace_once <- function(text, marker, value) {
  pos <- regexpr(marker, text, fixed = TRUE)
  if (pos < 0) stop("Template marker not found: ", marker)
  paste0(substr(text, 1, pos - 1), value, substr(text, pos + attr(pos, "match.length"), nchar(text)))
}

qs_assemble_js <- function(root) {
  files <- sort(list.files(file.path(root, "src", "js"), pattern = "\\.js$", full.names = TRUE), method = "radix")
  parts <- vapply(files, function(f) paste0("/* ---- ", basename(f), " ---- */\n", qs_read_text(f)), "")
  js <- paste0("/*! QuantSkill | skills, measured | built ", format(Sys.Date()), " */\n(function () {\n",
               paste(parts, collapse = "\n"), "\n})();\n")
  if (grepl("</script", js, ignore.case = TRUE, fixed = FALSE) || grepl("<!--", js, fixed = TRUE))
    stop("JS bundle contains '</script' or '<!--', which would break inlining")
  js
}
qs_assemble_css <- function(root) {
  files <- sort(list.files(file.path(root, "src", "css"), pattern = "\\.css$", full.names = TRUE), method = "radix")
  paste(vapply(files, qs_read_text, ""), collapse = "\n")
}

qs_categories_list <- function(cats) {
  lapply(seq_len(nrow(cats)), function(i) {
    c <- cats[i, , drop = FALSE]
    l <- list(category_id = tolower(qs_txt(c$category_id)), label = qs_txt(c$label), short = qs_txt(c$short),
              color = qs_txt(c$color), color2 = qs_txt(c$color2), order = as.integer(as.numeric(qs_txt(c$order))),
              tagline = qs_txt(c$tagline))
    for (k in 1:5) l[[paste0("level_", k)]] <- qs_txt(c[[paste0("level_", k)]])
    l
  })
}

qs_build <- function(root = qs_root(), check_only = FALSE) {
  source(file.path(root, "R", "json.R"))
  xlsx <- file.path(root, "bank", "question_bank.xlsx")
  if (!file.exists(xlsx)) stop(xlsx, " not found.")
  if (!requireNamespace("readxl", quietly = TRUE)) stop("Please install.packages('readxl')")
  items <- as.data.frame(readxl::read_excel(xlsx, sheet = "items", col_types = "text", na = character()), stringsAsFactors = FALSE)
  cats  <- as.data.frame(readxl::read_excel(xlsx, sheet = "categories", col_types = "text", na = character()), stringsAsFactors = FALSE)
  cats  <- cats[nzchar(trimws(cats$category_id)), , drop = FALSE]

  v <- qs_validate_items(items, cats)
  utils::write.csv(v$warnings, file.path(root, "bank", "validation_report.csv"), row.names = FALSE)
  message(sprintf("Validated %d items: %d error(s), %d warning(s) (see bank/validation_report.csv)",
                  if (is.null(v$rows)) 0L else nrow(v$rows), length(v$errors), nrow(v$warnings)))
  if (length(v$errors)) { message(paste0("  ERROR ", utils::head(v$errors, 50), collapse = "\n")); return(invisible(FALSE)) }
  message(qs_testwise_audit(v$rows))
  if (check_only) return(invisible(TRUE))

  rows <- v$rows
  built <- format(Sys.time(), "%Y-%m-%dT%H:%M:%SZ", tz = "UTC")
  tmp <- tempfile(); writeLines(qs_to_json(rows), tmp)
  version <- paste0(format(Sys.Date(), "%Y.%m.%d"), "-", substr(unname(tools::md5sum(tmp)), 1, 8)); unlink(tmp)
  rows$bank_version <- version; rows$built_at <- built
  rows <- rows[, QS_PARQUET_COLUMNS]

  pq <- file.path(root, "bank", "question_bank.parquet")
  if (requireNamespace("nanoparquet", quietly = TRUE)) nanoparquet::write_parquet(rows, pq)
  else if (requireNamespace("arrow", quietly = TRUE)) arrow::write_parquet(rows, pq)
  else warning("Neither {nanoparquet} nor {arrow} is installed: parquet NOT written. install.packages('nanoparquet')")

  cat_list <- qs_categories_list(cats)
  live <- rows[rows$status %in% c("active", "starter"), , drop = FALSE]
  bundle_cols <- c("id", "status", "category_id", "topic", "difficulty", "type", "prompt", "code", "code_lang",
                   "options_json", "answer_json", "option_scores_json", "explanation", "expected_response",
                   "irt_a", "irt_b", "irt_c", "spa1", "spa2", "clinical_relevance", "format", "interview_priority",
                   "source_id", "source_section")
  bundle <- qs_to_json(list(schema = "quantskill/bank@1", version = version, built = built, secure = FALSE,
                            categories = cat_list, items = lapply(live[, bundle_cols], I)))
  qs_write_text(bundle, file.path(root, "bank", "question_bank.json"))
  qs_write_text(qs_to_json(cat_list), file.path(root, "bank", "categories.json"))

  js <- qs_assemble_js(root); css <- qs_assemble_css(root)
  bank_tag <- paste0("<script type=\"application/json\" id=\"quantskill-bank\">", bundle, "</script>")
  qs_write_text(js, file.path(root, "www", "quantskill.js"))
  qs_write_text(css, file.path(root, "www", "quantskill.css"))
  tpl <- qs_read_text(file.path(root, "src", "index.html"))
  html <- qs_replace_once(tpl, "<!--QS:CSS-->", paste0("<style>\n", css, "\n</style>"))
  html <- qs_replace_once(html, "<!--QS:BANK-->", bank_tag)
  html <- qs_replace_once(html, "<!--QS:JS-->", paste0("<script>\n", js, "\n</script>"))
  qs_write_text(html, file.path(root, "dist", "quantskill.html"))
  qs_write_text(paste0("<!-- generated by build/build.R; do not edit -->\n",
                       "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\">\n",
                       "<style>\n", css, "\n</style>\n"), file.path(root, "quarto", "_quantskill-head.html"))
  qs_write_text(paste0("<!-- generated by build/build.R; do not edit -->\n", bank_tag, "\n<script>\n", js, "\n</script>\n"),
                file.path(root, "quarto", "_quantskill-body.html"))
  n_auto <- sum(live$auto_gradable)
  message(sprintf("Bank %s: %d items in parquet | app uses %d (%d auto-scored, %d interview)",
                  version, nrow(rows), nrow(live), n_auto, nrow(live) - n_auto))
  invisible(TRUE)
}

if (!isTRUE(getOption("quantskill.build.no_main"))) {
  ok <- qs_build(check_only = "--check" %in% commandArgs(trailingOnly = TRUE))
  if (!isTRUE(ok) && !interactive()) quit(status = 1)
}
