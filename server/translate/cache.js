/* Alleen de expliciet toegelaten openbare interface wordt bewaard.
   Losse berichten hebben geen gedeelde vertaalcache. */
'use strict';
let kast = null;
function setVertaalkast(k) { kast = k; }

/* Na het vaste woordenboek mag een toegestane kasttreffer een nieuwe
   modelaanroep besparen. De aanroeper bepaalt of deze tekst in de kast hoort. */
function kastLees(mag, taal, tekst) {
  return (mag && kast) ? kast.lees(taal, tekst) : null;
}
function kastSchrijf(mag, taal, bron, vertaling) {
  if (mag && kast) kast.schrijf(taal, bron, vertaling);
}

module.exports = { setVertaalkast, kastLees, kastSchrijf };
