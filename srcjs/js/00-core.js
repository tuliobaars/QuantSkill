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
