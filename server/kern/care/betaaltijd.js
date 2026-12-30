/* Care (deelmodule): hoe lang een onbetaalde boeking het tijdslot vasthoudt. Gevraagd door ./leden.js.
   Geld terug bij annuleren woont in ./annuleren.js en nergens anders: twee terugwegen zijn twee betalingen. */
'use strict';

/* Een boeking die na dertig minuten niet betaald is, kan niet meer betaald
   worden (careBetaal: 410). Dan houdt hij ook het tijdslot niet meer vast:
   anders blokkeert een afgebroken boeking de agenda van de behandelaar voor
   altijd, zonder dat iemand hem nog kan gebruiken of opruimen. */
const BETAALTIJD_MS = 30 * 60000;
const verlopenOnbetaald = x => !x.paid && x.status === 'wacht-op-betaling' &&
  Date.now() - Date.parse(x.at) > BETAALTIJD_MS;

module.exports = { BETAALTIJD_MS, verlopenOnbetaald };
