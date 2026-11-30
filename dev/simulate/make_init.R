source("dev/simulate/r_env.R")
cfg <- qs_config(bank_dir = "inst/extdata", results_dir = tempfile(), admin_code = "demo-admin", secure = TRUE)
writeBin(charToRaw(enc2utf8(qs_to_json(qs_handle('{"kind":"hello"}', qs_new_state(), cfg)))), "dev/simulate/_init.json")
cat("init written, bank", cfg$version, "\n")
