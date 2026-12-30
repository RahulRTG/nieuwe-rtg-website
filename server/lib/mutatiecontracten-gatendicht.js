/* ============================================================================
   MUTATIECONTRACTEN -- DE DRIE ROUTES UIT HET DICHTEN VAN DE OPEN LUSSEN
   (29 december 2026): beter melden, en de wachtrij met meldingen van leden.

   Deel van server/lib/mutatiecontracten.js (via ./mutatiecontracten-staffgemoed.js);
   zie de kop daar voor de vorm.
   ========================================================================== */
'use strict';
const OP = '2026-12-29';
const AF = { door: 'Claude Code, handler geschreven en nagelezen, herhaling gemeten; niet door een mens nagelezen', op: OP };

const CONTRACTEN = {
  'POST /api/staff/leave/beter': {
    mutatieId: 'staff.verlof.beter', herkomst: 'mens',
    semantiek: { klasse: 'hooguitEens' },
    toegang: { klasse: 'AUTHENTICATED',
      let: 'De eis van een persoonlijke login (req.actor.staffId) staat in de handler. Zaak en persoon komen uit ' +
        'de sessie en nooit uit het lichaam: een medewerker sluit uitsluitend zijn eigen melding.' },
    stand: 'PROTECTED',
    bewijs: { gemeten: 'tegen een draaiende server (test/festival-verzuim.test.js): de eerste sluit de lopende ' +
      'ziekmelding, een tweede geeft 404 omdat er niets meer loopt.', op: OP },
    afgetekend: AF
  },
  'POST /api/office/moderatie': {
    mutatieId: 'office.moderatie.lezen', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' },
    toegang: { klasse: 'AUTHENTICATED' },
    stand: 'NOT_APPLICABLE',
    nagekeken: 'Claude, 2026-12-29: routes/kantoren/moderatie.js roept alleen wachtrij() aan, en die leest posts, ' +
      'pulse en reports -- geen save(), geen toewijzing aan db.data; het nummer van een gemelde persoon wordt afgeleid.',
    bewijs: { gemeten: 'test/moderatie.test.js: de hele opslag is na het lezen gelijk en twee keer lezen geeft hetzelfde antwoord.', op: OP },
    afgetekend: AF
  },
  'POST /api/office/moderatie/beslis': {
    mutatieId: 'office.moderatie.beslissen', herkomst: 'mens',
    semantiek: { klasse: 'hooguitEens' },
    toegang: { klasse: 'AUTHENTICATED',
      let: 'naamAuth: een mens op naam. De naam in het besluit komt uit de sessie en nooit uit het lichaam.' },
    stand: 'PROTECTED',
    bewijs: { gemeten: 'test/moderatie.test.js op de kern: zonder naam 403, zonder reden 400, een tweede besluit op ' +
      'een bericht 409 en op een persoon 404; pas een nieuwe melding opent de zaak opnieuw. test/lus-maatregel.test.js: met een ' +
      'maatregel erbij geeft een dubbele tik een maatregel en een 409; een voorstel vraagt een tweede medewerker.', op: '2026-12-30' },
    afgetekend: { ...AF, op: '2026-12-30' }
  },
  'POST /api/bezwaar/stand': {
    mutatieId: 'moderatie.bezwaar.stand', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' },
    toegang: { klasse: 'AUTHENTICATED', let: 'Alleen een besluit over iets van de sessie zelf; al het andere is 404.' },
    stand: 'NOT_APPLICABLE',
    nagekeken: 'Claude, 2026-12-30: bezwaarStand() zoekt en vormt een bestaand besluit; geen save(), geen toewijzing.',
    bewijs: { gemeten: 'test/lus-moderatie.test.js: twee keer lezen geeft hetzelfde antwoord.', op: '2026-12-30' },
    afgetekend: { ...AF, op: '2026-12-30' }
  },
  'POST /api/bezwaar': {
    mutatieId: 'moderatie.bezwaar.maken', herkomst: 'mens',
    semantiek: { klasse: 'hooguitEens' },
    toegang: { klasse: 'AUTHENTICATED', let: 'De maker komt uit de sessie; wat van een ander is, is 404.' },
    stand: 'PROTECTED',
    bewijs: { gemeten: 'test/lus-moderatie.test.js: het eerste bezwaar 200, een tweede op hetzelfde besluit 409.', op: '2026-12-30' },
    afgetekend: { ...AF, op: '2026-12-30' }
  }
};
module.exports = { CONTRACTEN };
