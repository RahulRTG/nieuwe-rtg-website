/* DE ORGANISATOR ZEGT AF, ook binnen 24 uur: elke koper zijn geld terug, een keer, met een
   bericht. En als het halverwege niet lukt, maakt een volgende druk het af. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const lusFixture = require('./lib/lus-fixture');
const { keurLidGoed, maakBetaaldRtgTestaccount } = require('./helper');
const { datumIn, plusDagen } = require('../server/kern/tijdzone');
const VANDAAG = datumIn(), MORGEN = plusDagen(VANDAAG, 3);

let f, een, twee, drie, baas;
const slot = (tijd, extra) => ({ activiteitId: 'a2', datum: VANDAAG, tijd, reden: 'Te veel wind', bevestig: true, ...extra });
const annuleer = (body, t) => f.post('/api/supplier/activiteit/annuleer', body, t || baas);
const saldo = async l => (await f.ok('/api/pay/overzicht', {}, l.token)).saldo;
const post = async l => (await f.ok('/api/notifications', {}, l.token)).notifications.filter(n => n.title === 'Uw uitje gaat niet door');
async function koop(l, tijd, datum) {
  const t = (await f.ok('/api/ticket/koop', { supplierCode: 'ESVEDRA', activiteitId: 'a2', datum: datum || VANDAAG, tijd, personen: 2 }, l.token)).ticket;
  await f.ok('/api/booking/pay', { ref: t.ref }, l.token);
  return t;
}
test.before(async () => {
  f = await lusFixture('slot');
  [een, twee, drie] = [await f.lid('Gast Een'), await f.lid('Gast Twee'), await f.lid('Gast Drie')];
  for (const l of [twee, drie]) maakBetaaldRtgTestaccount(f.map, l.email);   // wachtlijst en events zijn voor leden
  for (const l of [een, twee]) { await keurLidGoed(f.base, l.token, l.codenaam, '1990-01-01'); await f.ok('/api/pay/oplaad', { centen: 90000, idem: 'slot-' + l.codenaam }, l.token); }
  baas = await f.manager('ESVEDRA');
});
test.after(() => f && f.klaar());

test('vandaag nog afzeggen: elke koper krijgt het geld een keer terug en leest waarom', async () => {
  const t1 = await koop(een, '10:00'), voor = [await saldo(een), await saldo(twee)];
  const t2 = await koop(twee, '10:00');
  assert.equal((await f.post('/api/annuleer', { soort: 'boeking', ref: t1.ref }, een.token)).status, 409, 'voor de koper blijft 24 uur de grens');
  const deur = (await f.ok('/api/supplier/ticket/deurverkoop', { activiteitId: 'a2', tijd: '10:00', personen: 1, method: 'contant' }, baas)).ticket;

  const vooraf = await annuleer(slot('10:00', { bevestig: undefined }));
  assert.deepEqual([vooraf.status, vooraf.body.code, vooraf.body.stand.kaartjes, vooraf.body.stand.terugEuro], [409, 'BEVESTIG', 3, t1.price + t2.price]);
  assert.equal((await annuleer(slot('10:00', { reden: '' }))).status, 400);
  assert.equal((await annuleer(slot('10:00'), een.token)).status, 401);

  const uit = await Promise.all([annuleer(slot('10:00')), annuleer(slot('10:00'))]);
  // de tweede wacht of vindt niets meer; samen betalen ze elke gast een keer
  const r = uit.find(x => x.body.gelukt).body;
  assert.equal(uit.filter(x => x.body.gelukt).length, 1);
  assert.deepEqual([r.gelukt, r.open, r.mislukt.length], [3, 0, 0], JSON.stringify(r));
  assert.deepEqual(r.aanBalie, [{ ref: deur.ref, euro: deur.total }], 'het deurkaartje betaalt de balie terug');
  assert.deepEqual([await saldo(een), await saldo(twee)], [voor[0] + t1.price * 100, voor[1]]);

  const nogEens = await annuleer(slot('10:00'));
  assert.deepEqual([nogEens.status, nogEens.body.gelukt], [200, 0]);
  assert.equal(await saldo(een), voor[0] + t1.price * 100);
  const b = await post(een);
  assert.equal(b.length, 1);
  assert.match(b[0].body, /Te veel wind.*terug op uw RTG-saldo/);
  assert.equal(b[0].link, '/apps/pay.html');

  const dicht = await f.post('/api/ticket/koop', { supplierCode: 'ESVEDRA', activiteitId: 'a2', datum: VANDAAG, tijd: '10:00', personen: 1 }, drie.token);
  assert.equal(dicht.status, 409); assert.match(dicht.body.error, /gaat niet door/);
  assert.equal((await f.post('/api/ticket/koop', { supplierCode: 'ESVEDRA', activiteitId: 'a2', datum: VANDAAG, tijd: '14:00', personen: 1 }, drie.token)).status, 200, 'het andere tijdslot blijft open');
  assert.equal((await f.post('/api/ticket/toon', { ref: t1.ref }, een.token)).status, 409, 'het kaartje opent geen deur meer');
});

test('heeft de zaak te weinig saldo, dan blijft het open staan en maakt een volgende druk het af', async () => {
  const t = await koop(een, '14:00', MORGEN);
  const kas = (await f.ok('/api/supplier/pay/overzicht', {}, baas)).saldo, voor = await saldo(een);
  // de zaak geeft haar saldo uit: een terugbetaling kan dan niet
  for (let rest = kas, n = 0; rest >= 100 && n < 40; n++) { const c = Math.min(rest, 10000); await f.ok('/api/supplier/pay/tegoed/zet', { centen: c, idem: 'leeg-' + n }, baas); rest -= c; }
  const mis = await annuleer(slot('14:00', { datum: MORGEN }));
  assert.equal(mis.status, 200);
  assert.deepEqual([mis.body.gelukt, mis.body.open, mis.body.mislukt.length], [0, 1, 1], JSON.stringify(mis.body));
  assert.match(mis.body.mislukt[0].reden, /te weinig saldo/);
  assert.equal(await saldo(een), voor); assert.equal((await post(een)).length, 1, 'zonder geld geen bericht dat het terug is');
  assert.equal((await f.post('/api/supplier/activiteit', { id: 'a2', weg: true }, baas)).status, 409, 'het aanbod verdwijnt niet onder een open kaartje uit');

  await koop(twee, '14:00', plusDagen(MORGEN, 1));   // er komt weer geld binnen
  const goed = await annuleer(slot('14:00', { datum: MORGEN, reden: '' }));
  assert.deepEqual([goed.status, goed.body.gelukt, goed.body.open], [200, 1, 0], JSON.stringify(goed.body));
  assert.equal(await saldo(een), voor + t.price * 100);
  assert.match((await post(een))[0].body, /Te veel wind/, 'de reden van de eerste keer');
});

test('wie wachtte hoort het ook: een vol tijdslot, en een event dat de zaak verwijdert', async () => {
  const dag = plusDagen(VANDAAG, 6), wacht = async l => (await f.ok('/api/wachtlijst/mijn', {}, l.token)).wachtlijst.length;
  const nietDoor = async l => (await f.ok('/api/notifications', {}, l.token)).notifications.filter(n => n.title === 'Dit gaat niet door');
  const vol = await f.ok('/api/ticket/koop', { supplierCode: 'ESVEDRA', activiteitId: 'a2', datum: dag, tijd: '14:00', personen: 10 }, een.token);
  assert.ok(vol.ticket.ref);
  await f.ok('/api/wachtlijst', { supplierCode: 'ESVEDRA', activiteitId: 'a2', datum: dag, tijd: '14:00' }, drie.token);
  assert.equal(await wacht(drie), 1);
  await f.ok('/api/supplier/activiteit/annuleer', slot('14:00', { datum: dag }), baas);
  assert.equal(await wacht(drie), 0);
  assert.equal((await nietDoor(drie)).length, 1);

  const bar = await f.manager('KIKUNOI');
  const e = (await f.ok('/api/supplier/event', { action: 'add', event: { name: 'Proeverij', date: dag, capacity: 1 } }, bar)).events[0];
  await f.ok('/api/supplier/event', { action: 'publish', id: e.id }, bar);
  await f.ok('/api/event/rsvp', { supplierCode: 'KIKUNOI', eventId: e.id, qty: 1 }, twee.token);
  await f.ok('/api/wachtlijst', { supplierCode: 'KIKUNOI', eventId: e.id }, drie.token);
  await f.ok('/api/supplier/event', { action: 'remove', id: e.id }, bar);
  assert.match((await nietDoor(twee))[0].body, /Proeverij/);
  assert.equal((await nietDoor(drie)).length, 2);
  assert.equal(await wacht(drie), 0);
});
