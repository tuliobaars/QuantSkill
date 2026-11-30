#  LEGACY: the original interview builder, kept for reference.
#  Superseded by QuantSkill (../app.R), whose Interview mode includes everything below
#  (SPA scope, blocks per section, seed, extra questions, script export) plus live grading.
#  Only change vs. the original: EXCEL_PATH is now relative instead of a personal C:/ path.
#
#  Interview Question Generator
#  N blocks (max. 15) x 3 difficulty levels = up to 45 questions + Extra questions

# Libraries Needed
library(shiny); library(bslib); library(readxl); library(DT)
library(dplyr); library(purrr); library(htmltools); library(rmarkdown)

# CONFIGURATION  >> adjust this section only
EXCEL_PATH      <- "../interview_dataset.xlsx"  # relative to legacy/ (run with shiny::runApp("legacy"))
SHEET_NAME      <- "Q-Master DB"              
MAX_BLOCKS      <- 15                         # 15 blocks = 45 questions
DIFF_ORDER      <- c("Easy", "Moderate", "Advanced")
SAVE_LOCAL_COPY <- TRUE                       # also store each PDF in ./reports inside dashboard (Think about it if the app is gonna be published in a server)

# Colors for each difficulty
DIFF_BG     <- c(Easy = "#D4EDDA", Moderate = "#CCE5FF", Advanced = "#F8D7DA")
DIFF_BORDER <- c(Easy = "#28A745", Moderate = "#0D6EFD", Advanced = "#DC3545")

# Resolve the app directory in a way that also works when sourced by Shiny
APP_DIR <- tryCatch(
  dirname(normalizePath(sys.frame(1)$ofile, mustWork = TRUE)),
  error = function(e) getwd()
)

# Helper functions
`%||%` <- function(a, b) if (is.null(a) || length(a) == 0 || all(is.na(a))) b else a
slug   <- function(x) gsub("[^a-z0-9]", "", tolower(x))

# Map spreadsheet headers to internal column names (ignores case/spaces/punctuation)
map_columns <- function(df) {
  target <- c(question_id = "questionid", difficulty = "difficulty", question = "question",
              expected_response = "expectedresponse", group_id = "groupid", section = "section",
              spa1 = "spa1", spa2 = "spa2", clinical_relevance = "clinicalrelevance",
              format = "format", interview_priority = "interviewpriority")
  keys <- slug(names(df))
  for (nm in names(target)) {
    pos <- which(keys == target[[nm]])
    if (length(pos) == 1) names(df)[pos] <- nm
  }
  df
}

# Normalize difficulty labels to Easy / Moderate / Advanced
normalize_difficulty <- function(x) {
  y <- tolower(trimws(as.character(x)))
  dplyr::case_when(startsWith(y, "eas") ~ "Easy",
                   startsWith(y, "mod") ~ "Moderate",
                   startsWith(y, "adv") ~ "Advanced",
                   TRUE ~ NA_character_)
}

# Read the question bank from the fixed Excel path
read_bank <- function(path) {
  if (!file.exists(path))
    stop(sprintf("File not found:\n%s\nUpdate the EXCEL_PATH constant in app.R.", path))
  sheets <- readxl::excel_sheets(path)
  sheet  <- if (SHEET_NAME %in% sheets) SHEET_NAME else if (length(sheets) >= 5) sheets[5] else sheets[1]
  df <- readxl::read_excel(path, sheet = sheet) |>
    map_columns() |>
    mutate(across(where(is.character), trimws))
  df$dif_norm <- normalize_difficulty(df$difficulty)
  df$section  <- ifelse(is.na(df$section) | df$section == "", "(no Section)", df$section)
  if (!"question_id" %in% names(df)) df$question_id <- paste0("Q", seq_len(nrow(df)))
  df
}

# Draw n_blocks blocks from one Section; each block = 1 Easy + 1 Moderate + 1 Advanced
draw_from_section <- function(pool, n_blocks) {
  pool <- pool[!is.na(pool$dif_norm), , drop = FALSE]
  used <- character(0); blocks <- list(); msgs <- character(0)
  
  available <- table(factor(pool$dif_norm, levels = DIFF_ORDER))
  short <- names(available)[available < n_blocks]
  if (length(short))
    msgs <- c(msgs, sprintf("not enough questions for %s (available: %s | requested: %d each)",
                            paste(short, collapse = ", "),
                            paste(sprintf("%s=%d", short, available[short]), collapse = ", "),
                            n_blocks))
  
  for (b in seq_len(n_blocks)) {
    trio <- purrr::map_dfr(DIFF_ORDER, function(d) {
      cand <- pool[pool$dif_norm == d & !(pool$question_id %in% used), , drop = FALSE]
      if (!nrow(cand)) return(NULL)
      pick <- cand[sample(nrow(cand), 1), , drop = FALSE]
      used <<- c(used, pick$question_id)   # no question is drawn twice
      pick
    })
    if (nrow(trio)) { trio$block <- b; blocks[[length(blocks) + 1]] <- trio }
  }
  list(data = if (length(blocks)) bind_rows(blocks) else pool[0, ], msgs = msgs)
}

# HTML RENDERING (tab 2 and tab 3 preview)
question_card <- function(r, idx) {
  bg <- DIFF_BG[[r$dif_norm]]; bd <- DIFF_BORDER[[r$dif_norm]]
  div(class = "q-card", style = sprintf("background:%s;border-left:8px solid %s;", bg, bd),
      div(class = "q-head",
          span(class = "q-num", sprintf("#%02d", idx)),
          span(class = "q-badge", style = sprintf("background:%s;", bd), r$dif_norm),
          span(class = "q-id", r$question_id)),
      div(class = "q-text", strong("Question: "), r$question),
      div(class = "q-ans",  strong("Expected response: "), r$expected_response %||% "-"),
      div(class = "q-meta", sprintf(
        "Group ID: %s | SPA1: %s | SPA2: %s | Clinical relevance: %s | Format: %s | Priority: %s",
        r$group_id %||% "-", r$spa1 %||% "-", r$spa2 %||% "-",
        r$clinical_relevance %||% "-", r$format %||% "-", r$interview_priority %||% "-")))
}

render_selection <- function(df) {
  if (is.null(df) || !nrow(df))
    return(div(em("No questions drawn yet. Go to tab 2.")))
  counter <- 0
  tagList(lapply(unique(df$section), function(s) {
    sub <- filter(df, section == s)
    tagList(
      div(class = "sec-header",
          sprintf("%s - %d block(s) / %d questions", s, length(unique(sub$block)), nrow(sub))),
      lapply(unique(sub$block), function(b) {
        bl <- filter(sub, block == b)
        tagList(
          div(class = "blk-header", sprintf("Block %d", b)),
          lapply(seq_len(nrow(bl)), function(i) { counter <<- counter + 1; question_card(bl[i, ], counter) })
        )
      })
    )
  }))
}

# EMBEDDED HTML REPORT TEMPLATE
report_question_card <- function(r, idx, inc_resp, inc_meta) {
  bg <- DIFF_BG[[r$dif_norm]]; bd <- DIFF_BORDER[[r$dif_norm]]
  div(class = "q-card", style = sprintf("background:%s;border-left:8px solid %s;", bg, bd),
      div(span(class = "q-num", sprintf("#%02d", idx)),
          span(class = "q-badge", style = sprintf("background:%s;", bd), r$dif_norm),
          span(class = "q-id", r$question_id)),
      div(class = "q-text", strong("Question: "), r$question),
      if (isTRUE(inc_resp))
        div(class = "q-ans", strong("Expected response: "), r$expected_response %||% "-"),
      if (isTRUE(inc_meta))
        div(class = "q-meta", sprintf(
          "Group ID: %s | SPA1: %s | SPA2: %s | Clinical relevance: %s | Format: %s | Priority: %s",
          r$group_id %||% "-", r$spa1 %||% "-", r$spa2 %||% "-",
          r$clinical_relevance %||% "-", r$format %||% "-", r$interview_priority %||% "-"))
  )
}

build_report_html <- function(df, title, candidate, inc_resp, inc_meta) {
  style <- tags$style(HTML("
    body{font-family:Arial,Helvetica,sans-serif;color:#222;margin:24px;}
    .report-header{text-align:center;margin-bottom:18px;}
    .report-header h1{margin-bottom:4px;font-size:1.5rem;}
    .report-header p{margin:2px 0;color:#555;font-size:.9rem;}
    .legend span{display:inline-block;padding:3px 12px;border-radius:10px;margin-right:8px;font-size:.8rem;}
    .sec-header{background:#2C3E50;color:#fff;padding:8px 14px;border-radius:6px;font-weight:700;margin:22px 0 10px;}
    .blk-header{font-weight:600;color:#2C3E50;border-left:4px solid #2C3E50;padding-left:8px;margin:14px 0 6px 8px;}
    .q-card{border-radius:8px;padding:12px 16px;margin:0 0 10px 20px;box-shadow:0 1px 3px rgba(0,0,0,.15);}
    .q-num{font-weight:700;margin-right:8px;}
    .q-badge{color:#fff;padding:2px 10px;border-radius:12px;font-size:.75rem;font-weight:700;
             text-transform:uppercase;letter-spacing:.5px;}
    .q-id{float:right;font-family:monospace;color:#444;}
    .q-text,.q-ans{margin:6px 0;}
    .q-meta{font-size:.75rem;color:#555;border-top:1px dashed rgba(0,0,0,.2);padding-top:6px;margin-top:8px;}
    @media print{
      body{margin:8mm;}
      .q-card{box-shadow:none;border:1px solid rgba(0,0,0,.15);}
      .sec-header,.q-badge{-webkit-print-color-adjust:exact;print-color-adjust:exact;}
    }
  "))
  
  header <- div(class = "report-header",
                tags$h1(title),
                if (nzchar(candidate)) tags$p(paste("Candidate:", candidate)),
                tags$p(sprintf("%s - %d block(s) / %d questions",
                               format(Sys.time(), "%Y-%m-%d %H:%M"),
                               length(unique(paste(df$section, df$block))), nrow(df)))
  )
  
  legend <- div(class = "legend",
                span(style = sprintf("background:%s", DIFF_BG[["Easy"]]), "Easy"),
                span(style = sprintf("background:%s", DIFF_BG[["Moderate"]]), "Moderate"),
                span(style = sprintf("background:%s", DIFF_BG[["Advanced"]]), "Advanced")
  )
  
  counter <- 0
  body_content <- tagList(lapply(unique(df$section), function(s) {
    sub <- filter(df, section == s)
    tagList(
      div(class = "sec-header",
          sprintf("%s - %d block(s) / %d questions", s, length(unique(sub$block)), nrow(sub))),
      lapply(unique(sub$block), function(b) {
        bl <- filter(sub, block == b)
        tagList(
          div(class = "blk-header", sprintf("Block %s", b)),
          lapply(seq_len(nrow(bl)), function(i) {
            counter <<- counter + 1
            report_question_card(bl[i, ], counter, inc_resp, inc_meta)
          })
        )
      })
    )
  }))
  
  tagList(style, header, legend, body_content)
}

# UI
ui <- page_navbar(
  title = "Interview Builder",
  theme = bs_theme(version = 5, bootswatch = "flatly"),
  header = tags$head(tags$style(HTML("
    .q-card{border-radius:8px;padding:12px 16px;margin:0 0 10px 18px;box-shadow:0 1px 3px rgba(0,0,0,.12);}
    .q-num{font-weight:700;margin-right:8px;}
    .q-badge{color:#fff;padding:2px 10px;border-radius:12px;font-size:.78rem;font-weight:700;
             text-transform:uppercase;letter-spacing:.5px;}
    .q-id{float:right;font-family:monospace;color:#444;}
    .q-text,.q-ans{margin:6px 0;}
    .q-meta{font-size:.78rem;color:#555;border-top:1px dashed rgba(0,0,0,.2);padding-top:6px;margin-top:8px;}
    .sec-header{background:#2C3E50;color:#fff;padding:8px 14px;border-radius:6px;font-weight:700;margin:20px 0 10px;}
    .blk-header{font-weight:600;color:#2C3E50;border-left:4px solid #2C3E50;padding-left:8px;margin:12px 0 6px;}
    .legend span{display:inline-block;padding:3px 10px;border-radius:10px;margin-right:8px;font-size:.8rem;}
    .qty-row{display:flex;align-items:center;gap:8px;margin-bottom:4px;}
    .qty-row label{flex:1;font-size:.85rem;margin:0;}
    .extra-box{max-height:180px;overflow-y:auto;font-size:.78rem;}
  "))),
  
  # ---------------- TAB 1 ----------------
  nav_panel("1 - Question Bank",
            layout_sidebar(
              sidebar = sidebar(width = 350,
                                actionButton("reload", "Reload data", class = "btn-outline-primary w-100", icon = icon("rotate")),
                                div(style = "font-size:.72rem;color:#666;word-break:break-all;margin-top:6px;", EXCEL_PATH),
                                hr(),
                                selectInput("spa_scope", "Interview scope",
                                            choices = c("General (all questions)" = "general",
                                                        "SPA1 (Core / Role only)"  = "spa1",
                                                        "SPA2 (Core / Role only)"  = "spa2"),
                                            selected = "general"),
                                helpText("Scope applies to this table and to the draw pool in tab 2."),
                                hr(),
                                uiOutput("f_diff_ui"), uiOutput("f_sec_ui"),
                                hr(),
                                strong("Manually add extra questions"),
                                helpText("Select rows in the table, then add them as extras. Extras always appear in the interview and do not count toward the section proportions."),
                                div(
                                  actionButton("add_extra", "Add selected to extras", class = "btn-sm btn-outline-success"),
                                  actionButton("clear_extra", "Clear extras", class = "btn-sm btn-outline-danger")
                                ),
                                div(class = "extra-box", uiOutput("extra_summary")),
                                hr(), textOutput("bank_summary")),
              div(class = "legend",
                  span(style = sprintf("background:%s", DIFF_BG[["Easy"]]), "Easy"),
                  span(style = sprintf("background:%s", DIFF_BG[["Moderate"]]), "Moderate"),
                  span(style = sprintf("background:%s", DIFF_BG[["Advanced"]]), "Advanced")),
              br(), DTOutput("bank_table"))),
  
  # ---------------- TAB 2 ----------------
  nav_panel("2 - Build Interview",
            layout_sidebar(
              sidebar = sidebar(width = 400,
                                numericInput("n_blocks", "Number of blocks (max. 15)", value = 5, min = 1, max = MAX_BLOCKS, step = 1),
                                uiOutput("total_info"),
                                hr(), strong("Blocks per Section"),
                                div(style = "max-height:320px;overflow-y:auto;padding-right:6px;", uiOutput("qty_inputs")),
                                uiOutput("balance"),
                                div(actionButton("spread", "Spread evenly", class = "btn-sm btn-outline-secondary"),
                                    actionButton("clear", "Clear", class = "btn-sm btn-outline-secondary")),
                                helpText("Extra questions added in tab 1 are appended automatically and are not part of this allocation."),
                                hr(),
                                numericInput("seed", "Random seed (reproducibility)", value = 2025, min = 1),
                                actionButton("draw", "Draw questions", class = "btn-primary w-100", icon = icon("dice"))),
              uiOutput("warnings"), uiOutput("draw_summary"), uiOutput("result"))),
  
  # ---------------- TAB 3 ----------------
  nav_panel("3 - Report & Export",
            layout_sidebar(
              sidebar = sidebar(width = 330,
                                strong("Interview report"),
                                textInput("title", "Report title", "Interview Script"),
                                textInput("candidate", "Candidate / Session", ""),
                                checkboxInput("inc_resp", "Include Expected Response", TRUE),
                                checkboxInput("inc_meta", "Include metadata", TRUE),
                                downloadButton("download_pdf", "Download Report (HTML)", class = "btn-success w-100"),
                                if (SAVE_LOCAL_COPY)
                                  div(style = "font-size:.72rem;color:#666;margin-top:8px;",
                                      sprintf("A copy is also saved to: %s. Open in browser and use Print > Save as PDF if needed.",
                                              file.path(APP_DIR, "reports"))),
                                hr(),
                                strong("Question bank export"),
                                helpText("Exports the table currently filtered in tab 1 (scope + filters applied)."),
                                downloadButton("download_csv",  "Download filtered data (CSV)",   class = "btn-outline-secondary w-100 mb-2"),
                                downloadButton("download_xlsx", "Download filtered data (Excel)", class = "btn-outline-secondary w-100")),
              h4("Preview"), uiOutput("preview"))))

# SERVER
server <- function(input, output, session) {
  
  bank <- reactive({
    input$reload
    tryCatch(read_bank(EXCEL_PATH),
             error = function(e) { showNotification(conditionMessage(e), type = "error", duration = NULL); NULL })
  })
  
  # Filters the bank by the SPA scope selected in tab 1.
  bank_scope <- reactive({
    req(bank())
    d <- bank(); scope <- input$spa_scope %||% "general"
    if (scope == "spa1")
      d <- filter(d, toupper(trimws(spa1)) %in% c("CORE", "ROLE"))
    if (scope == "spa2")
      d <- filter(d, toupper(trimws(spa2)) %in% c("CORE", "ROLE"))
    d
  })
  
  sections <- reactive({ req(bank_scope()); sort(unique(bank_scope()$section)) })
  
  # -------- Tab 1: filters and table --------
  output$f_diff_ui <- renderUI(
    selectizeInput("f_diff", "Difficulty", DIFF_ORDER, multiple = TRUE,
                   options = list(placeholder = "All")))
  output$f_sec_ui <- renderUI(
    selectizeInput("f_sec", "Section", sections(), multiple = TRUE,
                   options = list(placeholder = "All")))
  
  filtered <- reactive({ req(bank_scope()); d <- bank_scope()
  if (length(input$f_diff)) d <- filter(d, dif_norm %in% input$f_diff)
  if (length(input$f_sec))  d <- filter(d, section  %in% input$f_sec)
  d })
  
  output$bank_summary <- renderText(sprintf("%d of %d questions in scope | %d sections",
                                            nrow(filtered()), nrow(bank_scope()), length(unique(filtered()$section))))
  
  output$bank_table <- renderDT({
    d <- select(filtered(), -dif_norm)
    datatable(d, rownames = FALSE, filter = "top", extensions = "FixedHeader",
              selection = list(mode = "multiple", target = "row"),
              options = list(pageLength = 15, scrollX = TRUE, fixedHeader = TRUE)) |>
      formatStyle("difficulty", target = "row",
                  backgroundColor = styleEqual(names(DIFF_BG), unname(DIFF_BG)))
  })
  
  # Tab 1: extra (manually picked) questions
  extra_ids <- reactiveVal(character(0))
  
  observeEvent(input$add_extra, {
    sel <- input$bank_table_rows_selected
    if (!length(sel)) { showNotification("Select at least one row in the table first.", type = "warning"); return() }
    chosen <- filtered()$question_id[sel]
    extra_ids(union(extra_ids(), chosen))
    showNotification(sprintf("%d question(s) added to extras.", length(chosen)), type = "message")
  })
  
  observeEvent(input$clear_extra, { extra_ids(character(0)) })
  
  output$extra_summary <- renderUI({
    ids <- extra_ids()
    if (!length(ids)) return(div(class = "text-muted", "No extra questions added yet."))
    d <- filter(bank(), question_id %in% ids)
    tags$ul(style = "padding-left:16px;margin-bottom:0;",
            lapply(seq_len(nrow(d)), function(i)
              tags$li(sprintf("[%s] %s - %s", d$question_id[i], d$dif_norm[i],
                              substr(d$question[i], 1, 60)))))
  })
  
  # -------- Tab 2: block allocation --------
  output$total_info <- renderUI({
    n <- input$n_blocks %||% 0
    div(class = "alert alert-secondary py-2 my-2",
        sprintf("%d block(s) x 3 difficulty levels = %d questions from the proportional draw", n, 3 * n))
  })
  
  output$qty_inputs <- renderUI({
    req(sections())
    pool <- filter(bank_scope(), !question_id %in% extra_ids(), !is.na(dif_norm))
    stats <- pool |>
      count(section, dif_norm) |>
      tidyr::pivot_wider(names_from = dif_norm, values_from = n, values_fill = 0)
    for (d in DIFF_ORDER) if (!d %in% names(stats)) stats[[d]] <- 0
    
    lapply(sections(), function(s) {
      row      <- stats[stats$section == s, , drop = FALSE]
      capacity <- if (nrow(row)) min(row$Easy, row$Moderate, row$Advanced) else 0
      div(class = "qty-row",
          tags$label(HTML(sprintf("%s<br><span style='font-size:.72rem;color:#666;'>E:%d M:%d A:%d - max %d block(s)</span>",
                                  s, row$Easy %||% 0, row$Moderate %||% 0, row$Advanced %||% 0, capacity))),
          div(style = "width:85px;",
              numericInput(paste0("q_", slug(s)), NULL, value = 0, min = 0, max = MAX_BLOCKS, step = 1)))
    })
  })
  
  quantities <- reactive({ req(sections())
    v <- vapply(sections(), function(s) {
      x <- input[[paste0("q_", slug(s))]]
      if (is.null(x) || is.na(x)) 0L else as.integer(x) }, integer(1))
    names(v) <- sections(); v })
  
  observeEvent(input$spread, {
    s <- sections(); n <- input$n_blocks %||% 0
    vals <- rep(n %/% length(s), length(s))
    extra <- n %% length(s)
    if (extra > 0) vals[seq_len(extra)] <- vals[seq_len(extra)] + 1
    for (i in seq_along(s)) updateNumericInput(session, paste0("q_", slug(s[i])), value = vals[i])
  })
  observeEvent(input$clear, {
    for (s in sections()) updateNumericInput(session, paste0("q_", slug(s)), value = 0) })
  
  output$balance <- renderUI({
    allocated <- sum(quantities()); target <- input$n_blocks %||% 0; diff <- target - allocated
    color <- if (diff == 0) "#28A745" else "#DC3545"
    div(style = sprintf("font-weight:700;color:%s;margin:8px 0;", color),
        sprintf("Allocated: %d / %d block(s)%s", allocated, target,
                if (diff > 0) sprintf(" - %d missing", diff)
                else if (diff < 0) sprintf(" - %d over", -diff) else " OK"))
  })
  
  result   <- reactiveVal(NULL)
  warnings <- reactiveVal(character(0))
  
  observeEvent(input$draw, {
    req(bank_scope())
    q <- quantities(); n <- min(as.integer(input$n_blocks), MAX_BLOCKS)
    ex_ids <- extra_ids()
    
    if (sum(q) == 0 && length(ex_ids) == 0) {
      showNotification("Allocate at least one block or add extra questions in tab 1.", type = "error"); return()
    }
    if (sum(q) > 0 && sum(q) != n) {
      showNotification(sprintf("Section allocation (%d) must match the number of blocks (%d).", sum(q), n),
                       type = "error"); return()
    }
    
    set.seed(input$seed); msgs <- character(0)
    pool_base <- filter(bank_scope(), !question_id %in% ex_ids)
    
    drawn <- if (sum(q) > 0) {
      purrr::map_dfr(names(q)[q > 0], function(s) {
        res <- draw_from_section(filter(pool_base, section == s), q[[s]])
        if (length(res$msgs)) msgs <<- c(msgs, sprintf("Section '%s': %s", s, paste(res$msgs, collapse = "; ")))
        res$data
      })
    } else pool_base[0, ]
    
    if (nrow(drawn))
      drawn <- drawn |>
      mutate(dif_ord = factor(dif_norm, levels = DIFF_ORDER)) |>
      arrange(section, block, dif_ord) |>
      select(-dif_ord)
    
    extras_df <- filter(bank(), question_id %in% ex_ids)
    missing   <- setdiff(ex_ids, extras_df$question_id)
    if (length(missing))
      msgs <- c(msgs, sprintf("Extra question ID(s) not found and skipped: %s", paste(missing, collapse = ", ")))
    if (nrow(extras_df))
      extras_df <- extras_df |> mutate(section = "Extra Questions", block = row_number())
    
    combined <- bind_rows(drawn, extras_df)
    if (!nrow(combined)) { showNotification("No questions could be drawn.", type = "error"); return() }
    
    warnings(msgs); result(combined)
  })
  
  output$warnings <- renderUI({
    m <- warnings(); if (!length(m)) return(NULL)
    div(class = "alert alert-warning", tags$ul(lapply(m, tags$li))) })
  
  output$draw_summary <- renderUI({
    df <- result(); req(df)
    main  <- filter(df, section != "Extra Questions")
    extra <- filter(df, section == "Extra Questions")
    tab   <- if (nrow(main)) as.data.frame.matrix(table(main$section, factor(main$dif_norm, levels = DIFF_ORDER))) else NULL
    div(class = "alert alert-info",
        strong(sprintf("%d question(s) total (%d from proportional draw, %d extra)",
                       nrow(df), nrow(main), nrow(extra))), br(),
        if (!is.null(tab))
          HTML(paste(sprintf("<b>%s</b>: Easy=%d, Moderate=%d, Advanced=%d",
                             rownames(tab), tab$Easy, tab$Moderate, tab$Advanced), collapse = "<br>")))
  })
  
  output$result  <- renderUI(render_selection(result()))
  output$preview <- renderUI(render_selection(result()))
  
  # Tab 3: HTML report generation
  output$download_pdf <- downloadHandler(
    filename = function() sprintf("interview_script_%s.html", format(Sys.time(), "%Y%m%d_%H%M")),
    content = function(file) {
      df <- result()
      validate(need(!is.null(df) && nrow(df) > 0, "Draw the questions in tab 2 before exporting."))
      
      doc <- build_report_html(df, input$title, input$candidate, input$inc_resp, input$inc_meta)
      htmltools::save_html(doc, file)
      
      if (SAVE_LOCAL_COPY) {
        out_dir <- file.path(APP_DIR, "reports")
        dir.create(out_dir, showWarnings = FALSE, recursive = TRUE)
        file.copy(file,
                  file.path(out_dir, sprintf("interview_script_%s.html", format(Sys.time(), "%Y%m%d_%H%M%S"))),
                  overwrite = TRUE)
      }
    })
  # Tab 3: question bank export (CSV / Excel)
  output$download_csv <- downloadHandler(
    filename = function() sprintf("question_bank_%s.csv", format(Sys.time(), "%Y%m%d_%H%M")),
    content = function(file) {
      d <- select(filtered(), -dif_norm)
      write.csv(d, file, row.names = FALSE, fileEncoding = "UTF-8")
    })
  
  output$download_xlsx <- downloadHandler(
    filename = function() sprintf("question_bank_%s.xlsx", format(Sys.time(), "%Y%m%d_%H%M")),
    content = function(file) {
      d <- select(filtered(), -dif_norm)
      writexl::write_xlsx(d, file)
    })
}

shinyApp(ui, server)