# Question bank build: workbook -> validated parquet / JSON ----------------------
# (the front-end assembly from srcjs/ is a development step: data-raw/build.R)

QS_LETTERS  <- c("A", "B", "C", "D", "E", "F")
QS_STATUSES <- c("active", "starter", "draft", "retired")
QS_TYPES    <- c("single", "multi", "order", "sjt", "open", "scenario")   # + "step" rows, attached to a scenario
QS_DIFF     <- c(easy = "Easy", moderate = "Moderate", advanced = "Advanced")
QS_DIFF_B   <- c(Easy = -1.25, Moderate = 0, Advanced = 1.25)
# Nine-point difficulty rating (tier +/- 0.4 logits); sets irt_b when irt_b is blank.
QS_RATING_B <- c("E-" = -1.65, "E" = -1.25, "E+" = -0.85, "M-" = -0.4, "M" = 0, "M+" = 0.4,
                 "A-" = 0.85, "A" = 1.25, "A+" = 1.65)
QS_TYPE_A   <- c(single = 1.5, multi = 1.7, order = 1.5, sjt = 1.1, open = 1.3, scenario = 1.4)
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
#' @noRd
qs_validate_items <- function(items, cats) {
  errors <- character()
  warns <- list()
  cat_ids <- tolower(vapply(cats$category_id, qs_txt, ""))
  cat_label <- stats::setNames(vapply(cats$label, qs_txt, ""), cat_ids)
  out <- list(); seen <- list(); prompts <- list()
  err  <- function(row, m) errors <<- c(errors, sprintf("items row %d: %s", row, m))
  warn <- function(row, id, m) warns[[length(warns) + 1]] <<- data.frame(row = row, id = id, warning = m, stringsAsFactors = FALSE)
  g <- function(r, col) if (col %in% names(r)) qs_txt(r[[col]]) else ""

  # Scenario steps: rows of type "step" with id "<scenario id>.<k>", attached to their scenario row.
  steps <- list(); step_rows <- integer()
  for (i in seq_len(nrow(items))) {
    r <- items[i, , drop = FALSE]; row <- i + 1L
    if (tolower(g(r, "type")) != "step") next
    step_rows <- c(step_rows, i)
    id <- g(r, "id")
    m <- regmatches(id, regexec("^(.+)\\.([0-9]+)$", id))[[1]]
    if (!length(m)) { err(row, sprintf("%s: step ids must be '<scenario id>.<step number>', e.g. GIT-050.1", if (nzchar(id)) id else "(no id)")); next }
    if (!is.null(seen[[id]])) { err(row, sprintf("duplicate id '%s' (also row %d)", id, seen[[id]])); next }
    seen[[id]] <- row
    raw <- vapply(tolower(QS_LETTERS), function(l) g(r, paste0("option_", l)), "")
    filled <- which(nzchar(raw))
    opts <- if (length(filled)) unname(raw[seq_len(max(filled))]) else character()
    if (any(!nzchar(opts))) err(row, sprintf("%s: options must be contiguous (no empty option before a filled one)", id))
    if (length(opts) < 2) err(row, sprintf("%s: a step needs at least 2 options", id))
    if (!nzchar(g(r, "prompt"))) err(row, sprintf("%s: empty step prompt", id))
    sc <- NULL
    if (nzchar(g(r, "option_scores"))) {
      sc <- suppressWarnings(as.numeric(strsplit(g(r, "option_scores"), "[,;[:space:]]+")[[1]]))
      sc <- sc[!is.na(sc)]
      if (length(sc) != length(opts) || any(sc < 0 | sc > 1)) {
        err(row, sprintf("%s: option_scores need one value in 0-1 per option (%d)", id, length(opts))); sc <- NULL
      } else if (max(sc) < 1) warn(row, id, "no option scores 1 (best answer should score 1)")
    }
    correct <- toupper(strsplit(g(r, "correct"), "[,;[:space:]]+")[[1]]); correct <- correct[nzchar(correct)]
    if (length(sc)) best <- which.max(sc) - 1L
    else if (length(correct) == 1 && correct %in% QS_LETTERS[seq_len(max(length(opts), 1))]) best <- match(correct, QS_LETTERS) - 1L
    else { err(row, sprintf("%s: a step needs exactly one correct letter, or option_scores", id)); best <- 0L }
    if (!nzchar(g(r, "explanation"))) warn(row, id, "step without explanation (shown in the feedback)")
    code <- g(r, "code")
    steps[[m[2]]] <- c(steps[[m[2]]], list(list(k = as.integer(m[3]), row = row,
      public = list(prompt = g(r, "prompt"), code = if (nzchar(code)) code else NULL,
                    lang = if (nzchar(code)) (if (nzchar(g(r, "code_lang"))) g(r, "code_lang") else "r") else NULL,
                    options = I(opts)),
      key = list(best = as.integer(best), scores = if (length(sc)) I(sc) else NULL,
                 explanation = if (nzchar(g(r, "explanation"))) g(r, "explanation") else NULL))))
  }

  for (i in seq_len(nrow(items))) {
    if (i %in% step_rows) next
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
    rating <- toupper(gsub("\u2212", "-", g(r, "difficulty_rating"), fixed = TRUE))
    if (nzchar(rating) && !rating %in% names(QS_RATING_B)) {
      err(row, sprintf("%s: difficulty_rating '%s' must be one of %s", id, rating, paste(names(QS_RATING_B), collapse = ", "))); rating <- ""
    } else if (nzchar(rating) && !is.na(diff) && substr(rating, 1, 1) != substr(diff, 1, 1)) {
      err(row, sprintf("%s: difficulty_rating '%s' does not match difficulty '%s'", id, rating, diff)); rating <- ""
    }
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
    answer <- NULL; scores <- NULL; steps_public <- NULL; irt_c <- NULL
    if (type == "scenario") {
      parts <- steps[[id]]; steps[[id]] <- NULL
      if (length(parts)) parts <- parts[order(vapply(parts, function(p) p$k, 1L))]
      if (!identical(vapply(parts, function(p) p$k, 1L), seq_along(parts)))
        err(row, sprintf("%s: scenario steps must be numbered %s.1, %s.2, ... without gaps", id, id, id))
      if (length(parts) < 2) err(row, sprintf("%s: a scenario needs at least 2 steps (rows of type 'step' with id %s.1, %s.2, ...)", id, id, id))
      if (n > 0) err(row, sprintf("%s: a scenario row has no options; put them on its step rows", id))
      steps_public <- lapply(parts, function(p) p$public)
      answer <- lapply(parts, function(p) p$key)
      n <- length(parts)
      chance <- vapply(parts, function(p) if (length(p$key$scores)) mean(p$key$scores) else 1 / max(length(p$public$options), 2), 0)
      irt_c <- if (length(chance)) round(mean(chance), 4) else 0
      if (!nzchar(g(r, "explanation"))) warn(row, id, "scenario without a debrief in 'explanation'")
    } else if (type != "open") {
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
      options_json = if (type == "scenario") qs_to_json(steps_public) else if (type != "open") qs_to_json(I(unname(opts))) else NA_character_,
      answer_json = if (type == "scenario") qs_to_json(answer) else if (!is.null(answer)) qs_to_json(I(as.integer(answer))) else NA_character_,
      option_scores_json = if (length(scores)) qs_to_json(I(scores)) else NA_character_,
      explanation = qs_na(g(r, "explanation")), expected_response = qs_na(g(r, "expected_response")),
      irt_a = if (is.na(a)) unname(QS_TYPE_A[type]) else a,
      irt_b = if (!is.na(b)) b else if (nzchar(rating)) unname(QS_RATING_B[rating]) else unname(if (is.na(diff)) 0 else QS_DIFF_B[diff]),
      irt_c = if (type == "scenario") irt_c else qs_guess_c(type, n),
      spa1 = qs_na(g(r, "spa1")), spa2 = qs_na(g(r, "spa2")), clinical_relevance = qs_na(g(r, "clinical_relevance")),
      format = qs_na(g(r, "format")), interview_priority = qs_na(g(r, "interview_priority")),
      source = qs_na(g(r, "source")), source_id = qs_na(g(r, "source_id")), source_section = qs_na(g(r, "source_section")),
      tags = qs_na(g(r, "tags")), stringsAsFactors = FALSE)
  }
  for (parent in names(steps)) for (p in steps[[parent]])
    err(p$row, sprintf("step of '%s', but there is no scenario row with that id", parent))
  rows <- if (length(out)) do.call(rbind, out) else NULL
  warnings <- if (length(warns)) do.call(rbind, warns) else data.frame(row = integer(), id = character(), warning = character())
  list(rows = rows, errors = errors, warnings = warnings)
}

#' How well would "always pick the longest option" score? Keep close to chance.
#' @noRd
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

#' Parse a JSON array of strings written by qs_to_json.
#' @noRd
qs_parse_json_strings <- function(x) {
  if (requireNamespace("jsonlite", quietly = TRUE)) return(jsonlite::fromJSON(x))
  inner <- sub("^\\[\"", "", sub("\"\\]$", "", x))
  parts <- strsplit(inner, "\",\"", fixed = TRUE)[[1]]
  parts <- gsub("\\u003c", "<", parts, fixed = TRUE)
  gsub("\\\\(.)", "\\1", parts)
}

qs_categories_list <- function(cats) {
  lapply(seq_len(nrow(cats)), function(i) {
    c <- cats[i, , drop = FALSE]
    l <- list(category_id = tolower(qs_txt(c$category_id)), label = qs_txt(c$label), short = qs_txt(c$short),
              color = qs_txt(c$color), color2 = qs_txt(c$color2), order = as.integer(as.numeric(qs_txt(c$order))),
              group = if ("group" %in% names(c)) qs_txt(c$group) else "", tagline = qs_txt(c$tagline))
    for (k in 1:5) l[[paste0("level_", k)]] <- qs_txt(c[[paste0("level_", k)]])
    l
  })
}

#' Build the question bank from the authoring workbook
#'
#' Validates every row of the `items` sheet (ids, categories, option letters,
#' scenario scores, difficulty ratings, ...), prints quality warnings and a
#' test-wiseness audit, and writes the bank files used by the app:
#' `question_bank.parquet` (all items), `question_bank.json` (app bundle),
#' `categories.json` and `validation_report.csv`. The optional
#' `difficulty_rating` column (`E-`, `E`, `E+`, `M-`, `M`, `M+`, `A-`, `A`, `A+`)
#' sets an item's IRT difficulty unless `irt_b` is given.
#' @param xlsx Authoring workbook (sheets `items` and `categories`), e.g. a
#'   copy of `file.path(qs_bank_dir(), "question_bank.xlsx")`.
#' @param outdir Output folder (created if needed). Use it with
#'   `run_app(bank_dir = outdir)` and [qs_export_html()].
#' @param check_only Only validate.
#' @return Invisibly, a list with `ok`, `version`, `errors`, `warnings` and `n_items`.
#' @examples
#' \dontrun{
#' file.copy(file.path(qs_bank_dir(), "question_bank.xlsx"), "my_bank.xlsx")
#' # ... edit my_bank.xlsx in Excel ...
#' qs_build_bank("my_bank.xlsx", "my_bank")
#' run_app(bank_dir = "my_bank")
#' }
#' @export
qs_build_bank <- function(xlsx, outdir = dirname(xlsx), check_only = FALSE) {
  if (!file.exists(xlsx)) stop(xlsx, " not found.", call. = FALSE)
  if (!requireNamespace("readxl", quietly = TRUE)) stop("qs_build_bank() needs the readxl package.", call. = FALSE)
  items <- as.data.frame(readxl::read_excel(xlsx, sheet = "items", col_types = "text", na = character()), stringsAsFactors = FALSE)
  cats  <- as.data.frame(readxl::read_excel(xlsx, sheet = "categories", col_types = "text", na = character()), stringsAsFactors = FALSE)
  qs_build_bank_from(items, cats, outdir, check_only)
}

qs_build_bank_from <- function(items, cats, outdir, check_only = FALSE) {
  cats <- cats[nzchar(trimws(cats$category_id)), , drop = FALSE]
  v <- qs_validate_items(items, cats)
  qs_ensure_dir(outdir)
  utils::write.csv(v$warnings, file.path(outdir, "validation_report.csv"), row.names = FALSE)
  n <- if (is.null(v$rows)) 0L else nrow(v$rows)
  message(sprintf("Validated %d items: %d error(s), %d warning(s) (see validation_report.csv)", n, length(v$errors), nrow(v$warnings)))
  res <- list(ok = !length(v$errors), version = NA_character_, errors = v$errors, warnings = v$warnings, n_items = n)
  if (length(v$errors)) { message(paste0("  ERROR ", utils::head(v$errors, 50), collapse = "\n")); return(invisible(res)) }
  message(qs_testwise_audit(v$rows))
  if (check_only) return(invisible(res))
  rows <- v$rows
  built <- qs_now()
  tmp <- tempfile(); writeLines(qs_to_json(rows), tmp)
  version <- paste0(format(Sys.Date(), "%Y.%m.%d"), "-", substr(unname(tools::md5sum(tmp)), 1, 8)); unlink(tmp)
  rows$bank_version <- version; rows$built_at <- built
  rows <- rows[, QS_PARQUET_COLUMNS]
  pq <- file.path(outdir, "question_bank.parquet")
  if (requireNamespace("nanoparquet", quietly = TRUE)) nanoparquet::write_parquet(rows, pq)
  else if (requireNamespace("arrow", quietly = TRUE)) arrow::write_parquet(rows, pq)
  else warning("Neither nanoparquet nor arrow is installed: the parquet export was NOT written.", call. = FALSE)
  cat_list <- qs_categories_list(cats)
  live <- rows[rows$status %in% c("active", "starter"), , drop = FALSE]
  bundle <- qs_to_json(list(schema = "quantskill/bank@1", version = version, built = built, secure = FALSE,
                            categories = cat_list, items = lapply(live[, QS_BUNDLE_COLUMNS], function(v) I(unname(v)))))
  qs_write_atomic(bundle, file.path(outdir, "question_bank.json"))
  qs_write_atomic(qs_to_json(cat_list), file.path(outdir, "categories.json"))
  n_auto <- sum(live$auto_gradable)
  message(sprintf("Bank %s: %d items | app uses %d (%d auto-scored, %d interview)", version, nrow(rows), nrow(live), n_auto, nrow(live) - n_auto))
  res$version <- version
  invisible(res)
}
