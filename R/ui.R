# Shiny UI -------------------------------------------------------------------------

#' The QuantSkill Shiny UI
#'
#' A single mount point for the shared front-end (`inst/app/www`), plus a
#' hidden download link used by administrators to fetch the results archive.
#' @param request Shiny request (unused, allows bookmarking-style UI functions).
#' @return A Shiny UI definition.
#' @export
app_ui <- function(request = NULL) {
  shiny::tagList(
    shiny::tags$head(
      shiny::tags$meta(name = "viewport", content = "width=device-width, initial-scale=1, viewport-fit=cover"),
      shiny::tags$meta(name = "color-scheme", content = "light dark"),
      shiny::tags$title("QuantSkill \u00b7 Skills, measured."),
      shiny::tags$link(rel = "stylesheet", href = "quantskill-assets/quantskill.css")
    ),
    shiny::div(id = "quantskill", `data-mode` = "shiny"),
    shiny::div(class = "qs-hidden-downloads", style = "display:none",
               shiny::downloadLink("qs_archive", "Download archive")),
    shiny::tags$script(src = "quantskill-assets/quantskill.js")
  )
}
