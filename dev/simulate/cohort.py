"""Simulate a cohort taking the QuantSkill assessment in Shiny mode.

    python3 dev/simulate/cohort.py [--users 50] [--workers 6]

50 synthetic people from 10 teams (different skill profiles), each with their own
ability per area, self-rating bias and answering behaviour, take the assessment in
real Chromium against the real front-end (inst/app/www). Some reload mid-test,
switch devices with their resume code, lose the network for a moment, or abandon.

During the run a protocol stand-in (this file) answers the browser exactly like the
R server; every message is recorded to dev/simulate/_messages.jsonl so that
dev/simulate/replay.R can push the same stream through the real R server code
(qs_handle) to produce the genuine server-side archive.

Outputs: examples/simulated-cohort/reports/<team>/<Name>.pdf  (downloaded from the UI)
         examples/simulated-cohort/profiles.csv                 (ground truth of the simulation)
"""
from __future__ import annotations

import argparse
import csv
import json
import math
import random
import re
import sys
import time
import unicodedata
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "examples" / "simulated-cohort"
SIM = ROOT / "dev" / "simulate"
WWW = ROOT / "inst" / "app" / "www"

#                          r    sas   git  shiny  soft tools cdisc clin  phase  pkpd  ich  async
_MEANS = {
    "Statistical Programming": (0.9, 1.0, 0.3, -0.2, 0.2, 0.9, 1.0, 0.3, 0.1, 0.0, 0.3, 0.2),
    "Biostatistics":           (0.3, 0.6, -0.7, -0.8, -0.6, 0.4, 0.2, 1.2, 0.9, 0.5, 0.8, 0.0),
    "Shiny Apps":              (1.0, -0.8, 0.8, 1.3, 0.7, 0.2, -0.3, -0.4, -0.5, -0.7, -0.6, 0.3),
    "Data Engineering":        (0.4, -0.3, 1.2, -0.2, 1.2, 0.0, 0.0, -0.6, -0.7, -0.8, -0.5, 0.4),
    "Clinical Data Standards": (0.2, 0.8, -0.3, -0.9, -0.2, 1.2, 1.4, 0.5, 0.3, -0.2, 0.7, 0.1),
    "Data Science":            (1.1, -0.5, 0.4, 0.5, 0.4, -0.4, -0.6, 0.0, -0.2, 0.2, -0.5, 0.0),
    "Platform & DevOps":       (-0.2, -0.4, 1.4, 0.0, 1.3, 1.0, -0.3, -0.8, -0.8, -1.0, -0.4, 0.6),
    "Graduate Programme":      (-0.6, -0.8, -0.9, -1.0, -0.8, -1.1, -1.0, -0.7, -0.6, -0.9, -0.9, -0.5),
    "Remote Delivery Hub":     (0.3, 0.3, 0.2, -0.3, 0.0, 0.1, 0.4, 0.2, 0.1, 0.0, 0.2, 1.3),
    "QC & Validation":         (0.5, 0.9, 0.3, -0.4, 1.0, 0.8, 0.8, 0.2, 0.0, 0.1, 0.9, 0.2),
}
CATS = ["r", "sas", "git", "shiny", "software", "tools", "cdisc", "clinical", "phases", "pkpd", "ich", "async"]
TEAMS = [(team, dict(zip(CATS, m))) for team, m in _MEANS.items()]
# team culture: how generous self-ratings are on top of the persona
TEAM_BIAS = {"Graduate Programme": 1.0, "Data Science": 0.5, "Shiny Apps": 0.3, "QC & Validation": -0.2}
FIRST = ["Ana", "Ben", "Chiara", "Dev", "Elif", "Farah", "Gabriel", "Hana", "Ivan", "Jia", "Kofi", "Lena", "Mateo", "Nadia",
         "Omar", "Priya", "Quentin", "Rosa", "Sven", "Tara", "Umar", "Vera", "Wei", "Ximena", "Yusuf", "Zoe", "Aiko", "Bruno",
         "Carmen", "Dmitri", "Esther", "Felipe", "Greta", "Hugo", "Isabel", "Jonas", "Keiko", "Luis", "Maya", "Nils", "Olga",
         "Pedro", "Rahul", "Sofia", "Tomas", "Ulla", "Viktor", "Wanjiru", "Xavier", "Yara"]
LAST = ["Almeida", "Brennan", "Castillo", "Dubois", "Eriksen", "Fischer", "Gupta", "Haddad", "Ivanova", "Jensen", "Kowalski",
        "Lindqvist", "Moreau", "Nakamura", "Okafor", "Petrov", "Quinn", "Rossi", "Schmidt", "Tanaka", "Uribe", "Varga",
        "Wagner", "Xu", "Yilmaz", "Zimmermann", "Abe", "Bakker", "Costa", "Duarte", "Evans", "Ferreira", "Garcia", "Hoffmann",
        "Iyer", "Jovanovic", "Kim", "Lopez", "Mensah", "Novak", "Olsen", "Park", "Reyes", "Santos", "Torres", "Ueda",
        "Vogel", "Walsh", "Young", "Zhang"]
PERSONAS = {  # self-rating bias, confidence style, "I don't know" use, think time (ms), care (P multiplier)
    "calibrated":     dict(bias=0.2, conf="calibrated", dk=0.05, think=(150, 500), care=1.00),
    "overconfident":  dict(bias=1.4, conf="high", dk=0.00, think=(60, 250), care=0.95),
    "underconfident": dict(bias=-0.8, conf="low", dk=0.10, think=(300, 900), care=1.00),
    "honest":         dict(bias=0.0, conf="calibrated", dk=0.60, think=(200, 700), care=1.00),
    "speedrunner":    dict(bias=0.8, conf="random", dk=0.00, think=(15, 70), care=0.80),
}
EVENTS = (["reload"] * 5 + ["switch"] * 3 + ["switch_stale"] * 1 + ["blip"] * 2 + ["abandon"] * 3)
PER_CAT = {"quick": 5, "standard": 8, "deep": 12}


def slug(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^A-Za-z0-9]+", "_", s).strip("_")


def make_profiles(n: int, seed: int = 2026) -> list[dict]:
    rng = random.Random(seed)
    names = [f"{FIRST[i % len(FIRST)]} {LAST[(i * 7) % len(LAST)]}" for i in range(n)]
    events = EVENTS + ["none"] * max(0, n - len(EVENTS))
    rng.shuffle(events)
    mix = ["calibrated"] * 14 + ["overconfident"] * 14 + ["underconfident"] * 8 + ["honest"] * 7 + ["speedrunner"] * 7
    personas = (mix * (n // len(mix) + 1))[:n]
    rng.shuffle(personas)
    profiles = []
    for i in range(n):
        team, means = TEAMS[i % len(TEAMS)]
        general = rng.gauss(0, 0.45)
        theta = {c: round(means[c] + general + rng.gauss(0, 0.55), 2) for c in CATS}
        length = rng.choices(["standard", "quick", "deep"], weights=[70, 20, 10])[0]
        cats = CATS[:] if rng.random() < 0.45 else ["r", "async"] + rng.sample(CATS[1:-1], rng.randint(2, 5))
        first, last = names[i].split(" ", 1)
        profiles.append(dict(idx=i, name=names[i], email=f"{slug(first).lower()}.{slug(last).lower()}@example.org",
                             team=team, persona=personas[i], theta=theta, cats=[c for c in CATS if c in cats],
                             length=length, event=events[i], event_at=rng.randint(4, 14), seed=rng.randint(1, 10**9)))
    return profiles


SCALE = [(-2.5, 0), (-1.0, 2), (-0.25, 4), (0.8, 6), (1.5, 8), (2.5, 10)]


def score10(theta: float) -> float:
    """Ability -> the app's 0-10 score (srcjs/js/20-engine.js score10)."""
    if theta <= SCALE[0][0]: return 0.0
    if theta >= SCALE[-1][0]: return 10.0
    for (t0, s0), (t1, s1) in zip(SCALE, SCALE[1:]):
        if theta <= t1: return s0 + (theta - t0) / (t1 - t0) * (s1 - s0)
    return 10.0


# ------------------------------------------------------------------ protocol stand-in
class MockServer:
    """Answers like R/server.R (qs_handle) and records every message for the R replay."""

    def __init__(self, bank: dict, init_json: str, log: list):
        self.bank, self.init, self.log = bank, init_json, log
        self.sessions: dict[str, dict] = {}
        self.codes: dict[str, str] = {}
        self.drop_checkpoint: set[str] = set()

    def handle(self, page: str, raw: str) -> str | None:
        m = json.loads(raw)
        entry = {"t": time.time(), "page": page, "msg": raw}
        if m.get("kind") == "checkpoint" and m.get("sessionId") in self.drop_checkpoint:
            entry["dropped"] = True          # never reached the server: the replay skips it too
        self.log.append(entry)
        kind = m.get("kind")
        if kind == "hello":
            return self.init
        try:
            data = getattr(self, "k_" + kind)(m, page)
            out = {"rid": m.get("rid"), "ok": True, "data": data}
        except Exception as e:  # noqa: BLE001
            out = {"rid": m.get("rid"), "ok": False, "error": str(e)}
        return json.dumps(out) if m.get("rid") else None

    def _session(self, sid):
        return self.sessions.setdefault(sid, {"graded": {}, "snapshot": None, "status": "in_progress", "code": None})

    def _graded(self, s):
        return [{"itemId": k, "score": v["score"], "confidence": v["confidence"], "timeMs": v["timeMs"]} for k, v in s["graded"].items()]

    def _attach(self, m, page):
        s = self._session(m["sessionId"])
        code = re.sub(r"[^A-Z0-9]", "", (m.get("resumeCode") or s["code"] or "").upper())
        s["code"] = code; self.codes[code] = m["sessionId"]
        if m.get("snapshotJson"): s["snapshot"] = m["snapshotJson"]
        return {"resumeCode": f"{code[:4]}-{code[4:]}", "restored": len(s["graded"]), "status": s["status"], "graded": self._graded(s)}

    k_start = _attach
    k_attach = _attach

    def k_checkpoint(self, m, page):
        if m["sessionId"] in self.drop_checkpoint:      # simulate a drop right after grading
            self.drop_checkpoint.discard(m["sessionId"])
            raise RuntimeError("connection lost before the checkpoint")
        self._session(m["sessionId"])["snapshot"] = m["snapshotJson"]
        return {"saved": True}

    def k_resume(self, m, page):
        sid = self.codes.get(re.sub(r"[^A-Z0-9]", "", m["code"].upper()))
        if not sid: raise RuntimeError("No assessment found for this resume code.")
        s = self.sessions[sid]
        code = s["code"]
        return {"sessionId": sid, "snapshot": json.loads(s["snapshot"]), "restored": len(s["graded"]),
                "resumeCode": f"{code[:4]}-{code[4:]}", "graded": self._graded(s)}

    def k_grade(self, m, page):
        it = self.bank[m["itemId"]]
        sc = grade(it, m.get("response"))
        self._session(m["sessionId"])["graded"][it["id"]] = {"score": sc, "confidence": m.get("confidence"), "timeMs": m.get("timeMs")}
        out = {"score": sc, "correct": sc >= 0.999, "partial": 0 < sc < 0.999, "answer": it["answer"], "scores": it["scores"], "explanation": it["explanation"]}
        if it["type"] == "scenario": out["steps"] = grade_steps(it, m.get("response"))
        return out

    def k_finish(self, m, page):
        res = json.loads(m["resultJson"]); sid = res["session"]["id"]; s = self.sessions[sid]
        s["status"] = "finished"
        ok = all(abs(r["score"] - s["graded"].get(r["itemId"], {"score": -9})["score"]) < 1e-6 for r in res["session"]["responses"])
        return {"saved": True, "verified": ok and len(res["session"]["responses"]) == len(s["graded"]), "file": "(replayed into R)"}

    def k_archive(self, m, page): return {"saved": True}
    def k_ping(self, m, page): return {"pong": True}
    def k_iv_save(self, m, page): return {"saved": True}
    def k_team(self, m, page):
        files = sorted((OUT / "server-results" / "completed").glob("*.json"))
        return {"results": [json.loads(f.read_text(encoding="utf-8")) for f in files], "archive": True}


def grade_steps(it, resp):
    chosen = [] if not resp or resp.get("dontKnow") else list(resp.get("steps") or [])
    out = []
    for k, key in enumerate(it["answer"]):
        ch = chosen[k] if k < len(chosen) else -1
        v = 0.0 if ch is None or ch < 0 else (key["scores"][ch] if key.get("scores") else float(ch == key["best"]))
        out.append(math.floor(v * 1000 + 0.5) / 1000)
    return out


def grade(it, resp):
    ans, scores, t = it["answer"], it["scores"], it["type"]
    if t == "scenario":
        st = grade_steps(it, resp)
        return math.floor(max(0.0, min(1.0, sum(st) / len(st))) * 1000 + 0.5) / 1000
    if not resp or resp.get("dontKnow"): s = 0.0
    elif t in ("single", "sjt"):
        ch = resp["choice"]; s = scores[ch] if scores else float(ch == ans[0])
    elif t == "multi":
        ch = resp.get("choices", []); hits = len(set(ch) & set(ans)); fa = len(ch) - hits
        s = 1.0 if sorted(ch) == sorted(ans) else max(0.0, (hits - fa) / len(ans))
    else:
        order = resp.get("order", []); pos = {x: i for i, x in enumerate(order)}; n = len(ans)
        conc = sum(1 for i in range(n) for j in range(i + 1, n) if pos.get(ans[i], 99) < pos.get(ans[j], 99))
        tot = n * (n - 1) / 2
        s = 1.0 if order == ans else max(0.0, 2 * conc / tot - 1)
    return math.floor(max(0.0, min(1.0, s)) * 1000 + 0.5) / 1000


def load_bank() -> dict:
    b = json.loads((ROOT / "inst" / "extdata" / "question_bank.json").read_text(encoding="utf-8"))
    it = b["items"]; out = {}
    for i, iid in enumerate(it["id"]):
        if it["type"][i] == "open": continue
        opts = json.loads(it["options_json"][i])
        out[iid] = dict(id=iid, type=it["type"][i], cat=it["category_id"][i],
                        answer=json.loads(it["answer_json"][i]), scores=json.loads(it["option_scores_json"][i]) if it["option_scores_json"][i] else None,
                        explanation=it["explanation"][i] or "", n=len(opts),
                        steps=[len(st["options"]) for st in opts] if it["type"][i] == "scenario" else None,
                        a=float(it["irt_a"][i]), b=float(it["irt_b"][i]), c=float(it["irt_c"][i]))
    return out


# ------------------------------------------------------------------ browser bot
PAGE = """<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="{www}/quantskill.css">
<script>
window.Shiny = {{ handlers: {{}}, shinyapp: {{ isConnected: function () {{ return true; }} }},
  addCustomMessageHandler: function (t, fn) {{ this.handlers[t] = fn; }},
  setInputValue: function (name, value) {{ var self = this;
    window.qsServer(value).then(function (reply) {{ if (reply) setTimeout(function () {{ self.handlers['qs-msg']({{ json: reply }}); }}, 8); }}); }} }};
</script></head><body><div id="quantskill" data-mode="shiny"></div><script src="{www}/quantskill.js"></script></body></html>"""


class Bot:
    def __init__(self, p, prof, server, bank, pw_browser):
        self.p, self.s, self.bank, self.browser = prof, server, bank, pw_browser
        self.rng = random.Random(prof["seed"])
        self.persona = PERSONAS[prof["persona"]]
        self.page_n = 0
        self.answered = 0
        self.ctx = self.page = None

    # --- pages ("Shiny sessions")
    def open_page(self, new_device=False):
        if self.ctx is None or new_device:
            if self.ctx: self.ctx.close()
            self.ctx = self.browser.new_context(viewport={"width": 1280, "height": 860}, accept_downloads=True)
        self.page_n += 1
        pid = f"u{self.p['idx']:02d}-p{self.page_n}"
        self.page = self.ctx.new_page()
        self.page.expose_function("qsServer", lambda raw, pid=pid: self.s.handle(pid, raw))
        self.page.on("pageerror", lambda e: print(f"  [{self.p['name']}] pageerror {e}", flush=True))
        self.page.goto((SIM / "_cohort_page.html").as_uri())
        self.page.wait_for_selector(".qs-hero", timeout=20000)
        self.pid = pid

    def close_page(self):
        self.s.log.append({"t": time.time(), "page": self.pid, "event": "disconnect"})
        self.page.close()

    def wait(self, a, b=None):
        self.page.wait_for_timeout(a if b is None else self.rng.randint(a, b))

    # --- flow
    def run(self):
        p = self.p
        self.open_page()
        pg = self.page
        pg.click("text=Start assessment >> nth=0")
        pg.wait_for_selector('input[placeholder="Your name"]')
        pg.fill('input[placeholder="Your name"]', p["name"])
        pg.fill('input[placeholder^="Email"]', p["email"])
        pg.fill('input[placeholder^="Team"]', p["team"])
        label_to_id = {c["label"]: c["id"] for c in json.loads(pg.evaluate("JSON.stringify(QuantSkill.app.state.bank.categories)"))}
        for el in pg.query_selector_all(".qs-pick"):
            want = label_to_id[el.query_selector(".qs-pick-label").inner_text()] in p["cats"]
            if (el.get_attribute("aria-pressed") == "true") != want: el.click()
        pg.click(f'.qs-seg.is-lg button[data-v="{p["length"]}"]')
        pg.click(".qs-setup-foot .qs-btn")
        pg.wait_for_selector(".qs-rate-card")
        bias = self.persona["bias"] + TEAM_BIAS.get(p["team"], 0)
        for card in pg.query_selector_all(".qs-rate-card"):
            cid = label_to_id[card.query_selector("h3").inner_text()]
            r = int(min(10, max(0, round(score10(p["theta"][cid]) + 2 * bias + self.rng.gauss(0, 0.9)))))
            p.setdefault("self", {})[cid] = r
            card.query_selector_all(".qs-rate-seg button")[r].click()     # 0-10 scale: button r
        pg.click("text=Lock in & start")
        total = len(p["cats"]) * PER_CAT[p["length"]]
        while True:
            state = self.next_state()
            if state == "results": break
            if state == "inter":
                self.wait(250, 600); self.page.click(".qs-inter .qs-btn"); self.page.wait_for_timeout(450); continue
            # a question is on screen
            if self.answered == p["event_at"] and p["event"] != "none" and not p.get("event_done"):
                p["event_done"] = True
                if self.do_event(p["event"]) == "abandon":
                    return {"name": p["name"], "status": "abandoned", "answered": self.answered, "planned": total, "self": p.get("self", {})}
                continue
            self.answer()
        self.page.wait_for_selector(".qs-results", timeout=20000)
        self.wait(900)
        dest = OUT / "reports" / slug(p["team"]); dest.mkdir(parents=True, exist_ok=True)
        with self.page.expect_download(timeout=60000) as dl:
            self.page.click("text=Download PDF report")
        pdf = dest / f"{slug(p['name'])}.pdf"
        dl.value.save_as(pdf)
        self.wait(1200)    # let the PDF archive message reach the server
        summ = json.loads(self.page.evaluate("JSON.stringify(QuantSkill.app.state.lastResult.summary)"))
        status = self.page.inner_text(".qs-save-status")
        self.close_page(); self.ctx.close()
        return {"name": p["name"], "status": "finished", "answered": self.answered, "planned": total, "pdf": str(pdf.relative_to(ROOT)),
                "levels": {c["id"]: c["score"] for c in summ["categories"]}, "xp": summ["xp"], "server_status": status,
                "problem_solving": (summ.get("problemSolving") or {}).get("score"), "self": p.get("self", {})}

    def next_state(self):
        pg = self.page
        for _ in range(400):
            st = pg.evaluate("""() => {
              if (location.hash === '#/results' && document.querySelector('.qs-results')) return 'results';
              if (document.querySelector('.qs-inter.is-in:not(.is-out)')) return 'inter';
              const c = document.querySelector('.qs-qcard.is-in');
              if (c && !c.classList.contains('is-graded') && (document.querySelector('.qs-stake') || document.querySelector('.qs-step-next'))) return 'question';
              return 'wait'; }""")
            if st != "wait": return st
            pg.wait_for_timeout(60)
        raise TimeoutError("stuck")

    def answer(self):
        pg = self.page
        sid_item = json.loads(pg.evaluate("localStorage.getItem('quantskill.session')"))
        it = self.bank[sid_item["current"]["itemId"]]
        theta = self.p["theta"][it["cat"]]
        prob = it["c"] + (1 - it["c"]) / (1 + math.exp(-it["a"] * (theta - it["b"])))
        prob *= self.persona["care"]
        self.wait(*self.persona["think"])
        if it["type"] == "scenario":
            # one locked decision per step (resumes at the step shown after a reload); the stake comes last
            done = len(sid_item["current"].get("stepChoices") or [])
            for k in range(done, len(it["steps"])):
                best = it["answer"][k]["best"]
                oi = best if self.rng.random() < prob else self.rng.choice([i for i in range(it["steps"][k]) if i != best])
                pg.wait_for_selector(f'.qs-scn-step .qs-option[data-oi="{oi}"]')
                pg.click(f'.qs-scn-step .qs-option[data-oi="{oi}"]')
                if k < len(it["steps"]) - 1:
                    self.wait(*self.persona["think"])
                    pg.click(".qs-step-next")
                    pg.wait_for_function(f"(JSON.parse(localStorage.getItem('quantskill.session')).current.stepChoices || []).length === {k + 1}")
            pg.click(".qs-stake.is-" + self.confidence(prob))
        elif prob < 0.35 and self.rng.random() < self.persona["dk"]:
            pg.click(".qs-stake.is-none")
        else:
            knows = self.rng.random() < prob
            t = it["type"]
            if t == "order":
                target = it["answer"] if knows else self.rng.sample(it["answer"], len(it["answer"]))
                for pos, oi in enumerate(target):
                    cur = [int(x.get_attribute("data-oi")) for x in pg.query_selector_all(".qs-order-item")]
                    k = cur.index(oi)
                    while k > pos:
                        pg.query_selector_all(".qs-order-item")[k].query_selector('button[aria-label="Move up"]').click(); k -= 1
            elif t == "multi":
                if knows: picks = it["answer"]
                else:
                    picks = self.rng.sample(range(it["n"]), self.rng.randint(1, it["n"] - 1))
                    if sorted(picks) == sorted(it["answer"]): picks = picks[:-1] or [x for x in range(it["n"]) if x not in it["answer"]][:1]
                for oi in picks: pg.click(f'.qs-option[data-oi="{oi}"]')
            else:
                best = it["scores"].index(max(it["scores"])) if it["scores"] else it["answer"][0]
                oi = best if knows else self.rng.choice([i for i in range(it["n"]) if i != best])
                pg.click(f'.qs-option[data-oi="{oi}"]')
            pg.click(".qs-stake.is-" + self.confidence(prob))
        pg.wait_for_selector(".qs-feedback .qs-btn", timeout=20000)
        self.answered += 1
        self.wait(60, 220)
        pg.click(".qs-feedback .qs-btn")

    def confidence(self, prob):
        style = self.persona["conf"]
        if style == "calibrated": return "high" if prob > 0.8 else "mid" if prob > 0.55 else "low"
        if style == "high": return self.rng.choices(["high", "mid", "low"], [75, 20, 5])[0]
        if style == "low": return self.rng.choices(["low", "mid", "high"], [55, 40, 5])[0]
        return self.rng.choice(["low", "mid", "high"])

    def do_event(self, ev):
        pg = self.page
        sess = json.loads(pg.evaluate("localStorage.getItem('quantskill.session')"))
        code = sess.get("resumeCode")
        print(f"  [{self.p['name']}] {ev} after {self.answered} answers (code {code})", flush=True)
        if ev == "abandon":
            self.close_page(); self.ctx.close(); return "abandon"
        if ev == "blip":
            pg.evaluate("document.dispatchEvent(new Event('shiny:disconnected'))")
            pg.wait_for_selector(".qs-offline.is-on"); self.wait(1500)
            pg.evaluate("document.dispatchEvent(new Event('shiny:connected'))")
            pg.wait_for_selector(".qs-offline:not(.is-on)"); self.wait(400)
            return "blip"
        if ev == "switch_stale":
            # answer one more question whose checkpoint never reaches the server, then switch device
            self.s.drop_checkpoint.add(sess["id"]); self.answer(); self.wait(300)
        self.close_page()
        if ev == "reload":
            self.open_page()
            self.page.click(".qs-resume")
        else:
            self.open_page(new_device=True)
            self.page.click("text=Continue on another device")
            self.page.fill(".qs-code-input", code)
            self.page.keyboard.press("Enter")
        self.page.wait_for_function("location.hash === '#/quiz' || location.hash === '#/calibrate'", timeout=20000)
        return ev


def run_worker(profiles: list[dict], worker: int, out_dir: str) -> tuple[list, list]:
    from playwright.sync_api import sync_playwright
    global OUT
    OUT = Path(out_dir)
    bank = load_bank()
    init = (SIM / "_init.json").read_text(encoding="utf-8")
    log: list = []
    server = MockServer(bank, init, log)
    out = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        for prof in profiles:
            t0 = time.time()
            for attempt in (1, 2):              # a browser timing flake: drop the attempt's messages and retry once
                try:
                    r = Bot(pw, prof, server, bank, browser).run()
                    break
                except Exception as e:  # noqa: BLE001
                    r = {"name": prof["name"], "status": "error", "error": repr(e)[:300]}
                    print(f"  w{worker} {prof['name']}: attempt {attempt} failed: {r['error']}", flush=True)
                    prefix = f"u{prof['idx']:02d}-"
                    log[:] = [e for e in log if not str(e.get("page", "")).startswith(prefix)]
                    prof.pop("self", None); prof.pop("event_done", None)
            r["seconds"] = round(time.time() - t0, 1)
            print(f"  w{worker} {prof['name']:<24} {prof['team']:<24} {r['status']:<9} {r.get('answered', '?')} answers  {r['seconds']}s", flush=True)
            out.append(r)
        browser.close()
    return out, log


def thin_for_replay(logs: list) -> list:
    """The log for replay.R: every message, but a checkpoint's snapshot is left out when a later message of the same
    assessment overwrites it before anything reads it (resume). The server ends up with exactly the same files; the
    recorded log grows with the square of the answers otherwise (each snapshot holds every answer so far)."""
    out, pending = [], {}                # session id -> index in out of the last checkpoint carrying a snapshot
    for e in logs:
        if "msg" not in e or e.get("dropped"):
            out.append(e); continue
        m = json.loads(e["msg"]); kind, sid = m.get("kind"), m.get("sessionId")
        if kind == "resume":             # reads the snapshot: keep whatever is pending for every session
            pending.clear()
        if m.get("snapshotJson") and sid:
            k = pending.get(sid)
            if k is not None:            # overwritten before being read: strip the earlier snapshot
                old = json.loads(out[k]["msg"]); old.pop("snapshotJson", None)
                out[k] = {**out[k], "msg": json.dumps(old, separators=(",", ":")), "thinned": True}
            if kind == "checkpoint": pending[sid] = len(out)
            else: pending.pop(sid, None)
        out.append(e)
    return out


def write_replay(path: Path, logs: list) -> None:
    with open(path, "w", encoding="utf-8") as fh:
        for e in thin_for_replay(logs): fh.write(json.dumps(e) + "\n")


def self_ratings_from_log(logs: list) -> dict:
    """name -> the self-ratings sent with the assessment's 'start' message"""
    out = {}
    for e in logs:
        if "msg" not in e or '"kind":"start"' not in e["msg"].replace(" ", ""): continue
        m = json.loads(e["msg"])
        out[(m.get("user") or {}).get("name")] = m.get("selfRatings") or {}
    return out


def write_profiles(path: Path, profiles: list, results: list, logs: list) -> None:
    byname = {r["name"]: r for r in results}
    selfs = self_ratings_from_log(logs)
    with open(path, "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(["name", "email", "team", "persona", "length", "categories", "event", "event_after_answers", "status", "answered"]
                   + [f"true_score_{c}" for c in CATS] + [f"self_rating_{c}" for c in CATS] + [f"measured_{c}" for c in CATS]
                   + ["measured_problem_solving"])
        for p in profiles:
            r = byname.get(p["name"], {})
            sr = r.get("self") or selfs.get(p["name"], {})
            w.writerow([p["name"], p["email"], p["team"], p["persona"], p["length"], " ".join(p["cats"]), p["event"], p["event_at"],
                        r.get("status"), r.get("answered")]
                       + [round(score10(p["theta"][c]), 1) for c in CATS]
                       + [sr.get(c, "") for c in CATS]
                       + [r.get("levels", {}).get(c, "") for c in CATS]
                       + [r.get("problem_solving") if r.get("problem_solving") is not None else ""])


def rerun(names: list[str], n_users: int) -> None:
    """Run the named people again and merge them into the recorded cohort (messages, results, profiles.csv)."""
    profiles = make_profiles(n_users)
    todo = [p for p in profiles if p["name"] in names]
    if len(todo) != len(names): sys.exit(f"unknown names: {set(names) - {p['name'] for p in todo}}")
    OUT.mkdir(parents=True, exist_ok=True)
    res, log = run_worker(todo, 0, str(OUT))
    old = [json.loads(l) for l in open(SIM / "_messages.jsonl", encoding="utf-8")]
    prefixes = tuple(f"u{p['idx']:02d}-" for p in todo)
    logs = [e for e in old if not str(e.get("page", "")).startswith(prefixes)] + log
    logs.sort(key=lambda e: e["t"])
    with open(SIM / "_messages.jsonl", "w", encoding="utf-8") as fh:
        for e in logs: fh.write(json.dumps(e) + "\n")
    write_replay(SIM / "_replay.jsonl", logs)
    results = [r for r in json.loads((SIM / "_cohort_results.json").read_text(encoding="utf-8")) if r["name"] not in names] + res
    (SIM / "_cohort_results.json").write_text(json.dumps(results, indent=1), encoding="utf-8")
    write_profiles(OUT / "profiles.csv", profiles, results, logs)
    print(f"merged {len(res)} rerun(s): " + ", ".join(f"{r['name']} {r['status']}" for r in res))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--users", type=int, default=50)
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--trial", action="store_true", help="only users with disconnect events, quick length, no outputs")
    ap.add_argument("--rerun", default="", help="comma-separated names: run them again and merge into the recorded cohort")
    ap.add_argument("--thin", action="store_true", help="only rewrite dev/simulate/_replay.jsonl from _messages.jsonl")
    a = ap.parse_args()
    if a.thin:
        return write_replay(SIM / "_replay.jsonl", [json.loads(l) for l in open(SIM / "_messages.jsonl", encoding="utf-8")])
    if a.rerun:
        (SIM / "_cohort_page.html").write_text(PAGE.format(www=WWW.as_uri()), encoding="utf-8")
        return rerun([n.strip() for n in a.rerun.split(",") if n.strip()], a.users)
    (SIM / "_cohort_page.html").write_text(PAGE.format(www=WWW.as_uri()), encoding="utf-8")
    profiles = make_profiles(a.users)
    global OUT
    log_path = SIM / "_messages.jsonl"
    if a.trial:
        seen, trial = set(), []
        for p in profiles:
            if p["event"] != "none" and p["event"] not in seen:
                seen.add(p["event"]); p["length"] = "quick"; p["cats"] = ["r", "git"]; p["event_at"] = 4; trial.append(p)
        profiles = trial
        OUT = SIM / "_trial"
        log_path = OUT / "_messages.jsonl"
    OUT.mkdir(parents=True, exist_ok=True)
    chunks = [profiles[i::a.workers] for i in range(a.workers)]
    results, logs = [], []
    with ProcessPoolExecutor(a.workers) as ex:
        futs = [ex.submit(run_worker, ch, w, str(OUT)) for w, ch in enumerate(chunks) if ch]
        for f in as_completed(futs):
            r, l = f.result(); results += r; logs += l
    logs.sort(key=lambda e: e["t"])
    OUT.mkdir(parents=True, exist_ok=True)
    with open(log_path, "w", encoding="utf-8") as fh:
        for e in logs: fh.write(json.dumps(e) + "\n")
    write_replay(log_path.with_name("_replay.jsonl"), logs)
    write_profiles(OUT / "profiles.csv", profiles, results, logs)
    (OUT / "_cohort_results.json" if a.trial else SIM / "_cohort_results.json").write_text(json.dumps(results, indent=1), encoding="utf-8")
    done = [r for r in results if r["status"] == "finished"]
    print(f"\n{len(done)} finished, {sum(r['status'] == 'abandoned' for r in results)} abandoned, "
          f"{sum(r['status'] == 'error' for r in results)} errors; {len(logs)} messages recorded")
    if any(r["status"] == "error" for r in results):
        for r in results:
            if r["status"] == "error": print("  ERROR", r["name"], r["error"])
        sys.exit(1)


if __name__ == "__main__":
    main()
