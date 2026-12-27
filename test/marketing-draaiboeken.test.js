/* De draaiboeken voor nurture en win-back (server/kern/marketing/draaiboeken.js
   en ./aanmelding.js, MARKETING.md par. 3.2 en par. 4 stap 5). Vast te houden:
     - alleen wie zich aanmeldde valt in een draaiboek; kopen is geen aanmelding;
     - een regel is een vraag op het moment zelf: er wordt geen segment, label of
       score per persoon bewaard, alleen de regel op het voorstel;
     - starten verstuurt niets; goedkeuren telt de ontvangers opnieuw, zodat wie
       zich intussen afmeldde er niet meer in valt;
     - de zaak ziet een aantal, nooit namen.
   Draai: node --test test/marketing-draaiboeken.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const tijdzone = require('../server/kern/tijdzone');
const klok = require('../server/lib/klok');
const maak = require('../server/kern/marketing');

const vandaag = tijdzone.datumIn(klok.datum());
const DOSSIER = { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['rtmail', 'salon'] };

function wereld(klanten) {
  const db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  const verstuurd = [];
  const uitgangen = { rtmail: (code, v, aanroep) => { verstuurd.push({ v, ontvangers: aanroep && aanroep.ontvangers }); return { ok: true, uitkomst: 'x' }; } };
  const m = maak({ db, save: () => {}, uitgangen, klanten: () => klanten || [] });
  m.dossier.zet('ZAAK', DOSSIER, 'manager');
  return { db, m, verstuurd };
}
const start = (m, body) => m.draaiboeken.start('ZAAK', { onderwerp: 'We missen u', kern: 'Kom eens langs.', ...body }, 'manager');

test('1. aanmelden en afmelden zijn per zaak en per lid, en afmelden bewaart wanneer', () => {
  const { db, m } = wereld();
  assert.equal(m.aanmelding.zet('ZAAK', 'Lid-A', true).aan, true);
  assert.deepEqual(m.aanmelding.aangemeld('ZAAK'), ['Lid-A']);
  assert.deepEqual(m.aanmelding.aangemeld('ANDERE'), []);
  assert.deepEqual(m.aanmelding.aanmeldingenVan('Lid-A').map((z) => z.zaak), ['ZAAK']);
  m.aanmelding.zet('ZAAK', 'Lid-A', false);
  assert.deepEqual(m.aanmelding.aangemeld('ZAAK'), []);
  const rij = db.data.zaakpost.ZAAK['Lid-A'];
  assert.equal(rij.aan, false);
  assert.ok(rij.op && rij.af, 'aanmelden en afmelden blijven allebei gedateerd');
  /* elke wijziging staat in het geketende toestemmingsjournaal van het lid; een herhaling niet */
  m.aanmelding.zet('ZAAK', 'Lid-A', false);
  assert.deepEqual(db.data.zaakpostjournaal['Lid-A'].map((r) => r.aan), [false, true], 'nieuwste eerst');
  assert.deepEqual(m.aanmelding.journaalVan('Lid-A'), { regels: 2, klopt: true });
  db.data.zaakpostjournaal['Lid-A'][1].aan = false;
  assert.equal(m.aanmelding.journaalVan('Lid-A').klopt, false, 'een stil teruggezette aanmelding breekt de keten');
});

test('2. kopen is geen aanmelding: een trouwe klant die zich niet aanmeldde valt nergens in', () => {
  const { m } = wereld([{ codenaam: 'Koper', aantal: 1, laatste: '2020-01-01' }]);
  assert.equal(m.draaiboeken.tel('ZAAK', { draaiboek: 'winback', dagen: 90 }).aantal, 0);
  assert.equal(m.draaiboeken.tel('ZAAK', { draaiboek: 'nurture' }).aantal, 0);
});

test('3. win-back: aangemeld en langer weg dan de grens; nurture: nooit of een keer gekocht', () => {
  const oud = tijdzone.plusDagen(vandaag, -120), recent = tijdzone.plusDagen(vandaag, -10);
  const { m } = wereld([
    { codenaam: 'Weg', aantal: 3, laatste: oud },
    { codenaam: 'Vaste', aantal: 5, laatste: recent },
    { codenaam: 'Eenmalig', aantal: 1, laatste: recent }
  ]);
  for (const c of ['Weg', 'Vaste', 'Eenmalig', 'Nieuw']) m.aanmelding.zet('ZAAK', c, true);
  assert.deepEqual(m.draaiboeken.ontvangers('ZAAK', { draaiboek: 'winback', dagen: 90 }), ['Weg']);
  assert.deepEqual(m.draaiboeken.ontvangers('ZAAK', { draaiboek: 'winback', dagen: 180 }), []);
  assert.deepEqual(m.draaiboeken.ontvangers('ZAAK', { draaiboek: 'nurture' }), ['Eenmalig', 'Nieuw']);
  const t = m.draaiboeken.tel('ZAAK', { draaiboek: 'nurture' });
  assert.equal(t.aantal, 2);
  assert.equal(t.aangemeld, 4);
  assert.equal(JSON.stringify(t).includes('Nieuw'), false, 'de telling noemt geen codenamen');
});

test('3b. de nieuwsbrief: iedereen die zich aanmeldde, en niemand die alleen kocht', () => {
  const { m } = wereld([{ codenaam: 'Koper', aantal: 4, laatste: vandaag }, { codenaam: 'Vaste', aantal: 5, laatste: vandaag }]);
  assert.deepEqual(m.draaiboeken.ontvangers('ZAAK', { draaiboek: 'nieuwsbrief' }), []);
  for (const c of ['Vaste', 'Nieuw']) m.aanmelding.zet('ZAAK', c, true);
  assert.deepEqual(m.draaiboeken.ontvangers('ZAAK', { draaiboek: 'nieuwsbrief' }).sort(), ['Nieuw', 'Vaste']);
  assert.deepEqual(m.draaiboeken.tel('ZAAK', { draaiboek: 'nieuwsbrief' }).regel, { draaiboek: 'nieuwsbrief' });
});

test('4. alleen de vaste draaiboeken en dagen', () => {
  const { m } = wereld();
  assert.equal(m.draaiboeken.tel('ZAAK', { draaiboek: 'iedereen' }).status, 400);
  assert.equal(m.draaiboeken.tel('ZAAK', { draaiboek: 'winback', dagen: 7 }).status, 400);
  assert.equal(start(m, { draaiboek: 'winback' }).status, 400);
});

test('5. starten legt alleen een voorstel met de regel op de balie en verstuurt niets', () => {
  const { db, m, verstuurd } = wereld();
  m.aanmelding.zet('ZAAK', 'Nieuw', true);
  const r = start(m, { draaiboek: 'nurture' });
  assert.equal(r.ok, true);
  assert.equal(r.aantal, 1);
  assert.deepEqual(r.voorstel.regel, { draaiboek: 'nurture' });
  assert.equal(r.voorstel.uitgang, 'rtmail');
  assert.equal(r.voorstel.status, 'wacht');
  assert.equal(verstuurd.length, 0);
  assert.equal(JSON.stringify(db.data.marketingbalie).includes('Nieuw'), false, 'geen codenaam op de balie');
});

test('6. goedkeuren telt opnieuw: wie zich intussen afmeldde valt eruit', () => {
  const { m, verstuurd } = wereld();
  m.aanmelding.zet('ZAAK', 'A', true);
  m.aanmelding.zet('ZAAK', 'B', true);
  const voorstel = start(m, { draaiboek: 'nurture' }).voorstel;
  m.aanmelding.zet('ZAAK', 'B', false);
  assert.equal(m.balie.beslis('ZAAK', { id: voorstel.id, actie: 'goedkeuren', gezienConcept: voorstel.concept }, 'manager', {}).ok, true);
  assert.deepEqual(verstuurd[0].ontvangers, ['A']);
});

test('7. een regel komt alleen van een draaiboek, niet uit een gewoon voorstel', () => {
  const { m, verstuurd } = wereld();
  m.aanmelding.zet('ZAAK', 'A', true);
  const v = m.balie.voorstel('ZAAK', { soort: 'mail', uitgang: 'rtmail', concept: 'Hallo', regel: { draaiboek: 'nurture' } }, 'manager').voorstel;
  assert.equal(v.regel, undefined);
  m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }, 'manager', {});
  assert.equal(verstuurd[0].ontvangers, undefined, 'een gewoon mailvoorstel krijgt geen ontvangers mee');
});

test('8. zonder RTMAIL als uitgang of zonder dossier start er geen draaiboek', () => {
  const db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  const m = maak({ db, save: () => {}, klanten: () => [] });
  assert.equal(start(m, { draaiboek: 'nurture' }).status, 409);
  m.dossier.zet('ZAAK', { ...DOSSIER, uitgangen: ['salon'] }, 'manager');
  assert.equal(start(m, { draaiboek: 'nurture' }).status, 400);
});
