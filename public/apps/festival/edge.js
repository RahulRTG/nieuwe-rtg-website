/* Contextuele voorbereiding. Scannen, reserveren en wijzigen blijven bronacties. */
(function () {
  'use strict';
  document.addEventListener('click', function (e) {
    var knop = e.target.closest('[data-festival-doel]');
    if (!knop) return;
    var doel = document.getElementById(knop.dataset.festivalDoel);
    if (!doel || doel.closest('[hidden]')) return;
    doel.focus({ preventScroll: true });
    doel.scrollIntoView({ block: 'center' });
  });
})();
