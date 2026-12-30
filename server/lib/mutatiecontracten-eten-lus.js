/* ============================================================================
   MUTATIECONTRACTEN -- DE WEG TERUG VAN EEN RTG ETEN-BESTELLING.

   Deel van server/lib/mutatiecontracten.js; zie de kop daar voor de vorm.
   De routes staan in routes/gast/eten-lus.js, routes/supplier/eten-lus.js en
   routes/supplier/bezorg-mislukt.js.
   Alle handelingen kijken naar de stand op de rekening: een tweede tik vindt
   haar al gestopt, beantwoord of besloten en doet niets nog eens.
   ========================================================================== */
'use strict';

const contract = (mutatieId, gemeten, toets = 'test/eten-lus.test.js') => ({
  mutatieId, herkomst: 'mens',
  semantiek: { klasse: 'idempotent' }, toegang: { klasse: 'AUTHENTICATED' }, stand: 'PROTECTED',
  bewijs: { gemeten: toets + ' tegen een echte server: ' + gemeten, op: '2026-12-30' },
  afgetekend: { door: 'Claude (Opus 5.6), op grond van de route, de kern erachter en ' + toets + '; ' +
    'niet door een mens nagelezen', op: '2026-12-30' }
});

const CONTRACTEN = {
  'POST /api/gast/eten/annuleer': contract('gast.eten.annuleer',
    'een ander lid krijgt 404; na de start van de keuken 409; twee gelijktijdige tikken geven een teruggave en ' +
    'geven het keukenslot en de voorraad een keer terug.'),
  'POST /api/supplier/eten/weiger': contract('supplier.eten.weiger',
    'zonder reden 400; een betaalde bestelling door een medewerker zonder managerrol 403; de manager weigert, het ' +
    'geld gaat een keer terug, en een tweede tik verandert niets.'),
  'POST /api/supplier/eten/klacht': contract('supplier.eten.klacht',
    'zonder antwoord 400; "geld terug" zolang het geld niet terug is 409; daarna een antwoord aan de gast, en een ' +
    'tweede tik geeft hetzelfde antwoord zonder tweede melding.', 'test/eten-klacht.test.js'),
  'POST /api/supplier/eten/niet-thuis': contract('supplier.eten.niet-thuis',
    'alleen vanuit onderweg; een tweede tik meldt niets opnieuw.', 'test/bezorg-mislukt.test.js'),
  'POST /api/supplier/eten/niet-thuis/besluit': contract('supplier.eten.niet-thuis.besluit',
    'opnieuw, geld terug of geen geld terug een keer; een tweede besluit verandert niets.', 'test/bezorg-mislukt.test.js'),
  'POST /api/supplier/bezorg/niet-thuis': contract('supplier.bezorg.niet-thuis',
    'alleen de eigen rit en alleen onderweg; een tweede tik meldt niets opnieuw.', 'test/bezorg-mislukt.test.js'),
  'POST /api/supplier/bezorg/niet-thuis/besluit': contract('supplier.bezorg.niet-thuis.besluit',
    'zonder geld terug alleen de manager en met een reden; een tweede besluit verandert niets.', 'test/bezorg-mislukt.test.js'),
  'POST /api/supplier/bezorg/teruggeef': contract('supplier.bezorg.teruggeef',
    'niet na vertrek en niet andermans rit; een tweede tik verandert niets.', 'test/bezorg-mislukt.test.js')
};

module.exports = { CONTRACTEN };
