# The complete browser <-> server protocol, including disconnects and resuming.

pick_items <- function(cfg, cat, n) {
  ids <- cfg$bank$id[cfg$bank$type != "open" & cfg$bank$category_id == cat]
  ids[seq_len(n)]
}

test_that("hello sends a secure bank without answer keys", {
  cfg <- qs_test_config(); st <- quantskill:::qs_new_state()
  init <- qs_send(st, cfg, kind = "hello")
  expect_equal(init$kind, "init")
  items <- init$data$bank$items
  auto <- unlist(items$type) != "open"
  expect_true(all(vapply(items$answer_json[auto], is.null, logical(1))))
  expect_true(all(vapply(items$option_scores_json[auto], is.null, logical(1))))
  expect_true(isTRUE(init$data$features$persistence))
})

test_that("answers survive a disconnect and a device switch; finish is verified", {
  cfg <- qs_test_config(); dir <- cfg$results_dir
  sess <- qs_test_session(cfg)
  # --- connection 1: start + 3 answers
  st1 <- quantskill:::qs_new_state()
  r <- qs_send(st1, cfg, rid = "1", kind = "start", sessionId = sess$id, resumeCode = sess$resumeCode, user = sess$user,
               cats = sess$cats, length = "quick", selfRatings = sess$selfRatings, snapshotJson = qs_to_json(sess))
  expect_true(r$ok); expect_equal(r$data$resumeCode, "ABCD-EFGH")
  ids <- pick_items(cfg, "r", 3)
  for (i in seq_along(ids)) {
    g <- qs_send(st1, cfg, rid = paste0("g", i), kind = "grade", itemId = ids[i], sessionId = sess$id,
                 response = qs_test_response(cfg, ids[i], correct = i != 2), confidence = "mid", timeMs = 1000)
    expect_true(g$ok)
    sess$responses[[i]] <- list(itemId = ids[i], cat = "r", score = g$data$score)
  }
  expect_equal(sess$responses[[1]]$score, 1)
  expect_equal(sess$responses[[2]]$score, 0)
  quantskill:::qs_on_disconnect(st1, cfg, "tok1")            # the browser goes away
  expect_equal(qs_sessions(dir)$answered, 3)
  # --- connection 2 (same device, after reload): attach restores the server state
  st2 <- quantskill:::qs_new_state()
  a <- qs_send(st2, cfg, rid = "a", kind = "attach", sessionId = sess$id, snapshotJson = qs_to_json(sess))
  expect_equal(a$data$restored, 3)
  expect_length(a$data$graded, 3)
  # --- connection 3 (another device): resume by code returns the snapshot + graded answers
  st3 <- quantskill:::qs_new_state()
  bad <- qs_send(st3, cfg, rid = "x", kind = "resume", code = "ZZZZ-ZZZZ")
  expect_false(bad$ok)
  res <- qs_send(st3, cfg, rid = "r", kind = "resume", code = "abcd-efgh")
  expect_true(res$ok)
  expect_equal(res$data$sessionId, sess$id)
  expect_equal(res$data$snapshot$user$name, "Test Person")
  expect_length(res$data$graded, 3)
  # continue on device 3
  ids2 <- pick_items(cfg, "git", 2)
  for (i in seq_along(ids2)) {
    g <- qs_send(st3, cfg, rid = paste0("h", i), kind = "grade", itemId = ids2[i], sessionId = sess$id,
                 response = qs_test_response(cfg, ids2[i]), confidence = "high", timeMs = 900)
    sess$responses[[3 + i]] <- list(itemId = ids2[i], cat = "git", score = g$data$score)
  }
  ck <- qs_send(st3, cfg, rid = "c", kind = "checkpoint", sessionId = sess$id, snapshotJson = qs_to_json(sess))
  expect_true(ck$data$saved)
  result <- list(schema = "quantskill/result@1", mode = "shiny", session = c(sess, list(finishedAt = 1.7e12, startedAt = 1.7e12)),
                 summary = list(xp = 10, categories = list(list(id = "r", selfRating = 4, gap = 1, accuracy = 0.67),
                                                            list(id = "git", selfRating = 3, gap = 0, accuracy = 1)),
                                calibration = list(label = "Well calibrated")))
  f <- qs_send(st3, cfg, rid = "f", kind = "finish", resultJson = qs_to_json(result))
  expect_true(f$ok)
  expect_true(f$data$verified)
  expect_equal(f$data$gradedOnServer, 5)
  expect_true(file.exists(file.path(dir, "completed", f$data$file)))
  expect_equal(nrow(qs_responses(dir)), 5)
  s <- qs_sessions(dir)
  expect_equal(s$status, "finished")
  expect_equal(s$connections, 3)
  # a finished assessment cannot be resumed or submitted twice
  expect_false(qs_send(quantskill:::qs_new_state(), cfg, rid = "r2", kind = "resume", code = "ABCD-EFGH")$ok)
  expect_false(qs_send(st3, cfg, rid = "f2", kind = "finish", resultJson = qs_to_json(result))$ok)
  ev <- qs_audit(dir)$event
  expect_true(all(c("start", "disconnect", "attach", "resume", "finish") %in% ev))
})

test_that("scenarios are graded step by step and problem-solving items are scored on the server", {
  cfg <- qs_test_config(); st <- quantskill:::qs_new_state(); dir <- cfg$results_dir
  bank <- cfg$bank
  scn <- bank$id[bank$type == "scenario" & bank$category_id == "git"][1]
  expect_false(is.na(scn))
  sess <- qs_test_session(cfg, sid = "qs-scen0001", cats = "git")
  qs_send(st, cfg, rid = "s", kind = "start", sessionId = sess$id, user = sess$user, cats = I("git"), length = "quick",
          snapshotJson = qs_to_json(sess))
  good <- qs_send(st, cfg, rid = "g1", kind = "grade", itemId = scn, sessionId = sess$id, response = qs_test_response(cfg, scn, TRUE))
  expect_equal(good$data$score, 1)
  n_steps <- length(jsonlite::fromJSON(bank[scn, "options_json"], simplifyVector = FALSE))
  expect_length(good$data$steps, n_steps)
  expect_length(good$data$answer, n_steps)                 # the step keys come back for the feedback
  resp <- qs_test_response(cfg, scn, TRUE); resp$steps[1] <- -1L  # "I don't know" on the first step
  part <- qs_send(st, cfg, rid = "g2", kind = "grade", itemId = scn, sessionId = sess$id, response = resp)
  expect_equal(unlist(part$data$steps)[1], 0)
  expect_equal(part$data$score, quantskill:::qs_round(mean(c(0, rep(1, n_steps - 1))), 3))   # the later answer counts
  # a tagged single item too, then finish: the server computes the problem-solving score
  ps_id <- bank$id[bank$category_id == "git" & bank$type == "single" & grepl("ps:", bank$tags)][1]
  g2 <- qs_send(st, cfg, rid = "g3", kind = "grade", itemId = ps_id, sessionId = sess$id, response = qs_test_response(cfg, ps_id, TRUE))
  sess$responses <- list(list(itemId = scn, cat = "git", score = part$data$score), list(itemId = ps_id, cat = "git", score = g2$data$score))
  res <- list(schema = "quantskill/result@2", mode = "shiny", session = c(sess, list(finishedAt = 1.7e12)),
              summary = list(scale = "0-10", categories = list(list(id = "git", selfRating = 6))))
  f <- qs_send(st, cfg, rid = "f", kind = "finish", resultJson = qs_to_json(res))
  expect_true(f$data$verified)
  expect_equal(f$data$problemSolving$n, 2)
  expect_true(f$data$problemSolving$score > 3)
  r <- qs_results(dir)
  expect_equal(r$scale, "0-10")
  expect_equal(r$self_rating, 6)
  expect_equal(r$problem_solving, f$data$problemSolving$score)
})

test_that("a result that does not match the server's grading is flagged", {
  cfg <- qs_test_config(); st <- quantskill:::qs_new_state()
  sess <- qs_test_session(cfg, sid = "qs-tamper01")
  id <- pick_items(cfg, "r", 1)
  g <- qs_send(st, cfg, rid = "g", kind = "grade", itemId = id, sessionId = sess$id, response = qs_test_response(cfg, id, FALSE))
  sess$responses <- list(list(itemId = id, cat = "r", score = 1))         # claims a correct answer
  result <- list(session = sess, summary = list(categories = list()))
  f <- qs_send(st, cfg, rid = "f", kind = "finish", resultJson = qs_to_json(result))
  expect_true(f$ok)
  expect_false(f$data$verified)
  expect_equal(f$data$mismatches, 1)
})

test_that("bad input is rejected", {
  cfg <- qs_test_config(); st <- quantskill:::qs_new_state()
  expect_false(qs_send(st, cfg, rid = "1", kind = "grade", itemId = "NOPE", response = list(choice = 0))$ok)
  expect_false(qs_send(st, cfg, rid = "2", kind = "start", sessionId = "../../evil")$ok)
  expect_false(qs_send(st, cfg, rid = "3", kind = "archive", name = "x.R", b64 = "AAAA")$ok)
  expect_false(qs_send(st, cfg, rid = "4", kind = "unknown")$ok)
  expect_null(qs_handle("not json", st, cfg))
})

test_that("team view needs the admin code; interviews and PDFs are stored", {
  cfg <- qs_test_config(); st <- quantskill:::qs_new_state(); dir <- cfg$results_dir
  expect_match(qs_send(st, cfg, rid = "1", kind = "team", code = "nope")$error, "Wrong admin code")
  expect_false(st$admin)
  ok <- qs_send(st, cfg, rid = "2", kind = "team", code = "s3cret")
  expect_true(ok$ok); expect_true(st$admin)
  iv <- list(schema = "quantskill/interview@1",
             interview = list(id = "iv-test01", candidate = "Jordan", interviewers = "Ana", scope = "general",
                              plan = list(list(itemId = "G1S1001")), grades = list(G1S1001 = list(grade = "correct")),
                              startedAt = 1.7e12, finishedAt = 1.7e12),
             summary = list(totalPoints = 2, totalValidMax = 2, pct = 100))
  expect_true(qs_send(st, cfg, rid = "3", kind = "iv_save", final = TRUE, interviewJson = qs_to_json(iv))$ok)
  expect_equal(qs_interviews(dir)$status, "finished")
  expect_equal(qs_interviews(dir)$score, 10)                 # legacy "correct" = 5 of 5
  iv2 <- list(schema = "quantskill/interview@2",
              interview = list(id = "iv-test02", candidate = "Sam", interviewers = "Ana", scope = "general",
                               plan = list(list(itemId = "G1S1001"), list(itemId = "G1S1002"), list(itemId = "G1S1003")),
                               grades = list(G1S1001 = list(score = 4), G1S1002 = list(score = 3), G1S1003 = list(skipped = TRUE)),
                               startedAt = 1.7e12, finishedAt = 1.7e12))
  expect_true(qs_send(st, cfg, rid = "3b", kind = "iv_save", final = TRUE, interviewJson = qs_to_json(iv2))$ok)
  ivs <- qs_interviews(dir)
  two <- ivs[ivs$interview_id == "iv-test02", ]
  expect_equal(two$rated, 2)
  expect_equal(two$mean_rating, 3.5)
  expect_equal(two$score, 7)
  expect_true(qs_send(st, cfg, rid = "4", kind = "archive", name = "Report_x.pdf", b64 = "JVBERi0xLjQK")$ok)
  expect_length(list.files(file.path(dir, "pdf")), 1)
})

test_that("the Shiny server runs", {
  skip_if_not_installed("shiny")
  cfg <- qs_test_config()
  shiny::testServer(app_server(cfg), {
    session$setInputs(qs_msg = qs_to_json(list(kind = "hello")))
    session$setInputs(qs_msg = qs_to_json(list(rid = "p", kind = "ping")))
    expect_true(TRUE)
  })
})
