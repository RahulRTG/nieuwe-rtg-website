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
/* Een leesroute: verandert niets, dus er valt ook niets te dubbelen. */
const lees = (pad, naam, let_, nagekeken, gemeten) => ['POST /api/' + pad, {
  mutatieId: naam, herkomst: 'mens', semantiek: { klasse: 'idempotent' },
  toegang: { klasse: 'AUTHENTICATED', let: let_ }, stand: 'NOT_APPLICABLE', nagekeken: nagekeken + '; geen save()',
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
  eens('afboeken', VERKOPER + '.', 'staat er niets open, dan is het herhaald en komt er geen tweede boeking.'),
  ['POST /api/aankoop/toestemming', { mutatieId: 'aankoop.toestemming', herkomst: 'mens', semantiek: { klasse: 'hooguitEens' },
    toegang: { klasse: 'AUTHENTICATED', let: 'auth; alleen voor een bedrijf waar dit lid volgens zijn personeelsplek werkt, anders 403.' }, stand: 'PROTECTED',
    bewijs: { gemeten: 'tegen een draaiende server: test/aankoop-oprekening.test.js: nog eens vragen is herhaald en stuurt geen tweede bericht.', op: OP }, afgetekend: AF }],
  ['POST /api/supplier/aankoop/rekening', { mutatieId: 'supplier.aankoop.rekening', herkomst: 'mens', semantiek: { klasse: 'hooguitEens' },
    toegang: { klasse: 'AUTHENTICATED', let: 'managerOnly; de verkoper komt uit het token, en een bedrijf dat niets vroeg is 404.' }, stand: 'PROTECTED',
    bewijs: { gemeten: 'tegen een draaiende server: test/aankoop-oprekening.test.js: hetzelfde besluit nog eens is herhaald en meldt niets.', op: OP }, afgetekend: AF }],
  lees('aankoop/werkgevers', 'aankoop.werkgevers.lezen', 'auth; de plekken komen uit de sessie.',
    'werkgevers() in aankoop/regels.js leest teamplekken en beleid', 'wie nergens werkt leest een lege lijst.'),
  lees('aankoop/mijn', 'aankoop.mijn.lezen', 'auth; alleen de eigen aankopen, zonder de factuur van het bedrijf.',
    'mijn() in aankoop/overzicht.js filtert en kopieert', 'elke medewerker leest alleen de zijne.'),
  lees('supplier/aankoop/overzicht', 'supplier.aankoop.overzicht', 'managerOnly; het bedrijf komt uit het token.',
    'voorZaak() telt op en kopieert, het beleid wordt alleen gelezen', 'een medewerker zonder die rol krijgt 403.'),
  lees('supplier/aankoop/verkocht', 'supplier.aankoop.verkocht', 'managerOnly; de verkoper komt uit het token.',
    'verkocht() in aankoop/overzicht.js filtert en kopieert, zonder kostenplaats en reden van de koper', 'leest de stand van de eigen factuur.')
]);
module.exports = { CONTRACTEN };
