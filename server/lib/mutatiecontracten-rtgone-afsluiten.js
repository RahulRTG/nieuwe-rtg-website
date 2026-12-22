/* ============================================================================
   HET MUTATIECONTRACT VAN DE TERUGWEG IN RTG ONE
   (/api/rtgone/intentie/herzie, /frictie/sluit, /automatisering/vervalt,
   /goedkeuring/intrek; de kern staat in server/kern/rtgone-afsluiten.js).

   EEN TOESTANDSCONTROLE EN GEEN DUPLICAATLAAG. Er wordt geen sleutel herkend.
   Elke route zet een ding van zijn open stand naar een eindstand en weigert
   daarna met 400, omdat het ding niet meer open is. Een herhaling kan dus geen
   tweede effect hebben; dat de tweede oproep een andere status geeft dan de
   eerste, is precies wat een toestandscontrole doet.

   De uitzondering is `intentie/herzie` met uitkomst `bevestigd`: die laat de
   intentie actief en schrijft de opgegeven datum opnieuw. Twee keer dezelfde
   oproep laat dezelfde datum achter; ook daar is de stand na een en na twee
   oproepen gelijk.
   ========================================================================== */
'use strict';

const OP = '2026-12-22';

/* Opgesteld door Claude op grond van de toets die in dezelfde sessie is
   gedraaid, niet door een mens nagelezen. Wie hem naleest, vervangt deze regel
   door zijn naam. */
const AFGETEKEND = {
  door: 'Claude, op grond van test/rtgone-afsluiten.test.js tegen een wegwerpserver; niet door een mens nagelezen',
  op: OP
};

const contract = (mutatieId, gemeten) => ({
  mutatieId, herkomst: 'mens',
  semantiek: { klasse: 'idempotent' },
  toegang: { klasse: 'AUTHENTICATED', deur: 'officeAuth' },
  stand: 'PROTECTED',
  bewijs: { gemeten, op: OP },
  afgetekend: AFGETEKEND
});

const CONTRACTEN = {
  'POST /api/rtgone/intentie/herzie': contract('rtgone.intentie.herzie',
    'test/rtgone-afsluiten.test.js: bevestigen zet de nieuwe datum en laat de intentie actief; afsluiten zet de eindstand met reden, en elke oproep daarna geeft 400 zonder de intentie te veranderen'),
  'POST /api/rtgone/frictie/sluit': contract('rtgone.frictie.sluit',
    'test/rtgone-afsluiten.test.js: de eerste oproep sluit de frictie met reden en haalt haar uit de verborgen kosten; de tweede geeft 400 en laat de stand staan'),
  'POST /api/rtgone/automatisering/vervalt': contract('rtgone.automatisering.vervalt',
    'test/rtgone-afsluiten.test.js: de eerste oproep zet voorbereid op vervallen zonder de belofte te raken; de tweede geeft 400, en uitvoeren daarna ook'),
  'POST /api/rtgone/goedkeuring/intrek': contract('rtgone.goedkeuring.intrek',
    'test/rtgone-afsluiten.test.js (op de kern): alleen de aanvrager trekt in, alleen in de stand wacht; een ander, de gedeelde kantoorcode en een al besloten voorstel worden geweigerd zonder dat er iets wordt bewaard')
};

module.exports = { CONTRACTEN };
