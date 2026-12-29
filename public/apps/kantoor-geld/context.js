/* WAAR U BENT, gezegd door dit scherm zelf (EDGE.md besluit 11): Geldherstel
   wijst eigen hoofdacties aan, dus het zegt ook zelf waar u bent. Zelfde vorm als
   agenda/context.js: de titel is de documenttitel en volgt diens vertaling. */
(function (w, d) {
  'use strict';
  function zeg() { if (w.RTGAdaptief) w.RTGAdaptief.context({ bron: 'kantoor-geld', titel: d.title }); }
  d.addEventListener('DOMContentLoaded', function () {
    zeg();
    var t = d.querySelector('head > title');
    if (t && w.MutationObserver) new w.MutationObserver(zeg).observe(t, { childList: true, characterData: true, subtree: true });
  }, { once: true });
})(window, document);
