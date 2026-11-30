// Generate tests/testthat/fixtures/engine_cases.json with the JS engine (the R engine must reproduce them).
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..', '..');
global.window = {}; global.document = {};
const src = f => fs.readFileSync(path.join(root, 'srcjs/js', f), 'utf8');
(0, eval)(src('00-core.js')); (0, eval)(src('20-engine.js'));
const Q = global.window.QuantSkill, E = Q.engine, U = Q.util;
const rng = U.mulberry32(99), ri = n => Math.floor(rng() * n);
const grade = [];
for (let i = 0; i < 400; i++) {
  const type = ['single', 'multi', 'order', 'sjt'][i % 4], n = 2 + ri(5), idx = [...Array(n).keys()];
  let answer, scores = null, response;
  if (type === 'single') { answer = [ri(n)]; response = rng() < 0.1 ? { dontKnow: true } : { choice: ri(n) }; }
  if (type === 'sjt') { scores = idx.map(() => [0, 0.25, 0.5, 1][ri(4)]); scores[ri(n)] = 1; answer = [scores.indexOf(1)]; response = { choice: ri(n) }; }
  if (type === 'multi') { answer = U.shuffle(idx, rng).slice(0, 1 + ri(n - 1)).sort(); response = { choices: U.shuffle(idx, rng).slice(0, ri(n + 1)) }; }
  if (type === 'order') { answer = U.shuffle(idx, rng); response = { order: rng() < 0.2 ? answer.slice() : U.shuffle(idx, rng) }; }
  grade.push({ type, answer, scores, response, expected: E.grade({ type, answer, scores }, response).score });
}
// Multi-step scenarios: each step is a best-option or a partial-credit (scores) decision; -1 = "I don't know".
const scenario = [];
for (let i = 0; i < 120; i++) {
  const k = 2 + ri(3), answer = [], steps = [];
  for (let j = 0; j < k; j++) {
    const n = 3 + ri(2);
    if (rng() < 0.4) { const sc = [...Array(n)].map(() => [0, 0.25, 0.5, 0.75][ri(4)]); const b = ri(n); sc[b] = 1; answer.push({ best: b, scores: sc, explanation: null }); }
    else answer.push({ best: ri(n), scores: null, explanation: null });
    steps.push(rng() < 0.1 ? -1 : ri(n));
  }
  const response = rng() < 0.05 ? { dontKnow: true } : { steps: rng() < 0.1 ? steps.slice(0, k - 1) : steps };
  const g = E.grade({ type: 'scenario', answer }, response);
  scenario.push({ answer, response, expected: g.score, steps: g.steps || [] });
}
const eap = [];
for (let i = 0; i < 60; i++) {
  const k = 1 + ri(12), rs = [];
  for (let j = 0; j < k; j++) rs.push({ a: [1.1, 1.3, 1.5, 1.7][ri(4)], b: [-1.25, 0, 1.25, 0.4][ri(4)], c: [0, 0.05, 0.2, 0.25][ri(4)], score: [0, 1, 0.5, 1, 0][ri(5)] });
  const e = E.eap(rs);
  eap.push({ a: rs.map(r => r.a), b: rs.map(r => r.b), c: rs.map(r => r.c), score: rs.map(r => r.score),
    theta: e.theta, se: e.se, level: E.level(e.theta).n, levelValue: E.levelValue(e.theta), domain: E.domainScore(e.theta, rs),
    score10: E.score10(e.theta), band: E.band(E.score10(e.theta)).n });
}
// The 0-10 scale on a fine grid of abilities, including the knots and values that round at .x5.
const scale = [];
for (let t = -3; t <= 3.0001; t += 0.0125) { const th = Math.round(t * 10000) / 10000; scale.push({ theta: th, score: E.score10(th), band: E.band(E.score10(th)).n }); }
fs.writeFileSync(path.join(root, 'tests/testthat/fixtures/engine_cases.json'), JSON.stringify({ generatedBy: 'srcjs/js/20-engine.js', grade, scenario, eap, scale }));
console.log('fixtures:', grade.length, 'grading cases,', scenario.length, 'scenario cases,', eap.length, 'EAP cases,', scale.length, 'scale points');
