/* ============================================================================
   MUTATIECONTRACTEN -- DE KLACHT VAN EEN LID EN HET BEZWAAR ERTEGEN
   (30 december 2026, server/routes/service-klacht.js).

   Deel van server/lib/mutatiecontracten.js (via ./mutatiecontracten-service-register.js);
   zie de kop daar voor de vorm.
   ========================================================================== */
'use strict';
const OP = '2026-12-30';
const AF = { door: 'Claude Code, handler geschreven en nagelezen, herhaling gemeten; niet door een mens nagelezen', op: OP };
const LEES = (mutatieId, functie) => ({
  mutatieId, herkomst: 'mens', semantiek: { klasse: 'idempotent' }, toegang: { klasse: 'AUTHENTICATED' }, stand: 'NOT_APPLICABLE',
  nagekeken: 'Claude, ' + OP + ': ' + functie + ' filtert en vormt een bestaande lijst; geen save(), geen toewijzing.',
  bewijs: { gemeten: 'test/lus-klacht.test.js: twee keer lezen geeft hetzelfde antwoord.', op: OP }, afgetekend: AF
});

const CONTRACTEN = {
  'POST /api/service/klacht': {
    mutatieId: 'service.klacht.indienen', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' },
    toegang: { klasse: 'AUTHENTICATED',
      let: 'De bestelling, rit of boeking wordt gezocht in de lijst van de sessie zelf; een ref van een ander is 404.' },
    stand: 'PROTECTED',
    bewijs: { gemeten: 'test/lus-klacht.test.js: een tweede klacht over dezelfde boeking geeft de lopende terug, en er is een regel, ' +
      'een servicezaak en een bericht.', op: OP },
    afgetekend: AF
  },
  'POST /api/service/klacht/bezwaar': {
    mutatieId: 'service.klacht.bezwaar', herkomst: 'mens',
    semantiek: { klasse: 'hooguitEens' },
    toegang: { klasse: 'AUTHENTICATED', let: 'Alleen de klacht van de sessie zelf.' },
    stand: 'PROTECTED',
    bewijs: { gemeten: 'test/lus-klacht.test.js: voor een besluit 409, daarna een keer 200, en een tweede bezwaar 409.', op: OP },
    afgetekend: AF
  },
  'POST /api/service/klachten': LEES('service.klacht.mijn', 'lidKlachten()'),
  'POST /api/office/service/klachten': LEES('office.service.klachten.lezen', 'balieKlachtRij()')
};
module.exports = { CONTRACTEN };
