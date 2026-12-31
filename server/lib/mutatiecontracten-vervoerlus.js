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

/* Een leesroute: verandert niets, dus er valt ook niets te dubbelen. */
const lees = (mutatieId, let_, nagekeken, gemeten) => ({
  mutatieId, herkomst: 'mens', semantiek: { klasse: 'idempotent' },
  toegang: { klasse: 'AUTHENTICATED', let: let_ }, stand: 'NOT_APPLICABLE', nagekeken,
  bewijs: { gemeten: 'tegen een draaiende server: ' + gemeten, op: OP }, afgetekend: AF
});

const CONTRACTEN = {
  'POST /api/mob/betaal': eens('mob.betaal',
    'Alleen de reiziger zelf, alleen het bedrag dat hij bevestigde, en alleen na een gereden rit.',
    'test/ritlus.test.js: twee tikken tegelijk schrijven een keer af en maken een factuur.'),
  'POST /api/supplier/activiteit/annuleer': eens('activiteit.slot.annuleer',
    'managerOnly met actueel gezag; alleen een tijdslot van de eigen zaak, en pas na bevestiging.',
    'test/slotannulering.test.js: twee keer tegelijk en nog eens drukken betaalt elke gast een keer terug.'),
  'POST /api/vracht/koppel': eens('vracht.ontvanger.koppel',
    'Lid met een geldige volgcode; een zending heeft een ontvanger.', 'test/vrachtlus.test.js: nog eens koppelen geeft dezelfde zending en een bericht.'),
  'POST /api/vracht/los': eens('vracht.ontvanger.los',
    'Alleen de eigen gekoppelde zending.', 'test/vrachtlus.test.js: de tweede keer is er niets meer bij dit lid, 404.'),
  'POST /api/vracht/weiger': eens('vracht.ontvanger.weiger',
    'Alleen de eigen zending, voor aflevering, met een reden.', 'test/vrachtlus.test.js: twee keer weigeren geeft de vervoerder een bericht.'),
  'POST /api/vracht/schade': eens('vracht.ontvanger.schade',
    'Alleen de eigen, afgeleverde zending.', 'test/vrachtlus.test.js: dezelfde melding twee keer blijft er een.'),
  'POST /api/supplier/vracht/antwoord': eens('vracht.ontvanger.antwoord',
    'Vrachtzaak, eigen zending; de opdrachtsleutel staat bij de zending.', 'test/vrachtlus.test.js: dezelfde sleutel geeft een antwoord en een bericht.'),
  'POST /api/supplier/mob/zegaf': eens('mob.vervoerder.zegaf',
    'supplierAuth; alleen een rit die bij deze vervoerder staat, anders 403.',
    'test/ritlus.test.js: een tweede keer geeft hetzelfde antwoord en geen tweede bericht.'),
  'POST /api/supplier/mob/terugbetaal': eens('mob.vervoerder.terugbetaal',
    'managerOnly; alleen een eigen rit met een geslaagde RTG Pay-betaling.',
    'test/ritlus.test.js: twee keer terugbetalen boekt een keer.'),
  'POST /api/supplier/mob/rekening/factuur': eens('mob.zakenrit.factuur',
    'managerOnly met actueel gezag; alleen eigen gereden ritten op rekening van dit bedrijf.',
    'test/zakenrit-factuur.test.js: twee keer tegelijk geeft een factuur en een 409.'),
  'POST /api/vracht/mijn': lees('vracht.ontvanger.lezen', 'De lidsleutel komt uit de sessie; alleen zendingen die aan dit lid gekoppeld zijn.',
    'vracht-ontvanger.js lijst() filtert en projecteert; de zending zelf verandert niet.',
    'test/vrachtlus.test.js: na elke stap opnieuw gelezen.'),
  'POST /api/supplier/mob/rekening': lees('mob.zakenrit.lezen', 'managerOnly; de vervoerder komt uit het token.',
    'zakenritOpen() telt eigen ritten per bedrijf en maand op; geen save().',
    'test/zakenrit-factuur.test.js: leest wat er nog te factureren is.')
};
module.exports = { CONTRACTEN };
