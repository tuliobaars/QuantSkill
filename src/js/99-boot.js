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
