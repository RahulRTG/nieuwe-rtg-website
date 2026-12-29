/* WAT EEN VERZOEK HALVERWEGE AL DEED, en dus niet meer terugdraait als het botst.

   Een nieuwe ronde (./herkans.js) begint van voren af aan. Liet de vorige iets achter dat de nieuwe nog
   eens zou doen (een code die nu op is, een mail die weg is), dan komt er geen: `laatAchter(wat)`.

   MET EEN SLEUTEL MAG HET WEL. Een lid betaalt zijn bestelling en zijn saldo is te laag. Dan is de
   bijlading al bij de bank betaald en bijgeschreven voordat de bestelling vastligt. Botst die daarna met
   een ander, dan ziet een nieuwe ronde het saldo gewoon staan. Zo'n stap draagt een sleutel: het id van
   de betaling, de economische sleutel van de boeking. DIE SLEUTEL IS EEN BELOFTE van wie hem meegeeft:
   dezelfde stap nog eens zetten verandert niets.

   EN DE OPSLAG HOUDT DE REST TEGEN (`zetVast`, vlak voor de COMMIT). Na zo'n ronde legt een volgende
   alleen nog iets halverwege vast onder een sleutel die een eerdere ronde ook had. Al het andere draait
   terug, en de klant krijgt het antwoord van de botsing. De server begint dus nooit uit zichzelf aan een
   tweede betaling. */
'use strict';
const { AsyncLocalStorage } = require('node:async_hooks');
const context = require('./verzoekcontext');

const buitenshuis = new AsyncLocalStorage();   // de stap waar een aanroep naar buiten bij hoort

function laatAchter(wat, stap) {
  const ctx = context.huidige();
  if (!ctx || !ctx.open) return;
  if (stap) (ctx.stappen || (ctx.stappen = new Set())).add(stap);
  else if (!ctx.achter) ctx.achter = wat;
}

const andereStap = () => Object.assign(new Error('Een nieuwe ronde zet geen stap die de vorige niet zette.'),
  { code: 'PG_REQUEST_CONFLICT', andereStap: true });
/* Mag dit verzoek deze stap zetten? null, of de fout waarmee hij weigert. `eerdereStappen` komt van ./herkans.js. */
function belet(stap) {
  const ctx = context.huidige(), eerder = ctx && ctx.open && ctx.eerdereStappen;
  return !eerder || (stap && eerder.has(stap)) ? null : andereStap();
}

/* Voor de transacties die halverwege een verzoek vastleggen. `poging` is het blaadje dat zij invullen. */
const poging = stap => ({ nee: belet(stap) });
function zetVast(blaadje) {
  if (blaadje.nee) throw blaadje.nee;
  blaadje.vast = true;
}

/* Naar buiten bellen als deel van een stap: de bank, met het id van de betaling als vaste sleutel. */
function metStap(stap, fn) {
  const nee = belet(stap), ctx = context.huidige();
  if (nee) { ctx.hardeFout = ctx.hardeFout || nee; throw nee; }   // ook wie hem opvangt maakt er geen 200 van
  return buitenshuis.run(stap, fn);
}
const naarBuiten = () => laatAchter('buiten', buitenshuis.getStore());

module.exports = { laatAchter, belet, poging, zetVast, metStap, naarBuiten };
