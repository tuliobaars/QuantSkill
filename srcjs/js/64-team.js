/* ==========================================================================
   64-team.js: team dashboard: aggregate result files (or server results)
   ========================================================================== */
(function () {
  'use strict';
  var U = QS.util, h = U.h, E = QS.engine;

  /** Normalise anything we can read into a flat list of results. */
  function extractResults(obj) {
    if (!obj) return [];
    if (Array.isArray(obj)) return obj.reduce(function (a, x) { return a.concat(extractResults(x)); }, []);
    if (obj.results && Array.isArray(obj.results)) return extractResults(obj.results);
    if (/^quantskill\/result@[12]$/.test(obj.schema || '') && obj.session && obj.summary) return [E.upgradeResult(obj)];
    return [];
  }
  function toRow(r) {
    var s = r.session, u = s.user || {}, cats = {};
    (r.summary.categories || []).forEach(function (c) {
      cats[c.id] = { self: c.selfRating === undefined ? null : c.selfRating, level: c.level, levelName: c.levelName, score: c.score, gap: c.gap, n: c.n, ciLow: c.ciLow, ciHigh: c.ciHigh };
    });
    var ps = r.summary.problemSolving;
    return { id: s.id, name: u.name || 'Anonymous', email: u.email || '', team: u.team || '', date: s.finishedAt, cats: cats,
      ps: ps ? ps.score : null,
      xp: r.summary.xp, calibration: r.summary.calibration ? r.summary.calibration.label : '', overconfidence: r.summary.calibration ? r.summary.calibration.overconfidence : null,
      verified: !!(r.server && r.server.saved) || !!r.serverVerified };
  }
  function personKey(r) { return (r.email || r.name).toLowerCase().trim(); }
  QS.team = { extractResults: extractResults, toRow: toRow };

  QS.views.team = function (ctx) {
    var bank = ctx.bank, S = ctx.S, cats = bank.categories;
    S.teamStore = S.teamStore || { byId: {}, latestOnly: true, filterTeam: '' };
    var st = S.teamStore;
    var body = h('div.qs-team-body');
    var fileIn = h('input', { type: 'file', accept: '.json,application/json', multiple: true, hidden: true });

    function add(results, source) {
      var n = 0;
      results.forEach(function (r) { if (!st.byId[r.session.id]) n++; st.byId[r.session.id] = r; });
      QS.ui.toast(n + ' new result' + (n === 1 ? '' : 's') + ' from ' + source, n ? 'good' : undefined);
      paint();
    }
    function readFiles(files) {
      var arr = Array.prototype.slice.call(files || []);
      Promise.all(arr.map(function (f) {
        return f.text().then(function (t) { try { return extractResults(JSON.parse(t)); } catch (e) { QS.ui.toast(f.name + ' is not valid JSON', 'bad'); return []; } });
      })).then(function (lists) { add([].concat.apply([], lists), arr.length + ' file' + (arr.length === 1 ? '' : 's')); });
    }
    fileIn.addEventListener('change', function () { readFiles(fileIn.files); fileIn.value = ''; });
    var drop = h('div.qs-drop.qs-reveal', { tabindex: '0', role: 'button', 'aria-label': 'Import result files', onclick: function () { fileIn.click(); },
      onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileIn.click(); } } },
      U.svg(QS.icons.upload), h('strong', 'Drop result files here'), h('span', 'or click to choose: the .json files exported from each person\'s results page'), fileIn);
    ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('is-over'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('is-over'); }); });
    drop.addEventListener('drop', function (e) { readFiles(e.dataTransfer.files); });

    var code = h('input.qs-input', { type: 'password', placeholder: 'Admin code', autocomplete: 'off' });
    var archiveSlot = h('div.qs-archive-slot');
    var showArchive = function () {
      U.clear(archiveSlot).appendChild(ctx.btn('Download full archive (.tar.gz)', { kind: 'ghost', icon: 'download', onClick: function () {
        ctx.transport.downloadArchive().then(function () { QS.ui.toast('Preparing the archive: sessions, results, interviews, PDFs, CSV exports', 'good', 4000); },
          function (e) { QS.ui.toast(e.message, 'bad'); });
      } }));
    };
    var serverBox = ctx.transport.persistent ? h('div.qs-card.qs-server-load.qs-reveal',
      h('div', h('strong', 'Load from server'), h('span.qs-muted', 'Results saved by the Shiny app (requires the admin code set in QUANTSKILL_ADMIN_CODE).')),
      code, ctx.btn('Load', { kind: 'primary', icon: 'download', onClick: function () {
        ctx.transport.team(code.value).then(function (d) {
          add(extractResults(d.results || []), 'the server');
          S.teamAdmin = true; showArchive();
        }).catch(function (e) { QS.ui.toast(e.message, 'bad', 5000); });
      } }), archiveSlot) : null;
    if (S.teamAdmin && serverBox) showArchive();

    function rows() {
      var all = Object.keys(st.byId).map(function (k) { return toRow(st.byId[k]); });
      if (st.filterTeam) all = all.filter(function (r) { return r.team === st.filterTeam; });
      if (st.latestOnly) {
        var m = {}; all.forEach(function (r) { var k = personKey(r); if (!m[k] || m[k].date < r.date) m[k] = r; });
        all = Object.keys(m).map(function (k) { return m[k]; });
      }
      return all.sort(function (a, b) { return a.name.localeCompare(b.name); });
    }

    function paint() {
      var R = rows(); ctx.S.teamRows = R;
      U.clear(body);
      var teams = {}; Object.keys(st.byId).forEach(function (k) { var t = (st.byId[k].session.user || {}).team; if (t) teams[t] = 1; });
      body.appendChild(h('div.qs-team-toolbar',
        h('label.qs-inline-check', h('input', { type: 'checkbox', checked: st.latestOnly || null, onchange: function (e) { st.latestOnly = e.target.checked; paint(); } }), ' Latest result per person'),
        Object.keys(teams).length ? h('select.qs-input.is-sm', { onchange: function (e) { st.filterTeam = e.target.value; paint(); } },
          h('option', { value: '' }, 'All teams'), Object.keys(teams).sort().map(function (t) { return h('option', { value: t, selected: st.filterTeam === t || null }, t); })) : null,
        h('span.qs-muted', Object.keys(st.byId).length + ' result file(s) loaded'),
        h('div.qs-spacer'),
        ctx.btn('CSV', { kind: 'ghost', size: 'sm', icon: 'download', disabled: !R.length, onClick: function () { exportCsv(R); } }),
        ctx.btn('Team PDF', { kind: 'primary', size: 'sm', icon: 'download', disabled: !R.length, onClick: function () {
          QS.reports.team(R, bank, { title: st.filterTeam }).then(function (b) { U.download('QuantSkill_team_' + new Date().toISOString().slice(0, 10) + '.pdf', b); QS.ui.toast('Team PDF downloaded', 'good'); });
        } }),
        ctx.btn('Clear', { kind: 'ghost', size: 'sm', icon: 'trash', disabled: !Object.keys(st.byId).length, onClick: function () { st.byId = {}; paint(); } })));
      if (!R.length) {
        body.appendChild(h('div.qs-empty-state', U.svg(QS.icons.users), h('h3', 'No results loaded yet'),
          h('p', 'Ask each person to export their results (the "Export results" button on the results page), then drop all the files above. ' + (ctx.transport.secure ? 'Or load everything saved on the server.' : ''))));
        return;
      }
      // KPIs
      var gaps = [], meas = [], over = 0, cells = 0;
      R.forEach(function (r) { Object.keys(r.cats).forEach(function (k) { var v = r.cats[k]; meas.push(v.score); if (v.gap !== null && v.gap !== undefined) { gaps.push(v.gap); cells++; if (v.gap >= 1) over++; } }); });
      var gm = gaps.length ? E.mean(gaps) : null;
      var psv = R.filter(function (r) { return r.ps !== null && r.ps !== undefined; }).map(function (r) { return r.ps; });
      body.appendChild(h('div.qs-kpis',
        kpi(R.length, 'people'),
        kpi(meas.length ? E.mean(meas).toFixed(1) : '–', 'avg measured score (0–10)'),
        kpi(gm === null ? '–' : (gm > 0 ? '+' : '') + gm.toFixed(1), 'avg self − measured (points)', gm !== null && gm >= 0.8 ? 'is-bad' : 'is-good'),
        kpi(cells ? Math.round(100 * over / cells) + '%' : '–', 'of self-ratings overrated by 1+ point'),
        kpi(psv.length ? E.mean(psv).toFixed(1) : '–', 'avg problem solving (0–10)')));
      body.appendChild(h('div.qs-two',
        h('div.qs-card', h('div.qs-eyebrow', 'Reality check'), h('h3.qs-h3', 'Self-rating vs measured'), scatter(R), h('p.qs-muted.is-small', 'Each dot is one person in one area. Dots below the diagonal are overrated: people scored lower than they rated themselves.')),
        h('div.qs-card', h('div.qs-eyebrow', 'By area'), h('h3.qs-h3', 'Team averages'), catAverages(R))));
      body.appendChild(h('div.qs-card.qs-heat-card', h('div.qs-eyebrow', 'Heatmap'), h('h3.qs-h3', 'Measured score (0–10) by person and area'), heatmap(R)));
    }
    function kpi(v, label, cls) { return h('div.qs-kpi' + (cls ? '.' + cls : ''), h('strong', String(v)), h('span', label)); }

    function scatter(R) {
      var W = 420, H = 360, pad = 42, fx = QS.fx, sv = fx.svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'qs-scatter', role: 'img', 'aria-label': 'Scatter of self-rating versus measured level' });
      var X = function (v) { return pad + v / 10 * (W - pad - 16); }, Y = function (v) { return H - pad - v / 10 * (H - pad - 16); };
      sv.appendChild(fx.svgEl('polygon', { points: [X(0), Y(0), X(10), Y(0), X(10), Y(10)].join(' ').replace(/(\S+) (\S+)/g, '$1,$2'), class: 'qs-scatter-over' }));
      sv.appendChild(fx.svgEl('polygon', { points: [X(0), Y(0), X(0), Y(10), X(10), Y(10)].join(' ').replace(/(\S+) (\S+)/g, '$1,$2'), class: 'qs-scatter-under' }));
      for (var t = 0; t <= 10; t += 2) {
        sv.appendChild(fx.svgEl('line', { x1: X(t), y1: Y(0), x2: X(t), y2: Y(10), class: 'qs-scatter-grid' }));
        sv.appendChild(fx.svgEl('line', { x1: X(0), y1: Y(t), x2: X(10), y2: Y(t), class: 'qs-scatter-grid' }));
        var tx = fx.svgEl('text', { x: X(t), y: H - pad + 16, class: 'qs-scatter-tick', 'text-anchor': 'middle' }); tx.textContent = t; sv.appendChild(tx);
        var ty = fx.svgEl('text', { x: pad - 10, y: Y(t) + 4, class: 'qs-scatter-tick', 'text-anchor': 'end' }); ty.textContent = t; sv.appendChild(ty);
      }
      sv.appendChild(fx.svgEl('line', { x1: X(0), y1: Y(0), x2: X(10), y2: Y(10), class: 'qs-scatter-diag' }));
      var lx = fx.svgEl('text', { x: (X(0) + X(10)) / 2, y: H - 6, class: 'qs-scatter-axis', 'text-anchor': 'middle' }); lx.textContent = 'Self-rating (0–10)'; sv.appendChild(lx);
      var ly = fx.svgEl('text', { x: 12, y: (Y(0) + Y(10)) / 2, class: 'qs-scatter-axis', 'text-anchor': 'middle', transform: 'rotate(-90 12 ' + (Y(0) + Y(10)) / 2 + ')' }); ly.textContent = 'Measured (0–10)'; sv.appendChild(ly);
      var lo = fx.svgEl('text', { x: X(10) - 6, y: Y(0) - 8, class: 'qs-scatter-zone', 'text-anchor': 'end' }); lo.textContent = 'overrated'; sv.appendChild(lo);
      var lu = fx.svgEl('text', { x: X(0) + 6, y: Y(10) + 16, class: 'qs-scatter-zone' }); lu.textContent = 'underrated'; sv.appendChild(lu);
      R.forEach(function (r, ri) {
        Object.keys(r.cats).forEach(function (cid, ci) {
          var v = r.cats[cid]; if (v.self === null || v.self === undefined) return;
          var jx = ((ri * 7 + ci * 3) % 9 - 4) * 1.6, jy = ((ri * 5 + ci * 7) % 9 - 4) * 1.6;
          var c = fx.svgEl('circle', { cx: X(v.self) + jx, cy: Y(U.clamp(v.score, 0, 10)) + jy, r: 5.5, fill: bank.cat[cid] ? bank.cat[cid].color : '#888', class: 'qs-scatter-dot', style: 'animation-delay:' + (ri * 40 + ci * 20) + 'ms' });
          var tt = fx.svgEl('title'); tt.textContent = r.name + ' · ' + (bank.cat[cid] ? bank.cat[cid].label : cid) + ': self ' + v.self + ', measured ' + v.score.toFixed(1);
          c.appendChild(tt); sv.appendChild(c);
        });
      });
      return h('div.qs-scatter-wrap', sv, h('div.qs-legend.is-cats', cats.map(function (c) { return h('span', { style: { '--c': c.color } }, c.short); })));
    }
    function catAverages(R) {
      return h('div.qs-avg-list', cats.map(function (c) {
        var vals = R.filter(function (r) { return r.cats[c.id]; }).map(function (r) { return r.cats[c.id]; });
        if (!vals.length) return null;
        var m = E.mean(vals.map(function (v) { return v.score; })), sv = vals.filter(function (v) { return v.self !== null && v.self !== undefined; }), s = sv.length ? E.mean(sv.map(function (v) { return v.self; })) : null;
        return h('div.qs-avg', { style: ctx.catStyle(c) },
          h('div.qs-avg-head', ctx.catIcon(c.id), h('strong', c.label), h('span.qs-muted', 'n=' + vals.length), ctx.gapChip(s === null ? null : s - m)),
          h('div.qs-avg-track',
            h('i.qs-avg-meas', { style: { width: (m * 10) + '%' } }),
            s !== null ? h('b.qs-avg-self', { style: { left: (s * 10) + '%' }, title: 'Average self-rating ' + s.toFixed(1) }) : null),
          h('div.qs-avg-nums', h('span', 'measured ' + m.toFixed(1)), h('span', 'self ' + (s === null ? '–' : s.toFixed(1)))));
      }));
    }
    function heatmap(R) {
      return h('div.qs-heat-scroll', h('table.qs-heat',
        h('thead', h('tr', h('th', 'Person'), cats.map(function (c) { return h('th', { style: { color: c.color } }, c.short); }), h('th', 'Problem solving'), h('th', 'XP'), h('th', 'Calibration'))),
        h('tbody', R.map(function (r) {
          return h('tr',
            h('th', h('strong', r.name), h('small', [r.team, U.fmtDate(r.date)].filter(Boolean).join(' · ')), r.verified ? h('span.qs-chip.is-mini.is-good', 'server') : null),
            cats.map(function (c) {
              var v = r.cats[c.id];
              if (!v) return h('td.is-na', '–');
              var a = 0.12 + 0.7 * v.score / 10;
              var rgb = U.hexToRgb(c.color).join(',');
              return h('td', { style: { background: 'rgba(' + rgb + ',' + a.toFixed(2) + ')' }, title: c.label + ': measured ' + v.score.toFixed(1) + ' (' + v.levelName + ')' + (v.self !== null && v.self !== undefined ? ', self ' + v.self : '') },
                h('strong', v.score.toFixed(1)),
                v.gap !== null && v.gap !== undefined ? h('small.' + (v.gap >= 1 ? 'is-over' : v.gap <= -1 ? 'is-under' : 'is-ok'), (v.gap > 0 ? '+' : '') + v.gap.toFixed(1)) : null);
            }),
            h('td', r.ps === null || r.ps === undefined ? '–' : h('strong', r.ps.toFixed(1))),
            h('td', (r.xp || 0).toLocaleString()), h('td', r.calibration || '–'));
        }))));
    }
    function exportCsv(R) {
      var head = ['name', 'email', 'team', 'date', 'xp', 'calibration', 'problem_solving'];
      cats.forEach(function (c) { head.push(c.id + '_self', c.id + '_score', c.id + '_level', c.id + '_gap'); });
      var q = function (v) { v = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
      var lines = [head.join(',')].concat(R.map(function (r) {
        var row = [r.name, r.email, r.team, new Date(r.date).toISOString(), r.xp, r.calibration, r.ps];
        cats.forEach(function (c) { var v = r.cats[c.id] || {}; row.push(v.self, v.score, v.levelName, v.gap); });
        return row.map(q).join(',');
      }));
      U.download('quantskill_team_' + new Date().toISOString().slice(0, 10) + '.csv', lines.join('\n'), 'text/csv');
    }

    var local = U.store.get('history', []);
    var el = h('div.qs-page.qs-teampage',
      h('header.qs-page-head',
        h('div.qs-eyebrow.qs-reveal', 'Team dashboard'),
        h('h1.qs-h1.qs-reveal', 'See the whole team, honestly.'),
        h('p.qs-lede.qs-reveal', 'Combine everyone\'s results to find real strengths, hidden gaps and where self-perception drifts from evidence. Files never leave your browser.')),
      h('div.qs-team-sources', drop, serverBox,
        local.length ? h('button.qs-card.qs-local-load.qs-reveal', { type: 'button', onclick: function () { add(extractResults(local), 'this device'); } },
          U.svg(QS.icons.doc), h('div', h('strong', 'Add results from this device'), h('span.qs-muted', local.length + ' stored result(s)'))) : null),
      body);
    paint();
    return { el: el };
  };
})();
