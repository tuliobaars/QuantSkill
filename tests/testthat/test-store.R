test_that("slugs and resume codes are safe", {
  expect_match(qs_slug("Ana M\u00fcller-Smith"), "^ana-m-?u?ller-smith$")   # transliteration is platform dependent
  expect_equal(qs_slug(NULL), "anonymous")
  expect_equal(qs_normalise_code("k7qm-2dxp"), "K7QM2DXP")
  expect_null(qs_normalise_code("short"))
  expect_equal(qs_format_code("K7QM2DXP"), "K7QM-2DXP")
  expect_false(qs_valid_id("../../etc/passwd"))
  expect_true(qs_valid_id("qs-abc123"))
})

test_that("resume codes are registered once per session", {
  dir <- qs_test_dir()
  c1 <- qs_register_code(dir, "qs-one1", "AAAA-BBBB")
  expect_equal(c1, "AAAABBBB")
  expect_equal(qs_register_code(dir, "qs-one1", "AAAA-BBBB"), "AAAABBBB")
  c2 <- qs_register_code(dir, "qs-two2", "AAAA-BBBB")   # taken by another session
  expect_false(identical(c2, "AAAABBBB"))
  expect_equal(qs_session_by_code(dir, "aaaa-bbbb"), "qs-one1")
  expect_null(qs_session_by_code(dir, "ZZZZ-ZZZZ"))
})

test_that("session updates merge graded answers and are atomic", {
  dir <- qs_test_dir()
  qs_session_update(dir, "qs-merge1", function(s) { s$graded[["A"]] <- list(itemId = "A", score = 1); s })
  qs_session_update(dir, "qs-merge1", function(s) { s$graded[["B"]] <- list(itemId = "B", score = 0); s })
  s <- qs_session_load(dir, "qs-merge1")
  expect_setequal(names(s$graded), c("A", "B"))
  expect_equal(s$answered, 2)
  expect_length(list.files(file.path(dir, "sessions"), pattern = "tmp"), 0)
})
