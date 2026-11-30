# Load the package code in webR (jsonlite stand-in, system.file -> inst/)
source("dev/tests/mock_json.R")
system.file <- function(..., package = "base") {
  if (identical(package, "quantskill")) { p <- file.path("inst", ...); if (file.exists(p)) normalizePath(p) else "" }
  else base::system.file(..., package = package)
}
for (f in sort(list.files("R", pattern = "\\.R$", full.names = TRUE)))
  eval(parse(text = gsub("jsonlite::", "mockjson_", readLines(f, encoding = "UTF-8"), fixed = TRUE), encoding = "UTF-8"), envir = globalenv())
