# Question bank I/O -------------------------------------------------------------

QS_BUNDLE_COLUMNS <- c(
  "id", "status", "category_id", "topic", "difficulty", "type", "prompt", "code", "code_lang",
  "options_json", "answer_json", "option_scores_json", "explanation", "expected_response",
  "irt_a", "irt_b", "irt_c", "spa1", "spa2", "clinical_relevance", "format", "interview_priority",
  "source_id", "source_section", "tags"
)

#' Location of the question bank shipped with the package
#'
#' The folder contains `question_bank.xlsx` (authoring workbook),
#' `question_bank.parquet` (export), `question_bank.json` (app bundle) and
#' `categories.json`. Build your own bank with [qs_build_bank()] and point the
#' app to it with `run_app(bank_dir = ...)` or the `QUANTSKILL_BANK` variable.
#' @return Path to the bank folder.
#' @export
qs_bank_dir <- function() {
  d <- system.file("extdata", package = "quantskill")
  if (!nzchar(d)) stop("The quantskill bank folder was not found. Is the package installed or loaded?", call. = FALSE)
  d
}

#' Read the question bank
#'
#' Reads `question_bank.parquet` with \pkg{nanoparquet} or \pkg{arrow} and
#' falls back to the JSON bundle when neither is installed. Only items with
#' status `active` or `starter` are returned.
#' @param dir Bank folder (see [qs_bank_dir()]).
#' @return A data frame with one row per item (row names are item ids) and a
#'   `version` attribute.
#' @export
qs_read_bank <- function(dir = qs_bank_dir()) {
  parquet <- file.path(dir, "question_bank.parquet")
  json <- file.path(dir, "question_bank.json")
  df <- NULL
  version <- NA_character_
  if (file.exists(parquet)) {
    if (requireNamespace("nanoparquet", quietly = TRUE)) {
      df <- as.data.frame(nanoparquet::read_parquet(parquet), stringsAsFactors = FALSE)
    } else if (requireNamespace("arrow", quietly = TRUE)) {
      df <- as.data.frame(arrow::read_parquet(parquet), stringsAsFactors = FALSE)
    }
  }
  if (is.null(df)) {
    if (!file.exists(json)) {
      have <- if (dir.exists(dir)) list.files(dir) else character()
      stop("No question bank found in ", dir, ".\n",
           "Expected question_bank.json (and question_bank.parquet, read with nanoparquet or arrow). ",
           "Files there: ", if (length(have)) paste(have, collapse = ", ") else "none", ".\n",
           if (file.exists(parquet)) "question_bank.parquet exists: install.packages(\"nanoparquet\") to read it.\n" else "",
           if (file.exists(file.path(dir, "question_bank.xlsx")))
             "Rebuild the bank from the workbook with qs_build_bank() or Rscript data-raw/build.R.\n"
           else "The package files look incomplete: re-download or re-extract the complete package.\n",
           call. = FALSE)
    }
    b <- jsonlite::fromJSON(json, simplifyVector = TRUE)
    version <- b$version %||% NA_character_
    df <- as.data.frame(lapply(b$items, function(v) {
      if (is.list(v)) { v[vapply(v, is.null, logical(1))] <- NA; v <- unlist(v) }
      v
    }), stringsAsFactors = FALSE)
  }
  if ("bank_version" %in% names(df) && length(df$bank_version) && !is.na(df$bank_version[1])) version <- df$bank_version[1]
  for (col in setdiff(QS_BUNDLE_COLUMNS, names(df))) df[[col]] <- NA
  df$irt_a <- as.numeric(df$irt_a)
  df$irt_b <- as.numeric(df$irt_b)
  df$irt_c <- as.numeric(df$irt_c)
  df <- df[df$status %in% c("active", "starter"), , drop = FALSE]
  rownames(df) <- df$id
  attr(df, "version") <- if (is.na(version)) "local" else version
  df
}

qs_read_categories <- function(dir = qs_bank_dir()) {
  path <- file.path(dir, "categories.json")
  if (!file.exists(path)) stop("Missing ", path, call. = FALSE)
  jsonlite::fromJSON(path, simplifyVector = TRUE)
}

#' The bundle sent to the browser. In secure mode the answer keys of
#' auto-scored items are removed: the server grades every answer.
#' @noRd
qs_bundle_json <- function(bank, categories, version, secure = TRUE) {
  items <- bank[, QS_BUNDLE_COLUMNS, drop = FALSE]
  if (secure) {
    auto <- items$type != "open"
    items$answer_json[auto] <- NA
    items$option_scores_json[auto] <- NA
    items$explanation[auto] <- NA
  }
  qs_to_json(list(
    schema = "quantskill/bank@1", version = version, built = qs_now(), secure = secure,
    categories = categories, items = lapply(items, function(v) I(unname(v)))
  ))
}

#' Answer key and parameters of one item (server side only).
#' @noRd
qs_item_key <- function(bank, item_id) {
  if (!is.character(item_id) || length(item_id) != 1 || !item_id %in% bank$id) stop("Unknown question id: ", item_id, call. = FALSE)
  it <- bank[item_id, ]
  # scenario keys are a list of step objects: keep them as lists
  parse <- function(x) if (is.na(x) || !nzchar(x)) NULL else jsonlite::fromJSON(x, simplifyVector = !identical(it$type, "scenario"))
  list(id = it$id, type = it$type, category_id = it$category_id, topic = it$topic, difficulty = it$difficulty,
       answer = parse(it$answer_json), scores = parse(it$option_scores_json),
       explanation = if (is.na(it$explanation)) "" else it$explanation,
       a = it$irt_a, b = it$irt_b, c = it$irt_c)
}
