/* De schrijfroutes van de ledenprijsgarantie (routes/member/prijsgarantie.js).
   Alle zes worden bewaakt door de stand van de melding zelf en niet door een
   sleutel: elke stap mag maar een keer, dus een herhaling krijgt 409. Dat is een
   toestandscontrole en geen duplicaatlaag. */
'use strict';
const OP = '2026-12-29';
const contract = (mutatieId, toegang, gemeten, nagekeken) => ({
  mutatieId, herkomst: 'mens', semantiek: { klasse: 'idempotent' }, toegang, stand: 'PROTECTED',
  bewijs: { gemeten: 'test/prijsgarantie.e2e.js: ' + gemeten, op: OP },
  nagekeken: 'Claude Code, ' + OP + ': ' + nagekeken,
  afgetekend: { door: 'Claude Code, handler gelezen en de herhaling op een draaiende server gemeten', op: OP }
});
const ZAAK = { klasse: 'OBJECT_SCOPED', objectVeld: 'id' };
const KANTOOR = { klasse: 'AUTHENTICATED' };
const STAP = 'dezelfde stap een tweede keer geeft 409 en verandert niets';
const MACHINE = 'de overgang staat in kern/commercie/prijsmelding.js; een stand gaat nooit naar zichzelf';

const CONTRACTEN = {
  'POST /api/member/prijsgarantie/meld': contract('member.prijsgarantie.meld', { klasse: 'OBJECT_SCOPED', objectVeld: 'ref' },
    'hetzelfde product van dezelfde bon geeft de tweede keer 409; de bon van een ander 404',
    'meld() weigert een tweede melding op hetzelfde paar bon en product'),
  'POST /api/supplier/prijsgarantie/erken': contract('supplier.prijsgarantie.erken', ZAAK, STAP, MACHINE + '; de prijs op de kaart kan alleen omlaag'),
  'POST /api/supplier/prijsgarantie/betwist': contract('supplier.prijsgarantie.betwist', ZAAK, STAP, MACHINE),
  'POST /api/office/prijsgarantie/erken': contract('office.prijsgarantie.erken', KANTOOR, STAP, MACHINE),
  'POST /api/office/prijsgarantie/rechtzetten': contract('office.prijsgarantie.rechtzetten', KANTOOR, STAP,
    MACHINE + '; het bedrag ligt vast sinds het melden en de boeking draagt een economische sleutel op de melding'),
  'POST /api/office/prijsgarantie/afwijzen': contract('office.prijsgarantie.afwijzen', KANTOOR, STAP, MACHINE)
};
module.exports = { CONTRACTEN };
