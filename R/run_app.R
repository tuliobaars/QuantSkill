# Entry points -----------------------------------------------------------------------

qs_register_assets <- function() {
  www <- system.file("app", "www", package = "quantskill")
  if (!nzchar(www)) stop("quantskill front-end assets not found (inst/app/www).", call. = FALSE)
  shiny::addResourcePath("quantskill-assets", www)
}

#' Build the QuantSkill Shiny app object
#'
#' Use this in an `app.R` file for deployment (Posit Connect, Shiny Server,
#' shinyapps.io): `quantskill::quantskill_app()`.
#' @inheritParams qs_config
#' @param ... Passed to [shiny::shinyApp()] (e.g. `options`).
#' @return A `shiny.appobj`.
#' @export
quantskill_app <- function(results_dir = qs_env("QUANTSKILL_RESULTS", "results"),
                           bank_dir = qs_env("QUANTSKILL_BANK", qs_bank_dir()),
                           admin_code = qs_env("QUANTSKILL_ADMIN_CODE", ""),
                           secure = !identical(tolower(qs_env("QUANTSKILL_SECURE", "true")), "false"),
                           ...) {
  cfg <- qs_config(bank_dir = bank_dir, results_dir = results_dir, admin_code = admin_code, secure = secure)
  qs_ensure_dir(results_dir)
  qs_register_assets()
  shiny::shinyApp(ui = app_ui, server = app_server(cfg), ...)
}

#' Run QuantSkill locally
#'
#' @inheritParams quantskill_app
#' @param ... Passed to [shiny::runApp()] (e.g. `port`, `launch.browser`).
#' @return Called for its side effect (runs the app).
#' @examples
#' \dontrun{
#' run_app(results_dir = "~/quantskill-results", admin_code = "change-me")
#' }
#' @export
run_app <- function(results_dir = qs_env("QUANTSKILL_RESULTS", "results"),
                    bank_dir = qs_env("QUANTSKILL_BANK", qs_bank_dir()),
                    admin_code = qs_env("QUANTSKILL_ADMIN_CODE", ""),
                    secure = !identical(tolower(qs_env("QUANTSKILL_SECURE", "true")), "false"),
                    ...) {
  shiny::runApp(quantskill_app(results_dir, bank_dir, admin_code, secure), ...)
}
