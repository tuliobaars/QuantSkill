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
