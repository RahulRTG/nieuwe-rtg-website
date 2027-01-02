/* RTG Podium en Theater, de lus helemaal rond langs de echte routes: het kantoor besluit
   met een reden, de maker leest dat en meldt opnieuw aan; een kaartje dat dagen vooraf is
   gekocht geldt nog op de avond zelf; gaat het niet door, dan gaat het geld terug, ook bij
   een dubbele klik; een uitnodiging komt aan en kan worden afgeslagen; een blokkade geldt.
   Draai los: node --test test/podium-lus.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper');
const lusFixture = require('./lib/lus-fixture');

let f, maker, koper, derde, derde2, kanaal;
const over = uren => new Date(Date.now() + uren * 3600000).toISOString();
const bericht = async (wie, patroon) => ((await f.ok('/api/notifications', {}, wie.token)).notifications || []).filter(n => patroon.test(n.body || ''));
const saldo = async wie => (await f.ok('/api/pay/overzicht', {}, wie.token)).saldo;
const events = wie => f.ok('/api/podium/kanalen', { zone: 'evenement' }, wie.token);
const betaaldLid = async naam => {
  const l = await f.lid(naam);
  h.maakBetaaldRtgTestaccount(f.map, l.email);
  await h.keurLidGoed(f.base, l.token, l.codenaam, '1990-01-01');
  l.key = 'user-' + (await f.ok('/api/office/balie/zoek', { codenaam: l.codenaam }, f.een)).treffers[0].id;
  return l;
};

test.before(async () => {
  f = await lusFixture('podium');
  maker = await betaaldLid('Maker Avond'); koper = await betaaldLid('Koper Avond'); derde = await betaaldLid('Derde Avond'); derde2 = await betaaldLid('Vierde Avond');
  for (const l of [maker, koper, derde]) await f.ok('/api/pay/oplaad', { centen: 5000, idem: 'op-' + l.codenaam }, l.token);
});
test.after(() => f && f.klaar());

test('weigeren vraagt een reden, een tweede besluit is 409, en de maker meldt opnieuw aan', async () => {
  for (const [huis, extra] of [['podium', { zone: 'evenement' }], ['theater', {}]]) {
    const pad = '/api/office/' + huis;
    const id = (await f.ok('/api/' + huis + '/kanaal/aanmeld', { naam: 'Avond aan zee', bio: 'Live', ...extra }, maker.token)).kanaal.id;
    assert.equal((await f.post(pad + '/beslis', { id, besluit: 'geweigerd' }, f.een)).status, 400);
    await f.ok(pad + '/beslis', { id, besluit: 'geweigerd', reden: 'Vertel erbij wat u uitzendt.' }, f.een);
    assert.equal((await f.post(pad + '/beslis', { id, besluit: 'goedgekeurd' }, f.een)).status, 409);
    const b = (await bericht(maker, /Vertel erbij/)).filter(n => n.scope === huis);
    assert.equal(b.length, 1); assert.ok(b[0].link.startsWith('/apps/' + huis + '.html'));
    const opnieuw = (await f.ok('/api/' + huis + '/kanaal/aanmeld', { naam: 'Avond aan zee', bio: 'Een pianoconcert', ...extra }, maker.token)).kanaal;
    assert.equal(opnieuw.id, id); assert.equal(opnieuw.status, 'wacht');
    assert.equal((await f.post('/api/' + huis + '/kanaal/aanmeld', { naam: 'Nog een', ...extra }, maker.token)).status, 409);
    await f.ok(pad + '/beslis', { id, besluit: 'goedgekeurd' }, f.een);
    if (huis === 'podium') kanaal = id;
  }
});

test('een kaartje geldt tot na de avond zelf, en een verkocht evenement verschuift niet', async () => {
  assert.equal((await f.post('/api/podium/evenement/zet', { start: over(-1), kaartCenten: 750 }, maker.token)).status, 400);
  const start = over(72);
  await f.ok('/api/podium/evenement/zet', { titel: 'Piano bij zee', start, kaartCenten: 750 }, maker.token);
  const k = (await events(koper)).kanalen.find(x => x.id === kanaal);
  assert.equal(k.evenement.titel, 'Piano bij zee'); assert.equal(k.kaartCenten, 750);
  const r = await f.ok('/api/podium/kaartje', { id: kanaal, idem: 'k1' }, koper.token);
  assert.ok(new Date(r.tot) > new Date(start), 'geldig na de begintijd');
  await f.ok('/api/podium/kaartje', { id: kanaal, idem: 'k1' }, koper.token);           // dubbele tik
  assert.equal((await f.post('/api/podium/kaartje', { id: kanaal, idem: 'k2' }, koper.token)).status, 409);
  assert.equal(await saldo(koper), 4250); assert.equal(await saldo(maker), 5750);
  assert.equal((await f.post('/api/podium/evenement/zet', { start: over(90), kaartCenten: 900 }, maker.token)).status, 409);
  const mijn = (await events(koper)).kaartjes;
  assert.equal(mijn.length, 1); assert.equal(mijn[0].stand, 'geldig'); assert.equal(mijn[0].kanTerug, false);
  assert.equal((await f.post('/api/podium/kaartje/terug', { kaartje: mijn[0].id }, koper.token)).status, 409);
  assert.equal((await f.post('/api/podium/kaartje/terug', { kaartje: mijn[0].id }, derde.token)).status, 404);
});

test('annuleren geeft elke koper zijn geld een keer terug, en hij hoort het', async () => {
  await f.ok('/api/podium/kaartje', { id: kanaal, idem: 'd1' }, derde.token);
  assert.equal(await saldo(maker), 6500);
  const klik = await Promise.all([1, 2].map(() => f.post('/api/podium/evenement/af', {}, maker.token)));
  assert.ok(klik.some(r => r.status === 200));
  assert.equal(await saldo(koper), 5000); assert.equal(await saldo(derde), 5000); assert.equal(await saldo(maker), 5000);
  assert.equal((await f.post('/api/podium/evenement/af', {}, maker.token)).status, 409);
  assert.equal((await bericht(koper, /Piano bij zee.*gaat niet door.*7,50/)).length, 1);
  assert.equal((await events(koper)).kaartjes[0].stand, 'terug');
  assert.equal((await f.post('/api/podium/kijk', { id: kanaal }, koper.token)).status, 403);
  assert.equal((await f.post('/api/podium/kaartje', { id: kanaal, idem: 'na' }, koper.token)).status, 409, 'na annuleren valt er niets te kopen');
});

test('wie door de maker wordt geblokkeerd voor de avond haalt zijn geld zelf terug', async () => {
  await f.ok('/api/podium/evenement/zet', { titel: 'Tweede avond', start: over(48), kaartCenten: 500 }, maker.token);
  await f.ok('/api/podium/kaartje', { id: kanaal, idem: 'b1' }, derde.token);
  const kaart = async () => (await events(derde)).kaartjes.find(v => v.titel === 'Tweede avond');
  assert.equal((await kaart()).kanTerug, false);
  const st = JSON.parse(JSON.stringify((await f.ok('/api/podium/mijn', {}, maker.token)).kanaal));
  assert.equal(st.evenement.verkocht, 1);
  await f.ok('/api/member/block', { key: maker.key }, derde.token);
  assert.ok(!(await events(derde)).kanalen.some(x => x.id === kanaal), 'een blokkade geldt ook hier');
  assert.equal((await f.post('/api/podium/kaartje', { id: kanaal, idem: 'b2' }, derde.token)).status, 403);
  // wie zelf de maker blokkeert annuleert daar niet mee (de maker staat annuleren hier niet toe)
  const id = (await kaart()).id; assert.equal((await kaart()).kanTerug, false);
  assert.equal((await f.post('/api/podium/kaartje/terug', { kaartje: id }, derde.token)).status, 409);
  await f.ok('/api/member/block', { key: derde.key }, maker.token); // nu doet de maker het
  assert.equal((await kaart()).kanTerug, true);
  const twee = await Promise.all([1, 2].map(() => f.post('/api/podium/kaartje/terug', { kaartje: id }, derde.token)));
  assert.ok(twee.some(r => r.status === 200));
  assert.equal(await saldo(derde), 5000);
  assert.equal((await f.post('/api/podium/kaartje/terug', { kaartje: id }, derde.token)).status, 409);
});

/* Besluit 30 december 2026: de maker beslist of een koper zelf mag annuleren. */
test('zelf annuleren: standaard nee, de regel van het kopen geldt, ruimer maken telt ook voor wie al kocht', async () => {
  const S = { maker: await saldo(maker), koper: await saldo(koper), derde: await saldo(derde) };
  const zet = extra => f.post('/api/podium/evenement/zet', { titel: 'Vrije avond', start: over(48), kaartCenten: 500, ...extra }, maker.token);
  const kaart = async (wie, stand) => (await events(wie)).kaartjes.find(v => v.titel === 'Vrije avond' && v.stand === stand);
  const zie = async () => (await events(koper)).kanalen.find(x => x.id === kanaal).evenement;
  for (const terugUur of [-1, 1.5, 9999, 'x']) assert.equal((await zet({ terugUur })).status, 400);
  await zet({});
  assert.match((await zie()).annuleren, /^Zelf annuleren kan niet/);
  await f.ok('/api/podium/kaartje', { id: kanaal, idem: 'z1', terugUur: null }, koper.token);
  const id = (await kaart(koper, 'geldig')).id;
  assert.equal((await kaart(koper, 'geldig')).kanWeg, false);
  assert.equal((await f.post('/api/podium/kaartje/terug', { kaartje: id }, koper.token)).status, 409);

  const regel = terugUur => f.ok('/api/podium/evenement/zet', { alleenAnnuleren: true, terugUur }, maker.token);
  await regel(72);
  assert.equal((await kaart(koper, 'geldig')).kanWeg, false, 'die termijn is al voorbij');
  await regel(24);
  assert.match((await zie()).annuleren, /24 uur voor het begin.*alles terug/);
  assert.equal((await f.post('/api/podium/kaartje', { id: kanaal, idem: 'z2', terugUur: null }, koper.token)).status, 409);
  assert.equal((await kaart(koper, 'geldig')).kanWeg, true, 'ruimer geldt ook voor wie al kocht');
  assert.equal((await f.post('/api/podium/kaartje/terug', { kaartje: id }, maker.token)).status, 404, 'een ander niet');
  const twee = await Promise.all([1, 2].map(() => f.post('/api/podium/kaartje/terug', { kaartje: id }, koper.token)));
  assert.ok(twee.some(r => r.status === 200));
  assert.equal(await saldo(koper), S.koper); assert.equal(await saldo(maker), S.maker, 'een keer terug');
  assert.equal((await bericht(maker, /Een koper annuleerde een kaartje voor "Vrije avond"/)).length, 1);
  assert.equal((await f.ok('/api/podium/mijn', {}, maker.token)).kanaal.evenement.verkocht, 0);

  // de regel van het kopen blijft als de maker strenger wordt; wie het niet zag, koopt niet blind
  await f.ok('/api/podium/kaartje', { id: kanaal, idem: 'z3', terugUur: 24 }, koper.token);
  await regel(null);
  const blind = await f.post('/api/podium/kaartje', { id: kanaal, idem: 'z4', terugUur: 24 }, derde2.token);
  assert.equal(blind.status, 409); assert.match(blind.body.error, /net gewijzigd.*kan niet/);
  assert.equal((await kaart(koper, 'geldig')).kanWeg, true);
  await f.ok('/api/podium/kaartje/terug', { kaartje: (await kaart(koper, 'geldig')).id }, koper.token);
  assert.equal(await saldo(koper), S.koper);
  await f.ok('/api/podium/evenement/af', {}, maker.token);
});

test('een kaartje dat is gebruikt gaat niet terug, en te weinig saldo bij de maker laat het geld openstaan', async () => {
  const Z = require('../server/kern/podium/zelfannuleren');
  const v = { id: 'v2', koper: 'user-2', centen: 500, titel: 'Open', start: over(30), tot: over(66), at: over(-1), stand: 'betaald', evenementId: 'e', terugUur: 24 };
  const k = { id: 'k2', key: 'user-1', naam: 'Open', evenement: { id: 'e', start: v.start, stand: 'gepland', terugUur: 24 }, kaartVerkoop: [v], kaartjes: { 'user-2': v.tot } };
  assert.equal(Z.mag(k, { ...v, start: over(23) }), false); assert.equal(Z.mag(k, { ...v, uitgezonden: true }), false);
  const gescand = { ...k, kaartVerkoop: [{ ...v }] }; Z.gebruikt(gescand, 'user-2', 'nu');
  assert.equal(Z.mag(gescand, gescand.kaartVerkoop[0]), false);
  let maakSaldo = 0; const post = [];
  const r = require('../server/kern/podium/kaartterug')({ save() {}, nu: () => new Date().toISOString(), codenaamVan: x => x,
    notify: (wie, n) => post.push([wie, n.body]), poort: { blokkeerde: () => false }, opslag: { kijk: () => [k] },
    pay: { rekLid: c => c, saldoVan: () => maakSaldo, stuur: async () => ({ ok: true }) } });
  assert.equal((await r.terugvragen('user-2', 'v2')).status, 409);
  assert.equal(k.kaartjes['user-2'], undefined, 'de deur is dicht');
  v.start = over(2);
  assert.equal(r.reden(k, v), 'U annuleerde dit kaartje.', 'op tijd is op tijd, ook als het geld later komt');
  maakSaldo = 500; assert.equal((await r.terugvragen('user-2', 'v2')).status, 200);
  assert.equal(post.filter(p => /De plek is weer vrij/.test(p[1])).length, 1);
});

test('een uitnodiging komt een keer aan, opent de deur, en kan worden afgeslagen', async () => {
  const id = (await f.ok('/api/podium/kanaal/aanmeld', { naam: 'Kleine kring', zone: 'besloten' }, koper.token)).kanaal.id;
  await f.ok('/api/office/podium/beslis', { id, besluit: 'goedgekeurd' }, f.een);
  for (let i = 0; i < 2; i++) await f.ok('/api/podium/nodig', { id, codenaam: maker.codenaam, aan: true }, koper.token);
  assert.equal((await bericht(maker, /nodigt u uit voor het besloten kanaal "Kleine kring"/)).length, 1);
  const zie = async () => (await f.ok('/api/podium/kanalen', { zone: 'besloten' }, maker.token)).kanalen.some(k => k.id === id);
  assert.equal(await zie(), true);
  await f.ok('/api/podium/nodig/af', { id }, maker.token);
  assert.equal(await zie(), false);
  assert.equal((await f.post('/api/podium/nodig/af', { id }, maker.token)).status, 404);
  assert.equal((await bericht(koper, /komt niet naar uw besloten kanaal/)).length, 1);
});

test('wist de maker zijn account, dan krijgt de koper eerst zijn geld terug', async () => {
  await f.ok('/api/podium/evenement/zet', { titel: 'Derde avond', start: over(48), kaartCenten: 500 }, maker.token);
  await f.ok('/api/podium/kaartje', { id: kanaal, idem: 'w1' }, koper.token);
  assert.equal(await saldo(koper), 4500);
  // er staat nog saldo op het account van de maker, dus wissen vraagt eerst een bevestiging
  await f.ok('/api/privacy/delete', { geldGezien: true }, maker.token);
  assert.equal(await saldo(koper), 5000);
});

/* Een halve dag wachten kan een draaiende server niet; de regel zelf wel. */
test('is er niet uitgezonden, dan haalt de koper zijn geld terug, ook als de maker eerst te weinig saldo had', async () => {
  const v = { id: 'v1', koper: 'user-2', centen: 500, titel: 'Stil', start: over(-13), tot: over(23), at: over(-50), stand: 'betaald' };
  const k = { id: 'k1', key: 'user-1', naam: 'Stil', status: 'goedgekeurd', kaartVerkoop: [v], kaartjes: { 'user-2': v.tot }, verdiend: 500 };
  let maakSaldo = 0; const gestuurd = [], post = [];
  const r = require('../server/kern/podium/kaartterug')({ save() {}, nu: () => new Date().toISOString(), codenaamVan: x => x,
    notify: (wie, n) => post.push([wie, n.body]), poort: { blokkeerde: () => false }, opslag: { kijk: () => [k] },
    pay: { rekLid: c => c, saldoVan: () => maakSaldo, stuur: async a => { gestuurd.push(a); return { ok: true }; } } });
  assert.equal(r.reden(k, { ...v, start: over(-11) }), null, 'elf uur is nog te vroeg');
  assert.equal(r.reden(k, { ...v, uitgezonden: true }), null);
  for (let i = 0; i < 2; i++) assert.equal((await r.terugvragen('user-2', 'v1')).status, 409);
  assert.equal(gestuurd.length, 0, 'de kaart van de maker wordt niet belast');
  assert.equal(post.filter(p => p[0] === 'user-1').length, 1, 'de maker hoort het een keer');
  maakSaldo = 500;
  assert.equal((await r.terugvragen('user-2', 'v1')).status, 200);
  assert.equal(gestuurd[0].idem, 'podiumkaartterug:v1'); assert.equal(k.kaartjes['user-2'], undefined);
});
