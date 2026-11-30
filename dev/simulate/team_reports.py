"""Team PDFs for the simulated cohort, produced like an admin would: Team page -> Load from server
(admin code) -> filter by team -> Team PDF. Writes examples/simulated-cohort/team-reports/*.pdf"""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import cohort
from playwright.sync_api import sync_playwright

OUT = cohort.OUT / "team-reports"
OUT.mkdir(parents=True, exist_ok=True)
bank = cohort.load_bank()
srv = cohort.MockServer(bank, (cohort.SIM / "_init.json").read_text(encoding="utf-8"), [])
(cohort.SIM / "_cohort_page.html").write_text(cohort.PAGE.format(www=cohort.WWW.as_uri()), encoding="utf-8")
with sync_playwright() as pw:
    b = pw.chromium.launch()
    pg = b.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True).new_page()
    pg.expose_function("qsServer", lambda raw: srv.handle("admin", raw))
    pg.goto((cohort.SIM / "_cohort_page.html").as_uri()); pg.wait_for_selector(".qs-hero")
    pg.click('.qs-nav-link[data-path="team"]'); pg.wait_for_selector(".qs-server-load")
    pg.fill('.qs-server-load input[type="password"]', "demo-admin")
    pg.click('.qs-server-load .qs-btn.is-primary'); pg.wait_for_selector(".qs-kpi", timeout=30000)
    pg.wait_for_timeout(1500)
    pg.screenshot(path=str(cohort.ROOT / "man" / "figures" / "team_server.jpeg"), type="jpeg", quality=82)   # README figures are JPEG
    teams = [o for o in pg.eval_on_selector_all(".qs-team-toolbar select option", "els => els.map(e => e.value)") if o]
    for team in [""] + teams:
        pg.select_option(".qs-team-toolbar select", team); pg.wait_for_timeout(700)
        with pg.expect_download() as dl:
            pg.click(".qs-team-toolbar >> text=Team PDF")
        name = "All_teams" if not team else cohort.slug(team)
        dl.value.save_as(OUT / f"{name}.pdf")
        print("  team report", name)
    b.close()
