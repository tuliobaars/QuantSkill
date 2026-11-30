/* ==========================================================================
   61-landing.js: the Apple-style product page
   ========================================================================== */
QS.views.landing = function (ctx) {
  'use strict';
  var h = ctx.h, U = ctx.U, E = ctx.E, bank = ctx.bank, S = ctx.S;
  var stats = bank.stats();
  var cats = bank.categories;
  var groups = bank.groups();
  var NUMBERS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen'];
  var areaWord = (NUMBERS[cats.length] || String(cats.length)) + ' area' + (cats.length === 1 ? '' : 's');
  var eyebrow = 'Team skills assessment · ' + (groups.length > 1
    ? groups.map(function (g) { return g.name.split(/\s*&\s*|\s+/)[0]; }).join(' · ')
    : cats.map(function (c) { return c.short; }).join(' · '));
  var minPerArea = Math.max(1, Math.round(E.LENGTHS.standard.perCat * 0.6));
  var cleanups = [];
  var inProgress = U.store.get('session', null);
  if (inProgress && (inProgress.finishedAt || inProgress.bankVersion !== bank.version)) inProgress = inProgress.finishedAt ? null : inProgress;
  var history = U.store.get('history', []);
  var latest = history.length ? E.upgradeResult(history[history.length - 1]) : null;

  // ------------------------------------------------------------------ hero
  var orbit = h('div.qs-orbit' + (cats.length > 8 ? '.is-dense' : ''), { 'aria-hidden': 'true' }, cats.map(function (c, i) {
    return h('div.qs-orbit-slot', { style: { '--i': i, '--n': cats.length } },
      h('div.qs-orbit-tile', { style: ctx.catStyle(c) }, ctx.catIcon(c.id), h('span', c.short)));
  }));
  var hero = h('section.qs-hero',
    h('div.qs-hero-copy',
      h('div.qs-eyebrow.qs-reveal', h('span.qs-dot'), eyebrow),
      h('h1.qs-display.qs-reveal', h('span', 'Skills,'), h('span.qs-grad', 'measured.')),
      h('p.qs-lede.qs-reveal', 'Self-reported skill levels are generous, so a "4 out of 5" doesn\'t tell you much. QuantSkill measures what people can actually do, with adaptive questions, confidence stakes and a report for every skill area.'),
      h('div.qs-cta.qs-reveal',
        ctx.btn('Start assessment', { kind: 'primary', size: 'lg', icon: 'arrow', iconRight: true, magnetic: true, onClick: function () { ctx.go('assess'); } }),
        ctx.btn('Run an interview', { kind: 'ghost', size: 'lg', icon: 'mic', onClick: function () { ctx.go('interview'); } })),
      ctx.transport.persistent ? h('button.qs-linkbtn.qs-reveal', { type: 'button', onclick: function () { QS.assess.resumeDialog(ctx); } },
        U.svg(QS.icons.redo), 'Continue on another device') : null,
      inProgress ? h('button.qs-resume.qs-reveal', { type: 'button', onclick: function () { ctx.go(inProgress.selfRatingsLocked ? 'quiz' : 'calibrate'); } },
        h('span.qs-resume-pulse'),
        h('span', h('strong', 'Resume your assessment'), h('small', (inProgress.user && inProgress.user.name ? inProgress.user.name + ' · ' : '') + inProgress.responses.length + ' answered · started ' + U.fmtDateTime(inProgress.startedAt))),
        U.svg(QS.icons.arrow)) : null,
      latest ? h('button.qs-resume.is-muted.qs-reveal', { type: 'button', onclick: function () { S.lastResult = latest; ctx.go('results'); } },
        U.svg(QS.icons.doc),
        h('span', h('strong', 'Your last result'), h('small', (latest.session.user.name || '') + ' · ' + U.fmtDate(latest.session.finishedAt) + ' · overall ' + ctx.fmtScore(latest.summary.overall.score) + ' / 10')),
        U.svg(QS.icons.arrow)) : null),
    h('div.qs-hero-visual', orbit, h('div.qs-hero-glow')));

  // ------------------------------------------------------------ story (sticky)
  // Illustrative profile: the original six-area shape, repeated with small variations for larger banks.
  // (on the 0-10 scale)
  var SELF0 = [8.8, 8.2, 8.6, 7.8, 9.0, 8.4], MEAS0 = [5.6, 3.8, 5.0, 3.2, 5.2, 6.4];
  var demoSelf = cats.map(function (_, i) { return Math.round((SELF0[i % 6] - 0.2 * Math.floor(i / 6)) * 10) / 10; });
  var demoMeas = cats.map(function (_, i) { return Math.round((MEAS0[(i + Math.floor(i / 6)) % 6] + 0.4 * Math.floor(i / 6)) * 10) / 10; });
  var demoGap = E.mean(demoSelf.map(function (v, i) { return v - demoMeas[i]; }));
  var radar = QS.fx.radar({
    axes: cats.map(function (c) { return { label: c.short, color: c.color }; }), max: 10, size: 460, animate: false,
    ariaLabel: 'Illustration: self-reported versus measured skill levels',
    series: [
      { id: 'ghost', values: demoSelf, color: '#8e8e93', dashed: true, fill: false },
      { id: 'main', values: demoSelf, color: '#0a84ff' }
    ]
  });
  var steps = [
    ['Everyone is an eight.', 'Ask people to rate themselves and the profile is big, round and flattering. It is also mostly noise.'],
    ['Then we measured.', 'Adaptive questions find each person\'s real level in every area, with a margin of error.'],
    ['The gap is the insight.', 'The distance between belief and evidence shows exactly where to coach, hire and pair.']
  ];
  var stepEls = steps.map(function (s, i) { return h('div.qs-story-step', { 'data-i': i }, h('h3', s[0]), h('p', s[1])); });
  var gapLabel = h('div.qs-story-gap', h('span', 'average gap'), h('strong', '+' + demoGap.toFixed(1)), h('em', 'points out of 10'));
  var story = h('section.qs-story', { 'aria-label': 'Why measure' },
    h('div.qs-story-sticky',
      h('div.qs-story-text', h('div.qs-eyebrow', 'The problem'), stepEls),
      h('div.qs-story-visual', radar, gapLabel, h('div.qs-story-legend', h('span.is-self', 'Self-reported'), h('span.is-meas', 'Measured'), h('small', 'Illustrative data')))));
  var onScroll = function () {
    var r = story.getBoundingClientRect(), vh = window.innerHeight;
    var p = U.clamp(-r.top / Math.max(1, r.height - vh), 0, 1);
    var idx = p < 0.3 ? 0 : p < 0.62 ? 1 : 2;
    stepEls.forEach(function (e, i) { e.classList.toggle('is-active', i === idx); e.classList.toggle('is-past', i < idx); });
    var t = U.easeInOut(U.clamp((p - 0.22) / 0.4, 0, 1));
    radar.qsSet('main', demoSelf.map(function (v, i) { return U.lerp(v, demoMeas[i], t); }));
    story.style.setProperty('--p', p.toFixed(3));
    gapLabel.classList.toggle('is-on', p > 0.66);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  cleanups.push(function () { window.removeEventListener('scroll', onScroll); });

  // ---------------------------------------------------------------- bento
  var lastByCat = {};
  if (latest) latest.summary.categories.forEach(function (c) { lastByCat[c.id] = c; });
  function bentoCard(c, i) {
    var st = stats.byCat[c.id], last = lastByCat[c.id];
    var card = h('button.qs-bento-card.qs-reveal', { type: 'button', style: Object.assign(ctx.catStyle(c), { transitionDelay: (i * 60) + 'ms' }),
      onclick: function () { U.store.set('preselect', [c.id]); ctx.go('assess'); }, 'aria-label': 'Assess ' + c.label },
      h('div.qs-bento-glow'),
      h('div.qs-bento-icon', ctx.catIcon(c.id)),
      h('div.qs-bento-body',
        h('h3', c.label),
        h('p', c.tagline),
        h('div.qs-bento-meta', h('span', st.auto + ' scored questions'), h('span', st.topics + ' topics'), st.starter ? h('span.is-starter', 'starter set') : null)),
      last ? h('div.qs-bento-level', h('small', 'Your score'), h('strong', ctx.fmtScore(last.score) + ' / 10')) : h('div.qs-bento-go', U.svg(QS.icons.arrow)));
    return QS.fx.tilt(card, 6);
  }
  // One grid per group (e.g. Programming & Engineering / Clinical & Regulatory / Collaboration).
  var bento = groups.length > 1
    ? h('div.qs-bento-groups', groups.map(function (g) {
      return h('div.qs-bento-group',
        h('div.qs-bento-group-head.qs-reveal', h('h3', g.name), h('span', g.cats.length + ' area' + (g.cats.length === 1 ? '' : 's'))),
        h('div.qs-bento', g.cats.map(bentoCard)));
    }))
    : h('div.qs-bento', cats.map(bentoCard));

  // ---------------------------------------------------------------- how
  var how = h('div.qs-steps', [
    ['01', 'Predict', 'Rate yourself from 0 to 10 against concrete level descriptions before you see a single question. Be honest: the gap is part of your result.', 'mirror'],
    ['02', 'Prove', 'Answer adaptive questions and multi-step scenarios (merge conflicts, cryptic errors, outdated instructions) that get harder as you succeed. Lock in every answer with a confidence stake.', 'bolt'],
    ['03', 'Report', 'Get a score out of 10 with a margin of error for each area, a problem-solving score, topic-level feedback and a PDF report by skill category.', 'doc']
  ].map(function (s, i) {
    return h('div.qs-step.qs-reveal', { style: { transitionDelay: (i * 90) + 'ms' } },
      h('div.qs-step-num', s[0]), h('div.qs-step-icon', U.svg(QS.icons[s[3]])), h('h3', s[1]), h('p', s[2]));
  }));

  // -------------------------------------------------------------- stakes demo
  var demoOut = h('div.qs-stake-demo-out');
  var demoState = { conf: 'high', right: true };
  var paintDemo = function () {
    var c = E.CONF[demoState.conf], xpv = E.xpFor(demoState.right ? 1 : 0, demoState.conf, 'Moderate', 0);
    U.clear(demoOut).appendChild(h('div.qs-stake-demo-xp' + (xpv >= 0 ? '.is-pos' : '.is-neg'), (xpv > 0 ? '+' : '') + xpv + ' XP'));
    demoOut.appendChild(h('p', (demoState.right ? 'Right' : 'Wrong') + ' with "' + c.label + '" on a Moderate question. ' +
      (demoState.conf === 'high' && !demoState.right ? 'Overconfidence hurts. That\'s the point.' : demoState.conf === 'low' && demoState.right ? 'Safe, but you left points on the table.' : 'Say how sure you really are.')));
    U.$$('.qs-seg button', demoWrap).forEach(function (b) { b.classList.toggle('is-on', b.dataset.v === demoState.conf || b.dataset.r === String(demoState.right)); });
  };
  var demoWrap = h('div.qs-stake-demo.qs-reveal',
    h('div.qs-seg', ['low', 'mid', 'high'].map(function (k) {
      return h('button', { type: 'button', 'data-v': k, onclick: function () { demoState.conf = k; paintDemo(); QS.fx.sound.play('select'); } }, E.CONF[k].label + ' ' + E.CONF[k].short);
    })),
    h('div.qs-seg.is-small',
      h('button', { type: 'button', 'data-r': 'true', onclick: function () { demoState.right = true; paintDemo(); } }, 'If right'),
      h('button', { type: 'button', 'data-r': 'false', onclick: function () { demoState.right = false; paintDemo(); } }, 'If wrong')),
    demoOut);
  paintDemo();

  // ------------------------------------------------------------- numbers
  var nums = [[stats.auto, 'auto-scored questions'], [stats.open, 'interview questions'], [cats.length, 'skill areas'], [stats.topics, 'topics covered']];
  var numbers = h('div.qs-numbers', nums.map(function (n) {
    var v = h('strong', '0');
    var el = h('div.qs-number.qs-reveal', v, h('span', n[1]));
    el.qsOnReveal = function () { QS.fx.countUp(v, n[0], 1400); };
    return el;
  }));

  // --------------------------------------------------------------- modes
  var modes = h('div.qs-modes', [
    ['html', 'Standalone HTML', 'One file, works offline. Email it, host it anywhere, open it in any browser.', 'doc'],
    ['quarto', 'Quarto', 'Embedded in a Quarto document. Publish to Connect, Quarto Pub or your docs site.', 'sparkle'],
    ['shiny', 'Shiny', 'Answer keys stay on the server, every answer is graded and archived server-side and the team dashboard is live.', 'lock']
  ].map(function (m) {
    return h('div.qs-mode.qs-reveal' + (S.mode === m[0] ? '.is-current' : ''), U.svg(QS.icons[m[3]]), h('h4', m[1]), h('p', m[2]), S.mode === m[0] ? h('span.qs-chip.is-good', 'You are here') : null);
  }));

  var el = h('div.qs-landing',
    hero,
    story,
    ctx.section('is-center', [h('div.qs-eyebrow.qs-reveal', areaWord), h('h2.qs-h2.qs-reveal', 'One profile.', h('br'), h('span.qs-muted', 'Every skill that matters here.')), bento]),
    ctx.section('is-center', [h('div.qs-eyebrow.qs-reveal', 'How it works'), h('h2.qs-h2.qs-reveal', 'Predict. Prove. Report.'), how]),
    ctx.section('is-split', [
      h('div.qs-split-copy',
        h('div.qs-eyebrow.qs-reveal', 'Confidence stakes'),
        h('h2.qs-h2.qs-reveal', 'Put points on it.'),
        h('p.qs-lede.qs-reveal', 'Every answer is locked in with a stake. Certain and right earns the most, and certain and wrong costs the most. It turns overconfidence into something you can see and measure, and it makes the game more fun.')),
      demoWrap]),
    ctx.section('is-center.is-tight', [numbers]),
    ctx.section('is-center', [h('div.qs-eyebrow.qs-reveal', 'Runs anywhere'), h('h2.qs-h2.qs-reveal', 'One app. Three ways to ship it.'), modes]),
    ctx.section('is-center.is-final', [
      h('h2.qs-display.is-small.qs-reveal', 'Ready to find out?'),
      h('p.qs-lede.qs-reveal', 'About ' + minPerArea + ' minutes per skill area on the standard length: pick the areas that matter for your role. Progress is saved automatically.'),
      h('div.qs-cta.is-center.qs-reveal', ctx.btn('Start assessment', { kind: 'primary', size: 'lg', icon: 'arrow', iconRight: true, magnetic: true, onClick: function () { ctx.go('assess'); } }))
    ]));

  return {
    el: el,
    mount: function () { onScroll(); },
    destroy: function () { cleanups.forEach(function (f) { f(); }); }
  };
};
