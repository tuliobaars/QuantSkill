# Shiny server ---------------------------------------------------------------------

QS_PER_CAT <- c(quick = 5L, standard = 8L, deep = 12L)

#' Configuration of a QuantSkill server
#'
#' Reads the question bank once and prepares the secure bundle sent to browsers.
#' @param bank_dir Folder with the question bank (default: the package bank, or
#'   the `QUANTSKILL_BANK` environment variable).
#' @param results_dir Folder where sessions, results, PDFs and logs are stored
#'   (default: `QUANTSKILL_RESULTS` or `"results"`). Use persistent storage in
#'   production.
#' @param admin_code Code that unlocks the team view and archive download
#'   (default: `QUANTSKILL_ADMIN_CODE`; the team view is disabled when empty).
#' @param secure If `TRUE` (default) answer keys never leave the server.
#' @return A list used by [app_server()] and [qs_handle()].
#' @export
qs_config <- function(bank_dir = qs_env("QUANTSKILL_BANK", qs_bank_dir()),
                      results_dir = qs_env("QUANTSKILL_RESULTS", "results"),
                      admin_code = qs_env("QUANTSKILL_ADMIN_CODE", ""),
                      secure = !identical(tolower(qs_env("QUANTSKILL_SECURE", "true")), "false")) {
  bank <- qs_read_bank(bank_dir)
  cats <- qs_read_categories(bank_dir)
  version <- attr(bank, "version")
  list(bank = bank, categories = cats, version = version,
       bundle = qs_bundle_json(bank, cats, version, secure = secure),
       results_dir = results_dir, admin_code = admin_code, secure = secure)
}

qs_new_state <- function() {
  st <- new.env(parent = emptyenv())
  st$graded <- list()   # itemId -> graded record (mirrors sessions/<id>.json)
  st$sid <- NULL        # assessment session attached to this Shiny session
  st$admin <- FALSE
  st
}

qs_graded_record <- function(key, score, msg) {
  list(itemId = key$id, cat = key$category_id, topic = key$topic, difficulty = key$difficulty, type = key$type,
       score = score, confidence = msg$confidence %||% NA, timeMs = if (is.null(msg$timeMs)) NA else as.numeric(msg$timeMs),
       gradedAt = qs_now())
}

# what the server graded, as sent back to the browser (so it can reconcile after a disconnect)
qs_graded_list <- function(g) {
  unname(lapply(g %||% list(), function(r) list(itemId = r$itemId, score = r$score,
                                                confidence = r$confidence %||% NULL, timeMs = r$timeMs %||% NULL)))
}

# attach the Shiny session to an assessment and restore what the server already graded
qs_attach <- function(st, cfg, msg, event, user = NULL, token = NULL) {
  sid <- qs_check_id(msg$sessionId, "session id")
  dir <- cfg$results_dir
  s <- qs_session_update(dir, sid, function(s) {
    if (identical(s$status, "finished") && event != "start") return(s)
    s$user <- msg$user %||% s$user
    s$cats <- if (!is.null(msg$cats)) I(unlist(msg$cats)) else if (!is.null(s$cats)) I(unlist(s$cats)) else NULL
    s$length <- msg$length %||% s$length
    s$selfRatings <- msg$selfRatings %||% s$selfRatings
    s$resumeCode <- qs_register_code(dir, sid, msg$resumeCode %||% s$resumeCode)
    s$connections <- as.integer(s$connections %||% 0L) + 1L
    s$lastShinySession <- token
    s
  })
  if (!is.null(msg$snapshotJson) && !identical(s$status, "finished")) qs_write_atomic(msg$snapshotJson, qs_snapshot_file(dir, sid))
  st$sid <- sid
  st$graded <- s$graded %||% list()
  qs_audit_write(dir, event, sid, s$user, token, list(answered = length(st$graded), status = s$status))
  list(resumeCode = qs_format_code(s$resumeCode), restored = length(st$graded), status = s$status,
       graded = qs_graded_list(st$graded))
}

#' Handle one message from the browser
#'
#' This is the whole client/server protocol of the Shiny app, as a plain
#' function (the Shiny server only forwards `input$qs_msg` to it), which makes
#' it easy to test. Messages are JSON strings `{"kind": ..., "rid": ...}`;
#' kinds: `hello`, `start`, `attach`, `checkpoint`, `resume`, `grade`,
#' `finish`, `iv_save`, `team`, `archive`, `ping`.
#' @param raw JSON string sent by the browser.
#' @param st Per-connection state (see `qs_new_state()`).
#' @param cfg Configuration from [qs_config()].
#' @param user,token Shiny user name and session token (for the audit log).
#' @return The message to send back (a list), or `NULL`.
#' @export
qs_handle <- function(raw, st, cfg, user = NULL, token = NULL) {
  msg <- tryCatch(qs_from_json(raw), error = function(e) NULL)
  if (!is.list(msg) || is.null(msg$kind)) return(NULL)
  if (identical(msg$kind, "hello")) {
    return(list(kind = "init", ok = TRUE, data = list(
      bank = qs_json_verbatim(cfg$bank_json %||% cfg$bundle), user = user,
      features = list(teamFromServer = nzchar(cfg$admin_code), secure = cfg$secure, persistence = TRUE))))
  }
  out <- tryCatch(list(ok = TRUE, data = qs_dispatch(msg, st, cfg, user, token)),
                  error = function(e) list(ok = FALSE, error = conditionMessage(e)))
  if (is.null(msg$rid)) return(NULL)
  c(list(rid = msg$rid), out)
}

qs_dispatch <- function(msg, st, cfg, user, token) {
  dir <- cfg$results_dir
  switch(msg$kind,
    ping = list(pong = qs_now()),
    start = qs_attach(st, cfg, msg, "start", user, token),
    attach = qs_attach(st, cfg, msg, "attach", user, token),
    checkpoint = {
      sid <- qs_check_id(msg$sessionId, "session id")
      if (!is.null(msg$snapshotJson)) qs_write_atomic(msg$snapshotJson, qs_snapshot_file(dir, sid))
      if (is.null(st$sid)) st$sid <- sid
      list(saved = TRUE, answered = length(st$graded), at = qs_now())
    },
    resume = {
      sid <- qs_session_by_code(dir, msg$code)
      if (is.null(sid)) stop("No assessment found for this resume code.", call. = FALSE)
      s <- qs_session_load(dir, sid)
      if (identical(s$status, "finished")) stop("This assessment is already finished. Ask the test giver for the report.", call. = FALSE)
      snap <- qs_snapshot_file(dir, sid)
      if (!file.exists(snap)) stop("This assessment cannot be resumed (no saved progress).", call. = FALSE)
      st$sid <- sid
      st$graded <- s$graded %||% list()
      qs_session_update(dir, sid, function(s) { s$connections <- as.integer(s$connections %||% 0L) + 1L; s$lastShinySession <- token; s })
      qs_audit_write(dir, "resume", sid, s$user, token, list(answered = length(st$graded)))
      list(sessionId = sid, snapshot = qs_json_verbatim(qs_read_file(snap)), restored = length(st$graded),
           resumeCode = qs_format_code(s$resumeCode), graded = qs_graded_list(st$graded))
    },
    grade = {
      key <- qs_item_key(cfg$bank, msg$itemId)
      g <- qs_grade(key$type, key$answer, key$scores, msg$response)
      rec <- qs_graded_record(key, g$score, msg)
      sid <- msg$sessionId %||% st$sid
      if (!is.null(sid) && qs_valid_id(sid)) {
        st$sid <- sid
        s <- qs_session_update(dir, sid, function(s) {
          if (identical(s$status, "finished")) stop("This assessment is already finished.", call. = FALSE)
          s$graded[[key$id]] <- rec
          s
        })
        st$graded <- s$graded
      } else st$graded[[key$id]] <- rec
      list(score = g$score, correct = g$correct, partial = g$partial,
           answer = I(key$answer), scores = if (is.null(key$scores)) NULL else I(key$scores),
           steps = if (is.null(g$steps)) NULL else I(g$steps), explanation = key$explanation)
    },
    finish = qs_finish(msg, st, cfg, token),
    iv_save = {
      iv <- qs_from_json(msg$interviewJson)
      id <- qs_check_id(iv$interview$id %||% iv$id, "interview id")
      path <- file.path(dir, "interviews", paste0(id, ".json"))
      first <- !file.exists(path)
      qs_write_atomic(msg$interviewJson, path)
      if (first || isTRUE(msg$final)) qs_audit_write(dir, if (isTRUE(msg$final)) "interview_finish" else "interview_start", id,
                                                     iv$interview$interviewers, token, list(candidate = iv$interview$candidate))
      list(saved = TRUE)
    },
    team = {
      if (!nzchar(cfg$admin_code)) stop("The server team view is disabled. Set QUANTSKILL_ADMIN_CODE on the server.", call. = FALSE)
      if (!identical(as.character(msg$code), cfg$admin_code)) { Sys.sleep(1); stop("Wrong admin code.", call. = FALSE) }
      st$admin <- TRUE
      qs_audit_write(dir, "team_view", NULL, NULL, token)
      list(results = qs_results_json(dir), archive = TRUE)
    },
    archive = {
      nm <- basename(as.character(msg$name))
      if (!grepl("^[A-Za-z0-9_.-]+\\.pdf$", nm)) stop("Only PDF files can be archived.", call. = FALSE)
      pdir <- qs_ensure_dir(file.path(dir, "pdf"))
      writeBin(jsonlite::base64_dec(msg$b64), file.path(pdir, paste0(format(Sys.time(), "%Y%m%d-%H%M%S_"), nm)))
      list(saved = TRUE)
    },
    stop("Unknown message kind: ", msg$kind, call. = FALSE)
  )
}

qs_finish <- function(msg, st, cfg, token) {
  dir <- cfg$results_dir
  res <- qs_from_json(msg$resultJson)
  sess <- res$session
  user <- sess$user
  sid <- qs_check_id(sess$id, "session id")
  # the server's own grading: memory merged with what is on disk (survives disconnects)
  disk <- qs_session_load(dir, sid)
  if (identical(disk$status, "finished")) stop("This assessment was already submitted.", call. = FALSE)
  g <- utils::modifyList(disk$graded %||% list(), st$graded %||% list())
  bank <- cfg$bank
  server_cats <- list()
  if (length(g)) {
    gd <- do.call(rbind, lapply(g, function(r) data.frame(itemId = r$itemId, cat = r$cat, score = as.numeric(r$score), stringsAsFactors = FALSE)))
    gd <- gd[gd$itemId %in% bank$id, , drop = FALSE]
    gd$a <- bank[gd$itemId, "irt_a"]; gd$b <- bank[gd$itemId, "irt_b"]; gd$c <- bank[gd$itemId, "irt_c"]
    auto <- bank[bank$type != "open", , drop = FALSE]
    for (cid in unique(gd$cat)) {
      rs <- gd[gd$cat == cid, , drop = FALSE]
      bk <- auto[auto$category_id == cid, , drop = FALSE]
      self <- sess$selfRatings[[cid]]
      server_cats[[cid]] <- qs_score_category(rs, bk$irt_a, bk$irt_b, if (is.null(self)) NA else as.numeric(self))
    }
  }
  server_ps <- NULL
  if (length(g) && "tags" %in% names(bank)) {
    ps_ids <- bank$id[!is.na(bank$tags) & grepl("(^|[;, ])ps:", bank$tags)]
    ps <- gd[gd$itemId %in% ps_ids, , drop = FALSE]
    if (nrow(ps)) {
      est <- qs_eap(ps$a, ps$b, ps$c, ps$score)
      sc <- qs_score10(est$theta)
      server_ps <- list(n = nrow(ps), theta = est$theta, se = est$se, score = sc, level = qs_band(sc),
                        levelName = QS_LEVELS[qs_band(sc)], accuracy = round(mean(ps$score), 3))
    }
  }
  client <- sess$responses
  mismatch <- 0L
  for (r in client) {
    s <- g[[r$itemId]]
    if (is.null(s) || abs(as.numeric(r$score) - as.numeric(s$score)) > 1e-6) mismatch <- mismatch + 1L
  }
  verified <- length(client) > 0 && mismatch == 0L && length(client) == length(g)
  server_block <- list(saved = TRUE, verified = verified, mismatches = mismatch, gradedOnServer = length(g),
                       problemSolving = server_ps,
                       savedAt = qs_now(), connectUser = NULL, connections = disk$connections %||% 1L,
                       categories = if (length(server_cats)) server_cats else structure(list(), names = character()))
  full <- paste0("{\"server\":", qs_to_json(server_block), ",\"serverVerified\":", tolower(verified), ",",
                 sub("^\\s*\\{", "", msg$resultJson))
  fn <- qs_save_result(full, user$name, sid, dir)
  if (length(g)) {
    rows <- do.call(rbind, lapply(g, function(r) data.frame(
      saved_at = qs_now(), session_id = sid,
      user_name = user$name %||% "", user_email = user$email %||% "", team = user$team %||% "",
      item_id = r$itemId, category = r$cat, topic = r$topic %||% "", difficulty = r$difficulty %||% "", type = r$type %||% "",
      score = as.numeric(r$score), confidence = as.character(r$confidence %||% NA), time_ms = as.numeric(r$timeMs %||% NA),
      graded_at = r$gradedAt %||% "", bank_version = cfg$version, stringsAsFactors = FALSE)))
    qs_append_responses(rows, dir)
  }
  qs_session_update(dir, sid, function(s) {
    s$graded <- g; s$status <- "finished"; s$finishedAt <- qs_now(); s$resultFile <- fn; s$verified <- verified
    if (is.null(s$user)) s$user <- user
    s
  })
  qs_audit_write(dir, "finish", sid, user, token, list(file = fn, verified = verified, answered = length(g)))
  st$graded <- list()
  server_block$file <- fn
  server_block
}

qs_on_disconnect <- function(st, cfg, token) {
  if (is.null(st$sid)) return(invisible(NULL))
  s <- tryCatch(qs_session_load(cfg$results_dir, st$sid), error = function(e) NULL)
  if (!is.null(s) && !identical(s$status, "finished"))
    qs_audit_write(cfg$results_dir, "disconnect", st$sid, s$user, token, list(answered = length(s$graded %||% list())))
  invisible(NULL)
}

#' The QuantSkill Shiny server
#'
#' @param cfg Configuration from [qs_config()].
#' @return A Shiny server function.
#' @export
app_server <- function(cfg = qs_config()) {
  force(cfg)
  function(input, output, session) {
    st <- qs_new_state()
    # keep the same server session through short network drops (Shiny Server / Posit Connect)
    try(session$allowReconnect(TRUE), silent = TRUE)
    shiny::observeEvent(input$qs_msg, {
      out <- qs_handle(input$qs_msg, st, cfg, user = session$user, token = session$token)
      if (!is.null(out)) session$sendCustomMessage("qs-msg", list(json = qs_to_json(out)))
    })
    output$qs_archive <- shiny::downloadHandler(
      filename = function() sprintf("quantskill-archive-%s.tar.gz", format(Sys.time(), "%Y%m%d-%H%M%S")),
      content = function(file) {
        if (!isTRUE(st$admin)) stop("Not authorised. Load the team results with the admin code first.")
        qs_audit_write(cfg$results_dir, "archive_download", NULL, NULL, session$token)
        qs_archive(cfg$results_dir, file = file, format = "tar.gz")
      }
    )
    shiny::outputOptions(output, "qs_archive", suspendWhenHidden = FALSE)
    session$onSessionEnded(function() qs_on_disconnect(st, cfg, session$token))
  }
}
