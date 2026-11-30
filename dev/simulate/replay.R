# Replay the recorded browser messages through the real server code (qs_handle),
# as if each browser page had been a Shiny session, then run the admin tools.
# The input is dev/simulate/_replay.jsonl, written by cohort.py: every recorded message, with the
# snapshots that a later message overwrites before anything reads them left out (same final files).
source("dev/simulate/r_env.R")
out <- Sys.getenv("QS_REPLAY_OUT", "examples/simulated-cohort/server-results")
exports <- Sys.getenv("QS_REPLAY_EXPORTS", "examples/simulated-cohort/admin-exports")
archive <- Sys.getenv("QS_REPLAY_ARCHIVE", "examples/simulated-cohort/archive")
cfg <- qs_config(bank_dir = "inst/extdata", results_dir = out, admin_code = "demo-admin", secure = TRUE)
lines <- readLines(Sys.getenv("QS_REPLAY_LOG", "dev/simulate/_replay.jsonl"), encoding = "UTF-8", warn = FALSE)
cat("replaying", length(lines), "recorded events into", out, "\n")
states <- new.env()
kinds <- list(); failures <- 0L; finishes <- list(); t0 <- Sys.time()
for (k in seq_along(lines)) {
  e <- mockjson_fromJSON(lines[[k]], simplifyVector = FALSE)
  st <- states[[e$page]]
  if (is.null(st)) { st <- qs_new_state(); assign(e$page, st, envir = states) }
  if (!is.null(e$event)) { qs_on_disconnect(st, cfg, e$page); kinds$disconnect <- (kinds$disconnect %||% 0L) + 1L; next }
  if (isTRUE(e$dropped)) { kinds$dropped <- (kinds$dropped %||% 0L) + 1L; next }
  kind <- regmatches(e$msg, regexpr('"kind":"[a-z_]+"', e$msg)); kind <- sub('.*:"(.*)"', "\\1", kind)
  kinds[[kind]] <- (kinds[[kind]] %||% 0L) + 1L
  r <- qs_handle(e$msg, st, cfg, user = NULL, token = e$page)
  if (!is.null(r$ok) && !isTRUE(r$ok)) { failures <- failures + 1L; cat("  FAILED", kind, e$page, r$error, "\n") }
  if (identical(kind, "finish") && isTRUE(r$ok)) finishes[[length(finishes) + 1]] <- r$data
  if (k %% 500 == 0) cat("  ...", k, "events,", round(as.numeric(difftime(Sys.time(), t0, units = "secs"))), "s\n")
}
cat("messages by kind:", paste(names(kinds), unlist(kinds), sep = "=", collapse = "  "), "\n")
cat("failures:", failures, "| finished:", length(finishes), "| verified:", sum(vapply(finishes, function(f) isTRUE(f$verified), logical(1))), "\n")

# ---- what the test giver does afterwards ---------------------------------------------
dir.create(exports, recursive = TRUE, showWarnings = FALSE)
dir.create(archive, recursive = TRUE, showWarnings = FALSE)
w <- function(x, f) utils::write.csv(x, file.path(exports, f), row.names = FALSE, fileEncoding = "UTF-8")
res <- qs_results(out); w(res, "results_long.csv")
w(qs_results(out, "wide"), "results_wide.csv")
ses <- qs_sessions(out); w(ses, "sessions.csv")
w(qs_responses(out), "responses.csv")
aud <- qs_audit(out); w(aud, "audit_log.csv")
cat("admin exports:", nrow(res), "result rows,", nrow(ses), "sessions (", sum(ses$status == "in_progress"), "in progress ),", nrow(aud), "audit events\n")
arc <- qs_archive(out, file = file.path(archive, "quantskill-archive-simulated-cohort.tar.gz"))
cat("archive:", arc, "\n")
