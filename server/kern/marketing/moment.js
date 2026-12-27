/* EEN MOMENT DAT DE MANAGER KIEST, voor de balie (./uitgangregels.js) en de PR-kamer
   (routes/supplier/prplus.js).

   TIEN UUR IS PAS EEN MOMENT MET EEN TIJDZONE ERBIJ. Een datumveld in een scherm geeft
   "2026-12-28T10:00", zonder te zeggen waar. Een server op UTC maakt daar in Nederland elf
   uur van, en in de zomer twaalf. De schermen sturen daarom het hele moment (toISOString).
   Komt er toch een zonder binnen, van een pagina die al openstond, dan raden wij niet: er
   gebeurt niets, en de zin zegt wat de manager kan doen.

   EN TERUGLEZEN DOET DE ZAAK OP HAAR EIGEN KLOK. Het logboek van de zaak noemt een moment
   in haar tijdzone, en de balie zegt het in dezelfde woorden (routes/supplier/marketing-salon.js);
   in UTC stond er "09:05" bij een post die om 10:05 ging. */
'use strict';
const tijdzone = require('../tijdzone');

const ZONDER_ZONE = 'Bij dit moment staat geen tijdzone, dus wij weten niet zeker welke tijd u bedoelt. Kopieer uw tekst, laad de pagina opnieuw en kies het moment nog een keer.';
const heeftZone = (moment) => /(?:z|[+-]\d\d:?\d\d)$/i.test(String(moment == null ? '' : moment).trim());

function momentTekst(iso, zaak) {
  const zone = tijdzone.zaakZoneOfHuis(zaak);
  const [j, m, d] = tijdzone.datumIn(iso, zone).split('-').map(Number);
  return d + '-' + m + '-' + j + ' om ' + tijdzone.hhmmIn(iso, zone) + ' uur';
}

module.exports = { ZONDER_ZONE, heeftZone, momentTekst };
