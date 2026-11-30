"""Record the app footage used by the promo videos (deterministic 60 fps frames).

    python3 dev/video/shots.py [shot ...]      # default: all shots

Frames go to $QS_VIDEO_BUILD/shots/<shot>/f00000.jpg (2880x1620, DPR 2).
Each group of shots runs in its own browser; groups run in parallel.
"""
import glob, json, os, random, subprocess, sys, time
from concurrent.futures import ProcessPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from recorder import Recorder, Cursor, DT, ROOT  # noqa: E402

BUILD = os.environ.get("QS_VIDEO_BUILD", "/tmp/qsvideo")
SHOTS = os.path.join(BUILD, "shots")
HTML = "file://" + os.path.join(ROOT, "inst", "html", "quantskill.html")
SCALE = 2


def out(name): return os.path.join(SHOTS, name)


# ------------------------------------------------------------------ helpers
def has_question(r):
    return r.js("!!(JSON.parse(localStorage.getItem('quantskill.session') || 'null') || {}).current")


def item_info(r):
    wait_for(r, "(() => { const s = JSON.parse(localStorage.getItem('quantskill.session') || 'null'); return !!(s && s.current) || !!document.querySelector('.qs-inter.is-in'); })()")
    if r.js("!(JSON.parse(localStorage.getItem('quantskill.session') || 'null') || {}).current"):
        raise RuntimeError("no question on screen (an area was finished earlier than the shot script expects)")
    return r.js("""() => { const s = JSON.parse(localStorage.getItem('quantskill.session')); const it = QuantSkill.app.state.bank.byId[s.current.itemId];
        return {id: it.id, type: it.type, answer: it.answer, scores: it.scores, n: it.options.length, cat: it.category_id || it.cat,
                steps: it.steps ? it.steps.map(st => st.options.length) : null}; }""")


def best_option(it):
    if it["type"] in ("single", "sjt"):
        return it["scores"].index(max(it["scores"])) if it["scores"] else it["answer"][0]
    return None


def answer_offcam(r, it, correct=True, stake="mid"):
    """answer the current question instantly (not recorded)"""
    if it["type"] == "scenario":
        for k, key in enumerate(it["answer"]):
            n = it["steps"][k]
            r.page.click(f'.qs-scn-step .qs-option[data-oi="{key["best"] if correct or k == 0 else (key["best"] + 1) % n}"]'); r.idle(120)
            if k < len(it["answer"]) - 1:
                r.page.click(".qs-step-next"); r.idle(400)
        r.page.click(".qs-stake.is-" + stake); r.idle(500)
        r.page.click(".qs-feedback .qs-btn"); r.idle(500)
        return
    if it["type"] == "multi":
        for oi in (it["answer"] if correct else [x for x in range(it["n"]) if x not in it["answer"]][:1]):
            r.page.click(f'.qs-option[data-oi="{oi}"]')
    elif it["type"] == "order":
        if correct:
            for target, oi in enumerate(it["answer"]):
                cur = [int(x.get_attribute("data-oi")) for x in r.page.query_selector_all(".qs-order-item")]
                k = cur.index(oi)
                while k > target:
                    r.page.query_selector_all(".qs-order-item")[k].query_selector('button[aria-label="Move up"]').click(); k -= 1
    else:
        b = best_option(it)
        r.page.click(f'.qs-option[data-oi="{b if correct else (b + 1) % it["n"]}"]')
    r.idle(150)
    r.page.click(".qs-stake.is-" + stake); r.idle(500)
    r.page.click(".qs-feedback .qs-btn"); r.idle(500)


def wait_for(r, cond_js, max_ms=8000):
    t = 0
    while t < max_ms:
        if r.js(cond_js): return True
        r.idle(100); t += 100
    raise RuntimeError("timeout waiting for " + cond_js)


def select_areas(r, names, exact=True):
    """Choose the skill areas on the set-up page (off camera).

    The toggles are clicked from inside the page (element.click()), not with the mouse: with the frozen clock of the
    recorder, a card's hover animation can shift it between Playwright's hit test and the click, so that a mouse
    click lands on the neighbouring card. The result is checked, so a mismatch fails loudly instead of later."""
    wait_for(r, "document.querySelectorAll('.qs-pick').length > 0")
    got = r.js("""([names, exact]) => {
        const want = el => { const t = el.querySelector('.qs-pick-label').textContent.trim();
          return exact ? names.includes(t) : names.some(n => t.toLowerCase().includes(n.toLowerCase())); };
        document.querySelectorAll('.qs-pick').forEach(el => { if ((el.getAttribute('aria-pressed') === 'true') !== want(el)) el.click(); });
        return [...document.querySelectorAll('.qs-pick[aria-pressed="true"] .qs-pick-label')].map(e => e.textContent.trim()); }""",
               [list(names), exact])
    r.idle(200)
    if len(got) != len(names):
        raise RuntimeError("set-up page: wanted the areas %s but %s are selected" % (list(names), got))
    return got


def start_assessment(r, name="Alex Morgan", cats=("R Prog", "Git", "Shiny"), rates=(9, 9, 8), length="quick"):
    r.page.click(".qs-hero .qs-btn"); r.idle(900)
    r.page.fill('input[placeholder="Your name"]', name)
    select_areas(r, cats, exact=False)
    r.page.click(f'.qs-seg.is-lg button[data-v="{length}"]')
    r.page.click(".qs-setup-foot .qs-btn"); r.idle(900)
    for i, c in enumerate(r.page.query_selector_all(".qs-rate-card")):
        c.query_selector_all(".qs-rate-seg button")[rates[i % len(rates)]].click(); r.idle(120)    # 0-10: button k is k


# ------------------------------------------------------------------ shots
def g_landing():
    """hero entrance, scroll story, stakes demo, dark-mode flip"""
    r = Recorder(out("hero"), scale=SCALE)
    r.goto(HTML)
    r.rec(5500)                                              # hero entrance + idle orbit
    # ---- story: scroll-driven radar morph
    r.set_out(out("story"))
    top = r.js("() => document.querySelector('.qs-story').getBoundingClientRect().top + scrollY")
    span = r.js("() => document.querySelector('.qs-story').offsetHeight - innerHeight")
    r.rec(300)
    r.mark("s0"); r.scroll_rec(top + 0.08 * span, 1300); r.rec(1000)       # "Everyone is a four."
    r.mark("s1"); r.scroll_rec(top + 0.52 * span, 2400); r.rec(700)        # "Then we measured." (radar morphs)
    r.mark("s2"); r.scroll_rec(top + 0.86 * span, 1300); r.rec(1800)       # "The gap is the insight."
    # ---- bento
    r.set_out(out("bento"))
    yb = r.js("() => { const e = document.querySelector('.qs-bento, .qs-bento-card'); return e.getBoundingClientRect().top + scrollY; }")
    r.scroll_rec(yb - 190, 1500); r.rec(1800)
    # ---- stakes demo
    r.set_out(out("stakes"))
    ys = r.js("() => { const e = [...document.querySelectorAll('h2, h3')].find(x => /Put points on it/.test(x.textContent)); return e.getBoundingClientRect().top + scrollY; }")
    r.scroll_rec(ys - 260, 1300)
    cur = Cursor(r, 1100, 700); cur.show(200)
    cur.click_on("button[data-r=\"false\"]", 700, mark="wrong"); r.rec(1100)
    cur.click_on("text=Guess ×1", 500, mark="guess"); r.rec(700)
    cur.click_on("button[data-r=\"true\"]", 500, mark="right"); r.rec(300)
    cur.click_on("text=Certain ×3", 500, mark="certain"); r.rec(1200)
    cur.hide(200)
    # ---- three ways
    r.set_out(out("threeways"))
    y3 = r.js("() => { const e = [...document.querySelectorAll('h2')].find(x => /Three ways/.test(x.textContent)); return e.getBoundingClientRect().top + scrollY; }")
    r.scroll_rec(y3 - 250, 1400); r.rec(1500)
    # ---- dark mode flip on the hero
    r.set_out(out("dark"))
    r.js("window.scrollTo(0, 0)"); r.idle(800)
    cur.x, cur.y = 1000, 300; cur.show(150)
    cur.click_on(".qs-theme-btn", 700, mark="click"); r.rec(2000)
    cur.hide(150)
    print("landing errors:", r.errors); r.close()


# Six areas from the three groups; R and Git come first, so the first two area interstitials are R and Git.
AREAS = ("R Programming", "Git & Version Control", "CDISC Standards", "Clinical Trials", "PK/PD", "Async Collaboration")


# The adaptive engine may pick a scenario at any point of an area. For a repeatable edit, scenarios are asked only
# where the app prefers one (half-way through an area), and in R it is always the same one (the dplyr join warning).
PIN_SCENARIOS = """() => {
  const E = QuantSkill.engine, sel = E.selectNext;
  E.selectNext = function (pool, ans, rng, opts) {
    const open = pool.filter(it => !ans.some(r => r.itemId === it.id));
    const scn = open.filter(it => it.type === 'scenario'), other = open.filter(it => it.type !== 'scenario');
    const wantsScenario = opts && opts.prefer && scn.some(opts.prefer) && !other.some(opts.prefer);
    if (wantsScenario) return scn.find(it => it.id === 'R-SC-001') || sel.call(this, scn, ans, rng, opts);
    return sel.call(this, other.length ? other : open, ans, rng, opts);
  };
}"""


def g_assess():
    """setup, self-rating, questions, a multi-step scenario, interstitials, results, PDF"""
    r = Recorder(out("setup"), scale=SCALE)
    r.goto(HTML); r.idle(1500)
    r.js(PIN_SCENARIOS)
    r.page.click(".qs-hero .qs-btn"); r.idle(300)
    select_areas(r, AREAS)                                   # choose the six areas (off camera)
    r.idle(300)
    r.rec(700)                                               # setup page enters
    cur = Cursor(r, 700, 560); cur.show(200)
    cur.click_on('input[placeholder="Your name"]', 600)
    r.mark("type")
    for ch in "Alex Morgan":
        r.page.keyboard.type(ch); r.rec(70)
    r.rec(250); r.mark("sweep")
    for i in range(6):                                       # sweep the six chosen skill areas
        cur.move((cur.center_of('.qs-pick[aria-pressed="true"]', i)), 430); r.rec(140)
    # standard length (8 per area): the scenario comes half-way through R, after the recorded questions
    cur.click_on('.qs-seg.is-lg button[data-v="standard"]', 500, mark="quick"); r.rec(500)
    cur.click_on(".qs-setup-foot .qs-btn", 600, mark="continue"); r.rec(200)
    # ---- self-rating: everyone's an expert
    r.set_out(out("selfrate"))
    r.rec(900)
    for i, rate in enumerate((9, 9, 8)):
        btn = f".qs-rate-card >> nth={i} >> .qs-rate-seg button >> nth={rate}"
        bb = r.page.locator(btn).bounding_box()
        if bb["y"] > 640:
            r.scroll_rec(r.js("scrollY") + bb["y"] - 380, 600)
        cur.click_on(btn, 520, mark="c%d" % (i + 1)); r.rec(380)
    r.rec(300)
    for i, rate in enumerate((8, 9, 8)):                     # remaining areas off camera
        r.page.locator(f".qs-rate-card >> nth={i + 3} >> .qs-rate-seg button >> nth={rate}").click(); r.idle(100)
    r.js("window.scrollTo(0, 0)"); r.idle(300)
    cur.click_on("text=Lock in & start", 650); r.rec(100)
    # ---- first questions (recorded)
    r.set_out(out("quiz"))
    r.rec(900)
    stakes = ["high", "mid", "high"]
    for q in range(3):
        wait_for(r, "!!document.querySelector('.qs-qcard')")
        it = item_info(r)
        print("Q", q, it["type"], it["id"])
        if it["type"] in ("single", "sjt"):
            cur.click_on(f'.qs-option[data-oi="{best_option(it)}"]', 650, mark="q%d_opt" % q); r.rec(250)
        elif it["type"] == "scenario":
            r.mark("q%d_opt" % q)
            for k, key in enumerate(it["answer"]):
                cur.click_on(f'.qs-scn-step .qs-option[data-oi="{key["best"]}"]', 500); r.rec(150)
                if k < len(it["answer"]) - 1: cur.click_on(".qs-step-next", 450); r.rec(400)
        else:
            r.mark("q%d_opt" % q); answer_offcam_partial(r, it)
        cur.click_on(".qs-stake.is-" + stakes[q], 550, mark="q%d_stake" % q); r.rec(1500 if q < 2 else 2300)
        cur.click_on(".qs-feedback .qs-btn", 500, mark="q%d_next" % q); r.rec(700)
    # The rest of R holds two more shots, in whatever order the questions come: "wrong" (a single-choice question
    # answered wrongly with Certain) and "scenario" (half-way through the area). Other questions go off camera.
    done = set()
    while done != {"wrong", "scenario"}:
        it = item_info(r)
        if it["type"] == "scenario" and "scenario" not in done:
            record_scenario(r, cur, it); done.add("scenario")
        elif it["type"] in ("single", "sjt") and "wrong" not in done:
            record_wrong(r, cur, it); done.add("wrong")
        else:
            answer_offcam(r, it)
    finish_assess(r, cur)


def record_wrong(r, cur, it):
    """wrong & certain: bluffing costs points"""
    r.set_out(out("wrong"))
    cur.show(150, record=False)
    r.rec(500)
    b = best_option(it)
    cur.click_on(f'.qs-option[data-oi="{(b + 1) % it["n"]}"]', 600, mark="opt"); r.rec(250)
    cur.click_on(".qs-stake.is-high", 550, mark="stake"); r.rec(2200)
    cur.hide(150, record=False)
    r.page.click(".qs-feedback .qs-btn"); r.idle(600)


def record_scenario(r, cur, it):
    """a multi-step scenario: each decision is locked in before the situation moves on"""
    r.set_out(out("scenario"))
    r.idle(400); r.rec(900)
    cur.x, cur.y = 900, 620; cur.show(150)
    for k, key in enumerate(it["answer"]):
        cur.click_on(f'.qs-scn-step .qs-option[data-oi="{key["best"]}"]', 600, mark="s%d_opt" % k); r.rec(350)
        if k < len(it["answer"]) - 1:
            cur.click_on(".qs-step-next", 550, mark="s%d_next" % k); r.rec(1200)
    cur.click_on(".qs-stake.is-high", 550, mark="stake"); r.rec(200)
    r.mark("review"); r.rec(2600)
    cur.hide(150, record=False)
    r.page.click(".qs-feedback .qs-btn"); r.idle(600)


def finish_assess(r, cur):
    # answer until the R interstitial (off camera)
    random.seed(5)
    def until_inter():
        while not r.page.query_selector(".qs-inter.is-in"):
            if r.page.query_selector(".qs-qcard") and has_question(r):
                ok = random.random() < 0.74
                answer_offcam(r, item_info(r), correct=ok, stake=random.choice(["mid", "high", "high"] if ok else ["low", "mid", "high"]))
            else: r.idle(200)
    until_inter()
    r.set_out(out("inter_r")); r.rec(5200)
    r.page.click(".qs-inter .qs-btn"); r.idle(700)
    until_inter()
    r.set_out(out("inter_git")); r.rec(4200)
    r.page.click(".qs-inter .qs-btn"); r.idle(700)
    for _ in range(3):                                       # CDISC, Clinical Trials, PK/PD
        until_inter(); r.idle(1500); r.page.click(".qs-inter .qs-btn"); r.idle(700)
    until_inter()
    r.idle(4000)
    # ---- results
    r.set_out(out("results"))
    cur.x, cur.y = 720, 560; cur.vis = 1
    cur.click_on(".qs-inter .qs-btn", 500, mark="click"); cur.hide(150)
    k = 0
    while not r.js("!!document.querySelector('.qs-results')") and k < 80:
        r.rec(100); k += 1
    r.mark("reveal"); r.rec(5500)
    r.set_out(out("results_scroll"))
    y_radar = r.js("() => { const e = document.querySelector('.qs-radar, svg.qs-radar, .qs-results-radar'); return e ? e.getBoundingClientRect().top + scrollY : 700; }")
    r.mark("radar"); r.scroll_rec(y_radar - 140, 1400); r.rec(1600)
    y_cards = r.js("() => { const e = [...document.querySelectorAll('h2')].find(x => /skill area/i.test(x.textContent)); return e ? e.getBoundingClientRect().top + scrollY : 1500; }")
    r.mark("cards"); r.scroll_rec(y_cards - 90, 1400); r.rec(1500)
    y_badges = r.js("() => { const e = [...document.querySelectorAll('h2')].find(x => /badge/i.test(x.textContent)); return e ? e.getBoundingClientRect().top + scrollY : 2600; }")
    r.mark("badges"); r.scroll_rec(y_badges - 120, 1400); r.rec(1800)
    # facts for the teaser's "Predicted ... Measured ..." card: the first area (R) of this recorded run
    summ = r.js("() => QuantSkill.app.state.lastResult.summary")
    c0 = summ["categories"][0]
    json.dump({"predicted": str(c0["selfRating"]), "measured": "%.1f" % c0["score"], "area": c0["id"]},
              open(os.path.join(BUILD, "facts.json"), "w"))
    # ---- the PDF
    r.js("window.scrollTo(0,0)"); r.idle(500)
    with r.page.expect_download() as dl:
        r.page.click("text=Download PDF report")
    os.makedirs(out("pdf"), exist_ok=True)
    pdf = os.path.join(out("pdf"), "report.pdf"); dl.value.save_as(pdf)
    pdf_to_png(pdf, out("pdf"))
    print("assess errors:", r.errors); r.close()


def pdf_to_png(pdf, outdir, dpi=110):
    """PDF pages -> page-01.png ... (poppler's pdftoppm, else pypdfium2)"""
    import shutil
    if shutil.which("pdftoppm"):
        subprocess.run(["pdftoppm", "-r", str(dpi), "-png", pdf, os.path.join(outdir, "page")], check=True); return
    try:
        import pypdfium2 as pdfium
    except ImportError:
        raise SystemExit("Rendering the PDF report needs poppler (brew install poppler) or pypdfium2 (pip install pypdfium2)")
    doc = pdfium.PdfDocument(pdf)
    for i in range(len(doc)):
        doc[i].render(scale=dpi / 72).to_pil().save(os.path.join(outdir, "page-%02d.png" % (i + 1)))


def shiny_init():
    """the R server's `hello` payload for the Shiny-mode stand-in"""
    for p in (os.path.join(ROOT, "dev", "simulate", "_init.json"), os.path.join(HERE, "assets", "shiny_init.json")):
        if os.path.exists(p): return open(p, encoding="utf-8").read()
    import shutil
    if shutil.which("Rscript"):
        subprocess.run(["Rscript", "dev/simulate/make_init.R"], cwd=ROOT, check=True)
        return open(os.path.join(ROOT, "dev", "simulate", "_init.json"), encoding="utf-8").read()
    raise SystemExit("Missing dev/video/assets/shiny_init.json (regenerate with Rscript dev/simulate/make_init.R)")


def answer_offcam_partial(r, it):
    """non single-choice question on camera: answer correctly without cursor drama"""
    if it["type"] == "multi":
        for oi in it["answer"]: r.page.click(f'.qs-option[data-oi="{oi}"]'); r.rec(200)
    elif it["type"] == "order":
        for target, oi in enumerate(it["answer"]):
            cur = [int(x.get_attribute("data-oi")) for x in r.page.query_selector_all(".qs-order-item")]
            k = cur.index(oi)
            while k > target:
                r.page.query_selector_all(".qs-order-item")[k].query_selector('button[aria-label="Move up"]').click(); k -= 1; r.rec(120)


def g_other():
    """interview, team dashboard"""
    r = Recorder(out("interview"), scale=SCALE)
    r.goto(HTML); r.idle(1200)
    r.js("location.hash='#/interview'"); r.idle(900)
    r.page.fill('input[placeholder="Candidate or session name"]', "Jordan Lee")
    for idx in (0, 1, 2):
        r.page.locator(".qs-alloc-cat").nth(idx).locator("text=+1 spread").click(); r.idle(300)
    r.js("window.scrollTo(0, 0)"); r.idle(600)
    r.rec(500)
    cur = Cursor(r, 900, 520); cur.show(200)
    cur.click_on(".qs-setup-foot.is-sticky .qs-btn", 700, mark="draw"); r.rec(2600)
    yplan = r.js("() => { const e = [...document.querySelectorAll('h2, h3, strong, div')].find(x => /questions ready/.test(x.textContent) && x.children.length === 0); return e ? e.getBoundingClientRect().top + scrollY : null; }")
    if yplan is not None:
        r.scroll_rec(yplan - 120, 900)
    r.rec(600)
    r.mark("plan_scroll"); r.scroll_rec(r.js("scrollY") + 420, 2200); r.rec(500)
    r.set_out(out("interview_run"))
    cur.click_on("text=Start interview", 600, mark="start"); r.rec(1300)
    for k, grade_sel in enumerate([".qs-grade.is-r4", ".qs-grade.is-r2", ".qs-grade.is-r5"]):     # 0-5 rubric
        cur.click_on(grade_sel, 550, mark="g%d" % (k + 1)); r.rec(1100)
    cur.hide(150)
    print("iv errors:", r.errors)
    # ---- team dashboard with the simulated cohort
    r.set_out(out("team"))
    r.js("location.hash='#/team'"); r.idle(600); r.js("window.scrollTo(0,0)")
    files = sorted(glob.glob(os.path.join(ROOT, "examples", "simulated-cohort", "server-results", "completed", "*.json")))
    if not files: files = sorted(glob.glob(os.path.join(ROOT, "examples", "demo-results", "*.json")))
    r.rec(600)
    r.mark("drop"); r.page.set_input_files(".qs-drop input[type=file]", files)
    r.rec(1600)
    y = r.js("() => { const e = [...document.querySelectorAll('h3, .qs-card-title, h2')].find(x => /Self-rating vs measured/.test(x.textContent)); return e ? e.getBoundingClientRect().top + scrollY : 700; }")
    r.mark("scatter"); r.scroll_rec(y - 140, 1500); r.rec(2200)
    y = r.js("() => { const e = [...document.querySelectorAll('h3, h2')].find(x => /Measured (level|score).*by person/.test(x.textContent)); return e ? e.getBoundingClientRect().top + scrollY : 1400; }")
    r.mark("heatmap"); r.scroll_rec(y - 120, 1500); r.rec(1600)
    print("other errors:", r.errors); r.close()


def g_shiny():
    """Shiny mode: server-side grading, saved indicator and resume code"""
    sys.path.insert(0, os.path.join(ROOT, "dev", "simulate"))
    import cohort
    bank = cohort.load_bank()
    init = shiny_init()
    server = cohort.MockServer(bank, init, [])
    page_file = os.path.join(BUILD, "_shiny_page.html")
    open(page_file, "w").write(cohort.PAGE.format(www="file://" + os.path.join(ROOT, "inst", "app", "www")))
    r = Recorder(out("shiny"), scale=SCALE)
    r.page.expose_function("qsServer", lambda raw: server.handle("video", raw))
    r.goto("file://" + page_file); r.idle(1500)
    start_assessment(r, name="Sam Rivera", cats=("R Prog", "Git", "Async"), rates=(7, 6, 7))
    r.page.click("text=Lock in & start"); r.idle(1500)
    def info():                       # answer keys stay on the server in Shiny mode
        it = item_info(r); b = bank[it["id"]]
        it["answer"], it["scores"] = b["answer"], b["scores"]
        if b.get("steps"): it["steps"] = b["steps"]
        return it
    it = info()
    while it["type"] not in ("single", "sjt"):
        answer_offcam(r, it); it = info()
    r.idle(300)
    r.rec(300)
    cur = Cursor(r, 900, 600); cur.show(150)
    cur.click_on(f'.qs-option[data-oi="{best_option(it)}"]', 550, mark="opt"); r.rec(150)
    cur.click_on(".qs-stake.is-mid", 500, mark="stake"); r.rec(1000)
    cur.click_on(".qs-save", 700, mark="saved"); r.rec(2600)
    cur.hide(150)
    print("shiny errors:", r.errors); r.close()


GROUPS = {"landing": g_landing, "assess": g_assess, "other": g_other, "shiny": g_shiny}


SHOT_VERSION = 3   # bump when the shot scripts change so old footage is re-recorded
GROUP_SHOTS = {"landing": ["hero", "story", "bento", "stakes", "threeways", "dark"],
               "assess": ["setup", "selfrate", "quiz", "wrong", "scenario", "inter_r", "inter_git", "results", "results_scroll", "pdf"],
               "other": ["interview", "interview_run", "team"], "shiny": ["shiny"]}


def done_file(name): return os.path.join(SHOTS, "_done_%s.json" % name)


def missing_groups():
    """groups whose footage is absent, incomplete (interrupted run) or from an older version"""
    out = []
    for g in GROUPS:
        try:
            d = json.load(open(done_file(g)))
            ok = d.get("version") == SHOT_VERSION and all(os.path.isdir(os.path.join(SHOTS, s)) for s in GROUP_SHOTS[g])
        except (OSError, ValueError):
            ok = False
        if not ok: out.append(g)
    return out


def run(name):
    t = time.time()
    if os.path.exists(done_file(name)): os.remove(done_file(name))
    sys.stdout = open(os.path.join(BUILD, "log_" + name + ".txt"), "w", buffering=1)
    GROUPS[name]()
    frames = {s: len(glob.glob(os.path.join(SHOTS, s, "*.jpg"))) for s in GROUP_SHOTS[name]}
    json.dump({"version": SHOT_VERSION, "frames": frames, "seconds": round(time.time() - t)}, open(done_file(name), "w"))
    return name, round(time.time() - t)


if __name__ == "__main__":
    names = sys.argv[1:] or list(GROUPS)
    bad = [n for n in names if n not in GROUPS]
    if bad: sys.exit("unknown shot group(s): %s (choose from %s)" % (", ".join(bad), ", ".join(GROUPS)))
    os.makedirs(SHOTS, exist_ok=True)
    with ProcessPoolExecutor(max_workers=min(3, len(names))) as ex:
        for n, dt in ex.map(run, names):
            print("done", n, dt, "s", flush=True)
    left = [g for g in names if g in missing_groups()]
    if left: sys.exit("footage incomplete for: " + ", ".join(left))
