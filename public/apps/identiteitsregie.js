/* Edge bereidt navigatie voor; toestemming en intrekken blijven bij de bronknoppen. */
(function () {
  'use strict';
  document.addEventListener('click', function (e) {
    var knop = e.target.closest('[data-idregie-doel]');
    if (!knop) return;
    var doel = document.getElementById(knop.dataset.idregieDoel);
    if (!doel) return;
    var deel = knop.dataset.idregieDeel;
    if (deel && window.RTGDeel && window.RTGDeel.delen().includes(deel)) window.RTGDeel.open(deel);
    doel.focus({ preventScroll: true });
    doel.scrollIntoView({ block: 'center' });
  });
})();
