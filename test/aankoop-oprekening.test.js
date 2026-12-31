/* DE VERKOPER KIEST PER BEDRIJF OF KOPEN OP REKENING MAG (eigenaarsbesluit 30 december 2026).
   Door de echte routes: vragen, weigeren, toestaan, intrekken, verlopen, en een bedrijf dat
   al kocht. Draai los: node --test test/aankoop-oprekening.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const opzet = require('./aankoop-helper');
const tijdzone = require('../server/kern/tijdzone');

let o, post, baas, hotel, werker;
const dag = n => tijdzone.plusDagen(tijdzone.datumIn(new Date().toISOString()), n);
const boek = (van, meer) => post('verblijf', { supplierCode: 'HOSHI', roomId: 'r2', aankomst: dag(van), vertrek: dag(van + 1), personen: 1,
  zakelijk: { org: 'MKKX', reden: 'Beurs op Ibiza' }, ...meer }, werker.token);
const vraag = (meer, wie) => post('aankoop/toestemming', { org: 'MKKX', zaak: 'HOSHI', ...meer }, (wie || werker).token);
const kies = (ja, token) => post('supplier/aankoop/rekening', { org: 'MKKX', ja }, token || hotel);
const stand = async () => (await post('aankoop/werkgevers', { zaak: 'HOSHI' }, werker.token)).body.werkgevers[0].opRekening;
const berichten = (lijst, wat) => lijst.filter(x => wat.test(x)).length;

test.before(async () => {
  o = await opzet({ naam: 'aankoop-oprekening' }); post = o.post;
  baas = await o.manager('MKKX'); hotel = await o.manager('HOSHI');
  werker = await o.inDienst(await o.lid('Nora Vermeer'), 'MKKX', 'Ibiza Executive Cars', baas);
});
test.after(() => o.dicht());

test('zonder ja van de verkoper koopt niemand op rekening, en prive kan gewoon', async () => {
  assert.equal(await stand(), 'geen');
  const nee = await boek(20);
  assert.equal(nee.status, 409); assert.match(nee.body.error, /U kunt nu wel prive kopen/);
  assert.equal((await boek(20, { zakelijk: undefined })).status, 200);
  assert.equal((await kies(true)).status, 404, 'de verkoper kan niets toestaan wat niemand vroeg');
});

test('vragen kan alleen wie er werkt; nog eens vragen meldt niets', async () => {
  const vreemde = await o.lid('Vreemde');
  assert.equal((await vraag({}, vreemde)).status, 403);
  assert.equal((await vraag({ zaak: 'BESTAATNIET' })).status, 404);
  assert.equal((await vraag()).body.stand, 'gevraagd');
  assert.equal((await vraag()).body.herhaald, true);
  const post_ = await o.zaakPost(hotel);
  assert.equal(berichten(post_, /Ibiza Executive Cars wil bij u op rekening kopen/), 1);
  assert.equal(berichten(post_, /Nora/), 0, 'de verkoper leest geen naam');
  assert.equal((await boek(21)).status, 409, 'een vraag is nog geen ja');
  assert.equal((await kies(true, werker.werk)).status, 403, 'een medewerker beslist niet');
  assert.equal((await kies(true, baas)).status, 404, 'het bedrijf zelf ook niet');
});

test('nee, toch ja, en later intrekken; wat al besteld is gaat door', async () => {
  assert.equal((await kies(false)).body.stand, 'nee');
  assert.equal((await kies(false)).body.herhaald, true);
  assert.equal(berichten(await o.lidPost(werker.token), /mag niet op rekening kopen/), 1);
  assert.equal(berichten(await o.zaakPost(baas), /mag niet op rekening kopen/), 1);
  assert.equal((await vraag()).status, 409, 'niet meteen opnieuw vragen');
  assert.equal((await kies(true)).body.stand, 'ja');
  const een = await boek(22), twee = await boek(24);
  assert.deepEqual([een.status, twee.status], [200, 200]);
  const beslis = v => post('supplier/aankoop/besluit', { soort: 'verblijf', id: v.body.verblijf.id, akkoord: true }, baas);
  assert.equal((await beslis(een)).status, 200);
  assert.equal((await kies(false)).body.stand, 'ingetrokken');
  assert.equal(await stand(), 'ingetrokken');
  assert.equal((await boek(26)).status, 409);
  const laat = await beslis(twee);
  assert.equal(laat.status, 409); assert.match(laat.body.error, /verkoopt niet meer op rekening/);
  const mijn = (await post('aankoop/mijn', {}, werker.token)).body.aankopen;
  assert.equal(mijn.find(a => a.id === een.body.verblijf.id).status, 'akkoord', 'de bestelde kamer blijft staan');
  assert.deepEqual((await post('supplier/aankoop/verkocht', {}, hotel)).body.bedrijven.map(b => [b.org, b.stand]), [['MKKX', 'ingetrokken']]);
});

test('na veertien dagen zonder antwoord mag het bedrijf opnieuw vragen', async () => {
  assert.equal((await vraag({ zaak: 'KIKUNOI' })).body.stand, 'gevraagd');
  await o.herstart({ RTG_KLOK: '+16d' });
  werker.token = await o.inlog(werker.mail);
  const w = (await post('aankoop/werkgevers', { zaak: 'KIKUNOI' }, werker.token)).body.werkgevers[0];
  assert.deepEqual([w.opRekening, w.kanVragen], ['verlopen', true]);
  assert.equal((await vraag({ zaak: 'KIKUNOI' })).body.stand, 'gevraagd');
});

/* De stand van voor het besluit kan niet meer langs een route ontstaan: daarom hier het domein
   zelf, met een aankoop zonder keuze van de verkoper en een vraag die is blijven liggen. */
test('een bedrijf dat al op rekening kocht houdt zijn ja, en een verlopen vraag geeft bericht', () => {
  const post = [], db = { data: { opRekening: { HOTEL: { TRAAG: { status: 'gevraagd', at: '2020-01-01T00:00:00.000Z', staffId: 7 } } } } };
  const namen = { HOTEL: { name: 'Hotel' }, OUD: { name: 'Oud' }, NIEUW: { name: 'Nieuw' }, TRAAG: { name: 'Traag' } };
  const laag = require('../server/kern/aankoop/oprekening')({ fout: (status, error) => ({ status, error }), nu: () => new Date().toISOString(),
    beleid: {}, lidVan: z => 'user-' + z.staffId, *alles() { yield [{ verkoper: r => r.bij }, { bij: 'HOTEL', zakelijk: { org: 'OUD', sinds: '2026-11-01T00:00:00.000Z' } }]; },
    deps: { db, save() {}, schoon: x => x, findSupplier: c => namen[c], notify: (k, m) => post.push(k + ': ' + m.body), notifySupplier: (c, m) => post.push(c + ': ' + m.body) } });
  assert.equal(laag.rekeningWeigering('HOTEL', 'OUD'), null, 'de bestaande relatie blijft aan');
  assert.equal(laag.rekeningWeigering('HOTEL', 'NIEUW').status, 409);
  assert.equal(laag.beslisRekening('HOTEL', { name: 'Baas' }, { org: 'OUD', ja: false }).stand, 'ingetrokken');
  assert.equal(laag.rekeningWeigering('HOTEL', 'OUD').status, 409, 'en de verkoper kan ook die intrekken');
  post.length = 0;
  assert.deepEqual([laag.sluitVragen(), laag.sluitVragen()], [1, 0], 'een keer');
  assert.deepEqual(post.map(x => x.split(':')[0]), ['user-7', 'TRAAG']);
  assert.equal(JSON.stringify(db.data.opRekening.HOTEL.TRAAG).includes('staffId'), false, 'wie het vroeg blijft er niet op staan');
});
