test_that("qs_to_json writes scalars, arrays, objects and nulls", {
  expect_equal(qs_to_json(1.25), "1.25")
  expect_equal(qs_to_json(3L), "3")
  expect_equal(qs_to_json(NA), "null")
  expect_equal(qs_to_json(NULL), "null")
  expect_equal(qs_to_json(I(5L)), "[5]")
  expect_equal(qs_to_json(c(1, 2.5, NA)), "[1,2.5,null]")
  expect_equal(qs_to_json(c(TRUE, FALSE)), "[true,false]")
  expect_equal(qs_to_json(list(a = 1, b = list(c = I("x")), d = NULL, e = list())), '{"a":1,"b":{"c":["x"]},"d":null,"e":[]}')
  expect_equal(qs_to_json(list(x = qs_json_verbatim('{"k":[1,2]}'))), '{"x":{"k":[1,2]}}')
  expect_equal(qs_to_json(structure(list(), names = character())), "{}")
  expect_equal(qs_to_json(list(g = structure(list(), names = character()), h = list())), '{"g":{},"h":[]}')
  expect_equal(qs_to_json(c(0.1, -2, 1e-20)), "[0.1,-2,1e-20]")
})

test_that("strings are escaped and safe inside <script>", {
  s <- "quote \" back\\slash <tag> \n tab\t"
  j <- qs_to_json(s)
  expect_false(grepl("<", j, fixed = TRUE))
  expect_identical(jsonlite::fromJSON(j), s)
})
