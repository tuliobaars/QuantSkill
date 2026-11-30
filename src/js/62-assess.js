/* ==========================================================================
   62-assess.js: assessment flow: setup -> self-rating -> quiz -> results
   ========================================================================== */
(function () {
  'use strict';
  var U = QS.util, h = U.h, E = QS.engine;
  var SCHEMA = 'quantskill/result@1';

  // ----------------------------------------------------------- session I/O
  function loadSession(bank) {
    var s = U.store.get('session', null);
    if (!s || s.finishedAt) return null;
    s.cats = s.cats.filter(function (c) { return bank.cat[c]; });
    return s;
  }
  function saveSession(s) { U.store.set('session', s); }
  function respsIn(s, cat) { return s.responses.filter(function (r) { return r.cat === cat; }); }

  function answerText(item, resp) {
    if (!resp || resp.dontKnow) return "I don't know";
    var o = item.options;
    if (item.type === 'multi') return (resp.choices || []).map(function (i) { return o[i]; }).join('; ') || '(nothing selected)';
    if (item.type === 'order') return (resp.order || []).map(function (i) { return o[i]; }).join('  →  ');
    return o[resp.choice];
  }
  function correctText(item, g) {
    var o = item.options, a = g.answer || [];
    if (item.type === 'multi') return a.map(function (i) { return o[i]; }).join('; ');
    if (item.type === 'order') return a.map(function (i) { return o[i]; }).join('  →  ');
    if (item.type === 'sjt') {
      var sc = g.scores || [], best = sc.length ? sc.indexOf(Math.max.apply(null, sc)) : a[0];
      return o[best] + ' (best response)';
    }
    return o[a[0]];
  }

  function finalize(ctx, s) {
    var bank = ctx.bank;
    s.finishedAt = Date.now();
    var summary = E.summarize(s, bank.autoByCat(), bank.cat);
    var result = { schema: SCHEMA, app: QS.version, bankVersion: bank.version, mode: ctx.S.mode, modeLabel: ctx.transport.label, session: s, summary: summary };
    var hist = U.store.get('history', []);
    hist.push(result);
    U.store.set('history', hist.slice(-8));
    U.store.del('session');
    ctx.S.lastResult = result;
    return ctx.transport.finish(result).then(function (srv) { result.server = srv || null; U.store.set('history', U.store.get('history', []).map(function (r) { return r.session.id === s.id ? result : r; })); return result; },
      function (err) { result.serverError = err.message; return result; });
  }
  QS.assess = { loadSession: loadSession, answerText: answerText, correctText: correctText };

  // =============================================================== SETUP
  QS.views.setup = function (ctx) {
    var bank = ctx.bank, cats = bank.categories, stats = bank.stats();
    var prof = U.store.get('profile', {});
    var pre = U.store.get('preselect', null); U.store.del('preselect');
    var existing = loadSession(bank);
    var sel = {}; cats.forEach(function (c) { sel[c.id] = pre ? pre.indexOf(c.id) >= 0 : true; });
    var len = U.store.get('length', 'standard');

    var name = h('input.qs-input', { type: 'text', value: prof.name || (ctx.transport.user && typeof ctx.transport.user === 'string' ? ctx.transport.user : ''), placeholder: 'Your name', autocomplete: 'name', required: true, maxlength: 80 });
    var email = h('input.qs-input', { type: 'text', value: prof.email || '', placeholder: 'Email or employee ID (optional)', maxlength: 120 });
    var team = h('input.qs-input', { type: 'text', value: prof.team || '', placeholder: 'Team (optional)', maxlength: 80 });
    var summary = h('div.qs-setup-summary');
    var go = ctx.btn('Continue', { kind: 'primary', size: 'lg', icon: 'arrow', iconRight: true, onClick: start });

    var catGrid = h('div.qs-pick-grid', cats.map(function (c) {
      var st = stats.byCat[c.id];
      var b = h('button.qs-pick', { type: 'button', style: ctx.catStyle(c), 'aria-pressed': String(sel[c.id]) },
        h('span.qs-pick-check', U.svg(QS.icons.check)),
        h('span.qs-pick-icon', ctx.catIcon(c.id)),
        h('span.qs-pick-label', c.label),
        h('span.qs-pick-meta', st.auto + ' questions · ' + st.topics + ' topics' + (st.starter ? ' · starter set' : '')));
      b.addEventListener('click', function () { sel[c.id] = !sel[c.id]; b.setAttribute('aria-pressed', String(sel[c.id])); QS.fx.sound.play('select'); paint(); });
      return b;
    }));
    var lenSeg = h('div.qs-seg.is-lg', Object.keys(E.LENGTHS).map(function (k) {
      var L = E.LENGTHS[k];
      return h('button', { type: 'button', 'data-v': k, onclick: function () { len = k; U.store.set('length', k); paint(); } },
        h('strong', L.label), h('small', L.perCat + ' per area · ' + L.blurb));
    }));
    function paint() {
      var n = cats.filter(function (c) { return sel[c.id]; }).length, per = E.LENGTHS[len].perCat;
      U.$$('button', lenSeg).forEach(function (b) { b.classList.toggle('is-on', b.dataset.v === len); });
      U.clear(summary).appendChild(h('span', h('strong', (n * per) + ' questions'), ' across ' + n + ' area' + (n === 1 ? '' : 's') + ' · about ' + Math.max(1, Math.round(n * per * 0.6)) + ' minutes'));
      go.disabled = !n;
    }
    function start() {
      var nm = name.value.trim();
      if (!nm) { name.focus(); name.classList.add('is-invalid'); QS.ui.toast('Please enter your name. It appears on your report.', 'bad'); return; }
      var chosen = cats.filter(function (c) { return sel[c.id]; }).map(function (c) { return c.id; });
      U.store.set('profile', { name: nm, email: email.value.trim(), team: team.value.trim() });
      var s = {
        id: U.uid('qs-'), schema: SCHEMA, app: QS.version, bankVersion: bank.version, mode: ctx.S.mode,
        user: { name: nm, email: email.value.trim(), team: team.value.trim() },
        cats: chosen, length: len, perCat: E.LENGTHS[len].perCat, selfRatings: {}, selfRatingsLocked: false,
        responses: [], catIdx: 0, current: null, xp: 0, streak: 0, bestStreak: 0,
        startedAt: Date.now(), seed: U.hashStr(nm + Date.now())
      };
      saveSession(s);
      ctx.go('calibrate');
    }
    name.addEventListener('input', function () { name.classList.remove('is-invalid'); });
    paint();

    var el = h('div.qs-page.qs-setup',
      existing ? h('div.qs-banner.qs-reveal',
        U.svg(QS.icons.info),
        h('div', h('strong', 'You have an assessment in progress'), h('span', (existing.user.name || '') + ' · ' + existing.responses.length + ' answered')),
        ctx.btn('Resume', { kind: 'primary', onClick: function () { ctx.go(existing.selfRatingsLocked ? 'quiz' : 'calibrate'); } }),
        ctx.btn('Discard', { kind: 'ghost', onClick: function () { U.store.del('session'); ctx.rerender(); } })) : null,
      h('header.qs-page-head',
        h('div.qs-eyebrow.qs-reveal', 'Assessment'),
        h('h1.qs-h1.qs-reveal', 'Let\'s set things up.'),
        h('p.qs-lede.qs-reveal', 'Choose the skill areas to measure. Questions adapt to you: they get harder as you get them right, so nobody gets a perfect score by accident.')),
      h('div.qs-card.qs-form.qs-reveal',
        h('label.qs-field', h('span', 'Name'), name),
        h('label.qs-field', h('span', 'Email / ID'), email),
        h('label.qs-field', h('span', 'Team'), team)),
      h('h3.qs-h3.qs-reveal', 'Skill areas'),
      h('div.qs-reveal', catGrid),
      h('h3.qs-h3.qs-reveal', 'Length'),
      h('div.qs-reveal', lenSeg),
      h('div.qs-setup-foot.qs-reveal', summary, go));
    return { el: el, mount: function () { if (!name.value) name.focus(); } };
  };

  // =========================================================== CALIBRATE
  QS.views.calibrate = function (ctx) {
    var bank = ctx.bank, s = loadSession(bank);
    if (!s) { setTimeout(function () { ctx.go('assess'); }); return { el: h('div') }; }
    if (s.selfRatingsLocked) { setTimeout(function () { ctx.go('quiz'); }); return { el: h('div') }; }
    var lock = ctx.btn('Lock in & start', { kind: 'primary', size: 'lg', icon: 'lock', onClick: lockIn });
    var cards = s.cats.map(function (cid, i) {
      var c = bank.cat[cid];
      var desc = h('div.qs-rate-desc');
      var seg = h('div.qs-rate-seg', { role: 'radiogroup', 'aria-label': 'Self-rating for ' + c.label }, E.LEVELS.map(function (lv) {
        var b = h('button', { type: 'button', role: 'radio', 'data-v': lv.n, 'aria-checked': String(s.selfRatings[cid] === lv.n) },
          h('strong', String(lv.n)), h('small', lv.name));
        b.addEventListener('mouseenter', function () { showDesc(lv.n, true); });
        b.addEventListener('focus', function () { showDesc(lv.n, true); });
        b.addEventListener('mouseleave', function () { showDesc(s.selfRatings[cid] || 0); });
        b.addEventListener('click', function () {
          s.selfRatings[cid] = lv.n; saveSession(s); QS.fx.sound.play('select'); QS.fx.haptic();
          U.$$('button', seg).forEach(function (x) { x.setAttribute('aria-checked', String(+x.dataset.v === lv.n)); });
          card.classList.add('is-done'); showDesc(lv.n); check();
        });
        return b;
      }));
      function showDesc(n, preview) {
        U.clear(desc);
        if (!n) { desc.appendChild(h('span.qs-muted', 'Hover or tap a level to see what it means.')); return; }
        desc.appendChild(h('span.qs-rate-desc-lv' + (preview ? '.is-preview' : ''), 'Level ' + n + ' · ' + E.LEVELS[n - 1].name));
        desc.appendChild(h('span', c.levels[n - 1] || ''));
      }
      var card = h('div.qs-rate-card.qs-reveal' + (s.selfRatings[cid] ? '.is-done' : ''), { style: Object.assign(ctx.catStyle(c), { transitionDelay: (i * 50) + 'ms' }) },
        h('div.qs-rate-head', h('span.qs-rate-icon', ctx.catIcon(cid)), h('div', h('h3', c.label), h('p', c.tagline)), h('span.qs-rate-check', U.svg(QS.icons.check))),
        seg, desc);
      showDesc(s.selfRatings[cid] || 0);
      return card;
    });
    function check() { lock.disabled = s.cats.some(function (c) { return !s.selfRatings[c]; }); }
    function lockIn() {
      s.selfRatingsLocked = true; s.ratedAt = Date.now(); saveSession(s);
      ctx.transport.startSession(s).catch(function () { /* non-fatal */ });
      QS.fx.sound.play('streak');
      ctx.go('quiz');
    }
    check();
    var el = h('div.qs-page.qs-calibrate',
      h('header.qs-page-head',
        h('div.qs-eyebrow.qs-reveal', 'Step 1 of 2 · Predict'),
        h('h1.qs-h1.qs-reveal', 'Before we measure, predict.'),
        h('p.qs-lede.qs-reveal', 'Rate yourself in each area. Pick the description that matches what you can do today, on your own and without looking things up. These are locked once you start, and the gap between prediction and measurement is part of your result.')),
      h('div.qs-rate-list', cards),
      h('div.qs-setup-foot.is-sticky', h('span.qs-muted', s.cats.length + ' areas · ' + s.perCat + ' questions each'), lock));
    return { el: el };
  };

  // ================================================================= QUIZ
  QS.views.quiz = function (ctx) {
    var bank = ctx.bank, s = loadSession(bank), T = ctx.transport;
    if (!s) { setTimeout(function () { ctx.go('assess'); }); return { el: h('div') }; }
    if (!s.selfRatingsLocked) { setTimeout(function () { ctx.go('calibrate'); }); return { el: h('div') }; }
    var el = h('div.qs-quiz'), top = h('div.qs-quiz-top'), stage = h('div.qs-quiz-stage'), dock = h('div.qs-quiz-dock');
    el.appendChild(top); el.appendChild(stage); el.appendChild(dock);
    var cur = null; // {item, sel, order, graded, busy}
    var xpEl, streakEl;

    function cat() { return bank.cat[s.cats[s.catIdx]]; }
    function paintTop() {
      var c = cat(); if (!c) return;
      el.setAttribute('style', ''); Object.keys(ctx.catStyle(c)).forEach(function (k) { el.style.setProperty(k, ctx.catStyle(c)[k]); });
      var rs = respsIn(s, c.id), k = Math.max(1, Math.min(cur && cur.graded ? rs.length : rs.length + 1, s.perCat));
      var totalDone = s.responses.length, total = s.cats.length * s.perCat;
      U.clear(top).appendChild(h('div.qs-quiz-top-inner',
        h('button.qs-icon-btn.qs-quiz-exit', { type: 'button', 'aria-label': 'Pause assessment', onclick: pause }, U.svg(QS.icons.x)),
        h('div.qs-quiz-cat', h('span.qs-quiz-cat-icon', ctx.catIcon(c.id)), h('div', h('strong', c.label), h('small', 'Area ' + (s.catIdx + 1) + ' of ' + s.cats.length + ' · Question ' + k + ' of ' + s.perCat))),
        h('div.qs-quiz-segs', Array.apply(null, Array(s.perCat)).map(function (_, i) {
          var r = rs[i];
          return h('span.qs-seg-pip' + (r ? (r.confidence === 'none' ? '.is-skip' : r.score >= 0.999 ? '.is-good' : r.score > 0 ? '.is-part' : '.is-bad') : i === rs.length ? '.is-now' : ''));
        })),
        h('div.qs-quiz-stats',
          streakEl = h('div.qs-streak' + (s.streak >= 3 ? '.is-hot' : ''), { title: 'Streak' }, U.svg(QS.icons.flame), h('span', String(s.streak))),
          xpEl = h('div.qs-xp', { title: 'Experience points' }, h('strong', String(Math.max(0, s.xp))), h('small', 'XP')))));
      top.appendChild(h('div.qs-quiz-progress', h('i', { style: { width: (100 * totalDone / total) + '%' } })));
    }

    function next() {
      if (s.catIdx >= s.cats.length) return finish();
      var c = cat(), rs = respsIn(s, c.id);
      if (rs.length >= s.perCat) return interstitial(c);
      var item = s.current && s.current.cat === c.id ? bank.byId[s.current.itemId] : null;
      if (!item) {
        var pool = bank.auto(c.id);
        item = E.selectNext(pool, rs, U.mulberry32(s.seed + s.responses.length * 7919));
        if (!item) return interstitial(c); // bank exhausted
        var idx = item.options.map(function (_, i) { return i; }), order = U.shuffle(idx, U.mulberry32(s.seed ^ U.hashStr(item.id)));
        if (item.type === 'order') { var tries = 0; while (order.every(function (v, i) { return v === i; }) && tries++ < 10) order = U.shuffle(idx); }
        s.current = { cat: c.id, itemId: item.id, order: order, shownAt: Date.now() };
        saveSession(s);
      } else if (!s.current.shownAt) { s.current.shownAt = Date.now(); }
      renderQuestion(item);
    }

    function renderQuestion(item) {
      paintTop();
      cur = { item: item, sel: item.type === 'multi' ? [] : null, order: s.current.order.slice(), graded: false, busy: false };
      var hint = { multi: 'Select all that apply', order: 'Drag or use the arrows to put these in the right order', sjt: 'Scenario: choose the best response' }[item.type];
      var opts;
      if (item.type === 'order') {
        opts = h('ol.qs-order');
        renderOrder(opts);
      } else {
        opts = h('div.qs-options' + (item.type === 'multi' ? '.is-multi' : ''), { role: item.type === 'multi' ? 'group' : 'radiogroup' }, s.current.order.map(function (oi, k) {
          var b = h('button.qs-option', { type: 'button', 'data-oi': oi, role: item.type === 'multi' ? 'checkbox' : 'radio', 'aria-checked': 'false', style: { '--k': k } },
            h('span.qs-option-key', String.fromCharCode(65 + k)),
            h('span.qs-option-text', { html: U.md(item.options[oi]) }),
            h('span.qs-option-mark'));
          b.addEventListener('click', function () { choose(oi); });
          return b;
        }));
      }
      var card = h('article.qs-qcard', { 'aria-live': 'polite' },
        h('div.qs-qmeta',
          h('span.qs-diff.is-' + item.difficulty.toLowerCase(), item.difficulty),
          h('span', item.topic),
          item.status === 'starter' ? h('span.qs-chip.is-mini', 'starter item') : null),
        h('h2.qs-qprompt', { html: U.md(item.prompt) }),
        item.code ? h('pre.qs-code', h('code', { html: U.highlight(item.code, item.lang) })) : null,
        hint ? h('div.qs-qhint', U.svg(QS.icons.info), hint) : null,
        opts);
      U.clear(stage).appendChild(card);
      requestAnimationFrame(function () { card.classList.add('is-in'); });
      renderDock();
    }

    function renderOrder(list) {
      U.clear(list);
      cur.order.forEach(function (oi, k) {
        var li = h('li.qs-order-item', { draggable: 'true', 'data-oi': oi },
          h('span.qs-order-grip', U.svg(QS.icons.grip)),
          h('span.qs-order-n', String(k + 1)),
          h('span.qs-order-text', { html: U.md(cur.item.options[oi]) }),
          h('span.qs-order-btns',
            h('button.qs-icon-btn.is-sm', { type: 'button', 'aria-label': 'Move up', disabled: k === 0 || null, onclick: function () { move(k, k - 1); } }, U.svg(QS.icons.up)),
            h('button.qs-icon-btn.is-sm', { type: 'button', 'aria-label': 'Move down', disabled: k === cur.order.length - 1 || null, onclick: function () { move(k, k + 1); } }, U.svg(QS.icons.down))));
        li.addEventListener('dragstart', function (e) { if (cur.graded) return e.preventDefault(); li.classList.add('is-drag'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(k)); });
        li.addEventListener('dragend', function () { li.classList.remove('is-drag'); });
        li.addEventListener('dragover', function (e) { e.preventDefault(); li.classList.add('is-over'); });
        li.addEventListener('dragleave', function () { li.classList.remove('is-over'); });
        li.addEventListener('drop', function (e) { e.preventDefault(); li.classList.remove('is-over'); var from = +e.dataTransfer.getData('text/plain'); if (!isNaN(from)) move(from, k); });
        // touch / pointer drag
        var grip = li.firstChild;
        grip.addEventListener('pointerdown', function (e) {
          if (cur.graded || e.pointerType === 'mouse') return;
          e.preventDefault(); li.classList.add('is-drag');
          var startY = e.clientY, hgt = li.getBoundingClientRect().height + 10;
          var mv = function (ev) { li.style.transform = 'translateY(' + (ev.clientY - startY) + 'px)'; };
          var up = function (ev) {
            document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up);
            li.style.transform = ''; li.classList.remove('is-drag');
            var delta = Math.round((ev.clientY - startY) / hgt); if (delta) move(k, U.clamp(k + delta, 0, cur.order.length - 1));
          };
          document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
        });
        list.appendChild(li);
      });
    }
    function move(from, to) {
      if (cur.graded || from === to) return;
      var o = cur.order.slice(), x = o.splice(from, 1)[0]; o.splice(to, 0, x); cur.order = o;
      cur.sel = 'ordered';
      renderOrder(U.$('.qs-order', stage)); QS.fx.sound.play('select'); renderDock(true);
    }

    function choose(oi) {
      if (cur.graded || cur.busy) return;
      var it = cur.item;
      if (it.type === 'multi') {
        var i = cur.sel.indexOf(oi); if (i >= 0) cur.sel.splice(i, 1); else cur.sel.push(oi);
      } else cur.sel = oi;
      U.$$('.qs-option', stage).forEach(function (b) {
        var on = it.type === 'multi' ? cur.sel.indexOf(+b.dataset.oi) >= 0 : +b.dataset.oi === cur.sel;
        b.classList.toggle('is-selected', on); b.setAttribute('aria-checked', String(on));
      });
      QS.fx.sound.play('select'); QS.fx.haptic(8);
      renderDock(true);
    }
    function hasSel() { return cur && (cur.item.type === 'order' ? true : cur.item.type === 'multi' ? cur.sel.length > 0 : cur.sel !== null); }

    function renderDock(keep) {
      var ready = hasSel();
      if (keep && U.$('.qs-stakes', dock)) { U.$$('.qs-stake', dock).forEach(function (b) { b.disabled = !ready; }); return; }
      U.clear(dock).appendChild(h('div.qs-dock-inner',
        h('div.qs-dock-label', 'How sure are you?', h('small', 'Your stake multiplies the XP you win or lose.')),
        h('div.qs-stakes',
          h('button.qs-stake.is-none', { type: 'button', onclick: function () { submit('none'); } }, h('strong', "I don't know"), h('small', '0 XP, no penalty'), h('kbd', '0')),
          ['low', 'mid', 'high'].map(function (k, i) {
            var c = E.CONF[k], base = E.DIFF_XP[cur.item.difficulty];
            return h('button.qs-stake.is-' + k, { type: 'button', disabled: !ready || null, onclick: function () { submit(k); } },
              h('strong', c.label + ' ' + c.short), h('small', '+' + base * c.gain + ' / ' + (c.loss ? base * c.loss : '0')), h('kbd', 'JKL'.charAt(i)));
          }))));
    }

    function submit(conf) {
      if (!cur || cur.graded || cur.busy) return;
      if (conf !== 'none' && !hasSel()) { QS.ui.toast('Choose an answer first, or pick "I don\'t know".'); return; }
      cur.busy = true;
      var it = cur.item, resp = conf === 'none' ? { dontKnow: true } : it.type === 'multi' ? { choices: cur.sel.slice().sort() } : it.type === 'order' ? { order: cur.order.slice() } : { choice: cur.sel };
      var timeMs = Date.now() - (s.current.shownAt || Date.now());
      dock.classList.add('is-busy');
      T.grade(it, resp, { sessionId: s.id, confidence: conf, timeMs: timeMs }).then(function (g) {
        var streakBefore = s.streak;
        s.streak = g.score >= 0.999 ? s.streak + 1 : 0;
        s.bestStreak = Math.max(s.bestStreak, s.streak);
        var xp = E.xpFor(g.score, conf, it.difficulty, s.streak);
        s.xp += xp;
        var rec = {
          itemId: it.id, cat: it.cat, topic: it.topic, difficulty: it.difficulty, type: it.type, a: it.a, b: it.b, c: it.c,
          response: resp, score: g.score, correct: g.correct, partial: g.partial, confidence: conf, xp: xp, timeMs: timeMs, at: Date.now(),
          prompt: it.prompt, code: it.code || '', lang: it.lang, yourAnswer: answerText(it, resp), correctAnswer: correctText(it, g), explanation: g.explanation || it.explanation || ''
        };
        s.responses.push(rec);
        s.current = null;
        saveSession(s);
        cur.graded = true; cur.busy = false;
        dock.classList.remove('is-busy');
        showFeedback(rec, g, streakBefore);
      }).catch(function (err) {
        cur.busy = false; dock.classList.remove('is-busy');
        QS.ui.toast('Could not grade this answer: ' + err.message + '. Please try again.', 'bad', 6000);
      });
    }

    function showFeedback(rec, g, streakBefore) {
      var it = cur.item, ans = g.answer || [], card = U.$('.qs-qcard', stage);
      card.classList.add('is-graded');
      var kind = rec.confidence === 'none' ? 'skip' : rec.score >= 0.999 ? 'good' : rec.score > 0 ? 'part' : 'bad';
      card.classList.add('is-' + kind);
      if (it.type === 'order') {
        U.$$('.qs-order-item', stage).forEach(function (li, k) {
          var oi = +li.dataset.oi, pos = ans.indexOf(oi);
          li.classList.add(pos === k ? 'is-correct' : 'is-wrong');
          li.appendChild(h('span.qs-order-true', pos === k ? U.svg(QS.icons.check) : h('span', '→ ' + (pos + 1))));
        });
      } else {
        var best = it.type === 'sjt' && g.scores ? g.scores.indexOf(Math.max.apply(null, g.scores)) : null;
        U.$$('.qs-option', stage).forEach(function (b) {
          var oi = +b.dataset.oi, isAns = best !== null ? oi === best : ans.indexOf(oi) >= 0, chosen = b.classList.contains('is-selected');
          b.disabled = true;
          if (isAns) b.classList.add('is-correct');
          else if (chosen) b.classList.add(it.type === 'sjt' && g.scores && g.scores[oi] > 0 ? 'is-partial' : 'is-wrong');
          if (it.type === 'sjt' && g.scores) b.appendChild(h('span.qs-option-score', Math.round(g.scores[oi] * 100) + '%'));
        });
      }
      var head = { good: ['Correct!', 'check'], part: ['Partly right', 'minus'], bad: ['Not quite', 'x'], skip: ['Good call, that\'s honest.', 'info'] }[kind];
      if (kind === 'good' && rec.confidence === 'high') head[0] = ['Nailed it.', 'Certain and correct.', 'Flawless.'][s.responses.length % 3];
      if (kind === 'bad' && rec.confidence === 'high') head[0] = 'Ouch, certain but wrong.';
      var lastCat = respsIn(s, it.cat).length >= s.perCat;
      var cont = ctx.btn(lastCat ? 'Finish area' : 'Continue', { kind: 'primary', icon: 'arrow', iconRight: true, kbd: '↵', onClick: advance });
      U.clear(dock).appendChild(h('div.qs-feedback.is-' + kind,
        h('div.qs-feedback-head',
          h('span.qs-feedback-icon', U.svg(QS.icons[head[1]])),
          h('div', h('strong', head[0]), h('small', kind === 'skip' ? 'No XP lost. Not knowing is information too.' : Math.round(rec.score * 100) + '% · ' + E.CONF[rec.confidence].label + ' ' + E.CONF[rec.confidence].short)),
          h('span.qs-xp-delta' + (rec.xp >= 0 ? '.is-pos' : '.is-neg'), (rec.xp > 0 ? '+' : '') + rec.xp + ' XP')),
        kind !== 'good' && rec.correctAnswer ? h('div.qs-feedback-ans', h('small', it.type === 'sjt' ? 'Best response' : 'Correct answer'), h('span', { html: U.md(rec.correctAnswer.replace(/ \(best response\)$/, '')) })) : null,
        rec.explanation ? h('p.qs-feedback-expl', { html: U.md(rec.explanation) }) : null,
        h('div.qs-feedback-foot', cont)));
      setTimeout(function () { cont.focus({ preventScroll: true }); }, 50);
      // juice
      QS.fx.sound.play(kind === 'good' ? 'correct' : kind === 'part' ? 'partial' : kind === 'bad' ? 'wrong' : 'click');
      QS.fx.haptic(kind === 'good' ? 10 : 30);
      paintTop();
      if (xpEl) { xpEl.classList.add('is-bump'); QS.fx.countUp(xpEl.firstChild, Math.max(0, s.xp), 600); }
      if (s.streak > streakBefore && [3, 5, 10, 15].indexOf(s.streak) >= 0) {
        QS.ui.toast(s.streak + ' in a row! ' + (s.streak >= 10 ? 'Unstoppable.' : s.streak >= 5 ? 'On fire.' : 'Nice streak.'), 'fire');
        QS.fx.sound.play('streak');
        if (s.streak >= 5) QS.fx.confetti({ count: 60 + s.streak * 6, y: 0.15, power: 7 });
      }
    }

    function advance() { next(); }

    function interstitial(c) {
      var rs = respsIn(s, c.id);
      var est = E.eap(rs), lv = E.level(est.theta), lvVal = E.levelValue(est.theta);
      var score = E.domainScore(est.theta, bank.auto(c.id));
      var self = s.selfRatings[c.id], gap = self ? self - lvVal : null;
      var isLast = s.catIdx >= s.cats.length - 1;
      var nextCat = isLast ? null : bank.cat[s.cats[s.catIdx + 1]];
      var ring = QS.fx.ring({ value: score, size: 200, stroke: 14, color: '#ffffff', color2: '#ffffff', label: score, sub: 'skill score', autoplay: false });
      var lvEl = h('div.qs-inter-level', h('small', 'Measured level'), h('strong', lv.name), h('span', lvVal.toFixed(1) + ' / 5 · 95% ' + E.levelValue(est.theta - 1.96 * est.se).toFixed(1) + '–' + E.levelValue(est.theta + 1.96 * est.se).toFixed(1)));
      var cmp = self ? h('div.qs-inter-cmp',
        h('div', h('small', 'You predicted'), h('strong', String(self)), h('span', E.LEVELS[self - 1].name)),
        h('div.qs-inter-arrow', U.svg(QS.icons.arrow)),
        h('div', h('small', 'We measured'), h('strong', lvVal.toFixed(1)), h('span', lv.name)),
        ctx.gapChip(gap)) : null;
      var xpCat = rs.reduce(function (a, r) { return a + r.xp; }, 0);
      var correct = rs.filter(function (r) { return r.score >= 0.999; }).length;
      var ov = h('div.qs-inter', { style: ctx.catStyle(c), role: 'dialog', 'aria-label': c.label + ' complete' },
        h('div.qs-inter-inner',
          h('div.qs-eyebrow.is-light', 'Area complete · ' + (s.catIdx + 1) + ' of ' + s.cats.length),
          h('h2.qs-inter-title', ctx.catIcon(c.id), c.label),
          h('div.qs-inter-main', ring, lvEl),
          cmp,
          h('div.qs-inter-stats',
            h('div', h('strong', correct + '/' + rs.length), h('small', 'correct')),
            h('div', h('strong', (xpCat > 0 ? '+' : '') + xpCat), h('small', 'XP earned')),
            h('div', h('strong', String(s.bestStreak)), h('small', 'best streak'))),
          ctx.btn(isLast ? 'See my results' : 'Next: ' + nextCat.label, { kind: 'white', size: 'lg', icon: 'arrow', iconRight: true, kbd: '↵', onClick: function () {
            ov.classList.add('is-out');
            setTimeout(function () { ov.remove(); s.catIdx++; s.current = null; s.streak = s.streak; saveSession(s); next(); }, 380);
          } })));
      U.clear(stage); U.clear(dock);
      el.appendChild(ov);
      requestAnimationFrame(function () {
        ov.classList.add('is-in');
        setTimeout(function () { ring.qsPlay(); }, 350);
        setTimeout(function () { lvEl.classList.add('is-in'); QS.fx.sound.play('levelup'); if (lv.n >= 4 || (self && lvVal >= self)) QS.fx.confetti({ colors: [c.color, c.color2, '#ffffff'], y: 0.3 }); }, 1300);
        setTimeout(function () { if (cmp) cmp.classList.add('is-in'); }, 1900);
      });
    }

    function finish() {
      U.clear(stage); U.clear(dock);
      stage.appendChild(h('div.qs-crunch', h('div.qs-crunch-orb'), h('h2', 'Calculating your profile…'), h('p', 'Estimating ability per area with item response theory')));
      var t0 = Date.now();
      finalize(ctx, s).then(function () {
        setTimeout(function () { ctx.go('results'); }, Math.max(0, 1600 - (Date.now() - t0)));
      });
    }

    function pause() {
      var m = QS.ui.modal(h('div.qs-modal-body',
        h('h3', 'Pause the assessment?'),
        h('p', 'Your progress is saved on this device. Resume any time from the home page. Questions you have answered stay answered.'),
        h('div.qs-modal-actions',
          ctx.btn('Keep going', { kind: 'primary', onClick: function () { m.close(); } }),
          ctx.btn('Pause & exit', { kind: 'ghost', onClick: function () { m.close(); ctx.go(''); } }))));
    }

    function onKey(e) {
      if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
      if (U.$('.qs-modal')) return;
      var inter = U.$('.qs-inter.is-in .qs-btn', el);
      if (e.key === 'Enter') {
        if (inter) { e.preventDefault(); inter.click(); return; }
        if (cur && cur.graded) { e.preventDefault(); advance(); return; }
        if (cur && hasSel() && !(e.target && e.target.classList && e.target.classList.contains('qs-option'))) { e.preventDefault(); submit('mid'); }
        return;
      }
      if (!cur || cur.graded || e.metaKey || e.ctrlKey || e.altKey) return;
      var k = e.key.toLowerCase();
      if (k === 'j') return submit('low');
      if (k === 'k') return submit('mid');
      if (k === 'l') return submit('high');
      if (k === '0' || k === '?') return submit('none');
      if (cur.item.type !== 'order') {
        var n = /^[1-6]$/.test(k) ? +k - 1 : /^[a-f]$/.test(k) ? k.charCodeAt(0) - 97 : -1;
        if (n >= 0 && n < cur.order.length) { e.preventDefault(); choose(s.current ? s.current.order[n] : cur.order[n]); }
      }
    }
    document.addEventListener('keydown', onKey);

    return {
      el: el, focus: true,
      mount: function () { next(); },
      destroy: function () { document.removeEventListener('keydown', onKey); }
    };
  };

  // ============================================================== RESULTS
  QS.views.results = function (ctx) {
    var bank = ctx.bank, R = ctx.S.lastResult;
    if (!R) { var hist = U.store.get('history', []); R = hist[hist.length - 1]; ctx.S.lastResult = R; }
    if (!R) {
      return { el: h('div.qs-page.qs-empty', h('h1.qs-h1', 'No results yet'), h('p.qs-lede', 'Take an assessment to see your skill profile.'),
        ctx.btn('Start assessment', { kind: 'primary', size: 'lg', onClick: function () { ctx.go('assess'); } })) };
    }
    var S = R.summary, sess = R.session, O = S.overall, cats = S.categories;
    var user = sess.user || {};

    var radar = cats.length >= 3 ? QS.fx.radar({
      axes: cats.map(function (c) { var m = bank.cat[c.id] || {}; return { label: m.short || c.id, color: m.color }; }), size: 440,
      series: [
        { id: 'self', values: cats.map(function (c) { return c.selfRating || 0; }), color: '#8e8e93', dashed: true, fill: false },
        { id: 'meas', values: cats.map(function (c) { return c.levelValue; }), color: '#0a84ff' }
      ]
    }) : null;

    var catCards = cats.map(function (c, i) {
      var m = bank.cat[c.id] || { label: c.id, color: '#0071e3', levels: [] };
      var ring = QS.fx.ring({ value: c.score, size: 96, stroke: 9, color: m.color, color2: m.color2, label: c.score, sub: 'score', autoplay: false });
      var range = h('div.qs-range',
        h('div.qs-range-track', [1, 2, 3, 4, 5].map(function (n) { return h('i', { style: { left: ((n - 1) / 4 * 100) + '%' } }); })),
        h('div.qs-range-band', { style: { left: ((c.ciLow - 1) / 4 * 100) + '%', width: ((c.ciHigh - c.ciLow) / 4 * 100) + '%' } }),
        h('div.qs-range-dot', { style: { left: ((c.levelValue - 1) / 4 * 100) + '%' }, title: 'Measured ' + c.levelValue.toFixed(1) }),
        c.selfRating ? h('div.qs-range-self', { style: { left: ((c.selfRating - 1) / 4 * 100) + '%' }, title: 'Self-rating ' + c.selfRating }) : null,
        h('div.qs-range-labels', E.LEVELS.map(function (l) { return h('span', l.name); })));
      var details = h('div.qs-cat-details',
        h('h4', 'By difficulty'),
        QS.fx.bars(E.DIFF_ORDER.map(function (d) { var b = c.byDifficulty[d]; return { label: d, value: b.n ? b.mean : null, note: b.n ? Math.round(b.mean * 100) + '% · ' + b.n : '–', color: { Easy: '#059669', Moderate: '#0284C7', Advanced: '#9333EA' }[d] }; })),
        h('h4', 'By topic'),
        QS.fx.bars(c.byTopic.map(function (t) { return { label: t.key, value: t.mean, note: Math.round(t.mean * 100) + '% · ' + t.n, color: m.color }; })));
      var card = h('article.qs-cat-card.qs-reveal', { style: Object.assign(ctx.catStyle(m), { transitionDelay: (i * 70) + 'ms' }) },
        h('div.qs-cat-card-head',
          h('span.qs-cat-card-icon', ctx.catIcon(c.id)),
          h('div', h('h3', m.label), h('div.qs-cat-card-level', h('strong', c.levelName), h('span', 'Level ' + c.levelValue.toFixed(1) + ' · 95% ' + c.ciLow.toFixed(1) + '–' + c.ciHigh.toFixed(1)))),
          ring),
        range,
        h('div.qs-cat-card-foot', ctx.gapChip(c.gap), h('span.qs-chip', c.correct + '/' + c.n + ' correct'), h('span.qs-chip', c.calibration.label)),
        h('p.qs-cat-card-desc', m.levels[c.level - 1] || ''),
        h('details.qs-details', h('summary', 'Topic breakdown'), details));
      card.qsOnReveal = function () { ring.qsPlay(120); };
      return card;
    });

    var cal = S.calibration;
    var calCard = h('div.qs-card.qs-cal.qs-reveal',
      h('div.qs-eyebrow', 'Calibration'),
      h('h3.qs-h3', cal.label),
      h('p.qs-muted', cal.n ? 'On average you stated ' + Math.round(cal.meanConfidence * 100) + '% confidence and scored ' + Math.round(cal.meanScore * 100) + '%. ' + (cal.label === 'Overconfident' ? 'Slow down on the "Certain" button.' : cal.label === 'Underconfident' ? 'You know more than you think. Back yourself.' : 'Your confidence tracks your accuracy well.') : 'Not enough rated answers.'),
      QS.fx.bars(['low', 'mid', 'high'].map(function (k, i) {
        var b = cal.buckets[k]; return { label: E.CONF[k].label, value: b.n ? b.accuracy : null, note: b.n ? Math.round(b.accuracy * 100) + '% right · ' + b.n : '–', color: ['#94a3b8', '#60a5fa', '#6366f1'][i] };
      })));

    var topics = [];
    cats.forEach(function (c) { c.byTopic.forEach(function (t) { topics.push({ cat: c.id, topic: t.key, mean: t.mean, n: t.n }); }); });
    var weak = topics.filter(function (t) { return t.mean < 0.75; }).sort(function (a, b) { return a.mean - b.mean || b.n - a.n; }).slice(0, 5);
    var strong = topics.filter(function (t) { return t.mean >= 0.999; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 4);
    var topicRow = function (t) {
      var m = bank.cat[t.cat] || {};
      return h('div.qs-focus-row', { style: ctx.catStyle(m) }, h('span.qs-focus-dot'), h('div', h('strong', t.topic), h('small', m.label + ' · ' + t.n + ' question' + (t.n === 1 ? '' : 's'))), h('span.qs-focus-score', Math.round(t.mean * 100) + '%'));
    };
    var focusCard = h('div.qs-card.qs-focus.qs-reveal',
      h('div.qs-eyebrow', 'Focus next'),
      h('h3.qs-h3', weak.length ? 'Where practice pays off most' : 'No weak spots in this sample'),
      weak.length ? h('div.qs-focus-list', weak.map(topicRow)) : h('p.qs-muted', 'Every topic you saw scored 75% or more. Try a Deep assessment to probe further.'),
      strong.length ? h('div', h('h4.qs-focus-sub', 'Proven strengths'), h('div.qs-focus-list', strong.map(topicRow))) : null);

    var badgeGrid = h('div.qs-badges', E.BADGES.filter(function (b) { return !b.cat || sess.cats.indexOf(b.cat) >= 0; }).map(function (b, i) {
      var got = S.badges.indexOf(b.id) >= 0;
      return h('div.qs-badge.qs-reveal' + (got ? '.is-earned' : ''), { style: { transitionDelay: (i * 40) + 'ms' }, title: b.desc },
        h('div.qs-badge-medal', U.svg(QS.icons[b.icon] || (b.icon.indexOf('cat_') === 0 ? QS.icons[b.icon] : QS.icons.star))),
        h('strong', b.name), h('small', b.desc));
    }));

    var status = h('div.qs-save-status');
    if (R.server && R.server.saved) status.appendChild(h('span.qs-chip.is-good', U.svg(QS.icons.lock), R.server.verified ? 'Saved on server · graded & verified server-side' : 'Saved on server'));
    else if (R.serverError) status.appendChild(h('span.qs-chip.is-bad', 'Server save failed: ' + R.serverError));
    else status.appendChild(h('span.qs-chip', 'Stored on this device · export to share'));

    var pdfBtn = ctx.btn('Download PDF report', { kind: 'primary', size: 'lg', icon: 'download', onClick: function () {
      pdfBtn.disabled = true; pdfBtn.classList.add('is-loading');
      QS.reports.assessment(R, bank).then(function (blob) {
        var fn = 'QuantSkill_' + U.slug(user.name) + '_' + new Date(sess.finishedAt).toISOString().slice(0, 10) + '.pdf';
        U.download(fn, blob);
        QS.ui.toast('PDF report downloaded', 'good');
        if (ctx.transport.secure) blobToB64(blob).then(function (b64) { return ctx.transport.archive(fn, b64); }).catch(function () { /* optional */ });
      }).catch(function (e) { console.error(e); QS.ui.toast('PDF failed: ' + e.message, 'bad'); })
        .then(function () { pdfBtn.disabled = false; pdfBtn.classList.remove('is-loading'); });
    } });

    var el = h('div.qs-page.qs-results',
      h('header.qs-results-hero',
        h('div.qs-eyebrow.qs-reveal', 'Your skill profile · ' + U.fmtDate(sess.finishedAt)),
        h('h1.qs-display.is-small.qs-reveal', user.name || 'Your results'),
        h('div.qs-results-overall.qs-reveal',
          h('div', h('small', 'Overall'), h('strong.qs-grad', O ? ctx.levelName(O.levelValue) : '–'), h('span', O ? O.levelValue.toFixed(1) + ' / 5 · score ' + O.score : '')),
          h('div', h('small', 'Self vs measured'), h('strong', O && O.gapMean !== null ? (O.gapMean > 0 ? '+' : '') + O.gapMean.toFixed(1) : '–'), h('span', O && O.gapMean !== null ? (O.gapMean >= 0.5 ? 'overrated on average' : O.gapMean <= -0.5 ? 'underrated on average' : 'well judged') : '')),
          h('div', h('small', 'Experience'), h('strong', S.xp.toLocaleString() + ' XP'), h('span', S.rank + ' · best streak ' + S.bestStreak))),
        h('div.qs-cta.is-center.qs-reveal', pdfBtn,
          ctx.btn('Export results', { kind: 'ghost', icon: 'upload', onClick: function () {
            U.download('quantskill_' + U.slug(user.name) + '_' + new Date(sess.finishedAt).toISOString().slice(0, 10) + '.json', JSON.stringify(R, null, 2), 'application/json');
          } }),
          ctx.btn('Retake', { kind: 'ghost', icon: 'redo', onClick: function () { ctx.go('assess'); } })),
        status),
      radar ? h('section.qs-card.qs-radar-card.qs-reveal',
        h('div.qs-radar-wrap', radar),
        h('div.qs-radar-side',
          h('div.qs-eyebrow', 'Reality check'),
          h('h3.qs-h3', 'What you predicted vs what you showed'),
          h('p.qs-muted', 'The dashed shape is your self-rating; the blue shape is your measured level. Where blue falls inside the dashed line, you overrated yourself.'),
          h('div.qs-legend', h('span.is-self', 'Self-rating'), h('span.is-meas', 'Measured')))) : null,
      h('h2.qs-h2.is-left.qs-reveal', 'By skill area'),
      h('div.qs-cat-grid', catCards),
      h('div.qs-two', h('div.qs-stack', calCard, focusCard),
        h('div.qs-card.qs-reveal', h('div.qs-eyebrow', 'Badges'), h('h3.qs-h3', S.badges.length + ' earned'), badgeGrid)));

    var played = false;
    return {
      el: el,
      mount: function () {
        if (radar) setTimeout(function () { radar.qsPlay(); }, 400);
        if (!played && S.badges.length && Date.now() - sess.finishedAt < 60000) { played = true; setTimeout(function () { QS.fx.confetti({ count: 200 }); QS.fx.sound.play('levelup'); }, 700); }
      }
    };
  };

  function blobToB64(blob) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(String(r.result).split(',')[1]); };
      r.onerror = rej; r.readAsDataURL(blob);
    });
  }
  QS.assess.blobToB64 = blobToB64;
})();
