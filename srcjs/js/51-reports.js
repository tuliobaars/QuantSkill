/* ==========================================================================
   51-reports.js: PDF report layouts
     assessment(result, bank)     individual skill report, one section per category
     interview(iv, bank)          interviewer-scored results, by category
     script(plan, bank, opts)     printable interview script (questions by category)
     team(rows, bank)             team overview + one page per category
   ========================================================================== */
QS.reports = (function () {
  'use strict';
  var U = QS.util, E = QS.engine;
  var INK = '#1d1d1f', GREY = '#6e6e73', MUTED = '#8e8e93', LIGHT = '#f5f5f7', LINE = '#e5e5ea';
  var GOOD = '#1f9d55', BAD = '#e5484d', WARN = '#f59e0b', ACCENT = '#0071e3';
  var DIFFC = { Easy: '#059669', Moderate: '#0284C7', Advanced: '#9333EA' };
  var M = 48;

  // ------------------------------------------------------------ flow layout
  function Flow(pdf, opts) {
    this.pdf = pdf; opts = opts || {};
    this.top = opts.top || 64; this.bottom = pdf.H - 58; this.x = M; this.w = pdf.W - 2 * M; this.y = this.top;
    this.onNewPage = opts.onNewPage || null;
  }
  Flow.prototype.page = function (noHeader) {
    this.pdf.addPage(); this.y = this.top;
    if (this.onNewPage && !noHeader) this.onNewPage(this);
  };
  Flow.prototype.ensure = function (h) { if (this.y + h > this.bottom) { this.page(); return true; } return false; };
  Flow.prototype.lines = function (text, o) {
    o = o || {};
    return this.pdf.wrap(text, o.font || 'R', o.size || 10, o.width || this.w);
  };
  /** Paragraph; returns height used. */
  Flow.prototype.para = function (text, o) {
    o = o || {};
    var size = o.size || 10, lh = o.lh || size * 1.45, self = this, x = o.x || this.x;
    var ls = this.lines(text, o), h0 = this.y;
    ls.forEach(function (l) {
      self.ensure(lh);
      self.pdf.text(l, x, self.y + lh * 0.74, { font: o.font || 'R', size: size, color: o.color || INK });
      self.y += lh;
    });
    return this.y - h0;
  };
  Flow.prototype.gap = function (h) { this.y += h; };
  Flow.prototype.h2 = function (t, o) {
    o = o || {};
    this.ensure(44);
    this.pdf.text(t.toUpperCase(), this.x, this.y + 12, { font: 'B', size: 8.5, color: o.color || MUTED, spacing: 0.8 });
    this.y += 22;
  };

  function footer(pdf, left) {
    var n = pdf.pages.length;
    pdf.pages.forEach(function (p, i) {
      pdf.page = p;
      pdf.line(M, pdf.H - 40, pdf.W - M, pdf.H - 40, { color: LINE, lw: 0.6 });
      pdf.text(left, M, pdf.H - 26, { size: 7.5, color: MUTED, maxWidth: 380 });
      pdf.text('Page ' + (i + 1) + ' / ' + n, pdf.W - M, pdf.H - 26, { size: 7.5, color: MUTED, align: 'right' });
    });
  }

  // --------------------------------------------------------------- widgets
  function pill(pdf, text, x, y, o) {
    o = o || {};
    var size = o.size || 7.5, w = pdf.width(text, 'B', size) + 12, hgt = size + 7;
    var X = o.align === 'right' ? x - w : x;
    pdf.rect(X, y, w, hgt, { fill: o.fill || LIGHT, r: hgt / 2 });
    pdf.text(text, X + 6, y + hgt - 4.6, { font: 'B', size: size, color: o.color || INK });
    return w;
  }
  function mark(pdf, kind, cx, cy, r) {
    var col = kind === 'good' ? GOOD : kind === 'part' ? WARN : kind === 'skip' ? MUTED : BAD;
    pdf.circle(cx, cy, r, { fill: col });
    if (kind === 'good') pdf.polygon([[cx - r * 0.45, cy + r * 0.02], [cx - r * 0.1, cy + r * 0.38], [cx + r * 0.5, cy - r * 0.35]], { stroke: '#ffffff', lw: r * 0.28, close: false });
    else if (kind === 'part') pdf.line(cx - r * 0.45, cy, cx + r * 0.45, cy, { color: '#ffffff', lw: r * 0.3, cap: true });
    else if (kind === 'skip') pdf.line(cx - r * 0.4, cy, cx + r * 0.4, cy, { color: '#ffffff', lw: r * 0.25, cap: true });
    else { pdf.line(cx - r * 0.38, cy - r * 0.38, cx + r * 0.38, cy + r * 0.38, { color: '#ffffff', lw: r * 0.28, cap: true }); pdf.line(cx + r * 0.38, cy - r * 0.38, cx - r * 0.38, cy + r * 0.38, { color: '#ffffff', lw: r * 0.28, cap: true }); }
  }
  function ringPdf(pdf, cx, cy, r, value, color, track, lw) {
    pdf.arc(cx, cy, r, 0, 359.99, { color: track || LINE, lw: lw || 6, cap: false });
    if (value > 0) pdf.arc(cx, cy, r, 0, 360 * U.clamp(value, 0, 100) / 100, { color: color, lw: lw || 6 });
  }
  function barRow(pdf, x, y, w, label, value, color, note, labelW) {
    labelW = labelW || 92;
    pdf.text(label, x, y + 8, { size: 8.5, color: INK, maxWidth: labelW - 6 });
    var bx = x + labelW, bw = w - labelW - 62;
    pdf.rect(bx, y + 1.5, bw, 8, { fill: LINE, r: 4 });
    if (value !== null && value !== undefined && value > 0) pdf.rect(bx, y + 1.5, Math.max(8, bw * U.clamp(value, 0, 1)), 8, { fill: color, r: 4 });
    pdf.text(note, x + w, y + 8.5, { size: 8.5, color: GREY, align: 'right' });
  }
  /** Radar on the 0-10 scale: one ring per level band (every 2 points). */
  function radarPdf(pdf, cx, cy, r, axes, series) {
    var MAX = 10, n = axes.length, pt = function (i, v) { var a = -Math.PI / 2 + 2 * Math.PI * i / n; return [cx + r * v / MAX * Math.cos(a), cy + r * v / MAX * Math.sin(a)]; };
    for (var lv = 2; lv <= MAX; lv += 2) pdf.polygon(axes.map(function (_, i) { return pt(i, lv); }), { stroke: lv === MAX ? '#d1d1d6' : LINE, lw: lv === MAX ? 0.9 : 0.6 });
    axes.forEach(function (ax, i) {
      var p = pt(i, MAX); pdf.line(cx, cy, p[0], p[1], { color: LINE, lw: 0.6 });
      var lp = pt(i, MAX * 1.21), al = Math.abs(lp[0] - cx) < 6 ? 'center' : lp[0] > cx ? 'left' : 'right';
      pdf.text(ax.label, lp[0], lp[1] + 3, { font: 'B', size: 8, color: ax.color || INK, align: al });
    });
    for (var t = 2; t <= MAX; t += 2) pdf.text(String(t), cx + 3, cy - r * t / MAX + 3, { size: 6, color: MUTED });
    series.forEach(function (s) {
      var pts = s.values.map(function (v, i) { return pt(i, v === null || v === undefined ? 0 : U.clamp(v, 0, MAX)); });
      if (s.fill) pdf.polygon(pts, { fill: s.fill });
      pdf.polygon(pts, { stroke: s.color, lw: s.lw || 1.6, dash: s.dash });
      if (!s.dash) pts.forEach(function (p) { pdf.circle(p[0], p[1], 2.4, { fill: s.color }); });
    });
  }
  function logo(pdf, x, y, s) {
    pdf.rect(x, y, s, s, { fill: '#7C3AED', r: s * 0.28 });
    pdf.rect(x, y, s * 0.5, s, { fill: '#2563EB', r: s * 0.28 });
    pdf.rect(x + s * 0.25, y, s * 0.5, s, { fill: '#6D5BEA' });
    pdf.polygon([[x + s * 0.26, y + s * 0.68], [x + s * 0.42, y + s * 0.5], [x + s * 0.53, y + s * 0.6], [x + s * 0.74, y + s * 0.34]], { stroke: '#ffffff', lw: s * 0.085, close: false });
    pdf.circle(x + s * 0.74, y + s * 0.33, s * 0.07, { fill: '#ffffff' });
  }
  function gapText(gap) {
    if (gap === null || gap === undefined) return { t: 'No self-rating', c: MUTED };
    gap = Math.round(gap * 10) / 10;
    if (gap >= 1) return { t: '+' + gap.toFixed(1) + ' points over', c: BAD };
    if (gap <= -1) return { t: gap.toFixed(1) + ' points under', c: ACCENT };
    return { t: 'Accurate (' + (gap >= 0 ? '+' : '') + gap.toFixed(1) + ')', c: GOOD };
  }
  function lighten(hex, t) { return U.mix(hex, '#ffffff', t); }
  function lum(hex) { return U.hexToRgb(hex).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce(function (a, v, i) { return a + v * [0.2126, 0.7152, 0.0722][i]; }, 0); }
  /** Text colour with the best contrast on a filled background. */
  function onColor(hex) { return lum(hex) > 0.28 ? '#1d1d1f' : '#ffffff'; }
  function softOn(hex) { return lum(hex) > 0.28 ? U.mix(hex, '#000000', 0.55) : lighten(hex, 0.75); }
  /** Category colour dark enough to read as text on white. */
  function inkOf(hex) { return lum(hex) > 0.18 ? U.mix(hex, '#000000', 0.35) : hex; }

  // ========================================================== ASSESSMENT
  function assessment(result, bank) {
    E.upgradeResult(result);
    var S = result.summary, sess = result.session, cats = S.categories, meta = bank.cat;
    var has = function (v) { return v !== null && v !== undefined; };
    var f1 = function (v) { return has(v) ? (+v).toFixed(1) : '–'; };
    var who = (sess.user && sess.user.name) || 'Anonymous';
    var pdf = new QS.PDF({ title: 'Skill report: ' + who, author: who, subject: 'QuantSkill assessment' });
    var fl = new Flow(pdf);

    // ---------------- cover
    pdf.addPage();
    pdf.rect(0, 0, pdf.W, 292, { fill: '#0b0b0f' });
    logo(pdf, M, 40, 26);
    pdf.text('QuantSkill', M + 34, 58, { font: 'B', size: 13, color: '#ffffff' });
    pdf.text(U.fmtDateTime(sess.finishedAt || Date.now()) + '  ·  ' + (result.modeLabel || '') + '  ·  bank ' + bank.version, pdf.W - M, 58, { size: 8, color: '#8e8e93', align: 'right' });
    pdf.text('Skill Report', M, 138, { font: 'B', size: 40, color: '#ffffff' });
    pdf.text(who, M, 172, { size: 19, color: '#e5e5ea' });
    var sub = [sess.user && sess.user.team, sess.user && sess.user.email, E.LENGTHS[sess.length] ? E.LENGTHS[sess.length].label + ' assessment' : null].filter(Boolean).join('  ·  ');
    pdf.text(sub, M, 194, { size: 10, color: '#8e8e93' });
    // category chips
    var cw = (pdf.W - 2 * M) / Math.max(cats.length, 1);
    cats.forEach(function (c, i) {
      var cx = M + cw * i + cw / 2, col = meta[c.id] ? meta[c.id].color : ACCENT;
      pdf.circle(cx, 236, 17, { fill: col });
      pdf.text(f1(c.score), cx, 240, { font: 'B', size: cats.length > 8 ? 10 : 12, color: onColor(col), align: 'center' });
      pdf.text(meta[c.id] ? meta[c.id].short : c.id, cx, 269, { font: 'B', size: 8, color: '#d1d1d6', align: 'center' });
    });

    // overview
    pdf.text('OVERVIEW', M, 326, { font: 'B', size: 8.5, color: MUTED, spacing: 0.8 });
    var axes = cats.map(function (c) { return { label: meta[c.id] ? meta[c.id].short : c.id, color: meta[c.id] ? meta[c.id].color : INK }; });
    if (cats.length >= 3) {
      radarPdf(pdf, 168, 470, 104, axes, [
        { values: cats.map(function (c) { return has(c.selfRating) ? c.selfRating : 0; }), color: '#8e8e93', dash: [3, 2.5], lw: 1.2 },
        { values: cats.map(function (c) { return c.score; }), color: ACCENT, fill: '#dbe8fb', lw: 1.8 }
      ]);
      pdf.line(96, 612, 116, 612, { color: '#8e8e93', dash: [3, 2.5], lw: 1.2 });
      pdf.text('Self-rating', 120, 615, { size: 8, color: GREY });
      pdf.line(186, 612, 206, 612, { color: ACCENT, lw: 1.8 });
      pdf.text('Measured', 210, 615, { size: 8, color: GREY });
    } else {
      var yy = 360;
      cats.forEach(function (c) { barRow(pdf, M, yy, 250, meta[c.id] ? meta[c.id].short : c.id, c.score / 10, meta[c.id].color, f1(c.score) + ' / 10', 70); yy += 22; });
    }
    var X = 330, y = 356, O = S.overall || {}, PS = S.problemSolving, dy = PS ? 54 : 64;
    var stat = function (label, big, small, color) {
      pdf.text(label.toUpperCase(), X, y, { font: 'B', size: 7.5, color: MUTED, spacing: 0.6 });
      pdf.text(big, X, y + 24, { font: 'B', size: 20, color: color || INK });
      if (small) pdf.text(small, X, y + 39, { size: 8.5, color: GREY, maxWidth: 215 });
      y += dy;
    };
    stat('Overall score', f1(O.score) + ' / 10', (O.levelName || '') + '  ·  mean of the areas on the 0–10 scale');
    if (PS) stat('Problem solving', f1(PS.score) + ' / 10', PS.levelName + '  ·  ' + PS.n + ' items across areas (errors, ambiguity, conflicts)');
    var g = gapText(O.gapMean);
    stat('Self-assessment gap', !has(O.gapMean) ? '–' : (O.gapMean > 0 ? '+' : '') + O.gapMean.toFixed(1), g.t.replace(/^\+?-?[\d.]+ /, '') + ' on average (self-rating − measured)', g.c);
    var cal = S.calibration, hi = cal.buckets && cal.buckets.high;
    stat('Confidence calibration', cal.label, hi && hi.n ? 'When "Certain": ' + Math.round(hi.accuracy * 100) + '% correct (' + hi.n + ' answers)' : 'Confidence vs accuracy gap ' + (cal.overconfidence === null ? '–' : Math.round(cal.overconfidence * 100) + ' pts'));
    stat('Experience', S.xp.toLocaleString() + ' XP', S.rank + '  ·  best streak ' + S.bestStreak + '  ·  ' + (O.n || 0) + ' questions in ' + U.fmtDuration(S.timeMs));

    // summary table (on its own page when there are too many areas to fit under the overview)
    var ty = 640;
    if (ty + 8 + cats.length * 21 > pdf.H - 52) {
      pdf.addPage();
      pdf.text('SUMMARY BY CATEGORY', M, 64, { font: 'B', size: 8.5, color: MUTED, spacing: 0.8 });
      ty = 92;
    }
    var cols = [M, M + 150, M + 196, M + 300, M + 372, M + 424];
    ['Category', 'Self', 'Score (0–10)', '95% range', 'Level', 'Self vs measured'].forEach(function (t, i) {
      pdf.text(t.toUpperCase(), cols[i], ty, { font: 'B', size: 7, color: MUTED, spacing: 0.4 });
    });
    ty += 8;
    cats.forEach(function (c, i) {
      var ry = ty + i * 21, col = meta[c.id] ? meta[c.id].color : ACCENT;
      if (i % 2 === 0) pdf.rect(M - 6, ry, pdf.W - 2 * M + 12, 21, { fill: '#fafafa', r: 5 });
      pdf.circle(cols[0] + 4, ry + 10.5, 4, { fill: col });
      pdf.text(meta[c.id] ? meta[c.id].label : c.id, cols[0] + 14, ry + 14, { font: 'B', size: 9, maxWidth: 130 });
      pdf.text(has(c.selfRating) ? String(c.selfRating) : '–', cols[1], ry + 14, { size: 9 });
      pdf.text(f1(c.score), cols[2], ry + 14, { size: 9, font: 'B' });
      pdf.text(f1(c.ciLow) + ' – ' + f1(c.ciHigh), cols[3], ry + 14, { size: 9, color: GREY });
      pdf.text(c.levelName, cols[4], ry + 14, { size: 8.5 });
      var gg = gapText(c.gap);
      pdf.text(gg.t, cols[5], ry + 14, { size: 9, color: gg.c, font: 'B' });
    });

    // problem solving facets (after the summary table)
    var by = ty + cats.length * 21 + 22;
    if (PS && PS.facets && PS.facets.length) {
      if (by + 30 + PS.facets.length * 18 > pdf.H - 60) { pdf.addPage(); by = 70; }
      pdf.text('PROBLEM SOLVING BY KIND OF PROBLEM', M, by, { font: 'B', size: 7.5, color: MUTED, spacing: 0.6 });
      by += 10;
      PS.facets.forEach(function (f) { barRow(pdf, M, by, pdf.W - 2 * M, f.label, f.mean, '#0ea5e9', Math.round(f.mean * 100) + '%  (' + f.n + ')', 200); by += 18; });
      by += 14;
    }
    // badges
    if (S.badges && S.badges.length && by < pdf.H - 70) {
      pdf.text('BADGES', M, by, { font: 'B', size: 7.5, color: MUTED, spacing: 0.6 });
      var bx = M + 52;
      S.badges.forEach(function (id) {
        var b = E.BADGES.filter(function (x) { return x.id === id; })[0]; if (!b) return;
        var w = pdf.width(b.name, 'B', 7.5) + 12;
        if (bx + w > pdf.W - M) { bx = M + 52; by += 15; }
        if (by > pdf.H - 60) return;
        pill(pdf, b.name, bx, by - 9, { fill: '#f1ecff', color: '#6d28d9' });
        bx += w + 5;
      });
    }

    // ---------------- category sections
    cats.forEach(function (c) {
      var cm = meta[c.id] || { label: c.id, color: ACCENT, levels: [] }, col = cm.color;
      var rs = sess.responses.filter(function (r) { return r.cat === c.id; });
      fl.onNewPage = function (F) {
        pdf.rect(0, 0, pdf.W, 36, { fill: col });
        pdf.text(cm.label + ' (continued)', M, 23, { font: 'B', size: 10, color: onColor(col) });
        pdf.text(who, pdf.W - M, 23, { size: 8.5, color: onColor(col), align: 'right' });
        F.y = 56;
      };
      fl.page(true);
      // header band
      var fg = onColor(col), fg2 = softOn(col);
      pdf.rect(0, 0, pdf.W, 118, { fill: col });
      pdf.text(cm.label, M, 58, { font: 'B', size: 25, color: fg });
      pdf.text(cm.tagline || '', M, 78, { size: 10, color: fg2 });
      pdf.text(f1(c.score) + ' / 10 · ' + c.levelName, M, 100, { font: 'B', size: 12.5, color: fg });
      ringPdf(pdf, pdf.W - M - 36, 58, 31, c.score * 10, fg, fg === '#ffffff' ? lighten(col, 0.35) : U.mix(col, '#000000', 0.18), 7);
      pdf.text(f1(c.score), pdf.W - M - 36, 64, { font: 'B', size: 17, color: fg, align: 'center' });
      pdf.text('OUT OF 10', pdf.W - M - 36, 106, { font: 'B', size: 6.5, color: fg2, align: 'center', spacing: 0.5 });

      // KPI tiles
      var ky = 134, kw = (pdf.W - 2 * M - 3 * 10) / 4, kh = 74;
      var gg = gapText(c.gap), cal = c.calibration, hiB = cal.buckets.high;
      var tiles = [
        ['MEASURED', f1(c.score), c.levelName + ' (0–10)', '95% range ' + f1(c.ciLow) + '–' + f1(c.ciHigh), INK],
        ['SELF-RATING', has(c.selfRating) ? String(c.selfRating) : '–', has(c.selfRating) ? E.band(c.selfRating).name : 'not given', gg.t, gg.c],
        ['ANSWERS', c.correct + '/' + c.n, 'fully correct', 'average score ' + Math.round(c.accuracy * 100) + '%', INK],
        ['CONFIDENCE GAP', cal.overconfidence === null || cal.overconfidence === undefined ? '–' : (cal.overconfidence > 0 ? '+' : '') + Math.round(cal.overconfidence * 100) + ' pts', cal.label, hiB.n ? 'Certain: ' + Math.round(hiB.accuracy * 100) + '% right' : 'no "Certain" answers', INK]
      ];
      tiles.forEach(function (t, i) {
        var x = M + i * (kw + 10);
        pdf.rect(x, ky, kw, kh, { fill: LIGHT, r: 11 });
        pdf.text(t[0], x + 11, ky + 16, { font: 'B', size: 6.8, color: MUTED, spacing: 0.5 });
        pdf.text(t[1], x + 11, ky + 42, { font: 'B', size: t[1].length > 6 ? 15 : 21, color: INK, maxWidth: kw - 20 });
        pdf.text(t[2], x + 11, ky + 55, { size: 8, color: GREY, maxWidth: kw - 20 });
        pdf.text(t[3], x + 11, ky + 66, { font: 'B', size: 7.2, color: t[4], maxWidth: kw - 20 });
      });
      fl.y = ky + kh + 22;

      // what it means
      fl.h2('What this means');
      var lvDesc = cm.levels && cm.levels[c.level - 1];
      fl.para('Measured: ' + f1(c.score) + ' / 10 (' + c.levelName + '). ' + (lvDesc || ''), { size: 9.5 });
      if (has(c.selfRating)) fl.para('You rated yourself: ' + c.selfRating + ' / 10 (' + E.band(c.selfRating).name + '). ' + (cm.levels && cm.levels[E.band(c.selfRating).n - 1] || ''), { size: 9.5, color: GREY });
      fl.gap(10);

      // difficulty + calibration columns
      fl.ensure(110);
      var colW = (fl.w - 24) / 2, y0 = fl.y;
      pdf.text('ACCURACY BY DIFFICULTY', M, y0 + 10, { font: 'B', size: 7.5, color: MUTED, spacing: 0.6 });
      E.DIFF_ORDER.forEach(function (d, i) {
        var b = c.byDifficulty[d];
        barRow(pdf, M, y0 + 22 + i * 20, colW, d, b.n ? b.mean : null, DIFFC[d], b.n ? Math.round(b.mean * 100) + '%  (' + b.n + ')' : 'not asked', 64);
      });
      var x2 = M + colW + 24;
      pdf.text('CONFIDENCE VS ACCURACY', x2, y0 + 10, { font: 'B', size: 7.5, color: MUTED, spacing: 0.6 });
      [['low', 'Guess'], ['mid', 'Fairly sure'], ['high', 'Certain']].forEach(function (k, i) {
        var b = cal.buckets[k[0]];
        barRow(pdf, x2, y0 + 22 + i * 20, colW, k[1], b.n ? b.accuracy : null, ['#94a3b8', '#60a5fa', '#6366f1'][i], b.n ? Math.round(b.accuracy * 100) + '%  (' + b.n + ')' : '–', 64);
      });
      fl.y = y0 + 22 + 3 * 20 + 6;
      fl.para('Well-calibrated people are right about 45% of the time when guessing, ~75% when fairly sure and >90% when certain.' + (cal.dontKnow ? ' "I don\'t know" was used ' + cal.dontKnow + ' time(s), which is honest and costs no points.' : ''), { size: 7.8, color: MUTED });
      fl.gap(8);

      // topics
      fl.h2('Topics');
      c.byTopic.forEach(function (t) {
        fl.ensure(20);
        barRow(pdf, M, fl.y, fl.w, t.key, t.mean, col, Math.round(t.mean * 100) + '%  (' + t.n + ' q)', 210);
        fl.y += 19;
      });
      var weak = c.byTopic.filter(function (t) { return t.mean < 0.75; }).slice(0, 2).map(function (t) { return t.key; });
      if (weak.length) { fl.gap(2); fl.para('Suggested focus: ' + weak.join(' and ') + '.', { size: 9, font: 'B', color: inkOf(col) }); }
      fl.gap(10);

      // question review
      fl.h2('Question review');
      rs.forEach(function (r, qi) { questionBlock(fl, r, qi + 1, col); });
    });

    // ---------------- methodology
    fl.onNewPage = null;
    fl.page(true);
    pdf.rect(0, 0, pdf.W, 96, { fill: '#0b0b0f' });
    pdf.text('How these results were measured', M, 58, { font: 'B', size: 20, color: '#ffffff' });
    fl.y = 124;
    methodology(fl);
    footer(pdf, 'QuantSkill · Skill report · ' + who + ' · ' + U.fmtDate(sess.finishedAt || Date.now()));
    return pdf.toBlob();
  }

  function questionBlock(fl, r, n, col) {
    if (r.type === 'scenario') return scenarioBlock(fl, r, n);
    var pdf = fl.pdf, w = fl.w - 22;
    var prompt = fl.lines(U.plain(r.prompt), { size: 9.5, width: w });
    var codeLines = r.code ? wrapCode(r.code, 96) : [];
    var your = fl.lines('Your answer: ' + U.plain(r.yourAnswer || '–'), { size: 8.8, width: w });
    var corr = r.score < 0.999 && r.correctAnswer ? fl.lines((r.type === 'sjt' ? 'Best: ' : 'Correct: ') + U.plain(r.correctAnswer).replace(/ \(best response\)$/, ''), { size: 8.8, width: w, font: 'B' }) : [];
    var expl = r.explanation ? fl.lines(U.plain(r.explanation), { size: 8.2, width: w, font: 'I' }) : [];
    var hgt = 20 + prompt.length * 13.2 + (codeLines.length ? codeLines.length * 10.5 + 10 : 0) + your.length * 12 + corr.length * 12 + expl.length * 11 + 18;
    if (hgt < fl.bottom - fl.top) fl.ensure(hgt); else fl.ensure(80);
    var y = fl.y, x = fl.x + 22;
    mark(pdf, r.confidence === 'none' ? 'skip' : r.score >= 0.999 ? 'good' : r.score > 0 ? 'part' : 'bad', fl.x + 7, y + 7, 7);
    var px = x;
    px += pdf.text('Q' + n, px, y + 10, { font: 'B', size: 9 }) + 6;
    px += pill(pdf, r.difficulty, px, y + 1, { fill: DIFFC[r.difficulty] || GREY, color: '#ffffff', size: 6.8 }) + 6;
    pdf.text(r.topic + (r.type === 'sjt' ? '  ·  situational judgement' : r.type === 'multi' ? '  ·  select all' : r.type === 'order' ? '  ·  ordering' : ''), px, y + 10, { size: 8, color: GREY, maxWidth: 250 });
    var conf = E.CONF[r.confidence] || E.CONF.none;
    pdf.text(conf.label + (r.confidence !== 'none' ? ' ' + conf.short : '') + '   ·   ' + (r.xp > 0 ? '+' : '') + (r.xp || 0) + ' XP   ·   ' + Math.round(r.score * 100) + '%',
      fl.x + fl.w, y + 10, { size: 7.8, color: GREY, align: 'right' });
    fl.y = y + 20;
    prompt.forEach(function (l) { fl.ensure(13.2); pdf.text(l, x, fl.y + 10, { size: 9.5 }); fl.y += 13.2; });
    if (codeLines.length) {
      fl.ensure(codeLines.length * 10.5 + 10);
      pdf.rect(x, fl.y + 2, w, codeLines.length * 10.5 + 6, { fill: LIGHT, r: 5 });
      fl.y += 5;
      codeLines.forEach(function (l) { pdf.text(l, x + 6, fl.y + 8, { font: 'M', size: 7.8, color: '#3a3a3c' }); fl.y += 10.5; });
      fl.y += 5;
    }
    fl.y += 2;
    your.forEach(function (l) { fl.ensure(12); pdf.text(l, x, fl.y + 9, { size: 8.8, color: INK }); fl.y += 12; });
    corr.forEach(function (l) { fl.ensure(12); pdf.text(l, x, fl.y + 9, { size: 8.8, font: 'B', color: GOOD }); fl.y += 12; });
    expl.forEach(function (l) { fl.ensure(11); pdf.text(l, x, fl.y + 8.5, { size: 8.2, font: 'I', color: GREY }); fl.y += 11; });
    fl.y += 7;
    pdf.line(x, fl.y, fl.x + fl.w, fl.y, { color: LINE, lw: 0.5 });
    fl.y += 9;
    void col;
  }
  /** A multi-step scenario in the question review: the situation, then each step with the choice and the best option. */
  function scenarioBlock(fl, r, n) {
    var pdf = fl.pdf, w = fl.w - 22, x = fl.x + 22;
    fl.ensure(90);
    var y = fl.y;
    mark(pdf, r.score >= 0.999 ? 'good' : r.score > 0 ? 'part' : 'bad', fl.x + 7, y + 7, 7);
    var px = x;
    px += pdf.text('Q' + n, px, y + 10, { font: 'B', size: 9 }) + 6;
    px += pill(pdf, r.difficulty, px, y + 1, { fill: DIFFC[r.difficulty] || GREY, color: '#ffffff', size: 6.8 }) + 6;
    pdf.text(r.topic + '  ·  multi-step scenario', px, y + 10, { size: 8, color: GREY, maxWidth: 250 });
    var conf = E.CONF[r.confidence] || E.CONF.none;
    pdf.text(conf.label + (r.confidence !== 'none' ? ' ' + conf.short : '') + '   ·   ' + (r.xp > 0 ? '+' : '') + (r.xp || 0) + ' XP   ·   ' + Math.round(r.score * 100) + '%',
      fl.x + fl.w, y + 10, { size: 7.8, color: GREY, align: 'right' });
    fl.y = y + 20;
    var P = function (t, o) { fl.lines(t, { size: o.size, width: o.width || w, font: o.font }).forEach(function (l) { fl.ensure(o.lh); pdf.text(l, o.x || x, fl.y + o.lh * 0.75, { size: o.size, font: o.font, color: o.color || INK }); fl.y += o.lh; }); };
    P(U.plain(r.prompt), { size: 9.5, lh: 13.2 });
    if (r.code) {
      var cl = wrapCode(r.code, 96);
      fl.ensure(cl.length * 10.5 + 10);
      pdf.rect(x, fl.y + 2, w, cl.length * 10.5 + 6, { fill: LIGHT, r: 5 });
      fl.y += 5;
      cl.forEach(function (l) { pdf.text(l, x + 6, fl.y + 8, { font: 'M', size: 7.8, color: '#3a3a3c' }); fl.y += 10.5; });
      fl.y += 5;
    }
    fl.y += 3;
    (r.steps || []).forEach(function (st, k) {
      var full = st.score !== null && st.score >= 0.999;
      P('Step ' + (k + 1) + '. ' + U.plain(st.prompt), { size: 8.9, lh: 12, font: 'B', x: x + 8, width: w - 8 });
      P('You: ' + U.plain(st.yours) + (st.score === null || st.score === undefined ? '' : '  (' + Math.round(st.score * 100) + '%)'), { size: 8.6, lh: 11.5, x: x + 8, width: w - 8, color: full ? GOOD : INK });
      if (!full) P('Best: ' + U.plain(st.best || ''), { size: 8.6, lh: 11.5, font: 'B', x: x + 8, width: w - 8, color: GOOD });
      if (st.explanation) P(U.plain(st.explanation), { size: 8, lh: 10.5, font: 'I', x: x + 8, width: w - 8, color: GREY });
      fl.y += 3;
    });
    if (r.explanation) P(U.plain(r.explanation), { size: 8.2, lh: 11, font: 'I', color: GREY });
    fl.y += 7;
    pdf.line(x, fl.y, fl.x + fl.w, fl.y, { color: LINE, lw: 0.5 });
    fl.y += 9;
  }

  function wrapCode(code, max) {
    var out = [];
    String(code).split('\n').forEach(function (l) {
      l = l.replace(/\t/g, '  ');
      while (l.length > max) { out.push(l.slice(0, max)); l = '  ' + l.slice(max); }
      out.push(l);
    });
    return out;
  }

  function methodology(fl) {
    var P = function (t, o) { fl.para(t, o || { size: 9.5 }); fl.gap(6); };
    fl.h2('Why not self-assessment?');
    P('Self-ratings are systematically generous, and least accurate for people with the least experience (the Dunning–Kruger pattern). QuantSkill still asks for a self-rating (0 to 10, against concrete level descriptions) before any question is shown, so the gap between what people believe and what they demonstrate becomes a result in its own right.');
    fl.h2('Adaptive questions, scored with item response theory');
    P('Each area draws auto-scored questions (single choice, select-all, ordering, situational judgement and multi-step scenarios, with partial credit) from a bank in which every question has a difficulty rating. After every answer, ability (theta) is re-estimated with a 3-parameter logistic IRT model (discrimination a, difficulty b, guessing c), using the expected a-posteriori (EAP) estimate with a normal prior. The next question is taken from the difficulty tier that is most informative at the current estimate, rotating topics. Scores are therefore comparable across people who saw different questions.');
    fl.h2('The 0–10 score');
    P('Ability is reported as a score from 0 to 10 (one decimal). The five levels are two-point bands, so a score and a level always agree:');
    [['0 – 2', 'Novice'], ['2 – 4', 'Developing'], ['4 – 6', 'Proficient'], ['6 – 8', 'Advanced'], ['8 – 10', 'Expert']].forEach(function (r) {
      fl.ensure(14); fl.pdf.text(r[0], fl.x + 10, fl.y + 10, { font: 'B', size: 9 }); fl.pdf.text(r[1], fl.x + 80, fl.y + 10, { size: 9, color: GREY }); fl.y += 14;
    });
    fl.gap(6);
    P('The 95% range shows the uncertainty of the estimate: longer assessments give narrower ranges. Self-ratings use the same 0–10 scale, so "self vs measured" is a difference in points (one level is two points). The overall score is the mean of the areas assessed.');
    fl.h2('Problem solving');
    P('Every area includes questions on reading error messages and logs, ambiguous or outdated instructions, conflicts and recovery, and systematic troubleshooting, several of them as multi-step scenarios that unfold one decision at a time. Together they give a problem-solving score on the same 0–10 scale. It pools questions from different areas, so treat it as an indication rather than a precise measure.');
    fl.h2('Confidence stakes (certainty-based marking)');
    P('Every answer is locked in with a stake: Guess (+1 if right, 0 if wrong), Fairly sure (+2 / −2) or Certain (+3 / −6), multiplied by difficulty. Stating confidence honestly maximises XP, and it produces a calibration measure: the share of "Certain" answers that were right, and the average gap between stated confidence and accuracy. Stakes affect XP and calibration only, never the score.');
    fl.h2('Interpreting the results');
    P('Treat scores as a conversation starter, not a verdict: a short assessment measures a sample of knowledge, not day-to-day performance. Use the topic breakdown and the question review for targeted learning, and re-assess after a few months to track growth.');
  }

  // ============================================================ INTERVIEW
  function interview(iv, bank, opts) {
    opts = opts || {};
    var S = E.summarizeInterview(iv, bank.byId, bank.cat), meta = bank.cat;
    var pdf = new QS.PDF({ title: 'Interview results: ' + (iv.candidate || ''), author: iv.interviewers || '', subject: 'QuantSkill interview' });
    var fl = new Flow(pdf);
    pdf.addPage();
    pdf.rect(0, 0, pdf.W, 230, { fill: '#0b0b0f' });
    logo(pdf, M, 40, 26);
    pdf.text('QuantSkill · Interview', M + 34, 58, { font: 'B', size: 13, color: '#ffffff' });
    pdf.text(U.fmtDateTime(iv.finishedAt || Date.now()), pdf.W - M, 58, { size: 8, color: '#8e8e93', align: 'right' });
    pdf.text('Interview Results', M, 128, { font: 'B', size: 34, color: '#ffffff' });
    pdf.text(iv.candidate || 'Candidate', M, 160, { size: 18, color: '#e5e5ea' });
    pdf.text('Interviewer(s): ' + (iv.interviewers || '–') + '   ·   Scope: ' + scopeLabel(iv.scope) + '   ·   Seed ' + iv.seed, M, 184, { size: 9.5, color: '#8e8e93', maxWidth: pdf.W - 2 * M });
    fl.y = 262;
    fl.h2('Summary');
    fl.y += 6;
    var cols = [M, M + 170, M + 222, M + 272, M + 330, M + 400];
    ['Category', 'Rated', 'Skipped', 'Mean (0–5)', 'Score (0–10)', 'Level'].forEach(function (t, i) { pdf.text(t.toUpperCase(), cols[i], fl.y, { font: 'B', size: 7, color: MUTED, spacing: 0.4 }); });
    fl.y += 8;
    S.categories.forEach(function (c, i) {
      var y = fl.y, col = meta[c.id] ? meta[c.id].color : ACCENT;
      if (i % 2 === 0) pdf.rect(M - 6, y, pdf.W - 2 * M + 12, 21, { fill: '#fafafa', r: 5 });
      pdf.circle(cols[0] + 4, y + 10.5, 4, { fill: col });
      pdf.text(c.label, cols[0] + 14, y + 14, { font: 'B', size: 9, maxWidth: 150 });
      pdf.text(String(c.rated), cols[1], y + 14, { size: 9 });
      pdf.text(String(c.skipped), cols[2], y + 14, { size: 9 });
      pdf.text(c.meanRating === null ? '–' : c.meanRating.toFixed(1), cols[3], y + 14, { size: 9 });
      pdf.text(c.score === null ? '–' : c.score.toFixed(1), cols[4], y + 14, { size: 9, font: 'B' });
      pdf.text(c.levelName || '–', cols[5], y + 14, { size: 9, font: 'B', color: inkOf(col) });
      fl.y += 21;
    });
    fl.gap(10);
    pdf.text('Interview score: ' + (S.score === null ? '–' : S.score.toFixed(1) + ' / 10 (' + S.levelName + ')') + '   ·   each answer rated 0–5 against the expected response; score = 2 × mean rating; skipped answers excluded', M, fl.y + 8, { size: 8.5, color: GREY, maxWidth: pdf.W - 2 * M });
    fl.gap(26);
    if (iv.overallNotes) { fl.h2('Overall notes'); fl.para(iv.overallNotes, { size: 9.5 }); fl.gap(8); }
    S.categories.forEach(function (c) {
      var cm = meta[c.id] || { label: c.id, color: ACCENT };
      fl.ensure(90);
      pdf.rect(M, fl.y, fl.w, 30, { fill: cm.color, r: 9 });
      pdf.text(cm.label, M + 12, fl.y + 19.5, { font: 'B', size: 12, color: onColor(cm.color) });
      pdf.text(c.score === null ? 'not rated' : c.score.toFixed(1) + ' / 10  ·  ' + c.levelName, M + fl.w - 12, fl.y + 19.5, { font: 'B', size: 9.5, color: onColor(cm.color), align: 'right' });
      fl.y += 42;
      c.rows.forEach(function (row, i) {
        var it = row.item, w = fl.w - 22;
        var q = fl.lines(U.plain(it.prompt), { size: 9.3, width: w });
        var ex = opts.expected !== false && it.expected ? fl.lines('Expected: ' + U.plain(it.expected), { size: 8, width: w, font: 'I' }) : [];
        var nt = row.notes ? fl.lines('Notes: ' + row.notes, { size: 8.6, width: w }) : [];
        fl.ensure(Math.min(24 + q.length * 13 + ex.length * 10.5 + nt.length * 11.5, 300));
        var y = fl.y, rv = row.rating, rb = rv === null ? null : E.RUBRIC[Math.max(0, Math.min(5, Math.round(rv)))];
        mark(pdf, rv === null ? 'skip' : rv >= 4 ? 'good' : rv >= 2 ? 'part' : 'bad', M + 7, y + 7, 7);
        var px = M + 22;
        px += pdf.text((i + 1) + '.', px, y + 10, { font: 'B', size: 9 }) + 6;
        px += pill(pdf, it.difficulty, px, y + 1, { fill: DIFFC[it.difficulty], color: '#fff', size: 6.8 }) + 6;
        pdf.text(it.topic + '  ·  ' + it.id, px, y + 10, { size: 8, color: GREY, maxWidth: 260 });
        pdf.text(rv !== null ? rv + ' / 5 · ' + rb.label : row.skipped ? 'Skipped' : 'Not rated', M + fl.w, y + 10, { font: 'B', size: 8.5, color: rv === null ? MUTED : rv >= 4 ? GOOD : rv >= 2 ? WARN : BAD, align: 'right' });
        fl.y = y + 19;
        q.forEach(function (l) { fl.ensure(13); pdf.text(l, M + 22, fl.y + 10, { size: 9.3 }); fl.y += 13; });
        nt.forEach(function (l) { fl.ensure(11.5); pdf.text(l, M + 22, fl.y + 9, { size: 8.6, color: INK }); fl.y += 11.5; });
        ex.forEach(function (l) { fl.ensure(10.5); pdf.text(l, M + 22, fl.y + 8.5, { size: 8, font: 'I', color: GREY }); fl.y += 10.5; });
        fl.y += 6; pdf.line(M + 22, fl.y, M + fl.w, fl.y, { color: LINE, lw: 0.5 }); fl.y += 8;
      });
      fl.gap(8);
    });
    footer(pdf, 'QuantSkill · Interview · ' + (iv.candidate || '') + ' · ' + U.fmtDate(iv.finishedAt || Date.now()));
    return pdf.toBlob();
  }

  function scopeLabel(s) { return s === 'spa1' ? 'SPA1 (Core)' : s === 'spa2' ? 'SPA2 (Core/Role)' : 'General'; }

  // ====================================================== INTERVIEW SCRIPT
  function script(iv, bank, opts) {
    opts = opts || {};
    var meta = bank.cat;
    var pdf = new QS.PDF({ title: (opts.title || 'Interview Script') + (iv.candidate ? ': ' + iv.candidate : ''), subject: 'QuantSkill interview script' });
    var fl = new Flow(pdf);
    pdf.addPage();
    logo(pdf, M, 44, 22);
    pdf.text('QuantSkill', M + 30, 59, { font: 'B', size: 11 });
    pdf.text(opts.title || 'Interview Script', M, 108, { font: 'B', size: 28 });
    var items = iv.plan.map(function (p) { return { p: p, it: bank.byId[p.itemId] }; }).filter(function (x) { return x.it; });
    pdf.text([iv.candidate ? 'Candidate: ' + iv.candidate : null, iv.interviewers ? 'Interviewer(s): ' + iv.interviewers : null, U.fmtDateTime(Date.now())].filter(Boolean).join('   ·   '), M, 130, { size: 10, color: GREY });
    pdf.text(items.length + ' questions  ·  scope ' + scopeLabel(iv.scope) + '  ·  seed ' + iv.seed + '  ·  rate each answer 0–5 against the expected response', M, 146, { size: 9, color: GREY });
    var lx = M; ['Easy', 'Moderate', 'Advanced'].forEach(function (d) { lx += pill(pdf, d, lx, 158, { fill: DIFFC[d], color: '#fff' }) + 6; });
    fl.y = 196;
    var n = 0, lastCat = null, lastTopic = null, lastBlock = null;
    items.forEach(function (x) {
      var it = x.it, p = x.p, cm = meta[it.cat] || { label: it.cat, color: ACCENT };
      if (it.cat !== lastCat) {
        fl.ensure(80);
        pdf.rect(M, fl.y, fl.w, 28, { fill: cm.color, r: 8 });
        var cnt = items.filter(function (y) { return y.it.cat === it.cat; }).length;
        pdf.text(cm.label, M + 12, fl.y + 18.5, { font: 'B', size: 12, color: onColor(cm.color) });
        pdf.text(cnt + ' questions', M + fl.w - 12, fl.y + 18.5, { size: 9, color: onColor(cm.color), align: 'right' });
        fl.y += 38; lastCat = it.cat; lastTopic = null; lastBlock = null;
      }
      var topicKey = p.extra ? 'Extra questions' : it.topic;
      if (topicKey !== lastTopic || p.block !== lastBlock) {
        fl.ensure(60);
        pdf.text(topicKey + (p.extra ? '' : '  ·  Block ' + p.block), M, fl.y + 10, { font: 'B', size: 9.5, color: INK });
        pdf.line(M, fl.y + 15, M + fl.w, fl.y + 15, { color: LINE, lw: 0.5 });
        fl.y += 24; lastTopic = topicKey; lastBlock = p.block;
      }
      n++;
      var w = fl.w - 30;
      var q = fl.lines(U.plain(it.prompt), { size: 9.6, width: w });
      var ex = opts.expected !== false && it.expected ? fl.lines('Expected response: ' + U.plain(it.expected), { size: 8.3, width: w, font: 'I' }) : [];
      var md = opts.meta ? fl.lines(['ID ' + it.id, it.meta.spa1 && 'SPA1: ' + it.meta.spa1, it.meta.spa2 && 'SPA2: ' + it.meta.spa2, it.meta.clinical && 'Clinical relevance: ' + it.meta.clinical, it.meta.format && 'Format: ' + it.meta.format, it.meta.priority && 'Priority: ' + it.meta.priority].filter(Boolean).join('  ·  '), { size: 7.5, width: w }) : [];
      fl.ensure(Math.min(22 + q.length * 13.2 + ex.length * 11 + md.length * 10 + 22, 320));
      var y = fl.y;
      pdf.rect(M, y, 4, 14 + q.length * 13.2, { fill: DIFFC[it.difficulty] || GREY, r: 2 });
      pdf.text('#' + (n < 10 ? '0' : '') + n, M + 12, y + 10, { font: 'B', size: 9 });
      pill(pdf, it.difficulty, M + fl.w, y, { fill: DIFFC[it.difficulty], color: '#fff', size: 6.8, align: 'right' });
      fl.y = y;
      q.forEach(function (l) { fl.ensure(13.2); pdf.text(l, M + 36, fl.y + 10, { size: 9.6 }); fl.y += 13.2; });
      fl.y += 3;
      ex.forEach(function (l) { fl.ensure(11); pdf.text(l, M + 36, fl.y + 8.5, { size: 8.3, font: 'I', color: GREY }); fl.y += 11; });
      md.forEach(function (l) { fl.ensure(10); pdf.text(l, M + 36, fl.y + 8, { size: 7.5, color: MUTED }); fl.y += 10; });
      // scoring boxes
      fl.ensure(18);
      var bx = M + 36;
      ['0', '1', '2', '3', '4', '5', 'Skipped'].forEach(function (t) {
        pdf.rect(bx, fl.y + 2, 8, 8, { stroke: '#aeaeb2', lw: 0.7, r: 1.5 });
        bx += pdf.text(t, bx + 12, fl.y + 9.2, { size: 7.5, color: GREY }) + 20;
      });
      fl.y += 22;
    });
    footer(pdf, 'QuantSkill · ' + (opts.title || 'Interview script') + (iv.candidate ? ' · ' + iv.candidate : ''));
    return pdf.toBlob();
  }

  // ================================================================= TEAM
  /** rows: [{name, team, date, ps, cats:{id:{self, score, level, levelName, gap}}}] (0-10 scale) */
  function team(rows, bank, opts) {
    opts = opts || {};
    var meta = bank.cat, cats = bank.categories;
    var pdf = new QS.PDF({ title: 'Team skill report', subject: 'QuantSkill team report' });
    var fl = new Flow(pdf);
    pdf.addPage();
    pdf.rect(0, 0, pdf.W, 250, { fill: '#0b0b0f' });
    logo(pdf, M, 40, 26);
    pdf.text('QuantSkill · Team', M + 34, 58, { font: 'B', size: 13, color: '#fff' });
    pdf.text('Team Skill Report', M, 134, { font: 'B', size: 34, color: '#fff' });
    pdf.text(rows.length + ' people  ·  ' + U.fmtDate(Date.now()) + (opts.title ? '  ·  ' + opts.title : ''), M, 164, { size: 12, color: '#a1a1a6' });
    var avg = function (id, k) { var v = rows.map(function (r) { return r.cats[id] && r.cats[id][k]; }).filter(function (x) { return x !== null && x !== undefined; }); return v.length ? E.mean(v) : null; };
    var allGaps = []; rows.forEach(function (r) { Object.keys(r.cats).forEach(function (k) { if (r.cats[k].gap !== null && r.cats[k].gap !== undefined) allGaps.push(r.cats[k].gap); }); });
    var gm = allGaps.length ? E.mean(allGaps) : null;
    var psv = rows.filter(function (r) { return r.ps !== null && r.ps !== undefined; }).map(function (r) { return r.ps; });
    pdf.text('Average self-assessment gap: ' + (gm === null ? '–' : (gm > 0 ? '+' : '') + gm.toFixed(1) + ' points') + (psv.length ? '   ·   problem solving ' + E.mean(psv).toFixed(1) + ' / 10' : ''), M, 200, { font: 'B', size: 13, color: gm > 0.8 ? '#ff8a80' : '#a7f3d0' });
    pdf.text('All scores on the 0–10 scale. Gap = self-rating − measured; positive = people rate themselves higher than they measure.', M, 218, { size: 9, color: '#8e8e93' });
    fl.y = 280;
    fl.h2('Team average by category: self-rating vs measured');
    var valid = cats.filter(function (c) { return avg(c.id, 'score') !== null; });
    if (valid.length >= 3) {
      radarPdf(pdf, 180, fl.y + 130, 105, valid.map(function (c) { return { label: c.short, color: c.color }; }), [
        { values: valid.map(function (c) { return avg(c.id, 'self') || 0; }), color: '#8e8e93', dash: [3, 2.5], lw: 1.2 },
        { values: valid.map(function (c) { return avg(c.id, 'score'); }), color: ACCENT, fill: '#dbe8fb' }
      ]);
    }
    var ty = fl.y + 20, step = Math.max(28, Math.min(36, (pdf.H - 70 - ty) / Math.max(valid.length, 1)));
    valid.forEach(function (c, i) {
      var s = avg(c.id, 'self'), mv = avg(c.id, 'score'), n = rows.filter(function (r) { return r.cats[c.id]; }).length;
      var y = ty + i * step;
      pdf.circle(352, y + 6, 4, { fill: c.color });
      pdf.text(c.label, 362, y + 9.5, { font: 'B', size: 9, maxWidth: 180 });
      pdf.text('self ' + (s === null ? '–' : s.toFixed(1)) + '  ·  measured ' + mv.toFixed(1) + '  ·  n=' + n, 362, y + 22, { size: 8, color: GREY });
      var d = s === null ? null : s - mv, gt = gapText(d);
      pdf.text(gt.t, pdf.W - M, y + 9.5, { font: 'B', size: 8, color: gt.c, align: 'right' });
    });
    fl.y = Math.max(fl.y + 300, ty + valid.length * step);
    // scatter: self (x) vs measured (y)
    fl.ensure(290);
    fl.h2('Reality check: every person × category');
    var sx = M + 30, sy = fl.y + 14, sw = 250, sh = 190;
    pdf.rect(sx, sy, sw, sh, { stroke: LINE, lw: 0.8 });
    for (var t = 0; t <= 10; t += 2) {
      var gx = sx + t / 10 * sw, gy = sy + sh - t / 10 * sh;
      pdf.line(gx, sy, gx, sy + sh, { color: '#f0f0f2', lw: 0.5 }); pdf.line(sx, gy, sx + sw, gy, { color: '#f0f0f2', lw: 0.5 });
      pdf.text(String(t), gx, sy + sh + 11, { size: 7, color: MUTED, align: 'center' });
      pdf.text(String(t), sx - 6, gy + 2.5, { size: 7, color: MUTED, align: 'right' });
    }
    pdf.line(sx, sy + sh, sx + sw, sy, { color: '#c7c7cc', lw: 0.8, dash: [3, 3] });
    pdf.text('Self-rating (0–10)', sx + sw / 2, sy + sh + 24, { size: 8, color: GREY, align: 'center' });
    pdf.text('Measured (0–10)', sx - 22, sy - 6, { size: 8, color: GREY });
    rows.forEach(function (r, ri) {
      Object.keys(r.cats).forEach(function (cid, ci) {
        var v = r.cats[cid]; if (v.self === null || v.self === undefined) return;
        var jx = ((ri * 7 + ci * 3) % 9 - 4) * 1.2, jy = ((ri * 5 + ci * 7) % 9 - 4) * 1.2;
        pdf.circle(sx + v.self / 10 * sw + jx, sy + sh - U.clamp(v.score, 0, 10) / 10 * sh + jy, 3, { fill: meta[cid] ? meta[cid].color : ACCENT });
      });
    });
    var lxx = sx + sw + 30, lyy = sy + 6;
    pdf.text('Below the diagonal = overestimated.', lxx, lyy, { size: 8.5, color: INK, font: 'B' });
    pdf.text('Above the diagonal = underestimated.', lxx, lyy + 13, { size: 8.5, color: GREY });
    cats.forEach(function (c, i) { pdf.circle(lxx + 4, lyy + 36 + i * 14, 3.2, { fill: c.color }); pdf.text(c.label, lxx + 12, lyy + 39 + i * 14, { size: 8 }); });
    fl.y = Math.max(sy + sh + 40, lyy + 36 + cats.length * 14 + 10);

    // per-category pages
    cats.forEach(function (c) {
      var people = rows.filter(function (r) { return r.cats[c.id]; }).sort(function (a, b) { return b.cats[c.id].score - a.cats[c.id].score; });
      if (!people.length) return;
      fl.onNewPage = function (F) { pdf.rect(0, 0, pdf.W, 36, { fill: c.color }); pdf.text(c.label + ' (continued)', M, 23, { font: 'B', size: 10, color: onColor(c.color) }); F.y = 56; };
      fl.page(true);
      pdf.rect(0, 0, pdf.W, 104, { fill: c.color });
      pdf.text(c.label, M, 56, { font: 'B', size: 24, color: onColor(c.color) });
      var s = avg(c.id, 'self'), mv = avg(c.id, 'score');
      pdf.text(people.length + ' people  ·  average measured ' + mv.toFixed(1) + ' / 10  ·  average self ' + (s === null ? '–' : s.toFixed(1)), M, 82, { size: 10, color: softOn(c.color) });
      fl.y = 128;
      // distribution
      fl.h2('Distribution of measured scores (level bands)');
      var counts = [0, 0, 0, 0, 0]; people.forEach(function (p) { counts[p.cats[c.id].level - 1]++; });
      E.LEVELS.forEach(function (lv, i) {
        barRow(pdf, M, fl.y, fl.w, (2 * i) + '–' + (2 * i + 2) + '  ' + lv.name, counts[i] / people.length, c.color, counts[i] + (counts[i] === 1 ? ' person' : ' people'), 110);
        fl.y += 19;
      });
      fl.gap(14);
      fl.h2('People');
      var cx = [M, M + 190, M + 240, M + 300, M + 390];
      ['Name', 'Self', 'Score', 'Level', 'Self vs measured'].forEach(function (t, i) { pdf.text(t.toUpperCase(), cx[i], fl.y, { font: 'B', size: 7, color: MUTED }); });
      fl.y += 8;
      people.forEach(function (p, i) {
        fl.ensure(20);
        var v = p.cats[c.id], y = fl.y, gt = gapText(v.gap);
        if (i % 2 === 0) pdf.rect(M - 6, y, fl.w + 12, 19, { fill: '#fafafa', r: 4 });
        pdf.text(p.name + (p.team ? ' (' + p.team + ')' : ''), cx[0], y + 13, { size: 9, font: 'B', maxWidth: 180 });
        pdf.text(v.self === null || v.self === undefined ? '–' : String(v.self), cx[1], y + 13, { size: 9 });
        pdf.text(v.score.toFixed(1), cx[2], y + 13, { size: 9, font: 'B' });
        pdf.text(v.levelName || E.band(v.score).name, cx[3], y + 13, { size: 9 });
        pdf.text(gt.t, cx[4], y + 13, { size: 9, color: gt.c, font: 'B' });
        fl.y += 19;
      });
    });
    footer(pdf, 'QuantSkill · Team report · ' + U.fmtDate(Date.now()));
    return pdf.toBlob();
  }

  return { assessment: assessment, interview: interview, script: script, team: team };
})();
