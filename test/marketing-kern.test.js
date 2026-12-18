/* Het marketingteam van een zaak, de motor (server/kern/marketing/,
   MARKETING.md par. 1 en 2). Deze toets houdt vast:
     - het merkdossier is versiegebonden en append-only, en een verouderde
       versie geeft 409 in plaats van stil te overschrijven;
     - de huisregels staan vast en houden goedkeuren tegen;
     - een voorstel verandert NIETS buiten de balie (MARKETING.md par. 4, de
       proef die dit eerlijk houdt);
     - een besluit is een eindpunt, en een niet-aangesloten uitgang zegt dat.
   Draai: node --test test/marketing-kern.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/marketing');
const V = require('../server/kern/marketing/vorm');

const DOSSIER = {
  versie: 0,
  voice: { aanspreekvorm: 'u', welWoorden: ['ingetogen'], nietWoorden: ['goedkoop'], voorbeelden: ['Welkom terug.'] },
  regels: ['Geen kortingen noemen.'], publiek: 'Gasten die rust zoeken.', uitgangen: ['website', 'rtmail', 'extern']
};

function wereld(uitgangen) {
  const db = { data: { suppliers: [{ code: 'ZAAK' }], posts: [], rtmail: { berichten: [] } } };
  let saves = 0;
  const m = maak({ db, save: () => { saves++; }, uitgangen });
  return { db, m, saves: () => saves };
}

test('1. een nieuw dossier begint op versie 0 en draagt de vaste huisregels', () => {
  const { m } = wereld();
  const r = m.dossier.lees('ZAAK');
  assert.equal(r.versie, 0);
  assert.equal(r.dossier, null);
  assert.deepEqual(r.huisregels.map((h) => h.id), V.HUISREGELS.map((h) => h.id));
});

test('2. lezen schept niets in de opslag', () => {
  const { db, m } = wereld();
  m.dossier.lees('ZAAK');
  m.balie.lijst('ZAAK');
  assert.equal('merkdossiers' in db.data, false);
  assert.equal('marketingbalie' in db.data, false);
});

test('3. zetten schrijft een nieuwe versie en laat de vorige staan', () => {
  const { db, m } = wereld();
  assert.equal(m.dossier.zet('ZAAK', DOSSIER, 'mgr').versie, 1);
  assert.equal(m.dossier.zet('ZAAK', { ...DOSSIER, versie: 1, publiek: 'Anders.' }, 'mgr').versie, 2);
  const versies = db.data.merkdossiers.ZAAK.versies;
  assert.equal(versies.length, 2);
  assert.equal(versies[0].publiek, 'Gasten die rust zoeken.');
  assert.equal(m.dossier.lees('ZAAK').dossier.publiek, 'Anders.');
});

test('4. een verouderde versie geeft 409 en schrijft niets', () => {
  const { db, m } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const r = m.dossier.zet('ZAAK', { ...DOSSIER, versie: 0 }, 'ander');
  assert.equal(r.status, 409);
  assert.equal(db.data.merkdossiers.ZAAK.versies.length, 1);
});

test('5. aanspreekvorm en minstens een bekende uitgang zijn verplicht', () => {
  const { m } = wereld();
  assert.equal(m.dossier.zet('ZAAK', { ...DOSSIER, voice: { aanspreekvorm: 'jij' } }).status, 400);
  assert.equal(m.dossier.zet('ZAAK', { ...DOSSIER, uitgangen: ['tiktok'] }).status, 400);
});

test('6. zonder dossier geen voorstel, en alleen langs een uitgang uit het dossier', () => {
  const { m } = wereld();
  assert.equal(m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'website', concept: 'Hallo' }).status, 409);
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  assert.equal(m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'salon', concept: 'Hallo' }).status, 400);
  assert.equal(m.balie.voorstel('ZAAK', { soort: 'reclame', uitgang: 'website', concept: 'Hallo' }).status, 400);
  const r = m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'website', concept: 'Hallo' });
  assert.equal(r.ok, true);
  assert.equal(r.voorstel.bron.dossierversie, 1);
  assert.equal(r.voorstel.status, 'wacht');
});

test('7. een voorstel verandert niets buiten de balie', () => {
  const { db, m } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const voor = JSON.parse(JSON.stringify(db.data));
  m.balie.voorstel('ZAAK', { soort: 'mail', uitgang: 'rtmail', concept: 'Een rustige avond.' });
  const na = db.data;
  const veranderd = Object.keys({ ...voor, ...na }).filter((k) => JSON.stringify(voor[k]) !== JSON.stringify(na[k]));
  assert.deepEqual(veranderd, ['marketingbalie']);
});

test('8. de huisregels houden goedkeuren tegen; aanpassen haalt de treffer weg', () => {
  const { m } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const v = m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'website', concept: 'Laatste kans: alleen vandaag!' }).voorstel;
  assert.deepEqual(v.treffers.map((t) => t.id), ['geen-urgentie']);
  const r = m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren' }, 'mgr');
  assert.equal(r.status, 422);
  assert.equal(m.balie.lijst('ZAAK').voorstellen[0].status, 'wacht');
  m.balie.beslis('ZAAK', { id: v.id, actie: 'aanpassen', concept: 'Een rustige avond bij ons.' }, 'mgr');
  assert.equal(m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren' }, 'mgr').ok, true);
});

test('9. woorden die de zaak zelf niet gebruikt, houden goedkeuren ook tegen', () => {
  const { m } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const v = m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'website', concept: 'Lekker goedkoop eten.' }).voorstel;
  assert.equal(m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren' }).status, 422);
});

test('10. een woordgroep telt alleen als los woord', () => {
  assert.equal(V.toets('Een paspoort is nodig.', null).length, 0);
  assert.equal(V.toets('Nog maar twee plekken', null).length, 1);
});

test('11. een besluit is een eindpunt', () => {
  const { m } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const v = m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'website', concept: 'Welkom.' }).voorstel;
  assert.equal(m.balie.beslis('ZAAK', { id: v.id, actie: 'afwijzen' }).ok, true);
  assert.equal(m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren' }).status, 409);
  assert.equal(m.balie.beslis('ZAAK', { id: 'bestaat-niet', actie: 'afwijzen' }).status, 404);
});

test('12. een niet-aangesloten uitgang zegt dat hij niets uitvoerde', () => {
  const { m } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const w = m.balie.voorstel('ZAAK', { soort: 'pagina', uitgang: 'website', concept: 'Over ons.' }).voorstel;
  const e = m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'extern', concept: 'Onze zomer.' }).voorstel;
  const rw = m.balie.beslis('ZAAK', { id: w.id, actie: 'goedkeuren' }).voorstel;
  const re = m.balie.beslis('ZAAK', { id: e.id, actie: 'goedkeuren' }).voorstel;
  assert.equal(rw.uitgevoerd, false);
  assert.match(rw.uitgangReden, /niet aangesloten/);
  assert.equal(re.uitgevoerd, false);
  assert.match(re.uitgangReden, /zelf te plaatsen/);
});

test('13. een aangesloten uitgang krijgt het voorstel pas na goedkeuring', () => {
  const ontvangen = [];
  const { m } = wereld({ rtmail: (code, v) => { ontvangen.push([code, v.concept]); return { ok: true }; } });
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const v = m.balie.voorstel('ZAAK', { soort: 'mail', uitgang: 'rtmail', concept: 'Een rustige avond.' }).voorstel;
  assert.equal(ontvangen.length, 0);
  const r = m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren' }, 'mgr');
  assert.equal(r.voorstel.uitgevoerd, true);
  assert.deepEqual(ontvangen, [['ZAAK', 'Een rustige avond.']]);
});

test('14. twee zaken zien elkaars balie niet', () => {
  const { m } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const v = m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'website', concept: 'Welkom.' }).voorstel;
  assert.equal(m.balie.lijst('ANDER').voorstellen.length, 0);
  assert.equal(m.balie.beslis('ANDER', { id: v.id, actie: 'goedkeuren' }).status, 404);
});
