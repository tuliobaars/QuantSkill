# ---------------------------------------------------------------------------
# QuantSkill scoring engine (base R), mirroring srcjs/js/20-engine.js.
# The Shiny server uses it to grade answers (answer keys never leave the
# server) and to re-score every finished assessment independently of the
# browser. tests/testthat/test-engine.R checks that R and JS agree.
# ---------------------------------------------------------------------------

QS_LEVELS  <- c("Novice", "Developing", "Proficient", "Advanced", "Expert")
QS_CUTS    <- c(-1.0, -0.25, 0.8, 1.5)
QS_CENTRES <- c(-1.6, -0.625, 0.275, 1.15, 2.0)
QS_PRIOR   <- list(mu = 0, sd = 1.25)
QS_GRID    <- round(seq(-4, 4, by = 0.05), 2)

# Round half up, like JavaScript's Math.round(x * 10^d) / 10^d (R's round() rounds half to even),
# so that the server's scores are identical to the browser's.
qs_round <- function(x, d = 0) { m <- 10^d; floor(x * m + 0.5) / m }

#' Grade one response.
#' @param type     "single" | "multi" | "order" | "sjt" | "scenario"
#' @param answer   integer vector of 0-based option indices (correct / best / order);
#'   for scenarios a list with one key per step, `list(best =, scores =)`
#' @param scores   optional numeric vector of per-option scores (sjt)
#' @param response list(choice=) | list(choices=) | list(order=) | list(steps=) | list(dontKnow=TRUE)
#' @return list(score, correct, partial) (+ steps: per-step scores for scenarios)
#' @export
qs_grade <- function(type, answer, scores = NULL, response) {
  if (identical(type, "scenario")) return(qs_grade_scenario(answer, response))
  answer <- as.integer(unlist(answer))
  scores <- if (length(scores)) as.numeric(unlist(scores)) else NULL
  score <- 0
  dk <- isTRUE(response$dontKnow)
  if (is.null(response) || dk) {
    score <- 0
  } else if (type %in% c("single", "sjt")) {
    ch <- suppressWarnings(as.integer(unlist(response$choice)))
    if (length(ch) != 1 || is.na(ch)) score <- 0
    else if (!is.null(scores)) score <- if (ch + 1 <= length(scores) && ch >= 0) scores[ch + 1] else 0
    else score <- as.numeric(ch == answer[1])
  } else if (type == "multi") {
    chosen <- unique(as.integer(unlist(response$choices)))
    hits <- sum(chosen %in% answer)
    fa <- length(chosen) - hits
    score <- if (length(chosen) == length(answer) && setequal(chosen, answer)) 1
             else max(0, (hits - fa) / length(answer))
  } else if (type == "order") {
    ord <- as.integer(unlist(response$order))
    n <- length(answer)
    pos <- match(answer, ord)             # position of each correct element in the user's order
    conc <- 0; tot <- 0
    for (i in seq_len(n - 1)) for (j in (i + 1):n) {
      tot <- tot + 1
      if (!is.na(pos[i]) && !is.na(pos[j]) && pos[i] < pos[j]) conc <- conc + 1
    }
    exact <- length(ord) == n && all(ord == answer)
    score <- if (exact) 1 else max(0, 2 * (conc / max(tot, 1)) - 1)
  }
  score <- qs_round(max(0, min(1, score)), 3)
  list(score = score, correct = score >= 0.999, partial = score > 0 && score < 0.999)
}

# A scenario scores the mean of its steps; each step is scored like a single (best option) or an sjt (scores).
qs_grade_scenario <- function(keys, response) {
  if (is.data.frame(keys)) keys <- lapply(seq_len(nrow(keys)), function(i) as.list(keys[i, , drop = FALSE]))
  dk <- is.null(response) || isTRUE(response$dontKnow)
  chosen <- if (dk) list() else as.list(unlist(response$steps))
  steps <- vapply(seq_along(keys), function(k) {
    key <- keys[[k]]
    ch <- if (k <= length(chosen)) suppressWarnings(as.integer(chosen[[k]])) else NA_integer_
    sc <- unlist(key$scores)
    v <- if (is.na(ch) || ch < 0) 0
         else if (length(sc) && !all(is.na(sc))) { if (ch + 1 <= length(sc)) as.numeric(sc[ch + 1]) else 0 }
         else as.numeric(ch == as.integer(unlist(key$best))[1])
    qs_round(v, 3)
  }, numeric(1))
  score <- if (length(steps)) qs_round(max(0, min(1, mean(steps))), 3) else 0
  list(score = score, correct = score >= 0.999, partial = score > 0 && score < 0.999, steps = steps)
}

qs_prob <- function(theta, a, b, c) c + (1 - c) * stats::plogis(a * (theta - b))

#' Expected a-posteriori ability estimate (fractional scores allowed).
#' @param a,b,c Item discrimination, difficulty and guessing parameters.
#' @param score Scores in 0-1 (fractional partial credit allowed).
#' @param prior Normal prior, `list(mu, sd)`.
#' @return list(theta, se)
#' @export
qs_eap <- function(a, b, c, score, prior = QS_PRIOR) {
  keep <- !is.na(score)
  a <- a[keep]; b <- b[keep]; c <- c[keep]; score <- score[keep]
  lp <- vapply(QS_GRID, function(t) {
    z <- (t - prior$mu) / prior$sd
    p <- pmin(1 - 1e-9, pmax(1e-9, qs_prob(t, a, b, c)))
    -0.5 * z * z + sum(score * log(p) + (1 - score) * log(1 - p))
  }, numeric(1))
  w <- exp(lp - max(lp)); w <- w / sum(w)
  m <- sum(QS_GRID * w)
  list(theta = round(m, 3), se = round(sqrt(sum((QS_GRID - m)^2 * w)), 3))
}

#' Level (1-5) and the legacy continuous level value (1.0-5.0) from ability theta
#'
#' Reports use the 0-10 score since version 2.3 (see [qs_score10()]);
#' `qs_level_value()` is kept for results recorded on the old 1-5 scale.
#' @param theta Ability estimate(s).
#' @export
qs_level <- function(theta) as.integer(findInterval(theta, QS_CUTS) + 1L)

#' @rdname qs_level
#' @export
qs_level_value <- function(theta) {
  vapply(theta, function(t) {
    if (t <= QS_CENTRES[1]) return(1)
    if (t >= QS_CENTRES[5]) return(5)
    i <- findInterval(t, QS_CENTRES)
    round(i + (t - QS_CENTRES[i]) / (QS_CENTRES[i + 1] - QS_CENTRES[i]), 2)
  }, numeric(1))
}

#' Expected % of the category bank answered correctly without guessing.
qs_domain_score <- function(theta, a, b) round(100 * mean(stats::plogis(a * (theta - b))))

# Ability -> score 0-10, piecewise linear. The five levels are two-point bands whose edges are the
# level cut-points: Novice 0-2, Developing 2-4, Proficient 4-6, Advanced 6-8, Expert 8-10.
QS_SCALE_THETA <- c(-2.5, -1.0, -0.25, 0.8, 1.5, 2.5)
QS_SCALE_SCORE <- c(0, 2, 4, 6, 8, 10)

#' Score (0-10) from ability theta, and the level band of a score
#'
#' `qs_score10()` maps the ability estimate to the 0-10 scale used in all
#' reports: the five levels are two-point bands (Novice 0-2, Developing 2-4,
#' Proficient 4-6, Advanced 6-8, Expert 8-10) whose edges are the level
#' cut-points. `qs_band()` returns the level (1-5) of a score.
#' @param theta Ability estimate(s).
#' @param score Score(s) on the 0-10 scale.
#' @return Numeric scores rounded to one decimal; integer levels.
#' @export
qs_score10 <- function(theta) {
  x <- QS_SCALE_THETA; y <- QS_SCALE_SCORE; n <- length(x)
  vapply(theta, function(t) {
    if (is.na(t)) return(NA_real_)
    if (t <= x[1]) return(y[1])
    if (t >= x[n]) return(y[n])
    i <- which(t <= x[-1])[1]            # same arithmetic as the browser, so that scores round identically
    qs_round(y[i] + (t - x[i]) / (x[i + 1] - x[i]) * (y[i + 1] - y[i]), 1)
  }, numeric(1))
}

#' @rdname qs_score10
#' @export
qs_band <- function(score) as.integer(pmin(5L, pmax(1L, floor(score / 2 + 1e-9) + 1L)))

#' Score one category from graded responses
#' @param resp data.frame with columns a, b, c, score.
#' @param bank_a,bank_b Item parameters of the whole category bank (for `bankPct`).
#' @param self_rating Self-rating on the 0-10 scale, or NA.
#' @return A list with the ability estimate, the 0-10 score with its 95% range,
#'   the level band, the self-rating and the gap (self-rating minus score).
#' @export
qs_score_category <- function(resp, bank_a, bank_b, self_rating = NA) {
  est <- qs_eap(resp$a, resp$b, resp$c, resp$score)
  sc  <- qs_score10(est$theta)
  lv  <- qs_band(sc)
  list(n = nrow(resp), theta = est$theta, se = est$se, score = sc,
       ciLow = qs_score10(est$theta - 1.96 * est$se), ciHigh = qs_score10(est$theta + 1.96 * est$se),
       level = lv, levelName = QS_LEVELS[lv], bankPct = qs_domain_score(est$theta, bank_a, bank_b),
       accuracy = round(mean(resp$score), 3),
       selfRating = if (is.na(self_rating)) NULL else self_rating,
       gap = if (is.na(self_rating)) NULL else qs_round(self_rating - sc, 1))
}
