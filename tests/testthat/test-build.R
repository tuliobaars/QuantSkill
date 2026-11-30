test_that("the shipped bank is valid and complete", {
  bank <- qs_read_bank()
  expect_gt(nrow(bank), 1000)
  expect_setequal(unique(bank$category_id),
                  c("r", "sas", "git", "shiny", "software", "tools", "cdisc", "clinical", "phases", "pkpd", "ich", "async"))
  expect_gt(sum(bank$type != "open"), 600)
  cats <- quantskill:::qs_read_categories()   # a data frame with jsonlite; a list of records otherwise
  field <- function(k) if (is.data.frame(cats)) cats[[k]] else vapply(cats, function(x) as.character(x[[k]]), "")
  expect_length(field("category_id"), 12)
  expect_true(all(nzchar(field("group"))))
  # every skill area has auto-scored items at each difficulty tier, for the adaptive test
  auto <- bank[bank$type != "open", ]
  expect_true(all(table(auto$category_id, auto$difficulty) >= 3))
  expect_false(anyDuplicated(bank$id) > 0)
})

test_that("validation catches authoring errors", {
  cats <- data.frame(category_id = "r", label = "R", short = "R", color = "#000", color2 = "#111", order = "1",
                     tagline = "", level_1 = "", level_2 = "", level_3 = "", level_4 = "", level_5 = "")
  items <- data.frame(id = c("X-1", "X-1", "X-2", "X-3"), status = "active", category = c("r", "r", "zz", "r"),
                      topic = "T", difficulty = c("Easy", "Easy", "Hard!", "Moderate"), type = c("single", "single", "single", "order"),
                      prompt = "Q?", option_a = "a", option_b = "b", option_c = "", correct = c("A", "A", "C", "B,A,A"),
                      explanation = "", stringsAsFactors = FALSE)
  v <- quantskill:::qs_validate_items(items, cats)
  expect_true(any(grepl("duplicate id", v$errors)))
  expect_true(any(grepl("category 'zz'", v$errors)))
  expect_true(any(grepl("difficulty", v$errors)))
  expect_true(any(grepl("every letter exactly once", v$errors)))
})

test_that("difficulty ratings set irt_b and must match the tier", {
  cats <- data.frame(category_id = "r", label = "R", short = "R", group = "Programming", color = "#000", color2 = "#111",
                     order = "1", tagline = "", level_1 = "", level_2 = "", level_3 = "", level_4 = "", level_5 = "")
  base <- list(status = "active", category = "r", topic = "T", type = "single", prompt = "Q?",
               option_a = "a", option_b = "b", correct = "A", explanation = "why")
  mk <- function(id, difficulty, rating, irt_b = "") do.call(data.frame, c(list(id = id, difficulty = difficulty,
    difficulty_rating = rating, irt_b = irt_b, stringsAsFactors = FALSE), base))
  items <- rbind(mk("R-1", "Easy", "E-"), mk("R-2", "Moderate", "M+"), mk("R-3", "Advanced", "A+"),
                 mk("R-4", "Advanced", ""), mk("R-5", "Moderate", "m-", irt_b = "0.123"), mk("R-6", "Easy", "e+"))
  v <- quantskill:::qs_validate_items(items, cats)
  expect_length(v$errors, 0)
  b <- stats::setNames(v$rows$irt_b, v$rows$id)
  expect_equal(unname(b[c("R-1", "R-2", "R-3", "R-4", "R-6")]), c(-1.65, 0.4, 1.65, 1.25, -0.85))
  expect_equal(unname(b["R-5"]), 0.123)   # a calibrated irt_b wins over the rating
  bad <- rbind(mk("X-1", "Easy", "M+"), mk("X-2", "Moderate", "M++"))
  v <- quantskill:::qs_validate_items(bad, cats)
  expect_true(any(grepl("X-1: difficulty_rating 'M\\+' does not match difficulty 'Easy'", v$errors)))
  expect_true(any(grepl("X-2: difficulty_rating 'M\\+\\+' must be one of", v$errors)))
  # the category group is passed through to the app bundle; workbooks without the column still work
  expect_equal(quantskill:::qs_categories_list(cats)[[1]]$group, "Programming")
  expect_equal(quantskill:::qs_categories_list(cats[, names(cats) != "group"])[[1]]$group, "")
})

test_that("scenario rows are assembled from their step rows", {
  cats <- data.frame(category_id = "git", label = "Git", short = "Git", group = "Programming", color = "#000", color2 = "#111",
                     order = "1", tagline = "", level_1 = "", level_2 = "", level_3 = "", level_4 = "", level_5 = "")
  row <- function(id, type, prompt, a = "", b = "", c = "", correct = "", scores = "", expl = "why")
    data.frame(id = id, status = "active", category = "git", topic = "Scenarios", difficulty = "Moderate",
               difficulty_rating = if (type == "step") "" else "M+", type = type, prompt = prompt,
               option_a = a, option_b = b, option_c = c, correct = correct, option_scores = scores,
               explanation = expl, tags = if (type == "step") "" else "ps:recovery", stringsAsFactors = FALSE)
  items <- rbind(row("GIT-SC-9", "scenario", "The branch is 14 commits behind."),
                 row("GIT-SC-9.2", "step", "Then?", "x", "y", "z", scores = "0.5,1,0"),
                 row("GIT-SC-9.1", "step", "First?", "look", "force-push", correct = "A"))
  v <- quantskill:::qs_validate_items(items, cats)
  expect_length(v$errors, 0)
  expect_equal(nrow(v$rows), 1)                         # the steps are folded into their scenario
  sc <- v$rows[1, ]
  expect_equal(sc$type, "scenario")
  expect_equal(sc$n_options, 2)                          # number of steps
  steps <- jsonlite::fromJSON(sc$options_json, simplifyVector = FALSE)
  expect_equal(vapply(steps, function(s) s$prompt, ""), c("First?", "Then?"))   # ordered by step number
  keys <- jsonlite::fromJSON(sc$answer_json, simplifyVector = FALSE)
  expect_equal(keys[[1]]$best, 0)
  expect_equal(keys[[2]]$best, 1)
  expect_equal(unlist(keys[[2]]$scores), c(0.5, 1, 0))
  expect_equal(sc$irt_c, round(mean(c(1 / 2, 0.5)), 4))   # mean chance score of the steps
  expect_equal(sc$tags, "ps:recovery")
  # broken scenarios are reported
  bad <- rbind(row("GIT-SC-8", "scenario", "Only one step"), row("GIT-SC-8.1", "step", "Q", "a", "b", correct = "A"),
               row("GIT-SC-7.1", "step", "orphan", "a", "b", correct = "A"),
               row("GIT-SC-6", "scenario", "Gap"), row("GIT-SC-6.1", "step", "Q", "a", "b", correct = "A"),
               row("GIT-SC-6.3", "step", "Q", "a", "b", correct = "B"))
  v <- quantskill:::qs_validate_items(bad, cats)
  expect_true(any(grepl("GIT-SC-8: a scenario needs at least 2 steps", v$errors)))
  expect_true(any(grepl("no scenario row with that id", v$errors)))
  expect_true(any(grepl("GIT-SC-6: scenario steps must be numbered", v$errors)))
})

test_that("the shipped bank has multi-step scenarios and problem-solving items in every area", {
  bank <- qs_read_bank()
  scn <- bank[bank$type == "scenario", ]
  expect_true(all(table(scn$category_id) >= 2))
  expect_setequal(unique(scn$category_id), unique(bank$category_id))
  ps <- bank[!is.na(bank$tags) & grepl("ps:", bank$tags), ]
  expect_true(all(table(ps$category_id) >= 4))
})

test_that("qs_build_bank writes the bank files", {
  skip_if_not_installed("readxl")
  out <- tempfile("bank-")
  res <- suppressMessages(suppressWarnings(qs_build_bank(file.path(qs_bank_dir(), "question_bank.xlsx"), out)))
  expect_true(res$ok)
  expect_true(all(file.exists(file.path(out, c("question_bank.json", "categories.json", "validation_report.csv")))))
  expect_equal(nrow(qs_read_bank(out)), nrow(qs_read_bank()))
})

test_that("standalone HTML and Quarto exports embed the bank", {
  f <- tempfile(fileext = ".html")
  qs_export_html(f)
  html <- paste(readLines(f, warn = FALSE, encoding = "UTF-8"), collapse = "\n")
  expect_match(html, 'id="quantskill-bank"', fixed = TRUE)
  expect_match(html, 'data-mode="html"', fixed = TRUE)
  d <- tempfile("quarto-")
  qs_export_quarto(d)
  expect_true(all(file.exists(file.path(d, c("quantskill.qmd", "_quantskill-head.html", "_quantskill-body.html")))))
})
