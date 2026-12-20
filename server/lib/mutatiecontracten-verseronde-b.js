/* ============================================================================
   MUTATIECONTRACTEN -- DE VERSE PROEFRONDE, DEEL B: DE VIJF DIE NIET BESCHERMD
   ZIJN.

   Deel van ./mutatiecontracten.js; de kop van ./mutatiecontracten-verseronde.js
   legt uit hoe de zesentwintig bovenkwamen. Dit is een splitsing op de naad die
   daar al stond: de eenentwintig beschermde routes daar, de vijf andere hier.

   EEN LEEST, TWEE ZIJN EEN BEWUSTE TWEEDE HANDELING, en bij TWEE kan de proef
   het antwoord nog niet geven. Die laatste twee staan hier met de hand op
   BLOCKED_BY_TEST_FIXTURE, omdat de afleidgang ze niet meer herkent en het
   voorstel dat hij voor een ervan deed (NOT_APPLICABLE) niet klopt:

     /api/office/salon/belang/beoordeel  doet zonder model niets en zegt dat
        ook. Met een model beoordeelt hij wachtende posts, bewaart en schrijft
        een auditregel. De proefwereld heeft geen model.
     /api/supplier/tijdzone  overschrijft een veld met wat in het lijf staat.
        De proef stuurde geen zone, dus er viel niets te overschrijven.
   ========================================================================== */
'use strict';

const { OP, AFGETEKEND, auth, RONDE } = require('./mutatiecontracten-verseronde');

const CONTRACTEN = Object.fromEntries([
  ['POST /api/bedrijf/indienst', {
    mutatieId: 'bedrijf.indienst', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' },
    toegang: { klasse: 'OBJECT_SCOPED', objectVeld: 'werkruimte' },
    stand: 'NOT_APPLICABLE',
    bewijs: { gemeten: RONDE + ': vijf geslaagde oproepen, drie met een sleutel en twee kaal, en geen van de ' +
      'vijf liet iets achter in de gemeten collecties; op de twee kale telde de effectmeter `geen`', op: OP },
    nagekeken: 'Claude, ' + OP + ': de handler in server/bedrijf/indienst.js gaat door werkPoort en rekent ' +
      'dan per actief lid de stand uit met stand(), die alleen leest (eigenVeld met een losse terugval, ' +
      'geen aanleg). Geen save(), geen bestand, geen mail en geen externe aanroep. De schrijvende zus is ' +
      '/api/bedrijf/indienst/stap.',
    afgetekend: AFGETEKEND
  }],

  ['POST /api/metier/ai/oefen', {
    mutatieId: 'metier.ai.oefen', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' },
    toegang: auth,
    stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'een tweede oefenvraag is een tweede vraag: oefengesprek() in kern/metier/ai.js bewaart niets en ' +
      'gaat bij elke oproep opnieuw naar het model. Wie een andere vraag of nieuwe feedback wil, vraagt het ' +
      'opnieuw en hoort een vers antwoord te krijgen',
    bewijs: { gemeten: RONDE + ', kale ronde: twee geslaagde oproepen zonder spoor in de gemeten collecties, ' +
      'en de effectmeter telde op allebei `geen`. Dat zwijgen is hier geen nul: een externe aanroep staat ' +
      'in NIET_GEMETEN van server/effectmeter.js, en de proefwereld heeft geen model, dus gemeten is de ' +
      'handmatige terugval', op: OP },
    afgetekend: AFGETEKEND
  }],

  ['POST /api/supplier/paspoort/vraag', {
    mutatieId: 'supplier.paspoort.vraag', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' },
    toegang: auth,
    stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'elke controle van iemands verificatiestatus is een inzage: vraag() in ' +
      'kern/paspoort/verzoeken.js schrijft er een regel van in het paspoortjournaal en meldt haar aan het ' +
      'lid ("controleerde uw verificatiestatus"). Een tweede controle samenvouwen zou een inzage uit het ' +
      'journaal en uit het zicht van het lid halen. Niet gemeten: de niveaus idkaart en paspoort, waar elke ' +
      'oproep een eigen verzoek aan het lid aanmaakt',
    bewijs: { gemeten: RONDE + ', kale ronde op niveau bevestiging: twee woordelijk gelijke oproepen ' +
      'slaagden allebei en schreven allebei in `paspoortLog` en `notifications`', op: OP },
    afgetekend: AFGETEKEND
  }],

  ['POST /api/office/salon/belang/beoordeel', {
    mutatieId: 'office.salon.belang.beoordeel', herkomst: 'mens',
    semantiek: { klasse: 'onbekend' },
    toegang: auth,
    stand: 'BLOCKED_BY_TEST_FIXTURE',
    watErMoetKomen: 'een model in de proefwereld en Salon-posts die op een oordeel wachten. Zonder model ' +
      'antwoordt routes/kantoren/salon.js met de heuristiekstand en verandert er niets; dat is wat de ' +
      'ronde van 17 december 2026 mat (twee keer 200, geen spoor, effectmeter `geen`). Met een model ' +
      'beoordeelt hij de wachtende posts, bewaart en schrijft een auditregel, en over DAT pad zegt de ' +
      'meting niets.',
    afgetekend: AFGETEKEND
  }],

  ['POST /api/supplier/tijdzone', {
    mutatieId: 'supplier.tijdzone', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' },
    toegang: auth,
    stand: 'BLOCKED_BY_TEST_FIXTURE',
    watErMoetKomen: 'een geldige zone in het proeflijf, bijvoorbeeld { tijdzone: "Europe/Madrid" }, in ' +
      'scripts/lib/idemwereld.js. De ronde van 17 december 2026 stuurde er geen: de handler in ' +
      'routes/supplier.js wiste een veld dat er niet was en riep save() aan zonder dat de zaak ' +
      'veranderde. Gelezen is dat de handler een veld overschrijft met de waarde uit het lijf, en dat is ' +
      'idempotent; gemeten is het pas als de eerste oproep iets schrijft.',
    afgetekend: AFGETEKEND
  }]
]);

module.exports = { CONTRACTEN };
