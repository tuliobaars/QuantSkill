"""README screenshots from the real standalone HTML build.

    python3 dev/screens.py            # writes man/figures/<name>.jpeg and docs/screenshots/<name> Large.jpeg

Plays a seeded assessment (six areas, quick) in Chromium and captures the landing page (light and dark), a question,
a multi-step scenario, the scenario feedback, the results page, the PDF report (cover and a category page) and the
Team page with the demo results in examples/demo-results/. The Shiny-only figures (resume code, continue on another
device, offline banner) are not affected by the bank or the scoring and are kept; team_server.jpeg is written by
dev/simulate/team_reports.py.
"""
from __future__ import annotations

import glob
import random
import shutil
import subprocess
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = (ROOT / "inst" / "html" / "quantskill.html").as_uri()
FIG = ROOT / "man" / "figures"
DOCS = ROOT / "docs" / "screenshots"
TMP = Path(tempfile.mkdtemp(prefix="qs-screens-"))
AREAS = ("R Prog", "SAS", "Git", "CDISC", "Clinical Trials", "Async")
STILL = ".qs-reveal{opacity:1!important;transform:none!important} canvas.qs-confetti{display:none!important}"


def jpeg(src, fig=True, docs=True, name=None):
    """README figures are JPEG (smaller files): man/figures/<name>.jpeg at full size,
    docs/screenshots/<name> Large.jpeg at most 1280 px wide"""
    from PIL import Image
    name = name or Path(src).stem
    im = Image.open(src).convert("RGB")
    if fig: im.save(FIG / f"{name}.jpeg", "JPEG", quality=82, optimize=True)
    if docs:
        if im.width > 1280: im = im.resize((1280, round(im.height * 1280 / im.width)), Image.LANCZOS)
        im.save(DOCS / f"{name} Large.jpeg", "JPEG", quality=80, optimize=True)


def save(pg, name, docs=True, fig=True, **kw):
    path = TMP / f"{name}.png"
    pg.screenshot(path=str(path), **kw)
    jpeg(path, fig=fig, docs=docs)
    print("  ", name)


def page(p, theme="light"):
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, color_scheme=theme, accept_downloads=True)
    pg = ctx.new_page()
    pg.add_init_script("Math.random = (function(){let a=20260311;return function(){a|=0;a=a+0x6D2B79F5|0;"
                       "let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};})();")
    pg.add_init_script("document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style');"
                       " st.textContent = 'canvas.qs-confetti{display:none!important}'; document.head.appendChild(st); });")
    pg.goto(URL)
    pg.wait_for_timeout(2500)
    pg.add_style_tag(content="html{scroll-behavior:auto!important}")   # programmatic scrolls land at once
    return b, pg


def landing(p):
    for theme, name in (("light", "landing"), ("dark", "landing_dark")):
        b, pg = page(p, theme)
        save(pg, name)
        b.close()


def assessment(p):
    random.seed(7)
    b, pg = page(p)
    pg.goto(URL + "#/assess"); pg.wait_for_timeout(1000)
    pg.add_style_tag(content="html{scroll-behavior:auto!important}")
    pg.fill('input[placeholder="Your name"]', "Alex Morgan")
    pg.fill('input[placeholder="Team (optional)"]', "Clinical Programming")
    for el in pg.query_selector_all(".qs-pick"):
        want = any(a.lower() in el.inner_text().lower() for a in AREAS)
        if (el.get_attribute("aria-pressed") == "true") != want:
            el.click()
    pg.click('.qs-seg.is-lg button[data-v="quick"]')
    pg.click(".qs-setup-foot .qs-btn"); pg.wait_for_timeout(900)
    for i, c in enumerate(pg.query_selector_all(".qs-rate-card")):
        c.query_selector_all(".qs-rate-seg button")[[7, 6, 8, 5, 6, 7][i % 6]].click()
    # For the figure, the Git scenario is the "14 commits behind devel" one (the engine would pick any of three).
    pg.evaluate("""() => { const E = QuantSkill.engine, sel = E.selectNext;
        E.selectNext = function (pool, ans, rng, opts) {
          const want = pool.find(it => it.id === 'GIT-SC-001') && !ans.some(r => r.itemId === 'GIT-SC-001');
          if (want && opts && opts.prefer && opts.prefer(pool.find(it => it.id === 'GIT-SC-001'))) return pool.find(it => it.id === 'GIT-SC-001');
          return sel.apply(this, arguments); }; }""")
    pg.click("text=Lock in & start"); pg.wait_for_timeout(900)
    got_q = got_s = got_f = False
    n = 0
    while n < 200:
        if pg.query_selector(".qs-inter.is-in"):
            pg.wait_for_timeout(1300); pg.click(".qs-inter .qs-btn"); pg.wait_for_timeout(500); continue
        if pg.evaluate("location.hash") == "#/results" or pg.query_selector(".qs-crunch"):
            break
        if not pg.query_selector(".qs-qcard"):
            pg.wait_for_timeout(250); continue
        it = pg.evaluate("""() => { const s = JSON.parse(localStorage.getItem('quantskill.session'));
            const it = QuantSkill.app.state.bank.byId[s.current.itemId];
            return {id: it.id, cat: it.cat, type: it.type, answer: it.answer, scores: it.scores, n: it.options.length,
                    lang: it.lang, steps: it.steps ? it.steps.map(st => st.options.length) : null,
                    done: (s.current.stepChoices || []).length}; }""")
        know = random.random() < 0.72
        if it["type"] == "scenario":
            want_shot = not got_s and it["cat"] == "git"
            for k in range(it["done"], len(it["steps"])):
                best = it["answer"][k]["best"]
                oi = best if (want_shot or random.random() < 0.75) else random.choice([i for i in range(it["steps"][k]) if i != best])
                if want_shot and k == 2:
                    pg.wait_for_timeout(1400); save(pg, "scenario"); got_s = True
                pg.click(f'.qs-scn-step .qs-option[data-oi="{oi}"]')
                if k < len(it["steps"]) - 1:
                    pg.click(".qs-step-next"); pg.wait_for_timeout(500)
            pg.click(".qs-stake.is-high"); pg.wait_for_timeout(400)
            if want_shot and not got_f:
                pg.wait_for_timeout(1400); save(pg, "feedback", fig=False); got_f = True
            pg.click(".qs-feedback .qs-btn"); pg.wait_for_timeout(250); n += 1
            continue
        if not got_q and it["cat"] == "sas" and it["lang"] in ("log", "sas"):
            pg.wait_for_timeout(1200); save(pg, "question"); got_q = True
        if it["type"] == "order":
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
        pg.click(".qs-stake.is-" + random.choice(["mid", "high", "mid"])); pg.wait_for_timeout(250)
        pg.click(".qs-feedback .qs-btn"); pg.wait_for_timeout(200); n += 1
    pg.wait_for_function("location.hash === '#/results' && document.querySelector('.qs-results')", timeout=20000)
    pg.wait_for_timeout(7000)
    pg.add_style_tag(content=STILL)
    pg.evaluate("window.scrollTo(0, 0)"); pg.wait_for_timeout(1500)
    save(pg, "results")
    areas = pg.query_selector(".qs-ps-card") or pg.query_selector(".qs-cat-grid")
    if areas:
        y = pg.evaluate("(e) => e.getBoundingClientRect().top + window.scrollY", areas)
        pg.evaluate(f"window.scrollTo(0, {y} - 90)"); pg.wait_for_timeout(1500)
        save(pg, "results_areas", fig=False)
    with pg.expect_download() as dl:
        pg.click("text=Download PDF report")
    pdf = TMP / "report.pdf"; dl.value.save_as(str(pdf))
    subprocess.run(["pdftoppm", "-r", "80", "-png", "-f", "1", "-l", "3", str(pdf), str(TMP / "pdf")], check=True)
    pages = sorted(TMP.glob("pdf-*.png"))
    for src, name in ((pages[0], "pdf_cover"), (pages[-1], "pdf_category")):
        jpeg(src, name=name); print("  ", name)
    print(f"   answered {n}; question {got_q}, scenario {got_s}")
    b.close()


def team(p):
    b, pg = page(p)
    pg.click('.qs-nav-link[data-path="team"]'); pg.wait_for_timeout(900)
    files = sorted(glob.glob(str(ROOT / "examples" / "demo-results" / "*.json")))
    pg.set_input_files(".qs-drop input[type=file]", files); pg.wait_for_timeout(2500)
    pg.evaluate("window.scrollTo(0, 560)"); pg.wait_for_timeout(2500)
    save(pg, "team")
    b.close()


if __name__ == "__main__":
    FIG.mkdir(parents=True, exist_ok=True); DOCS.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        landing(p); assessment(p); team(p)
    shutil.rmtree(TMP, ignore_errors=True)
