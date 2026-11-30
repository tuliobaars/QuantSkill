# Small internal helpers -------------------------------------------------------

`%||%` <- function(a, b) if (is.null(a) || length(a) == 0) b else a

#' Read an environment variable, treating empty values as unset
#' @noRd
qs_env <- function(name, default = "") {
  v <- Sys.getenv(name, "")
  if (nzchar(v)) v else default
}

qs_now <- function() format(Sys.time(), "%Y-%m-%dT%H:%M:%SZ", tz = "UTC")

#' Identifiers coming from the browser are used in file names: be strict.
#' @noRd
qs_valid_id <- function(x) {
  is.character(x) && length(x) == 1 && !is.na(x) && grepl("^[A-Za-z0-9_-]{4,64}$", x)
}

qs_check_id <- function(x, what = "id") {
  if (!qs_valid_id(x)) stop("Invalid ", what, ".", call. = FALSE)
  x
}

qs_from_json <- function(txt, simplify = FALSE) jsonlite::fromJSON(txt, simplifyVector = simplify)

qs_read_file <- function(path) {
  # byte-exact (keeps final newlines), declared UTF-8
  size <- file.info(path)$size
  if (is.na(size) || size == 0) return("")
  x <- readChar(path, size, useBytes = TRUE)
  Encoding(x) <- "UTF-8"
  x
}
