/* Nagekeken contracten van het zelf terugboeken (besluit eigenaar, 29 december
   2026): een Asset-ticket terugkopen (routes/kantoren/terugkoop.js) en een
   betaalde zorgafspraak terugbetalen (kern/care/annuleren.js). */
'use strict';
const AF = { door: 'Claude (Opus 5), kern, routes en toetsen gelezen en beproefd; niet door een mens nagelezen', op: '2026-12-29' };
const CONTRACTEN = {
  'POST /api/office/asset/terugkoop': {
    mutatieId: 'asset.terugkoop.besluiten', herkomst: 'mens',
    semantiek: { klasse: 'hooguitEens' },
    toegang: { klasse: 'AUTHENTICATED', deur: 'kluisAuth' },
    stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'een open aanvraag of een gesloten verzoek geeft 409, een toestandscontrole en geen idempotentie; de boeking zelf is idempotent op het id van het verzoek (kern/assets/terugkoop.js)',
    bewijs: { gemeten: 'test/assets-terugkoop.test.js tegen een echte server: de gedeelde code 403, zonder passkey 401, en drie mensen geven een betaling', op: '2026-12-29' },
    afgetekend: AF
  },
  'POST /api/office/asset/terugkoop/opties': {
    mutatieId: 'zwaar.opties.assetterugkoop', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' },
    toegang: { klasse: 'AUTHENTICATED', deur: 'kluisAuth' },
    stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'een verse uitdaging per aanroep: een herhaalde challenge is een herbruikbare challenge',
    bewijs: { gemeten: 'test/assets-terugkoop.test.js tegen een echte server: de passkey is aan dit ene verzoek gebonden', op: '2026-12-29' },
    afgetekend: AF
  },
  'POST /api/office/asset/terugkoop/risico': {
    mutatieId: 'asset.terugkoop.risico', herkomst: 'mens',
    semantiek: { klasse: 'hooguitEens' },
    toegang: { klasse: 'AUTHENTICATED', deur: 'kluisAuth' },
    stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'een voornemen draagt een risicogoedkeuring; daarna beweegt de stand en stuit een herhaling op de toestand',
    bewijs: { gemeten: 'test/assets-terugkoop.test.js tegen een echte server: een tweede mens neemt het risico met reden en passkey, en tekent daarna niet zelf', op: '2026-12-29' },
    afgetekend: AF
  },
  'POST /api/office/asset/terugkoop/risico/opties': {
    mutatieId: 'zwaar.opties.assetterugkoop.risico', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' },
    toegang: { klasse: 'AUTHENTICATED', deur: 'kluisAuth' },
    stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'een verse uitdaging per aanroep: een herhaalde challenge is een herbruikbare challenge',
    bewijs: { gemeten: 'test/assets-terugkoop.test.js tegen een echte server: de passkey is aan dit ene voornemen gebonden', op: '2026-12-29' },
    afgetekend: AF
  },
  'POST /api/office/asset/terugkoop/risico/open': {
    mutatieId: 'asset.terugkoop.risico.lezen', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' },
    toegang: { klasse: 'AUTHENTICATED', deur: 'kluisAuth' },
    stand: 'NOT_APPLICABLE',
    nagekeken: 'routes/kantoren/terugkoop.js gelezen: filtert de voornemens en kopieert, geen save() en geen toewijzing',
    bewijs: { gemeten: 'test/assets-terugkoop.test.js tegen een echte server: de tweede mens vindt het voornemen in de lijst', op: '2026-12-29' },
    afgetekend: AF
  },
  'POST /api/supplier/care/terugbetaal': {
    mutatieId: 'care.zaak.terugbetaal', herkomst: 'mens',
    semantiek: { klasse: 'hooguitEens' },
    toegang: { klasse: 'OBJECT_SCOPED', objectVeld: 'ref', uitleg: 'alleen een afspraak van de eigen zaak (anders 404), alleen de manager, en met bevoegdheid voor de casus' },
    stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'een afspraak wordt een keer terugbetaald: daarna 409, en de boeking is idempotent op de afspraak (careterug:ref)',
    bewijs: { gemeten: 'test/care-teruggave.test.js "annuleert de aanbieder": een vreemde zaak 404, een tweede keer 409 en een boeking; test/care-teruggave.e2e.js op het scherm', op: '2026-12-29' },
    afgetekend: AF
  },
  'POST /api/supplier/care/termijn': {
    mutatieId: 'care.zaak.termijn', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' },
    toegang: { klasse: 'AUTHENTICATED', deur: 'supplierAuth', uitleg: 'alleen de manager, en alleen de aanbieders van de eigen zaak' },
    stand: 'PROTECTED',
    bewijs: { gemeten: 'test/care-teruggave.test.js "de termijn is van de aanbieder": dezelfde waarde nog eens zet hetzelfde; een ongeldige waarde 400; een bestaande afspraak verschuift niet', op: '2026-12-29' },
    afgetekend: AF
  }
};
module.exports = { CONTRACTEN };
