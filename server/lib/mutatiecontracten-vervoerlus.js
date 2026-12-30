/* ============================================================================
   MUTATIECONTRACTEN -- RITTEN, TICKETS EN VRACHT: de routes die een halve lus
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
  'POST /api/mob/betaal': eens('mob.betaal',
    'Alleen de reiziger zelf, alleen het bedrag dat hij bevestigde, en alleen na een gereden rit.',
    'test/ritlus.test.js: twee tikken tegelijk schrijven een keer af en maken een factuur.'),
  'POST /api/supplier/activiteit/annuleer': eens('activiteit.slot.annuleer',
    'managerOnly met actueel gezag; alleen een tijdslot van de eigen zaak, en pas na bevestiging.',
    'test/slotannulering.test.js: twee keer tegelijk en nog eens drukken betaalt elke gast een keer terug.'),
  'POST /api/supplier/mob/zegaf': eens('mob.vervoerder.zegaf',
    'supplierAuth; alleen een rit die bij deze vervoerder staat, anders 403.',
    'test/ritlus.test.js: een tweede keer geeft hetzelfde antwoord en geen tweede bericht.'),
  'POST /api/supplier/mob/terugbetaal': eens('mob.vervoerder.terugbetaal',
    'managerOnly; alleen een eigen rit die via RTG Pay is betaald.',
    'test/ritlus.test.js: twee keer terugbetalen boekt een keer.'),
  'POST /api/supplier/mob/rekening/factuur': eens('mob.zakenrit.factuur',
    'managerOnly met actueel gezag; alleen eigen gereden ritten op rekening van dit bedrijf.',
    'test/zakenrit-factuur.test.js: twee keer tegelijk geeft een factuur en een 409.')
};
module.exports = { CONTRACTEN };
