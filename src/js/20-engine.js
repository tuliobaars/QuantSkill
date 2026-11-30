/* ==========================================================================
   20-engine.js: grading, psychometrics (3PL IRT + EAP), adaptive selection,
   certainty-based XP, calibration, levels and badges.
   Pure functions, no DOM. Mirrored in R (R/engine.R) for server-side scoring.
   ========================================================================== */
QS.engine = (function () {
  'use strict';

  var LEVELS = [
    { n: 1, key: 'novice', name: 'Novice' },
    { n: 2, key: 'developing', name: 'Developing' },
    { n: 3, key: 'proficient', name: 'Proficient' },
    { n: 4, key: 'advanced', name: 'Advanced' },
    { n: 5, key: 'expert', name: 'Expert' }
  ];
  // Ability (theta, logit scale) thresholds between the 5 levels.
  var CUTS = [-1.0, -0.25, 0.8, 1.5];
  // Level "centres" used for the continuous level value (1.0 – 5.0).
  var CENTRES = [-1.6, -0.625, 0.275, 1.15, 2.0];

  var PRIOR = { mu: 0, sd: 1.25 };

  var CONF = {
    low:  { key: 'low',  label: 'Guess',       short: '×1', gain: 1, loss: 0,  p: 0.45 },
    mid:  { key: 'mid',  label: 'Fairly sure', short: '×2', gain: 2, loss: -2, p: 0.75 },
    high: { key: 'high', label: 'Certain',     short: '×3', gain: 3, loss: -6, p: 0.92 },
    none: { key: 'none', label: "Don't know",  short: '0',  gain: 0, loss: 0,  p: 0 }
  };

  var DIFF_ORDER = ['Easy', 'Moderate', 'Advanced'];
  var DIFF_XP = { Easy: 10, Moderate: 15, Advanced: 20 };
  var LENGTHS = {
    quick:    { key: 'quick',    label: 'Quick',    perCat: 5,  blurb: '≈ 1 min / question' },
    standard: { key: 'standard', label: 'Standard', perCat: 8,  blurb: 'Recommended' },
    deep:     { key: 'deep',     label: 'Deep',     perCat: 12, blurb: 'Most precise' }
  };
  var RANKS = [
    [0, 'Rookie'], [250, 'Apprentice'], [600, 'Practitioner'], [1000, 'Specialist'],
    [1500, 'Expert'], [2200, 'Master'], [3000, 'Legend']
  ];
  // Interview scoring (same scheme as the original "Overall Results" sheet)
  var GRADES = {
    correct: { key: 'correct', label: 'Correct', points: 2, score: 1 },
    partial: { key: 'partial', label: 'Partial', points: 1, score: 0.5 },
    wrong:   { key: 'wrong',   label: 'Wrong',   points: -1, score: 0 },
    skipped: { key: 'skipped', label: 'Skipped', points: 0, score: null }
  };

  // ------------------------------------------------------------------ grading
  function sameSet(a, b) {
    if (a.length !== b.length) return false;
    var s = {}; a.forEach(function (x) { s[x] = 1; });
    return b.every(function (x) { return s[x] === 1; });
  }

  /**
   * Grade a response. `item.answer` is an array of option indices:
   *   single/sjt: [best], multi: [all correct], order: indices in correct order.
   * `response`: {choice} | {choices:[]} | {order:[]} | {dontKnow:true}
   * Returns {score in [0,1], correct (bool), partial (bool)}.
   */
  function grade(item, response) {
    var ans = item.answer || [];
    var score = 0;
    if (!response || response.dontKnow) {
      score = 0;
    } else if (item.type === 'single' || item.type === 'sjt') {
      var ch = response.choice;
      if (item.scores && item.scores.length) score = +item.scores[ch] || 0;
      else score = ch === ans[0] ? 1 : 0;
    } else if (item.type === 'multi') {
      var chosen = (response.choices || []).slice();
      var hits = chosen.filter(function (x) { return ans.indexOf(x) >= 0; }).length;
      var fa = chosen.length - hits;
      score = sameSet(chosen, ans) ? 1 : Math.max(0, (hits - fa) / ans.length);
    } else if (item.type === 'order') {
      var ord = response.order || [];
      var pos = {}; ord.forEach(function (x, i) { pos[x] = i; });
      var n = ans.length, conc = 0, tot = 0;
      for (var i = 0; i < n; i++) for (var j = i + 1; j < n; j++) {
        tot++; if (pos[ans[i]] < pos[ans[j]]) conc++;
      }
      var exact = ord.length === n && ord.every(function (x, k) { return x === ans[k]; });
      score = exact ? 1 : Math.max(0, 2 * (conc / tot) - 1);
    }
    score = Math.round(Math.max(0, Math.min(1, score)) * 1000) / 1000;
    return { score: score, correct: score >= 0.999, partial: score > 0 && score < 0.999 };
  }

  // ---------------------------------------------------------------- IRT (3PL)
  function logistic(x) { return 1 / (1 + Math.exp(-x)); }
  function prob(theta, it) { return it.c + (1 - it.c) * logistic(it.a * (theta - it.b)); }
  function info(theta, it) {
    var p = prob(theta, it), q = 1 - p;
    if (p <= 0 || q <= 0) return 0;
    var r = (p - it.c) / (1 - it.c);
    return it.a * it.a * r * r * (q / p);
  }

  var GRID = (function () { var g = []; for (var t = -4; t <= 4.0001; t += 0.05) g.push(Math.round(t * 100) / 100); return g; })();

  /** Expected-a-posteriori ability estimate; responses: [{a,b,c,score}] (fractional scores allowed). */
  function eap(responses, prior) {
    prior = prior || PRIOR;
    var lp = GRID.map(function (t) {
      var z = (t - prior.mu) / prior.sd, l = -0.5 * z * z;
      for (var k = 0; k < responses.length; k++) {
        var r = responses[k]; if (r.score === null || r.score === undefined) continue;
        var p = Math.min(1 - 1e-9, Math.max(1e-9, prob(t, r)));
        l += r.score * Math.log(p) + (1 - r.score) * Math.log(1 - p);
      }
      return l;
    });
    var mx = Math.max.apply(null, lp), w = lp.map(function (v) { return Math.exp(v - mx); });
    var sw = w.reduce(function (s, v) { return s + v; }, 0), mean = 0;
    for (var i = 0; i < GRID.length; i++) mean += GRID[i] * w[i] / sw;
    var v2 = 0;
    for (var j = 0; j < GRID.length; j++) v2 += (GRID[j] - mean) * (GRID[j] - mean) * w[j] / sw;
    return { theta: round(mean, 3), se: round(Math.sqrt(v2), 3) };
  }

  function levelIndex(theta) { var i = 0; while (i < CUTS.length && theta >= CUTS[i]) i++; return i; }
  function level(theta) { return LEVELS[levelIndex(theta)]; }
  /** Continuous level value 1–5 (for charts and self-vs-measured gaps). */
  function levelValue(theta) {
    if (theta <= CENTRES[0]) return 1;
    if (theta >= CENTRES[4]) return 5;
    for (var i = 0; i < 4; i++) if (theta <= CENTRES[i + 1])
      return round(1 + i + (theta - CENTRES[i]) / (CENTRES[i + 1] - CENTRES[i]), 2);
    return 5;
  }
  /** Domain score: expected % of the category's bank answered correctly without guessing. */
  function domainScore(theta, items) {
    if (!items.length) return 0;
    var s = 0; items.forEach(function (it) { s += logistic(it.a * (theta - it.b)); });
    return Math.round(100 * s / items.length);
  }

  // -------------------------------------------------------- adaptive selection
  /**
   * Choose the next item: the difficulty tier with max Fisher information at the
   * current ability estimate, then the least-used topic, then random.
   */
  function selectNext(pool, answered, rng) {
    var used = {}; answered.forEach(function (r) { used[r.itemId] = 1; });
    var cand = pool.filter(function (it) { return !used[it.id]; });
    if (!cand.length) return null;
    var est = eap(answered).theta;
    var tiers = {};
    cand.forEach(function (it) { (tiers[it.difficulty] = tiers[it.difficulty] || []).push(it); });
    var bestTier = null, bestInfo = -1;
    Object.keys(tiers).forEach(function (d) {
      var m = tiers[d].reduce(function (s, it) { return s + info(est, it); }, 0) / tiers[d].length;
      if (m > bestInfo + 1e-9) { bestInfo = m; bestTier = d; }
    });
    var list = tiers[bestTier];
    var topicUse = {}; answered.forEach(function (r) { topicUse[r.topic] = (topicUse[r.topic] || 0) + 1; });
    var minUse = Math.min.apply(null, list.map(function (it) { return topicUse[it.topic] || 0; }));
    var fresh = list.filter(function (it) { return (topicUse[it.topic] || 0) === minUse; });
    return fresh[Math.floor((rng || Math.random)() * fresh.length)];
  }

  // ------------------------------------------------------------------- XP/CBM
  function xpFor(score, confKey, difficulty, streak) {
    var c = CONF[confKey] || CONF.none, base = DIFF_XP[difficulty] || 10;
    if (confKey === 'none') return 0;
    var xp = base * (score * c.gain + (1 - score) * c.loss);
    if (score >= 0.999 && streak >= 2) xp += 2 * Math.min(streak, 10);
    return Math.round(xp);
  }
  function rank(xp) { var r = RANKS[0][1]; RANKS.forEach(function (x) { if (xp >= x[0]) r = x[1]; }); return r; }
  function nextRank(xp) { for (var i = 0; i < RANKS.length; i++) if (xp < RANKS[i][0]) return { at: RANKS[i][0], name: RANKS[i][1] }; return null; }

  // -------------------------------------------------------------- calibration
  function calibration(resps) {
    var rated = resps.filter(function (r) { return r.confidence && r.confidence !== 'none'; });
    var buckets = {};
    ['low', 'mid', 'high'].forEach(function (k) {
      var rs = rated.filter(function (r) { return r.confidence === k; });
      buckets[k] = { n: rs.length, accuracy: rs.length ? round(mean(rs.map(function (r) { return r.score; })), 3) : null };
    });
    if (!rated.length) return { n: 0, buckets: buckets, overconfidence: null, label: 'Not enough data', brier: null };
    var mc = mean(rated.map(function (r) { return CONF[r.confidence].p; }));
    var ms = mean(rated.map(function (r) { return r.score; }));
    var brier = mean(rated.map(function (r) { var d = CONF[r.confidence].p - r.score; return d * d; }));
    var oc = round(mc - ms, 3);
    var label = rated.length < 5 ? 'Not enough data' : oc > 0.1 ? 'Overconfident' : oc < -0.1 ? 'Underconfident' : 'Well calibrated';
    return { n: rated.length, buckets: buckets, meanConfidence: round(mc, 3), meanScore: round(ms, 3),
      overconfidence: oc, brier: round(brier, 3), label: label,
      dontKnow: resps.filter(function (r) { return r.confidence === 'none'; }).length };
  }

  // ----------------------------------------------------------------- badges
  var BADGES = [
    { id: 'first_steps', name: 'First Steps', desc: 'Completed your first category', icon: 'flag' },
    { id: 'sharpshooter', name: 'Sharpshooter', desc: '≥ 90% accuracy in a category', icon: 'target' },
    { id: 'on_fire', name: 'On Fire', desc: 'A streak of 5 correct answers', icon: 'flame' },
    { id: 'unstoppable', name: 'Unstoppable', desc: 'A streak of 10 correct answers', icon: 'bolt' },
    { id: 'calibrated', name: 'Well Calibrated', desc: 'Confidence matched accuracy (±8 pts)', icon: 'compass' },
    { id: 'honest_mirror', name: 'Honest Mirror', desc: 'Self-ratings within ½ level of measured on average', icon: 'mirror' },
    { id: 'humble', name: 'Never Wrong When Certain', desc: '5+ "Certain" answers, none wrong', icon: 'shield' },
    { id: 'summit', name: 'Summit', desc: 'Reached Expert in a category', icon: 'mountain' },
    { id: 'polymath', name: 'Polymath', desc: 'Proficient or better in 4+ categories', icon: 'hex' },
    { id: 'deep_diver', name: 'Deep Diver', desc: 'Completed a Deep assessment', icon: 'dive' },
    { id: 'completionist', name: 'Completionist', desc: 'Assessed all six categories', icon: 'crown' },
    { id: 'master_r', name: 'R Virtuoso', desc: 'Advanced+ in R', icon: 'cat_r', cat: 'r' },
    { id: 'master_git', name: 'Git Wizard', desc: 'Advanced+ in Git', icon: 'cat_git', cat: 'git' },
    { id: 'master_shiny', name: 'Reactive Architect', desc: 'Advanced+ in Shiny', icon: 'cat_shiny', cat: 'shiny' },
    { id: 'master_tools', name: 'Tool Smith', desc: 'Advanced+ in Internal Tools', icon: 'cat_tools', cat: 'tools' },
    { id: 'master_software', name: 'Craftsperson', desc: 'Advanced+ in Software Engineering', icon: 'cat_software', cat: 'software' },
    { id: 'master_async', name: 'Async Ace', desc: 'Advanced+ in Async Collaboration', icon: 'cat_async', cat: 'async' }
  ];

  function awardBadges(sum, session) {
    var got = [], cats = sum.categories;
    function add(id) { if (got.indexOf(id) < 0) got.push(id); }
    if (cats.length) add('first_steps');
    cats.forEach(function (c) {
      if (c.n >= 5 && c.accuracy >= 0.9) add('sharpshooter');
      if (c.level >= 5) add('summit');
      if (c.level >= 4) add('master_' + c.id);
    });
    if (sum.bestStreak >= 5) add('on_fire');
    if (sum.bestStreak >= 10) add('unstoppable');
    if (sum.calibration.n >= 10 && Math.abs(sum.calibration.overconfidence) <= 0.08) add('calibrated');
    var rated = cats.filter(function (c) { return c.selfRating; });
    if (rated.length >= 2 && mean(rated.map(function (c) { return Math.abs(c.gap); })) <= 0.5) add('honest_mirror');
    var cert = [];
    (session.responses || []).forEach(function (r) { if (r.confidence === 'high') cert.push(r); });
    if (cert.length >= 5 && cert.every(function (r) { return r.score >= 0.999; })) add('humble');
    if (cats.filter(function (c) { return c.level >= 3; }).length >= 4) add('polymath');
    if (session.length === 'deep' && cats.length) add('deep_diver');
    if (cats.length >= 6) add('completionist');
    return got;
  }

  // ---------------------------------------------------------------- summaries
  function groupMean(rs, key) {
    var g = {};
    rs.forEach(function (r) { (g[r[key]] = g[r[key]] || []).push(r.score); });
    return Object.keys(g).map(function (k) { return { key: k, n: g[k].length, mean: round(mean(g[k]), 3) }; });
  }

  /**
   * Summarise an assessment session.
   * bankItemsByCat: {catId: [auto-gradable items with a,b]} (for domain scores)
   */
  function summarize(session, bankItemsByCat, catMeta) {
    var cats = [];
    (session.cats || []).forEach(function (cid) {
      var rs = session.responses.filter(function (r) { return r.cat === cid; });
      if (!rs.length) return;
      var est = eap(rs), lv = level(est.theta);
      var self = session.selfRatings ? session.selfRatings[cid] : null;
      var lvVal = levelValue(est.theta);
      var byD = {};
      DIFF_ORDER.forEach(function (d) {
        var x = rs.filter(function (r) { return r.difficulty === d; });
        byD[d] = { n: x.length, mean: x.length ? round(mean(x.map(function (r) { return r.score; })), 3) : null };
      });
      cats.push({
        id: cid, label: catMeta && catMeta[cid] ? catMeta[cid].label : cid,
        n: rs.length, complete: rs.length >= (session.perCat || rs.length),
        theta: est.theta, se: est.se,
        ciLow: levelValue(est.theta - 1.96 * est.se), ciHigh: levelValue(est.theta + 1.96 * est.se),
        level: lv.n, levelName: lv.name, levelValue: lvVal,
        score: domainScore(est.theta, bankItemsByCat[cid] || []),
        accuracy: round(mean(rs.map(function (r) { return r.score; })), 3),
        correct: rs.filter(function (r) { return r.score >= 0.999; }).length,
        byDifficulty: byD,
        byTopic: groupMean(rs, 'topic').sort(function (a, b) { return a.mean - b.mean; }),
        selfRating: self || null,
        gap: self ? round(self - lvVal, 2) : null,
        gapLevels: self ? self - lv.n : null,
        calibration: calibration(rs),
        xp: rs.reduce(function (s, r) { return s + (r.xp || 0); }, 0),
        timeMs: rs.reduce(function (s, r) { return s + (r.timeMs || 0); }, 0)
      });
    });
    var all = session.responses || [];
    var bestStreak = 0, st = 0;
    all.forEach(function (r) { if (r.score >= 0.999) { st++; bestStreak = Math.max(bestStreak, st); } else st = 0; });
    var xp = Math.max(0, all.reduce(function (s, r) { return s + (r.xp || 0); }, 0));
    var sum = {
      categories: cats,
      overall: cats.length ? {
        score: Math.round(mean(cats.map(function (c) { return c.score; }))),
        levelValue: round(mean(cats.map(function (c) { return c.levelValue; })), 2),
        level: Math.round(mean(cats.map(function (c) { return c.levelValue; }))),
        accuracy: round(mean(all.map(function (r) { return r.score; })), 3),
        n: all.length,
        selfMean: cats.some(function (c) { return c.selfRating; }) ? round(mean(cats.filter(function (c) { return c.selfRating; }).map(function (c) { return c.selfRating; })), 2) : null,
        gapMean: cats.some(function (c) { return c.gap !== null; }) ? round(mean(cats.filter(function (c) { return c.gap !== null; }).map(function (c) { return c.gap; })), 2) : null
      } : null,
      calibration: calibration(all),
      xp: xp, rank: rank(xp), bestStreak: bestStreak,
      timeMs: all.reduce(function (s, r) { return s + (r.timeMs || 0); }, 0)
    };
    sum.badges = awardBadges(sum, session);
    return sum;
  }

  /** Interview (open questions, interviewer-graded) summary per category. */
  function summarizeInterview(iv, itemsById, catMeta) {
    var byCat = {};
    iv.plan.forEach(function (p) {
      var it = itemsById[p.itemId]; if (!it) return;
      var g = iv.grades[p.itemId] || {};
      (byCat[it.cat] = byCat[it.cat] || []).push({ item: it, grade: g.grade || null, notes: g.notes || '' });
    });
    var cats = Object.keys(byCat).map(function (cid) {
      var rows = byCat[cid];
      var graded = rows.filter(function (r) { return r.grade; });
      var valid = graded.filter(function (r) { return r.grade !== 'skipped'; });
      var pts = graded.reduce(function (s, r) { return s + GRADES[r.grade].points; }, 0);
      var resp = valid.map(function (r) { return { a: r.item.a, b: r.item.b, c: 0, score: GRADES[r.grade].score }; });
      var est = resp.length ? eap(resp) : { theta: null, se: null };
      var lv = est.theta === null ? null : level(est.theta);
      var count = function (k) { return graded.filter(function (r) { return r.grade === k; }).length; };
      return {
        id: cid, label: catMeta && catMeta[cid] ? catMeta[cid].label : cid,
        asked: rows.length, graded: graded.length,
        correct: count('correct'), partial: count('partial'), wrong: count('wrong'), skipped: count('skipped'),
        points: pts, maxPoints: 2 * graded.length, validMaxPoints: 2 * valid.length,
        pct: valid.length ? Math.max(0, Math.round(100 * pts / (2 * valid.length))) : null,
        theta: est.theta, se: est.se, level: lv ? lv.n : null, levelName: lv ? lv.name : null,
        levelValue: est.theta === null ? null : levelValue(est.theta), rows: rows
      };
    }).sort(function (a, b) { return (catMeta[a.id] ? catMeta[a.id].order : 9) - (catMeta[b.id] ? catMeta[b.id].order : 9); });
    var tp = cats.reduce(function (s, c) { return s + c.points; }, 0);
    var tv = cats.reduce(function (s, c) { return s + c.validMaxPoints; }, 0);
    var tm = cats.reduce(function (s, c) { return s + c.maxPoints; }, 0);
    return { categories: cats, totalPoints: tp, totalMax: tm, totalValidMax: tv,
      pct: tv ? Math.max(0, Math.round(100 * tp / tv)) : null };
  }

  // ------------------------------------------------------------------ helpers
  function mean(a) { return a.length ? a.reduce(function (s, v) { return s + v; }, 0) / a.length : 0; }
  function round(x, d) { var m = Math.pow(10, d || 0); return Math.round(x * m) / m; }

  return {
    LEVELS: LEVELS, CUTS: CUTS, CONF: CONF, DIFF_ORDER: DIFF_ORDER, DIFF_XP: DIFF_XP, LENGTHS: LENGTHS,
    RANKS: RANKS, BADGES: BADGES, GRADES: GRADES, PRIOR: PRIOR,
    grade: grade, prob: prob, info: info, eap: eap, level: level, levelIndex: levelIndex,
    levelValue: levelValue, domainScore: domainScore, selectNext: selectNext, xpFor: xpFor,
    rank: rank, nextRank: nextRank, calibration: calibration, summarize: summarize,
    summarizeInterview: summarizeInterview, awardBadges: awardBadges, mean: mean, round: round
  };
})();
