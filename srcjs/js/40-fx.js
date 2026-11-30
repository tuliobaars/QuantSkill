/* ==========================================================================
   40-fx.js: icons, SVG charts, confetti, sound, motion helpers, toasts
   ========================================================================== */
QS.icons = (function () {
  'use strict';
  var S = function (body, vb) {
    return '<svg viewBox="' + (vb || '0 0 24 24') + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
  };
  return {
    cat_r: S('<path d="M8 19V5h5.2a4 4 0 0 1 0 8H8"/><path d="M12.6 13l4.4 6"/>'),
    cat_git: S('<circle cx="6" cy="6" r="2.4"/><circle cx="6" cy="18" r="2.4"/><circle cx="18" cy="8" r="2.4"/><path d="M6 8.4v7.2"/><path d="M18 10.4c0 4-5 3.6-10.3 6.6"/>'),
    cat_shiny: S('<path d="M12 2.8l2.1 6.1 6.1 2.1-6.1 2.1L12 19.2l-2.1-6.1L3.8 11l6.1-2.1z"/><path d="M19 16.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>'),
    cat_tools: S('<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>'),
    cat_software: S('<path d="M8.5 7L3.5 12l5 5"/><path d="M15.5 7l5 5-5 5"/><path d="M13.5 4.5l-3 15"/>'),
    cat_async: S('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.2V12l3.2 2"/><path d="M3.5 4.5l2.2 2.2M20.5 4.5l-2.2 2.2"/>'),
    cat_sas: S('<ellipse cx="12" cy="5.6" rx="7.3" ry="2.7"/><path d="M4.7 5.6v12.8c0 1.5 3.3 2.7 7.3 2.7s7.3-1.2 7.3-2.7V5.6"/><path d="M4.7 12c0 1.5 3.3 2.7 7.3 2.7s7.3-1.2 7.3-2.7"/>'),
    cat_cdisc: S('<path d="M12 3.2l8.8 4.4L12 12 3.2 7.6z"/><path d="M3.2 12L12 16.4l8.8-4.4"/><path d="M3.2 16.4L12 20.8l8.8-4.4"/>'),
    cat_clinical: S('<rect x="5" y="4.2" width="14" height="16.8" rx="2.4"/><path d="M9 4.2V2.8h6v1.4"/><path d="M8.6 12.6l2.4 2.4 4.4-4.8"/>'),
    cat_phases: S('<path d="M3 20.6h18"/><path d="M5.2 20.6v-4.4M9.8 20.6v-8M14.4 20.6V8.8M19 20.6V4.4"/>'),
    cat_pkpd: S('<path d="M3.6 3.6v16.8h16.8"/><path d="M5.6 18.6C7.4 9 8.8 6.2 10.4 6.2c1.9 0 3.4 6.6 9.4 9.6"/>'),
    cat_ich: S('<circle cx="12" cy="12" r="8.8"/><path d="M3.2 12h17.6"/><path d="M12 3.2c2.5 2.4 3.9 5.4 3.9 8.8s-1.4 6.4-3.9 8.8c-2.5-2.4-3.9-5.4-3.9-8.8s1.4-6.4 3.9-8.8z"/>'),
    check: S('<path d="M4.5 12.5l5 5L19.5 7"/>'),
    x: S('<path d="M6 6l12 12M18 6L6 18"/>'),
    minus: S('<path d="M5 12h14"/>'),
    plus: S('<path d="M12 5v14M5 12h14"/>'),
    arrow: S('<path d="M5 12h14M13 6l6 6-6 6"/>'),
    back: S('<path d="M19 12H5M11 18l-6-6 6-6"/>'),
    chevron: S('<path d="M6 9l6 6 6-6"/>'),
    sun: S('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    moon: S('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'),
    sound: S('<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>'),
    mute: S('<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M22 9l-6 6M16 9l6 6"/>'),
    download: S('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/>'),
    upload: S('<path d="M12 21V9M7 14l5-5 5 5"/><path d="M5 3h14"/>'),
    play: S('<path d="M7 4.5v15l12-7.5z"/>'),
    redo: S('<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v5h-5"/>'),
    flame: S('<path d="M12 22c4 0 7-2.7 7-7 0-3.5-2.2-5.6-3.6-7.3-.4 1.7-1.4 2.8-2.6 3.3.3-3.1-1-6-3.8-8-.2 3-1.6 4.7-3 6.4C4.6 11.2 5 13 5 15c0 4.3 3 7 7 7z"/>'),
    bolt: S('<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>'),
    target: S('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>'),
    compass: S('<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'),
    mirror: S('<ellipse cx="12" cy="10" rx="6" ry="7.5"/><path d="M12 17.5V22M9 22h6"/><path d="M9.5 7.5l3-2M9.5 10.5l5-3.5"/>'),
    shield: S('<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.4-7.5 9.5-4.3-1.1-7.5-4.9-7.5-9.5V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>'),
    mountain: S('<path d="M3 20l6.5-11 4 6.5 2.5-3.5L21 20z"/><path d="M9.5 9l1.8 2.9"/>'),
    hex: S('<path d="M12 2.5l8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5z"/><path d="M12 7.5l4 2.3v4.4l-4 2.3-4-2.3V9.8z"/>'),
    dive: S('<path d="M2 15c2 0 2-1.5 4-1.5S8 15 10 15s2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5"/><path d="M2 19.5c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5"/><path d="M12 3v7M9 7l3 3 3-3"/>'),
    crown: S('<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>'),
    flag: S('<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>'),
    star: S('<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'),
    lock: S('<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>'),
    users: S('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><circle cx="17.5" cy="9" r="2.6"/><path d="M17 14.2c2.7.3 4.5 2.3 4.5 5.3"/>'),
    mic: S('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'),
    doc: S('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>'),
    info: S('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>'),
    grip: S('<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>'),
    search: S('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>'),
    trash: S('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
    eye: S('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    timer: S('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/>'),
    sparkle: S('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>'),
    up: S('<path d="M12 19V5M6 11l6-6 6 6"/>'),
    down: S('<path d="M12 5v14M6 13l6 6 6-6"/>'),
    equal: S('<path d="M5 9h14M5 15h14"/>'),
    logo: '<svg viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="qsLogoG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2563EB"/><stop offset=".5" stop-color="#A855F7"/><stop offset="1" stop-color="#F97316"/></linearGradient></defs><rect width="32" height="32" rx="9" fill="url(#qsLogoG)"/><path d="M9 21.5l4.2-5.2 3.4 3 6.4-8.3" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="23" cy="11" r="2.2" fill="#fff"/></svg>'
  };
})();

QS.fx = (function () {
  'use strict';
  var U = QS.util, h = U.h;
  var NS = 'http://www.w3.org/2000/svg';

  function svgEl(tag, attrs) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    return e;
  }

  // ----------------------------------------------------------- radar chart
  function radarPoints(values, cx, cy, r, max) {
    var n = values.length;
    return values.map(function (v, i) {
      var a = -Math.PI / 2 + (2 * Math.PI * i) / n, rr = r * U.clamp(v, 0, max) / max;
      return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)];
    });
  }
  function ptsStr(p) { return p.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' '); }

  /** radar({axes:[{label,color,icon}], series:[{values, color, fill, dashed, label, id}], size, max}) */
  function radar(o) {
    var size = o.size || 420, cx = size / 2, cy = size / 2, r = size * 0.36, max = o.max || 5, n = o.axes.length;
    var s = svgEl('svg', { viewBox: '0 0 ' + size + ' ' + size, class: 'qs-radar', role: 'img', 'aria-label': o.ariaLabel || 'Radar chart' });
    var defs = svgEl('defs');
    s.appendChild(defs);
    var step = o.step || (max > 5 ? max / 5 : 1);   // five rings: one per level band
    for (var lv = step; lv <= max + 1e-9; lv += step) {
      s.appendChild(svgEl('polygon', { points: ptsStr(radarPoints(o.axes.map(function () { return lv; }), cx, cy, r, max)), class: 'qs-radar-grid' + (lv === max ? ' outer' : '') }));
    }
    o.axes.forEach(function (ax, i) {
      var p = radarPoints(o.axes.map(function (_, k) { return k === i ? max : 0; }), cx, cy, r, max)[i];
      s.appendChild(svgEl('line', { x1: cx, y1: cy, x2: p[0], y2: p[1], class: 'qs-radar-axis' }));
      var ang = -Math.PI / 2 + (2 * Math.PI * i) / n, ca = Math.cos(ang), sa = Math.sin(ang);
      var lr = r + 16 + (Math.abs(sa) > 0.9 ? 8 : 0);
      var lp = [cx + lr * ca, cy + lr * sa];
      var t = svgEl('text', { x: lp[0], y: lp[1], class: 'qs-radar-label', 'text-anchor': Math.abs(ca) < 0.2 ? 'middle' : ca > 0 ? 'start' : 'end', 'dominant-baseline': 'middle' });
      t.textContent = ax.label;
      if (ax.color) t.style.fill = ax.color;
      s.appendChild(t);
    });
    var polys = {};
    (o.series || []).forEach(function (se, k) {
      var gid = 'qsRadarFill' + k + Math.random().toString(36).slice(2, 6);
      var g = svgEl('radialGradient', { id: gid, cx: '50%', cy: '50%', r: '60%' });
      g.appendChild(svgEl('stop', { offset: '0', 'stop-color': se.color, 'stop-opacity': se.fill === false ? 0 : 0.05 }));
      g.appendChild(svgEl('stop', { offset: '1', 'stop-color': se.color, 'stop-opacity': se.fill === false ? 0 : 0.32 }));
      defs.appendChild(g);
      var start = o.animate === false ? se.values : se.values.map(function () { return 0; });
      var poly = svgEl('polygon', { points: ptsStr(radarPoints(start, cx, cy, r, max)), class: 'qs-radar-series' + (se.dashed ? ' dashed' : ''), fill: 'url(#' + gid + ')', stroke: se.color });
      s.appendChild(poly);
      var dots = svgEl('g', { class: 'qs-radar-dots' });
      radarPoints(start, cx, cy, r, max).forEach(function (p) { dots.appendChild(svgEl('circle', { cx: p[0], cy: p[1], r: se.dashed ? 2.5 : 4, fill: se.color })); });
      s.appendChild(dots);
      polys[se.id || k] = { poly: poly, dots: dots, values: start.slice() };
    });
    function set(id, values) {
      var P = polys[id]; if (!P) return;
      var pts = radarPoints(values, cx, cy, r, max);
      P.poly.setAttribute('points', ptsStr(pts));
      Array.prototype.forEach.call(P.dots.children, function (c, i) { c.setAttribute('cx', pts[i][0]); c.setAttribute('cy', pts[i][1]); });
      P.values = values.slice();
    }
    function animateTo(id, values, ms, delay) {
      var P = polys[id]; if (!P) return;
      var from = P.values.slice(), t0 = null; ms = U.reducedMotion() ? 1 : (ms || 1100);
      setTimeout(function () {
        requestAnimationFrame(function step(ts) {
          if (!t0) t0 = ts;
          var t = Math.min(1, (ts - t0) / ms), e = 1 - Math.pow(1 - t, 4);
          set(id, from.map(function (v, i) { return U.lerp(v, values[i], e); }));
          if (t < 1) requestAnimationFrame(step);
        });
      }, delay || 0);
    }
    s.qsSet = set;
    s.qsAnimateTo = animateTo;
    s.qsPlay = function () { (o.series || []).forEach(function (se, k) { animateTo(se.id || k, se.values, 1200, 150 * k); }); };
    return s;
  }

  // ------------------------------------------------------------ score ring
  /** ring({value 0-100, size, stroke, color, color2, label, sub}) returns a wrapper element. */
  function ring(o) {
    var size = o.size || 120, sw = o.stroke || 10, r = (size - sw) / 2, c = 2 * Math.PI * r;
    var gid = 'qsRing' + Math.random().toString(36).slice(2, 8);
    var wrap = h('div.qs-ring', { style: { width: size + 'px', height: size + 'px' } });
    var s = svgEl('svg', { viewBox: '0 0 ' + size + ' ' + size });
    var defs = svgEl('defs'), g = svgEl('linearGradient', { id: gid, x1: '0', y1: '0', x2: '1', y2: '1' });
    g.appendChild(svgEl('stop', { offset: '0', 'stop-color': o.color || '#0071e3' }));
    g.appendChild(svgEl('stop', { offset: '1', 'stop-color': o.color2 || o.color || '#7c3aed' }));
    defs.appendChild(g); s.appendChild(defs);
    s.appendChild(svgEl('circle', { cx: size / 2, cy: size / 2, r: r, class: 'qs-ring-track', 'stroke-width': sw }));
    var arc = svgEl('circle', { cx: size / 2, cy: size / 2, r: r, class: 'qs-ring-arc', 'stroke-width': sw, stroke: 'url(#' + gid + ')',
      'stroke-dasharray': c.toFixed(2), 'stroke-dashoffset': c.toFixed(2), transform: 'rotate(-90 ' + size / 2 + ' ' + size / 2 + ')' });
    s.appendChild(arc);
    wrap.appendChild(s);
    var center = h('div.qs-ring-center', h('div.qs-ring-value', o.label !== undefined ? o.label : ''), o.sub ? h('div.qs-ring-sub', o.sub) : null);
    wrap.appendChild(center);
    wrap.qsPlay = function (delay) {
      var v = U.clamp(o.value || 0, 0, 100);
      setTimeout(function () { arc.style.strokeDashoffset = (c * (1 - v / 100)).toFixed(2); }, delay || 60);
      if (o.countUp !== false && typeof o.label === 'number') countUp(center.firstChild, o.label, 1200, o.fmt, delay);
    };
    if (o.autoplay !== false) requestAnimationFrame(function () { wrap.qsPlay(o.delay); });
    return wrap;
  }

  /** Horizontal mini bars: [{label, value 0..1, color, note}] */
  function bars(rows, opts) {
    opts = opts || {};
    return h('div.qs-bars', rows.map(function (r, i) {
      var fill = h('div.qs-bar-fill', { style: { background: r.color || 'var(--accent)', transitionDelay: (120 + i * 90) + 'ms' } });
      var el = h('div.qs-bar-row',
        h('div.qs-bar-label', r.label),
        h('div.qs-bar-track', fill),
        h('div.qs-bar-val', r.note !== undefined ? r.note : U.pct(r.value)));
      requestAnimationFrame(function () { requestAnimationFrame(function () { fill.style.width = (r.value === null ? 0 : U.clamp(r.value, 0, 1) * 100) + '%'; }); });
      if (r.value === null) el.classList.add('is-empty');
      return el;
    }));
  }

  // ---------------------------------------------------------------- motion
  function countUp(el, to, ms, fmt, delay) {
    if (!el) return;
    fmt = fmt || function (v) { return Math.round(v).toLocaleString(); };
    if (U.reducedMotion()) { el.textContent = fmt(to); return; }
    var from = 0, t0 = null; ms = ms || 1000;
    el.textContent = fmt(from);
    setTimeout(function () {
      requestAnimationFrame(function step(ts) {
        if (!t0) t0 = ts;
        var t = Math.min(1, (ts - t0) / ms);
        el.textContent = fmt(U.lerp(from, to, U.easeOutCubic(t)));
        if (t < 1) requestAnimationFrame(step);
      });
    }, delay || 0);
  }

  var io = null;
  function reveal(root) {
    var els = U.$$('.qs-reveal:not(.is-in)', root);
    if (!('IntersectionObserver' in window) || U.reducedMotion()) { els.forEach(function (e) { e.classList.add('is-in'); }); return; }
    if (!io) io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('is-in');
          if (en.target.qsOnReveal) { en.target.qsOnReveal(); en.target.qsOnReveal = null; }
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });
    els.forEach(function (e) { io.observe(e); });
  }

  function tilt(el, strength) {
    if (U.reducedMotion() || !window.matchMedia('(hover: hover)').matches) return el;
    strength = strength || 8;
    el.addEventListener('pointermove', function (e) {
      var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.style.setProperty('--rx', ((0.5 - y) * strength).toFixed(2) + 'deg');
      el.style.setProperty('--ry', ((x - 0.5) * strength).toFixed(2) + 'deg');
      el.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
      el.style.setProperty('--my', (y * 100).toFixed(1) + '%');
    });
    el.addEventListener('pointerleave', function () { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); });
    return el;
  }

  function magnetic(el) {
    if (U.reducedMotion() || !window.matchMedia('(hover: hover)').matches) return el;
    el.addEventListener('pointermove', function (e) {
      var r = el.getBoundingClientRect();
      el.style.transform = 'translate(' + ((e.clientX - r.left - r.width / 2) * 0.12).toFixed(1) + 'px,' + ((e.clientY - r.top - r.height / 2) * 0.18).toFixed(1) + 'px)';
    });
    el.addEventListener('pointerleave', function () { el.style.transform = ''; });
    return el;
  }

  // -------------------------------------------------------------- confetti
  var cv = null, parts = [], running = false;
  function confetti(opts) {
    if (U.reducedMotion()) return;
    opts = opts || {};
    if (!cv) {
      cv = h('canvas.qs-confetti', { 'aria-hidden': 'true' });
      document.body.appendChild(cv);
    }
    var dpr = window.devicePixelRatio || 1;
    cv.width = window.innerWidth * dpr; cv.height = window.innerHeight * dpr;
    var colors = opts.colors || ['#2563EB', '#A855F7', '#F97316', '#10B981', '#F59E0B', '#EC4899', '#0EA5E9'];
    var n = opts.count || 160, ox = (opts.x === undefined ? 0.5 : opts.x) * window.innerWidth, oy = (opts.y === undefined ? 0.35 : opts.y) * window.innerHeight;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = 4 + Math.random() * (opts.power || 9);
      parts.push({ x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 6, g: 0.22 + Math.random() * 0.1, w: 5 + Math.random() * 7, hgt: 3 + Math.random() * 6,
        r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.35, c: colors[i % colors.length], life: 0, max: 110 + Math.random() * 70, shape: Math.random() < 0.3 ? 1 : 0 });
    }
    if (!running) { running = true; requestAnimationFrame(tick); }
  }
  function tick() {
    var ctx = cv.getContext('2d'), dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    parts = parts.filter(function (p) { return p.life < p.max && p.y < window.innerHeight + 40; });
    parts.forEach(function (p) {
      p.life++; p.vx *= 0.985; p.vy = p.vy * 0.985 + p.g; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
      ctx.globalAlpha = Math.max(0, 1 - p.life / p.max);
      ctx.fillStyle = p.c;
      if (p.shape) { ctx.beginPath(); ctx.arc(0, 0, p.hgt / 1.5, 0, Math.PI * 2); ctx.fill(); }
      else ctx.fillRect(-p.w / 2, -p.hgt / 2, p.w, p.hgt * Math.abs(Math.cos(p.r * 2)) + 1);
      ctx.restore();
    });
    if (parts.length) requestAnimationFrame(tick); else { running = false; ctx.clearRect(0, 0, cv.width, cv.height); }
  }

  // ----------------------------------------------------------------- sound
  var actx = null;
  var sound = {
    enabled: function () { return !!U.store.get('sound', false); },
    toggle: function () { U.store.set('sound', !this.enabled()); if (this.enabled()) this.play('click'); return this.enabled(); },
    play: function (kind) {
      if (!this.enabled()) return;
      try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        var seqs = {
          click: [[880, 0.04, 0.05]],
          select: [[660, 0.05, 0.05]],
          correct: [[660, 0.09, 0.09], [990, 0.16, 0.09]],
          partial: [[600, 0.1, 0.08], [700, 0.14, 0.07]],
          wrong: [[240, 0.14, 0.1], [190, 0.22, 0.1]],
          streak: [[784, 0.07, 0.07], [988, 0.07, 0.07], [1318, 0.2, 0.07]],
          levelup: [[523, 0.1, 0.08], [659, 0.1, 0.08], [784, 0.1, 0.08], [1046, 0.35, 0.09]]
        }[kind] || [[600, 0.05, 0.05]];
        var t = actx.currentTime;
        seqs.forEach(function (n) {
          var o = actx.createOscillator(), g = actx.createGain();
          o.type = kind === 'wrong' ? 'triangle' : 'sine';
          o.frequency.setValueAtTime(n[0], t);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(n[2], t + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0001, t + n[1]);
          o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + n[1] + 0.02);
          t += n[1] * 0.75;
        });
      } catch (e) { /* audio unavailable */ }
    }
  };
  function haptic(ms) { try { if (navigator.vibrate) navigator.vibrate(ms || 12); } catch (e) { /* ignore */ } }

  return { radar: radar, radarPoints: radarPoints, ring: ring, bars: bars, countUp: countUp, reveal: reveal,
    tilt: tilt, magnetic: magnetic, confetti: confetti, sound: sound, haptic: haptic, svgEl: svgEl };
})();

QS.ui = (function () {
  'use strict';
  var U = QS.util, h = U.h;
  var host = null;
  function toastHost() {
    if (!host || !document.body.contains(host)) { host = h('div.qs-toasts', { 'aria-live': 'polite' }); document.body.appendChild(host); }
    return host;
  }
  function toast(msg, kind, ms) {
    var t = h('div.qs-toast' + (kind ? '.is-' + kind : ''), { role: 'status' },
      kind === 'good' ? U.svg(QS.icons.check) : kind === 'bad' ? U.svg(QS.icons.info) : kind === 'fire' ? U.svg(QS.icons.flame) : U.svg(QS.icons.sparkle),
      h('span', msg));
    toastHost().appendChild(t);
    requestAnimationFrame(function () { t.classList.add('is-in'); });
    setTimeout(function () { t.classList.remove('is-in'); setTimeout(function () { t.remove(); }, 400); }, ms || 2600);
  }
  function modal(content, opts) {
    opts = opts || {};
    var close = function () { ov.classList.remove('is-in'); document.removeEventListener('keydown', onKey); setTimeout(function () { ov.remove(); }, 350); if (opts.onClose) opts.onClose(); };
    var onKey = function (e) { if (e.key === 'Escape' && opts.dismissable !== false) close(); };
    var card = h('div.qs-modal-card' + (opts.wide ? '.is-wide' : ''), { role: 'dialog', 'aria-modal': 'true' }, content);
    var ov = h('div.qs-modal', { onclick: function (e) { if (e.target === ov && opts.dismissable !== false) close(); } }, card);
    (opts.root || document.querySelector('#quantskill') || document.body).appendChild(ov);
    document.addEventListener('keydown', onKey);
    requestAnimationFrame(function () { ov.classList.add('is-in'); });
    return { close: close, el: card };
  }
  return { toast: toast, modal: modal };
})();
