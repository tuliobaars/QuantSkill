/* ==========================================================================
   30-transport.js: where the bank comes from and who grades answers.
     LocalTransport  standalone HTML / Quarto: bank embedded, graded in browser
     ShinyTransport  Shiny: bank sent by server WITHOUT answer keys; every
                     answer is graded (and recorded) server-side.
   Protocol (Shiny), all payloads are JSON strings:
     client -> server  input$qs_msg   {rid, kind, ...}
     server -> client  'qs-msg'       {rid, ok, data | error}   ('init' has no rid)
   ========================================================================== */
QS.transport = (function () {
  'use strict';

  function LocalTransport(mode) {
    this.mode = mode; // 'html' | 'quarto'
    this.label = mode === 'quarto' ? 'Quarto' : 'Standalone HTML';
    this.secure = false;
  }
  LocalTransport.prototype.ready = function () {
    var b = QS.Bank.fromPage();
    return b ? Promise.resolve(b) : Promise.reject(new Error('No question bank embedded in this page.'));
  };
  LocalTransport.prototype.grade = function (item, response) {
    var g = QS.engine.grade(item, response);
    return Promise.resolve({ score: g.score, correct: g.correct, partial: g.partial,
      answer: item.answer, scores: item.scores, explanation: item.explanation });
  };
  LocalTransport.prototype.finish = function () { return Promise.resolve({ stored: 'browser' }); };
  LocalTransport.prototype.team = function () { return Promise.reject(new Error('Server results are only available in the Shiny app. Import result files instead.')); };
  LocalTransport.prototype.archive = function () { return Promise.resolve(null); };
  LocalTransport.prototype.startSession = function () { return Promise.resolve(null); };

  function ShinyTransport() {
    var self = this;
    this.mode = 'shiny';
    this.label = 'Shiny';
    this.secure = true;
    this.pending = {};
    this.seq = 0;
    this._ready = new Promise(function (res, rej) { self._res = res; self._rej = rej; });
    var attach = function () {
      window.Shiny.addCustomMessageHandler('qs-msg', function (raw) { self._onMessage(raw); });
      var hello = function () { self._send({ kind: 'hello', client: QS.version }); };
      if (window.Shiny.shinyapp && window.Shiny.shinyapp.isConnected && window.Shiny.shinyapp.isConnected()) hello();
      else document.addEventListener('shiny:connected', hello, { once: true });
      if (window.jQuery) window.jQuery(document).one('shiny:connected', function () { if (!self._helloSent) hello(); });
      document.addEventListener('shiny:disconnected', function () {
        QS.ui && QS.ui.toast('Connection to the server was lost. Reload the page to continue; your progress is saved.', 'bad', 10000);
      });
    };
    if (window.Shiny && window.Shiny.addCustomMessageHandler) attach();
    else {
      var tries = 0, iv = setInterval(function () {
        if (window.Shiny && window.Shiny.addCustomMessageHandler) { clearInterval(iv); attach(); }
        else if (++tries > 200) { clearInterval(iv); self._rej(new Error('Shiny did not load.')); }
      }, 25);
    }
    setTimeout(function () { self._rej(new Error('The server did not send the question bank (timeout).')); }, 30000);
  }
  /** Messages go out one per macrotask, so Shiny never coalesces two values of input$qs_msg. */
  ShinyTransport.prototype._send = function (obj) {
    var self = this;
    if (obj.kind === 'hello') this._helloSent = true;
    (this._queue = this._queue || []).push(JSON.stringify(obj));
    if (this._pumping) return;
    this._pumping = true;
    (function pump() {
      var m = self._queue.shift();
      if (m === undefined) { self._pumping = false; return; }
      window.Shiny.setInputValue('qs_msg', m, { priority: 'event' });
      setTimeout(pump, 0);
    })();
  };
  ShinyTransport.prototype._onMessage = function (raw) {
    var msg = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (msg && typeof msg.json === 'string') msg = JSON.parse(msg.json);
    if (msg.kind === 'init') {
      if (!msg.ok) return this._rej(new Error(msg.error || 'Server failed to load the bank'));
      this.user = msg.data.user || null;
      this.features = msg.data.features || {};
      return this._res(new QS.Bank(msg.data.bank));
    }
    var p = this.pending[msg.rid];
    if (!p) return;
    clearTimeout(p.timer);
    delete this.pending[msg.rid];
    if (msg.ok) p.resolve(msg.data); else p.reject(new Error(msg.error || 'Server error'));
  };
  ShinyTransport.prototype.request = function (kind, payload, timeoutMs) {
    var self = this, rid = 'r' + (++this.seq) + '-' + Date.now().toString(36);
    return new Promise(function (resolve, reject) {
      self.pending[rid] = {
        resolve: resolve, reject: reject,
        timer: setTimeout(function () { delete self.pending[rid]; reject(new Error('The server did not answer in time.')); }, timeoutMs || 20000)
      };
      var o = { rid: rid, kind: kind }; Object.keys(payload || {}).forEach(function (k) { o[k] = payload[k]; });
      self._send(o);
    });
  };
  ShinyTransport.prototype.ready = function () { return this._ready; };
  ShinyTransport.prototype.startSession = function (session) {
    return this.request('start', { sessionId: session.id, user: session.user, cats: session.cats, length: session.length, selfRatings: session.selfRatings });
  };
  ShinyTransport.prototype.grade = function (item, response, ctx) {
    return this.request('grade', { itemId: item.id, response: response, sessionId: ctx && ctx.sessionId,
      confidence: ctx && ctx.confidence, timeMs: ctx && ctx.timeMs }).then(function (d) {
      var toArr = function (x) { return x === null || x === undefined ? null : [].concat(x); };
      return { score: +d.score, correct: !!d.correct, partial: !!d.partial, answer: toArr(d.answer),
        scores: toArr(d.scores), explanation: d.explanation || '' };
    });
  };
  ShinyTransport.prototype.finish = function (result) { return this.request('finish', { resultJson: JSON.stringify(result) }, 30000); };
  ShinyTransport.prototype.team = function (code) { return this.request('team', { code: code || '' }, 30000); };
  ShinyTransport.prototype.archive = function (name, b64) { return this.request('archive', { name: name, b64: b64 }, 60000); };

  function detectMode(root) {
    var m = root && root.getAttribute('data-mode');
    if (m) return m;
    if (window.Shiny || document.querySelector('script[src*="shiny"]')) return 'shiny';
    return 'html';
  }
  function create(root) {
    var mode = detectMode(root);
    return mode === 'shiny' ? new ShinyTransport() : new LocalTransport(mode);
  }
  return { create: create, LocalTransport: LocalTransport, ShinyTransport: ShinyTransport, detectMode: detectMode };
})();
