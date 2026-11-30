# Check that a copy of QuantSkill is complete (base R only: works even when the package cannot load).
#   Rscript dev/verify_files.R            # from the package folder
#   source("dev/verify_files.R")          # or from R, with the package folder as working directory
local({
  root <- if (file.exists("MANIFEST.tsv")) "." else if (file.exists("../MANIFEST.tsv")) ".." else
    stop("MANIFEST.tsv not found: run this from the QuantSkill folder.", call. = FALSE)
  m <- utils::read.delim(file.path(root, "MANIFEST.tsv"), colClasses = c("character", "numeric", "character"))
  path <- file.path(root, m$path)
  missing <- !file.exists(path)
  size <- ifelse(missing, NA, file.size(path))
  md5 <- ifelse(missing, NA, unname(tools::md5sum(path)))
  # text files may differ only by line endings (git on Windows): count those as present, not as changed
  changed <- !missing & md5 != m$md5 & size == m$bytes
  resized <- !missing & size != m$bytes
  key <- c("R/", "inst/extdata/", "inst/app/www/", "inst/html/", "NAMESPACE", "DESCRIPTION")
  cat(sprintf("%d files in the manifest: %d present, %d missing, %d with different content\n",
              nrow(m), sum(!missing), sum(missing), sum(changed | resized)))
  if (any(missing)) {
    cat("\nMissing files:\n"); cat(paste0("  ", m$path[missing]), sep = "\n")
    crit <- m$path[missing][Reduce(`|`, lapply(key, function(k) startsWith(m$path[missing], k)))]
    if (length(crit)) cat("\nThe package cannot run without:", paste(crit, collapse = ", "),
                          "\nRe-extract the complete archive (do not merge it into an older folder).\n")
  }
  if (any(changed | resized)) {
    cat("\nFiles that differ from the release (edited locally, or from another version):\n")
    cat(paste0("  ", m$path[changed | resized]), sep = "\n")
  }
  if (!any(missing) && !any(changed | resized)) cat("All files are present and match the release.\n")
  invisible(m$path[missing])
})
