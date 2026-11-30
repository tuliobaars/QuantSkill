test_that("admin functions read and archive what the app stored", {
  cfg <- qs_test_config(); dir <- cfg$results_dir
  for (k in 1:2) {
    st <- quantskill:::qs_new_state()
    sess <- qs_test_session(cfg, sid = sprintf("qs-admin%02d", k))
    sess$user$name <- paste("Person", k)
    ids <- cfg$bank$id[cfg$bank$type != "open" & cfg$bank$category_id == "r"][1:3]
    qs_send(st, cfg, rid = "s", kind = "start", sessionId = sess$id, user = sess$user, cats = I("r"), length = "quick",
            snapshotJson = qs_to_json(sess))
    for (i in 1:3) {
      g <- qs_send(st, cfg, rid = "g", kind = "grade", itemId = ids[i], sessionId = sess$id, response = qs_test_response(cfg, ids[i], k == 1))
      sess$responses[[i]] <- list(itemId = ids[i], cat = "r", score = g$data$score)
    }
    if (k == 1) {
      res <- list(mode = "shiny", session = c(sess, list(finishedAt = 1.7e12)),
                  summary = list(xp = 5, categories = list(list(id = "r", selfRating = 4, gap = 0.5))))
      expect_true(qs_send(st, cfg, rid = "f", kind = "finish", resultJson = qs_to_json(res))$data$verified)
    }
  }
  long <- qs_results(dir)
  expect_equal(nrow(long), 1)
  expect_equal(long$name, "Person 1")
  expect_true(long$verified)
  expect_equal(long$scale, "upgraded")                     # no summary$scale: recorded on the 1-5 scale
  expect_equal(long$self_rating, 7)                        # legacy self-rating 4 -> 2 * 4 - 1
  expect_true(long$score >= 0 && long$score <= 10)
  expect_equal(long$level, qs_band(long$score))
  expect_equal(long$gap, quantskill:::qs_round(7 - long$score, 1))
  expect_true(long$ci_low <= long$score && long$score <= long$ci_high)
  wide <- qs_results(dir, "wide")
  expect_true(all(c("r_score", "r_self_rating", "r_level_name", "r_gap") %in% names(wide)))
  s <- qs_sessions(dir)
  expect_setequal(s$status, c("finished", "in_progress"))
  expect_equal(s$progress[s$status == "in_progress"], 3 / 5)
  expect_true(nrow(qs_audit(dir)) >= 3)

  arc <- qs_archive(dir, file = file.path(tempdir(), "qs-test-archive.tar.gz"))
  expect_true(file.exists(arc))
  listed <- utils::untar(arc, list = TRUE, tar = "internal")
  expect_true(any(grepl("results/completed/.*\\.json$", listed)))
  expect_true(any(grepl("exports/results_long.csv$", listed)))
  # relative paths work too (the archive is written after a setwd())
  old <- setwd(tempdir()); on.exit(setwd(old), add = TRUE)
  rel <- qs_archive(dir, file = file.path("qs-rel", "a.tar.gz"))
  expect_true(file.exists(file.path(tempdir(), "qs-rel", "a.tar.gz")))
  setwd(old)
  # clean: finished material goes, the unfinished session stays resumable
  qs_archive(dir, file = file.path(tempdir(), "qs-test-archive2.tar.gz"), clean = TRUE)
  expect_equal(qs_sessions(dir)$status, "in_progress")
  expect_equal(nrow(qs_results(dir)), 0)
})
