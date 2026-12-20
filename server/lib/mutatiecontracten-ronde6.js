/* ============================================================================
   MUTATIECONTRACTEN -- DE VIJF DIE DE ZESDE RONDE VOOR HET EERST BEREIKTE.

   Deel van ./mutatiecontracten.js, na ./mutatiecontracten-verseronde.js.

   HOE DEZE VIJF BOVENKWAMEN. De zesde volle idempotentieronde van 17 december
   2026 trekt een opslagoordeel na met een vierde oproep, en zij bereikt vijf
   routes die tot dan in de afgeleide lijst stonden ("de proef kwam er niet
   bij"). Een verse afleidgang laat ze er terecht uit vallen; zonder een
   uitspraak hier staan ze op LEGACY_PENDING_CLASSIFICATION.

   DE LAT IS DIE VAN DE VORIGE RONDE, en hij snijdt aan twee kanten. PROTECTED
   vraagt een meting waarin een echte tweede uitvoering niets naliet, plus een
   eigen afhandeling of een duplicaatregel. De idem-poort met een sleutel telt
   daarvoor niet: die vangt elke route op, wat de handler ook doet. Het is de
   derde oproep, met een VERSE sleutel, die de handler een tweede keer echt laat
   lopen.

     Twee zijn zo gemeten. Het sjabloon weghalen en de meldingen van een zaak op
        gelezen zetten: de eerste oproep veranderde de collectie, de oproep met
        een verse sleutel niet meer.
     Twee deden in de proef geen werk, en dan is er niets gemeten. De proef
        stuurde geen stap die bestond en het proeflid had geen tweede sessie.
        Gelezen is dat beide handlers idempotent zijn; gemeten is het pas als
        de eerste oproep iets doet. Ze staan met de hand op
        BLOCKED_BY_TEST_FIXTURE, met erbij wat er moet komen.
     Een draagt al een verklaring. De uitbetaalrekening van een lid staat in
        ./idemsleutels-geld.js als nietIdempotent, en die reden wordt hier
        GELEZEN en niet overgetypt.

   DE RUIS IN DEZE METING staat per route in de bewijszin. `rtgai` is de
   AI-budgettikker die de proef zelf als nog tikkend meldt; hij viel in een kale
   oproep van twee van deze routes en is geen werk van die routes.
   ========================================================================== */
'use strict';

const OP = '2026-12-17';
const AFGETEKEND = {
  door: 'Claude, handler per route gelezen op 17 december 2026 naast de meting; niet door een mens nagelezen',
  op: OP
};
const auth = { klasse: 'AUTHENTICATED' };
const RONDE = 'volle idempotentieronde (IDEMPROEF.json)';
const TIKKER = 'de AI-budgettikker die de proef zelf als nog tikkend meldt, niet deze route';

const CONTRACTEN = Object.fromEntries([
  /* ---- gemeten: de tweede echte uitvoering liet niets na ---- */
  ['POST /api/office/atelierweb/verwijder', {
    mutatieId: 'office.atelierweb.verwijder', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' },
    toegang: auth,
    stand: 'PROTECTED',
    bewijs: {
      gemeten: RONDE + ', met een vers sjabloon uit de proefwereld: de eerste oproep antwoordde 200 en ' +
        'veranderde `atelierSites`; de herhaling met dezelfde sleutel ving de idem-poort op (herhaald: ' +
        'true); de oproep met een verse sleutel antwoordde 404 en liet niets achter. De kale ronde kwam ' +
        'daarna: twee keer 404, geen spoor, effectmeter `geen`',
      op: OP
    },
    nagekeken: 'Claude, 2026-12-17. Eigen afhandeling: verwijder() in server/kern/atelierweb.js filtert ' +
      'op id en antwoordt 404 zonder save() als de lijst niet korter werd. Wat weg is, valt er niet nog ' +
      'een keer uit, en de tweede oproep zegt dat ook.',
    afgetekend: AFGETEKEND
  }],
  ['POST /api/supplier/notifications/read', {
    mutatieId: 'supplier.notifications.read', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' },
    toegang: auth,
    stand: 'PROTECTED',
    bewijs: {
      gemeten: RONDE + ': de eerste oproep veranderde `supplierNotifications`; de herhaling met dezelfde ' +
        'sleutel ving de idem-poort op (herhaald: true); de oproep met een verse sleutel antwoordde 200 ' +
        'en liet niets achter. In de kale ronde antwoordden beide oproepen 200 en telde de effectmeter ' +
        'op allebei een schrijfpoging (save() loopt altijd). In kale oproep d staat `rtgai`: dat is ' +
        TIKKER + '. Het kale oordeel van de proef rust op die tikker en draagt dit contract dus niet',
      op: OP
    },
    nagekeken: 'Claude, 2026-12-17. Eigen afhandeling: vervangend schrijven. server/routes/supplier.js ' +
      'roept per melding meldingGelezen() aan (kern/leverancier/personeelzicht.js): die zet `n.read = ' +
      'true`, of voegt de medewerker een keer toe aan `gelezenDoor` en slaat hem over als hij er al ' +
      'staat. Dezelfde vorm als POST /api/notifications/read in ./mutatiecontracten-naleesronde-b.js.',
    afgetekend: AFGETEKEND
  }],

  /* ---- de proef deed hier geen werk: gelezen, niet gemeten ---- */
  ['POST /api/foundation/gezin/ochtend/stap/verwijder', {
    mutatieId: 'foundation.gezin.ochtend.stap.verwijder', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' },
    toegang: { klasse: 'OBJECT_SCOPED', objectVeld: 'code',
      uitleg: 'het gezin uit `code` met het token dat bij dat gezin hoort (familieVan()), en daarbinnen ' +
        'alleen het eigen ritme of dat van een profiel dat je beheert (magBeheer())' },
    stand: 'BLOCKED_BY_TEST_FIXTURE',
    watErMoetKomen: 'een stap die bestaat: eerst POST /api/foundation/gezin/ochtend/stap, dan het id van ' +
      'die stap als `stapId` in het proeflijf (scripts/lib/idemwereld.js). De ronde van 17 december 2026 ' +
      'stuurde geen bestaande stap: vijf keer 200, de effectmeter telde op beide kale oproepen een ' +
      'schrijfpoging (save() loopt altijd) en buiten een tikker veranderde geen van de vijf een gemeten ' +
      'collectie: in kale oproep e staat `rtgai`, ' + TIKKER + '. Gelezen is dat ' +
      'server/foundation/gasten/ochtend.js ' +
      '`stappen` en `done` filtert op het id, en dat is idempotent; gemeten is het pas als de eerste ' +
      'oproep een stap weghaalt.',
    afgetekend: AFGETEKEND
  }],
  ['POST /api/mijn/sessies/sluit-overige', {
    mutatieId: 'mijn.sessies.sluit-overige', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' },
    toegang: auth,
    stand: 'BLOCKED_BY_TEST_FIXTURE',
    watErMoetKomen: 'een tweede sessie van het proeflid, zodat de eerste oproep zichtbaar iets sluit. De ' +
      'ronde van 17 december 2026 zag vijf keer 200, geen spoor in de gemeten collecties en effectmeter ' +
      '`geen` op beide kale oproepen: de eerste oproep sloot niets dat de proef kan zien. Het voorstel ' +
      'van de afleidgang (NOT_APPLICABLE) klopt toch niet: ' +
      'server/routes/member/sessies.js trekt elke andere sessie van het lid in, sluit haar in het ' +
      'sessieregister en legt bij elke druk een regel `sessies-gesloten` in het handelingsspoor, ook met ' +
      'aantal 0. Gelezen is dat een tweede druk niets meer vindt om te sluiten; gemeten is het pas als ' +
      'de eerste er een sluit. De regel in het spoor per druk is een vastlegging en hoort te blijven.',
    afgetekend: AFGETEKEND
  }],

  /* ---- de verklaring staat er al ---- */
  ['POST /api/pay/rekening', {
    mutatieId: 'pay.rekening', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' },
    toegang: auth,
    stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: require('./idemsleutels-geld').SLEUTELS['POST /api/pay/rekening'].waarom,
    bewijs: {
      gemeten: RONDE + ': vijf geslaagde oproepen zonder spoor in de gemeten collecties, en de ' +
        'effectmeter telde op beide kale oproepen `geen`. Die meting zegt hier niets over de ' +
        'duplicaat-as: de proef stuurt het IBAN dat de wereldopbouw al zette, en een rekening woont in ' +
        'de identiteitskluis, buiten de gemeten collecties',
      op: OP
    },
    nagekeken: 'Claude, 2026-12-17. rekeningZet() in server/kern/pay/uitbetaalrekening.js antwoordt ' +
      '`ongewijzigd` zonder te schrijven als het IBAN er al staat; dat is wat de ronde zag. Een ander ' +
      'IBAN zet `sinds` en `bruikbaarVanaf` opnieuw, ook terug naar een IBAN dat er eerder stond. ' +
      'NOT_APPLICABLE en PROTECTED zijn daarom NIET gekozen: de verklaring in ./idemsleutels-geld.js is ' +
      'de dragende uitspraak. Een laag die het derde verzoek van A, B, A beantwoordt met het antwoord op ' +
      'het eerste, laat de wachttijd omzeilen. De zaakroute met dezelfde reden staat in ' +
      './mutatiecontracten-samenvoeging.js.',
    afgetekend: AFGETEKEND
  }]
]);

module.exports = { CONTRACTEN };
