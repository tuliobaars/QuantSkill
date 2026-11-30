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
