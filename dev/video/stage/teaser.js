/* QuantSkill teaser — 30 s, 120 BPM (beat = 0.5 s). Cuts land on beats. */
(function () {
  'use strict';
  var S = Stage, E = S.E, kf = S.kf, prog = S.prog, el = S.el;
  var FPS = 60, B = 0.5;
  window.DURATION = 30;
  var MK = window.MARKS || {};
  function M(shot, name, dflt) { var m = MK[shot] || {}; return m[name] != null ? m[name] / FPS : (dflt || 0); }

  /* backdrop: near-black with slow colour glows */
  S.bg({ t0: 0, t1: 30, theme: 'dark', glows: [
    { c: 'rgba(37,99,235,.55)', x: 300, y: 200, s: 1.1, o: .55, ph: 0 },
    { c: 'rgba(168,85,247,.5)', x: 1600, y: 300, s: 1.0, o: .5, ph: 2 },
    { c: 'rgba(249,115,22,.35)', x: 1000, y: 1000, s: 1.2, o: .4, ph: 4 }] });

  /* dark caption pill */
  function pill(t0, t1, txt, y, light) {
    return S.custom({ t0: t0, t1: t1, z: 80, build: function (e) { var p = el('div', 'pill' + (light ? ' light' : ''), txt); p.style.top = y + 'px'; e.appendChild(p); },
      update: function (e, lt) { var q = prog(lt, 0, 0.35, 'out5'), o = 1 - prog(lt, t1 - t0 - 0.15, t1 - t0, 'in');
        e.firstChild.style.transform = 'translateX(-50%) translateY(' + ((1 - q) * 30) + 'px) scale(' + (0.94 + 0.06 * q) + ')'; e.style.opacity = q * o; } });
  }

  /* shorthand for a footage cut: source starts at `from` seconds of the shot */
  function cut(shot, t0, t1, o) {
    o = o || {};
    var from = (o.from || 0) * FPS;
    var pose = o.pose || [[0, { s: 1.045, o: 1 }], [0.35, { s: 1, o: 1 }, 'out5']];
    return S.clip({ shot: shot, t0: t0, t1: t1, mode: o.mode || 'window', w: o.mode === 'full' ? 1920 : (o.w || 1560), url: o.url, speed: o.speed || 1, from: from,
      cam: o.cam, pose: pose, fadeIn: o.fadeIn, fadeOut: o.fadeOut, z: o.z });
  }

  /* ------------------------------------------------ 0–2  "Everyone's an expert." */
  S.text({ t0: 0, t1: 1.98, size: 'xl', cls: 'on-dark', lines: [[['Everyone’s', '']], [['an ', ''], ['expert.', 'grad']]],
    times: [0.02, 0.5, 1.0], anim: 'slam', dur: 0.32, out: 'scale', outDur: 0.22 });
  S.punch([0.02, 0.5, 1.0], 0.018, 0.3);

  /* ------------------------------------------------ 2–3.5  self-rating: 5, 5, ... */
  var c1 = M('selfrate', 'c1', 1.6);
  cut('selfrate', 2.0, 3.5, { from: c1 - 0.55, speed: 1.45, mode: 'full',
    cam: [[0, { s: 1.45, x: .56, y: .58 }], [1.5, { s: 1.6, x: .6, y: .58 }, 'io']] });
  pill(2.2, 3.5, 'Self-rating: Expert.', 930);

  /* ------------------------------------------------ 3.5–4  "Let's measure." */
  S.text({ t0: 3.5, t1: 4.02, size: 'xl', cls: 'on-dark', lines: [[['Let’s ', ''], ['measure.', 'grad']]], times: [3.5, 3.74], anim: 'slam', dur: 0.22, out: 'none' });
  S.flash(4.0, 0.35, '#fff', 0.9);
  S.punch([4.0], 0.05, 0.5);

  /* ------------------------------------------------ 4–7.5  hero */
  cut('hero', 4.0, 7.5, { from: 0.0, w: 1560, speed: 1.1,
    pose: [[0, { s: .84, y: 150, rx: 24, o: 1 }], [1.1, { s: 1, y: 0, rx: 0 }, 'out5'], [3.5, { s: 1.04, y: 0, rx: 0 }, 'lin']] });

  /* ------------------------------------------------ 7.5–9.5  story radar morph */
  var s1 = M('story', 's1', 2.6);
  cut('story', 7.5, 9.5, { from: s1 - 0.5, speed: 1.45, mode: 'full',
    cam: [[0, { s: 1.22, x: .5, y: .48 }], [2, { s: 1.32, x: .56, y: .5 }, 'io']], pose: [[0, { s: 1.03 }], [0.3, { s: 1 }, 'out5']] });

  /* ------------------------------------------------ 9.5–11.5  answer + stake */
  var q0o = M('quiz', 'q0_opt', 1.7), q0s = M('quiz', 'q0_stake', 2.6);
  cut('quiz', 9.5, 11.5, { from: q0o - 0.75, speed: 1.35, mode: 'full',
    cam: [[0, { s: 1.45, x: .42, y: .3 }], [0.9, { s: 1.45, x: .42, y: .34 }], [1.35, { s: 1.4, x: .45, y: .78 }, 'io'], [2, { s: 1.5, x: .45, y: .8 }]] });

  /* ------------------------------------------------ 11.5–12.5  a multi-step scenario, decision locked in */
  var sn = M('scenario', 's1_next', 4);
  cut('scenario', 11.5, 12.5, { from: sn - 0.35, speed: 1.25, mode: 'full', cam: [[0, { s: 1.35, x: .45, y: .42 }], [1, { s: 1.45, x: .45, y: .5 }, 'io']] });
  pill(11.6, 12.5, 'Multi-step scenarios.', 930);

  /* ------------------------------------------------ 12.5–14  certain & wrong */
  var ws = M('wrong', 'stake', 1.6);
  cut('wrong', 12.5, 14.0, { from: ws - 0.35, speed: 1, mode: 'full', cam: [[0, { s: 1.3, x: .5, y: .72 }], [1.5, { s: 1.42, x: .5, y: .8 }, 'io']] });

  /* ------------------------------------------------ 14–16  area complete (R) */
  cut('inter_r', 14.0, 16.0, { from: 0.25, speed: 1.7, mode: 'full', cam: [[0, { s: 1.25, x: .5, y: .42 }], [2, { s: 1.12, x: .5, y: .45 }, 'io']] });
  /* 16–17  area complete (Git) */
  cut('inter_git', 16.0, 17.0, { from: 0.3, speed: 2.0, mode: 'full', cam: [[0, { s: 1.15, x: .5, y: .45 }], [1, { s: 1.25, x: .5, y: .45 }, 'lin']] });
  /* 17–18  results reveal */
  var rv = M('results', 'reveal', 4);
  cut('results', 17.0, 18.0, { from: rv, speed: 1, mode: 'full', cam: [[0, { s: 1.3, x: .5, y: .35 }], [1, { s: 1.2, x: .5, y: .36 }, 'out']] });

  /* ------------------------------------------------ 18–20  the gap */
  var F = window.FACTS || { predicted: '9', measured: '5.4' };   /* written by shots.py from the recorded run (0–10 scale) */
  S.text({ t0: 18.0, t1: 19.98, size: 'lg', cls: 'on-dark', y: 470, lines: [[['Predicted ', 'muted'], [F.predicted + '.', '']], [['Measured ', 'muted'], [F.measured + '.', 'grad2']]],
    times: [18.02, 18.02, 18.75, 18.75], anim: 'rise', dur: 0.45, out: 'up', outDur: 0.25 });
  S.text({ t0: 19.25, t1: 19.98, size: 'sm', cls: 'on-dark', y: 760, lines: [[['The gap is the insight.', 'muted']]], stagger: 0.04, dur: 0.35, out: 'up', outDur: 0.2 });

  /* ------------------------------------------------ 20–22  reality-check radar */
  var rr = M('results_scroll', 'radar', 0);
  cut('results_scroll', 20.0, 22.0, { from: rr + 0.4, speed: 1.2, w: 1560,
    pose: [[0, { s: .9, ry: -14, x: 40 }], [0.6, { s: .96, ry: -6, x: 0 }, 'out5'], [2, { s: 1, ry: 0 }, 'lin']] });

  /* ------------------------------------------------ 22–23.5  one PDF, every skill */
  var pages = window.PDF || [];
  S.custom({ t0: 22.0, t1: 23.5, z: 60, build: function (e) {
    e.style.perspective = '2200px';
    pages.slice(0, 7).forEach(function (src, i) { var p = el('div', 'page'); var im = el('img'); im.src = src; p.appendChild(im); p.dataset.i = i; e.appendChild(p); });
  }, update: function (e, lt) {
    var ps = e.querySelectorAll('.page'), n = ps.length;
    ps.forEach(function (p, i) {
      var d = i * 0.045, q = prog(lt, d, d + 0.5, 'out5');
      var spread = (i - (n - 1) / 2);
      var x = spread * 230 * q, rz = spread * 4.5 * q, y = 40 + Math.abs(spread) * 26 * q + (1 - q) * 260;
      var sc = 0.86 + 0.04 * q + 0.02 * Math.sin(lt * 2 + i);
      p.style.transform = 'translate(-50%,-50%) translate3d(' + x + 'px,' + y + 'px,0) rotateZ(' + rz + 'deg) rotateY(' + (-spread * 6 * q) + 'deg) scale(' + sc + ')';
      p.style.opacity = Math.min(1, q * 2);
      p.style.zIndex = 10 - Math.abs(Math.round(spread));
    });
  } });
  S.text({ t0: 22.05, t1: 23.5, size: 'md', cls: 'on-dark', y: 130, lines: [[['One PDF. ', ''], ['Every skill.', 'grad']]], stagger: 0.08, dur: 0.4, out: 'fade', outDur: 0.15 });

  /* ------------------------------------------------ 23.5–25  the whole team */
  var sc = M('team', 'scatter', 3);
  cut('team', 23.5, 25.0, { from: sc + 0.9, speed: 1.2, mode: 'full', cam: [[0, { s: 1.35, x: .36, y: .55 }], [1.5, { s: 1.5, x: .36, y: .55 }, 'lin']] });
  pill(23.65, 25.0, 'The whole team, honestly.', 930);

  /* ------------------------------------------------ 25–26  HTML · Quarto · Shiny */
  S.text({ t0: 25.0, t1: 26.0, size: 'lg', cls: 'on-dark', lines: [[['HTML', ''], ['  ·  ', 'muted'], ['Quarto', ''], ['  ·  ', 'muted'], ['Shiny', 'grad']]],
    times: [25.0, 25.17, 25.33, 25.5, 25.67], anim: 'slam', dur: 0.2, out: 'fade', outDur: 0.1 });
  S.punch([25.0, 25.33, 25.67], 0.02, 0.25);

  /* ------------------------------------------------ 26–30  end card */
  var LOGO = '<svg viewBox="0 0 32 32"><path d="M9 21.5l4.2-5.2 3.4 3 6.4-8.3" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="23" cy="11" r="2.2" fill="#fff"/></svg>';
  S.custom({ t0: 26.0, t1: 30, z: 70, build: function (e) {
    var lg = el('div', 'logo', LOGO); lg.style.position = 'absolute'; lg.style.left = '885px'; lg.style.top = '250px'; e.appendChild(lg);
    lg.style.background = 'linear-gradient(135deg,#2563EB,#A855F7 50%,#F97316)';
  }, update: function (e, lt) {
    var lg = e.firstChild, q = prog(lt, 0, 0.7, 'back');
    lg.style.transform = 'scale(' + (0.3 + 0.7 * q) + ') rotate(' + ((1 - q) * -25) + 'deg)';
    lg.style.opacity = Math.min(1, lt * 5) * (1 - prog(lt, 3.4, 4, 'in'));
  } });
  S.text({ t0: 26.25, t1: 30, size: 'xl', cls: 'on-dark', y: 540, lines: [[['QuantSkill', '']]], by: 'char', stagger: 0.035, dur: 0.5, out: 'fade', outDur: 0.6 });
  S.text({ t0: 26.9, t1: 30, size: 'md', cls: 'on-dark', y: 690, lines: [[['Skills, ', ''], ['measured.', 'grad']]], stagger: 0.12, dur: 0.6, out: 'fade', outDur: 0.6 });
  S.text({ t0: 27.6, t1: 30, size: 'eyebrow', cls: 'muted', y: 800, lines: [[['12 skill areas  ·  Programming  ·  Clinical & regulatory  ·  Collaboration', '']]], stagger: 0.02, dur: 0.5, anim: 'blur', out: 'fade', outDur: 0.6 });
  S.flash(26.0, 0.4, '#fff', 0.3);
  S.punch([26.0], 0.04, 0.6);
})();
