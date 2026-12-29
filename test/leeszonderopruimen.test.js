/* KIJKEN RUIMT NIETS OP -- lezen zonder scheppen, deel drie: wat met de TIJD verloopt.

   Een lijst die bij het bekijken weggooit wat verlopen is, verandert de opslag zonder save(). Op
   PostgreSQL weigert de responsepoort dat verzoek (server/db/postgres-verzoeken.js), en terecht:
   de kijker krijgt een 500, er is niets weggegooid, en de volgende kijker krijgt hem ook. Een verse
   database laat dat niet zien. Pas na twee minuten (een luisterkamer), een kwartier (een doorgegeven
   waarde) of een maand (een winkelmand) gaat het mis -- en bij een mand meteen voor iedereen.
   Gemeten op 28 december 2026, door de klok van een draaiende server vooruit te zetten.

   Elk blok: iets neerzetten, de klok vooruit, en dan
   1. kijken: het verlopene telt niet mee, er verandert niets en er wordt niets bewaard;
   2. TEGENPROEF: de schrijver ruimt het verlopene wel op, en bewaart dat.

   Draai los: node --test test/leeszonderopruimen.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { vers, leestAlleen, schrijft } = require('./lib/leest-alleen');

const MIN = 60000, UUR = 60 * MIN, DAG = 24 * UUR;
const schoon = (v, n) => String(v == null ? '' : v).trim().slice(0, n || 200);
/* De huisklok en Date lopen samen: allebei lezen ze Date.now(). */
function klok(t) {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-28T10:00:00.000Z') });
  return ms => t.mock.timers.setTime(Date.now() + ms);
}

test('luisterkamers: wie stil is telt na twee minuten niet mee, een lege kamer na twintig', t => {
  const later = klok(t), o = vers({ mediaKamers: {} });
  const samen = require('../server/kern/mediaos/samen')({ db: o.db, save: o.save, crypto, catalogus: { alles: () => ({ rijen: [] }), deelId: () => null },
    codenaamVan: k => 'CN-' + k, keyVanCodenaam: async () => null, zijnVrienden: () => true, sseToCustomer() {} });
  const ik = { key: 'a' }, ander = { key: 'b' }, rijen = () => o.db.data.mediaKamers;
  const kamer = schrijft(o, 'een kamer beginnen', () => samen.mediaSamenStart(ik, {})).kamer.id;
  assert.equal(samen.mediaSamenMijn(ik).kamers[0].mensen, 1);
  later(3 * MIN);
  leestAlleen(o, { 'mijn kamers, twee minuten later': () => assert.equal(samen.mediaSamenMijn(ik).kamers[0].mensen, 0) });
  later(30 * MIN);
  leestAlleen(o, { 'mijn kamers, een half uur later': () => assert.deepEqual(samen.mediaSamenMijn(ik).kamers, []) });
  assert.ok(rijen()[kamer], 'kijken gooide hem niet weg');
  assert.equal(samen.mediaSamenIn(ik, kamer).status, 404, 'maar erin kan niet meer');
  schrijft(o, 'een ander begint een kamer', () => samen.mediaSamenStart(ander, {}));
  assert.equal(rijen()[kamer], undefined, 'en die ruimt de oude op');
});

test('gezondheid per onderdeel: het bord bekijken draait het venster niet door', t => {
  const later = klok(t), o = vers();
  const G = require('../server/kern/commercie/capgezondheid').maakGezondheid({ db: o.db, save: o.save });
  leestAlleen(o, { 'een onderdeel dat nog nooit gemeld is': () => {
    assert.equal(G.stand('pay.payout').stand, 'ONGEMETEN'); assert.equal(G.mag('pay.payout').door, true); assert.deepEqual(G.lijst(), []); } });
  for (let i = 0; i < 12; i++) schrijft(o, 'een melding', () => G.meld('pay.payout', i > 1, 'time-out'));
  assert.equal(G.stand('pay.payout').stand, 'AMBER');
  later(2 * UUR);
  leestAlleen(o, {
    'het bord, twee uur later': () => assert.deepEqual(G.lijst().map(r => [r.cap, r.stand, r.metingen]), [['pay.payout', 'ONGEMETEN', 0]]),
    'de zorgen': () => assert.deepEqual(G.zorgen().ongemeten, [{ cap: 'pay.payout', metingen: 0 }]),
    'mag het door': () => assert.deepEqual(G.mag('pay.payout'), { door: true, stand: 'ONGEMETEN' }) });
  assert.equal(schrijft(o, 'de volgende melding', () => G.meld('pay.payout', true)).metingen, 1, 'een nieuw venster begint bij een');
});

test('de winkelmand: een mand van een maand oud geeft niemand een fout en is voor zijn eigenaar leeg', t => {
  const later = klok(t), o = vers();
  const mand = require('../server/kern/commerce/mand')({ db: o.db, save: o.save });
  schrijft(o, 'iets in de mand', () => mand.zet('a', 'zaak:X:wijn', 2));
  assert.equal(mand.lees('a').regels.length, 1);
  later(31 * DAG);
  leestAlleen(o, { 'de eigen mand': () => assert.deepEqual(mand.lees('a'), { regels: [], bij: null }),
    'de mand van een ander': () => assert.deepEqual(mand.lees('b'), { regels: [], bij: null }) });
  schrijft(o, 'een ander legt iets in zijn mand', () => mand.zet('b', 'zaak:X:kaas', 1));
  assert.deepEqual(Object.keys(o.db.data.commerceManden), ['b']);
});

test('een doorgegeven mand: het briefje is na twee uur weg voor wie kijkt', t => {
  const later = klok(t), o = vers();
  const over = require('../server/kern/commerce/overdracht')({ db: o.db, save: o.save });
  const beeld = { ok: true, afrekeningen: [{ aanbiederCode: 'CASA', aanbiederNaam: 'Casa', bevestigbaar: true, bevestigBij: ['/apps/foodcourt.html'], blokkades: [],
    regels: [{ koopbaarId: 'zaak:CASA:wijn', titel: 'Wijn', type: 'product', aantal: 1, stukCenten: 3250, totaalCenten: 3250, pagina: '/apps/foodcourt.html' }] }] };
  const maak = wie => over.maak(wie, { beeld, verkoper: 'CASA' });
  const id = schrijft(o, 'een briefje', () => maak('a')).overdracht.id;
  assert.equal(over.vanSleutel('a').length, 1);
  later(3 * UUR);
  leestAlleen(o, { 'het briefje zelf': () => assert.equal(over.lees(id, 'a').status, 404),
    'mijn briefjes': () => assert.deepEqual(over.vanSleutel('a'), []) });
  const nieuw = schrijft(o, 'een nieuw briefje', () => maak('b')).overdracht.id;
  assert.deepEqual(Object.keys(o.db.data.commerceOverdrachten), [nieuw]);
  schrijft(o, 'de eerste keer openen', () => assert.equal(over.lees(nieuw, 'b').ok, true));
});

test('een app krijgt waarden doorgegeven: na een kwartier of na het doorgeven staat er niets meer klaar', t => {
  const later = klok(t), o = vers();
  const staat = require('../server/kern/appstore/staat')({ db: o.db });
  const c = require('../server/kern/appstore/context').maakContext({ S: staat, save: o.save, nu: () => new Date().toISOString() });
  const veld = Object.keys(c.VELDEN)[0];
  const zet = () => schrijft(o, 'klaarzetten', () => c.klaarzet('a', 'app', { datum: '2026-12-30' })).id;
  assert.ok(veld);
  leestAlleen(o, { 'een lid waarvoor nog nooit iets klaarstond': () => assert.equal(c.lees('z', 'x').status, 404) });
  const een = zet();
  assert.equal(c.lees('a', een).ok, true);
  schrijft(o, 'doorgeven', () => assert.equal(c.geef('a', een, 'app').ok, true));
  const twee = zet();
  later(20 * MIN);
  leestAlleen(o, { 'al doorgegeven': () => assert.equal(c.lees('a', een).status, 404), verlopen: () => assert.equal(c.lees('a', twee).status, 404) });
  const drie = zet();
  assert.deepEqual(Object.keys(o.db.data.appstore.overdracht.a), [drie], 'wie iets klaarzet ruimt het oude op');
});

test('stadswerk: een klaarmelding van vorige week staat niet meer op de lijst', t => {
  const later = klok(t), o = vers();
  const d = () => o.db.data, weefsel = { weefselWerklijst: () => ({ werkorders: [] }) };
  const { api } = require('../server/kern/stad/veldwerk')({ d, save: o.save, schoon, nu: () => Date.now(), nodes: () => ({}), ONLINE_MS: MIN,
    alerts: () => [{ domein: 'verkeer', tekst: 'Druk' }, { domein: 'lucht', tekst: 'Stof' }], seintje() {}, weefsel });
  leestAlleen(o, { 'een stad zonder klaarmeldingen': () => assert.equal(api.stadWerk().klussen.length, 2) });
  schrijft(o, 'klaarmelden', () => assert.equal(api.stadWerkKlaar({ sleutel: 'alert:verkeer', wie: 'Ploeg 1' }).ok, true));
  assert.deepEqual([api.stadWerk().klussen.length, api.stadWerk().klaargemeld.length], [1, 1], 'vier uur stil');
  later(8 * DAG);
  leestAlleen(o, { 'de lijst, een week later': () => assert.deepEqual([api.stadWerk().klussen.length, api.stadWerk().klaargemeld.length], [2, 0]) });
  schrijft(o, 'de volgende klaarmelding', () => api.stadWerkKlaar({ sleutel: 'alert:lucht', wie: 'Ploeg 1' }));
  assert.deepEqual(Object.keys(d().stadKlaar), ['alert:lucht']);
});

test('reisconcept: een ander concept openen laat het verlopen concept staan, een nieuw concept ruimt het op', t => {
  const later = klok(t), fluister = { a: {} }, o = vers({ fluister });
  const rc = require('../server/kern/fluister/reis/reisconcept')({ van: k => o.db.data.fluister[k], alle: () => o.db.data.fluister, save: o.save,
    nu: () => new Date().toISOString(), catalogus: () => [] });
  const nieuw = bestemming => { const b = rc.conceptNieuw(o.db.data.fluister.a, 'a', { bestemming, reizigers: 2, dagen: 5 }); o.save(); return b; };
  const oud = schrijft(o, 'een concept', () => nieuw('Rome'));
  later(20 * UUR);
  const vers2 = schrijft(o, 'een tweede concept', () => nieuw('Lissabon'));
  later(6 * UUR);
  const staan = () => o.db.data.fluister.a.concepten.map(c => c.id);
  leestAlleen(o, { 'hetzelfde aantal reizigers nog eens': () => assert.equal(rc.conceptAanpassen('a', { id: vers2.id, versie: 1, velden: { reizigers: 2 } }).gewijzigd, false),
    'het verlopen concept': () => assert.equal(rc.conceptAanpassen('a', { id: oud.id, versie: 1, velden: { reizigers: 3 } }).status, 404) });
  assert.deepEqual(staan(), [oud.id, vers2.id]);
  const derde = schrijft(o, 'een derde concept', () => nieuw('Porto'));
  assert.deepEqual(staan(), [vers2.id, derde.id]);
});

test('spellen: de lobby ruimt een blijven liggen potje op, en bewaart dat dan ook', t => {
  const later = klok(t), o = vers({ spellen: { potjes: {}, wachtrij: {} } });
  const kern = require('../server/kern/spellen')({ db: o.db, save: o.save, crypto, zijnVrienden: () => true, codenaamVan: x => 'CN-' + x,
    sseToCustomer() {}, isGeblokkeerd: () => false, socialZoek: async () => [], sociaalRate: () => true, volwassen: () => true, sseClients: [], lidBoardUit: () => false });
  const S = () => o.db.data.spellen, wacht = id => ({ id, soort: 'schaak', status: 'wacht', spelers: ['a'], uitgenodigd: ['b'], door: 'CN-a', at: new Date().toISOString() });
  S().potjes.p1 = wacht('p1');
  leestAlleen(o, { 'de lobby': () => assert.equal(kern.mijnSpellen('a').potjes.length, 1) });
  later(7 * UUR);
  schrijft(o, 'de lobby, zeven uur later', () => assert.deepEqual(kern.mijnSpellen('a').potjes, []));
  S().sudoku = { a: { start: Date.now() - 7 * UUR } }; S().dagopgave = { sudoku: { '2026-12-01': { a: 1 } } };
  later(2 * MIN);
  schrijft(o, 'een verlaten sudoku en de dagopgave van gisteren', () => kern.mijnSpellen('a'));
  assert.deepEqual([S().sudoku, S().dagopgave], [{}, { sudoku: {} }]);
  later(2 * MIN);
  leestAlleen(o, { 'en daarna is er niets meer te doen': () => kern.mijnSpellen('a') });
});

test('het Podium: een stille kijker telt na anderhalve minuut niet mee, en verdwijnt als er iemand binnenkomt', t => {
  const later = klok(t), o = vers();
  const leden = { m: 1, a: 2, b: 3, c: 4 };
  const pod = require('../server/kern/podium').maakPodium({ db: o.db, save: o.save, crypto, schoon, leeftijdVan: () => 40, codenaamVan: k => 'CN-' + k,
    keyVanCodenaam: async () => null, sseToCustomer() {}, sseToOffice() {}, notify() {}, findSupplier: () => null, pay: {},
    accounts: { getUserByKey: k => (leden[k] ? { id: leden[k], verified: 'verified' } : null), getUserById: id => ({ id, verified: 'verified' }),
      getMemberState: () => ({ geboren: '1986-01-01' }) } });
  const nu = () => new Date().toISOString();
  o.db.data.podiumKanalen = [{ id: 'k1', key: 'user-1', naam: 'Zaal', zone: 'open', genre: 'salon', bio: '', status: 'goedgekeurd', abbCenten: 0, verdiend: 0,
    live: { sinds: nu(), titel: 'Nu' }, kijkers: { 'user-2': nu(), 'user-3': nu() }, boom: {}, abonnees: {}, kaartjes: {}, genodigd: [], geblokkeerd: [], at: nu() }];
  const k = () => o.db.data.podiumKanalen[0], telt = () => pod.podiumKanaalVan('user-1', 'user-1').kijkers;
  assert.equal(telt(), 2);
  later(3 * MIN);
  leestAlleen(o, { 'het kanaal bekijken': () => assert.equal(telt(), 0) });
  assert.equal(Object.keys(k().kijkers).length, 2);
});

test('een leerduel: na zes uur wachten of een dag na afloop telt het niet meer mee, en wie begint ruimt op', async t => {
  const later = klok(t), o = vers();
  const { leren } = require('../server/kern/leren')({ db: o.db, save: o.save, crypto, codenaamVan: k => 'CN-' + k, zijnVrienden: () => true, socialZoek: async () => [],
    isGeblokkeerd: () => false, sociaalRate: () => true, sseToCustomer() {}, anthropic: null, leeftijdInstr: () => '' });
  const lijst = schrijft(o, 'een lijst', () => leren.lijstMaak('a', { naam: 'Frans', paren: [{ v: 'chat', a: 'kat' }, { v: 'chien', a: 'hond' }, { v: 'eau', a: 'water' }] }));
  const start = async () => { const n = o.saves(); const r = await leren.sessieStart('a', { lijstId: lijst.id, vrienden: ['b'] }); assert.equal(r.status, 200, r.error); assert.ok(o.saves() > n); return r.id; };
  const wacht = await start(), klaar = await start(), rijen = () => o.db.data.leren.sessies;
  Object.assign(rijen()[klaar], { status: 'klaar', spelers: ['a', 'b'], uitgenodigd: [] });
  assert.deepEqual([leren.sessiesVan('a').sessies.length, leren.sessiesVan('b').uitnodigingen.length], [2, 1]);
  later(7 * UUR);
  leestAlleen(o, { 'mijn duels': () => assert.deepEqual(leren.sessiesVan('a').sessies.map(s => s.id), [klaar]),
    'de uitnodiging van een ander': () => assert.deepEqual(leren.sessiesVan('b').uitnodigingen, []),
    'toch nog aannemen': () => assert.equal(leren.sessieAntwoord('b', wacht, true).status, 404),
    'de stand ervan': () => assert.equal(leren.sessieStaat('a', wacht).status, 404) });
  later(18 * UUR);
  leestAlleen(o, { 'een dag na afloop': () => assert.deepEqual(leren.sessiesVan('a').sessies, []) });
  assert.equal(Object.keys(rijen()).length, 2, 'kijken gooide niets weg');
  assert.deepEqual([await start()], Object.keys(rijen()), 'wie een duel begint ruimt het oude op');
});

/* Een vaste afspraak wordt gepland in een eigen vastlegging (kern/vakwerk/ritmes.js). Valt er niets te plannen, dan legt
   die niets vast; is de dienst weg, dan blijft de afspraak staan voor de zaak. */
test('een vaste afspraak: het overzicht plant alleen de volgende, en blijft staan als de dienst weg is', async t => {
  const later = klok(t), { opslag, db } = require('./lib/verzoekopslag'), opties = { actueel: () => true };
  const o = opslag({ suppliers: [{ code: 'VAK', name: 'Vakzaak', type: 'wellness', settings: { ordersOpen: true },
    services: [{ id: 'd1', name: 'Knippen', price: 30, duurMin: 60 }] }], boekingen: [], vakRitmes: [] });
  const vak = require('../server/kern/vakwerk').maakVakwerk({ db, save() {}, crypto, bewerkCollectie: o.stap, findSupplier: c => db.data.suppliers.find(s => s.code === c),
    boekingenVanZaak: c => db.data.boekingen.filter(b => b.supplierCode === c), ordersVanZaak: () => [], notify() {}, notifySupplier() {}, sseToCustomer() {}, sseToSupplier() {} }).vakwerk;
  const stand = () => JSON.stringify([o.bewaard('vakRitmes'), o.bewaard('boekingen')]), kijk = () => o.verzoek(async () => {
    assert.equal(vak.ritmesVanZaak('VAK').length, 1); assert.equal(vak.ritmesVanLid('lid:a').ritmes.length, 1);
    return vak.ritmeTick('VAK', opties);
  });
  const begin = await o.verzoek(() => vak.ritmeStart({ key: 'lid:a', tier: 'rtg', codename: 'CN-a' },
    { supplierCode: 'VAK', serviceId: 'd1', intervalWeken: 1, tijd: '10:00', start: '2026-12-29' }, opties));
  assert.equal(begin.status, 200, begin.error);
  let voor = stand();
  assert.equal(await kijk(), 0); assert.equal(stand(), voor, 'de volgende staat al: niets te doen, niets bewaard');
  later(3 * DAG);
  assert.equal(await kijk(), 1); assert.equal(o.bewaard('boekingen').length, 2, 'de vorige is geweest, de volgende staat erin');
  await o.verzoek(() => { db.data.suppliers[0].services = []; require('../server/db/verzoekcontext').noteerSave(); });
  later(9 * DAG); voor = stand();
  assert.equal(await kijk(), 0); assert.equal(stand(), voor, 'zonder die dienst: niets gepland en niets gestopt');
  assert.equal(o.bewaard('vakRitmes')[0].actief, true);
});
