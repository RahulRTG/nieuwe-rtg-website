/* ============================================================================
   MUTATIECONTRACTEN -- WAT VOORAF IS AFGESPROKEN: een aanbetaling voor een tafel,
   kosten bij een rit, en zelf een kaartje annuleren (30 december 2026).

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
  'POST /api/reservering/betaal': eens('tafel.aanbetaling.betaal',
    'Alleen de gast zelf, alleen het bedrag dat hij bevestigde, en alleen zolang de tafel op betaling wacht.',
    'test/tafel-vooraf.test.js: twee tikken tegelijk schrijven een keer af.'),
  'POST /api/supplier/reservering/aanbetaling/terug': eens('tafel.aanbetaling.terug',
    'managerOnly; alleen een eigen tafel waarvan de zaak het bedrag hield.',
    'test/tafel-vooraf.test.js: twee keer teruggeven boekt een keer.'),
  'POST /api/mob/ritkosten/betaal': eens('mob.ritkosten.betaal',
    'Alleen de reiziger zelf, alleen het bedrag dat hij bevestigde, en alleen als het bij deze rit is afgesproken.',
    'test/rit-kosten.test.js: twee tikken tegelijk schrijven een keer af.'),
  'POST /api/supplier/mob/ritkosten': eens('mob.ritkosten.instelling',
    'managerOnly; alleen de eigen zaak, en alleen voor ritten die daarna worden geboekt.',
    'test/rit-kosten.test.js: dezelfde instelling twee keer geeft dezelfde stand.'),
  'POST /api/supplier/mob/ritkosten/vervalt': eens('mob.ritkosten.vervalt',
    'managerOnly; alleen een rit van de eigen zaak, met een reden die de reiziger leest.',
    'test/rit-kosten.test.js: twee keer teruggeven boekt een keer.')
};
module.exports = { CONTRACTEN };
