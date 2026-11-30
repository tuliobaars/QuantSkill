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
  // Interview scoring: each answer is rated 0-5 against the expected response (skipped answers are excluded).
  // Area and overall interview scores are 2 x the mean rating, i.e. on the same 0-10 scale as the assessment.
  var RUBRIC = [
    { v: 0, label: 'No answer', desc: 'No answer, or wrong' },
    { v: 1, label: 'Major gaps', desc: 'A few relevant words, major misconceptions' },
    { v: 2, label: 'Partial', desc: 'Some key points, important gaps' },
    { v: 3, label: 'Adequate', desc: 'Most key points, minor gaps' },
    { v: 4, label: 'Good', desc: 'All key points, clearly explained' },
    { v: 5, label: 'Excellent', desc: 'Complete, with depth or examples beyond the expected answer' }
  ];
  // Ratings recorded before v2.3 used correct / partial / wrong / skipped.
  var LEGACY_GRADES = { correct: 5, partial: 2.5, wrong: 0 };
  /** Numeric 0-5 rating of an interview grade record, or null when skipped / not graded. */
  function ivRating(g) {
    if (!g || g.skipped || g.grade === 'skipped') return null;
    if (typeof g.score === 'number') return g.score;
    if (g.grade !== undefined && g.grade !== null && LEGACY_GRADES[g.grade] !== undefined) return LEGACY_GRADES[g.grade];
    return null;
  }
  function ivIsGraded(g) { return !!g && (g.skipped || g.grade === 'skipped' || ivRating(g) !== null); }

  // ------------------------------------------------------------------ grading
  function sameSet(a, b) {
    if (a.length !== b.length) return false;
    var s = {}; a.forEach(function (x) { s[x] = 1; });
    return b.every(function (x) { return s[x] === 1; });
  }

  /**
   * Grade a response. `item.answer` is an array of option indices:
   *   single/sjt: [best], multi: [all correct], order: indices in correct order.
   *   scenario: one key per step, [{best, scores|null, explanation}].
   * `response`: {choice} | {choices:[]} | {order:[]} | {steps:[choice, ...]} | {dontKnow:true}
   * Returns {score in [0,1], correct (bool), partial (bool)} (+ steps: per-step scores for scenarios).
   */
  function gradeStep(key, ch) {
    if (ch === null || ch === undefined || ch < 0) return 0;
    if (key.scores && key.scores.length) return +key.scores[ch] || 0;
    return ch === key.best ? 1 : 0;
  }
  function grade(item, response) {
    var ans = item.answer || [];
    var score = 0, steps = null;
    if (item.type === 'scenario') {
      var chosen = response && !response.dontKnow ? (response.steps || []) : [];
      steps = ans.map(function (key, k) { return Math.round(gradeStep(key, chosen[k]) * 1000) / 1000; });
      score = steps.length ? mean(steps) : 0;
    } else if (!response || response.dontKnow) {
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
    var out = { score: score, correct: score >= 0.999, partial: score > 0 && score < 0.999 };
    if (steps) out.steps = steps;
    return out;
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
  // ------------------------------------------------------ numeric 0-10 scale
  // Ability (theta) -> score 0-10, piecewise linear. The five levels are two-point bands
  // (Novice 0-2, Developing 2-4, Proficient 4-6, Advanced 6-8, Expert 8-10) whose edges are
  // exactly the level cut-points above, so the score and the level always agree.
  var SCALE = [[-2.5, 0], [-1.0, 2], [-0.25, 4], [0.8, 6], [1.5, 8], [2.5, 10]];
  function score10(theta) {
    if (theta === null || theta === undefined || isNaN(theta)) return null;
    if (theta <= SCALE[0][0]) return 0;
    if (theta >= SCALE[SCALE.length - 1][0]) return 10;
    for (var i = 0; i < SCALE.length - 1; i++) {
      var a = SCALE[i], b = SCALE[i + 1];
      if (theta <= b[0]) return round(a[1] + (theta - a[0]) / (b[0] - a[0]) * (b[1] - a[1]), 1);
    }
    return 10;
  }
  /** The level band (LEVELS entry) of a 0-10 score. */
  function band(score) { return LEVELS[Math.max(0, Math.min(4, Math.floor(score / 2 + 1e-9)))]; }
  /** Self-ratings before v2.3 were levels 1-5; on the 0-10 scale they sit in the middle of their band. */
  function legacySelf(v) { return v === null || v === undefined ? null : 2 * v - 1; }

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
   * opts.prefer(item): optional predicate; when some unused items match it, only those are considered
   * (used to make sure every area includes a problem-solving item).
   */
  function selectNext(pool, answered, rng, opts) {
    var used = {}; answered.forEach(function (r) { used[r.itemId] = 1; });
    var cand = pool.filter(function (it) { return !used[it.id]; });
    if (!cand.length) return null;
    if (opts && opts.prefer) {
      var pref = cand.filter(opts.prefer);
      if (pref.length) cand = pref;
    }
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
    { id: 'honest_mirror', name: 'Honest Mirror', desc: 'Self-ratings within 1 point of measured on average', icon: 'mirror' },
    { id: 'humble', name: 'Never Wrong When Certain', desc: '5+ "Certain" answers, none wrong', icon: 'shield' },
    { id: 'summit', name: 'Summit', desc: 'Scored 8+ (Expert) in an area', icon: 'mountain' },
    { id: 'polymath', name: 'Polymath', desc: 'Scored 4+ (Proficient) in 4+ areas', icon: 'hex' },
    { id: 'problem_solver', name: 'Problem Solver', desc: 'Scored 7+ on problem-solving items', icon: 'compass' },
    { id: 'deep_diver', name: 'Deep Diver', desc: 'Completed a Deep assessment', icon: 'dive' },
    { id: 'completionist', name: 'Completionist', desc: 'Assessed every skill area', icon: 'crown' },
    { id: 'master_r', name: 'R Virtuoso', desc: 'Scored 6+ in R', icon: 'cat_r', cat: 'r' },
    { id: 'master_git', name: 'Git Wizard', desc: 'Scored 6+ in Git', icon: 'cat_git', cat: 'git' },
    { id: 'master_shiny', name: 'Reactive Architect', desc: 'Scored 6+ in Shiny', icon: 'cat_shiny', cat: 'shiny' },
    { id: 'master_tools', name: 'Tool Smith', desc: 'Scored 6+ in Internal Tools', icon: 'cat_tools', cat: 'tools' },
    { id: 'master_software', name: 'Craftsperson', desc: 'Scored 6+ in Software Engineering', icon: 'cat_software', cat: 'software' },
    { id: 'master_async', name: 'Async Ace', desc: 'Scored 6+ in Async Collaboration', icon: 'cat_async', cat: 'async' },
    { id: 'master_sas', name: 'Macro Maestro', desc: 'Scored 6+ in SAS', icon: 'cat_sas', cat: 'sas' },
    { id: 'master_cdisc', name: 'Standards Keeper', desc: 'Scored 6+ in CDISC Standards', icon: 'cat_cdisc', cat: 'cdisc' },
    { id: 'master_clinical', name: 'Trialist', desc: 'Scored 6+ in Clinical Trials', icon: 'cat_clinical', cat: 'clinical' },
    { id: 'master_phases', name: 'Pipeline Navigator', desc: 'Scored 6+ in Trial Phases I–IV', icon: 'cat_phases', cat: 'phases' },
    { id: 'master_pkpd', name: 'Curve Reader', desc: 'Scored 6+ in PK/PD', icon: 'cat_pkpd', cat: 'pkpd' },
    { id: 'master_ich', name: 'Guideline Guru', desc: 'Scored 6+ in ICH Guidelines', icon: 'cat_ich', cat: 'ich' }
  ];

  /** nAreas: number of skill areas in the bank (for Completionist); defaults to 6 for old callers. */
  function awardBadges(sum, session, nAreas) {
    var got = [], cats = sum.categories;
    function add(id) { if (got.indexOf(id) < 0) got.push(id); }
    if (cats.length) add('first_steps');
    cats.forEach(function (c) {
      if (c.n >= 5 && c.accuracy >= 0.9) add('sharpshooter');
      if (c.score >= 8) add('summit');
      if (c.score >= 6) add('master_' + c.id);
    });
    if (sum.problemSolving && sum.problemSolving.n >= 3 && sum.problemSolving.score >= 7) add('problem_solver');
    if (sum.bestStreak >= 5) add('on_fire');
    if (sum.bestStreak >= 10) add('unstoppable');
    if (sum.calibration.n >= 10 && Math.abs(sum.calibration.overconfidence) <= 0.08) add('calibrated');
    var rated = cats.filter(function (c) { return c.selfRating !== null && c.selfRating !== undefined; });
    if (rated.length >= 2 && mean(rated.map(function (c) { return Math.abs(c.gap); })) <= 1.0) add('honest_mirror');
    var cert = [];
    (session.responses || []).forEach(function (r) { if (r.confidence === 'high') cert.push(r); });
    if (cert.length >= 5 && cert.every(function (r) { return r.score >= 0.999; })) add('humble');
    if (cats.filter(function (c) { return c.score >= 4; }).length >= 4) add('polymath');
    if (session.length === 'deep' && cats.length) add('deep_diver');
    if (cats.length >= (nAreas || 6)) add('completionist');
    return got;
  }

  // ---------------------------------------------------------------- summaries
  function groupMean(rs, key) {
    var g = {};
    rs.forEach(function (r) { (g[r[key]] = g[r[key]] || []).push(r.score); });
    return Object.keys(g).map(function (k) { return { key: k, n: g[k].length, mean: round(mean(g[k]), 3) }; });
  }

  /** Score a set of graded responses: ability, 0-10 score with 95% range and level band. */
  function scoreOf(rs) {
    var est = eap(rs), sc = score10(est.theta), b = band(sc);
    return { theta: est.theta, se: est.se, score: sc, ciLow: score10(est.theta - 1.96 * est.se),
      ciHigh: score10(est.theta + 1.96 * est.se), level: b.n, levelName: b.name };
  }
  var PS_FACETS = {
    errors: 'Reading error messages and logs',
    ambiguity: 'Ambiguous or outdated instructions',
    recovery: 'Conflicts and recovery',
    troubleshooting: 'Systematic troubleshooting'
  };

  /**
   * Summarise an assessment session. Scores are on a 0-10 scale (see score10()); self-ratings too.
   * bankItemsByCat: {catId: [auto-gradable items with a,b]} (for the bank coverage percentage)
   */
  function summarize(session, bankItemsByCat, catMeta) {
    var cats = [];
    var isSet = function (v) { return v !== null && v !== undefined && v !== ''; };
    (session.cats || []).forEach(function (cid) {
      var rs = session.responses.filter(function (r) { return r.cat === cid; });
      if (!rs.length) return;
      var sc = scoreOf(rs);
      var self = session.selfRatings && isSet(session.selfRatings[cid]) ? +session.selfRatings[cid] : null;
      var byD = {};
      DIFF_ORDER.forEach(function (d) {
        var x = rs.filter(function (r) { return r.difficulty === d; });
        byD[d] = { n: x.length, mean: x.length ? round(mean(x.map(function (r) { return r.score; })), 3) : null };
      });
      cats.push({
        id: cid, label: catMeta && catMeta[cid] ? catMeta[cid].label : cid,
        n: rs.length, complete: rs.length >= (session.perCat || rs.length),
        theta: sc.theta, se: sc.se, score: sc.score, ciLow: sc.ciLow, ciHigh: sc.ciHigh,
        level: sc.level, levelName: sc.levelName,
        bankPct: domainScore(sc.theta, bankItemsByCat[cid] || []),
        accuracy: round(mean(rs.map(function (r) { return r.score; })), 3),
        correct: rs.filter(function (r) { return r.score >= 0.999; }).length,
        byDifficulty: byD,
        byTopic: groupMean(rs, 'topic').sort(function (a, b) { return a.mean - b.mean; }),
        selfRating: self,
        gap: self === null ? null : round(self - sc.score, 1),
        calibration: calibration(rs),
        xp: rs.reduce(function (s, r) { return s + (r.xp || 0); }, 0),
        timeMs: rs.reduce(function (s, r) { return s + (r.timeMs || 0); }, 0)
      });
    });
    var all = session.responses || [];
    var bestStreak = 0, st = 0;
    all.forEach(function (r) { if (r.score >= 0.999) { st++; bestStreak = Math.max(bestStreak, st); } else st = 0; });
    var xp = Math.max(0, all.reduce(function (s, r) { return s + (r.xp || 0); }, 0));
    var rated = cats.filter(function (c) { return c.selfRating !== null; });
    var overallScore = cats.length ? round(mean(cats.map(function (c) { return c.score; })), 1) : null;
    // Problem solving: items tagged ps (error messages, ambiguity, recovery, troubleshooting) across all areas.
    var ps = all.filter(function (r) { return r.ps; });
    var problemSolving = null;
    if (ps.length) {
      var pss = scoreOf(ps), facets = groupMean(ps, 'ps');
      problemSolving = { n: ps.length, score: pss.score, ciLow: pss.ciLow, ciHigh: pss.ciHigh, level: pss.level, levelName: pss.levelName,
        accuracy: round(mean(ps.map(function (r) { return r.score; })), 3),
        facets: facets.map(function (f) { return { key: f.key, label: PS_FACETS[f.key] || f.key, n: f.n, mean: f.mean }; }) };
    }
    var sum = {
      scale: '0-10',
      categories: cats,
      overall: cats.length ? {
        score: overallScore, level: band(overallScore).n, levelName: band(overallScore).name,
        accuracy: round(mean(all.map(function (r) { return r.score; })), 3),
        n: all.length,
        selfMean: rated.length ? round(mean(rated.map(function (c) { return c.selfRating; })), 1) : null,
        gapMean: rated.length ? round(mean(rated.map(function (c) { return c.gap; })), 1) : null
      } : null,
      problemSolving: problemSolving,
      calibration: calibration(all),
      xp: xp, rank: rank(xp), bestStreak: bestStreak,
      timeMs: all.reduce(function (s, r) { return s + (r.timeMs || 0); }, 0)
    };
    sum.badges = awardBadges(sum, session, catMeta ? Object.keys(catMeta).length : 0);
    return sum;
  }

  /**
   * Bring a result recorded before v2.3 (levels 1-5, self-ratings 1-5, skill score 0-100) to the 0-10 scale.
   * Scores are recomputed exactly from the stored ability estimates. Returns the same object (upgraded in place).
   */
  function upgradeResult(result) {
    var S = result && result.summary;
    if (!S || S.scale === '0-10') return result;
    (S.categories || []).forEach(function (c) {
      var hasTheta = c.theta !== null && c.theta !== undefined;
      var sc = hasTheta ? score10(c.theta) : (c.levelValue ? round(2 * c.levelValue - 1, 1) : 0);
      c.bankPct = c.score;
      c.score = sc;
      c.ciLow = hasTheta && c.se !== undefined ? score10(c.theta - 1.96 * c.se) : sc;
      c.ciHigh = hasTheta && c.se !== undefined ? score10(c.theta + 1.96 * c.se) : sc;
      var b = band(sc); c.level = b.n; c.levelName = b.name;
      c.selfRating = c.selfRating ? legacySelf(c.selfRating) : null;
      c.gap = c.selfRating === null ? null : round(c.selfRating - sc, 1);
      delete c.levelValue; delete c.gapLevels;
    });
    var cats = S.categories || [], rated = cats.filter(function (c) { return c.selfRating !== null; });
    if (S.overall) {
      var os = cats.length ? round(mean(cats.map(function (c) { return c.score; })), 1) : 0;
      S.overall.score = os; S.overall.level = band(os).n; S.overall.levelName = band(os).name;
      S.overall.selfMean = rated.length ? round(mean(rated.map(function (c) { return c.selfRating; })), 1) : null;
      S.overall.gapMean = rated.length ? round(mean(rated.map(function (c) { return c.gap; })), 1) : null;
      delete S.overall.levelValue;
    }
    S.problemSolving = S.problemSolving || null;
    S.scale = '0-10'; S.upgradedFrom = 'levels 1-5';
    var sess = result.session;
    if (sess && sess.selfRatings && sess.selfScale !== 10) {
      Object.keys(sess.selfRatings).forEach(function (k) { sess.selfRatings[k] = legacySelf(sess.selfRatings[k]); });
      sess.selfScale = 10;
    }
    return result;
  }

  /** Interview (open questions, rated 0-5 by the interviewer) summary per category, on the 0-10 scale. */
  function summarizeInterview(iv, itemsById, catMeta) {
    var byCat = {};
    iv.plan.forEach(function (p) {
      var it = itemsById[p.itemId]; if (!it) return;
      var g = iv.grades[p.itemId] || {};
      (byCat[it.cat] = byCat[it.cat] || []).push({ item: it, rating: ivRating(g), graded: ivIsGraded(g), skipped: !!(g.skipped || g.grade === 'skipped'), notes: g.notes || '' });
    });
    var allRatings = [];
    var cats = Object.keys(byCat).map(function (cid) {
      var rows = byCat[cid];
      var rated = rows.filter(function (r) { return r.rating !== null; }).map(function (r) { return r.rating; });
      allRatings = allRatings.concat(rated);
      var m = rated.length ? mean(rated) : null, sc = m === null ? null : round(2 * m, 1);
      var dist = [0, 0, 0, 0, 0, 0]; rated.forEach(function (v) { dist[Math.max(0, Math.min(5, Math.round(v)))]++; });
      return {
        id: cid, label: catMeta && catMeta[cid] ? catMeta[cid].label : cid,
        asked: rows.length, graded: rows.filter(function (r) { return r.graded; }).length, rated: rated.length,
        skipped: rows.filter(function (r) { return r.skipped; }).length,
        meanRating: m === null ? null : round(m, 2), score: sc, distribution: dist,
        level: sc === null ? null : band(sc).n, levelName: sc === null ? null : band(sc).name, rows: rows
      };
    }).sort(function (a, b) { return (catMeta[a.id] ? catMeta[a.id].order : 9) - (catMeta[b.id] ? catMeta[b.id].order : 9); });
    var om = allRatings.length ? mean(allRatings) : null, os = om === null ? null : round(2 * om, 1);
    return { scale: '0-10', categories: cats, rated: allRatings.length, meanRating: om === null ? null : round(om, 2),
      score: os, level: os === null ? null : band(os).n, levelName: os === null ? null : band(os).name,
      graded: cats.reduce(function (s, c) { return s + c.graded; }, 0), asked: cats.reduce(function (s, c) { return s + c.asked; }, 0) };
  }

  // ------------------------------------------------------------------ helpers
  function mean(a) { return a.length ? a.reduce(function (s, v) { return s + v; }, 0) / a.length : 0; }
  function round(x, d) { var m = Math.pow(10, d || 0); return Math.round(x * m) / m; }

  return {
    LEVELS: LEVELS, CUTS: CUTS, CONF: CONF, DIFF_ORDER: DIFF_ORDER, DIFF_XP: DIFF_XP, LENGTHS: LENGTHS,
    RANKS: RANKS, BADGES: BADGES, RUBRIC: RUBRIC, PRIOR: PRIOR, SCALE: SCALE, PS_FACETS: PS_FACETS,
    grade: grade, prob: prob, info: info, eap: eap, level: level, levelIndex: levelIndex,
    levelValue: levelValue, score10: score10, band: band, legacySelf: legacySelf, upgradeResult: upgradeResult,
    ivRating: ivRating, ivIsGraded: ivIsGraded,
    domainScore: domainScore, selectNext: selectNext, xpFor: xpFor,
    rank: rank, nextRank: nextRank, calibration: calibration, summarize: summarize,
    summarizeInterview: summarizeInterview, awardBadges: awardBadges, mean: mean, round: round
  };
})();
