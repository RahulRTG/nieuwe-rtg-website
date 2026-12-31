/* EEN ZENDING VAN BEIDE KANTEN: de ontvanger koppelt zijn code, hoort elke stap, weigert of
   meldt schade, de vervoerder antwoordt, en komen zij er niet uit dan is er de klachtweg. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const lusFixture = require('./lib/lus-fixture');

let f, ik, ander, zaak, n = 0;
const idem = () => 'vrachtlus-proef-' + String(++n).padStart(6, '0');
const boek = async (naar = 'Spanje') => (await f.ok('/api/supplier/vracht/maak', { idem: idem(), klant: 'Atelier', inhoud: 'Zijden stoffen', gewichtKg: 12, colli: 2,
  van: { plaats: 'Madrid', land: 'Spanje' }, naar: { plaats: 'Ibiza', land: naar }, etappes: [{ modaliteit: 'weg', van: 'Madrid', naar: 'Ibiza' }] }, zaak)).zending;
const stap = (wat, id, key) => f.ok('/api/supplier/vracht/' + wat, { id, idem: key || idem() }, zaak);
const antwoord = (id, wat, tekst, key) => f.post('/api/supplier/vracht/antwoord', { id, wat, tekst, idem: key || idem() }, zaak);
const post = async (l, ref) => (await f.ok('/api/notifications', {}, l.token)).notifications.filter(x => x.title === 'Uw zending ' + ref);
const bel = async titel => (await f.ok('/api/supplier/state', {}, zaak)).state.notifications.filter(x => x.title === titel);
const mijn = async l => (await f.ok('/api/vracht/mijn', {}, l.token)).zendingen;

test.before(async () => { f = await lusFixture('vracht'); ik = await f.lid('Ontvanger'); ander = await f.lid('Iemand Anders'); zaak = await f.manager('TERRAMAR'); });
test.after(() => f && f.klaar());

test('koppelen, elke stap een bericht, schade met antwoord, en dan de klachtweg', async () => {
  const z = await boek();
  assert.equal((await f.post('/api/vracht/koppel', { code: 'VRT-bestaat-niet' }, ik.token)).status, 404);
  assert.equal((await f.post('/api/vracht/koppel', { code: z.volgcode })).status, 401);
  for (let i = 0; i < 2; i++) assert.equal((await f.ok('/api/vracht/koppel', { code: z.volgcode }, ik.token)).zending.vervoerder, 'TerraMar Cargo');
  assert.equal((await f.post('/api/vracht/koppel', { code: z.volgcode }, ander.token)).status, 409, 'een zending heeft een ontvanger');
  assert.equal((await bel('De ontvanger volgt zending ' + z.ref)).length, 1);

  const bord = (await f.ok('/api/supplier/vracht', {}, zaak)).zendingen.find(x => x.id === z.id);
  assert.deepEqual(Object.keys(bord.ontvanger).sort(), ['at', 'codenaam']);
  assert.equal(bord.ontvanger.codenaam, ik.codenaam);

  assert.equal((await f.post('/api/vracht/schade', { ref: z.ref, tekst: 'Kapot' }, ik.token)).status, 409, 'nog niet afgeleverd');
  const sleutel = idem();
  await stap('etappe', z.id, sleutel); await stap('etappe', z.id, sleutel);
  let b = await post(ik, z.ref);
  assert.equal(b.length, 1, 'een herhaalde opdracht belt niet nog eens');
  assert.match(b[0].body, /Aangekomen in Ibiza/); assert.equal(b[0].link, '/apps/mijnmall.html#vracht');
  await f.ok('/api/supplier/vracht/melding', { id: z.id, tekst: 'Bel Jan op 0612345678', idem: idem() }, zaak);
  assert.doesNotMatch((await post(ik, z.ref))[0].body, /Jan|06/, 'vrije tekst staat niet in een melding');
  await stap('afleveren', z.id);
  assert.match((await post(ik, z.ref))[0].body, /Afgeleverd/);

  const schade = { ref: z.ref, tekst: 'Een rol is nat geworden' };
  assert.equal((await f.post('/api/vracht/schade', schade, ander.token)).status, 404);
  await f.ok('/api/vracht/schade', schade, ik.token);
  assert.equal((await f.ok('/api/vracht/schade', schade, ik.token)).al, true);
  assert.equal((await bel('Schade gemeld')).length, 1);
  assert.equal((await mijn(ik))[0].schade.length, 1);
  assert.doesNotMatch(JSON.stringify(await f.ok('/api/vracht/volg', { code: z.volgcode })), /nat geworden|ontvanger"/, 'wie alleen de code heeft leest de melding niet');

  assert.equal((await antwoord(z.id, 'schade', '')).status, 400);
  const k = idem();
  for (let i = 0; i < 2; i++) assert.equal((await antwoord(z.id, 'schade', 'Wij halen de rol op.', k)).status, 200);
  assert.equal((await post(ik, z.ref)).filter(x => /geantwoord op de schademelding/.test(x.body)).length, 1);
  assert.equal((await mijn(ik))[0].schade[0].antwoord, 'Wij halen de rol op.');
  assert.equal((await antwoord(z.id, 'loskoppelen')).status, 409, 'een zaak laat een melding niet verdwijnen');

  const rij = (await f.ok('/api/mall/bestellingen', {}, ik.token)).bestellingen.find(x => x.soort === 'vracht');
  assert.deepEqual([rij.id, rij.stand, rij.aanbieder, rij.bedrag], [z.ref, 'klaar', 'TerraMar Cargo', null]);
  const klacht = { soort: 'vracht', ref: z.ref, tekst: 'De vervoerder lost de schade niet op.' };
  assert.equal((await f.post('/api/service/klacht', klacht, ander.token)).status, 404);
  assert.match((await f.ok('/api/service/klacht', klacht, ik.token)).klacht.over.titel, /Zijden stoffen bij TerraMar/);
});

test('weigeren zet de zending stil; de vervoerder biedt opnieuw aan of neemt haar terug', async () => {
  const z = await boek();
  await f.ok('/api/vracht/koppel', { code: z.volgcode }, ik.token);
  assert.equal((await f.post('/api/vracht/weiger', { ref: z.ref, reden: '' }, ik.token)).status, 400);
  await f.ok('/api/vracht/weiger', { ref: z.ref, reden: 'Verkeerde kleur' }, ik.token);
  assert.equal((await f.ok('/api/vracht/weiger', { ref: z.ref, reden: 'Verkeerde kleur' }, ik.token)).al, true);
  assert.equal((await bel('Zending geweigerd')).length, 1);
  assert.equal((await f.post('/api/supplier/vracht/etappe', { id: z.id, idem: idem() }, zaak)).status, 400, 'zij staat stil');

  assert.equal((await antwoord(z.id, 'opnieuw', 'De kleur klopt met uw bestelling.')).body.zending.status, 'onderweg');
  await stap('etappe', z.id);
  // nu weigert de ontvanger aan de deur en legt de vervoerder het vast
  assert.equal((await antwoord(z.id, 'weigering', 'Niemand wilde tekenen')).body.zending.status, 'geweigerd');
  const terug = await antwoord(z.id, 'retour', 'Wij brengen haar terug.');
  assert.equal(terug.body.zending.status, 'retour');
  assert.match((await post(ik, z.ref))[0].body, /terug naar de afzender/);
  assert.equal((await antwoord(z.id, 'opnieuw', 'Toch nog')).status, 409);
});

test('de verkeerde ontvanger los, en een lid dat weggaat laat niets achter', async () => {
  const z = await boek();
  await f.ok('/api/vracht/koppel', { code: z.volgcode }, ander.token);
  assert.equal((await antwoord(z.id, 'loskoppelen')).status, 200);
  assert.deepEqual(await mijn(ander), []);
  assert.equal((await post(ander, z.ref)).length, 1);
  await f.ok('/api/vracht/koppel', { code: z.volgcode }, ik.token);
  await f.ok('/api/vracht/los', { ref: z.ref }, ik.token);
  assert.equal((await f.post('/api/vracht/los', { ref: z.ref }, ik.token)).status, 404);

  const data = { vracht: { X: [{ ref: 'VR-1', ontvanger: { key: 'user-1', codenaam: 'C' }, weigering: { reden: 'geheim', door: 'ontvanger' }, schade: [{ tekst: 'geheim' }] },
    { ref: 'VR-2', ontvanger: { key: 'user-2', codenaam: 'D' }, schade: [{ tekst: 'van een ander' }] }] } };
  const uitvoer = require('../server/kern/identiteit/eigenuitvoer')({ opslag: () => data })('user-1').zendingen;
  assert.deepEqual(uitvoer.map(x => x.zending), ['VR-1']);
  const { vracht } = require('../server/kern/vracht')({ db: { data }, save() {}, crypto: require('node:crypto'), schoon: String });
  assert.equal(vracht.ontvanger.ontvangerVergeet('user-1'), 1);
  assert.doesNotMatch(JSON.stringify(data.vracht.X[0]), /geheim|user-1|"C"/);
  assert.match(JSON.stringify(data.vracht.X[1]), /van een ander/);
});
