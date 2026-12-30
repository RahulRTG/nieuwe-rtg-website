/* ============================================================================
   MUTATIECONTRACTEN -- ZAKELIJKE AANKOPEN (30 december 2026).

   Deel van server/lib/mutatiecontracten.js; zie de kop daar voor de vorm.
   ========================================================================== */
'use strict';
const OP = '2026-12-30';
const AF = { door: 'agent, handler geschreven en nagelezen, herhaling gemeten; niet door een mens nagelezen', op: OP };
const eens = (naam, let_, gemeten) => ['POST /api/supplier/aankoop/' + naam, {
  mutatieId: 'supplier.aankoop.' + naam, herkomst: 'mens', semantiek: { klasse: 'hooguitEens' },
  toegang: { klasse: 'AUTHENTICATED', let: let_ }, stand: 'PROTECTED',
  bewijs: { gemeten: 'tegen een draaiende server: test/aankoop-hotel.test.js: ' + gemeten, op: OP }, afgetekend: AF
}];
const KOPER = 'managerOnly; het bedrijf komt uit het token en een aankoop van een ander bedrijf is 404';
const VERKOPER = 'managerOnly; de verkoper komt uit het token en een factuur van een ander is 404';

const CONTRACTEN = Object.fromEntries([
  eens('beleid', 'managerOnly, en alleen het beleid van de eigen zaak.', 'dezelfde grens twee keer zetten geeft dezelfde grens.'),
  eens('besluit', KOPER + '; nooit over de eigen aankoop.', 'hetzelfde akkoord nog eens is herhaald en stuurt geen tweede aanvraag; daarna afwijzen is 409.'),
  eens('intrekken', KOPER + '.', 'een tweede keer is herhaald.'),
  eens('bezwaar', KOPER + '.', 'een tweede vraag over dezelfde factuur is herhaald en meldt niets.'),
  eens('voldaan', KOPER + '.', 'een tweede melding is herhaald.'),
  eens('credit', VERKOPER + '.', 'dezelfde creditering nog eens geeft geen tweede creditnota.'),
  eens('antwoord', VERKOPER + '.', 'een tweede antwoord verandert niets.'),
  eens('afboeken', VERKOPER + '.', 'staat er niets open, dan is het herhaald en komt er geen tweede boeking.')
]);
module.exports = { CONTRACTEN };
