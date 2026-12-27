/* EEN MOMENT DAT DE MANAGER KIEST, voor de balie (./uitgangregels.js) en de PR-kamer
   (routes/supplier/prplus.js).

   TIEN UUR IS PAS EEN MOMENT MET EEN TIJDZONE ERBIJ. Een datumveld in een scherm geeft
   "2026-12-28T10:00", zonder te zeggen waar. Een server op UTC maakt daar in Nederland elf
   uur van, en in de zomer twaalf. De schermen sturen daarom het hele moment (toISOString).
   Komt er toch een zonder binnen, van een pagina die al openstond, dan raden wij niet: er
   gebeurt niets, en de zin zegt wat de manager kan doen. */
'use strict';

const ZONDER_ZONE = 'Bij dit moment staat geen tijdzone, dus wij weten niet zeker welke tijd u bedoelt. Kopieer uw tekst, laad de pagina opnieuw en kies het moment nog een keer.';
const heeftZone = (moment) => /(?:z|[+-]\d\d:?\d\d)$/i.test(String(moment == null ? '' : moment).trim());

module.exports = { ZONDER_ZONE, heeftZone };
