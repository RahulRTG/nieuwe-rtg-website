/* De meerjarige gift: voorstellen, vastleggen, weigeren, stoppen, verlopen en wissen, via de
   echte routes en met de berichten erbij. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const rtflus = require('./lib/rtflus-fixture');
let f, gever;
const P = 'gift/plan/';
const voorstel = async (wie, euro) => (await f.o(P + 'voorstel', { euroPerJaar: euro, jaren: 5, idem: 'v' + euro }, wie.token)).plan;
const stand = async (wie, id) => (await f.o(P + 'mijn', {}, wie.token)).plannen.find(p => p.id === id);
const later = n => (new Date().getUTCFullYear() + n) + '-12-31';

test.before(async () => {
  f = await rtflus('giftplan');
  await f.o('gift/stand/zet', { ontvanger: { soort: 'wallet', code: 'RTF-WALLET' }, vormen: ['periodiek'], anbi: 'aangevraagd' });
  await f.o('gift/stand/zet', { stand: 'open' });
  gever = await f.lid('Gever Een');
});
test.after(() => f.klaar());

test('1. het kantoor legt vast met een kenmerk en de gever hoort het, een keer', async () => {
  const p = await voorstel(gever, 100);
  const inLijst = (await f.o(P + 'lijst', {})).plannen.find(x => x.id === p.id);
  assert.equal(inLijst.gever, gever.codenaam);
  assert.ok(!('key' in inLijst), 'de sleutel van het account gaat de lijst niet in');
  assert.equal((await f.post('/api/rtfos/' + P + 'vastleggen', { id: p.id, kenmerk: 'RTF-1', tot: later(5) }, gever.token)).status, 401, 'de gever legt niet zelf vast');
  assert.equal((await f.post('/api/rtfos/' + P + 'vastleggen', { id: p.id, kenmerk: 'RTF-1', tot: later(1) }, f.land)).status, 400, 'een te korte overeenkomst');
  for (let i = 0; i < 2; i++) await f.o(P + 'vastleggen', { id: p.id, kenmerk: 'RTF-1', tot: later(5) });
  const b = await f.berichten(gever, 'Je overeenkomst is vastgelegd');
  assert.equal(b.length, 1);
  assert.match(b[0].body, /RTF-1/); assert.match(b[0].body, /niets automatisch afgeschreven/);
  assert.ok(!/aftrek/i.test(b[0].body));
  const na = await stand(gever, p.id);
  assert.equal(na.stand, 'vastgelegd'); assert.equal(na.aftrekbaar, false, 'de ANBI-aanvraag loopt nog');
  assert.equal((await f.post('/api/rtfos/gift/plan/afwijzen', { id: p.id, reden: 'Toch maar niet.' }, f.land)).status, 409);
  await f.o(P + 'stop', { id: p.id }, gever.token);
  assert.equal((await f.post('/api/rtfos/' + P + 'vastleggen', { id: p.id, kenmerk: 'RTF-1', tot: later(5) }, f.land)).status, 409);
});

test('2. weigeren vraagt een reden en de gever leest hem', async () => {
  const p = await voorstel(gever, 200);
  assert.equal((await f.post('/api/rtfos/gift/plan/afwijzen', { id: p.id }, f.land)).status, 400);
  assert.equal((await f.post('/api/rtfos/gift/plan/afwijzen', { id: p.id, reden: 'Ik wil niet meer.' }, gever.token)).status, 401, 'de gever weigert niet namens het kantoor');
  assert.equal((await f.post('/api/rtfos/gift/plan/afwijzen', { id: 'bestaat-niet', reden: 'Geen idee.' }, f.land)).status, 404);
  for (let i = 0; i < 2; i++) await f.ok('/api/rtfos/gift/plan/afwijzen', { id: p.id, reden: 'We konden je niet bereiken.' }, f.land);
  const b = await f.berichten(gever, 'Je voorstel is niet vastgelegd');
  assert.equal(b.length, 1); assert.match(b[0].body, /niet bereiken/);
  assert.ok((await stand(gever, p.id)).zegt.some(z => /niet bereiken/.test(z)));
});

test('3. wissen haalt de gever uit het plan; de download noemt het', async () => {
  const weg = await f.lid('Gever Twee'), p = await voorstel(weg, 300);
  await f.o(P + 'vastleggen', { id: p.id, kenmerk: 'RTF-3', tot: later(5) });
  const uit = await f.ok('/api/privacy/export', {}, weg.token);
  assert.equal(uit.foundation.meerjarigeGiften[0].kenmerk, 'RTF-3');
  await f.ok('/api/privacy/delete', {}, weg.token);
  const lijst = await f.o(P + 'lijst', {}), rij = lijst.plannen.find(x => x.id === p.id);
  assert.equal(rij.stand, 'gestopt'); assert.equal(rij.gever, 'account gewist');
  assert.ok(!JSON.stringify(lijst).includes(weg.codenaam));
});

test('4. geen antwoord binnen zestig dagen sluit het voorstel, met bericht', async () => {
  const p = await voorstel(gever, 400);
  await f.herstart({ RTG_KLOK: '+61d' });
  let b = [];
  for (let i = 0; i < 24 && !b.length; i++) { b = await f.berichten(gever, 'Je voorstel is gesloten'); if (!b.length) await new Promise(k => setTimeout(k, 250)); }
  assert.equal(b.length, 1);
  assert.equal((await stand(gever, p.id)).stand, 'gestopt');
});
