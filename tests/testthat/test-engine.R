fx <- jsonlite::fromJSON(test_path("fixtures", "engine_cases.json"), simplifyVector = FALSE)

test_that("R grading reproduces the JavaScript engine", {
  for (k in fx$grade) {
    got <- qs_grade(k$type, unlist(k$answer), unlist(k$scores), k$response)$score
    expect_equal(got, k$expected, tolerance = 1e-9, label = paste(k$type, qs_to_json(k$response)))
  }
})

test_that("R grades multi-step scenarios like the JavaScript engine", {
  for (k in fx$scenario) {
    g <- qs_grade("scenario", k$answer, response = k$response)
    expect_equal(g$score, k$expected, tolerance = 1e-9, label = paste("scenario", qs_to_json(k$response)))
    if (length(k$steps)) expect_equal(g$steps, unlist(k$steps), tolerance = 1e-9)
  }
  keys <- list(list(best = 0, scores = NULL), list(best = 2, scores = c(0, 0.5, 1)))
  expect_equal(qs_grade("scenario", keys, response = list(steps = c(0, 1)))$score, 0.75)
  expect_equal(qs_grade("scenario", keys, response = list(steps = c(-1, 2)))$steps, c(0, 1))
  expect_equal(qs_grade("scenario", keys, response = list(dontKnow = TRUE))$score, 0)
})

test_that("R ability estimates reproduce the JavaScript engine", {
  for (k in fx$eap) {
    e <- qs_eap(unlist(k$a), unlist(k$b), unlist(k$c), unlist(k$score))
    expect_equal(e$theta, k$theta, tolerance = 1e-3)
    expect_equal(e$se, k$se, tolerance = 1e-3)
    expect_equal(qs_level(e$theta), k$level)
    expect_equal(qs_level_value(e$theta), k$levelValue, tolerance = 1e-9)
    expect_equal(qs_domain_score(e$theta, unlist(k$a), unlist(k$b)), k$domain)
    expect_equal(qs_score10(e$theta), k$score10, tolerance = 1e-9)
    expect_equal(qs_band(qs_score10(e$theta)), k$band)
  }
})

test_that("the 0-10 scale matches the JavaScript engine and agrees with the levels", {
  th <- vapply(fx$scale, function(k) k$theta, numeric(1))
  expect_equal(qs_score10(th), vapply(fx$scale, function(k) k$score, numeric(1)), tolerance = 1e-9)
  expect_equal(qs_band(qs_score10(th)), vapply(fx$scale, function(k) as.integer(k$band), integer(1)))
  expect_equal(qs_score10(c(-1, -0.25, 0.8, 1.5)), c(2, 4, 6, 8))
  expect_equal(qs_score10(c(-9, 9)), c(0, 10))
  # away from the cut-points (further than the rounding of the score to one decimal can move it),
  # the band of the score is the level of the ability
  ok <- abs(outer(th, QS_CUTS, "-")) > 0.04
  keep <- apply(ok, 1, all)
  expect_equal(qs_band(qs_score10(th[keep])), qs_level(th[keep]))
})

test_that("levels move in the expected direction", {
  all_right <- qs_eap(rep(1.5, 8), c(0, 0, 0, 1.25, 1.25, 1.25, 1.25, 1.25), rep(0.25, 8), rep(1, 8))
  all_wrong <- qs_eap(rep(1.5, 8), c(0, 0, 0, -1.25, -1.25, -1.25, -1.25, -1.25), rep(0.25, 8), rep(0, 8))
  expect_equal(qs_level(all_right$theta), 5L)
  expect_equal(qs_level(all_wrong$theta), 1L)
  expect_gt(qs_score10(all_right$theta), 8)
  expect_true(qs_score10(all_wrong$theta) < 2)
})

test_that("category scores carry the 0-10 score, its range and the self-rating gap", {
  resp <- data.frame(a = rep(1.5, 6), b = c(-1, 0, 0.5, 1, 1.25, 0), c = rep(0.2, 6), score = c(1, 1, 1, 0, 1, 0.5))
  s <- qs_score_category(resp, bank_a = rep(1.5, 20), bank_b = seq(-1.5, 1.5, length.out = 20), self_rating = 7)
  expect_true(s$score >= 0 && s$score <= 10)
  expect_true(s$ciLow <= s$score && s$score <= s$ciHigh)
  expect_equal(s$level, qs_band(s$score))
  expect_equal(s$levelName, QS_LEVELS[s$level])
  expect_equal(s$gap, quantskill:::qs_round(7 - s$score, 1))
  expect_null(qs_score_category(resp, rep(1.5, 20), seq(-1.5, 1.5, length.out = 20))$gap)
})
