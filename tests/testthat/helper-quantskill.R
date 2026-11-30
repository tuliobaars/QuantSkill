qs_test_dir <- function() {
  d <- tempfile("qs-results-")
  dir.create(d)
  d
}
.qs_cfg <- new.env()
qs_test_config <- function(results_dir = qs_test_dir()) {
  if (is.null(.qs_cfg$cfg)) .qs_cfg$cfg <- qs_config(bank_dir = qs_bank_dir(), results_dir = "unused", admin_code = "s3cret", secure = TRUE)
  cfg <- .qs_cfg$cfg
  cfg$results_dir <- results_dir
  cfg
}
# send one message and return the reply re-parsed as plain R lists
qs_send <- function(st, cfg, ..., .token = "shiny-token") {
  out <- qs_handle(qs_to_json(list(...)), st, cfg, user = "tester", token = .token)
  if (is.null(out)) return(NULL)
  jsonlite::fromJSON(qs_to_json(out), simplifyVector = FALSE)
}
# a correct / wrong response for an auto-scored item of the bank
qs_test_response <- function(cfg, id, correct = TRUE) {
  it <- cfg$bank[id, ]
  if (identical(it$type, "scenario")) {
    keys <- jsonlite::fromJSON(it$answer_json, simplifyVector = FALSE)
    n <- vapply(jsonlite::fromJSON(it$options_json, simplifyVector = FALSE), function(st) length(st$options), integer(1))
    best <- vapply(keys, function(k) as.integer(k$best), integer(1))
    return(list(steps = I(if (correct) best else (best + 1L) %% n)))
  }
  ans <- jsonlite::fromJSON(it$answer_json)
  n <- length(jsonlite::fromJSON(it$options_json))
  switch(it$type,
    single = list(choice = if (correct) ans[1] else (ans[1] + 1) %% n),
    sjt = list(choice = if (correct) ans[1] else (ans[1] + 1) %% n),
    multi = list(choices = if (correct) I(ans) else I(setdiff(seq_len(n) - 1, ans)[1])),
    order = list(order = I(if (correct) ans else rev(ans))))
}
qs_test_session <- function(cfg, sid = "qs-test0001", cats = c("r", "git")) {
  list(id = sid, resumeCode = "ABCD-EFGH", user = list(name = "Test Person", email = "t@example.org", team = "QA"),
       cats = I(cats), length = "quick", selfRatings = list(r = 4, git = 3), responses = list())
}
