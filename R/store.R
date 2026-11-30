# Server-side storage ------------------------------------------------------------
#
# Everything the Shiny app stores lives under one results folder (plain files,
# easy to back up, inspect and archive):
#
#   results/
#     sessions/<sessionId>.json           live state of every assessment: meta, status,
#                                         resume code and every answer graded so far
#     sessions/<sessionId>.snapshot.json  latest copy of the browser's session (for resuming)
#     sessions/codes/<CODE>               resume code -> session id
#     completed/<stamp>_<name>_<id>.json  finished results (browser payload + server block)
#     interviews/<interviewId>.json       interview plans, grades and notes (live + final)
#     pdf/*.pdf                           archived PDF reports
#     responses.csv                       one row per graded answer of finished assessments
#     audit.log                           one JSON line per event (start, attach, resume,
#                                         disconnect, finish, ...)

qs_slug <- function(x) {
  if (is.null(x) || !length(x) || is.na(x[1])) x <- "anonymous"
  x <- as.character(x[1])
  t <- suppressWarnings(iconv(x, to = "ASCII//TRANSLIT", sub = ""))
  x <- tolower(if (is.na(t)) x else t)
  x <- gsub("[^a-z0-9]+", "-", x)
  x <- gsub("^-|-$", "", x)
  if (nzchar(x)) substr(x, 1, 40) else "anonymous"
}

qs_ensure_dir <- function(dir) { dir.create(dir, recursive = TRUE, showWarnings = FALSE); dir }

#' Write text atomically (temp file + rename) so readers never see partial files.
#' @noRd
qs_write_atomic <- function(text, path) {
  qs_ensure_dir(dirname(path))
  tmp <- paste0(path, ".tmp-", Sys.getpid(), "-", sample.int(1e6, 1))
  writeBin(charToRaw(enc2utf8(paste(text, collapse = "\n"))), tmp)
  if (!file.rename(tmp, path)) { file.copy(tmp, path, overwrite = TRUE); unlink(tmp) }
  invisible(path)
}

qs_audit_write <- function(dir, event, session_id = NULL, user = NULL, token = NULL, detail = NULL) {
  line <- qs_to_json(list(time = qs_now(), event = event, sessionId = session_id,
                          user = if (is.list(user)) user$name %||% NULL else user,
                          shiny = token, detail = detail))
  qs_ensure_dir(dir)
  cat(line, "\n", file = file.path(dir, "audit.log"), append = TRUE, sep = "")
  invisible(NULL)
}

# ---- assessment sessions ------------------------------------------------------

qs_session_file <- function(dir, sid) file.path(dir, "sessions", paste0(qs_check_id(sid, "session id"), ".json"))
qs_snapshot_file <- function(dir, sid) file.path(dir, "sessions", paste0(qs_check_id(sid, "session id"), ".snapshot.json"))

qs_session_load <- function(dir, sid) {
  f <- qs_session_file(dir, sid)
  if (!file.exists(f)) return(NULL)
  qs_from_json(qs_read_file(f))
}

qs_session_save <- function(dir, s) {
  s$updatedAt <- qs_now()
  s$answered <- length(s$graded)
  if (!length(s$graded)) s$graded <- structure(list(), names = character())
  qs_write_atomic(qs_to_json(s), qs_session_file(dir, s$sessionId))
  invisible(s)
}

#' Load (or create), modify and save a session record; graded answers are
#' merged so that two browser tabs never overwrite each other's answers.
#' @noRd
qs_session_update <- function(dir, sid, fun) {
  s <- qs_session_load(dir, sid)
  if (is.null(s)) s <- list(sessionId = sid, status = "in_progress", createdAt = qs_now(), connections = 0L,
                            graded = structure(list(), names = character()))
  s <- fun(s)
  qs_session_save(dir, s)
}

qs_normalise_code <- function(code) {
  code <- toupper(gsub("[^A-Za-z0-9]", "", as.character(code %||% "")))
  if (!grepl("^[A-Z0-9]{8}$", code)) NULL else code
}
qs_format_code <- function(code) paste0(substr(code, 1, 4), "-", substr(code, 5, 8))
qs_new_code <- function() paste(sample(strsplit("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", "")[[1]], 8, replace = TRUE), collapse = "")

#' Register a resume code for a session; returns the code actually stored.
#' @noRd
qs_register_code <- function(dir, sid, wanted = NULL) {
  cdir <- qs_ensure_dir(file.path(dir, "sessions", "codes"))
  code <- qs_normalise_code(wanted) %||% qs_new_code()
  for (i in 1:20) {
    f <- file.path(cdir, code)
    if (!file.exists(f)) { writeLines(sid, f); return(code) }
    if (identical(readLines(f, warn = FALSE)[1], sid)) return(code)
    code <- qs_new_code()
  }
  stop("Could not allocate a resume code.", call. = FALSE)
}

qs_session_by_code <- function(dir, code) {
  code <- qs_normalise_code(code)
  if (is.null(code)) return(NULL)
  f <- file.path(dir, "sessions", "codes", code)
  if (!file.exists(f)) return(NULL)
  readLines(f, warn = FALSE)[1]
}

# ---- finished results -----------------------------------------------------------

qs_save_result <- function(result_json, user_name, session_id, dir) {
  stamp <- gsub("[^0-9-]", "", format(Sys.time(), "%Y%m%d-%H%M%OS3"))
  fn <- sprintf("%s_%s_%s.json", stamp, substr(qs_slug(user_name), 1, 24), qs_slug(session_id))
  qs_write_atomic(result_json, file.path(dir, "completed", fn))
  fn
}

qs_append_responses <- function(rows, dir) {
  if (is.null(rows) || !nrow(rows)) return(invisible(NULL))
  qs_ensure_dir(dir)
  path <- file.path(dir, "responses.csv")
  new <- !file.exists(path)
  utils::write.table(rows, path, sep = ",", row.names = FALSE, col.names = new, append = !new,
                     qmethod = "double", fileEncoding = "UTF-8")
  invisible(path)
}

#' All completed results as one JSON array string (verbatim, no re-encoding).
#' @noRd
qs_results_json <- function(dir) {
  files <- sort(list.files(file.path(dir, "completed"), pattern = "\\.json$", full.names = TRUE))
  if (!length(files)) return(qs_json_verbatim("[]"))
  qs_json_verbatim(paste0("[", paste(vapply(files, qs_read_file, character(1)), collapse = ","), "]"))
}
