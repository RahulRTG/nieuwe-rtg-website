/* DE UITKOMST VAN EEN VERZOEK: ligt wat het deed vast, of is het vervallen?

   Op PostgreSQL legt een verzoek pas vast als zijn antwoord klaar is (./postgres-verzoeken.js). Tot dat moment
   staat zijn werk alleen in zijn eigen werkkopie, en het kan nog botsen, een nieuwe ronde krijgen (./herkans.js)
   of vervallen. Wie op dat werk voortbouwt -- een tweede verzoek met dezelfde herhaalsleutel
   (../lib/idem-meelifter.js) -- hoort op die uitkomst te wachten en niet op het einde van het werk.

   De uitkomst hangt aan het verzoek en niet aan een ronde: zij valt een keer, na de laatste. `true` is: wat het
   verzoek deed ligt vast. `false` is al het andere: geweigerd, gebotst zonder nieuwe ronde, mislukt. */
'use strict';

const context = require('./verzoekcontext');
const UIT = Symbol('rtg.uitkomst');

function van(req) {
  if (!req[UIT]) { let klaar; const belofte = new Promise(k => { klaar = k; }); req[UIT] = { belofte, klaar }; }
  return req[UIT];
}
/* Het verzoek waarin we nu lopen, als dat er een is dat later vastlegt. Buiten zo'n verzoek (SQLite, een klok,
   eigen opslag) is er niets om op te wachten: daar staat het werk al vast als het klaar is. */
function nu() {
  const ctx = context.huidige();
  return ctx && ctx.open && ctx.req && !ctx.eigenOpslag ? ctx.req : null;
}
const wacht = req => (req ? van(req).belofte : null);
function meld(req, vast) { if (req && req[UIT]) req[UIT].klaar(vast === true); }

/* De ronde waarin we nu lopen: een verzoek dat een tweede kans krijgt, loopt in een nieuwe. */
const ronde = () => context.huidige() || null;

module.exports = { nu, ronde, wacht, meld };
