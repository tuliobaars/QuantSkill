// Generate synthetic (clearly fake) assessment results using the real engine + bank.
// Usage: node dev/tests/simulate_team.cjs [n_people] [outdir]
const fs = require('fs'), path = require('path');
global.window = {}; global.document = {};
const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'srcjs', 'js', f), 'utf8');
eval(src('00-core.js')); eval(src('10-bank.js')); eval(src('20-engine.js'));
const Q = global.window.QuantSkill, E = Q.engine, U = Q.util;
const bundle = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'inst', 'extdata', 'question_bank.json'), 'utf8'));
const bank = new Q.Bank(bundle);
const N = +(process.argv[2] || 12), out = process.argv[3] || path.join(__dirname, '..', '..', 'examples', 'demo-results');
const rng = U.mulberry32(20260101);
const gauss = () => { let u = 0, v = 0; while (!u) u = rng(); while (!v) v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const teams = ['Biostatistics', 'Statistical Programming', 'Data Science'];
fs.mkdirSync(out, { recursive: true });
for (let p = 0; p < N; p++) {
  const general = gauss() * 0.7, bias = 0.4 + rng() * 1.2 - (general > 0.6 ? 0.5 : 0); // less skilled -> more inflated
  const sess = { id: 'demo-' + (p + 1), schema: 'quantskill/result@2', app: Q.version, bankVersion: bank.version, mode: 'html',
    user: { name: 'Demo Person ' + String(p + 1).padStart(2, '0'), email: '', team: teams[p % 3] }, cats: bank.categories.map(c => c.id),
    length: 'standard', perCat: 8, selfRatings: {}, responses: [], startedAt: Date.UTC(2026, 0, 5 + p), seed: p };
  for (const c of bank.categories) {
    const theta = general + gauss() * 0.6 + (c.id === 'async' ? 0.3 : c.id === 'tools' ? -0.3 : 0);
    // self-rating on the 0-10 scale: the true score plus a personal bias (less skilled people inflate more)
    sess.selfRatings[c.id] = Math.max(0, Math.min(10, Math.round(E.score10(theta) + 1.5 * bias + gauss() * 0.8)));
    const pool = bank.auto(c.id), ans = [];
    for (let i = 0; i < 8; i++) {
      // like the app: a multi-step scenario half-way through the area, and a problem-solving item if none yet
      const asked = ans.some(r => r.ps), hasScn = pool.some(it => it.type === 'scenario');
      const prefer = i === 4 && hasScn && !ans.some(r => r.type === 'scenario') ? (it => it.type === 'scenario')
        : !asked && (i === 4 || i === 7) ? (it => !!it.ps) : null;
      const it = E.selectNext(pool, ans, rng, prefer ? { prefer } : undefined); if (!it) break;
      const p3 = E.prob(theta, it);
      let score, steps = null;
      if (it.type === 'scenario') {
        const st = it.steps.map(() => (rng() < p3 ? 1 : 0));
        score = Math.round(1000 * st.reduce((a, v) => a + v, 0) / st.length) / 1000;
        steps = it.steps.map((x, k) => ({ prompt: x.prompt, yours: st[k] ? x.options[it.answer[k].best] : 'another option',
          best: x.options[it.answer[k].best], score: st[k], explanation: it.answer[k].explanation || '' }));
      } else score = rng() < p3 ? 1 : 0;
      const conf = p3 > 0.8 + bias * 0.1 ? 'high' : p3 > 0.55 - bias * 0.2 ? 'mid' : 'low';
      const rec = { itemId: it.id, cat: c.id, topic: it.topic, difficulty: it.difficulty, type: it.type, a: it.a, b: it.b, c: it.c,
        score, correct: score === 1, partial: score > 0 && score < 1, confidence: conf, xp: E.xpFor(score, conf, it.difficulty, 0), timeMs: 20000 + rng() * 40000,
        prompt: it.prompt, code: it.code, lang: it.lang, yourAnswer: score ? 'correct option' : 'other option', correctAnswer: '', explanation: it.explanation,
        ps: it.ps || '' };
      if (steps) rec.steps = steps;
      ans.push(rec);
    }
    sess.responses.push(...ans);
  }
  sess.finishedAt = sess.startedAt + 25 * 60000;
  const summary = E.summarize(sess, bank.autoByCat(), bank.cat);
  const res = { schema: 'quantskill/result@2', app: Q.version, bankVersion: bank.version, mode: 'html', modeLabel: 'Synthetic demo', session: sess, summary, demo: true };
  fs.writeFileSync(path.join(out, `demo_person_${String(p + 1).padStart(2, '0')}.json`), JSON.stringify(res));
}
console.log(`wrote ${N} synthetic results to ${out}`);
