/* Reageren in de ledenapp (/api/comment) volgt de regels van De Salon zelf: de maker hoort
   het, zijn keuze "niemand" of "vrienden" geldt, de schrijver kan zijn reactie weghalen, en
   wie elkaar blokkeert leest elkaar niet. Draai los: node --test test/salon-reactie-lus.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper');
const lusFixture = require('./lib/lus-fixture');

let f, maker, lezer, derde;
const lid = async naam => { const l = await f.lid(naam); h.maakBetaaldRtgTestaccount(f.map, l.email);
  l.key = 'user-' + (await f.ok('/api/office/balie/zoek', { codenaam: l.codenaam }, f.een)).treffers[0].id; return l; };
const vriend = async (a, b) => { await f.ok('/api/member/connect', { key: b.key }, a.token); await f.ok('/api/member/connect/respond', { key: a.key, action: 'accept' }, b.token); };
const hoort = async (wie, re) => (await f.ok('/api/notifications', {}, wie.token)).notifications.filter(n => re.test(n.body)).length;
const post = async (wie, id) => (await f.ok('/api/state', {}, wie.token)).state.posts.find(p => p.id === id);
const plaats = async extra => (await f.ok('/api/salon/plaats', { tekst: 'Zonsopkomst boven de duinen', publiek: 'vrienden', ...extra }, maker.token)).post.id;

test.before(async () => { f = await lusFixture('salonreactie'); maker = await lid('Maker'); lezer = await lid('Lezer'); derde = await lid('Derde');
  await vriend(lezer, maker); await vriend(derde, maker); });
test.after(() => f && f.klaar());

test('de maker krijgt een bericht, een dubbele tik telt een keer, en de schrijver haalt zijn reactie weg', async () => {
  const id = await plaats({});
  const lijf = { postId: id, text: 'Wat een licht @' + derde.codenaam.split(' ')[0], idem: 'r1' };
  const een = await Promise.all([f.post('/api/comment', lijf, lezer.token), f.post('/api/comment', lijf, lezer.token)]);
  assert.deepEqual(een.map(r => r.status), [200, 200]);
  assert.equal(await hoort(maker, /Nieuwe reactie op je Salon-post/), 1);
  const c = (await post(lezer, id)).comments;
  assert.equal(c.length, 1); assert.equal(c[0].mijn, true); assert.equal(c[0].who, lezer.codenaam);
  assert.equal((await post(maker, id)).comments[0].mijn, false);
  assert.ok((await f.post('/api/salon/reactie-weg', { id, reactieId: c[0].id }, derde.token)).status >= 400);
  await f.ok('/api/salon/reactie-weg', { id, reactieId: c[0].id }, lezer.token);
  assert.equal((await post(maker, id)).comments.length, 0);
});

test('"niemand mag reageren" geldt ook in de app', async () => {
  const id = await plaats({ reactiesVan: 'niemand' });
  const p = await post(lezer, id);
  assert.equal(p.canEngage, false); assert.equal(p.beperkt, true);
  const r = await f.post('/api/comment', { postId: id, text: 'Toch even' }, lezer.token);
  assert.equal(r.status, 400); assert.match(r.body.error, /beperkt/);
  assert.equal((await post(maker, id)).comments.length, 0);
  await f.ok('/api/comment', { postId: id, text: 'Zelf mag ik wel' }, maker.token);
});

test('wie iemand blokkeert, leest zijn reacties niet onder de post van een ander', async () => {
  const id = await plaats({});
  await f.ok('/api/comment', { postId: id, text: 'Mooi' }, derde.token);
  assert.equal((await post(lezer, id)).comments.length, 1);
  await f.ok('/api/member/block', { key: derde.key }, lezer.token);
  assert.equal((await post(lezer, id)).comments.length, 0);
  assert.equal((await post(maker, id)).comments.length, 1);
});

const management = async () => { const man = (await f.ok('/api/supplier/roster', { code: 'KIKUNOI' })).staff.find(x => x.role === 'manager');
  return (await f.ok('/api/supplier/login', { code: 'KIKUNOI', staffId: man.id, pin: '1234' })).token; };

test('een zaak haalt haar eigen post weg; wie een code heeft houdt hem', async () => {
  const zaak = await management();
  const los = (await f.ok('/api/supplier/salon/post', { text: 'De kaart met een fout erin' }, zaak)).postId;
  await f.ok('/api/salon/reageer', { id: los, tekst: 'Klopt dit?' }, (await f.ok('/api/login', { tier: 'business' })).token);
  assert.ok((await f.ok('/api/supplier/state', {}, zaak)).state.notifications.some(n => n.title === 'Nieuwe reactie'), 'de zaak hoort de reactie');
  assert.equal((await f.post('/api/supplier/salon/weg', { id: await plaats({}) }, zaak)).status, 404, 'een post van een ander');
  await f.ok('/api/supplier/salon/weg', { id: los }, zaak);
  assert.equal((await f.post('/api/supplier/salon/weg', { id: los }, zaak)).status, 404);
  assert.equal(await post(lezer, los), undefined);

  const deal = (await f.ok('/api/supplier/salon/deal', { titel: 'Tweede thee', text: 'Op dinsdag' }, zaak)).postId;
  const { code } = await f.ok('/api/salon/deal/claim', { postId: deal, idem: 'claim-sleutel-lus-0001' }, lezer.token);
  assert.equal((await f.ok('/api/supplier/salon/weg', { id: deal }, zaak)).codesOpen, 1);
  assert.equal(await post(lezer, deal), undefined);
  assert.equal(await hoort(lezer, /Tweede thee.*blijft geldig/), 1);
  assert.equal((await f.post('/api/supplier/salon/weg', { id: deal }, zaak)).status, 404);
  await f.ok('/api/supplier/salon/deal/redeem', { code, idem: 'wissel-sleutel-lus-0001' }, zaak);
});
