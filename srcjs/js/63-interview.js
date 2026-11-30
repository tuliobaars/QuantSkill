/* ==========================================================================
   63-interview.js: interviewer mode (open questions, human-graded)
   Carries over the original Shiny app: SPA scope, blocks (Easy+Moderate+
   Advanced) per section, seeded draw, extra questions, printable script.
   ========================================================================== */
(function () {
  'use strict';
  var U = QS.util, h = U.h, E = QS.engine;
  var DIFFS = E.DIFF_ORDER;

  function inScope(it, scope) {
    if (scope === 'spa1' || scope === 'spa2') {
      var v = String(it.meta[scope] || '').trim().toUpperCase();
      return !v || v === 'CORE' || v === 'ROLE';
    }
    return true;
  }
  function tkey(cat, topic) { return cat + '::' + topic; }
  function loadIv() { return U.store.get('interview', null); }
  function saveIv(iv) { U.store.set('interview', iv); }

  // Shiny mode: every change is also saved on the server (results/interviews/<id>.json)
  var ivTimer = null;
  function compactSummary(bank, iv) {
    var S = E.summarizeInterview(iv, bank.byId, bank.cat);
    return { scale: S.scale, score: S.score, meanRating: S.meanRating, rated: S.rated, graded: S.graded, asked: S.asked,
      categories: S.categories.map(function (c) { var o = {}; Object.keys(c).forEach(function (k) { if (k !== 'rows') o[k] = c[k]; }); return o; }) };
  }
  function persistIv(ctx, iv, now) {
    if (!ctx.transport.persistent || !iv || !iv.id) return;
    clearTimeout(ivTimer);
    var send = function () {
      ctx.transport.ivSave(iv, compactSummary(ctx.bank, iv), !!iv.finishedAt).catch(function (e) {
        QS.ui.toast('Interview not saved on the server: ' + e.message + ' (it is still saved in this browser).', 'bad', 5000);
      });
    };
    if (now) send(); else ivTimer = setTimeout(send, 700);
  }

  function capacity(bank, cat, topic, scope, exclude) {
    var cnt = { Easy: 0, Moderate: 0, Advanced: 0 };
    bank.open(cat).forEach(function (it) { if (it.topic === topic && inScope(it, scope) && !exclude[it.id]) cnt[it.difficulty]++; });
    cnt.full = Math.min(cnt.Easy, cnt.Moderate, cnt.Advanced);   // complete E+M+A blocks
    cnt.max = Math.max(cnt.Easy, cnt.Moderate, cnt.Advanced);    // partial blocks allowed (as in the original app)
    return cnt;
  }

  /** Seeded draw: for each topic, n blocks of 1 Easy + 1 Moderate + 1 Advanced; extras appended per category. */
  function draw(bank, iv) {
    var plan = [], warnings = [], ex = {};
    (iv.extras || []).forEach(function (id) { ex[id] = 1; });
    bank.categories.forEach(function (c) {
      bank.topics(c.id, false).forEach(function (topic) {
        var n = iv.alloc[tkey(c.id, topic)] || 0;
        if (!n) return;
        var rng = U.mulberry32((iv.seed >>> 0) ^ U.hashStr(tkey(c.id, topic)));
        var pool = bank.open(c.id).filter(function (it) { return it.topic === topic && inScope(it, iv.scope) && !ex[it.id]; });
        var used = {};
        for (var b = 1; b <= n; b++) {
          DIFFS.forEach(function (d) {
            var cand = pool.filter(function (it) { return it.difficulty === d && !used[it.id]; });
            if (!cand.length) { warnings.push(c.short + ' · ' + topic + ': not enough ' + d + ' questions for block ' + b); return; }
            var pick = cand[Math.floor(rng() * cand.length)]; used[pick.id] = 1;
            plan.push({ itemId: pick.id, cat: c.id, topic: topic, block: b });
          });
        }
      });
      (iv.extras || []).forEach(function (id) { var it = bank.byId[id]; if (it && it.cat === c.id) plan.push({ itemId: id, cat: c.id, topic: it.topic, block: 0, extra: true }); });
    });
    return { plan: plan, warnings: warnings };
  }
  QS.interview = { draw: draw, inScope: inScope };

  // ================================================================ SETUP
  QS.views.ivSetup = function (ctx) {
    var bank = ctx.bank;
    var prev = loadIv();
    var resumable = prev && prev.startedAt && !prev.finishedAt ? prev : null;
    // the setup is a reusable draft, kept apart from the running interview
    var iv = U.store.get('ivDraft', null) || { candidate: '', interviewers: (U.store.get('profile', {}).name || ''), scope: 'general', seed: 2025, alloc: {}, extras: [], plan: [] };
    iv.extras = (iv.extras || []).filter(function (id) { return bank.byId[id]; });
    var save = function () { U.store.set('ivDraft', iv); };

    var cand = h('input.qs-input', { type: 'text', value: iv.candidate, placeholder: 'Candidate or session name', oninput: function (e) { iv.candidate = e.target.value; save(); } });
    var ints = h('input.qs-input', { type: 'text', value: iv.interviewers, placeholder: 'Interviewer(s)', oninput: function (e) { iv.interviewers = e.target.value; save(); } });
    var scope = h('select.qs-input', { onchange: function (e) { iv.scope = e.target.value; save(); paintAlloc(); } },
      [['general', 'General (all questions)'], ['spa1', 'SPA1 (Core / Role only)'], ['spa2', 'SPA2 (Core / Role only)']].map(function (o) { return h('option', { value: o[0], selected: iv.scope === o[0] || null }, o[1]); }));
    var seed = h('input.qs-input', { type: 'number', value: iv.seed, min: 1, oninput: function (e) { iv.seed = +e.target.value || 1; save(); } });
    var allocWrap = h('div.qs-alloc');
    var total = h('div.qs-alloc-total');
    var preview = h('div.qs-iv-preview');

    function exMap() { var m = {}; iv.extras.forEach(function (id) { m[id] = 1; }); return m; }
    function paintAlloc() {
      U.clear(allocWrap);
      var ex = exMap();
      bank.categories.forEach(function (c) {
        var topics = bank.topics(c.id, false);
        if (!topics.length) return;
        var sum = topics.reduce(function (s, t) { return s + (iv.alloc[tkey(c.id, t)] || 0); }, 0);
        var rows = topics.map(function (t) {
          var cap = capacity(bank, c.id, t, iv.scope, ex), k = tkey(c.id, t), v = iv.alloc[k] || 0;
          var missing = E.DIFF_ORDER.filter(function (d) { return cap[d] < v; }).map(function (d) { return d.charAt(0); });
          return h('div.qs-alloc-row' + (missing.length ? '.is-over' : ''),
            h('div.qs-alloc-topic', h('span', t), h('small', 'E ' + cap.Easy + ' · M ' + cap.Moderate + ' · A ' + cap.Advanced + ' · ' + cap.full + ' full block' + (cap.full === 1 ? '' : 's') +
              (missing.length ? ' · partial: no ' + missing.join('/') + ' left' : ''))),
            stepper(v, 0, Math.max(cap.max, v), function (nv) { iv.alloc[k] = nv; save(); paintAlloc(); }));
        });
        var card = h('details.qs-alloc-cat', { style: ctx.catStyle(c), open: sum > 0 || null },
          h('summary',
            h('span.qs-alloc-icon', ctx.catIcon(c.id)),
            h('span.qs-alloc-label', c.label),
            h('span.qs-alloc-count' + (sum ? '.is-on' : ''), sum + ' block' + (sum === 1 ? '' : 's') + ' · ' + sum * 3 + ' q'),
            h('button.qs-btn.is-ghost.is-sm', { type: 'button', onclick: function (e) { e.preventDefault(); spread(c.id, topics, sum + 1); } }, '+1 spread'),
            h('button.qs-btn.is-ghost.is-sm', { type: 'button', onclick: function (e) { e.preventDefault(); topics.forEach(function (t) { delete iv.alloc[tkey(c.id, t)]; }); save(); paintAlloc(); } }, 'Clear')),
          h('div.qs-alloc-rows', rows));
        allocWrap.appendChild(card);
      });
      var blocks = 0, qn = 0;
      bank.categories.forEach(function (c) {
        bank.topics(c.id, false).forEach(function (t) {
          var v = iv.alloc[tkey(c.id, t)] || 0; if (!v) return;
          var cap = capacity(bank, c.id, t, iv.scope, ex);
          blocks += v; qn += Math.min(v, cap.Easy) + Math.min(v, cap.Moderate) + Math.min(v, cap.Advanced);
        });
      });
      U.clear(total).appendChild(h('span', h('strong', (qn + iv.extras.length) + ' question' + (qn + iv.extras.length === 1 ? '' : 's')),
        ' · ' + blocks + ' block' + (blocks === 1 ? '' : 's') + (qn < blocks * 3 ? ' (some partial)' : ' × 3 difficulties') + (iv.extras.length ? ' + ' + iv.extras.length + ' extra' : '')));
    }
    function spread(cat, topics, n) {
      var ex = exMap(), capsAll = topics.map(function (t) { return capacity(bank, cat, t, iv.scope, ex); });
      // prefer complete blocks; fall back to partial blocks only when no topic has full capacity left
      var caps = capsAll.map(function (c) { return c.full; });
      if (caps.reduce(function (a, b) { return a + b; }, 0) < n) caps = capsAll.map(function (c) { return c.max; });
      var vals = topics.map(function () { return 0; }), left = n, guard = 0;
      while (left > 0 && guard++ < 200) {
        var moved = false;
        for (var i = 0; i < topics.length && left > 0; i++) if (vals[i] < caps[i]) { vals[i]++; left--; moved = true; }
        if (!moved) break;
      }
      topics.forEach(function (t, i) { iv.alloc[tkey(cat, t)] = vals[i]; });
      if (left > 0) QS.ui.toast('Not enough questions in scope for ' + n + ' blocks.', 'bad');
      else if (capsAll.some(function (c, i) { return vals[i] > c.full; })) QS.ui.toast('Some blocks are partial: this scope lacks questions at some difficulty levels.');
      save(); paintAlloc();
    }
    function stepper(v, min, max, on) {
      return h('div.qs-stepper',
        h('button', { type: 'button', 'aria-label': 'Decrease', disabled: v <= min || null, onclick: function () { on(v - 1); } }, U.svg(QS.icons.minus)),
        h('span', String(v)),
        h('button', { type: 'button', 'aria-label': 'Increase', disabled: v >= max || null, onclick: function () { on(v + 1); } }, U.svg(QS.icons.plus)));
    }

    // ---- extras browser
    var q = h('input.qs-input', { type: 'search', placeholder: 'Search ' + bank.open().length + ' interview questions…' });
    var fCat = h('select.qs-input', h('option', { value: '' }, 'All areas'), bank.categories.map(function (c) { return h('option', { value: c.id }, c.label); }));
    var fDiff = h('select.qs-input', h('option', { value: '' }, 'All levels'), DIFFS.map(function (d) { return h('option', { value: d }, d); }));
    var list = h('div.qs-browse-list'), more = h('div.qs-muted.qs-browse-more');
    function paintList() {
      var term = q.value.trim().toLowerCase(), ex = exMap();
      var all = bank.open().filter(function (it) {
        return (!fCat.value || it.cat === fCat.value) && (!fDiff.value || it.difficulty === fDiff.value) && inScope(it, iv.scope) &&
          (!term || (it.prompt + ' ' + it.topic + ' ' + it.id).toLowerCase().indexOf(term) >= 0);
      });
      all.sort(function (a, b) { return (ex[b.id] || 0) - (ex[a.id] || 0); });
      U.clear(list);
      all.slice(0, 60).forEach(function (it) {
        var on = !!ex[it.id], c = bank.cat[it.cat];
        list.appendChild(h('button.qs-browse-item' + (on ? '.is-on' : ''), { type: 'button', style: ctx.catStyle(c), onclick: function () {
          if (on) iv.extras = iv.extras.filter(function (x) { return x !== it.id; }); else iv.extras.push(it.id);
          save(); paintList(); paintAlloc();
        } },
          h('span.qs-browse-add', U.svg(on ? QS.icons.check : QS.icons.plus)),
          h('span.qs-browse-text', h('span.qs-diff.is-' + it.difficulty.toLowerCase(), it.difficulty), h('small', c.short + ' · ' + it.topic + ' · ' + it.id), h('span', U.plain(it.prompt).slice(0, 180)))));
      });
      more.textContent = all.length > 60 ? 'Showing 60 of ' + all.length + '. Refine the search to see more.' : all.length + ' match' + (all.length === 1 ? '' : 'es');
    }
    q.addEventListener('input', U.debounce(paintList, 120));
    fCat.addEventListener('change', paintList); fDiff.addEventListener('change', paintList);

    function doDraw(newSeed) {
      if (newSeed) { iv.seed = Math.floor(Math.random() * 99999) + 1; seed.value = iv.seed; }
      var d = draw(bank, iv);
      iv.plan = d.plan; save();
      U.clear(preview);
      if (!d.plan.length) { preview.appendChild(h('div.qs-banner', U.svg(QS.icons.info), h('div', h('strong', 'Nothing to draw yet'), h('span', 'Add blocks to at least one topic, or pick extra questions.')))); return; }
      var inclExp = h('input', { type: 'checkbox', checked: true }), inclMeta = h('input', { type: 'checkbox' });
      var groups = {};
      d.plan.forEach(function (p) { (groups[p.cat] = groups[p.cat] || []).push(p); });
      preview.appendChild(h('div.qs-card.qs-iv-plan',
        h('div.qs-iv-plan-head',
          h('div', h('div.qs-eyebrow', 'Interview plan · seed ' + iv.seed), h('h3.qs-h3', d.plan.length + ' questions ready')),
          h('div.qs-cta',
            ctx.btn('Redraw', { kind: 'ghost', icon: 'redo', onClick: function () { doDraw(true); } }),
            ctx.btn('Script PDF', { kind: 'ghost', icon: 'download', onClick: function () {
              QS.reports.script(iv, bank, { expected: inclExp.checked, meta: inclMeta.checked }).then(function (b) { U.download('Interview_script_' + U.slug(iv.candidate || 'candidate') + '.pdf', b); QS.ui.toast('Script downloaded', 'good'); });
            } }),
            ctx.btn('Start interview', { kind: 'primary', icon: 'play', onClick: function () {
              var run = JSON.parse(JSON.stringify(iv));
              run.id = U.uid('iv-'); run.startedAt = Date.now(); run.idx = 0; run.grades = {}; run.bankVersion = bank.version;
              saveIv(run); persistIv(ctx, run, true); ctx.go('interview/run');
            } }))),
        h('div.qs-iv-opts', h('label', inclExp, ' Include expected responses in the script'), h('label', inclMeta, ' Include metadata (SPA, format, priority)')),
        d.warnings.length ? h('div.qs-banner.is-warn', U.svg(QS.icons.info), h('div', d.warnings.map(function (w) { return h('div', w); }))) : null,
        Object.keys(groups).map(function (cid) {
          var c = bank.cat[cid];
          return h('div.qs-iv-group', { style: ctx.catStyle(c) },
            h('div.qs-iv-group-head', ctx.catIcon(cid), h('strong', c.label), h('span', groups[cid].length + ' question' + (groups[cid].length === 1 ? '' : 's'))),
            groups[cid].map(function (p) {
              var it = bank.byId[p.itemId];
              return h('div.qs-iv-q', h('span.qs-diff.is-' + it.difficulty.toLowerCase(), it.difficulty), h('span.qs-iv-q-topic', p.extra ? 'Extra' : it.topic + ' · B' + p.block), h('span.qs-iv-q-text', U.plain(it.prompt)));
            }));
        })));
      preview.scrollIntoView({ behavior: U.reducedMotion() ? 'auto' : 'smooth', block: 'start' });
    }

    paintAlloc(); paintList();
    var el = h('div.qs-page.qs-ivsetup',
      resumable ? h('div.qs-banner.qs-reveal', U.svg(QS.icons.mic),
        h('div', h('strong', 'Interview in progress'), h('span', (resumable.candidate || 'Candidate') + ' · ' + Object.keys(resumable.grades || {}).length + ' of ' + resumable.plan.length + ' graded')),
        ctx.btn('Resume', { kind: 'primary', onClick: function () { ctx.go('interview/run'); } }),
        ctx.btn('Discard', { kind: 'ghost', onClick: function () { U.store.del('interview'); ctx.rerender(); } })) : null,
      h('header.qs-page-head',
        h('div.qs-eyebrow.qs-reveal', 'Interview mode'),
        h('h1.qs-h1.qs-reveal', 'Structured interviews, scored.'),
        h('p.qs-lede.qs-reveal', 'Draw a balanced set of open questions (one Easy, one Moderate and one Advanced per block), print the script, then rate each answer from 0 to 5 against the expected response. Interview scores are on the same 0–10 scale as the assessment.')),
      h('div.qs-card.qs-form.is-4.qs-reveal',
        h('label.qs-field', h('span', 'Candidate'), cand),
        h('label.qs-field', h('span', 'Interviewer(s)'), ints),
        h('label.qs-field', h('span', 'Scope'), scope),
        h('label.qs-field', h('span', 'Random seed'), seed)),
      h('div.qs-iv-grid',
        h('div',
          h('h3.qs-h3', 'Blocks per topic'),
          h('p.qs-muted', 'Each block is three questions from one topic: Easy, Moderate and Advanced.'),
          allocWrap),
        h('div',
          h('h3.qs-h3', 'Extra questions'),
          h('p.qs-muted', 'Hand-pick questions that are always included and don\'t count towards blocks.'),
          h('div.qs-browse-filters', q, fCat, fDiff),
          list, more)),
      h('div.qs-setup-foot.is-sticky', total, ctx.btn('Draw questions', { kind: 'primary', size: 'lg', icon: 'sparkle', onClick: function () { doDraw(false); } })),
      preview);
    return { el: el };
  };

  // ================================================================== RUN
  QS.views.ivRun = function (ctx) {
    var bank = ctx.bank, iv = loadIv();
    if (!iv || !iv.plan || !iv.plan.length) { setTimeout(function () { ctx.go('interview'); }); return { el: h('div') }; }
    var el = h('div.qs-quiz.qs-ivrun'), top = h('div.qs-quiz-top'), stage = h('div.qs-quiz-stage'), dock = h('div.qs-quiz-dock');
    el.appendChild(top); el.appendChild(stage); el.appendChild(dock);
    var hideExp = U.store.get('ivHideExpected', false);

    function render() {
      var p = iv.plan[iv.idx], it = bank.byId[p.itemId], c = bank.cat[it.cat], g = iv.grades[it.id] || {};
      Object.keys(ctx.catStyle(c)).forEach(function (k) { el.style.setProperty(k, ctx.catStyle(c)[k]); });
      U.clear(top).appendChild(h('div.qs-quiz-top-inner',
        h('button.qs-icon-btn.qs-quiz-exit', { type: 'button', 'aria-label': 'Leave interview', onclick: function () { ctx.go('interview'); } }, U.svg(QS.icons.x)),
        h('div.qs-quiz-cat', h('span.qs-quiz-cat-icon', ctx.catIcon(c.id)), h('div', h('strong', iv.candidate || 'Interview'), h('small', c.label + ' · Question ' + (iv.idx + 1) + ' of ' + iv.plan.length))),
        h('div.qs-quiz-segs.is-dense', iv.plan.map(function (pp, i) {
          var gg = iv.grades[pp.itemId], rv = E.ivRating(gg);
          var cls = !E.ivIsGraded(gg) ? '' : rv === null ? '.is-skip' : rv >= 4 ? '.is-good' : rv >= 2 ? '.is-part' : '.is-bad';
          return h('button.qs-seg-pip' + cls + (i === iv.idx ? '.is-now' : ''),
            { type: 'button', 'aria-label': 'Go to question ' + (i + 1), onclick: function () { iv.idx = i; saveIv(iv); render(); } });
        })),
        h('div.qs-quiz-stats', ctx.btn('Finish', { kind: 'ghost', size: 'sm', onClick: finish }))));
      top.appendChild(h('div.qs-quiz-progress', h('i', { style: { width: (100 * Object.keys(iv.grades).length / iv.plan.length) + '%' } })));
      var exp = h('div.qs-iv-expected' + (hideExp ? '.is-hidden' : ''),
        h('button.qs-iv-exp-toggle', { type: 'button', onclick: function () { hideExp = !hideExp; U.store.set('ivHideExpected', hideExp); exp.classList.toggle('is-hidden', hideExp); } },
          U.svg(QS.icons.eye), h('span', 'Expected response'), h('small', hideExp ? 'hidden (click to show)' : 'visible to you, hide when screen-sharing')),
        h('div.qs-iv-exp-body', { html: U.md(it.expected || 'No expected response recorded.') }));
      var card = h('article.qs-qcard.is-in',
        h('div.qs-qmeta', h('span.qs-diff.is-' + it.difficulty.toLowerCase(), it.difficulty), h('span', it.topic), p.extra ? h('span.qs-chip.is-mini', 'extra') : h('span', 'Block ' + p.block), h('span.qs-muted', it.id)),
        h('h2.qs-qprompt.is-open', { html: U.md(it.prompt) }),
        exp);
      U.clear(stage).appendChild(card);
      var notes = h('textarea.qs-input.qs-iv-notes', { rows: 2, placeholder: 'Notes (optional): what they said, follow-ups…' }, g.notes || '');
      notes.addEventListener('input', U.debounce(function () { iv.grades[it.id] = Object.assign({}, iv.grades[it.id] || {}, { notes: notes.value }); saveIv(iv); persistIv(ctx, iv); }, 250));
      // 0-5 rating against the expected response; skipped questions are excluded from the scores
      var cur = E.ivRating(g), skipped = !!(g.skipped || g.grade === 'skipped');
      var gradeBtns = E.RUBRIC.map(function (rb) {
        return h('button.qs-grade.is-r' + rb.v + (cur === rb.v ? '.is-on' : ''), { type: 'button', title: rb.desc, onclick: function () { grade(rb.v); } },
          h('strong', String(rb.v)), h('small', rb.label), h('kbd', String(rb.v)));
      }).concat([h('button.qs-grade.is-skipped' + (skipped ? '.is-on' : ''), { type: 'button', title: 'Not asked or not answered: excluded from the scores', onclick: function () { grade('skip'); } },
        h('strong', 'Skip'), h('small', 'not scored'), h('kbd', 'S'))]);
      U.clear(dock).appendChild(h('div.qs-dock-inner.is-iv',
        h('div.qs-grades.is-rubric', gradeBtns),
        h('p.qs-iv-rubric', 'Rate against the expected response: 0 no answer or wrong · 1 major gaps · 2 partial · 3 adequate · 4 good · 5 excellent.'),
        notes,
        h('div.qs-iv-nav',
          ctx.btn('Previous', { kind: 'ghost', icon: 'back', disabled: iv.idx === 0, onClick: function () { iv.idx--; saveIv(iv); render(); } }),
          ctx.btn(iv.idx === iv.plan.length - 1 ? 'Finish interview' : 'Next', { kind: 'primary', icon: 'arrow', iconRight: true, onClick: function () { if (iv.idx === iv.plan.length - 1) finish(); else { iv.idx++; saveIv(iv); render(); } } }))));
      function grade(k) {
        iv.grades[it.id] = k === 'skip' ? { skipped: true, notes: notes.value, at: Date.now() } : { score: k, notes: notes.value, at: Date.now() };
        saveIv(iv); persistIv(ctx, iv);
        QS.fx.sound.play(k === 'skip' ? 'click' : k >= 4 ? 'correct' : k <= 1 ? 'wrong' : 'partial');
        gradeBtns.forEach(function (b) { b.classList.toggle('is-on', b.classList.contains(k === 'skip' ? 'is-skipped' : 'is-r' + k)); });
        setTimeout(function () { if (document.activeElement !== notes && iv.idx < iv.plan.length - 1) { iv.idx++; saveIv(iv); render(); } else render(); }, 260);
      }
      el._grade = grade;
    }
    function finish() {
      var ungraded = iv.plan.filter(function (p) { return !E.ivIsGraded(iv.grades[p.itemId]); }).length;
      var done = function () { iv.finishedAt = Date.now(); saveIv(iv); persistIv(ctx, iv, true); var hist = U.store.get('ivHistory', []); hist.push(iv); U.store.set('ivHistory', hist.slice(-10)); ctx.go('interview/results'); };
      if (!ungraded) return done();
      var m = QS.ui.modal(h('div.qs-modal-body', h('h3', ungraded + ' question' + (ungraded === 1 ? ' is' : 's are') + ' not graded'),
        h('p', 'Ungraded questions are excluded from the scores. Finish anyway?'),
        h('div.qs-modal-actions', ctx.btn('Keep grading', { kind: 'primary', onClick: function () { m.close(); } }), ctx.btn('Finish anyway', { kind: 'ghost', onClick: function () { m.close(); done(); } }))));
    }
    function onKey(e) {
      if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
      if (U.$('.qs-modal')) return;
      var k = /^[0-5]$/.test(e.key) ? +e.key : (e.key === 's' || e.key === 'S') ? 'skip' : null;
      if (k !== null && el._grade) { e.preventDefault(); el._grade(k); }
      if (e.key === 'ArrowRight' && iv.idx < iv.plan.length - 1) { iv.idx++; saveIv(iv); render(); }
      if (e.key === 'ArrowLeft' && iv.idx > 0) { iv.idx--; saveIv(iv); render(); }
    }
    document.addEventListener('keydown', onKey);
    return { el: el, focus: true, mount: render, destroy: function () { document.removeEventListener('keydown', onKey); } };
  };

  // ============================================================== RESULTS
  QS.views.ivResults = function (ctx) {
    var bank = ctx.bank, iv = loadIv();
    if (!iv || !iv.finishedAt) { var hs = U.store.get('ivHistory', []); iv = hs[hs.length - 1]; }
    if (!iv) return { el: h('div.qs-page.qs-empty', h('h1.qs-h1', 'No interview results yet'), ctx.btn('Plan an interview', { kind: 'primary', onClick: function () { ctx.go('interview'); } })) };
    var S = E.summarizeInterview(iv, bank.byId, bank.cat);
    var notes = h('textarea.qs-input', { rows: 3, placeholder: 'Overall notes and recommendation…' }, iv.overallNotes || '');
    notes.addEventListener('input', U.debounce(function () { iv.overallNotes = notes.value; saveIv(iv); persistIv(ctx, iv); }, 300));
    var inclExp = h('input', { type: 'checkbox', checked: true });
    var cards = S.categories.map(function (c, i) {
      var m = bank.cat[c.id];
      var ring = QS.fx.ring({ value: (c.score || 0) * 10, size: 92, stroke: 9, color: m.color, color2: m.color2, label: ctx.fmtScore(c.score), sub: '/ 10', autoplay: false });
      var card = h('article.qs-cat-card.qs-reveal', { style: Object.assign(ctx.catStyle(m), { transitionDelay: (i * 70) + 'ms' }) },
        h('div.qs-cat-card-head', h('span.qs-cat-card-icon', ctx.catIcon(c.id)),
          h('div', h('h3', m.label), h('div.qs-cat-card-level', h('strong', c.score === null ? '–' : ctx.fmtScore(c.score) + ' / 10'), h('span', (c.levelName || 'not rated') + (c.meanRating === null ? '' : ' · mean rating ' + c.meanRating.toFixed(1) + ' / 5')))), ring),
        h('div.qs-cat-card-foot',
          h('span.qs-chip', c.rated + ' rated'), c.skipped ? h('span.qs-chip', c.skipped + ' skipped') : null,
          h('span.qs-chip.qs-iv-dist', 'ratings 0–5: ' + c.distribution.join(' · '))));
      card.qsOnReveal = function () { ring.qsPlay(100); };
      return card;
    });
    var el = h('div.qs-page.qs-results',
      h('header.qs-results-hero',
        h('div.qs-eyebrow.qs-reveal', 'Interview results · ' + U.fmtDate(iv.finishedAt)),
        h('h1.qs-display.is-small.qs-reveal', iv.candidate || 'Candidate'),
        h('div.qs-results-overall.qs-reveal',
          h('div', h('small', 'Interview score'), h('strong.qs-grad', S.score === null ? '–' : ctx.fmtScore(S.score)), h('span', S.score === null ? 'nothing rated yet' : 'out of 10 · ' + S.levelName + ' · mean rating ' + S.meanRating.toFixed(1) + ' / 5')),
          h('div', h('small', 'Questions'), h('strong', String(iv.plan.length)), h('span', S.categories.reduce(function (s, c) { return s + c.skipped; }, 0) + ' skipped')),
          h('div', h('small', 'Interviewer(s)'), h('strong.is-sm', iv.interviewers || '–'), h('span', 'scope ' + iv.scope + ' · seed ' + iv.seed))),
        h('div.qs-cta.is-center.qs-reveal',
          ctx.btn('Download PDF', { kind: 'primary', size: 'lg', icon: 'download', onClick: function () {
            QS.reports.interview(iv, bank, { expected: inclExp.checked }).then(function (b) { U.download('Interview_' + U.slug(iv.candidate) + '_' + new Date(iv.finishedAt).toISOString().slice(0, 10) + '.pdf', b); QS.ui.toast('PDF downloaded', 'good'); });
          } }),
          ctx.btn('Export JSON', { kind: 'ghost', icon: 'upload', onClick: function () { U.download('interview_' + U.slug(iv.candidate) + '.json', JSON.stringify({ schema: 'quantskill/interview@2', bankVersion: bank.version, interview: iv, summary: compactSummary(bank, iv) }, null, 2), 'application/json'); } }),
          ctx.btn('New interview', { kind: 'ghost', icon: 'plus', onClick: function () { U.store.del('interview'); ctx.go('interview'); } })),
        h('label.qs-muted.qs-inline-check', inclExp, ' Include expected responses in the PDF')),
      h('div.qs-cat-grid', cards),
      h('div.qs-card.qs-reveal', h('div.qs-eyebrow', 'Overall notes'), notes));
    return { el: el };
  };
})();
