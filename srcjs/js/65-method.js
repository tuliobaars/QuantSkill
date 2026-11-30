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
