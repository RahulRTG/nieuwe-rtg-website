/* HOEVEEL KASSABONNEN EEN ZAAK BIJ DE HAND HOUDT (`posSales`, nieuwste eerst).

   De lijst hield de laatste driehonderd bonnen, wat er ook op stond. Een drukke zaak haalt dat op een dag, en
   dan viel de open kamerrekening van een gast die er drie nachten sliep er stil af: bij het uitchecken stond er
   niets meer open. Ook de dagopmaak miste zo de bonnen van die ochtend.

   Daarom gaan twee soorten er nooit af: wat nog open staat, en wat van de laatste twee dagen is. Twee etmalen en
   niet "vandaag": een werkdag in de horeca loopt door na middernacht. */
'use strict';
const klok = require('../../lib/klok');

const HOUD = 300, VERS_MS = 48 * 3600 * 1000;
const opRekening = b => b.method === 'kamer' || b.method === 'tafel';

function kort(lijst) {
  if (lijst.length <= HOUD) return lijst;
  const grens = klok.nu() - VERS_MS;
  return lijst.filter((b, i) => i < HOUD || (opRekening(b) && !b.settled) || Date.parse(b.at) >= grens);
}

module.exports = { kort, HOUD };
