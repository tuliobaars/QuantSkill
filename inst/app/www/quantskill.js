/*! QuantSkill | skills, measured | built 2026-12-08 */
(function () {
/* ---- 00-core.js ---- */
/* ==========================================================================
   00-core.js: namespace, DOM helpers, text formatting, RNG, storage
   ========================================================================== */
var QS = (window.QuantSkill = window.QuantSkill || {});
QS.version = '2.3.0';

QS.util = (function () {
  'use strict';

  /** Hyperscript: h('div.cls#id', {attrs}, children...) */
  function h(sel, attrs) {
    var m = sel.match(/^([a-z0-9-]+)?((?:[.#][\w-]+)*)$/i) || [];
    var tag = m[1] || 'div';
    var el = /^(svg|path|circle|line|polygon|polyline|g|text|rect|defs|linearGradient|radialGradient|stop|ellipse|clipPath|mask|filter|feGaussianBlur|tspan)$/.test(tag)
      ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
    (m[2] || '').replace(/([.#])([\w-]+)/g, function (_, t, v) {
      if (t === '.') el.classList.add(v); else el.id = v;
    });
    var kids = Array.prototype.slice.call(arguments, 2);
    if (attrs && (typeof attrs !== 'object' || attrs.nodeType || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') String(v).split(/\s+/).filter(Boolean).forEach(function (c) { el.classList.add(c); });
      else if (k === 'style' && typeof v === 'object') Object.keys(v).forEach(function (s) {
        if (s.indexOf('--') === 0) el.style.setProperty(s, v[s]); else el.style[s] = v[s];
      });
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'text') el.textContent = v;
      else if (k.indexOf('on') === 0 && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'dataset') Object.keys(v).forEach(function (d) { el.dataset[d] = v[d]; });
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    });
    append(el, kids);
    return el;
  }
  function append(el, kids) {
    kids.forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      if (Array.isArray(c)) return append(el, c);
      el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
    });
    return el;
  }
  function $(s, root) { return (root || document).querySelector(s); }
  function $$(s, root) { return Array.prototype.slice.call((root || document).querySelectorAll(s)); }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
  function svg(markup, cls) {
    var d = document.createElement('span');
    d.className = 'qs-ico' + (cls ? ' ' + cls : '');
    d.innerHTML = markup;
    return d;
  }

  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }

  /** Mini markdown: `code` (multi-backtick aware), **bold**, *em*, line breaks. Returns HTML. */
  function md(src) {
    var s = String(src || ''), out = '', i = 0, codes = [];
    // extract code spans first
    var re = /(`+)([\s\S]*?[^`])\1(?!`)/g, last = 0, m, tmp = '';
    while ((m = re.exec(s))) {
      tmp += s.slice(last, m.index) + '\u0000' + codes.length + '\u0000';
      codes.push(m[2].replace(/^ (.*) $/, '$1'));
      last = re.lastIndex;
    }
    tmp += s.slice(last);
    out = esc(tmp)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, '$1<em>$2</em>')
      .replace(/\n/g, '<br>');
    out = out.replace(/\u0000(\d+)\u0000/g, function (_, k) { return '<code>' + esc(codes[+k]) + '</code>'; });
    void i;
    return out;
  }
  /** Plain text version of md (for PDF): strips markers. */
  function plain(src) {
    return String(src || '').replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, function (_, __, c) { return c.replace(/^ (.*) $/, '$1'); })
      .replace(/\*\*([^*]+)\*\*/g, '$1');
  }

  /** Tiny syntax highlighter (R, bash, sql, yaml, js). Returns HTML. */
  var KW = {
    r: 'function|if|else|for|while|repeat|in|next|break|return|TRUE|FALSE|NULL|NA|NaN|Inf|library|require|NA_character_|NA_integer_|NA_real_',
    bash: 'git|cd|ls|echo|export|if|then|fi|for|do|done|sudo|cat|rm|mv|cp',
    sql: 'SELECT|FROM|WHERE|GROUP|BY|ORDER|JOIN|LEFT|INNER|ON|AS|AND|OR|NOT|NULL|INSERT|UPDATE|DELETE|LIMIT|HAVING|DISTINCT|COUNT',
    js: 'function|var|let|const|if|else|return|for|while|new|this|true|false|null|undefined',
    sas: 'data|set|merge|by|if|then|else|do|end|run|quit|proc|retain|output|keep|drop|length|format|informat|where|array|until|while|to|and|or|not|select|from|into|separated|as|on|group|order|having|distinct|create|table|title|footnote|ods|libname|filename|datalines|cards|call|let|macro|mend|put|include|options|class|var|tables|id|compute|endcomp|define|column|noprint|nodupkey',
    log: 'ERROR|WARNING|NOTE'
  };
  function highlight(code, lang) {
    lang = (lang || 'r').toLowerCase();
    var kw = new RegExp('^(?:' + (KW[lang] || KW.r) + ')\\b', lang === 'sql' || lang === 'sas' ? 'i' : '');
    var out = '', i = 0, s = String(code || '');
    var span = function (cls, t) { return '<span class="tk-' + cls + '">' + esc(t) + '</span>'; };
    while (i < s.length) {
      var rest = s.slice(i), m;
      if ((lang === 'r' || lang === 'bash' || lang === 'yaml' || lang === 'text') && (m = rest.match(/^#[^\n]*/))) { out += span('com', m[0]); i += m[0].length; continue; }
      if ((lang === 'sql' || lang === 'js') && (m = rest.match(/^(--|\/\/)[^\n]*/))) { out += span('com', m[0]); i += m[0].length; continue; }
      if ((lang === 'sas' || lang === 'js') && (m = rest.match(/^\/\*[\s\S]*?\*\//))) { out += span('com', m[0]); i += m[0].length; continue; }
      if ((m = rest.match(/^"(?:[^"\\\n]|\\.)*"|^'(?:[^'\\\n]|\\.)*'/))) { out += span('str', m[0]); i += m[0].length; continue; }
      if (lang === 'r' && (m = rest.match(/^`[^`\n]*`/))) { out += span('str', m[0]); i += m[0].length; continue; }
      if ((m = rest.match(/^\d+(?:\.\d+)?(?:e[+-]?\d+)?L?/i)) && !/[\w.]$/.test(s.slice(0, i))) { out += span('num', m[0]); i += m[0].length; continue; }
      if ((m = rest.match(/^(?:<<-|<-|->|\|>|%[^%\s]*%|::|:=|==|!=|>=|<=|&&|\|\||\\\(|~)/))) { out += span('op', m[0]); i += m[0].length; continue; }
      if ((m = rest.match(/^[A-Za-z_.][\w.]*/))) {
        var w = m[0];
        if (kw.test(w) && w.length === (w.match(kw) || [''])[0].length) out += span('kw', w);
        else if (s.charAt(i + w.length) === '(') out += span('fn', w);
        else out += esc(w);
        i += w.length; continue;
      }
      out += esc(s.charAt(i)); i++;
    }
    return out;
  }

  // ------------------------------------------------------------------ random
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) { var h1 = 2166136261; for (var i = 0; i < s.length; i++) { h1 ^= s.charCodeAt(i); h1 = Math.imul(h1, 16777619); } return h1 >>> 0; }
  function shuffle(arr, rng) {
    var a = arr.slice(); rng = rng || Math.random;
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function uid(p) { return (p || '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  // ----------------------------------------------------------------- storage
  var PFX = 'quantskill.';
  var mem = {};
  var store = {
    get: function (k, d) {
      try { var v = window.localStorage.getItem(PFX + k); return v === null ? (k in mem ? mem[k] : d) : JSON.parse(v); }
      catch (e) { return k in mem ? mem[k] : d; }
    },
    set: function (k, v) { mem[k] = v; try { window.localStorage.setItem(PFX + k, JSON.stringify(v)); } catch (e) { /* private mode / quota */ } },
    del: function (k) { delete mem[k]; try { window.localStorage.removeItem(PFX + k); } catch (e) { /* ignore */ } }
  };

  // ------------------------------------------------------------------- misc
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function pct(x) { return x === null || x === undefined ? '–' : Math.round(x * 100) + '%'; }
  function fmtDate(d) {
    d = d ? new Date(d) : new Date();
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }
  function fmtDateTime(d) {
    d = d ? new Date(d) : new Date();
    return d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  function fmtDuration(ms) {
    var s = Math.round((ms || 0) / 1000), m = Math.floor(s / 60);
    return m ? m + ' min ' + (s % 60) + ' s' : s + ' s';
  }
  function slug(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'anonymous'; }
  function download(name, data, type) {
    var blob = data instanceof Blob ? data : new Blob([data], { type: type || 'application/octet-stream' });
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; a.rel = 'noopener';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 4000);
  }
  function debounce(fn, ms) { var t; return function () { var a = arguments, s = this; clearTimeout(t); t = setTimeout(function () { fn.apply(s, a); }, ms); }; }
  function reducedMotion() { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function hexToRgb(hex) { var m = String(hex).replace('#', ''); if (m.length === 3) m = m.split('').map(function (c) { return c + c; }).join(''); var n = parseInt(m, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mix(hexA, hexB, t) {
    var a = hexToRgb(hexA), b = hexToRgb(hexB);
    return '#' + [0, 1, 2].map(function (i) { return ('0' + Math.round(lerp(a[i], b[i], t)).toString(16)).slice(-2); }).join('');
  }

  function luminance(hex) { return hexToRgb(hex).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce(function (a, v, i) { return a + v * [0.2126, 0.7152, 0.0722][i]; }, 0); }
  /** A shade of hex on which white text has good contrast. */
  function fillFor(hex) { var L = luminance(hex); return L > 0.2 ? mix(hex, '#000000', Math.min(0.45, (L - 0.12) * 1.1)) : hex; }
  /** A shade of hex readable as text on white. */
  function inkFor(hex) { return luminance(hex) > 0.18 ? mix(hex, '#000000', 0.35) : hex; }

  return {
    luminance: luminance, fillFor: fillFor, inkFor: inkFor,
    h: h, append: append, $: $, $$: $$, clear: clear, svg: svg, esc: esc, md: md, plain: plain, highlight: highlight,
    mulberry32: mulberry32, hashStr: hashStr, shuffle: shuffle, uid: uid, store: store,
    clamp: clamp, lerp: lerp, easeOutCubic: easeOutCubic, easeInOut: easeInOut, pct: pct,
    fmtDate: fmtDate, fmtDateTime: fmtDateTime, fmtDuration: fmtDuration, slug: slug, download: download,
    debounce: debounce, reducedMotion: reducedMotion, hexToRgb: hexToRgb, mix: mix
  };
})();

/* ---- 10-bank.js ---- */
/* ==========================================================================
   10-bank.js: question bank model
   Bundle: { schema, version, built, secure, categories:[...], items:{col:[...]} }
   Item columns are the parquet column names (see inst/extdata/question_bank.parquet).
   ========================================================================== */
QS.Bank = (function () {
  'use strict';

  function Bank(bundle) {
    var self = this;
    this.version = bundle.version || 'dev';
    this.built = bundle.built || null;
    this.secure = !!bundle.secure; // true => answer keys are held by the server (Shiny)
    this.categories = (bundle.categories || []).map(normCat).sort(function (a, b) { return a.order - b.order; });
    this.cat = {};
    this.categories.forEach(function (c) { self.cat[c.id] = c; });
    this.items = rows(bundle.items).map(norm).filter(function (it) {
      return self.cat[it.cat] && (it.status === 'active' || it.status === 'starter');
    });
    this.byId = {};
    this.items.forEach(function (it) { self.byId[it.id] = it; });
  }

  /** Items may arrive column-major ({col:[...]}, compact) or row-major ([{...}]). */
  function rows(x) {
    if (!x) return [];
    if (Array.isArray(x)) return x;
    var cols = Object.keys(x), n = cols.length ? x[cols[0]].length : 0, out = [];
    for (var i = 0; i < n; i++) { var r = {}; cols.forEach(function (c) { r[c] = x[c][i]; }); out.push(r); }
    return out;
  }
  function parseArr(v) {
    if (v === null || v === undefined || v === '') return null;
    if (Array.isArray(v)) return v;
    if (typeof v === 'number') return [v];
    try { var p = JSON.parse(v); return Array.isArray(p) ? p : [p]; } catch (e) { return null; }
  }
  function s(v) { return v === null || v === undefined ? '' : String(v); }
  function normCat(c) {
    return {
      id: c.id || c.category_id, label: c.label, short: c.short || c.label, group: s(c.group), color: c.color || '#0071e3',
      color2: c.color2 || c.color || '#7c3aed', order: +c.order || 0, tagline: s(c.tagline),
      levels: c.levels || [c.level_1, c.level_2, c.level_3, c.level_4, c.level_5].map(s)
    };
  }
  function norm(r) {
    var type = s(r.type);
    var scores = parseArr(r.option_scores_json);
    var opts = parseArr(r.options_json) || [];
    // Problem-solving facet from the tags column, e.g. "ps:errors" (errors | ambiguity | recovery | troubleshooting).
    var psm = s(r.tags).match(/(?:^|[;,\s])ps:([a-z-]+)/);
    return {
      id: s(r.id), cat: s(r.category_id), topic: s(r.topic) || 'General', difficulty: s(r.difficulty), type: type,
      auto: type !== 'open', status: s(r.status) || 'active', ps: psm ? psm[1] : '',
      prompt: s(r.prompt), code: s(r.code), lang: s(r.code_lang) || 'r',
      // scenario items: options_json holds the steps [{prompt, code, lang, options}]; answer_json one key per step
      steps: type === 'scenario' ? opts : null,
      options: type === 'scenario' ? [] : opts, answer: parseArr(r.answer_json),
      scores: scores && scores.length ? scores.map(Number) : null,
      explanation: s(r.explanation), expected: s(r.expected_response),
      a: +r.irt_a || 1.3, b: r.irt_b === null || r.irt_b === undefined || r.irt_b === '' ? 0 : +r.irt_b, c: +r.irt_c || 0,
      meta: {
        spa1: s(r.spa1), spa2: s(r.spa2), clinical: s(r.clinical_relevance), format: s(r.format),
        priority: s(r.interview_priority), sourceId: s(r.source_id), section: s(r.source_section)
      }
    };
  }
  Bank.parseArr = parseArr;

  Bank.prototype.auto = function (catId) {
    return this.items.filter(function (it) { return it.auto && (!catId || it.cat === catId); });
  };
  Bank.prototype.open = function (catId) {
    return this.items.filter(function (it) { return !it.auto && (!catId || it.cat === catId); });
  };
  Bank.prototype.autoByCat = function () {
    var o = {}, self = this;
    this.categories.forEach(function (c) { o[c.id] = self.auto(c.id); });
    return o;
  };
  Bank.prototype.topics = function (catId, auto) {
    var seen = {}, out = [];
    this.items.forEach(function (it) {
      if (it.cat !== catId || (auto !== undefined && it.auto !== auto)) return;
      if (!seen[it.topic]) { seen[it.topic] = 1; out.push(it.topic); }
    });
    return out;
  };
  Bank.prototype.stats = function () {
    var s = { total: this.items.length, auto: 0, open: 0, topics: 0, scenarios: 0, ps: 0, byCat: {} }, self = this, topicSet = {}, autoTopics = {};
    this.categories.forEach(function (c) { s.byCat[c.id] = { auto: 0, open: 0, Easy: 0, Moderate: 0, Advanced: 0, topics: 0, starter: 0, scenarios: 0, ps: 0 }; });
    this.items.forEach(function (it) {
      var b = s.byCat[it.cat]; if (!b) return;
      if (it.type === 'scenario') { s.scenarios++; b.scenarios++; }
      if (it.ps && it.auto) { s.ps++; b.ps++; }
      if (it.auto) { s.auto++; b.auto++; b[it.difficulty]++; if (it.status === 'starter') b.starter++; } else { s.open++; b.open++; }
      topicSet[it.cat + '|' + it.topic] = 1;
      if (it.auto) autoTopics[it.cat + '|' + it.topic] = 1;
    });
    Object.keys(topicSet).forEach(function () { s.topics++; });
    Object.keys(autoTopics).forEach(function (k) { s.byCat[k.split('|')[0]].topics++; });
    void self;
    return s;
  };
  Bank.prototype.catMeta = function () { return this.cat; };
  /** Categories grouped by their `group` (in category order); one unnamed group when no group is set. */
  Bank.prototype.groups = function () {
    var out = [], idx = {};
    this.categories.forEach(function (c) {
      var g = c.group || '';
      if (idx[g] === undefined) { idx[g] = out.length; out.push({ name: g, cats: [] }); }
      out[idx[g]].cats.push(c);
    });
    return out;
  };

  /** Read the embedded bundle (<script type="application/json" id="quantskill-bank">). */
  Bank.fromPage = function () {
    var el = document.getElementById('quantskill-bank');
    if (!el) return null;
    try { return new Bank(JSON.parse(el.textContent)); } catch (e) { console.error('QuantSkill: bank JSON invalid', e); return null; }
  };

  return Bank;
})();

/* ---- 20-engine.js ---- */
/* ==========================================================================
   20-engine.js: grading, psychometrics (3PL IRT + EAP), adaptive selection,
   certainty-based XP, calibration, levels and badges.
   Pure functions, no DOM. Mirrored in R (R/engine.R) for server-side scoring.
   ========================================================================== */
QS.engine = (function () {
  'use strict';

  var LEVELS = [
    { n: 1, key: 'novice', name: 'Novice' },
    { n: 2, key: 'developing', name: 'Developing' },
    { n: 3, key: 'proficient', name: 'Proficient' },
    { n: 4, key: 'advanced', name: 'Advanced' },
    { n: 5, key: 'expert', name: 'Expert' }
  ];
  // Ability (theta, logit scale) thresholds between the 5 levels.
  var CUTS = [-1.0, -0.25, 0.8, 1.5];
  // Level "centres" used for the continuous level value (1.0 – 5.0).
  var CENTRES = [-1.6, -0.625, 0.275, 1.15, 2.0];

  var PRIOR = { mu: 0, sd: 1.25 };

  var CONF = {
    low:  { key: 'low',  label: 'Guess',       short: '×1', gain: 1, loss: 0,  p: 0.45 },
    mid:  { key: 'mid',  label: 'Fairly sure', short: '×2', gain: 2, loss: -2, p: 0.75 },
    high: { key: 'high', label: 'Certain',     short: '×3', gain: 3, loss: -6, p: 0.92 },
    none: { key: 'none', label: "Don't know",  short: '0',  gain: 0, loss: 0,  p: 0 }
  };

  var DIFF_ORDER = ['Easy', 'Moderate', 'Advanced'];
  var DIFF_XP = { Easy: 10, Moderate: 15, Advanced: 20 };
  var LENGTHS = {
    quick:    { key: 'quick',    label: 'Quick',    perCat: 5,  blurb: '≈ 1 min / question' },
    standard: { key: 'standard', label: 'Standard', perCat: 8,  blurb: 'Recommended' },
    deep:     { key: 'deep',     label: 'Deep',     perCat: 12, blurb: 'Most precise' }
  };
  var RANKS = [
    [0, 'Rookie'], [250, 'Apprentice'], [600, 'Practitioner'], [1000, 'Specialist'],
    [1500, 'Expert'], [2200, 'Master'], [3000, 'Legend']
  ];
  // Interview scoring: each answer is rated 0-5 against the expected response (skipped answers are excluded).
  // Area and overall interview scores are 2 x the mean rating, i.e. on the same 0-10 scale as the assessment.
  var RUBRIC = [
    { v: 0, label: 'No answer', desc: 'No answer, or wrong' },
    { v: 1, label: 'Major gaps', desc: 'A few relevant words, major misconceptions' },
    { v: 2, label: 'Partial', desc: 'Some key points, important gaps' },
    { v: 3, label: 'Adequate', desc: 'Most key points, minor gaps' },
    { v: 4, label: 'Good', desc: 'All key points, clearly explained' },
    { v: 5, label: 'Excellent', desc: 'Complete, with depth or examples beyond the expected answer' }
  ];
  // Ratings recorded before v2.3 used correct / partial / wrong / skipped.
  var LEGACY_GRADES = { correct: 5, partial: 2.5, wrong: 0 };
  /** Numeric 0-5 rating of an interview grade record, or null when skipped / not graded. */
  function ivRating(g) {
    if (!g || g.skipped || g.grade === 'skipped') return null;
    if (typeof g.score === 'number') return g.score;
    if (g.grade !== undefined && g.grade !== null && LEGACY_GRADES[g.grade] !== undefined) return LEGACY_GRADES[g.grade];
    return null;
  }
  function ivIsGraded(g) { return !!g && (g.skipped || g.grade === 'skipped' || ivRating(g) !== null); }

  // ------------------------------------------------------------------ grading
  function sameSet(a, b) {
    if (a.length !== b.length) return false;
    var s = {}; a.forEach(function (x) { s[x] = 1; });
    return b.every(function (x) { return s[x] === 1; });
  }

  /**
   * Grade a response. `item.answer` is an array of option indices:
   *   single/sjt: [best], multi: [all correct], order: indices in correct order.
   *   scenario: one key per step, [{best, scores|null, explanation}].
   * `response`: {choice} | {choices:[]} | {order:[]} | {steps:[choice, ...]} | {dontKnow:true}
   * Returns {score in [0,1], correct (bool), partial (bool)} (+ steps: per-step scores for scenarios).
   */
  function gradeStep(key, ch) {
    if (ch === null || ch === undefined || ch < 0) return 0;
    if (key.scores && key.scores.length) return +key.scores[ch] || 0;
    return ch === key.best ? 1 : 0;
  }
  function grade(item, response) {
    var ans = item.answer || [];
    var score = 0, steps = null;
    if (item.type === 'scenario') {
      var chosen = response && !response.dontKnow ? (response.steps || []) : [];
      steps = ans.map(function (key, k) { return Math.round(gradeStep(key, chosen[k]) * 1000) / 1000; });
      score = steps.length ? mean(steps) : 0;
    } else if (!response || response.dontKnow) {
      score = 0;
    } else if (item.type === 'single' || item.type === 'sjt') {
      var ch = response.choice;
      if (item.scores && item.scores.length) score = +item.scores[ch] || 0;
      else score = ch === ans[0] ? 1 : 0;
    } else if (item.type === 'multi') {
      var chosen = (response.choices || []).slice();
      var hits = chosen.filter(function (x) { return ans.indexOf(x) >= 0; }).length;
      var fa = chosen.length - hits;
      score = sameSet(chosen, ans) ? 1 : Math.max(0, (hits - fa) / ans.length);
    } else if (item.type === 'order') {
      var ord = response.order || [];
      var pos = {}; ord.forEach(function (x, i) { pos[x] = i; });
      var n = ans.length, conc = 0, tot = 0;
      for (var i = 0; i < n; i++) for (var j = i + 1; j < n; j++) {
        tot++; if (pos[ans[i]] < pos[ans[j]]) conc++;
      }
      var exact = ord.length === n && ord.every(function (x, k) { return x === ans[k]; });
      score = exact ? 1 : Math.max(0, 2 * (conc / tot) - 1);
    }
    score = Math.round(Math.max(0, Math.min(1, score)) * 1000) / 1000;
    var out = { score: score, correct: score >= 0.999, partial: score > 0 && score < 0.999 };
    if (steps) out.steps = steps;
    return out;
  }

  // ---------------------------------------------------------------- IRT (3PL)
  function logistic(x) { return 1 / (1 + Math.exp(-x)); }
  function prob(theta, it) { return it.c + (1 - it.c) * logistic(it.a * (theta - it.b)); }
  function info(theta, it) {
    var p = prob(theta, it), q = 1 - p;
    if (p <= 0 || q <= 0) return 0;
    var r = (p - it.c) / (1 - it.c);
    return it.a * it.a * r * r * (q / p);
  }

  var GRID = (function () { var g = []; for (var t = -4; t <= 4.0001; t += 0.05) g.push(Math.round(t * 100) / 100); return g; })();

  /** Expected-a-posteriori ability estimate; responses: [{a,b,c,score}] (fractional scores allowed). */
  function eap(responses, prior) {
    prior = prior || PRIOR;
    var lp = GRID.map(function (t) {
      var z = (t - prior.mu) / prior.sd, l = -0.5 * z * z;
      for (var k = 0; k < responses.length; k++) {
        var r = responses[k]; if (r.score === null || r.score === undefined) continue;
        var p = Math.min(1 - 1e-9, Math.max(1e-9, prob(t, r)));
        l += r.score * Math.log(p) + (1 - r.score) * Math.log(1 - p);
      }
      return l;
    });
    var mx = Math.max.apply(null, lp), w = lp.map(function (v) { return Math.exp(v - mx); });
    var sw = w.reduce(function (s, v) { return s + v; }, 0), mean = 0;
    for (var i = 0; i < GRID.length; i++) mean += GRID[i] * w[i] / sw;
    var v2 = 0;
    for (var j = 0; j < GRID.length; j++) v2 += (GRID[j] - mean) * (GRID[j] - mean) * w[j] / sw;
    return { theta: round(mean, 3), se: round(Math.sqrt(v2), 3) };
  }

  function levelIndex(theta) { var i = 0; while (i < CUTS.length && theta >= CUTS[i]) i++; return i; }
  function level(theta) { return LEVELS[levelIndex(theta)]; }
  /** Continuous level value 1–5 (for charts and self-vs-measured gaps). */
  function levelValue(theta) {
    if (theta <= CENTRES[0]) return 1;
    if (theta >= CENTRES[4]) return 5;
    for (var i = 0; i < 4; i++) if (theta <= CENTRES[i + 1])
      return round(1 + i + (theta - CENTRES[i]) / (CENTRES[i + 1] - CENTRES[i]), 2);
    return 5;
  }
  // ------------------------------------------------------ numeric 0-10 scale
  // Ability (theta) -> score 0-10, piecewise linear. The five levels are two-point bands
  // (Novice 0-2, Developing 2-4, Proficient 4-6, Advanced 6-8, Expert 8-10) whose edges are
  // exactly the level cut-points above, so the score and the level always agree.
  var SCALE = [[-2.5, 0], [-1.0, 2], [-0.25, 4], [0.8, 6], [1.5, 8], [2.5, 10]];
  function score10(theta) {
    if (theta === null || theta === undefined || isNaN(theta)) return null;
    if (theta <= SCALE[0][0]) return 0;
    if (theta >= SCALE[SCALE.length - 1][0]) return 10;
    for (var i = 0; i < SCALE.length - 1; i++) {
      var a = SCALE[i], b = SCALE[i + 1];
      if (theta <= b[0]) return round(a[1] + (theta - a[0]) / (b[0] - a[0]) * (b[1] - a[1]), 1);
    }
    return 10;
  }
  /** The level band (LEVELS entry) of a 0-10 score. */
  function band(score) { return LEVELS[Math.max(0, Math.min(4, Math.floor(score / 2 + 1e-9)))]; }
  /** Self-ratings before v2.3 were levels 1-5; on the 0-10 scale they sit in the middle of their band. */
  function legacySelf(v) { return v === null || v === undefined ? null : 2 * v - 1; }

  /** Domain score: expected % of the category's bank answered correctly without guessing. */
  function domainScore(theta, items) {
    if (!items.length) return 0;
    var s = 0; items.forEach(function (it) { s += logistic(it.a * (theta - it.b)); });
    return Math.round(100 * s / items.length);
  }

  // -------------------------------------------------------- adaptive selection
  /**
   * Choose the next item: the difficulty tier with max Fisher information at the
   * current ability estimate, then the least-used topic, then random.
   * opts.prefer(item): optional predicate; when some unused items match it, only those are considered
   * (used to make sure every area includes a problem-solving item).
   */
  function selectNext(pool, answered, rng, opts) {
    var used = {}; answered.forEach(function (r) { used[r.itemId] = 1; });
    var cand = pool.filter(function (it) { return !used[it.id]; });
    if (!cand.length) return null;
    if (opts && opts.prefer) {
      var pref = cand.filter(opts.prefer);
      if (pref.length) cand = pref;
    }
    var est = eap(answered).theta;
    var tiers = {};
    cand.forEach(function (it) { (tiers[it.difficulty] = tiers[it.difficulty] || []).push(it); });
    var bestTier = null, bestInfo = -1;
    Object.keys(tiers).forEach(function (d) {
      var m = tiers[d].reduce(function (s, it) { return s + info(est, it); }, 0) / tiers[d].length;
      if (m > bestInfo + 1e-9) { bestInfo = m; bestTier = d; }
    });
    var list = tiers[bestTier];
    var topicUse = {}; answered.forEach(function (r) { topicUse[r.topic] = (topicUse[r.topic] || 0) + 1; });
    var minUse = Math.min.apply(null, list.map(function (it) { return topicUse[it.topic] || 0; }));
    var fresh = list.filter(function (it) { return (topicUse[it.topic] || 0) === minUse; });
    return fresh[Math.floor((rng || Math.random)() * fresh.length)];
  }

  // ------------------------------------------------------------------- XP/CBM
  function xpFor(score, confKey, difficulty, streak) {
    var c = CONF[confKey] || CONF.none, base = DIFF_XP[difficulty] || 10;
    if (confKey === 'none') return 0;
    var xp = base * (score * c.gain + (1 - score) * c.loss);
    if (score >= 0.999 && streak >= 2) xp += 2 * Math.min(streak, 10);
    return Math.round(xp);
  }
  function rank(xp) { var r = RANKS[0][1]; RANKS.forEach(function (x) { if (xp >= x[0]) r = x[1]; }); return r; }
  function nextRank(xp) { for (var i = 0; i < RANKS.length; i++) if (xp < RANKS[i][0]) return { at: RANKS[i][0], name: RANKS[i][1] }; return null; }

  // -------------------------------------------------------------- calibration
  function calibration(resps) {
    var rated = resps.filter(function (r) { return r.confidence && r.confidence !== 'none'; });
    var buckets = {};
    ['low', 'mid', 'high'].forEach(function (k) {
      var rs = rated.filter(function (r) { return r.confidence === k; });
      buckets[k] = { n: rs.length, accuracy: rs.length ? round(mean(rs.map(function (r) { return r.score; })), 3) : null };
    });
    if (!rated.length) return { n: 0, buckets: buckets, overconfidence: null, label: 'Not enough data', brier: null };
    var mc = mean(rated.map(function (r) { return CONF[r.confidence].p; }));
    var ms = mean(rated.map(function (r) { return r.score; }));
    var brier = mean(rated.map(function (r) { var d = CONF[r.confidence].p - r.score; return d * d; }));
    var oc = round(mc - ms, 3);
    var label = rated.length < 5 ? 'Not enough data' : oc > 0.1 ? 'Overconfident' : oc < -0.1 ? 'Underconfident' : 'Well calibrated';
    return { n: rated.length, buckets: buckets, meanConfidence: round(mc, 3), meanScore: round(ms, 3),
      overconfidence: oc, brier: round(brier, 3), label: label,
      dontKnow: resps.filter(function (r) { return r.confidence === 'none'; }).length };
  }

  // ----------------------------------------------------------------- badges
  var BADGES = [
    { id: 'first_steps', name: 'First Steps', desc: 'Completed your first category', icon: 'flag' },
    { id: 'sharpshooter', name: 'Sharpshooter', desc: '≥ 90% accuracy in a category', icon: 'target' },
    { id: 'on_fire', name: 'On Fire', desc: 'A streak of 5 correct answers', icon: 'flame' },
    { id: 'unstoppable', name: 'Unstoppable', desc: 'A streak of 10 correct answers', icon: 'bolt' },
    { id: 'calibrated', name: 'Well Calibrated', desc: 'Confidence matched accuracy (±8 pts)', icon: 'compass' },
    { id: 'honest_mirror', name: 'Honest Mirror', desc: 'Self-ratings within 1 point of measured on average', icon: 'mirror' },
    { id: 'humble', name: 'Never Wrong When Certain', desc: '5+ "Certain" answers, none wrong', icon: 'shield' },
    { id: 'summit', name: 'Summit', desc: 'Scored 8+ (Expert) in an area', icon: 'mountain' },
    { id: 'polymath', name: 'Polymath', desc: 'Scored 4+ (Proficient) in 4+ areas', icon: 'hex' },
    { id: 'problem_solver', name: 'Problem Solver', desc: 'Scored 7+ on problem-solving items', icon: 'compass' },
    { id: 'deep_diver', name: 'Deep Diver', desc: 'Completed a Deep assessment', icon: 'dive' },
    { id: 'completionist', name: 'Completionist', desc: 'Assessed every skill area', icon: 'crown' },
    { id: 'master_r', name: 'R Virtuoso', desc: 'Scored 6+ in R', icon: 'cat_r', cat: 'r' },
    { id: 'master_git', name: 'Git Wizard', desc: 'Scored 6+ in Git', icon: 'cat_git', cat: 'git' },
    { id: 'master_shiny', name: 'Reactive Architect', desc: 'Scored 6+ in Shiny', icon: 'cat_shiny', cat: 'shiny' },
    { id: 'master_tools', name: 'Tool Smith', desc: 'Scored 6+ in Internal Tools', icon: 'cat_tools', cat: 'tools' },
    { id: 'master_software', name: 'Craftsperson', desc: 'Scored 6+ in Software Engineering', icon: 'cat_software', cat: 'software' },
    { id: 'master_async', name: 'Async Ace', desc: 'Scored 6+ in Async Collaboration', icon: 'cat_async', cat: 'async' },
    { id: 'master_sas', name: 'Macro Maestro', desc: 'Scored 6+ in SAS', icon: 'cat_sas', cat: 'sas' },
    { id: 'master_cdisc', name: 'Standards Keeper', desc: 'Scored 6+ in CDISC Standards', icon: 'cat_cdisc', cat: 'cdisc' },
    { id: 'master_clinical', name: 'Trialist', desc: 'Scored 6+ in Clinical Trials', icon: 'cat_clinical', cat: 'clinical' },
    { id: 'master_phases', name: 'Pipeline Navigator', desc: 'Scored 6+ in Trial Phases I–IV', icon: 'cat_phases', cat: 'phases' },
    { id: 'master_pkpd', name: 'Curve Reader', desc: 'Scored 6+ in PK/PD', icon: 'cat_pkpd', cat: 'pkpd' },
    { id: 'master_ich', name: 'Guideline Guru', desc: 'Scored 6+ in ICH Guidelines', icon: 'cat_ich', cat: 'ich' }
  ];

  /** nAreas: number of skill areas in the bank (for Completionist); defaults to 6 for old callers. */
  function awardBadges(sum, session, nAreas) {
    var got = [], cats = sum.categories;
    function add(id) { if (got.indexOf(id) < 0) got.push(id); }
    if (cats.length) add('first_steps');
    cats.forEach(function (c) {
      if (c.n >= 5 && c.accuracy >= 0.9) add('sharpshooter');
      if (c.score >= 8) add('summit');
      if (c.score >= 6) add('master_' + c.id);
    });
    if (sum.problemSolving && sum.problemSolving.n >= 3 && sum.problemSolving.score >= 7) add('problem_solver');
    if (sum.bestStreak >= 5) add('on_fire');
    if (sum.bestStreak >= 10) add('unstoppable');
    if (sum.calibration.n >= 10 && Math.abs(sum.calibration.overconfidence) <= 0.08) add('calibrated');
    var rated = cats.filter(function (c) { return c.selfRating !== null && c.selfRating !== undefined; });
    if (rated.length >= 2 && mean(rated.map(function (c) { return Math.abs(c.gap); })) <= 1.0) add('honest_mirror');
    var cert = [];
    (session.responses || []).forEach(function (r) { if (r.confidence === 'high') cert.push(r); });
    if (cert.length >= 5 && cert.every(function (r) { return r.score >= 0.999; })) add('humble');
    if (cats.filter(function (c) { return c.score >= 4; }).length >= 4) add('polymath');
    if (session.length === 'deep' && cats.length) add('deep_diver');
    if (cats.length >= (nAreas || 6)) add('completionist');
    return got;
  }

  // ---------------------------------------------------------------- summaries
  function groupMean(rs, key) {
    var g = {};
    rs.forEach(function (r) { (g[r[key]] = g[r[key]] || []).push(r.score); });
    return Object.keys(g).map(function (k) { return { key: k, n: g[k].length, mean: round(mean(g[k]), 3) }; });
  }

  /** Score a set of graded responses: ability, 0-10 score with 95% range and level band. */
  function scoreOf(rs) {
    var est = eap(rs), sc = score10(est.theta), b = band(sc);
    return { theta: est.theta, se: est.se, score: sc, ciLow: score10(est.theta - 1.96 * est.se),
      ciHigh: score10(est.theta + 1.96 * est.se), level: b.n, levelName: b.name };
  }
  var PS_FACETS = {
    errors: 'Reading error messages and logs',
    ambiguity: 'Ambiguous or outdated instructions',
    recovery: 'Conflicts and recovery',
    troubleshooting: 'Systematic troubleshooting'
  };

  /**
   * Summarise an assessment session. Scores are on a 0-10 scale (see score10()); self-ratings too.
   * bankItemsByCat: {catId: [auto-gradable items with a,b]} (for the bank coverage percentage)
   */
  function summarize(session, bankItemsByCat, catMeta) {
    var cats = [];
    var isSet = function (v) { return v !== null && v !== undefined && v !== ''; };
    (session.cats || []).forEach(function (cid) {
      var rs = session.responses.filter(function (r) { return r.cat === cid; });
      if (!rs.length) return;
      var sc = scoreOf(rs);
      var self = session.selfRatings && isSet(session.selfRatings[cid]) ? +session.selfRatings[cid] : null;
      var byD = {};
      DIFF_ORDER.forEach(function (d) {
        var x = rs.filter(function (r) { return r.difficulty === d; });
        byD[d] = { n: x.length, mean: x.length ? round(mean(x.map(function (r) { return r.score; })), 3) : null };
      });
      cats.push({
        id: cid, label: catMeta && catMeta[cid] ? catMeta[cid].label : cid,
        n: rs.length, complete: rs.length >= (session.perCat || rs.length),
        theta: sc.theta, se: sc.se, score: sc.score, ciLow: sc.ciLow, ciHigh: sc.ciHigh,
        level: sc.level, levelName: sc.levelName,
        bankPct: domainScore(sc.theta, bankItemsByCat[cid] || []),
        accuracy: round(mean(rs.map(function (r) { return r.score; })), 3),
        correct: rs.filter(function (r) { return r.score >= 0.999; }).length,
        byDifficulty: byD,
        byTopic: groupMean(rs, 'topic').sort(function (a, b) { return a.mean - b.mean; }),
        selfRating: self,
        gap: self === null ? null : round(self - sc.score, 1),
        calibration: calibration(rs),
        xp: rs.reduce(function (s, r) { return s + (r.xp || 0); }, 0),
        timeMs: rs.reduce(function (s, r) { return s + (r.timeMs || 0); }, 0)
      });
    });
    var all = session.responses || [];
    var bestStreak = 0, st = 0;
    all.forEach(function (r) { if (r.score >= 0.999) { st++; bestStreak = Math.max(bestStreak, st); } else st = 0; });
    var xp = Math.max(0, all.reduce(function (s, r) { return s + (r.xp || 0); }, 0));
    var rated = cats.filter(function (c) { return c.selfRating !== null; });
    var overallScore = cats.length ? round(mean(cats.map(function (c) { return c.score; })), 1) : null;
    // Problem solving: items tagged ps (error messages, ambiguity, recovery, troubleshooting) across all areas.
    var ps = all.filter(function (r) { return r.ps; });
    var problemSolving = null;
    if (ps.length) {
      var pss = scoreOf(ps), facets = groupMean(ps, 'ps');
      problemSolving = { n: ps.length, score: pss.score, ciLow: pss.ciLow, ciHigh: pss.ciHigh, level: pss.level, levelName: pss.levelName,
        accuracy: round(mean(ps.map(function (r) { return r.score; })), 3),
        facets: facets.map(function (f) { return { key: f.key, label: PS_FACETS[f.key] || f.key, n: f.n, mean: f.mean }; }) };
    }
    var sum = {
      scale: '0-10',
      categories: cats,
      overall: cats.length ? {
        score: overallScore, level: band(overallScore).n, levelName: band(overallScore).name,
        accuracy: round(mean(all.map(function (r) { return r.score; })), 3),
        n: all.length,
        selfMean: rated.length ? round(mean(rated.map(function (c) { return c.selfRating; })), 1) : null,
        gapMean: rated.length ? round(mean(rated.map(function (c) { return c.gap; })), 1) : null
      } : null,
      problemSolving: problemSolving,
      calibration: calibration(all),
      xp: xp, rank: rank(xp), bestStreak: bestStreak,
      timeMs: all.reduce(function (s, r) { return s + (r.timeMs || 0); }, 0)
    };
    sum.badges = awardBadges(sum, session, catMeta ? Object.keys(catMeta).length : 0);
    return sum;
  }

  /**
   * Bring a result recorded before v2.3 (levels 1-5, self-ratings 1-5, skill score 0-100) to the 0-10 scale.
   * Scores are recomputed exactly from the stored ability estimates. Returns the same object (upgraded in place).
   */
  function upgradeResult(result) {
    var S = result && result.summary;
    if (!S || S.scale === '0-10') return result;
    (S.categories || []).forEach(function (c) {
      var hasTheta = c.theta !== null && c.theta !== undefined;
      var sc = hasTheta ? score10(c.theta) : (c.levelValue ? round(2 * c.levelValue - 1, 1) : 0);
      c.bankPct = c.score;
      c.score = sc;
      c.ciLow = hasTheta && c.se !== undefined ? score10(c.theta - 1.96 * c.se) : sc;
      c.ciHigh = hasTheta && c.se !== undefined ? score10(c.theta + 1.96 * c.se) : sc;
      var b = band(sc); c.level = b.n; c.levelName = b.name;
      c.selfRating = c.selfRating ? legacySelf(c.selfRating) : null;
      c.gap = c.selfRating === null ? null : round(c.selfRating - sc, 1);
      delete c.levelValue; delete c.gapLevels;
    });
    var cats = S.categories || [], rated = cats.filter(function (c) { return c.selfRating !== null; });
    if (S.overall) {
      var os = cats.length ? round(mean(cats.map(function (c) { return c.score; })), 1) : 0;
      S.overall.score = os; S.overall.level = band(os).n; S.overall.levelName = band(os).name;
      S.overall.selfMean = rated.length ? round(mean(rated.map(function (c) { return c.selfRating; })), 1) : null;
      S.overall.gapMean = rated.length ? round(mean(rated.map(function (c) { return c.gap; })), 1) : null;
      delete S.overall.levelValue;
    }
    S.problemSolving = S.problemSolving || null;
    S.scale = '0-10'; S.upgradedFrom = 'levels 1-5';
    var sess = result.session;
    if (sess && sess.selfRatings && sess.selfScale !== 10) {
      Object.keys(sess.selfRatings).forEach(function (k) { sess.selfRatings[k] = legacySelf(sess.selfRatings[k]); });
      sess.selfScale = 10;
    }
    return result;
  }

  /** Interview (open questions, rated 0-5 by the interviewer) summary per category, on the 0-10 scale. */
  function summarizeInterview(iv, itemsById, catMeta) {
    var byCat = {};
    iv.plan.forEach(function (p) {
      var it = itemsById[p.itemId]; if (!it) return;
      var g = iv.grades[p.itemId] || {};
      (byCat[it.cat] = byCat[it.cat] || []).push({ item: it, rating: ivRating(g), graded: ivIsGraded(g), skipped: !!(g.skipped || g.grade === 'skipped'), notes: g.notes || '' });
    });
    var allRatings = [];
    var cats = Object.keys(byCat).map(function (cid) {
      var rows = byCat[cid];
      var rated = rows.filter(function (r) { return r.rating !== null; }).map(function (r) { return r.rating; });
      allRatings = allRatings.concat(rated);
      var m = rated.length ? mean(rated) : null, sc = m === null ? null : round(2 * m, 1);
      var dist = [0, 0, 0, 0, 0, 0]; rated.forEach(function (v) { dist[Math.max(0, Math.min(5, Math.round(v)))]++; });
      return {
        id: cid, label: catMeta && catMeta[cid] ? catMeta[cid].label : cid,
        asked: rows.length, graded: rows.filter(function (r) { return r.graded; }).length, rated: rated.length,
        skipped: rows.filter(function (r) { return r.skipped; }).length,
        meanRating: m === null ? null : round(m, 2), score: sc, distribution: dist,
        level: sc === null ? null : band(sc).n, levelName: sc === null ? null : band(sc).name, rows: rows
      };
    }).sort(function (a, b) { return (catMeta[a.id] ? catMeta[a.id].order : 9) - (catMeta[b.id] ? catMeta[b.id].order : 9); });
    var om = allRatings.length ? mean(allRatings) : null, os = om === null ? null : round(2 * om, 1);
    return { scale: '0-10', categories: cats, rated: allRatings.length, meanRating: om === null ? null : round(om, 2),
      score: os, level: os === null ? null : band(os).n, levelName: os === null ? null : band(os).name,
      graded: cats.reduce(function (s, c) { return s + c.graded; }, 0), asked: cats.reduce(function (s, c) { return s + c.asked; }, 0) };
  }

  // ------------------------------------------------------------------ helpers
  function mean(a) { return a.length ? a.reduce(function (s, v) { return s + v; }, 0) / a.length : 0; }
  function round(x, d) { var m = Math.pow(10, d || 0); return Math.round(x * m) / m; }

  return {
    LEVELS: LEVELS, CUTS: CUTS, CONF: CONF, DIFF_ORDER: DIFF_ORDER, DIFF_XP: DIFF_XP, LENGTHS: LENGTHS,
    RANKS: RANKS, BADGES: BADGES, RUBRIC: RUBRIC, PRIOR: PRIOR, SCALE: SCALE, PS_FACETS: PS_FACETS,
    grade: grade, prob: prob, info: info, eap: eap, level: level, levelIndex: levelIndex,
    levelValue: levelValue, score10: score10, band: band, legacySelf: legacySelf, upgradeResult: upgradeResult,
    ivRating: ivRating, ivIsGraded: ivIsGraded,
    domainScore: domainScore, selectNext: selectNext, xpFor: xpFor,
    rank: rank, nextRank: nextRank, calibration: calibration, summarize: summarize,
    summarizeInterview: summarizeInterview, awardBadges: awardBadges, mean: mean, round: round
  };
})();

/* ---- 30-transport.js ---- */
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

/* ---- 40-fx.js ---- */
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

/* ---- 50-pdf.js ---- */
/* ==========================================================================
   50-pdf.js: dependency-free PDF 1.4 writer (standard Type1 fonts, vector
   shapes, optional deflate via CompressionStream) used by all report types.
   Coordinates are top-left based (points; A4 = 595.28 x 841.89).
   ========================================================================== */
QS.PDF = (function () {
  'use strict';
  var W_HELV = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 761, 556, 0, 222, 556, 333, 1000, 556, 556, 333, 1000, 667, 333, 1000, 0, 611, 0, 0, 222, 222, 333, 333, 350, 556, 1000, 333, 1000, 500, 333, 944, 0, 500, 667, 278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611, 667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278, 556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500];
  var W_HELVB = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584, 761, 556, 0, 278, 556, 500, 1000, 556, 556, 333, 1000, 667, 333, 1000, 0, 611, 0, 0, 278, 278, 500, 500, 350, 556, 1000, 333, 1000, 556, 333, 944, 0, 500, 667, 278, 333, 556, 556, 556, 556, 280, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 611, 556, 278, 333, 333, 365, 556, 834, 834, 834, 611, 722, 722, 722, 722, 722, 722, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278, 611, 611, 611, 611, 611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556];
  var CP1252 = { 8364: 128, 8218: 130, 402: 131, 8222: 132, 8230: 133, 8224: 134, 8225: 135, 710: 136, 8240: 137, 352: 138, 8249: 139, 338: 140, 381: 142, 8216: 145, 8217: 146, 8220: 147, 8221: 148, 8226: 149, 8211: 150, 8212: 151, 732: 152, 8482: 153, 353: 154, 8250: 155, 339: 156, 382: 158, 376: 159 };
  var TRANSLIT = { '\u2192': '->', '\u2190': '<-', '\u2194': '<->', '\u21d2': '=>', '\u2265': '>=', '\u2264': '<=', '\u2260': '!=', '\u2248': '~',
    '\u2212': '-', '\u2011': '-', '\u2010': '-', '\u03b8': 'theta', '\u03c3': 'sigma', '\u03bc': 'mu', '\u2713': 'v', '\u2714': 'v', '\u2717': 'x', '\u2718': 'x',
    '\u2605': '*', '\u00a0': ' ', '\u2009': ' ', '\u202f': ' ', '\u200b': '', '\ufe0f': '', '\u2026': '...', '\u25b2': '^', '\u25bc': 'v', '\u2191': '^', '\u2193': 'v', '\u00b1': '\u00b1' };
  var FONTS = { R: 'Helvetica', B: 'Helvetica-Bold', I: 'Helvetica-Oblique', M: 'Courier', MB: 'Courier-Bold' };
  var FKEYS = { R: 'F1', B: 'F2', I: 'F3', M: 'F4', MB: 'F5' };

  /** Unicode string -> array of WinAnsi byte codes */
  function encode(str) {
    var out = [], s = String(str === null || str === undefined ? '' : str);
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i), c = s.charCodeAt(i);
      if (c >= 0xd800 && c <= 0xdbff) { i++; continue; } // astral (emoji) dropped
      if (TRANSLIT[ch] !== undefined && TRANSLIT[ch] !== ch) { var t = TRANSLIT[ch]; for (var k = 0; k < t.length; k++) out.push(t.charCodeAt(k)); continue; }
      if (c === 9) { out.push(32); continue; }
      if (c < 32) continue;
      if (c < 128 || (c >= 160 && c <= 255)) { out.push(c); continue; }
      if (CP1252[c]) { out.push(CP1252[c]); continue; }
      out.push(63); // '?'
    }
    return out;
  }
  function widthOf(codes, font, size) {
    var w = 0;
    if (font === 'M' || font === 'MB') return codes.length * 600 * size / 1000;
    var tab = font === 'B' ? W_HELVB : W_HELV;
    for (var i = 0; i < codes.length; i++) { var c = codes[i]; w += c >= 32 ? (tab[c - 32] || 556) : 0; }
    return w * size / 1000;
  }
  function pdfStr(codes) {
    var s = '(';
    for (var i = 0; i < codes.length; i++) {
      var c = codes[i];
      if (c === 40 || c === 41 || c === 92) s += '\\' + String.fromCharCode(c);
      else if (c < 32 || c > 126) s += '\\' + ('00' + c.toString(8)).slice(-3);
      else s += String.fromCharCode(c);
    }
    return s + ')';
  }
  function rgb(hex) {
    var m = String(hex || '#000').replace('#', '');
    if (m.length === 3) m = m.split('').map(function (x) { return x + x; }).join('');
    var n = parseInt(m, 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map(function (v) { return +v.toFixed(3); }).join(' ');
  }
  function f(n) { return (Math.round(n * 100) / 100).toString(); }

  function PDF(meta) {
    this.W = 595.28; this.H = 841.89;
    this.pages = []; this.page = null;
    this.meta = meta || {};
  }
  PDF.prototype.addPage = function () { this.page = { ops: [] }; this.pages.push(this.page); return this.page; };
  PDF.prototype.op = function (s) { this.page.ops.push(s); };
  PDF.prototype.Y = function (y) { return this.H - y; };

  PDF.prototype._paint = function (o) {
    var fill = o.fill && o.fill !== 'none', stroke = o.stroke && o.stroke !== 'none';
    if (fill) this.op(rgb(o.fill) + ' rg');
    if (stroke) { this.op(rgb(o.stroke) + ' RG'); this.op(f(o.lw || 1) + ' w'); }
    if (o.dash) this.op('[' + o.dash.join(' ') + '] 0 d');
    this.op(fill && stroke ? 'B' : fill ? 'f' : stroke ? 'S' : 'n');
    if (o.dash) this.op('[] 0 d');
  };
  PDF.prototype.rect = function (x, y, w, h, o) {
    o = o || {};
    if (o.r) this._rrPath(x, y, w, h, Math.min(o.r, w / 2, h / 2));
    else this.op(f(x) + ' ' + f(this.Y(y + h)) + ' ' + f(w) + ' ' + f(h) + ' re');
    this._paint(o);
  };
  PDF.prototype._rrPath = function (x, y, w, h, r) {
    var k = 0.5523 * r, X = x, Yt = this.Y(y), Yb = this.Y(y + h), R = x + w;
    this.op(f(X + r) + ' ' + f(Yt) + ' m');
    this.op(f(R - r) + ' ' + f(Yt) + ' l');
    this.op(f(R - r + k) + ' ' + f(Yt) + ' ' + f(R) + ' ' + f(Yt - r + k) + ' ' + f(R) + ' ' + f(Yt - r) + ' c');
    this.op(f(R) + ' ' + f(Yb + r) + ' l');
    this.op(f(R) + ' ' + f(Yb + r - k) + ' ' + f(R - r + k) + ' ' + f(Yb) + ' ' + f(R - r) + ' ' + f(Yb) + ' c');
    this.op(f(X + r) + ' ' + f(Yb) + ' l');
    this.op(f(X + r - k) + ' ' + f(Yb) + ' ' + f(X) + ' ' + f(Yb + r - k) + ' ' + f(X) + ' ' + f(Yb + r) + ' c');
    this.op(f(X) + ' ' + f(Yt - r) + ' l');
    this.op(f(X) + ' ' + f(Yt - r + k) + ' ' + f(X + r - k) + ' ' + f(Yt) + ' ' + f(X + r) + ' ' + f(Yt) + ' c');
    this.op('h');
  };
  PDF.prototype.circle = function (cx, cy, r, o) {
    var k = 0.5523 * r, Y = this.Y(cy);
    this.op(f(cx + r) + ' ' + f(Y) + ' m');
    this.op(f(cx + r) + ' ' + f(Y + k) + ' ' + f(cx + k) + ' ' + f(Y + r) + ' ' + f(cx) + ' ' + f(Y + r) + ' c');
    this.op(f(cx - k) + ' ' + f(Y + r) + ' ' + f(cx - r) + ' ' + f(Y + k) + ' ' + f(cx - r) + ' ' + f(Y) + ' c');
    this.op(f(cx - r) + ' ' + f(Y - k) + ' ' + f(cx - k) + ' ' + f(Y - r) + ' ' + f(cx) + ' ' + f(Y - r) + ' c');
    this.op(f(cx + k) + ' ' + f(Y - r) + ' ' + f(cx + r) + ' ' + f(Y - k) + ' ' + f(cx + r) + ' ' + f(Y) + ' c');
    this.op('h');
    this._paint(o || {});
  };
  PDF.prototype.line = function (x1, y1, x2, y2, o) {
    o = o || {};
    this.op(rgb(o.color || '#000') + ' RG ' + f(o.lw || 1) + ' w ' + (o.cap ? '1 J ' : '0 J '));
    if (o.dash) this.op('[' + o.dash.join(' ') + '] 0 d');
    this.op(f(x1) + ' ' + f(this.Y(y1)) + ' m ' + f(x2) + ' ' + f(this.Y(y2)) + ' l S');
    if (o.dash) this.op('[] 0 d');
    this.op('0 J');
  };
  PDF.prototype.polygon = function (pts, o) {
    var self = this;
    pts.forEach(function (p, i) { self.op(f(p[0]) + ' ' + f(self.Y(p[1])) + (i ? ' l' : ' m')); });
    if ((o || {}).close !== false) this.op('h');
    this._paint(o || {});
  };
  /** Arc stroke; angles in degrees clockwise from 12 o'clock (screen convention). */
  PDF.prototype.arc = function (cx, cy, r, a0, a1, o) {
    o = o || {};
    if (a1 - a0 <= 0.01) return;
    var segs = Math.ceil((a1 - a0) / 90), step = (a1 - a0) / segs, self = this;
    var P = function (a) { var t = (a - 90) * Math.PI / 180; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; };
    var p0 = P(a0);
    this.op(rgb(o.color || '#000') + ' RG ' + f(o.lw || 1) + ' w ' + (o.cap === false ? '0' : '1') + ' J');
    this.op(f(p0[0]) + ' ' + f(this.Y(p0[1])) + ' m');
    for (var i = 0; i < segs; i++) {
      var s = a0 + i * step, e = s + step, k = 4 / 3 * Math.tan((e - s) * Math.PI / 720) * r;
      var ps = P(s), pe = P(e), ts = (s - 90) * Math.PI / 180, te = (e - 90) * Math.PI / 180;
      var c1 = [ps[0] - k * Math.sin(ts), ps[1] + k * Math.cos(ts)], c2 = [pe[0] + k * Math.sin(te), pe[1] - k * Math.cos(te)];
      self.op(f(c1[0]) + ' ' + f(this.Y(c1[1])) + ' ' + f(c2[0]) + ' ' + f(this.Y(c2[1])) + ' ' + f(pe[0]) + ' ' + f(this.Y(pe[1])) + ' c');
    }
    this.op('S 0 J');
  };
  PDF.prototype.width = function (str, font, size) { return widthOf(encode(str), font || 'R', size || 10); };
  /** Draw text with baseline at y. align: left|center|right. */
  PDF.prototype.text = function (str, x, y, o) {
    o = o || {};
    var font = o.font || 'R', size = o.size || 10, codes = encode(str);
    if (!codes.length) return 0;
    var w = widthOf(codes, font, size);
    if (o.maxWidth && w > o.maxWidth) {
      while (codes.length > 1 && widthOf(codes, font, size) + widthOf([133], font, size) > o.maxWidth) codes.pop();
      codes.push(133); w = widthOf(codes, font, size);
    }
    var X = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
    var cs = o.spacing ? ' ' + f(o.spacing) + ' Tc' : '';
    this.op('BT /' + FKEYS[font] + ' ' + f(size) + ' Tf ' + rgb(o.color || '#1d1d1f') + ' rg' + cs + ' ' + f(X) + ' ' + f(this.Y(y)) + ' Td ' + pdfStr(codes) + ' Tj ET' + (o.spacing ? ' 0 Tc' : ''));
    return w;
  };
  /** Word-wrap text to maxW; returns array of lines (strings). */
  PDF.prototype.wrap = function (str, font, size, maxW) {
    var self = this, out = [];
    String(str === null || str === undefined ? '' : str).split('\n').forEach(function (para) {
      var words = para.split(/\s+/).filter(function (w) { return w.length; }), line = '';
      if (!words.length) { out.push(''); return; }
      words.forEach(function (w) {
        var cand = line ? line + ' ' + w : w;
        if (self.width(cand, font, size) <= maxW) { line = cand; return; }
        if (line) out.push(line);
        // hard-break very long words
        while (self.width(w, font, size) > maxW) {
          var k = w.length;
          while (k > 1 && self.width(w.slice(0, k), font, size) > maxW) k--;
          out.push(w.slice(0, k)); w = w.slice(k);
        }
        line = w;
      });
      out.push(line);
    });
    return out;
  };

  /** Text string for the document Info dictionary (UTF-16BE hex with BOM). */
  function infoStr(str) {
    var s = String(str || ''), hex = '<FEFF';
    for (var i = 0; i < s.length; i++) hex += ('000' + s.charCodeAt(i).toString(16)).slice(-4);
    return hex + '>';
  }
  function bytesOf(str) { var u = new Uint8Array(str.length); for (var i = 0; i < str.length; i++) u[i] = str.charCodeAt(i) & 255; return u; }
  function deflate(u8) {
    if (typeof CompressionStream === 'undefined' || typeof Response === 'undefined') return Promise.resolve(null);
    try {
      var cs = new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate'));
      return new Response(cs).arrayBuffer().then(function (b) { return new Uint8Array(b); }, function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }
  function pdfDate(d) {
    var p = function (n) { return ('0' + n).slice(-2); };
    return 'D:' + d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) + p(d.getUTCHours()) + p(d.getUTCMinutes()) + p(d.getUTCSeconds()) + 'Z';
  }

  /** Serialise to a Blob (Promise). */
  PDF.prototype.toBlob = function (opts) {
    var self = this, compress = !(opts && opts.compress === false);
    var contents = this.pages.map(function (p) { return bytesOf(p.ops.join('\n')); });
    return Promise.all(contents.map(function (c) { return compress ? deflate(c) : Promise.resolve(null); })).then(function (zs) {
      var chunks = [], offsets = [], pos = 0;
      var push = function (x) { var u = typeof x === 'string' ? bytesOf(x) : x; chunks.push(u); pos += u.length; };
      push('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n');
      var nFonts = Object.keys(FONTS).length, firstPage = 3 + nFonts + 1; // 1 catalog, 2 pages, fonts, info
      var obj = function (n, body) { offsets[n] = pos; push(n + ' 0 obj\n'); if (typeof body === 'string') push(body); else body(); push('\nendobj\n'); };
      var kids = self.pages.map(function (_, i) { return (firstPage + 2 * i) + ' 0 R'; }).join(' ');
      obj(1, '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /DisplayDocTitle true >> >>');
      obj(2, '<< /Type /Pages /Kids [' + kids + '] /Count ' + self.pages.length + ' >>');
      var fontRes = Object.keys(FONTS).map(function (k, i) {
        obj(3 + i, '<< /Type /Font /Subtype /Type1 /BaseFont /' + FONTS[k] + ' /Encoding /WinAnsiEncoding >>');
        return '/' + FKEYS[k] + ' ' + (3 + i) + ' 0 R';
      }).join(' ');
      var info = 3 + nFonts, m = self.meta;
      obj(info, '<< /Title ' + infoStr(m.title || 'QuantSkill report') + ' /Author ' + infoStr(m.author || '') +
        ' /Subject ' + infoStr(m.subject || '') + ' /Creator ' + infoStr('QuantSkill ' + QS.version) +
        ' /Producer ' + infoStr('QuantSkill PDF writer') + ' /CreationDate ' + pdfStr(encode(pdfDate(new Date()))) + ' >>');
      self.pages.forEach(function (p, i) {
        var pn = firstPage + 2 * i, cn = pn + 1, data = zs[i] || contents[i];
        obj(pn, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + f(self.W) + ' ' + f(self.H) + '] /Resources << /Font << ' + fontRes + ' >> >> /Contents ' + cn + ' 0 R >>');
        obj(cn, function () {
          push('<< /Length ' + data.length + (zs[i] ? ' /Filter /FlateDecode' : '') + ' >>\nstream\n');
          push(data); push('\nendstream');
        });
      });
      var n = firstPage + 2 * self.pages.length, xref = pos;
      var x = 'xref\n0 ' + n + '\n0000000000 65535 f \n';
      for (var k = 1; k < n; k++) x += ('0000000000' + offsets[k]).slice(-10) + ' 00000 n \n';
      push(x + 'trailer\n<< /Size ' + n + ' /Root 1 0 R /Info ' + info + ' 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
      return new Blob(chunks, { type: 'application/pdf' });
    });
  };

  PDF.encode = encode;
  return PDF;
})();

/* ---- 51-reports.js ---- */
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

/* ---- 60-app.js ---- */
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

/* ---- 61-landing.js ---- */
/* ==========================================================================
   61-landing.js: the Apple-style product page
   ========================================================================== */
QS.views.landing = function (ctx) {
  'use strict';
  var h = ctx.h, U = ctx.U, E = ctx.E, bank = ctx.bank, S = ctx.S;
  var stats = bank.stats();
  var cats = bank.categories;
  var groups = bank.groups();
  var NUMBERS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen'];
  var areaWord = (NUMBERS[cats.length] || String(cats.length)) + ' area' + (cats.length === 1 ? '' : 's');
  var eyebrow = 'Team skills assessment · ' + (groups.length > 1
    ? groups.map(function (g) { return g.name.split(/\s*&\s*|\s+/)[0]; }).join(' · ')
    : cats.map(function (c) { return c.short; }).join(' · '));
  var minPerArea = Math.max(1, Math.round(E.LENGTHS.standard.perCat * 0.6));
  var cleanups = [];
  var inProgress = U.store.get('session', null);
  if (inProgress && (inProgress.finishedAt || inProgress.bankVersion !== bank.version)) inProgress = inProgress.finishedAt ? null : inProgress;
  var history = U.store.get('history', []);
  var latest = history.length ? E.upgradeResult(history[history.length - 1]) : null;

  // ------------------------------------------------------------------ hero
  var orbit = h('div.qs-orbit' + (cats.length > 8 ? '.is-dense' : ''), { 'aria-hidden': 'true' }, cats.map(function (c, i) {
    return h('div.qs-orbit-slot', { style: { '--i': i, '--n': cats.length } },
      h('div.qs-orbit-tile', { style: ctx.catStyle(c) }, ctx.catIcon(c.id), h('span', c.short)));
  }));
  var hero = h('section.qs-hero',
    h('div.qs-hero-copy',
      h('div.qs-eyebrow.qs-reveal', h('span.qs-dot'), eyebrow),
      h('h1.qs-display.qs-reveal', h('span', 'Skills,'), h('span.qs-grad', 'measured.')),
      h('p.qs-lede.qs-reveal', 'Self-reported skill levels are generous, so a "4 out of 5" doesn\'t tell you much. QuantSkill measures what people can actually do, with adaptive questions, confidence stakes and a report for every skill area.'),
      h('div.qs-cta.qs-reveal',
        ctx.btn('Start assessment', { kind: 'primary', size: 'lg', icon: 'arrow', iconRight: true, magnetic: true, onClick: function () { ctx.go('assess'); } }),
        ctx.btn('Run an interview', { kind: 'ghost', size: 'lg', icon: 'mic', onClick: function () { ctx.go('interview'); } })),
      ctx.transport.persistent ? h('button.qs-linkbtn.qs-reveal', { type: 'button', onclick: function () { QS.assess.resumeDialog(ctx); } },
        U.svg(QS.icons.redo), 'Continue on another device') : null,
      inProgress ? h('button.qs-resume.qs-reveal', { type: 'button', onclick: function () { ctx.go(inProgress.selfRatingsLocked ? 'quiz' : 'calibrate'); } },
        h('span.qs-resume-pulse'),
        h('span', h('strong', 'Resume your assessment'), h('small', (inProgress.user && inProgress.user.name ? inProgress.user.name + ' · ' : '') + inProgress.responses.length + ' answered · started ' + U.fmtDateTime(inProgress.startedAt))),
        U.svg(QS.icons.arrow)) : null,
      latest ? h('button.qs-resume.is-muted.qs-reveal', { type: 'button', onclick: function () { S.lastResult = latest; ctx.go('results'); } },
        U.svg(QS.icons.doc),
        h('span', h('strong', 'Your last result'), h('small', (latest.session.user.name || '') + ' · ' + U.fmtDate(latest.session.finishedAt) + ' · overall ' + ctx.fmtScore(latest.summary.overall.score) + ' / 10')),
        U.svg(QS.icons.arrow)) : null),
    h('div.qs-hero-visual', orbit, h('div.qs-hero-glow')));

  // ------------------------------------------------------------ story (sticky)
  // Illustrative profile: the original six-area shape, repeated with small variations for larger banks.
  // (on the 0-10 scale)
  var SELF0 = [8.8, 8.2, 8.6, 7.8, 9.0, 8.4], MEAS0 = [5.6, 3.8, 5.0, 3.2, 5.2, 6.4];
  var demoSelf = cats.map(function (_, i) { return Math.round((SELF0[i % 6] - 0.2 * Math.floor(i / 6)) * 10) / 10; });
  var demoMeas = cats.map(function (_, i) { return Math.round((MEAS0[(i + Math.floor(i / 6)) % 6] + 0.4 * Math.floor(i / 6)) * 10) / 10; });
  var demoGap = E.mean(demoSelf.map(function (v, i) { return v - demoMeas[i]; }));
  var radar = QS.fx.radar({
    axes: cats.map(function (c) { return { label: c.short, color: c.color }; }), max: 10, size: 460, animate: false,
    ariaLabel: 'Illustration: self-reported versus measured skill levels',
    series: [
      { id: 'ghost', values: demoSelf, color: '#8e8e93', dashed: true, fill: false },
      { id: 'main', values: demoSelf, color: '#0a84ff' }
    ]
  });
  var steps = [
    ['Everyone is an eight.', 'Ask people to rate themselves and the profile is big, round and flattering. It is also mostly noise.'],
    ['Then we measured.', 'Adaptive questions find each person\'s real level in every area, with a margin of error.'],
    ['The gap is the insight.', 'The distance between belief and evidence shows exactly where to coach, hire and pair.']
  ];
  var stepEls = steps.map(function (s, i) { return h('div.qs-story-step', { 'data-i': i }, h('h3', s[0]), h('p', s[1])); });
  var gapLabel = h('div.qs-story-gap', h('span', 'average gap'), h('strong', '+' + demoGap.toFixed(1)), h('em', 'points out of 10'));
  var story = h('section.qs-story', { 'aria-label': 'Why measure' },
    h('div.qs-story-sticky',
      h('div.qs-story-text', h('div.qs-eyebrow', 'The problem'), stepEls),
      h('div.qs-story-visual', radar, gapLabel, h('div.qs-story-legend', h('span.is-self', 'Self-reported'), h('span.is-meas', 'Measured'), h('small', 'Illustrative data')))));
  var onScroll = function () {
    var r = story.getBoundingClientRect(), vh = window.innerHeight;
    var p = U.clamp(-r.top / Math.max(1, r.height - vh), 0, 1);
    var idx = p < 0.3 ? 0 : p < 0.62 ? 1 : 2;
    stepEls.forEach(function (e, i) { e.classList.toggle('is-active', i === idx); e.classList.toggle('is-past', i < idx); });
    var t = U.easeInOut(U.clamp((p - 0.22) / 0.4, 0, 1));
    radar.qsSet('main', demoSelf.map(function (v, i) { return U.lerp(v, demoMeas[i], t); }));
    story.style.setProperty('--p', p.toFixed(3));
    gapLabel.classList.toggle('is-on', p > 0.66);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  cleanups.push(function () { window.removeEventListener('scroll', onScroll); });

  // ---------------------------------------------------------------- bento
  var lastByCat = {};
  if (latest) latest.summary.categories.forEach(function (c) { lastByCat[c.id] = c; });
  function bentoCard(c, i) {
    var st = stats.byCat[c.id], last = lastByCat[c.id];
    var card = h('button.qs-bento-card.qs-reveal', { type: 'button', style: Object.assign(ctx.catStyle(c), { transitionDelay: (i * 60) + 'ms' }),
      onclick: function () { U.store.set('preselect', [c.id]); ctx.go('assess'); }, 'aria-label': 'Assess ' + c.label },
      h('div.qs-bento-glow'),
      h('div.qs-bento-icon', ctx.catIcon(c.id)),
      h('div.qs-bento-body',
        h('h3', c.label),
        h('p', c.tagline),
        h('div.qs-bento-meta', h('span', st.auto + ' scored questions'), h('span', st.topics + ' topics'), st.starter ? h('span.is-starter', 'starter set') : null)),
      last ? h('div.qs-bento-level', h('small', 'Your score'), h('strong', ctx.fmtScore(last.score) + ' / 10')) : h('div.qs-bento-go', U.svg(QS.icons.arrow)));
    return QS.fx.tilt(card, 6);
  }
  // One grid per group (e.g. Programming & Engineering / Clinical & Regulatory / Collaboration).
  var bento = groups.length > 1
    ? h('div.qs-bento-groups', groups.map(function (g) {
      return h('div.qs-bento-group',
        h('div.qs-bento-group-head.qs-reveal', h('h3', g.name), h('span', g.cats.length + ' area' + (g.cats.length === 1 ? '' : 's'))),
        h('div.qs-bento', g.cats.map(bentoCard)));
    }))
    : h('div.qs-bento', cats.map(bentoCard));

  // ---------------------------------------------------------------- how
  var how = h('div.qs-steps', [
    ['01', 'Predict', 'Rate yourself from 0 to 10 against concrete level descriptions before you see a single question. Be honest: the gap is part of your result.', 'mirror'],
    ['02', 'Prove', 'Answer adaptive questions and multi-step scenarios (merge conflicts, cryptic errors, outdated instructions) that get harder as you succeed. Lock in every answer with a confidence stake.', 'bolt'],
    ['03', 'Report', 'Get a score out of 10 with a margin of error for each area, a problem-solving score, topic-level feedback and a PDF report by skill category.', 'doc']
  ].map(function (s, i) {
    return h('div.qs-step.qs-reveal', { style: { transitionDelay: (i * 90) + 'ms' } },
      h('div.qs-step-num', s[0]), h('div.qs-step-icon', U.svg(QS.icons[s[3]])), h('h3', s[1]), h('p', s[2]));
  }));

  // -------------------------------------------------------------- stakes demo
  var demoOut = h('div.qs-stake-demo-out');
  var demoState = { conf: 'high', right: true };
  var paintDemo = function () {
    var c = E.CONF[demoState.conf], xpv = E.xpFor(demoState.right ? 1 : 0, demoState.conf, 'Moderate', 0);
    U.clear(demoOut).appendChild(h('div.qs-stake-demo-xp' + (xpv >= 0 ? '.is-pos' : '.is-neg'), (xpv > 0 ? '+' : '') + xpv + ' XP'));
    demoOut.appendChild(h('p', (demoState.right ? 'Right' : 'Wrong') + ' with "' + c.label + '" on a Moderate question. ' +
      (demoState.conf === 'high' && !demoState.right ? 'Overconfidence hurts. That\'s the point.' : demoState.conf === 'low' && demoState.right ? 'Safe, but you left points on the table.' : 'Say how sure you really are.')));
    U.$$('.qs-seg button', demoWrap).forEach(function (b) { b.classList.toggle('is-on', b.dataset.v === demoState.conf || b.dataset.r === String(demoState.right)); });
  };
  var demoWrap = h('div.qs-stake-demo.qs-reveal',
    h('div.qs-seg', ['low', 'mid', 'high'].map(function (k) {
      return h('button', { type: 'button', 'data-v': k, onclick: function () { demoState.conf = k; paintDemo(); QS.fx.sound.play('select'); } }, E.CONF[k].label + ' ' + E.CONF[k].short);
    })),
    h('div.qs-seg.is-small',
      h('button', { type: 'button', 'data-r': 'true', onclick: function () { demoState.right = true; paintDemo(); } }, 'If right'),
      h('button', { type: 'button', 'data-r': 'false', onclick: function () { demoState.right = false; paintDemo(); } }, 'If wrong')),
    demoOut);
  paintDemo();

  // ------------------------------------------------------------- numbers
  var nums = [[stats.auto, 'auto-scored questions'], [stats.open, 'interview questions'], [cats.length, 'skill areas'], [stats.topics, 'topics covered']];
  var numbers = h('div.qs-numbers', nums.map(function (n) {
    var v = h('strong', '0');
    var el = h('div.qs-number.qs-reveal', v, h('span', n[1]));
    el.qsOnReveal = function () { QS.fx.countUp(v, n[0], 1400); };
    return el;
  }));

  // --------------------------------------------------------------- modes
  var modes = h('div.qs-modes', [
    ['html', 'Standalone HTML', 'One file, works offline. Email it, host it anywhere, open it in any browser.', 'doc'],
    ['quarto', 'Quarto', 'Embedded in a Quarto document. Publish to Connect, Quarto Pub or your docs site.', 'sparkle'],
    ['shiny', 'Shiny', 'Answer keys stay on the server, every answer is graded and archived server-side and the team dashboard is live.', 'lock']
  ].map(function (m) {
    return h('div.qs-mode.qs-reveal' + (S.mode === m[0] ? '.is-current' : ''), U.svg(QS.icons[m[3]]), h('h4', m[1]), h('p', m[2]), S.mode === m[0] ? h('span.qs-chip.is-good', 'You are here') : null);
  }));

  var el = h('div.qs-landing',
    hero,
    story,
    ctx.section('is-center', [h('div.qs-eyebrow.qs-reveal', areaWord), h('h2.qs-h2.qs-reveal', 'One profile.', h('br'), h('span.qs-muted', 'Every skill that matters here.')), bento]),
    ctx.section('is-center', [h('div.qs-eyebrow.qs-reveal', 'How it works'), h('h2.qs-h2.qs-reveal', 'Predict. Prove. Report.'), how]),
    ctx.section('is-split', [
      h('div.qs-split-copy',
        h('div.qs-eyebrow.qs-reveal', 'Confidence stakes'),
        h('h2.qs-h2.qs-reveal', 'Put points on it.'),
        h('p.qs-lede.qs-reveal', 'Every answer is locked in with a stake. Certain and right earns the most, and certain and wrong costs the most. It turns overconfidence into something you can see and measure, and it makes the game more fun.')),
      demoWrap]),
    ctx.section('is-center.is-tight', [numbers]),
    ctx.section('is-center', [h('div.qs-eyebrow.qs-reveal', 'Runs anywhere'), h('h2.qs-h2.qs-reveal', 'One app. Three ways to ship it.'), modes]),
    ctx.section('is-center.is-final', [
      h('h2.qs-display.is-small.qs-reveal', 'Ready to find out?'),
      h('p.qs-lede.qs-reveal', 'About ' + minPerArea + ' minutes per skill area on the standard length: pick the areas that matter for your role. Progress is saved automatically.'),
      h('div.qs-cta.is-center.qs-reveal', ctx.btn('Start assessment', { kind: 'primary', size: 'lg', icon: 'arrow', iconRight: true, magnetic: true, onClick: function () { ctx.go('assess'); } }))
    ]));

  return {
    el: el,
    mount: function () { onScroll(); },
    destroy: function () { cleanups.forEach(function (f) { f(); }); }
  };
};

/* ---- 62-assess.js ---- */
/* ==========================================================================
   62-assess.js: assessment flow: setup -> self-rating -> quiz -> results
   ========================================================================== */
(function () {
  'use strict';
  var U = QS.util, h = U.h, E = QS.engine;
  var SCHEMA = 'quantskill/result@2';   // @2: scores on the 0-10 scale (v2.3)

  // ----------------------------------------------------------- session I/O
  function loadSession(bank) {
    var s = U.store.get('session', null);
    if (!s || s.finishedAt) return null;
    s.cats = s.cats.filter(function (c) { return bank.cat[c]; });
    // sessions started before v2.3 rated themselves 1-5; the scale is now 0-10
    if (s.selfScale !== 10) {
      Object.keys(s.selfRatings || {}).forEach(function (k) { s.selfRatings[k] = E.legacySelf(s.selfRatings[k]); });
      s.selfScale = 10;
    }
    return s;
  }
  function saveSession(s) { U.store.set('session', s); }
  function respsIn(s, cat) { return s.responses.filter(function (r) { return r.cat === cat; }); }

  function stepLabel(k) { return 'Step ' + (k + 1) + ': '; }
  function answerText(item, resp) {
    if (item.type === 'scenario') {
      var ch = (resp && resp.steps) || [];
      return (item.steps || []).map(function (st, k) {
        return stepLabel(k) + (ch[k] === undefined || ch[k] === null || ch[k] < 0 ? "I don't know" : st.options[ch[k]]);
      }).join('\n');
    }
    if (!resp || resp.dontKnow) return "I don't know";
    var o = item.options;
    if (item.type === 'multi') return (resp.choices || []).map(function (i) { return o[i]; }).join('; ') || '(nothing selected)';
    if (item.type === 'order') return (resp.order || []).map(function (i) { return o[i]; }).join('  →  ');
    return o[resp.choice];
  }
  function correctText(item, g) {
    if (item.type === 'scenario') {
      return (g.answer || []).map(function (key, k) { var st = item.steps[k] || { options: [] }; return stepLabel(k) + st.options[key.best]; }).join('\n');
    }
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
  // ------------------------------------------------------- server persistence
  var CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function newResumeCode() {
    var c = '', a = new Uint32Array(8);
    (window.crypto || {}).getRandomValues ? window.crypto.getRandomValues(a) : a.forEach(function (_, i) { a[i] = Math.floor(Math.random() * 1e9); });
    for (var i = 0; i < 8; i++) c += CODE_ALPHABET.charAt(a[i] % CODE_ALPHABET.length);
    return c.slice(0, 4) + '-' + c.slice(4);
  }
  /** Add answers the server graded but this copy of the session does not know (e.g. after a device switch). */
  function reconcile(bank, s, graded) {
    var known = {}, added = 0;
    s.responses.forEach(function (r) { known[r.itemId] = 1; });
    (graded || []).forEach(function (g) {
      var it = bank.byId[g.itemId];
      if (!it || known[g.itemId]) return;
      var sc = +g.score || 0;
      s.responses.push({ itemId: it.id, cat: it.cat, topic: it.topic, difficulty: it.difficulty, type: it.type, a: it.a, b: it.b, c: it.c,
        response: null, score: sc, correct: sc >= 0.999, partial: sc > 0 && sc < 0.999, confidence: g.confidence || 'none', xp: 0,
        timeMs: +g.timeMs || 0, at: Date.now(), prompt: it.prompt, code: it.code || '', lang: it.lang,
        yourAnswer: '(answer recorded on the server before the connection was lost)', correctAnswer: '', explanation: it.explanation || '', recovered: true });
      if (s.current && s.current.itemId === it.id) s.current = null;
      known[g.itemId] = 1; added++;
    });
    return added;
  }
  var attached = {};
  /** Once per page load: tell the server this browser continues session s (restores server-side state). */
  function attachOnce(ctx, s) {
    if (!ctx.transport.persistent || attached[s.id]) return Promise.resolve(null);
    return ctx.transport.attach(s).then(function (d) {
      attached[s.id] = true;
      if (d && d.resumeCode) s.resumeCode = d.resumeCode;
      var n = reconcile(ctx.bank, s, d && d.graded);
      saveSession(s);
      if (n) QS.ui.toast(n + ' answer' + (n === 1 ? '' : 's') + ' restored from the server', 'good');
      return d;
    });
  }
  /** Resume an assessment started elsewhere (Shiny mode): enter the resume code. */
  function resumeDialog(ctx) {
    var input = h('input.qs-input.qs-code-input', { type: 'text', placeholder: 'XXXX-XXXX', maxlength: 9, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Resume code' });
    var err = h('p.qs-form-error', { role: 'alert' });
    var goBtn = ctx.btn('Continue', { kind: 'primary', icon: 'arrow', iconRight: true, onClick: submit });
    var m = QS.ui.modal(h('div.qs-modal-body',
      h('h3', 'Continue on this device'),
      h('p', 'Enter the resume code of your assessment. You will find it in the pause menu and behind the "Saved" indicator during the test.'),
      input, err,
      h('div.qs-modal-actions', ctx.btn('Cancel', { kind: 'ghost', onClick: function () { m.close(); } }), goBtn)));
    input.addEventListener('input', function () {
      var v = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      input.value = v.length > 4 ? v.slice(0, 4) + '-' + v.slice(4) : v;
    });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
    setTimeout(function () { input.focus(); }, 120);
    function submit() {
      if (input.value.replace(/-/g, '').length !== 8) { err.textContent = 'The code has 8 characters, e.g. K7QM-2DXP.'; return; }
      goBtn.disabled = true; goBtn.classList.add('is-loading'); err.textContent = '';
      ctx.transport.resume(input.value).then(function (d) {
        var snap = typeof d.snapshot === 'string' ? JSON.parse(d.snapshot) : d.snapshot;
        var n = reconcile(ctx.bank, snap, d.graded);
        if (d.resumeCode) snap.resumeCode = d.resumeCode;
        U.store.set('session', snap);
        attached[snap.id] = true;
        m.close();
        QS.ui.toast('Welcome back' + (snap.user && snap.user.name ? ', ' + snap.user.name : '') + '. ' + snap.responses.length + ' answers restored' + (n ? ' (' + n + ' from the server log)' : '') + '.', 'good', 5000);
        ctx.go(snap.selfRatingsLocked ? 'quiz' : 'calibrate');
      }, function (e) {
        err.textContent = e.message; goBtn.disabled = false; goBtn.classList.remove('is-loading');
      });
    }
    return m;
  }

  QS.assess = { loadSession: loadSession, answerText: answerText, correctText: correctText, newResumeCode: newResumeCode,
    reconcile: reconcile, attached: attached, resumeDialog: resumeDialog };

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

    var pickBtns = {}, groups = bank.groups();
    function pickBtn(c) {
      var st = stats.byCat[c.id];
      var b = h('button.qs-pick', { type: 'button', style: ctx.catStyle(c), 'aria-pressed': String(sel[c.id]) },
        h('span.qs-pick-check', U.svg(QS.icons.check)),
        h('span.qs-pick-icon', ctx.catIcon(c.id)),
        h('span.qs-pick-label', c.label),
        h('span.qs-pick-meta', st.auto + ' questions · ' + st.topics + ' topics' + (st.starter ? ' · starter set' : '')));
      b.addEventListener('click', function () { sel[c.id] = !sel[c.id]; b.setAttribute('aria-pressed', String(sel[c.id])); QS.fx.sound.play('select'); paint(); });
      pickBtns[c.id] = b;
      return b;
    }
    // Quick selection by group (only when the bank defines more than one group).
    function setSel(ids) {
      cats.forEach(function (c) { sel[c.id] = ids.indexOf(c.id) >= 0; pickBtns[c.id].setAttribute('aria-pressed', String(sel[c.id])); });
      QS.fx.sound.play('select'); paint();
    }
    var presetDefs = groups.length > 1 ? [['All areas', cats]].concat(groups.map(function (g) { return [g.name, g.cats]; })) : [];
    var presetBtns = presetDefs.map(function (p) {
      var ids = p[1].map(function (c) { return c.id; });
      var b = h('button.qs-preset', { type: 'button', onclick: function () { setSel(ids); } }, p[0]);
      b.qsIds = ids;
      return b;
    });
    var presets = presetBtns.length ? h('div.qs-pick-presets', h('span', 'Quick select'), presetBtns,
      h('button.qs-preset.is-ghost', { type: 'button', onclick: function () { setSel([]); } }, 'Clear')) : null;
    var catGrid = groups.length > 1
      ? h('div.qs-pick-groups', groups.map(function (g) {
        return h('div.qs-pick-group', h('h4.qs-pick-group-head', g.name), h('div.qs-pick-grid', g.cats.map(pickBtn)));
      }))
      : h('div.qs-pick-grid', cats.map(pickBtn));
    var lenSeg = h('div.qs-seg.is-lg', Object.keys(E.LENGTHS).map(function (k) {
      var L = E.LENGTHS[k];
      return h('button', { type: 'button', 'data-v': k, onclick: function () { len = k; U.store.set('length', k); paint(); } },
        h('strong', L.label), h('small', L.perCat + ' per area · ' + L.blurb));
    }));
    function paint() {
      var n = cats.filter(function (c) { return sel[c.id]; }).length, per = E.LENGTHS[len].perCat;
      presetBtns.forEach(function (b) {
        b.classList.toggle('is-on', cats.every(function (c) { return !!sel[c.id] === (b.qsIds.indexOf(c.id) >= 0); }));
      });
      U.$$('button', lenSeg).forEach(function (b) { b.classList.toggle('is-on', b.dataset.v === len); });
      var mins = Math.max(1, Math.round(n * per * 0.6));
      U.clear(summary).appendChild(n ? h('span', h('strong', (n * per) + ' questions'), ' across ' + n + ' area' + (n === 1 ? '' : 's') + ' · about ' + mins + ' minute' + (mins === 1 ? '' : 's'))
        : h('span.qs-muted', 'Choose at least one skill area.'));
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
        cats: chosen, length: len, perCat: E.LENGTHS[len].perCat, selfRatings: {}, selfScale: 10, selfRatingsLocked: false,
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
        ctx.transport.persistent ? h('button.qs-linkbtn.qs-reveal', { type: 'button', onclick: function () { resumeDialog(ctx); } },
          U.svg(QS.icons.redo), 'Started on another device? Continue with your resume code') : null,
        h('p.qs-lede.qs-reveal', 'Choose the skill areas to measure. Questions adapt to you: they get harder as you get them right, so nobody gets a perfect score by accident.')),
      h('div.qs-card.qs-form.qs-reveal',
        h('label.qs-field', h('span', 'Name'), name),
        h('label.qs-field', h('span', 'Email / ID'), email),
        h('label.qs-field', h('span', 'Team'), team)),
      h('h3.qs-h3.qs-reveal', 'Skill areas'),
      presets ? h('div.qs-reveal', presets) : null,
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
      var isSet = function (v) { return v !== null && v !== undefined; };
      // 0-10: each pair of numbers is a level band (0-1 Novice ... 8-10 Expert) with its description
      var seg = h('div.qs-rate-seg.is-10', { role: 'radiogroup', 'aria-label': 'Self-rating for ' + c.label + ' on a 0 to 10 scale' },
        Array.apply(null, Array(11)).map(function (_, v) {
          var bnd = E.band(v);
          var b = h('button.is-band-' + bnd.n, { type: 'button', role: 'radio', 'data-v': v, 'aria-checked': String(s.selfRatings[cid] === v), title: bnd.name },
            h('strong', String(v)), h('small', v % 2 ? '' : bnd.name));
          b.addEventListener('mouseenter', function () { showDesc(v, true); });
          b.addEventListener('focus', function () { showDesc(v, true); });
          b.addEventListener('mouseleave', function () { showDesc(s.selfRatings[cid]); });
          b.addEventListener('click', function () {
            s.selfRatings[cid] = v; s.selfScale = 10; saveSession(s); QS.fx.sound.play('select'); QS.fx.haptic();
            U.$$('button', seg).forEach(function (x) { x.setAttribute('aria-checked', String(+x.dataset.v === v)); });
            card.classList.add('is-done'); showDesc(v); check();
          });
          return b;
        }));
      function showDesc(v, preview) {
        U.clear(desc);
        if (!isSet(v)) { desc.appendChild(h('span.qs-muted', 'Hover or tap a number to see what it means.')); return; }
        var bnd = E.band(v);
        desc.appendChild(h('span.qs-rate-desc-lv' + (preview ? '.is-preview' : ''), v + ' / 10 · ' + bnd.name));
        desc.appendChild(h('span', c.levels[bnd.n - 1] || ''));
      }
      var card = h('div.qs-rate-card.qs-reveal' + (isSet(s.selfRatings[cid]) ? '.is-done' : ''), { style: Object.assign(ctx.catStyle(c), { transitionDelay: (i * 50) + 'ms' }) },
        h('div.qs-rate-head', h('span.qs-rate-icon', ctx.catIcon(cid)), h('div', h('h3', c.label), h('p', c.tagline)), h('span.qs-rate-check', U.svg(QS.icons.check))),
        seg, desc);
      showDesc(s.selfRatings[cid]);
      return card;
    });
    function check() { lock.disabled = s.cats.some(function (c) { var v = s.selfRatings[c]; return v === null || v === undefined; }); }
    function lockIn() {
      s.selfRatingsLocked = true; s.ratedAt = Date.now();
      if (ctx.transport.persistent && !s.resumeCode) s.resumeCode = newResumeCode();
      saveSession(s);
      QS.fx.sound.play('streak');
      if (!ctx.transport.persistent) return ctx.go('quiz');
      lock.disabled = true; lock.classList.add('is-loading');
      ctx.transport.startSession(s).then(function (d) {
        attached[s.id] = true;
        if (d && d.resumeCode) { s.resumeCode = d.resumeCode; saveSession(s); }
        QS.ui.toast('Saved on the server. Resume code ' + s.resumeCode, 'good', 4500);
      }, function () {
        QS.ui.toast('Could not reach the server; your answers are still saved in this browser.', 'bad', 5000);
      }).then(function () { ctx.go('quiz'); });
    }
    check();
    var el = h('div.qs-page.qs-calibrate',
      h('header.qs-page-head',
        h('div.qs-eyebrow.qs-reveal', 'Step 1 of 2 · Predict'),
        h('h1.qs-h1.qs-reveal', 'Before we measure, predict.'),
        h('p.qs-lede.qs-reveal', 'Rate yourself from 0 to 10 in each area. Every two points is a level with a concrete description: pick the number that matches what you can do today, on your own and without looking things up. Ratings are locked once you start, and the gap between prediction and measurement is part of your result.')),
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
    var xpEl, streakEl, saveEl;
    var saveState = T.persistent ? (T.online === false ? 'offline' : 'saved') : 'device';
    function saveLabel() { return { saving: 'Saving…', saved: 'Saved', offline: 'Offline', device: 'Saved on device', error: 'Not saved' }[saveState]; }
    function setSave(st) {
      saveState = st;
      if (saveEl) { saveEl.className = 'qs-save is-' + st; var l = saveEl.querySelector('[data-save-label]'); if (l) l.textContent = saveLabel(); }
    }
    function checkpoint() {
      if (!T.persistent) return;
      setSave('saving');
      T.checkpoint(s).then(function () { setSave('saved'); }, function () { setSave(T.online === false ? 'offline' : 'error'); });
    }
    function codeBlock() {
      return s.resumeCode ? h('div.qs-resume-code', h('small', 'Resume code'), h('strong', s.resumeCode),
        h('span', 'Use it in the app on any device ("Continue on another device").')) : null;
    }
    function showSaved() {
      var m = QS.ui.modal(h('div.qs-modal-body',
        h('h3', T.persistent ? (saveState === 'offline' ? 'You are offline' : 'Your progress is saved') : 'Saved on this device'),
        h('p', T.persistent
          ? 'Every answer is graded and stored on the server as soon as you lock it in, and a copy is kept in this browser. If the connection drops or you close the page, reload and press Resume: nothing is lost.'
          : 'Your progress is kept in this browser. Come back any time on this device and press Resume on the home page.'),
        codeBlock(),
        h('div.qs-modal-actions', ctx.btn('OK', { kind: 'primary', onClick: function () { m.close(); } }))));
    }
    var offs = [];
    offs.push(T.on('offline', function () { setSave('offline'); }));
    offs.push(T.on('online', function () {
      setSave('saving');
      attached[s.id] = false;
      attachOnce(ctx, s).then(function () { setSave('saved'); }, function () { setSave('error'); });
    }));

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
          saveEl = h('button.qs-save.is-' + saveState, { type: 'button', title: 'Progress saving', onclick: showSaved },
            h('i'), h('span', { 'data-save-label': '' }, saveLabel())),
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
        item = E.selectNext(pool, rs, U.mulberry32(s.seed + s.responses.length * 7919), { prefer: preferFor(rs, pool) });
        if (!item) return interstitial(c); // bank exhausted
        var rng = U.mulberry32(s.seed ^ U.hashStr(item.id));
        var shuffleOf = function (n) { return U.shuffle(Array.apply(null, Array(n)).map(function (_, i) { return i; }), rng); };
        var order = shuffleOf(item.options.length);
        if (item.type === 'order') { var tries = 0; while (order.every(function (v, i) { return v === i; }) && tries++ < 10) order = shuffleOf(order.length); }
        s.current = { cat: c.id, itemId: item.id, order: order, shownAt: Date.now() };
        if (item.type === 'scenario') {
          s.current.stepOrders = item.steps.map(function (st) { return shuffleOf(st.options.length); });
          s.current.stepChoices = [];
        }
        saveSession(s);
      } else if (!s.current.shownAt) { s.current.shownAt = Date.now(); }
      if (item.type === 'scenario') return renderScenario(item);
      renderQuestion(item);
    }

    /**
     * Problem solving is part of every area: half-way through an area a multi-step scenario is preferred
     * (when the area has one), and the last question is a problem-solving item if none was asked yet.
     */
    function preferFor(rs, pool) {
      var asked = rs.filter(function (r) { var it = bank.byId[r.itemId]; return it && it.ps; }).length;
      var k = rs.length, mid = Math.floor(s.perCat / 2);
      var hasScenario = pool.some(function (it) { return it.type === 'scenario'; });
      if (k === mid && hasScenario && !rs.some(function (r) { return r.type === 'scenario'; })) return function (it) { return it.type === 'scenario'; };
      if (!asked && (k === mid || k === s.perCat - 1)) return function (it) { return !!it.ps; };
      return null;
    }

    // ------------------------------------------------------------ scenarios
    // A scenario unfolds step by step: each decision is locked before the situation moves on, and the
    // confidence stake for the whole scenario is placed on the last step. Scored as the mean of the steps.
    function renderScenario(item) {
      paintTop();
      var sc = s.current, k = sc.stepChoices.length, n = item.steps.length, st = item.steps[k];
      cur = { item: item, scenario: true, step: k, sel: null, order: sc.stepOrders[k].slice(), graded: false, busy: false };
      var done = item.steps.slice(0, k).map(function (p, j) {
        var ch = sc.stepChoices[j];
        return h('li.qs-scn-done',
          h('span.qs-scn-n', String(j + 1)),
          h('div', h('p', { html: U.md(p.prompt) }), h('small', 'You chose: ', h('span', { html: U.md(ch >= 0 ? p.options[ch] : "I don't know") }))));
      });
      var opts = h('div.qs-options', { role: 'radiogroup' }, cur.order.map(function (oi, j) {
        var b = h('button.qs-option', { type: 'button', 'data-oi': oi, role: 'radio', 'aria-checked': 'false', style: { '--k': j } },
          h('span.qs-option-key', String.fromCharCode(65 + j)),
          h('span.qs-option-text', { html: U.md(st.options[oi]) }),
          h('span.qs-option-mark'));
        b.addEventListener('click', function () { choose(oi); });
        return b;
      }));
      var card = h('article.qs-qcard.is-scenario', { 'aria-live': 'polite' },
        h('div.qs-qmeta',
          h('span.qs-diff.is-' + item.difficulty.toLowerCase(), item.difficulty),
          h('span', item.topic),
          h('span.qs-chip.is-mini.is-scn', 'Scenario · step ' + (k + 1) + ' of ' + n)),
        h('div.qs-scn-situation', { html: U.md(item.prompt) }),
        item.code ? h('pre.qs-code.qs-scn-code' + (item.lang === 'log' || item.lang === 'text' ? '.is-wrap' : ''), h('code', { html: U.highlight(item.code, item.lang) })) : null,
        done.length ? h('ol.qs-scn-trail', done) : null,
        h('div.qs-scn-step',
          h('div.qs-scn-step-head', h('span.qs-scn-n.is-now', String(k + 1)), h('h2.qs-qprompt', { html: U.md(st.prompt) })),
          st.code ? h('pre.qs-code' + (st.lang === 'log' ? '.is-wrap' : ''), h('code', { html: U.highlight(st.code, st.lang) })) : null,
          h('div.qs-qhint', U.svg(QS.icons.info), k < n - 1 ? 'Each decision is locked in before the situation moves on.' : 'Last step: your confidence stake covers the whole scenario.'),
          opts));
      U.clear(stage).appendChild(card);
      requestAnimationFrame(function () { card.classList.add('is-in'); });
      if (k < n - 1) renderStepDock(); else renderDock();
    }
    function renderStepDock(keep) {
      var ready = cur.sel !== null;
      if (keep && U.$('.qs-step-next', dock)) { U.$('.qs-step-next', dock).disabled = !ready; return; }
      var nextBtn = ctx.btn('Lock in and continue', { kind: 'primary', icon: 'arrow', iconRight: true, kbd: '↵', disabled: !ready, onClick: function () { lockStep(cur.sel); } });
      nextBtn.classList.add('qs-step-next');
      U.clear(dock).appendChild(h('div.qs-dock-inner.is-step',
        h('div.qs-dock-label', 'Step ' + (cur.step + 1) + ' of ' + cur.item.steps.length, h('small', 'Pick what you would do now. The stake comes at the end.')),
        h('div.qs-step-actions',
          ctx.btn("I don't know", { kind: 'ghost', onClick: function () { lockStep(-1); } }),
          nextBtn)));
    }
    function lockStep(choice) {
      if (!cur || !cur.scenario || cur.busy) return;
      if (choice === null) { QS.ui.toast('Choose an option, or "I don\'t know".'); return; }
      s.current.stepChoices.push(choice);
      saveSession(s); checkpoint();
      QS.fx.sound.play('select');
      renderScenario(cur.item);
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
        item.code ? h('pre.qs-code' + (item.lang === 'log' ? '.is-wrap' : ''), h('code', { html: U.highlight(item.code, item.lang) })) : null,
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
      if (cur.scenario && cur.step < cur.item.steps.length - 1) renderStepDock(true); else renderDock(true);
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
      var it = cur.item, resp = it.type === 'scenario' ? { steps: s.current.stepChoices.concat([conf === 'none' || cur.sel === null ? -1 : cur.sel]) }
        : conf === 'none' ? { dontKnow: true } : it.type === 'multi' ? { choices: cur.sel.slice().sort() } : it.type === 'order' ? { order: cur.order.slice() } : { choice: cur.sel };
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
          prompt: it.prompt, code: it.code || '', lang: it.lang, yourAnswer: answerText(it, resp), correctAnswer: correctText(it, g), explanation: g.explanation || it.explanation || '',
          ps: it.ps || ''
        };
        if (it.type === 'scenario') {
          rec.steps = it.steps.map(function (st, k) {
            var key = (g.answer || [])[k] || {}, ch = resp.steps[k];
            return { prompt: st.prompt, yours: ch >= 0 ? st.options[ch] : "I don't know", best: st.options[key.best],
              score: g.steps ? g.steps[k] : null, explanation: key.explanation || '' };
          });
        }
        s.responses.push(rec);
        s.current = null;
        saveSession(s);
        checkpoint();
        cur.graded = true; cur.busy = false;
        dock.classList.remove('is-busy');
        showFeedback(rec, g, streakBefore);
      }).catch(function (err) {
        cur.busy = false; dock.classList.remove('is-busy');
        QS.ui.toast('Could not grade this answer: ' + err.message + (T.online === false ? ' Your earlier answers are saved; reload the page to continue.' : ' Please try again.'), 'bad', 7000);
      });
    }

    function showFeedback(rec, g, streakBefore) {
      var it = cur.item, ans = g.answer || [], card = U.$('.qs-qcard', stage);
      card.classList.add('is-graded');
      var kind = rec.confidence === 'none' && it.type !== 'scenario' ? 'skip' : rec.score >= 0.999 ? 'good' : rec.score > 0 ? 'part' : 'bad';
      card.classList.add('is-' + kind);
      if (it.type === 'scenario') {
        // replace the step view by a step-by-step debrief
        var rows = rec.steps.map(function (st, k) {
          var sc = st.score === null ? null : Math.round(st.score * 100);
          return h('li.qs-scn-review' + (sc === 100 ? '.is-good' : sc ? '.is-part' : '.is-bad'),
            h('span.qs-scn-n', String(k + 1)),
            h('div',
              h('p', { html: U.md(st.prompt) }),
              h('div.qs-scn-choice', h('small', 'You'), h('span', { html: U.md(st.yours) }), sc === null ? null : h('b', sc + '%')),
              sc === 100 ? null : h('div.qs-scn-choice.is-best', h('small', 'Best'), h('span', { html: U.md(st.best || '') })),
              st.explanation ? h('p.qs-scn-expl', { html: U.md(st.explanation) }) : null));
        });
        var body = U.$('.qs-scn-step', card), trail = U.$('.qs-scn-trail', card);
        if (trail) trail.remove();
        if (body) body.replaceWith(h('ol.qs-scn-trail.is-review', rows));
      } else if (it.type === 'order') {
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
        kind !== 'good' && rec.correctAnswer && it.type !== 'scenario' ? h('div.qs-feedback-ans', h('small', it.type === 'sjt' ? 'Best response' : 'Correct answer'), h('span', { html: U.md(rec.correctAnswer.replace(/ \(best response\)$/, '')) })) : null,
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
      var est = E.eap(rs), score = E.score10(est.theta), lv = E.band(score);
      var lo = E.score10(est.theta - 1.96 * est.se), hi = E.score10(est.theta + 1.96 * est.se);
      var self = s.selfRatings[c.id], hasSelf = self !== null && self !== undefined;
      var gap = hasSelf ? E.round(self - score, 1) : null;
      var isLast = s.catIdx >= s.cats.length - 1;
      var nextCat = isLast ? null : bank.cat[s.cats[s.catIdx + 1]];
      var ring = QS.fx.ring({ value: score * 10, size: 200, stroke: 14, color: '#ffffff', color2: '#ffffff', label: score.toFixed(1), sub: 'out of 10', autoplay: false });
      var lvEl = h('div.qs-inter-level', h('small', 'Measured'), h('strong', lv.name), h('span', score.toFixed(1) + ' / 10 · 95% range ' + lo.toFixed(1) + '–' + hi.toFixed(1)));
      var cmp = hasSelf ? h('div.qs-inter-cmp',
        h('div', h('small', 'You predicted'), h('strong', String(self)), h('span', E.band(self).name)),
        h('div.qs-inter-arrow', U.svg(QS.icons.arrow)),
        h('div', h('small', 'We measured'), h('strong', score.toFixed(1)), h('span', lv.name)),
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
            if (ov.qsLeaving) return;          // a double click must not skip a whole area
            ov.qsLeaving = true;
            ov.classList.remove('is-in'); ov.classList.add('is-out');
            setTimeout(function () { ov.remove(); s.catIdx++; s.current = null; saveSession(s); checkpoint(); next(); }, 380);
          } })));
      U.clear(stage); U.clear(dock);
      el.appendChild(ov);
      requestAnimationFrame(function () {
        ov.classList.add('is-in');
        setTimeout(function () { ring.qsPlay(); }, 350);
        setTimeout(function () { lvEl.classList.add('is-in'); QS.fx.sound.play('levelup'); if (score >= 6 || (hasSelf && score >= self)) QS.fx.confetti({ colors: [c.color, c.color2, '#ffffff'], y: 0.3 }); }, 1300);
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
        h('p', T.persistent
          ? 'Your answers are saved on the server and in this browser. Resume any time from the home page, or on another device with your resume code.'
          : 'Your progress is saved on this device. Resume any time from the home page. Questions you have answered stay answered.'),
        codeBlock(),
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
        var midStep = cur && cur.scenario && cur.step < cur.item.steps.length - 1;
        if (cur && hasSel() && !(e.target && e.target.classList && e.target.classList.contains('qs-option'))) { e.preventDefault(); if (midStep) lockStep(cur.sel); else submit('mid'); }
        return;
      }
      if (!cur || cur.graded || e.metaKey || e.ctrlKey || e.altKey) return;
      var k = e.key.toLowerCase();
      if (cur.scenario && cur.step < cur.item.steps.length - 1) {
        if (k === '0' || k === '?') return lockStep(-1);
        var m = /^[1-6]$/.test(k) ? +k - 1 : /^[a-f]$/.test(k) ? k.charCodeAt(0) - 97 : -1;
        if (m >= 0 && m < cur.order.length) { e.preventDefault(); choose(cur.order[m]); }
        return;
      }
      if (k === 'j') return submit('low');
      if (k === 'k') return submit('mid');
      if (k === 'l') return submit('high');
      if (k === '0' || k === '?') return submit('none');
      if (cur.item.type !== 'order') {
        var n = /^[1-6]$/.test(k) ? +k - 1 : /^[a-f]$/.test(k) ? k.charCodeAt(0) - 97 : -1;
        if (n >= 0 && n < cur.order.length) { e.preventDefault(); choose(cur.scenario || !s.current ? cur.order[n] : s.current.order[n]); }
      }
    }
    document.addEventListener('keydown', onKey);

    return {
      el: el, focus: true,
      mount: function () {
        if (!T.persistent) return next();
        stage.appendChild(h('div.qs-crunch', h('div.qs-crunch-orb'), h('h2', 'Restoring your session…')));
        attachOnce(ctx, s).catch(function () {
          QS.ui.toast('The server could not be reached; continuing with the copy saved in this browser.', 'bad', 5000);
        }).then(function () { next(); });
      },
      destroy: function () { document.removeEventListener('keydown', onKey); offs.forEach(function (f) { f(); }); }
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
    E.upgradeResult(R);                         // results recorded before v2.3 used levels 1-5
    var S = R.summary, sess = R.session, O = S.overall, cats = S.categories;
    var user = sess.user || {};
    var has = function (v) { return v !== null && v !== undefined; };

    var radar = cats.length >= 3 ? QS.fx.radar({
      axes: cats.map(function (c) { var m = bank.cat[c.id] || {}; return { label: m.short || c.id, color: m.color }; }), size: 440, max: 10,
      series: [
        { id: 'self', values: cats.map(function (c) { return has(c.selfRating) ? c.selfRating : 0; }), color: '#8e8e93', dashed: true, fill: false },
        { id: 'meas', values: cats.map(function (c) { return c.score; }), color: '#0a84ff' }
      ]
    }) : null;

    var catCards = cats.map(function (c, i) {
      var m = bank.cat[c.id] || { label: c.id, color: '#0071e3', levels: [] };
      var ring = QS.fx.ring({ value: c.score * 10, size: 96, stroke: 9, color: m.color, color2: m.color2, label: ctx.fmtScore(c.score), sub: '/ 10', autoplay: false });
      var range = h('div.qs-range',
        h('div.qs-range-track', [0, 2, 4, 6, 8, 10].map(function (n) { return h('i', { style: { left: (n * 10) + '%' } }); })),
        h('div.qs-range-band', { style: { left: (c.ciLow * 10) + '%', width: ((c.ciHigh - c.ciLow) * 10) + '%' } }),
        h('div.qs-range-dot', { style: { left: (c.score * 10) + '%' }, title: 'Measured ' + ctx.fmtScore(c.score) }),
        has(c.selfRating) ? h('div.qs-range-self', { style: { left: (c.selfRating * 10) + '%' }, title: 'Self-rating ' + c.selfRating }) : null,
        h('div.qs-range-labels.is-10', [0, 2, 4, 6, 8, 10].map(function (n) { return h('span', String(n)); })));
      var details = h('div.qs-cat-details',
        h('h4', 'By difficulty'),
        QS.fx.bars(E.DIFF_ORDER.map(function (d) { var b = c.byDifficulty[d]; return { label: d, value: b.n ? b.mean : null, note: b.n ? Math.round(b.mean * 100) + '% · ' + b.n : '–', color: { Easy: '#059669', Moderate: '#0284C7', Advanced: '#9333EA' }[d] }; })),
        h('h4', 'By topic'),
        QS.fx.bars(c.byTopic.map(function (t) { return { label: t.key, value: t.mean, note: Math.round(t.mean * 100) + '% · ' + t.n, color: m.color }; })));
      var card = h('article.qs-cat-card.qs-reveal', { style: Object.assign(ctx.catStyle(m), { transitionDelay: (i * 70) + 'ms' }) },
        h('div.qs-cat-card-head',
          h('span.qs-cat-card-icon', ctx.catIcon(c.id)),
          h('div', h('h3', m.label), h('div.qs-cat-card-level', h('strong', ctx.fmtScore(c.score) + ' / 10'), h('span', c.levelName + ' · 95% range ' + ctx.fmtScore(c.ciLow) + '–' + ctx.fmtScore(c.ciHigh)))),
          ring),
        range,
        h('div.qs-cat-card-foot', ctx.gapChip(c.gap), h('span.qs-chip', c.correct + '/' + c.n + ' correct'), h('span.qs-chip', c.calibration.label)),
        h('p.qs-cat-card-desc', m.levels[c.level - 1] || ''),
        h('details.qs-details', h('summary', 'Topic breakdown'), details));
      card.qsOnReveal = function () { ring.qsPlay(120); };
      return card;
    });

    var PS = S.problemSolving;
    var psCard = PS ? h('section.qs-card.qs-ps-card.qs-reveal',
      h('div.qs-ps-head',
        h('div', h('div.qs-eyebrow', 'Problem solving · across all areas'),
          h('h3.qs-h3', ctx.fmtScore(PS.score) + ' / 10 · ' + PS.levelName),
          h('p.qs-muted', 'From the ' + PS.n + ' question' + (PS.n === 1 ? '' : 's') + ' about error messages, ambiguous or outdated instructions, conflicts and troubleshooting, including the multi-step scenarios. 95% range ' + ctx.fmtScore(PS.ciLow) + '–' + ctx.fmtScore(PS.ciHigh) + '. Indicative: it pools questions from different areas.')),
        h('div.qs-ps-score', ctx.fmtScore(PS.score))),
      QS.fx.bars(PS.facets.map(function (f) { return { label: f.label, value: f.mean, note: Math.round(f.mean * 100) + '% · ' + f.n, color: '#0ea5e9' }; }))) : null;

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
          h('div', h('small', 'Overall'), h('strong.qs-grad', O ? ctx.fmtScore(O.score) : '–'), h('span', O ? 'out of 10 · ' + O.levelName : '')),
          S.problemSolving ? h('div', h('small', 'Problem solving'), h('strong', ctx.fmtScore(S.problemSolving.score)), h('span', 'out of 10 · ' + S.problemSolving.n + ' item' + (S.problemSolving.n === 1 ? '' : 's'))) : null,
          h('div', h('small', 'Self vs measured'), h('strong', O && has(O.gapMean) ? (O.gapMean > 0 ? '+' : '') + O.gapMean.toFixed(1) : '–'), h('span', O && has(O.gapMean) ? (O.gapMean >= 1 ? 'points overrated on average' : O.gapMean <= -1 ? 'points underrated on average' : 'well judged') : '')),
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
          h('p.qs-muted', 'Both on the same 0–10 scale. The dashed shape is your self-rating; the blue shape is your measured score. Where blue falls inside the dashed line, you overrated yourself.'),
          h('div.qs-legend', h('span.is-self', 'Self-rating'), h('span.is-meas', 'Measured')))) : null,
      h('h2.qs-h2.is-left.qs-reveal', 'By skill area'),
      h('div.qs-cat-grid', catCards),
      psCard,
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

/* ---- 63-interview.js ---- */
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

/* ---- 64-team.js ---- */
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

/* ---- 65-method.js ---- */
/* ==========================================================================
   65-method.js: methodology page (Quarto mode shows the document's own
   markdown, authored in quarto/quantskill.qmd inside ::: {.qs-doc})
   ========================================================================== */
QS.views.method = function (ctx) {
  'use strict';
  var h = ctx.h, U = ctx.U, E = ctx.E;
  var doc = document.querySelector('.qs-doc');
  var levels = h('div.qs-level-table', E.LEVELS.map(function (l, i) {
    var lo = i === 0 ? '−∞' : E.CUTS[i - 1].toFixed(2), hi = i === 4 ? '+∞' : E.CUTS[i].toFixed(2);
    return h('div.qs-level-row.qs-reveal', h('span.qs-level-n', (2 * i) + '–' + (2 * i + 2)), h('strong', l.name), h('span.qs-muted', 'θ ' + lo + ' to ' + hi));
  }));
  var cards = [
    ['mirror', 'Self-rating first', 'People rate themselves against concrete, behavioural level descriptions before seeing a question. The rating is locked and later compared with the measured level. The gap is reported, not hidden.'],
    ['bolt', 'Adaptive difficulty', 'A 3-parameter IRT model estimates ability (θ) after every answer. The next question comes from the difficulty tier with the most information at the current estimate, rotating topics for coverage.'],
    ['target', 'Auto-scored, not self-scored', 'Single choice, select-all (partial credit for hits minus false alarms), ordering (pairwise concordance), situational judgement (expert-keyed partial credit) and multi-step scenarios that unfold one decision at a time. No question relies on self-grading.'],
    ['search', 'Problem solving, everywhere', 'Every area includes error messages and logs to interpret, ambiguous or outdated instructions, merge and lockfile conflicts and troubleshooting. Together they give a problem-solving score on the same 0–10 scale.'],
    ['compass', 'Confidence stakes', 'Certainty-based marking: +1/0, +2/−2, +3/−6. It rewards honest confidence and gives a calibration score. Stakes never change the measured level.'],
    ['shield', 'Fair by design', 'Option order is shuffled, answer options are balanced in length (the build audits that "pick the longest" stays near chance), and in Shiny mode answer keys never reach the browser.'],
    ['doc', 'Reports people can use', 'A single PDF by skill category with level and 95% range, topic breakdown, calibration and a full question review with explanations.']
  ].map(function (c, i) { return h('div.qs-step.qs-reveal', { style: { transitionDelay: (i * 60) + 'ms' } }, h('div.qs-step-icon', U.svg(QS.icons[c[0]])), h('h3', c[1]), h('p', c[2])); });

  var el = h('div.qs-page.qs-method',
    h('header.qs-page-head',
      h('div.qs-eyebrow.qs-reveal', 'Methodology'),
      h('h1.qs-h1.qs-reveal', 'How QuantSkill measures.'),
      h('p.qs-lede.qs-reveal', 'Self-reports tell you how confident people feel. QuantSkill combines a prediction, an adaptive test and a confidence signal into a profile you can defend.')),
    doc ? h('div.qs-card.qs-doc-host.qs-reveal', { html: doc.innerHTML }) : null,
    h('div.qs-steps.is-3', cards),
    h('div.qs-two',
      h('div.qs-card.qs-reveal', h('div.qs-eyebrow', 'Scores'), h('h3.qs-h3', 'One 0–10 scale'), levels,
        h('p.qs-muted.is-small', 'Ability θ is mapped to a score from 0 to 10. The five levels are two-point bands, so score and level always agree. Self-ratings, interview ratings (2 × the mean 0–5 rating) and the problem-solving score use the same scale.')),
      h('div.qs-card.qs-reveal', h('div.qs-eyebrow', 'Extending the bank'), h('h3.qs-h3', 'Add your own questions'),
        h('p', 'Edit a copy of ', h('code', 'question_bank.xlsx'), ' (one row per question, with validation dropdowns), then run ', h('code', 'qs_build_bank()'), ' (or ', h('code', 'Rscript data-raw/build.R'), ' in the package sources). The build validates every row, exports ', h('code', 'question_bank.parquet'), ' and regenerates the HTML, Quarto and Shiny versions.'),
        h('p', 'Each question has a difficulty tier (Easy, Moderate, Advanced) and an optional finer rating on a nine-point scale, E− to A+, which sets its starting IRT difficulty.'),
        h('p.qs-muted', 'Collect real responses (Shiny saves them in results/responses.csv) to re-estimate each item\'s difficulty and discrimination over time.'))));
  return { el: el };
};

/* ---- 99-boot.js ---- */
/* ==========================================================================
   99-boot.js: start the app on #quantskill (created if absent)
   ========================================================================== */
(function () {
  'use strict';
  function start() {
    var root = document.getElementById('quantskill');
    if (!root) { root = document.createElement('div'); root.id = 'quantskill'; document.body.appendChild(root); }
    if (root.getAttribute('data-qs-booted')) return;
    root.setAttribute('data-qs-booted', '1');
    QS.app.boot(root);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

})();
