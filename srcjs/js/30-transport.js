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
      answer: item.answer, scores: item.scores, steps: g.steps || null, explanation: item.explanation });
  };
  LocalTransport.prototype.finish = function () { return Promise.resolve({ stored: 'browser' }); };
  LocalTransport.prototype.team = function () { return Promise.reject(new Error('Server results are only available in the Shiny app. Import result files instead.')); };
  LocalTransport.prototype.archive = function () { return Promise.resolve(null); };
  LocalTransport.prototype.persistent = false;
  LocalTransport.prototype.startSession = function () { return Promise.resolve(null); };
  LocalTransport.prototype.attach = function () { return Promise.resolve(null); };
  LocalTransport.prototype.checkpoint = function () { return Promise.resolve({ saved: 'device' }); };
  LocalTransport.prototype.resume = function () { return Promise.reject(new Error('Resume codes need the Shiny app.')); };
  LocalTransport.prototype.ivSave = function () { return Promise.resolve(null); };
  LocalTransport.prototype.downloadArchive = function () { return Promise.reject(new Error('Only available in the Shiny app.')); };
  LocalTransport.prototype.on = function () { return function () { }; };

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
      // connection state (Shiny may fire both jQuery and native events: act on changes only)
      var online = function () { if (self.online === false) { self.online = true; self._emit('online'); } else self.online = true; };
      document.addEventListener('shiny:connected', online);
      if (window.jQuery) window.jQuery(document).on('shiny:connected', online);
      var offline = function () {
        if (self.online === false) return;
        self.online = false;
        Object.keys(self.pending).forEach(function (rid) {
          var p = self.pending[rid]; clearTimeout(p.timer); delete self.pending[rid];
          p.reject(new Error('The connection to the server was lost.'));
        });
        self._emit('offline');
      };
      document.addEventListener('shiny:disconnected', offline);
      if (window.jQuery) window.jQuery(document).on('shiny:disconnected', offline);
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
  ShinyTransport.prototype.persistent = true;
  ShinyTransport.prototype.on = function (ev, fn) {
    var ls = (this._ls = this._ls || {});
    ls[ev] = (ls[ev] || []).concat(fn);
    return function () { ls[ev] = (ls[ev] || []).filter(function (f) { return f !== fn; }); };
  };
  ShinyTransport.prototype._emit = function (ev) { ((this._ls || {})[ev] || []).forEach(function (fn) { try { fn(); } catch (e) { /* ignore */ } }); };
  ShinyTransport.prototype.ready = function () { return this._ready; };
  function sessionPayload(session) {
    return { sessionId: session.id, resumeCode: session.resumeCode, user: session.user, cats: session.cats, length: session.length,
      selfRatings: session.selfRatings, snapshotJson: JSON.stringify(session) };
  }
  /** Register a new assessment on the server (returns the authoritative resume code). */
  ShinyTransport.prototype.startSession = function (session) { return this.request('start', sessionPayload(session)); };
  /** Re-attach after a reload / reconnection: the server restores what it already graded. */
  ShinyTransport.prototype.attach = function (session) { return this.request('attach', sessionPayload(session)); };
  /** Save the browser's copy of the session on the server (used to resume on another device). */
  ShinyTransport.prototype.checkpoint = function (session) {
    return this.request('checkpoint', { sessionId: session.id, answered: session.responses.length, snapshotJson: JSON.stringify(session) });
  };
  ShinyTransport.prototype.resume = function (code) { return this.request('resume', { code: code }); };
  ShinyTransport.prototype.ivSave = function (iv, summary, final) {
    return this.request('iv_save', { final: !!final, interviewJson: JSON.stringify({ schema: 'quantskill/interview@1', interview: iv, summary: summary }) });
  };
  /** Admin only (after a successful team() call): download the results archive. */
  ShinyTransport.prototype.downloadArchive = function () {
    var a = document.getElementById('qs_archive');
    if (!a || !a.getAttribute('href')) return Promise.reject(new Error('The archive download is not ready yet.'));
    a.click();
    return Promise.resolve(true);
  };
  ShinyTransport.prototype.grade = function (item, response, ctx) {
    return this.request('grade', { itemId: item.id, response: response, sessionId: ctx && ctx.sessionId,
      confidence: ctx && ctx.confidence, timeMs: ctx && ctx.timeMs }).then(function (d) {
      var toArr = function (x) { return x === null || x === undefined ? null : [].concat(x); };
      return { score: +d.score, correct: !!d.correct, partial: !!d.partial, answer: toArr(d.answer),
        scores: toArr(d.scores), steps: toArr(d.steps), explanation: d.explanation || '' };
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
