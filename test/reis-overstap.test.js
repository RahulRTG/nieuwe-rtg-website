/* RETOUR EN OVERSTAPPEN (kern/luchthaven/verbinding*.js, overstap.js, order-*.js).
   Wat hier bewezen wordt:
   - tot zeven overstappen worden gevonden, en geen route doet dubbel aan;
   - een overstap is lang genoeg, en zegt of hij beschermd is, waar de koffer
     blijft, of er een nacht tussen zit en of u naar een andere plek moet;
   - heen, terug en elke overstap zijn een geheel: ook met honderden kopers
     tegelijk is geen stoel dubbel en geen order half;
   - valt er iets uit, dan is omboeken gratis waar de airline ervoor instaat, en
     staat er vooraf wat het kost waar dat niet zo is;
   - een oude order zonder terugreis blijft werken.
   Draai los: node --test test/reis-overstap.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');
const { maakLuchthaven } = require('../server/kern/luchthaven');
const { overstap } = require('../server/kern/luchthaven/overstap');
const { weegTerug } = require('../server/kern/luchthaven/gevolgen-terug');

const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const S = key => ({ key });
let teller = 0;
const idem = () => 'ov-' + (++teller);
const plek = (label, meer) => Object.assign({ label, lat: 40, lng: 1 }, meer);

function wereld() {
  const db = { data: {} }, berichten = [];
  let rij = Promise.resolve();
  const bewerkCollectie = (naam, fn) => (rij = rij.catch(() => {}).then(async () => { await null; const k = structuredClone(db.data[naam] || {}), uit = fn(k); db.data[naam] = k; return uit; }));
  const { lucht } = maakLuchthaven({ db, save() {}, bewerkCollectie, crypto, visumtaakVan: () => null,
    kern: () => ({ reiswereld: { komend: () => ({ komend: [], stil: [] }) }, ervaringLid: { agendaVoor: () => ({ dagen: [] }) }, agenda: { lijst: () => [] },
      reiswijzer: p => (p === 'Tokio' ? { ok: true, naam: 'Japan', visum: { tekst: 'visumvrij' } } : { status: 404 }), notify: (key, m) => berichten.push([key, m.title]),
      mobiliteitReis: { heelGevolg: () => ({ regels: [], bijkomend: 0 }), heelVolg: async () => ({ verzet: 0, mislukt: [] }) } }) });
  const goed = r => { assert.ok(r.ok, JSON.stringify(r)); return r; };
  /* van het eigen veld; ertussen; en terug naar het eigen veld */
  const weg = async (nummer, naar, d, tijd, minuten, m = {}) => { const v = goed(lucht.vluchtMaak('t', { nummer, bestemming: naar, datum: dag(d), tijd })).vlucht;
    goed(await lucht.verkoopZet('t', v.id, Object.assign({ stoelen: 50, prijs: 10000, aankomst: plek(naar, { minuten }) }, m))); return v.id; };
  const tussen = async (nummer, van, naar, d, tijd, minuten, m = {}) => goed(await lucht.eldersMaak('t', Object.assign({ nummer, bestemming: naar, datum: dag(d), tijd, stoelen: 50, prijs: 10000,
    vertrek: plek(van, { plaats: van }), aankomst: plek(naar, { minuten }) }, m))).vluchtId;
  const thuis = async (nummer, van, d, tijd, minuten, m = {}) => { const v = goed(lucht.vluchtMaak('t', { nummer, soort: 'aankomst', bestemming: 'RTG Airport', datum: dag(d), tijd })).vlucht;
    goed(await lucht.verkoopZet('t', v.id, Object.assign({ stoelen: 50, prijs: 10000, vertrek: plek(van, { plaats: van, minuten }) }, m))); return v.id; };
  const bezet = id => db.data.luchthaven.boekingen.filter(b => b.vluchtId === id && b.status !== 'geannuleerd').length;
  const zoek = (b, key = 'z') => lucht.reisZoek(S(key), b);
  const maak = (key, id, prijs, m = {}) => lucht.orderMaak(S(key), 'C ' + key, Object.assign({ id, aantal: 1, prijs, idem: idem() }, m));
  const order = async key => (await lucht.mijnOrders(key)).orders[0];
  const wijzig = async (key, id, wens) => { const p = await lucht.orderVoorstel(S(key), id, wens); if (p.error) return p;
    return lucht.orderWijzig(S(key), id, Object.assign({ versie: p.voorstel.versie, verschil: p.voorstel.verschil, bijkomend: p.voorstel.gevolgen.bijkomend, idem: idem() }, wens)); };
  return { db, lucht, berichten, goed, weg, tussen, thuis, bezet, zoek, maak, order, wijzig };
}

test('zeven overstappen worden gevonden, acht niet, en geen route komt twee keer op dezelfde plek', async () => {
  const w = wereld(), ids = [await w.weg('K0', 'P1', 5, '08:00', 60)];
  for (let i = 1; i <= 8; i++) ids.push(await w.tussen('K' + i, 'P' + i, 'P' + (i + 1), 5 + Math.floor((8 + 4 * i) / 24), String((8 + 4 * i) % 24).padStart(2, '0') + ':00', 60));
  await w.tussen('LUS', 'P2', 'P1', 5, '16:30', 60);
  const r = await w.zoek({ naar: 'P8', datum: dag(5), aantal: 2 });
  assert.equal(r.heen.routes.length, 1); assert.equal(r.heen.routes[0].overstappen, 7);
  assert.equal(r.heen.routes[0].id, ids.slice(0, 8).join('+')); assert.equal(r.heen.routes[0].prijs, 80000);
  assert.equal((await w.zoek({ naar: 'P9', datum: dag(5) })).heen.routes.length, 0, 'acht overstappen is er een te veel');
  assert.equal((await w.zoek({ naar: 'P8', datum: dag(5), overstappen: 6 })).heen.routes.length, 0);
  assert.equal((await w.zoek({ naar: 'P8', datum: dag(5), overstappen: 8 })).status, 400);
  const o = w.goed(await w.maak('x', r.heen.routes[0].id, 80000, { aantal: 2 })).order;
  assert.equal(o.totaal, 160000); assert.ok(ids.slice(0, 8).every(id => w.bezet(id) === 2)); assert.equal(w.bezet(ids[8]), 0);
  assert.equal((await w.maak('y', ids.join('+'), 90000)).error !== undefined, true, 'negen vluchten in een richting kan niet');
});

test('een overstap: haalbaar, beschermd, koffer, nacht, andere plek en eigen minimum', () => {
  const t0 = Date.parse('2027-03-10T10:00:00Z'), a = (m = {}) => Object.assign({ naar: 'Parijs', aan: t0, halteNaar: 'CDG' }, m), b = (min, m = {}) => Object.assign({ op: t0 + min * 60000, halteVan: 'CDG' }, m);
  const los = overstap(a(), b(90)); assert.deepEqual([los.beschermd, los.bagage, los.minimaal, los.krap, los.teKort], [false, 'ophalen', 120, true, false]);
  const vast = overstap(a({ airline: 'Air Een' }), b(90, { airline: 'air een' })); assert.deepEqual([vast.beschermd, vast.bagage, vast.krap], [true, 'door', false]);
  assert.equal(overstap(a({ airline: 'A', samen: 'S1' }), b(90, { airline: 'B', samen: 's1' })).beschermd, true, 'twee airlines met een afspraak');
  const wissel = overstap(a({ airline: 'A' }), b(200, { airline: 'A', halteVan: 'Orly' }));
  assert.deepEqual([wissel.wissel, wissel.minimaal, wissel.bagage], [{ van: 'CDG', naar: 'Orly' }, 180, 'ophalen']);
  assert.equal(overstap(a(), b(150, { minOverstap: 200 })).krap, true); assert.equal(overstap(a(), b(50)).teKort, true);
  assert.equal(overstap(a(), b(18 * 60)).nacht, true); assert.equal(overstap(a(), b(5 * 60)).nacht, false); assert.equal(overstap(a({ aan: null }), b(90)), null);
});

test('tijdzones, een trein als aansluiting, papieren per tussenland en de eigen munt', async () => {
  const w = wereld();
  await w.weg('Z1', 'Tokio', 5, '08:00', 720, { airline: 'Ver', aankomst: plek('Haneda', { minuten: 720, zone: 'Asia/Tokyo' }) });
  await w.tussen('ZT', 'Tokio', 'Osaka', 6, '09:00', 150, { wijze: 'trein', vertrek: plek('Tokio Station', { plaats: 'Tokio', zone: 'Asia/Tokyo', lat: 40.2 }), aankomst: plek('Shin-Osaka', { minuten: 150, zone: 'Asia/Tokyo' }), valuta: { code: 'JPY', bedrag: '14720' } });
  const r = (await w.zoek({ naar: 'Osaka', datum: dag(5) })).heen.routes[0], [vlucht, trein] = r.delen;
  assert.equal(trein.wijze, 'trein'); assert.equal(trein.vertrek.tijd, '09:00', 'de tijd ter plaatse'); assert.equal(trein.vertrek.nlTijd, false); assert.deepEqual(trein.valuta, { code: 'JPY', bedrag: '14720' });
  assert.equal(vlucht.aankomst.datum, dag(6), 'na middernacht in Tokio');
  assert.deepEqual([trein.overstap.wissel, trein.overstap.beschermd], [{ van: 'Haneda', naar: 'Tokio Station' }, false]);
  assert.match(trein.overstap.papier, /Japan: visumvrij/);
  assert.equal((await w.lucht.eldersMaak('t', { nummer: 'X', bestemming: 'B', datum: dag(5), tijd: '10:00', stoelen: 1, prijs: 1, vertrek: plek('A', { plaats: 'A', zone: 'Mars/Oost' }), aankomst: plek('B', { minuten: 60 }) })).status, 400);
});

test('vier aanbevelingen, en een bizarre route wint nooit op prijs', async () => {
  const w = wereld();
  const direct = await w.weg('D1', 'Oslo', 5, '10:00', 180, { prijs: 40000 });
  const h1 = await w.weg('H1', 'Parijs', 5, '09:00', 90, { prijs: 8000, airline: 'Een' }), h2 = await w.tussen('H2', 'Parijs', 'Oslo', 5, '12:30', 120, { prijs: 9000, airline: 'Een' });
  const g1 = await w.tussen('G1', 'Parijs', 'Kiev', 5, '20:00', 180, { prijs: 1000 }), g2 = await w.tussen('G2', 'Kiev', 'Oslo', 6, '20:00', 180, { prijs: 1000 });
  const r = (await w.zoek({ naar: 'Oslo', datum: dag(5) })).heen;
  assert.deepEqual(r.routes.map(x => x.id).sort(), [direct, h1 + '+' + h2, [h1, g1, g2].join('+')].sort());
  assert.deepEqual(r.keuzes, { goedkoopst: h1 + '+' + h2, snelst: direct, comfortabelst: direct, betrouwbaarst: direct });
  assert.doesNotMatch(JSON.stringify(r), /"stoelen"|"bezet"|"vrij"/, 'nooit hoeveel plaatsen er nog zijn');
  const leeg = (await w.zoek({ naar: 'Oslo', datum: dag(3) })).heen; assert.deepEqual([leeg.routes.length, leeg.anders], [0, [dag(5)]]);
});

test('honderden kopers tegelijk op een retour met overstap: nooit dubbel, nooit half', async () => {
  const w = wereld();
  const a = await w.weg('R1', 'Parijs', 5, '08:00', 90, { stoelen: 60 }), b = await w.tussen('R2', 'Parijs', 'Oslo', 5, '13:00', 120, { stoelen: 37 }), c = await w.thuis('R3', 'Oslo', 9, '18:00', 180, { stoelen: 41 });
  const uit = await Promise.all(Array.from({ length: 300 }, (_, i) => w.maak('l' + i, a + '+' + b, 30000, { terug: c, aantal: 1 + (i % 3) })));
  const n = uit.filter(x => x.ok).reduce((s, x) => s + x.order.reizigers.length, 0);
  assert.equal(n, 37); for (const id of [a, b, c]) assert.equal(w.bezet(id), 37, 'elk stuk even vol');
  const eerste = uit.find(x => x.ok).order; assert.equal(eerste.totaal, 30000 * eerste.reizigers.length);
});

test('de terugreis: erbij, verplaatsen, eraf, en nooit voor de aankomst', async () => {
  const w = wereld(), heen = await w.weg('T1', 'Oslo', 5, '10:00', 180), later = await w.weg('T2', 'Oslo', 8, '10:00', 180);
  const vroeg = await w.thuis('T0', 'Oslo', 5, '14:30', 60), terug = await w.thuis('T3', 'Oslo', 7, '18:00', 180, { prijs: 12000, terugDeel: 50 }), t2 = await w.thuis('T4', 'Oslo', 9, '18:00', 180, { prijs: 15000 });
  assert.equal((await w.maak('x', heen, 20000, { terug: vroeg })).status, 409);
  const o = w.goed(await w.maak('x', heen, 10000)).order; assert.deepEqual(o.terugOpties.map(x => x.id), [terug, t2]);
  assert.equal(w.goed(await w.wijzig('x', o.id, { soort: 'terug-erbij', vluchtId: terug })).order.totaal, 22000);
  const weg = async () => (await w.lucht.orderVoorstel(S('x'), o.id, { soort: 'annuleer' })).voorstel;
  const eerst = await weg(); assert.deepEqual([eerst.terug.zeker, eerst.terug.onbekend, eerst.terug.kwijt], [6000, 10000, 6000], 'per stuk de voorwaarde, en onbekend heet onbekend');
  assert.deepEqual(eerst.terug.per, [{ nummer: 'T1', airline: null, zeker: 0, onbekend: 10000, kwijt: 0 }, { nummer: 'T3', airline: null, zeker: 6000, onbekend: 0, kwijt: 6000 }], 'per vlucht wat terugkomt');
  assert.match(eerst.toelichting, /niet terug.*nog niet bekend/);
  assert.match((await w.wijzig('x', o.id, { soort: 'verplaats', vluchtId: later })).error, /passen uw heenreis en terugreis/);
  assert.equal(w.goed(await w.wijzig('x', o.id, { soort: 'verplaats', richting: 'terug', vluchtId: t2 })).order.totaal, 25000);
  w.goed(await w.wijzig('x', o.id, { soort: 'verplaats', richting: 'terug', vluchtId: terug }));
  /* via een vlucht zonder bekende voorwaarde: dan weten we het daarna ook niet meer */
  const p = await weg(); assert.deepEqual([p.terug.zeker, p.terug.onbekend, p.terug.kwijt], [0, 22000, 0], 'de voorwaarde reist mee met het geld');
  const na = w.goed(await w.wijzig('x', o.id, { soort: 'terug-weg' })).order; assert.deepEqual([na.terug, na.totaal, w.bezet(terug), w.bezet(heen)], [null, 10000, 0, 1]);
});

test('beschermd: een te korte overstap boekt de airline gratis om, en wat gevlogen is blijft staan', async () => {
  const w = wereld(), E = { airline: 'Een' };
  const a = await w.weg('B1', 'Parijs', 5, '08:00', 90, E), b = await w.tussen('B2', 'Parijs', 'Oslo', 5, '10:45', 120, E), c = await w.tussen('B3', 'Parijs', 'Oslo', 5, '16:00', 120, Object.assign({ prijs: 30000 }, E));
  const o = w.goed(await w.maak('x', a + '+' + b, 20000)).order, eerste = o.reizigers[0].boekingen[0];
  await w.lucht.vluchtVertraag('t', a, 60, 'mist');
  assert.deepEqual(w.berichten, [['x', 'Uw overstap wordt te kort']]);
  let nu = await w.order('x'); assert.equal(nu.status, 'overstap-gemist'); assert.ok(nu.alternatieven.some(x => x.id === a + '+' + c));
  /* ook als hij al vertrokken is, plant RTG vanaf waar de reiziger dan is */
  w.db.data.luchthaven.vluchten.find(v => v.id === a).status = 'vertrokken';
  nu = await w.order('x'); assert.deepEqual(nu.alternatieven.map(x => x.id), [a + '+' + c]);
  const na = w.goed(await w.wijzig('x', o.id, { soort: 'verplaats', vluchtId: a + '+' + c })).order;
  assert.deepEqual([na.status, na.totaal, na.reizigers[0].boekingen[0]], ['actief', 20000, eerste], 'gratis, en de gevlogen boeking is dezelfde');
  assert.deepEqual([w.bezet(b), w.bezet(c)], [0, 1]);
});

test('zelfstandig: de verloren vlucht en de nieuwe prijs staan vooraf in het voorstel', async () => {
  const w = wereld();
  const a = await w.weg('L1', 'Parijs', 5, '08:00', 90, { airline: 'Een' }), b = await w.tussen('L2', 'Parijs', 'Oslo', 5, '11:45', 120, { airline: 'Twee' }), c = await w.tussen('L3', 'Parijs', 'Oslo', 5, '20:00', 120, { prijs: 30000, airline: 'Twee' });
  const o = w.goed(await w.maak('x', a + '+' + b, 20000)).order; assert.equal(o.heen.delen[1].overstap.beschermd, false);
  await w.lucht.vluchtVertraag('t', a, 80, 'mist'); w.db.data.luchthaven.vluchten.find(v => v.id === a).status = 'vertrokken';
  const p = (await w.lucht.orderVoorstel(S('x'), o.id, { soort: 'verplaats', vluchtId: a + '+' + c })).voorstel;
  assert.deepEqual([p.verschil, p.kwijt], [30000, 10000]); assert.match(p.toelichting, /betaalt u zelf.*reisverzekering/);
  assert.equal(w.goed(await w.wijzig('x', o.id, { soort: 'verplaats', vluchtId: a + '+' + c })).order.totaal, 50000);
});

test('een geschrapt stuk midden in de reis, en een order van voor de retourvluchten', async () => {
  const w = wereld(), a = await w.weg('M1', 'Parijs', 5, '08:00', 90), b = await w.tussen('M2', 'Parijs', 'Oslo', 5, '13:00', 120), c = await w.tussen('M3', 'Parijs', 'Oslo', 5, '17:00', 120, { prijs: 30000 });
  const o = w.goed(await w.maak('x', a + '+' + b, 20000)).order;
  w.goed(await w.lucht.vluchtStatus('t', b, 'geannuleerd')); assert.equal((await w.lucht.vluchtStatus('t', c, 'inchecken')).status, 409);
  assert.equal((await w.order('x')).status, 'vlucht-vervallen'); assert.deepEqual(w.berichten, [['x', 'Uw vlucht gaat niet door']]);
  assert.equal(w.goed(await w.wijzig('x', o.id, { soort: 'verplaats', vluchtId: a + '+' + c })).order.totaal, 20000, 'de geschrapte vlucht kost niets extra');
  assert.doesNotMatch(JSON.stringify(w.lucht.bord({})), /M2|M3/, 'wat elders vliegt staat niet op ons bord');
  const l = w.db.data.luchthaven, bk = l.boekingen.find(x => x.vluchtId === a && x.status !== 'geannuleerd');
  l.orders = [{ id: 'or_oud', key: 'x', codenaam: 'X', versie: 3, status: 'actief', vluchtId: a, reizigers: [{ nr: 1, prijs: 9000, boekingId: bk.id }], idem: 'i', start: a + '|1', historie: [] }];
  const oud = await w.order('x'); assert.deepEqual([oud.id, oud.totaal, oud.vlucht.id, oud.terug, oud.reizigers[0].boekingId], ['or_oud', 9000, a, null, bk.id]);
  assert.equal(w.goed(await w.wijzig('x', 'or_oud', { soort: 'annuleer' })).order.status, 'geannuleerd');
});

test('wat beloofd is ligt vast zodra er een plaats is vergeven', async () => {
  const w = wereld(), a = await w.weg('V1', 'Oslo', 5, '10:00', 180, { airline: 'Een', terugDeel: 100 }); w.goed(await w.maak('x', a, 10000));
  for (const x of [{ airline: 'Twee' }, { samen: 'S' }, { terugDeel: 0 }]) assert.equal((await w.lucht.verkoopZet('t', a, Object.assign({ stoelen: 50, prijs: 10000 }, x))).status, 409);
  assert.equal((await w.lucht.verkoopZet('t', a, { stoelen: 60, prijs: 11000 })).ok, true, 'stoelen en prijs mogen wel');
});

test('een andere terugreis en het hotel', () => {
  const t = (d, u) => ({ datum: '2027-03-' + d, vertrekAt: '2027-03-' + d + 'T' + u + ':00Z', aankomstAt: null }), hotel = { soort: 'verblijf', van: '2027-03-10', tot: '2027-03-14' };
  assert.match(weegTerug(hotel, t('14', '12:00'), t('16', '12:00')).uitleg, /2 nachten langer/); assert.match(weegTerug(hotel, t('14', '12:00'), t('13', '12:00')).uitleg, /1 nacht eerder/);
  assert.equal(weegTerug(hotel, t('14', '12:00'), t('14', '18:00')).uitkomst, 'klopt'); assert.match(weegTerug({ soort: 'reservering', van: '2027-03-13', tijd: '20:00' }, t('14', '12:00'), t('13', '12:00')).uitleg, /terugweg/);
});

test('over HTTP: zoeken, retour met overstap boeken, en de deuren', async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-overstap-')), srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  try {
    const post = (pad, body, token) => fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
    const goed = async (...a) => { const r = await post(...a); assert.equal(r.status, 200, a[0] + ': ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
    const u = String(Date.now()).slice(-8), lid = (await goed('/api/auth/register', { name: 'Over Lid', email: 'ov' + u + '@x.nl', phone: '06' + u, password: 'geheim123', geboortedatum: '1988-06-06', tier: 'rtg', pasApp: 'rtg' })).token;
    maakBetaaldRtgTestaccount(TMP, 'ov' + u + '@x.nl');
    const man = (await goed('/api/supplier/roster', { code: 'LUCHT' })).staff.find(m => m.role === 'manager'), ops = (await goed('/api/supplier/login', { code: 'LUCHT', staffId: man.id, pin: '1234' })).token;
    const E = { stoelen: 9, prijs: 9000, airline: 'Een' }, maak = b => goed('/api/lucht/vlucht/maak', b, ops).then(r => r.vlucht.id);
    const a = await maak({ nummer: 'OV1', bestemming: 'Parijs', datum: dag(20), tijd: '08:00' }), t = await maak({ nummer: 'OV3', soort: 'aankomst', bestemming: 'RTG Airport', datum: dag(24), tijd: '20:00' });
    await goed('/api/lucht/verkoop/zet', { ...E, id: a, aankomst: plek('CDG', { minuten: 90 }) }, ops); await goed('/api/lucht/verkoop/zet', { ...E, id: t, vertrek: plek('Portela', { plaats: 'Lissabon', minuten: 120 }) }, ops);
    const been = { ...E, nummer: 'OV2', bestemming: 'Lissabon', datum: dag(20), tijd: '12:00', vertrek: plek('CDG', { plaats: 'Parijs' }), aankomst: plek('Portela', { minuten: 150 }) };
    assert.equal((await post('/api/lucht/elders/maak', been, lid)).status, 401); await goed('/api/lucht/elders/maak', been, ops); assert.equal((await post('/api/lucht/elders/maak', been, ops)).status, 409);
    assert.equal((await post('/api/member/vluchten/zoek', { naar: 'Lissabon' })).status, 401);
    const z = await goed('/api/member/vluchten/zoek', { naar: 'lissabon', datum: dag(20), terugDatum: dag(24) }, lid); assert.ok(z.bestemmingen.includes('Lissabon'));
    await goed('/api/onboarding/paspoort', { nummer: 'NX1234567', vervaldatum: '2032-01-01', nationaliteit: 'Nederlandse', geboortedatum: '1988-06-06' }, lid);
    const o = (await goed('/api/member/vluchten/order/maak', { id: z.heen.routes[0].id, terug: z.terug.routes[0].id, aantal: 2, prijs: 27000, idem: 'x1' }, lid)).order;
    assert.deepEqual([o.totaal, o.heen.overstappen, o.terug.naar], [54000, 1, 'RTG Airport']);
    const info = await goed('/api/member/vluchten/reisinfo', { id: o.reizigers[0].boekingen[0] }, lid); assert.match(JSON.stringify(info.antwoorden), /In Parijs heeft u 150 minuten/);
    const twee = await goed('/api/member/vluchten/reisinfo', { id: o.reizigers[0].boekingen[1] }, lid); assert.match(JSON.stringify(twee.antwoorden), /niet live/); assert.doesNotMatch(JSON.stringify(twee.antwoorden), /gate null/);
    const plan = await goed('/api/member/reisoverzicht', {}, lid); assert.equal(plan.reizen.length, 1, 'een reis, een nummer');
  } finally { await stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); }
});
