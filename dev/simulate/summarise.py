"""Write examples/simulated-cohort/README.md from the simulation ground truth and the admin exports."""
import csv, json, statistics as st
from collections import Counter, defaultdict
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "examples" / "simulated-cohort"
prof = {r["name"]: r for r in csv.DictReader(open(OUT / "profiles.csv", encoding="utf-8"))}
res = list(csv.DictReader(open(OUT / "admin-exports" / "results_long.csv", encoding="utf-8")))
ses = list(csv.DictReader(open(OUT / "admin-exports" / "sessions.csv", encoding="utf-8")))
aud = list(csv.DictReader(open(OUT / "admin-exports" / "audit_log.csv", encoding="utf-8")))
f = lambda x: float(x) if x not in ("", "NA", None) else None
names = sorted({r["name"] for r in res})
pairs = [(f(prof[r["name"]][f"true_score_{r['category']}"]), f(r["score"])) for r in res]
pairs = [p for p in pairs if None not in p]
err = [abs(a - b) for a, b in pairs]
corr = st.correlation([a for a, _ in pairs], [b for _, b in pairs])
inside = sum(1 for r in res if None not in (f(r["ci_low"]), f(r["ci_high"]))
             and f(r["ci_low"]) - 0.05 <= f(prof[r["name"]][f"true_score_{r['category']}"]) <= f(r["ci_high"]) + 0.05)
ps = {r["name"]: f(r["problem_solving"]) for r in res if f(r["problem_solving"]) is not None}
n_resp = sum(1 for _ in open(OUT / "admin-exports" / "responses.csv", encoding="utf-8")) - 1
n_scn = sum(1 for r in csv.DictReader(open(OUT / "admin-exports" / "responses.csv", encoding="utf-8")) if r["type"] == "scenario")
lines = ["# Simulated cohort: 50 people, 10 teams, 12 skill areas", "",
         "Synthetic people (names are invented) who took the assessment **in Shiny mode**: the real front-end in Chromium, "
         "and every message replayed through the real R server code (`qs_handle()`), so `server-results/` is exactly what "
         "the app writes on a server. All scores are on the 0-10 scale (levels are two-point bands: Novice 0-2, "
         "Developing 2-4, Proficient 4-6, Advanced 6-8, Expert 8-10). Regenerate with `dev/simulate/` (see the package README).", "",
         "| | |", "|---|---|",
         f"| People | {len(prof)} in {len({p['team'] for p in prof.values()})} teams |",
         f"| Finished assessments | {len(names)} (all verified by the server: {all(r['verified'] == 'TRUE' for r in res)}) |",
         f"| Still in progress (abandoned) | {sum(s['status'] == 'in_progress' for s in ses)} (resumable with their code, see `admin-exports/sessions.csv`) |",
         f"| Graded answers | {n_resp}, of which {n_scn} multi-step scenarios |",
         f"| Disconnects / reconnections / device switches | {sum(a['event'] == 'disconnect' for a in aud)} / {sum(a['event'] == 'attach' for a in aud)} / {sum(a['event'] == 'resume' for a in aud)} |",
         f"| PDF reports | {len(list((OUT / 'reports').rglob('*.pdf')))} individual (`reports/<team>/`), {len(list((OUT / 'team-reports').glob('*.pdf')))} team (`team-reports/`) |",
         f"| Measurement check | true vs measured score: r = {corr:.2f}, mean abs. error {st.mean(err):.2f} points, "
         f"{100 * sum(e <= 2 for e in err) / len(err):.0f}% within 2 points, true score inside the reported range {100 * inside / len(res):.0f}% |",
         f"| Problem-solving score | {len(ps)} people, mean {st.mean(ps.values()):.1f} / 10 (range {min(ps.values()):.1f}-{max(ps.values()):.1f}) |",
         "", "## By team", "", "| Team | Finished | Self-rating | Measured | Gap (self - measured) | Overrated by 1+ point | Problem solving |",
         "|---|---|---|---|---|---|---|"]
by = defaultdict(list)
for r in res: by[r["team"]].append(r)
for team in sorted(by):
    rs = by[team]; selfs = [f(r["self_rating"]) for r in rs if f(r["self_rating"]) is not None]; meas = [f(r["score"]) for r in rs]
    gaps = [f(r["gap"]) for r in rs if f(r["gap"]) is not None]
    pst = [ps[n] for n in {r["name"] for r in rs} if n in ps]
    lines.append(f"| {team} | {len({r['name'] for r in rs})} | {st.mean(selfs):.1f} | {st.mean(meas):.1f} | {st.mean(gaps):+.1f} | "
                 f"{100 * sum(g >= 1 for g in gaps) / len(gaps):.0f}% | {st.mean(pst):.1f} |")
lines += ["", "## By area", "", "| Area | People | Measured (mean) | Self-rating (mean) | Gap |", "|---|---|---|---|---|"]
ba = defaultdict(list)
for r in res: ba[r["category"]].append(r)
cats = json.loads((ROOT / "inst" / "extdata" / "categories.json").read_text(encoding="utf-8"))
for c in sorted(cats, key=lambda c: c["order"]):
    cat, rs = c["label"], ba.get(c["category_id"], [])
    if not rs: continue
    lines.append(f"| {cat} | {len(rs)} | {st.mean(f(r['score']) for r in rs):.1f} | "
                 f"{st.mean(f(r['self_rating']) for r in rs if f(r['self_rating']) is not None):.1f} | "
                 f"{st.mean(f(r['gap']) for r in rs if f(r['gap']) is not None):+.1f} |")
lines += ["", "## By behaviour (persona)", "", "| Persona | People | Mean gap | Calibration labels |", "|---|---|---|---|"]
bp = defaultdict(list)
for n in names: bp[prof[n]["persona"]].append(n)
cal = {r["name"]: r["calibration"] for r in res}
for p, ns in sorted(bp.items()):
    g = [f(r["gap"]) for r in res if r["name"] in ns and f(r["gap"]) is not None]
    lines.append(f"| {p} | {len(ns)} | {st.mean(g):+.1f} | {', '.join(f'{k} {v}' for k, v in Counter(cal[n] for n in ns).most_common())} |")
lines += ["", "## Connection events", "", "| Person | Event | Outcome |", "|---|---|---|"]
sess_by_name = {s["name"]: s for s in ses}
for n, p in sorted(prof.items()):
    if p["event"] == "none": continue
    s = sess_by_name.get(n, {})
    lines.append(f"| {n} | {p['event'].replace('_', ' ')} after {p['event_after_answers']} answers | {s.get('status', '?')}, {s.get('answered', '?')}/{s.get('planned', '?')} answers, {s.get('connections', '?')} connections, verified: {s.get('verified', '')} |")
lines += ["", "Events: *reload* = page closed and reopened (new Shiny session, same browser); *switch* = continued on another "
          "device with the resume code; *switch stale* = the last checkpoint never reached the server before switching "
          "(the answer is recovered from the server's log); *blip* = network drop and reconnection; *abandon* = never came back.",
          "", "## Folder contents", "",
          "- `server-results/`: the app's results folder as written on the server (sessions, completed results, PDFs, responses.csv, audit.log)",
          "- `admin-exports/`: what `qs_results()` (long and wide), `qs_sessions()`, `qs_responses()` and `qs_audit()` return, as CSV",
          "- `archive/`: the `.tar.gz` produced by `qs_archive()` (also downloadable by admins from the Team page)",
          "- `reports/<team>/`: the PDF each person downloaded; `team-reports/`: team PDFs from the Team page",
          "- `profiles.csv`: ground truth of the simulation (true 0-10 score per area, persona, self-ratings, events, measured scores)"]
(OUT / "README.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
print("\n".join(lines[:16]))
