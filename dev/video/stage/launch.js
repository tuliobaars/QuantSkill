/* QuantSkill launch film — 60 s, cut to the voice-over (window.VO from vo.py). */
(function () {
  'use strict';
  var S = Stage, E = S.E, kf = S.kf, prog = S.prog, el = S.el, clamp = S.clamp;
  var FPS = 60;
  window.DURATION = 60;
  var MK = window.MARKS || {};
  function M(shot, name, dflt) { var m = MK[shot] || {}; return m[name] != null ? m[name] / FPS : (dflt || 0); }
  var VO = (window.VO && window.VO.segments) || [];
  var seg = {}; VO.forEach(function (s) { seg[s.id] = s; });
  function st(id, d) { return seg[id] ? seg[id].start : d; }
  function en(id, d) { return seg[id] ? seg[id].end : d; }
  /* approximate time a word is spoken (proportional to character position) */
  function W(id, word, d) {
    var s = seg[id]; if (!s) return d;
    var i = s.caption.indexOf(word); if (i < 0) return d;
    return s.start + (s.end - s.start) * (i / s.caption.length);
  }

  /* The cut was timed against the reference voice-over (REF). A different recording
     (human, macOS say, ...) changes the sentence starts: every time below is warped
     piecewise-linearly so each section still starts with its sentence. */
  var REF = [[0, 0], [1.00, 's1'], [5.61, 's2'], [9.70, 's3'], [12.03, 's4'], [21.35, 's5'], [29.59, 's6'], [33.40, 's7'], [41.15, 's8'], [45.86, 's9'], [52.81, 's10'], [60, 60]];
  var ANCH = REF.map(function (r) { return [r[0], typeof r[1] === 'string' ? st(r[1], r[0]) : r[1]]; });
  function T(x) {
    for (var i = 1; i < ANCH.length; i++) if (x <= ANCH[i][0] || i === ANCH.length - 1) {
      var a = ANCH[i - 1], b = ANCH[i], p = (x - a[0]) / Math.max(1e-6, b[0] - a[0]);
      return a[1] + (b[1] - a[1]) * p;
    }
    return x;
  }
  function warp(o) { if (o.abs) return o; o = Object.assign({}, o); o.t0 = T(o.t0); o.t1 = T(o.t1); if (o.times) o.times = o.times.map(T); return o; }
  S = Object.assign({}, Stage, { clip: function (o) { return Stage.clip(warp(o)); }, text: function (o) { return Stage.text(warp(o)); }, custom: function (o) { return Stage.custom(warp(o)); } });

  S.bg({ t0: 0, t1: 60, theme: 'light', glows: [
    { c: 'rgba(37,99,235,.22)', x: 250, y: 150, s: 1.1, o: 1, ph: 0 },
    { c: 'rgba(168,85,247,.2)', x: 1650, y: 250, s: 1.0, o: 1, ph: 2 },
    { c: 'rgba(249,115,22,.14)', x: 1000, y: 1050, s: 1.2, o: 1, ph: 4 }] });

  /* footage helpers ------------------------------------------------------ */
  var WIN = 1560;
  function shotWin(shot, t0, t1, o) {           // window under a headline
    o = o || {};
    var base = { s: o.s || 0.8, y: o.y == null ? 75 : o.y };
    var pose = o.pose || [[0, { s: base.s * 1.03, y: base.y + 30, o: 0 }], [0.6, { s: base.s, y: base.y, o: 1 }, 'out5'], [t1 - t0, { s: base.s * 1.02, y: base.y, o: 1 }, 'lin']];
    return S.clip({ shot: shot, t0: t0, t1: t1, mode: 'window', onLight: true, w: WIN, url: o.url, speed: o.speed || 1, from: (o.from || 0) * FPS,
      cam: o.cam, pose: pose, fadeOut: o.fadeOut == null ? 0.35 : o.fadeOut, z: o.z });
  }
  function shotFull(shot, t0, t1, o) {
    o = o || {};
    return S.clip({ shot: shot, t0: t0, t1: t1, mode: 'full', speed: o.speed || 1, from: (o.from || 0) * FPS, cam: o.cam,
      pose: o.pose || [[0, { s: 1.02, o: 0 }], [0.45, { s: 1, o: 1 }, 'out']], fadeOut: o.fadeOut == null ? 0.3 : o.fadeOut, z: o.z });
  }
  function headline(t0, t1, lines, o) {
    o = o || {};
    return S.text(Object.assign({ t0: t0, t1: t1, size: 'md', y: 118, lines: lines, stagger: 0.07, dur: 0.6, out: 'up', outDur: 0.3 }, o));
  }

  /* ---------------------------------------------------------------- s1 0–5.4 */
  var c1 = M('selfrate', 'c1', 1.6);
  headline(0.5, 5.3, [[['Everyone is ', ''], ['above average.', 'grad']]], { delay: 0.3 });
  shotWin('selfrate', 0.3, 5.45, { from: Math.max(0, c1 - 1.4), speed: 0.95,
    cam: [[0, { s: 1.0, x: .5, y: .5 }], [2.5, { s: 1.22, x: .55, y: .55 }, 'io'], [5.1, { s: 1.3, x: .58, y: .62 }, 'io']] });

  /* ---------------------------------------------------------------- s2+s3 5.4–12.0 story */
  var s0 = M('story', 's0', 0.3), s1m = M('story', 's1', 2.6);
  shotFull('story', 5.4, 9.4, { from: s0 + 1.1, speed: 0.55, cam: [[0, { s: 1.06, x: .5, y: .5 }], [4, { s: 1.12, x: .5, y: .5 }, 'lin']] });
  shotFull('story', 9.4, 12.1, { from: s1m + 0.2, speed: 1.0, cam: [[0, { s: 1.12, x: .5, y: .5 }], [2.7, { s: 1.18, x: .55, y: .5 }, 'lin']], pose: [[0, { o: 1 }]] });

  /* ---------------------------------------------------------------- s4 12.0–21.2 predict */
  shotWin('hero', 12.0, 14.9, { from: 0, s: 0.9, y: 20, pose: [[0, { s: .82, y: 90, rx: 16, o: 0 }], [0.8, { s: .9, y: 20, rx: 0, o: 1 }, 'out5'], [2.9, { s: .93, y: 20 }, 'lin']] });
  headline(14.85, 21.2, [[['1', 'stepnum'], ['Predict. ', ''], ['Rate yourself first.', 'muted']]], { size: 'md', delay: 0.1 });
  var sw = M('setup', 'sweep', 2.5);
  shotWin('setup', 14.85, 18.7, { from: sw - 0.6, speed: 1.0, cam: [[0, { s: 1.1, x: .45, y: .62 }], [3.8, { s: 1.22, x: .42, y: .72 }, 'io']] });
  shotWin('selfrate', 18.7, 21.25, { from: c1 + 0.7, speed: 1.0, pose: [[0, { s: .8, y: 75, o: 1 }], [2.55, { s: .815, y: 75 }, 'lin']],
    cam: [[0, { s: 1.2, x: .55, y: .55 }], [2.5, { s: 1.25, x: .58, y: .6 }, 'lin']] });

  /* ---------------------------------------------------------------- s5 21.2–29.4 prove */
  headline(21.2, 23.85, [[['2', 'stepnum'], ['Prove. ', ''], ['Questions that adapt.', 'muted']]]);
  var q0o = M('quiz', 'q0_opt', 1.7), q1n = M('quiz', 'q1_next', 7);
  shotWin('quiz', 21.2, 23.95, { from: q0o - 1.3, speed: 1.15, cam: [[0, { s: 1.05, x: .45, y: .4 }], [2.2, { s: 1.12, x: .45, y: .55 }, 'io'], [2.75, { s: 1.1, x: .45, y: .6 }, 'io']] });
  /* multi-step scenario: one locked decision at a time */
  headline(23.85, 26.4, [[['Scenarios ', ''], ['one decision at a time.', 'grad']]], { size: 'md' });
  var s0o = M('scenario', 's0_opt', 1.5);
  shotWin('scenario', 23.85, 26.45, { from: s0o - 0.3, speed: 1.3, pose: [[0, { s: .8, y: 75, o: 1 }], [2.6, { s: .815, y: 75 }, 'lin']],
    cam: [[0, { s: 1.1, x: .45, y: .4 }], [2.6, { s: 1.18, x: .45, y: .55 }, 'io']] });

  /* IRT chart: each answer moves the estimate; the band narrows */
  var TH = [0, .55, 1.05, .72, 1.0, .82, .95, .88, .93, .9], SE = [1.1, .9, .74, .64, .55, .49, .44, .4, .36, .33], OK = [1, 1, 0, 1, 0, 1, 1, 0, 1, 1];
  S.custom({ t0: 26.3, t1: 29.5, z: 30, build: function (e) {
    var card = el('div', 'card'); card.style.left = '260px'; card.style.top = '230px'; card.style.width = '1400px'; card.style.height = '720px'; e.appendChild(card);
    var svg = '<svg width="1400" height="720" viewBox="0 0 1400 720" style="position:absolute;left:0;top:0">' +
      '<defs><linearGradient id="bandg" x1="0" x2="1"><stop offset="0" stop-color="#2563eb" stop-opacity=".16"/><stop offset="1" stop-color="#7c3aed" stop-opacity=".16"/></linearGradient>' +
      '<linearGradient id="lineg" x1="0" x2="1"><stop offset="0" stop-color="#2563eb"/><stop offset="1" stop-color="#a855f7"/></linearGradient></defs>' +
      '<g id="grid"></g><path id="band" fill="url(#bandg)"/><path id="est" fill="none" stroke="url(#lineg)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><g id="dots"></g>' +
      '<text x="110" y="86" font-size="30" font-weight="700" fill="#1d1d1f" letter-spacing="-.5">Ability estimate after each answer</text>' +
      '<text x="110" y="124" font-size="22" fill="#86868b">3-parameter IRT · band = 95% range · dots = question difficulty</text>' +
      '<text id="lab" x="1290" y="100" font-size="26" font-weight="700" fill="#1d1d1f" text-anchor="end"></text></svg>';
    card.innerHTML = svg;
    var g = card.querySelector('#grid'), s = '';
    for (var i = 0; i < 5; i++) { var y = 200 + i * 110; s += '<line x1="110" x2="1290" y1="' + y + '" y2="' + y + '" stroke="#e5e5ea" stroke-width="2"/>'; s += '<text x="96" y="' + (y + 8) + '" font-size="20" fill="#aeaeb2" text-anchor="end">' + ['Expert', 'Advanced', 'Proficient', 'Developing', 'Novice'][i] + '</text>'; }
    for (var j = 0; j < 10; j++) s += '<text x="' + (170 + j * 120) + '" y="690" font-size="20" fill="#aeaeb2" text-anchor="middle">Q' + (j + 1) + '</text>';
    g.innerHTML = s;
    var d = card.querySelector('#dots'); var ds = '';
    for (var k = 0; k < 10; k++) ds += '<circle r="0" fill="' + (OK[k] ? '#22c55e' : '#ef4444') + '" stroke="#fff" stroke-width="4"/>';
    d.innerHTML = ds;
  }, update: function (e, lt) {
    var card = e.firstChild, q = prog(lt, 0, 0.5, 'out5');
    card.style.transform = 'translateY(' + ((1 - q) * 60) + 'px) scale(' + (0.96 + 0.04 * q) + ')'; e.style.opacity = Math.min(q * 1.5, 1) * (1 - prog(lt, 2.9, 3.2, 'in'));
    var yOf = function (th) { return 420 - th * 150; }, xOf = function (j) { return 170 + j * 120; };
    var n = clamp((lt - 0.3) / 2.1 * 10, 0, 10);          // questions revealed
    var path = '', top = [], bot = [];
    for (var j = 0; j < 10; j++) {
      var vis = clamp(n - j, 0, 1); if (vis <= 0) break;
      var th = j ? S.lerp(TH[j - 1], TH[j], E.out(vis)) : TH[0], se = j ? S.lerp(SE[j - 1], SE[j], E.out(vis)) : SE[0];
      var x = j ? S.lerp(xOf(j - 1), xOf(j), vis) : xOf(0);
      path += (j ? 'L' : 'M') + x.toFixed(1) + ' ' + yOf(th).toFixed(1);
      top.push([x, yOf(th + 1.96 * se * .5)]); bot.push([x, yOf(th - 1.96 * se * .5)]);
    }
    card.querySelector('#est').setAttribute('d', path);
    var band = top.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('') + bot.reverse().map(function (p) { return 'L' + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('') + 'Z';
    card.querySelector('#band').setAttribute('d', top.length > 1 ? band : '');
    var cs = card.querySelectorAll('#dots circle');
    cs.forEach(function (c, j) {
      var v = clamp(n - j, 0, 1), b = j ? TH[j - 1] + (OK[j] ? .1 : -.1) : 0;
      c.setAttribute('cx', xOf(j)); c.setAttribute('cy', yOf(b)); c.setAttribute('r', (E.back(clamp(v * 1.6, 0, 1)) * 13).toFixed(1));
    });
    card.querySelector('#lab').textContent = n >= 9.5 ? '6.3 / 10 · Advanced' : '';
  } });
  headline(26.4, 29.45, [[['Every answer ', ''], ['sharpens the estimate.', 'grad']]], { size: 'md' });

  /* ---------------------------------------------------------------- s6 29.4–33.3 stakes */
  headline(29.45, 33.3, [[['Bluffing ', ''], ['costs points.', 'grad2']]]);
  var ws = M('wrong', 'opt', 1.0);
  shotWin('wrong', 29.45, 31.5, { from: ws - 0.2, speed: 1.0, cam: [[0, { s: 1.15, x: .45, y: .55 }], [2.0, { s: 1.3, x: .5, y: .78 }, 'io']] });
  var sk = M('stakes', 'wrong', 1.5);
  shotWin('stakes', 31.5, 33.35, { from: sk - 0.2, speed: 1.0, pose: [[0, { s: .8, y: 75, o: 1 }], [1.85, { s: .815, y: 75 }, 'lin']], cam: [[0, { s: 1.35, x: .72, y: .42 }], [1.8, { s: 1.4, x: .72, y: .42 }, 'lin']] });

  /* ---------------------------------------------------------------- s7 33.3–41.0 reality check + PDF */
  headline(33.3, 38.55, [[['3', 'stepnum'], ['Reality check. ', ''], ['Predicted vs measured.', 'muted']]]);
  shotWin('inter_r', 33.3, 36.1, { from: 0.6, speed: 1.1, cam: [[0, { s: 1.15, x: .5, y: .45 }], [2.8, { s: 1.22, x: .5, y: .5 }, 'lin']] });
  var rv = M('results', 'reveal', 4), rr = M('results_scroll', 'radar', 0);
  shotWin('results', 36.1, 37.4, { from: rv + 0.2, speed: 1.0, pose: [[0, { s: .8, y: 75, o: 1 }]], cam: [[0, { s: 1.05, x: .5, y: .4 }]] });
  shotWin('results_scroll', 37.4, 38.6, { from: rr + 0.5, speed: 1.2, pose: [[0, { s: .8, y: 75, o: 1 }], [1.2, { s: .81, y: 75 }]] });
  headline(38.55, 41.05, [[['A PDF for ', ''], ['every skill category.', 'grad']]]);
  var pages = window.PDF || [];
  S.custom({ t0: 38.55, t1: 41.1, z: 60, build: function (e) {
    e.style.perspective = '2400px';
    pages.slice(0, 8).forEach(function (src, i) { var p = el('div', 'page'); var im = el('img'); im.src = src; p.appendChild(im); e.appendChild(p); });
  }, update: function (e, lt) {
    var ps = e.querySelectorAll('.page'), n = ps.length;
    e.style.opacity = 1 - prog(lt, 2.25, 2.55, 'in');
    ps.forEach(function (p, i) {
      var d = i * 0.08, q = prog(lt, d, d + 0.8, 'out5');
      var spread = (i - (n - 1) / 2);
      var x = spread * 200 * q, rz = spread * 3.2 * q, y = 90 + Math.abs(spread) * 18 * q + (1 - q) * 600;
      p.style.width = '500px';
      p.style.transform = 'translate(-50%,-50%) translate3d(' + x + 'px,' + y + 'px,0) rotateZ(' + rz + 'deg) rotateY(' + (-spread * 5 * q) + 'deg) scale(' + (0.9 + 0.03 * prog(lt, 0.8, 2.5)) + ')';
      p.style.opacity = Math.min(1, q * 2); p.style.zIndex = 10 - Math.abs(Math.round(spread));
    });
  } });

  /* ---------------------------------------------------------------- s8 41.0–45.8 leads */
  headline(41.05, 43.45, [[['Interview mode ', ''], ['for structured interviews.', 'muted']]], { size: 'sm', y: 112 });
  var dr = M('interview', 'draw', 1.5);
  shotWin('interview', 41.05, 43.5, { from: dr + 0.3, speed: 1.15, cam: [[0, { s: 1.05, x: .5, y: .5 }], [2.4, { s: 1.1, x: .5, y: .55 }, 'lin']] });
  headline(43.45, 45.85, [[['Team dashboard. ', ''], ['Spot the gaps.', 'grad']]], { size: 'sm', y: 112 });
  var sc = M('team', 'scatter', 3);
  shotWin('team', 43.45, 45.9, { from: sc + 0.5, speed: 1.0, cam: [[0, { s: 1.15, x: .42, y: .5 }], [2.4, { s: 1.22, x: .42, y: .52 }, 'lin']] });

  /* ---------------------------------------------------------------- s9 45.8–52.4 three ways */
  headline(45.85, 50.7, [[['One app. ', ''], ['Three ways to ship it.', 'grad']]]);
  var ICON = {
    html: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>',
    quarto: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17M3.5 12h17"/></svg>',
    shiny: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/></svg>'
  };
  var tiles = [
    ['html', 'Standalone HTML', 'One file. Works offline, email it or host it anywhere.', 'qs_export_html()', 'linear-gradient(135deg,#2563eb,#0ea5e9)', W('s9', 'single HTML', 46.3)],
    ['quarto', 'Quarto', 'Embedded in a Quarto page for Connect or your docs site.', 'qs_export_quarto()', 'linear-gradient(135deg,#7c3aed,#a855f7)', W('s9', 'Quarto', 47.6)],
    ['shiny', 'Shiny', 'Graded server-side. Progress saved, resumable anywhere.', 'quantskill::run_app()', 'linear-gradient(135deg,#f97316,#ec4899)', W('s9', 'Shiny', 48.6)]];
  S.custom({ t0: 45.85, t1: 50.75, z: 40, build: function (e) {
    tiles.forEach(function (tl, i) {
      var d = el('div', 'tile light', '<div class="ic" style="background:' + tl[4] + '">' + ICON[tl[0]] + '</div><h3>' + tl[1] + '</h3><p>' + tl[2] + '</p><code>' + tl[3] + '</code>');
      d.style.left = (150 + i * 560) + 'px'; d.style.top = '330px'; d.style.width = '500px'; d.style.height = '470px'; e.appendChild(d);
    });
  }, update: function (e, lt, t) {
    e.style.opacity = 1 - prog(t, T(50.4), T(50.75), 'in');
    e.querySelectorAll('.tile').forEach(function (d, i) {
      var q = prog(t, tiles[i][5] - 0.15, tiles[i][5] + 0.45, 'out5');   // tiles[i][5]: when the word is spoken
      d.style.transform = 'translateY(' + ((1 - q) * 120) + 'px) scale(' + (0.94 + 0.06 * q) + ')'; d.style.opacity = q;
    });
  } });
  headline(50.65, 52.5, [[['Shiny: ', ''], ['saved on the server.', 'grad']]]);
  var sv = M('shiny', 'saved', 3.5);
  shotWin('shiny', 50.6, 52.55, { from: sv - 0.8, speed: 1.0, url: '<b>localhost:3838</b> — QuantSkill (Shiny)', cam: [[0, { s: 1.05, x: .5, y: .5 }], [1.95, { s: 1.15, x: .5, y: .5 }, 'io']] });

  /* ---------------------------------------------------------------- s10 52.4–60 end card */
  var t10 = st('s10', 52.8);
  var LOGO = '<svg viewBox="0 0 32 32"><path d="M9 21.5l4.2-5.2 3.4 3 6.4-8.3" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="23" cy="11" r="2.2" fill="#fff"/></svg>';
  S.custom({ abs: true, t0: t10 - 0.35, t1: 60, z: 70, build: function (e) {
    var lg = el('div', 'logo', LOGO); lg.style.position = 'absolute'; lg.style.left = '885px'; lg.style.top = '250px';
    lg.style.background = 'linear-gradient(135deg,#2563EB,#A855F7 50%,#F97316)'; e.appendChild(lg);
  }, update: function (e, lt) {
    var lg = e.firstChild, q = prog(lt, 0, 0.8, 'back');
    lg.style.transform = 'scale(' + (0.3 + 0.7 * q) + ') rotate(' + ((1 - q) * -25) + 'deg)'; lg.style.opacity = Math.min(1, lt * 4);
  } });
  S.text({ abs: true, t0: t10 - 0.1, t1: 60, size: 'xl', y: 540, lines: [[['QuantSkill', '']]], by: 'char', stagger: 0.035, dur: 0.55, out: 'none' });
  S.text({ abs: true, t0: W('s10', 'Skills,', t10 + 1.0) - 0.05, t1: 60, size: 'md', y: 690, lines: [[['Skills, ', ''], ['measured.', 'grad']]], stagger: 0.35, dur: 0.7, out: 'none' });
  S.text({ abs: true, t0: t10 + 2.4, t1: 60, size: 'eyebrow', cls: 'muted', y: 800, lines: [[['12 skill areas  ·  Programming  ·  Clinical & regulatory  ·  Collaboration', '']]], stagger: 0.02, dur: 0.6, anim: 'blur', out: 'none' });
  S.text({ abs: true, t0: t10 + 3.2, t1: 60, size: 'eyebrow', cls: 'muted', y: 950, lines: [[['HTML  ·  Quarto  ·  Shiny      ', ''], ['quantskill::run_app()', '']]], stagger: 0.03, dur: 0.6, anim: 'blur', out: 'none' });
  S.custom({ t0: 58.6, t1: 60, z: 900, build: function (e) { e.style.background = '#fff'; }, update: function (e, lt) { e.style.opacity = prog(lt, 0, 1.4, 'io'); } });
})();
