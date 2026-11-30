/* ==========================================================================
   60-app.js: application shell: router, navigation, theme, shared helpers
   ========================================================================== */
QS.views = {};
QS.app = (function () {
  'use strict';
  var U = QS.util, h = U.h, E = QS.engine;

  var S = {
    root: null, bank: null, transport: null, mode: 'html', view: null, route: '',
    session: null, iv: null, lastResult: null, teamRows: null
  };

  var ROUTES = [
    ['', 'landing'], ['assess', 'setup'], ['calibrate', 'calibrate'], ['quiz', 'quiz'], ['results', 'results'],
    ['interview', 'ivSetup'], ['interview/run', 'ivRun'], ['interview/results', 'ivResults'],
    ['team', 'team'], ['method', 'method']
  ];
  var NAV = [['', 'Overview'], ['assess', 'Assess'], ['interview', 'Interview'], ['team', 'Team'], ['method', 'Method']];

  // ------------------------------------------------------------- helpers
  function catIcon(id, cls) { return U.svg(QS.icons['cat_' + id] || QS.icons.sparkle, cls); }
  function catStyle(c) {
    var c2 = c.color2 || c.color;
    return { '--cat': c.color, '--cat2': c2, '--cat-soft': U.mix(c.color, '#ffffff', 0.86), '--cat-ink': U.inkFor(c.color),
      '--cat-fill': U.fillFor(c.color), '--cat2-fill': U.fillFor(c2) };
  }
  function btn(label, opts) {
    opts = opts || {};
    var b = h('button.qs-btn' + (opts.kind ? '.is-' + opts.kind : '') + (opts.size ? '.is-' + opts.size : ''),
      { type: 'button', onclick: opts.onClick, disabled: opts.disabled || null, title: opts.title || null, 'aria-label': opts.aria || null, id: opts.id || null },
      opts.icon && !opts.iconRight ? U.svg(QS.icons[opts.icon]) : null, label ? h('span', label) : null, opts.icon && opts.iconRight ? U.svg(QS.icons[opts.icon]) : null,
      opts.kbd ? h('kbd', opts.kbd) : null);
    if (opts.magnetic) QS.fx.magnetic(b);
    return b;
  }
  /** Level (band) name of a 0-10 score. */
  function levelName(score) { return E.band(U.clamp(+score || 0, 0, 10)).name; }
  /** "7.4" (one decimal) for a 0-10 score, or a dash. */
  function fmtScore(v) { return v === null || v === undefined || isNaN(v) ? '–' : (+v).toFixed(1); }
  /** Self-rating minus measured score, in points on the 0-10 scale (one level = 2 points). */
  function gapChip(gap) {
    if (gap === null || gap === undefined) return h('span.qs-chip', 'no self-rating');
    gap = Math.round(gap * 10) / 10;
    if (gap >= 1) return h('span.qs-chip.is-bad', U.svg(QS.icons.up), '+' + gap.toFixed(1) + ' overrated');
    if (gap <= -1) return h('span.qs-chip.is-info', U.svg(QS.icons.down), gap.toFixed(1) + ' underrated');
    return h('span.qs-chip.is-good', U.svg(QS.icons.check), 'accurate');
  }
  function section(cls, kids) { return h('section.qs-section' + (cls ? '.' + cls : ''), kids); }

  // -------------------------------------------------------------- routing
  function parse() {
    var hsh = (location.hash || '').replace(/^#\/?/, '').split('?')[0];
    for (var i = ROUTES.length - 1; i >= 0; i--) if (ROUTES[i][0] === hsh) return ROUTES[i];
    return ROUTES[0];
  }
  function go(path) {
    var target = '#/' + path;
    if (location.hash === target || (!location.hash && path === '')) render(); else location.hash = target;
  }
  function render() {
    var r = parse(), viewFn = QS.views[r[1]];
    if (!viewFn) return;
    S.route = r[0];
    var main = U.$('.qs-main', S.root);
    var swap = function () {
      if (S.view && S.view.destroy) try { S.view.destroy(); } catch (e) { /* ignore */ }
      U.clear(main);
      var ctx = { S: S, go: go, bank: S.bank, transport: S.transport, h: h, U: U, E: E, btn: btn, catIcon: catIcon, catStyle: catStyle, levelName: levelName, fmtScore: fmtScore, gapChip: gapChip, section: section, rerender: render };
      var v = viewFn(ctx) || {};
      S.view = v;
      main.appendChild(v.el || h('div'));
      S.root.classList.toggle('is-focus', !!v.focus);
      S.root.setAttribute('data-route', r[1]);
      U.$$('.qs-nav-link', S.root).forEach(function (a) { a.classList.toggle('is-active', a.getAttribute('data-path') === r[0] || (r[0].indexOf(a.getAttribute('data-path') + '/') === 0 && a.getAttribute('data-path'))); });
      if (!v.keepScroll) window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      if (v.mount) v.mount();
      QS.fx.reveal(main);
      var h1 = U.$('h1, h2', main); if (h1 && !v.focus) document.title = 'QuantSkill · ' + (NAV.filter(function (n) { return n[0] === r[0].split('/')[0]; })[0] || ['', 'Skills, measured'])[1];
    };
    var done = false;
    var safeSwap = function () {
      if (done) return; done = true;
      try { swap(); } catch (err) {
        console.error('QuantSkill view error (' + r[1] + '):', err);
        U.clear(main).appendChild(h('div.qs-page.qs-empty', h('h1.qs-h1', 'Something went wrong'), h('p.qs-lede', err.message),
          btn('Back to start', { kind: 'primary', onClick: function () { go(''); } })));
      }
    };
    if (document.startViewTransition && !U.reducedMotion() && S.view && !S.vt && !document.hidden) {
      try {
        var vt = S.vt = document.startViewTransition(safeSwap);
        var clear = function () { if (S.vt === vt) S.vt = null; };
        vt.finished.then(clear, clear);
        if (vt.ready) vt.ready.catch(function () { /* skipped */ });
        setTimeout(safeSwap, 400); // watchdog: never leave the old view in place
      } catch (e) { S.vt = null; safeSwap(); }
    } else { safeSwap(); main.classList.remove('qs-enter'); void main.offsetWidth; main.classList.add('qs-enter'); }
  }

  // ----------------------------------------------------------------- theme
  function applyTheme(t) {
    var dark = t === 'auto' ? !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) : t === 'dark';
    S.root.setAttribute('data-theme', dark ? 'dark' : 'light');
    document.documentElement.classList.toggle('qs-dark', dark);
  }
  function toggleTheme() {
    var cur = S.root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    U.store.set('theme', cur); applyTheme(cur); paintNavIcons();
  }
  function paintNavIcons() {
    var tb = U.$('.qs-theme-btn', S.root), sb = U.$('.qs-sound-btn', S.root);
    if (tb) { U.clear(tb).appendChild(U.svg(S.root.getAttribute('data-theme') === 'dark' ? QS.icons.sun : QS.icons.moon)); tb.setAttribute('aria-label', 'Toggle dark mode'); }
    if (sb) { U.clear(sb).appendChild(U.svg(QS.fx.sound.enabled() ? QS.icons.sound : QS.icons.mute)); sb.setAttribute('aria-label', QS.fx.sound.enabled() ? 'Mute sounds' : 'Enable sounds'); }
  }

  // ----------------------------------------------------------------- shell
  function shell() {
    var nav = h('header.qs-nav',
      h('div.qs-nav-inner',
        h('a.qs-brand', { href: '#/', 'aria-label': 'QuantSkill home' }, h('span.qs-brand-logo', { html: QS.icons.logo }), h('span', 'QuantSkill')),
        h('nav.qs-nav-links', { 'aria-label': 'Main' }, NAV.map(function (n) {
          return h('a.qs-nav-link', { href: '#/' + n[0], 'data-path': n[0] }, n[1]);
        })),
        h('div.qs-nav-actions',
          h('span.qs-mode-chip', { title: 'Running mode' }, h('i'), S.transport.label),
          h('button.qs-icon-btn.qs-menu-btn', { type: 'button', 'aria-label': 'Menu', 'aria-expanded': 'false', onclick: function (e) {
            var open = !S.root.classList.contains('is-menu'); S.root.classList.toggle('is-menu', open); e.currentTarget.setAttribute('aria-expanded', String(open));
          } }, U.svg(QS.icons.grip)),
          h('button.qs-icon-btn.qs-sound-btn', { type: 'button', onclick: function () { QS.fx.sound.toggle(); paintNavIcons(); } }),
          h('button.qs-icon-btn.qs-theme-btn', { type: 'button', onclick: toggleTheme }))));
    var sheet = h('nav.qs-menu-sheet', { 'aria-label': 'Mobile' }, NAV.map(function (n) {
      return h('a.qs-nav-link', { href: '#/' + n[0], 'data-path': n[0], onclick: function () { S.root.classList.remove('is-menu'); } }, n[1]);
    }));
    nav.appendChild(sheet);
    var bg = h('div.qs-bg', { 'aria-hidden': 'true' }, h('div.qs-blob.b1'), h('div.qs-blob.b2'), h('div.qs-blob.b3'), h('div.qs-grain'));
    var main = h('main.qs-main', { id: 'qs-main', tabindex: '-1' });
    var foot = h('footer.qs-footer',
      h('div.qs-footer-inner',
        h('div', h('strong', 'QuantSkill'), ' · skills, measured. · v' + QS.version),
        h('div', 'Question bank ' + S.bank.version + ' · ' + S.bank.items.length + ' items · running as ' + S.transport.label)));
    U.clear(S.root);
    S.root.classList.add('qs');
    S.root.appendChild(bg); S.root.appendChild(nav); S.root.appendChild(main); S.root.appendChild(foot);
    paintNavIcons();
    // connection banner (Shiny): answers are on the server, so a drop never loses work
    var banner = h('div.qs-offline', { role: 'alert' },
      h('span.qs-offline-dot'),
      h('div', h('strong', 'Connection lost'), h('span', 'Every answer you locked in is saved on the server and in this browser. Reconnecting…')),
      btn('Reload', { kind: 'white', size: 'sm', icon: 'redo', onClick: function () { window.location.reload(); } }));
    S.root.appendChild(banner);
    S.transport.on('offline', function () { banner.classList.add('is-on'); });
    S.transport.on('online', function () { banner.classList.remove('is-on'); QS.ui.toast('Reconnected', 'good'); });
    var onScroll = function () { S.root.classList.toggle('is-scrolled', window.scrollY > 8); };
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  }

  function boot(root) {
    S.root = root;
    S.transport = QS.transport.create(root);
    S.mode = S.transport.mode;
    document.documentElement.classList.add('qs-host', 'qs-host-' + S.mode);
    applyTheme(U.store.get('theme', 'auto'));
    if (window.matchMedia) window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () { applyTheme(U.store.get('theme', 'auto')); paintNavIcons(); });
    root.classList.add('qs', 'is-loading');
    root.innerHTML = '<div class="qs-boot"><div class="qs-boot-logo">' + QS.icons.logo + '</div><div class="qs-boot-text">Loading question bank…</div></div>';
    return S.transport.ready().then(function (bank) {
      S.bank = bank;
      root.classList.remove('is-loading');
      shell();
      window.addEventListener('hashchange', render);
      render();
      return S;
    }).catch(function (err) {
      console.error(err);
      root.classList.remove('is-loading');
      root.innerHTML = '<div class="qs-boot is-error"><div class="qs-boot-logo">' + QS.icons.logo + '</div><h2>QuantSkill could not start</h2><p>' + U.esc(err.message) + '</p></div>';
    });
  }

  return { boot: boot, go: go, render: render, state: S, btn: btn, catIcon: catIcon, catStyle: catStyle, levelName: levelName, fmtScore: fmtScore, gapChip: gapChip };
})();
