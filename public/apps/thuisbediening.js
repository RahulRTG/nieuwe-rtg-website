/* Edge opent de bestaande werkplek; delen en bedienen blijven expliciete bronacties. */
(function () {
  'use strict';
  document.addEventListener('click', function (e) {
    var knop = e.target.closest('[data-thuis-doel]');
    if (!knop) return;
    var doel = document.getElementById(knop.dataset.thuisDoel);
    if (!doel) return;
    var deel = knop.dataset.thuisDeel;
    if (deel && window.RTGDeel && window.RTGDeel.delen().includes(deel)) window.RTGDeel.open(deel);
    doel.focus({ preventScroll: true });
    doel.scrollIntoView({ block: 'center' });
  });
})();
