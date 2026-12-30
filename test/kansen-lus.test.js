/* Het kansenbord rond: de plaatser hoort een reactie, kiest iemand of sluit zonder keuze, en wie
   wachtte hoort het besluit precies een keer. Met de knoppen op 390 breed in kansen-lus.e2e.js.
   Draai los: node --test test/kansen-lus.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper');
const lusFixture = require('./lib/lus-fixture');

let f, baas, een, twee, weg;
const nieuw = async naam => {
  const l = await f.lid(naam); await h.elevateTier(f.base, l.token, 'business', f.een);
  l.key = 'user-' + (await f.ok('/api/office/balie/zoek', { codenaam: l.codenaam }, f.een)).treffers[0].id;
  await f.ok('/api/zakelijk/profiel/zet', { naam, kop: 'Maker', zichtbaar: true }, l.token); return l;
};
const hoort = async (wie, re) => (await f.ok('/api/notifications', {}, wie.token)).notifications.filter(n => n.title === 'Kansenbord' && re.test(n.body));
const kans = async titel => (await f.ok('/api/zakelijk/kans', { soort: 'opdracht', titel }, baas.token)).id;

test.before(async () => { f = await lusFixture('kansen'); [baas, een, twee, weg] = [await nieuw('Bo Plaatser'), await nieuw('Een Maker'), await nieuw('Twee Maker'), await nieuw('Weg Maker')]; });
test.after(() => f && f.klaar());

test('kiezen: de gekozene en wie wachtte horen het, wie geblokkeerd is niet', async () => {
  const id = await kans('Illustrator gezocht');
  for (const l of [een, twee, weg]) await f.ok('/api/zakelijk/kans/reageer', { id, tekst: 'Ik kan dit' }, l.token);
  await f.ok('/api/zakelijk/kans/reageer', { id, tekst: 'Nog iets' }, twee.token);
  const r = await hoort(baas, /reactie op uw kans.*Illustrator/);
  assert.ok(r.length >= 1); assert.ok(!/Maker/.test(r[0].body), 'geen naam in de melding'); assert.ok(r[0].link);
  await f.ok('/api/member/block', { key: weg.key }, baas.token);
  assert.equal((await f.post('/api/zakelijk/kans/sluit', { id, keuze: weg.key }, baas.token)).status, 404);
  assert.equal((await f.post('/api/zakelijk/kans/sluit', { id, keuze: een.key }, twee.token)).status, 403);
  const dubbel = await Promise.all([1, 2].map(() => f.post('/api/zakelijk/kans/sluit', { id, keuze: een.key }, baas.token)));
  assert.deepEqual(dubbel.map(x => x.status).sort(), [200, 409]);
  assert.equal((await hoort(een, /koos u.*Illustrator/)).length, 1);
  assert.equal((await hoort(twee, /iemand anders.*Illustrator/)).length, 1, 'twee reacties, een bericht');
  assert.equal((await hoort(weg, /Illustrator/)).length, 0);
  const k = (await f.ok('/api/zakelijk/kansen', {}, baas.token)).kansen.find(x => x.id === id);
  assert.deepEqual(k.reacties.filter(x => x.gekozen).map(x => x.key), [een.key]);
});

test('sluiten zonder keuze: wie wachtte hoort dat er niemand gekozen is', async () => {
  const id = await kans('Drukker gezocht');
  await f.ok('/api/zakelijk/kans/reageer', { id, tekst: 'Ik druk' }, een.token);
  await f.ok('/api/zakelijk/kans/sluit', { id }, baas.token);
  assert.equal((await hoort(een, /zonder keuze.*Drukker/)).length, 1);
  assert.equal((await hoort(baas, /zonder keuze/)).length, 0);
});
