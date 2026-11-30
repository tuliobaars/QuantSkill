# Deployment entry point for Posit Connect / Shiny Server / shinyapps.io.
#
# Option A (deploy the source folder):  the package is loaded from this folder.
# Option B (package installed on the server): replace the first line by library(quantskill).
#
# Configure with environment variables (Connect: Settings > Vars):
#   QUANTSKILL_RESULTS     persistent folder for sessions, results, PDFs and logs
#   QUANTSKILL_ADMIN_CODE  unlocks the server team view and the archive download
#   QUANTSKILL_BANK        optional: folder with a custom question bank (see qs_build_bank())
pkgload::load_all(".", export_all = FALSE, helpers = FALSE, attach_testthat = FALSE, quiet = TRUE)
quantskill::quantskill_app()
