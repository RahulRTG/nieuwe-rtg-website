/* ============================================================================
   MUTATIECONTRACTEN -- WERK, LOON EN LIDMAATSCHAP: de routes die een halve lus
   rond maken (30 december 2026).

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
  'POST /api/staff/klok/voorstel': eens('staff.klok.voorstel',
    'Alleen een eigen dienst: staffId komt uit de sessie en een dienst van een ander is 404.',
    'test/klok-herstel.test.js: dezelfde eindtijd een tweede keer verandert niets en geeft geen tweede melding.'),
  'POST /api/staff/klok/beoordeel': eens('staff.klok.beoordeel',
    'managerOnly, binnen de eigen zaak, en nooit over de eigen uren.',
    'test/klok-herstel.test.js: een tweede oordeel is 409.'),
  'POST /api/supplier/payroll/terug': eens('supplier.payroll.terug',
    'managerOnly; de zaak komt uit het token en een run van een ander is 404.',
    'test/loonrun-lus.test.js: een tweede keer terugsturen is 409 en een definitieve run ook.'),
  'POST /api/office/payroll/run/vervallen': eens('office.payroll.run.vervallen',
    'officeAuth, zoals het openen van de run.',
    'test/loonrun-lus.test.js: een run die al vervallen is, is 409.')
};
module.exports = { CONTRACTEN };
