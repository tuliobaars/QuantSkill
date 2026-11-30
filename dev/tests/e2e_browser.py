"""End-to-end browser tests (Playwright + Chromium) for the standalone HTML build.

    python3 dev/tests/e2e_browser.py            # all scenarios
    python3 dev/tests/e2e_browser.py --shots    # also save screenshots to dev/tests/_shots/

Scenarios: landing page, full assessment (simulated skill) + PDF/JSON export,
interview mode + script/results PDFs, team dashboard with demo results,
dark mode + mobile smoke tests. Fails on any console error.
"""
from __future__ import annotations

import glob
import json
import random
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
URL = (ROOT / "inst" / "html" / "quantskill.html").as_uri()
SHOTS = "--shots" in sys.argv
OUT = ROOT / "dev" / "tests" / "_shots"
OUT.mkdir(exist_ok=True)
results: list[tuple[str, bool, str]] = []


def check(name: str, cond: bool, detail: str = "") -> None:
    results.append((name, bool(cond), detail))
    print(("  ok   " if cond else "  FAIL ") + name + (f"  ({detail})" if detail else ""))


def pdf_pages(path: Path) -> int:
    from pypdf import PdfReader
    return len(PdfReader(str(path)).pages)


def new_page(p, theme="light", w=1440, h=900):
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": w, "height": h}, color_scheme=theme, accept_downloads=True)
    pg = ctx.new_page()
    errs: list[str] = []
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL)
    pg.wait_for_timeout(900)
    pg.add_style_tag(content="html{scroll-behavior:auto!important}")
    return b, pg, errs


def shot(pg, name):
    if SHOTS:
        pg.screenshot(path=str(OUT / f"{name}.png"))


def landing(p):
    b, pg, errs = new_page(p)
    check("landing: hero rendered", pg.inner_text(".qs-display").startswith("Skills"))
    n_cats = pg.evaluate("QuantSkill.app.state.bank.categories.length")
    check(f"landing: {n_cats} bento cards", len(pg.query_selector_all(".qs-bento-card")) == n_cats)
    n_groups = pg.evaluate("QuantSkill.app.state.bank.groups().length")
    check(f"landing: {n_groups} area groups", len(pg.query_selector_all(".qs-bento-group")) == (n_groups if n_groups > 1 else 0))
    h = pg.evaluate("document.documentElement.scrollHeight")
    for y in range(0, h, 700):
        pg.evaluate(f"window.scrollTo(0,{y})"); pg.wait_for_timeout(120)
    shot(pg, "landing")
    check("landing: no console errors", not errs, "; ".join(errs[:3]))
    b.close()


def assessment(p, skill=0.75, cats=("R Prog", "SAS", "CDISC", "PK/PD", "Async"), length="quick"):
    b, pg, errs = new_page(p)
    random.seed(11)
    pg.click("text=Start assessment >> nth=0"); pg.wait_for_timeout(700)
    if pg.query_selector(".qs-pick-presets"):
        pg.click('.qs-preset:has-text("Clinical & Regulatory")'); pg.wait_for_timeout(200)
        on = [e.inner_text().split("\n")[0] for e in pg.query_selector_all('.qs-pick[aria-pressed="true"]')]
        check("setup: group quick-select", len(on) == 5 and "CDISC Standards" in on and "R Programming" not in on, ", ".join(on))
        pg.click('.qs-preset:has-text("Clear")'); pg.wait_for_timeout(200)
        check("setup: clear selection", not pg.query_selector_all('.qs-pick[aria-pressed="true"]'))
    pg.fill('input[placeholder="Your name"]', "Test Person")
    for el in pg.query_selector_all(".qs-pick"):
        want = any(c.lower() in el.inner_text().lower() for c in cats)
        if (el.get_attribute("aria-pressed") == "true") != want:
            el.click()
    pg.click(f'.qs-seg.is-lg button[data-v="{length}"]')
    pg.click(".qs-setup-foot .qs-btn"); pg.wait_for_timeout(800)
    for i, c in enumerate(pg.query_selector_all(".qs-rate-card")):
        c.query_selector_all(".qs-rate-seg button")[[7, 5, 8][i % 3]].click()
    check("calibrate: one self-rating card per chosen area", len(pg.query_selector_all(".qs-rate-card")) == len(cats))
    check("calibrate: 0-10 self-rating scale", len(pg.query_selector_all(".qs-rate-card")[0].query_selector_all(".qs-rate-seg button")) == 11)
    pg.click("text=Lock in & start"); pg.wait_for_timeout(900)
    n = 0; n_scn = 0
    while n < 100:
        if pg.query_selector(".qs-inter.is-in"):
            pg.wait_for_timeout(1400); shot(pg, "interstitial")
            pg.click(".qs-inter .qs-btn"); pg.wait_for_timeout(600); continue
        if pg.evaluate("location.hash") == "#/results" or pg.query_selector(".qs-crunch"):
            break
        if not pg.query_selector(".qs-qcard"):
            pg.wait_for_timeout(250); continue
        it = pg.evaluate("""() => { const s = JSON.parse(localStorage.getItem('quantskill.session'));
            const it = QuantSkill.app.state.bank.byId[s.current.itemId];
            return {type: it.type, answer: it.answer, scores: it.scores, n: it.options.length,
                    steps: it.steps ? it.steps.map(st => st.options.length) : null,
                    done: (s.current.stepChoices || []).length}; }""")
        know = random.random() < skill
        if it["type"] == "scenario":
            # one locked decision per step; the confidence stake comes with the last step
            n_steps = len(it["steps"])
            for k in range(it["done"], n_steps):
                best = it["answer"][k]["best"]
                oi = best if (k == 0 or random.random() < skill) else random.choice([i for i in range(it["steps"][k]) if i != best])
                pg.wait_for_selector(f'.qs-scn-step .qs-option[data-oi="{oi}"]')
                pg.click(f'.qs-scn-step .qs-option[data-oi="{oi}"]')
                if k < n_steps - 1:
                    if n_scn == 0 and k == 1: shot(pg, "scenario")
                    pg.click(".qs-step-next"); pg.wait_for_timeout(300)
            n_scn += 1
        elif it["type"] == "order":
            if know:
                for target, oi in enumerate(it["answer"]):
                    cur = [int(x.get_attribute("data-oi")) for x in pg.query_selector_all(".qs-order-item")]
                    k = cur.index(oi)
                    while k > target:
                        pg.query_selector_all(".qs-order-item")[k].query_selector('button[aria-label="Move up"]').click(); k -= 1
        elif it["type"] == "multi":
            for oi in (it["answer"] if know else random.sample(range(it["n"]), 2)):
                pg.click(f'.qs-option[data-oi="{oi}"]')
        else:
            best = it["scores"].index(max(it["scores"])) if it["scores"] else it["answer"][0]
            oi = best if know else random.choice([i for i in range(it["n"]) if i != best])
            pg.click(f'.qs-option[data-oi="{oi}"]')
        if n == 1: shot(pg, "question")
        pg.click(".qs-stake.is-" + random.choice(["low", "mid", "high"])); pg.wait_for_timeout(350)
        if n == 1: shot(pg, "feedback")
        pg.click(".qs-feedback .qs-btn"); pg.wait_for_timeout(300)
        n += 1
    pg.wait_for_function("location.hash === '#/results' && document.querySelector('.qs-results')", timeout=15000)
    pg.wait_for_timeout(2000); shot(pg, "results")
    expected = len(cats) * {"quick": 5, "standard": 8, "deep": 12}[length]
    check("assessment: all questions answered", n == expected, f"{n}/{expected}")
    check("assessment: multi-step scenarios asked", n_scn >= len(cats) - 1, f"{n_scn} scenarios")
    s = pg.evaluate("QuantSkill.app.state.lastResult.summary")
    check("assessment: summary per category", len(s["categories"]) == len(cats))
    check("assessment: 0-10 scores", s.get("scale") == "0-10" and all(0 <= c["score"] <= 10 and c["ciLow"] <= c["score"] <= c["ciHigh"] for c in s["categories"]),
          ", ".join(f'{c["id"]} {c["score"]}' for c in s["categories"]))
    check("assessment: self-ratings on the 0-10 scale", sorted({c["selfRating"] for c in s["categories"]}) == [5, 7, 8])
    ps = s.get("problemSolving") or {}
    check("assessment: problem-solving score", ps.get("n", 0) >= len(cats) and 0 <= ps.get("score", -1) <= 10, f'n={ps.get("n")} score={ps.get("score")}')
    check("results: problem-solving card", pg.query_selector(".qs-ps-card") is not None)
    with pg.expect_download() as dl:
        pg.click("text=Download PDF report")
    pdf = OUT / "assessment.pdf"; dl.value.save_as(pdf)
    pages = pdf_pages(pdf)
    check("assessment: PDF report (cover + 1 section per category + method)", pages >= len(cats) + 2, f"{pages} pages")
    with pg.expect_download() as dl2:
        pg.click("text=Export results")
    res = OUT / "result.json"; dl2.value.save_as(res)
    data = json.loads(res.read_text())
    check("assessment: exported result JSON", data["schema"] == "quantskill/result@2" and len(data["session"]["responses"]) == n)
    check("assessment: no console errors", not errs, "; ".join(errs[:3]))
    b.close()
    return data


def interview(p):
    b, pg, errs = new_page(p)
    pg.click("text=Run an interview"); pg.wait_for_timeout(800)
    pg.fill('input[placeholder="Candidate or session name"]', "Jordan Candidate")
    for label in ("R Programming", "SAS Programming", "Async Collaboration"):   # areas with complete E+M+A blocks
        cat = [c for c in pg.query_selector_all(".qs-alloc-cat") if label in c.inner_text()][0]
        cat.query_selector("text=+1 spread").click(); pg.wait_for_timeout(150)
    pg.fill('input[type="search"]', "renv"); pg.wait_for_timeout(400)
    pg.query_selector_all(".qs-browse-item")[0].click()
    pg.click("text=Draw questions"); pg.wait_for_timeout(1200)
    plan = pg.evaluate("JSON.parse(localStorage.getItem('quantskill.ivDraft')).plan.length")
    check("interview: plan drawn (3 blocks + 1 extra)", plan == 10, f"{plan} questions")
    with pg.expect_download() as dl:
        pg.click("text=Script PDF")
    sp = OUT / "script.pdf"; dl.value.save_as(sp)
    check("interview: script PDF", pdf_pages(sp) >= 1)
    pg.click("text=Start interview"); pg.wait_for_timeout(1500); shot(pg, "interview_run")
    for i in range(plan):
        # wait until the app shows question i (it advances 260 ms after a grade), then grade it
        pg.wait_for_function(f"JSON.parse(localStorage.getItem('quantskill.interview')).idx === {i}", timeout=5000)
        pg.keyboard.press("543210s"[i % 7])          # 0-5 rubric; s = skip
        pg.wait_for_function(f"Object.keys(JSON.parse(localStorage.getItem('quantskill.interview')).grades).length >= {i + 1}", timeout=5000)
        pg.wait_for_timeout(420)
    pg.click("text=Finish interview"); pg.wait_for_timeout(1800); shot(pg, "interview_results")
    graded = pg.evaluate("Object.keys(JSON.parse(localStorage.getItem('quantskill.interview')).grades).length")
    check("interview: all questions graded", graded == plan)
    t = pg.evaluate("""() => { const iv = JSON.parse(localStorage.getItem('quantskill.interview'));
        const b = QuantSkill.app.state.bank; return QuantSkill.engine.summarizeInterview(iv, b.byId, b.cat); }""")
    ratings = [int("543210"[i % 7]) for i in range(plan) if i % 7 != 6]
    want = round(2 * sum(ratings) / len(ratings), 1)
    check("interview: 0-5 ratings give a 0-10 score", t["rated"] == len(ratings) and abs(t["score"] - want) < 0.051, f'{t["score"]} vs {want}')
    with pg.expect_download() as dl:
        pg.click("text=Download PDF")
    ip = OUT / "interview.pdf"; dl.value.save_as(ip)
    check("interview: results PDF", pdf_pages(ip) >= 1)
    check("interview: no console errors", not errs, "; ".join(errs[:3]))
    b.close()


def team(p):
    b, pg, errs = new_page(p)
    pg.click('.qs-nav-link[data-path="team"]'); pg.wait_for_timeout(900)
    files = sorted(glob.glob(str(ROOT / "examples" / "demo-results" / "*.json")))
    pg.set_input_files(".qs-drop input[type=file]", files); pg.wait_for_timeout(1500)
    check("team: people loaded", pg.inner_text(".qs-kpi strong") == str(len(files)))
    check("team: scatter dots", len(pg.query_selector_all(".qs-scatter-dot")) > len(files))
    pg.evaluate("window.scrollTo(0, 560)"); pg.wait_for_timeout(900); shot(pg, "team")
    with pg.expect_download() as dl:
        pg.click("text=Team PDF")
    tp = OUT / "team.pdf"; dl.value.save_as(tp)
    check("team: PDF (overview + 1 page per category)", pdf_pages(tp) >= 7)
    check("team: no console errors", not errs, "; ".join(errs[:3]))
    b.close()


def dark_and_mobile(p, result):
    b, pg, errs = new_page(p, theme="dark")
    check("dark: theme applied", pg.get_attribute("#quantskill", "data-theme") == "dark")
    pg.evaluate("r => localStorage.setItem('quantskill.history', JSON.stringify([r]))", result)
    pg.goto(URL + "#/results"); pg.wait_for_timeout(1500); shot(pg, "results_dark")
    check("dark: no console errors", not errs, "; ".join(errs[:3]))
    b.close()
    b, pg, errs = new_page(p, w=390, h=844)
    overflow = pg.evaluate("document.documentElement.scrollWidth - window.innerWidth")
    check("mobile: no horizontal overflow", overflow <= 1, f"{overflow}px")
    pg.click(".qs-menu-btn"); pg.wait_for_timeout(400)
    pg.click('.qs-menu-sheet .qs-nav-link[data-path="method"]'); pg.wait_for_timeout(1200)
    check("mobile: menu navigation", pg.evaluate("location.hash") == "#/method")
    shot(pg, "mobile_method")
    check("mobile: no console errors", not errs, "; ".join(errs[:3]))
    b.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        print("Landing"); landing(p)
        print("Assessment"); res = assessment(p)
        print("Interview"); interview(p)
        print("Team"); team(p)
        print("Dark mode & mobile"); dark_and_mobile(p, res)
    bad = [r for r in results if not r[1]]
    print(f"\n{len(results) - len(bad)}/{len(results)} checks passed")
    sys.exit(1 if bad else 0)
