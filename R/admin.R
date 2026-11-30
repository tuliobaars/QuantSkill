# Administration: retrieve, inspect and archive what the app stored ---------------

qs_default_results <- function() qs_env("QUANTSKILL_RESULTS", "results")

qs_null_chr <- function(x) if (is.null(x) || !length(x)) NA_character_ else as.character(x[[1]])
qs_null_num <- function(x) if (is.null(x) || !length(x)) NA_real_ else as.numeric(x[[1]])

#' Finished assessments
#'
#' Reads `results/completed/*.json`. Scores come from the server's own
#' re-scoring when available (the `verified` column tells whether the
#' browser's record matched the answers graded on the server). Everything is
#' on the 0-10 scale (levels are two-point bands); results recorded before
#' version 2.3 on the 1-5 scale are converted exactly from the stored ability
#' estimates (`scale = "upgraded"`).
#' @param dir Results folder of the app.
#' @param format `"long"` (one row per person and category, default) or
#'   `"wide"` (one row per assessment).
#' @return A data frame.
#' @examples
#' \dontrun{
#' res <- qs_results("results")
#' aggregate(score ~ team + category, res, mean)
#' }
#' @export
qs_results <- function(dir = qs_default_results(), format = c("long", "wide")) {
  format <- match.arg(format)
  files <- sort(list.files(file.path(dir, "completed"), pattern = "\\.json$", full.names = TRUE))
  rows <- lapply(files, function(f) {
    r <- qs_from_json(qs_read_file(f))
    s <- r$session; u <- s$user %||% list()
    cats <- r$summary$categories %||% list()
    srv <- r$server$categories %||% list()
    if (!length(cats)) return(NULL)
    new_scale <- identical(qs_null_chr(r$summary$scale), "0-10")
    ps <- r$server$problemSolving %||% r$summary$problemSolving
    ps_score <- if (is.null(ps)) NA_real_ else if (!is.null(ps$theta)) qs_score10(as.numeric(ps$theta)) else qs_null_num(ps$score)
    do.call(rbind, lapply(cats, function(c) {
      v <- srv[[c$id]] %||% c
      theta <- qs_null_num(v$theta); se <- qs_null_num(v$se)
      score <- if (!is.na(theta)) qs_score10(theta) else qs_null_num(v$score)
      self <- qs_null_num(c$selfRating)
      if (!new_scale && !is.na(self)) self <- 2 * self - 1          # legacy self-rating 1-5 -> middle of its band
      data.frame(
        file = basename(f), session_id = qs_null_chr(s$id), name = qs_null_chr(u$name), email = qs_null_chr(u$email),
        team = qs_null_chr(u$team), started_at = qs_ms_time(s$startedAt), finished_at = qs_ms_time(s$finishedAt),
        length = qs_null_chr(s$length), mode = qs_null_chr(r$mode), verified = isTRUE(r$serverVerified),
        scale = if (new_scale) "0-10" else "upgraded",
        category = c$id, n = qs_null_num(v$n), score = score,
        ci_low = if (!is.na(theta) && !is.na(se)) qs_score10(theta - 1.96 * se) else NA_real_,
        ci_high = if (!is.na(theta) && !is.na(se)) qs_score10(theta + 1.96 * se) else NA_real_,
        self_rating = self, gap = if (is.na(self) || is.na(score)) NA_real_ else qs_round(self - score, 1),
        level = if (is.na(score)) NA_integer_ else qs_band(score),
        level_name = if (is.na(score)) NA_character_ else QS_LEVELS[qs_band(score)],
        theta = theta, se = se, accuracy = qs_null_num(c$accuracy),
        problem_solving = ps_score,
        calibration = qs_null_chr(r$summary$calibration$label), xp = qs_null_num(r$summary$xp),
        stringsAsFactors = FALSE)
    }))
  })
  out <- do.call(rbind, rows)
  if (is.null(out)) return(data.frame())
  rownames(out) <- NULL
  if (format == "long") return(out)
  id_cols <- c("file", "session_id", "name", "email", "team", "started_at", "finished_at", "length", "mode", "verified",
               "scale", "problem_solving", "calibration", "xp")
  wide <- unique(out[, id_cols])
  for (cid in unique(out$category)) for (k in c("self_rating", "score", "level_name", "gap")) {
    sub <- out[out$category == cid, c("file", k)]
    wide[[paste0(cid, "_", k)]] <- sub[[k]][match(wide$file, sub$file)]
  }
  rownames(wide) <- NULL
  wide
}

qs_ms_time <- function(x) {
  x <- qs_null_num(x)
  if (is.na(x)) return(as.POSIXct(NA))
  as.POSIXct(x / 1000, origin = "1970-01-01", tz = "UTC")
}

#' Every graded answer of finished assessments
#'
#' Reads `results/responses.csv`, one row per answer graded on the server. Use it
#' to study items (difficulty, discrimination) and to recalibrate the bank.
#' @inheritParams qs_results
#' @return A data frame.
#' @export
qs_responses <- function(dir = qs_default_results()) {
  f <- file.path(dir, "responses.csv")
  if (!file.exists(f)) return(data.frame())
  utils::read.csv(f, stringsAsFactors = FALSE, encoding = "UTF-8")
}

#' All assessment sessions, including unfinished ones
#'
#' Reads `results/sessions/*.json`: one row per assessment with its status
#' (`in_progress` or `finished`), progress, resume code, number of
#' connections and last activity. Unfinished rows are people who disconnected
#' or abandoned; they can continue with their resume code.
#' @inheritParams qs_results
#' @return A data frame.
#' @export
qs_sessions <- function(dir = qs_default_results()) {
  files <- list.files(file.path(dir, "sessions"), pattern = "\\.json$", full.names = TRUE)
  files <- files[!grepl("\\.snapshot\\.json$", files)]
  rows <- lapply(sort(files), function(f) {
    s <- qs_from_json(qs_read_file(f))
    u <- s$user %||% list()
    cats <- unlist(s$cats)
    per <- unname(QS_PER_CAT[qs_null_chr(s$length)])
    planned <- length(cats) * (if (length(per) && !is.na(per)) per else 8L)
    data.frame(session_id = qs_null_chr(s$sessionId), status = qs_null_chr(s$status),
               name = qs_null_chr(u$name), email = qs_null_chr(u$email), team = qs_null_chr(u$team),
               resume_code = if (is.null(s$resumeCode)) NA_character_ else qs_format_code(s$resumeCode),
               categories = paste(cats, collapse = ","), length = qs_null_chr(s$length),
               answered = length(s$graded %||% list()), planned = planned,
               progress = if (planned > 0) round(length(s$graded %||% list()) / planned, 3) else NA_real_,
               connections = qs_null_num(s$connections), created_at = qs_null_chr(s$createdAt),
               updated_at = qs_null_chr(s$updatedAt), finished_at = qs_null_chr(s$finishedAt),
               verified = if (is.null(s$verified)) NA else isTRUE(s$verified), result_file = qs_null_chr(s$resultFile),
               stringsAsFactors = FALSE)
  })
  out <- do.call(rbind, rows)
  if (is.null(out)) data.frame() else out
}

#' Interviews saved by the app
#'
#' Each answer is rated 0-5 by the interviewer; the interview score is twice the
#' mean rating, on the same 0-10 scale as the assessment. Ratings recorded
#' before version 2.3 (correct / partial / wrong) count as 5 / 2.5 / 0.
#' @inheritParams qs_results
#' @return A data frame with one row per interview (candidate, interviewers,
#'   status, questions, graded, rated, mean rating, score).
#' @export
qs_interviews <- function(dir = qs_default_results()) {
  files <- sort(list.files(file.path(dir, "interviews"), pattern = "\\.json$", full.names = TRUE))
  rows <- lapply(files, function(f) {
    x <- qs_from_json(qs_read_file(f)); iv <- x$interview %||% x
    ratings <- unlist(lapply(iv$grades %||% list(), qs_iv_rating))
    m <- if (length(ratings)) mean(ratings) else NA_real_
    data.frame(interview_id = qs_null_chr(iv$id), candidate = qs_null_chr(iv$candidate),
               interviewers = qs_null_chr(iv$interviewers), scope = qs_null_chr(iv$scope),
               status = if (is.null(iv$finishedAt)) "in_progress" else "finished",
               questions = length(iv$plan %||% list()), graded = length(iv$grades %||% list()),
               rated = length(ratings), mean_rating = if (is.na(m)) NA_real_ else qs_round(m, 2),
               score = if (is.na(m)) NA_real_ else qs_round(2 * m, 1),
               started_at = qs_ms_time(iv$startedAt), finished_at = qs_ms_time(iv$finishedAt), file = basename(f),
               stringsAsFactors = FALSE)
  })
  out <- do.call(rbind, rows)
  if (is.null(out)) data.frame() else out
}

# 0-5 rating of one interview grade record (NULL when skipped or not rated).
qs_iv_rating <- function(g) {
  if (is.null(g) || isTRUE(g$skipped) || identical(g$grade, "skipped")) return(NULL)
  if (is.numeric(g$score) && length(g$score) == 1 && !is.na(g$score)) return(as.numeric(g$score))
  legacy <- c(correct = 5, partial = 2.5, wrong = 0)
  if (is.character(g$grade) && g$grade %in% names(legacy)) return(unname(legacy[g$grade]))
  NULL
}

#' The audit log
#' @inheritParams qs_results
#' @return A data frame with one row per event (time, event, session, user,
#'   Shiny session, details as JSON).
#' @export
qs_audit <- function(dir = qs_default_results()) {
  f <- file.path(dir, "audit.log")
  if (!file.exists(f)) return(data.frame())
  lines <- readLines(f, encoding = "UTF-8", warn = FALSE)
  lines <- lines[nzchar(lines)]
  do.call(rbind, lapply(lines, function(l) {
    e <- qs_from_json(l)
    data.frame(time = qs_null_chr(e$time), event = qs_null_chr(e$event), session_id = qs_null_chr(e$sessionId),
               user = qs_null_chr(e$user), shiny_session = qs_null_chr(e$shiny),
               detail = if (is.null(e$detail)) NA_character_ else qs_to_json(e$detail), stringsAsFactors = FALSE)
  }))
}

#' Archive the results folder
#'
#' Packs everything the app stored (sessions, completed results, interviews,
#' PDFs, responses and audit log) plus CSV exports of [qs_results()],
#' [qs_sessions()] and [qs_interviews()] into one `.tar.gz` (or `.zip` when the
#' \pkg{zip} package is installed and `format = "zip"`).
#' @inheritParams qs_results
#' @param file Archive path. Default: `quantskill-archive-<timestamp>.tar.gz`
#'   in the working directory.
#' @param format `"tar.gz"` (default, always available) or `"zip"`.
#' @param clean If `TRUE`, finished material is removed from `dir` after a
#'   successful archive (in-progress sessions are kept so people can resume).
#' @return The archive path, invisibly.
#' @export
qs_archive <- function(dir = qs_default_results(), file = NULL, format = c("tar.gz", "zip"), clean = FALSE) {
  format <- match.arg(format)
  if (!dir.exists(dir)) stop("Results folder not found: ", dir, call. = FALSE)
  stamp <- format(Sys.time(), "%Y%m%d-%H%M%S")
  if (is.null(file)) file <- file.path(getwd(), sprintf("quantskill-archive-%s.%s", stamp, format))
  qs_ensure_dir(dirname(file))
  file <- file.path(normalizePath(dirname(file), winslash = "/"), basename(file))   # absolute: we setwd() below
  stage <- file.path(tempfile("qs-archive-"), paste0("qs-", stamp))
  qs_ensure_dir(stage)
  on.exit(unlink(dirname(stage), recursive = TRUE), add = TRUE)
  src <- list.files(dir, recursive = TRUE, all.files = FALSE, include.dirs = FALSE)
  src <- src[!grepl("\\.tmp-", src)]
  for (f in src) { qs_ensure_dir(dirname(file.path(stage, "results", f))); file.copy(file.path(dir, f), file.path(stage, "results", f)) }
  exports <- file.path(stage, "exports"); qs_ensure_dir(exports)
  write_csv <- function(x, name) if (nrow(x)) utils::write.csv(x, file.path(exports, name), row.names = FALSE, fileEncoding = "UTF-8")
  write_csv(qs_results(dir, "long"), "results_long.csv")
  write_csv(qs_results(dir, "wide"), "results_wide.csv")
  write_csv(qs_sessions(dir), "sessions.csv")
  write_csv(qs_interviews(dir), "interviews.csv")
  writeLines(c(paste("QuantSkill archive created", qs_now()), paste("Source folder:", normalizePath(dir)),
               paste("Files:", length(src)), "results/  raw files as stored by the app", "exports/  CSV summaries"),
             file.path(stage, "README.txt"))
  old <- setwd(dirname(stage)); on.exit(setwd(old), add = TRUE, after = FALSE)
  if (format == "zip") {
    if (!requireNamespace("zip", quietly = TRUE)) stop("format = 'zip' needs the zip package; use format = 'tar.gz'.", call. = FALSE)
    zip::zip(file, basename(stage), recurse = TRUE)
  } else {
    suppressWarnings(utils::tar(file, basename(stage), compression = "gzip", tar = "internal"))  # long-name warnings are harmless
  }
  setwd(old)
  if (isTRUE(clean)) {
    ses <- qs_sessions(dir)
    done <- ses$session_id[ses$status %in% "finished"]
    unlink(file.path(dir, "completed"), recursive = TRUE)
    unlink(file.path(dir, "pdf"), recursive = TRUE)
    for (sid in done) { unlink(qs_session_file(dir, sid)); unlink(qs_snapshot_file(dir, sid)) }
    iv <- qs_interviews(dir)
    if (nrow(iv)) unlink(file.path(dir, "interviews", iv$file[iv$status == "finished"]))
    codes <- list.files(file.path(dir, "sessions", "codes"), full.names = TRUE)
    for (cf in codes) if (readLines(cf, warn = FALSE)[1] %in% done) unlink(cf)
    unlink(file.path(dir, c("responses.csv", "audit.log")))
  }
  invisible(file)
}
