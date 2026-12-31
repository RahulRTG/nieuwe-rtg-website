/* ============================================================================
   MUTATIECONTRACTEN -- PODIUM, THEATER, GROEPEN EN VRIENDEN: de routes die een
   halve lus rond maken (30 december 2026).

   Deel van server/lib/mutatiecontracten.js; zie de kop daar voor de vorm.
   ========================================================================== */
'use strict';
const OP = '2026-12-30';
const AF = { door: 'Claude Code, handler geschreven en nagelezen, herhaling gemeten; niet door een mens nagelezen', op: OP };
const eens = (mutatieId, let_, gemeten) => ({
  mutatieId, herkomst: 'mens', semantiek: { klasse: 'hooguitEens' },
  toegang: { klasse: 'AUTHENTICATED', let: let_ }, stand: 'PROTECTED',
  bewijs: { gemeten: 'tegen een draaiende server: ' + gemeten, op: OP }, afgetekend: AF
});

const CONTRACTEN = {
  'POST /api/podium/nodig/af': eens('podium.nodig.af',
    'Alleen de eigen uitnodiging: de sleutel komt uit de sessie; wie niet is uitgenodigd leest 404.',
    'test/podium-lus.test.js: een tweede keer is 404 en de maker krijgt een bericht.'),
  'POST /api/podium/evenement/zet': eens('podium.evenement.zet',
    'Alleen het eigen, goedgekeurde kanaal in de wereld Events.',
    'test/podium-lus.test.js: met verkochte kaartjes is wijzigen 409.'),
  'POST /api/podium/evenement/af': eens('podium.evenement.af',
    'Alleen het eigen kanaal; het geld gaat van de maker naar de koper.',
    'test/podium-lus.test.js: twee keer tegelijk klikken geeft een teruggave, daarna 409.'),
  'POST /api/podium/kaartje/terug': eens('podium.kaartje.terug',
    'Alleen het eigen kaartje, en alleen als het evenement niet doorging; een ander kaartje is 404.',
    'test/podium-lus.test.js: een geldig kaartje is 409, een tweede keer ook.'),
  'POST /api/supplier/salon/weg': eens('supplier.salon.weg',
    'Alleen management, en alleen een post van de eigen zaak; een andere is 404.',
    'test/salon-reactie-lus.test.js: een tweede keer is 404 en een open code blijft in te wisselen.'),
  'POST /api/genootschap/weiger': eens('genootschap.weiger',
    'Alleen de eigen uitnodiging; wie er geen heeft leest 404 en leert niet of de groep bestaat.',
    'test/groepen-lus.test.js: een tweede keer is 404 en de beheerder krijgt een bericht.'),
  'POST /api/comm/verlaat': eens('comm.verlaat',
    'Alleen een groepsgesprek waar de sessie zelf in zit.',
    'test/groepen-lus.test.js: een tweede keer is een fout en de anderen houden hun gesprek.'),
  'POST /api/member/connect/beeindig': eens('member.connect.beeindig',
    'Alleen de eigen vriendschap; voor een beschermd kind doet een ouder dit.',
    'test/groepen-lus.test.js: een tweede keer is 404 en de ander krijgt geen bericht.'),
  'POST /api/zakelijk/kans/sluit': eens('zakelijk.kans.sluit',
    'Alleen de plaatser sluit zijn eigen kans; kiezen kan alleen uit wie reageerde.',
    'test/kansen-lus.test.js: een tweede keer is 409 en niemand krijgt een tweede bericht.')
};
module.exports = { CONTRACTEN };
