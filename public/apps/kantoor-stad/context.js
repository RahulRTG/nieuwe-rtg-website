/* WAAR U BENT, gezegd door dit scherm zelf (EDGE.md besluit 11); zelfde vorm als
   ../kantoor-geld/context.js. */
(function (w, d) {
  'use strict';
  function zeg() { if (w.RTGAdaptief) w.RTGAdaptief.context({ bron: 'kantoor-stad', titel: d.title }); }
  d.addEventListener('DOMContentLoaded', function () {
    zeg();
    var t = d.querySelector('head > title');
    if (t && w.MutationObserver) new w.MutationObserver(zeg).observe(t, { childList: true, characterData: true, subtree: true });
  }, { once: true });
})(window, document);
