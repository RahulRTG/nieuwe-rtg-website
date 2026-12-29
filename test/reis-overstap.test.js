/* RETOUR EN OVERSTAPPEN (kern/luchthaven/verbinding*.js, overstap.js, order-*.js).
   Wat hier bewezen wordt:
   - tot zeven overstappen worden gevonden, en geen route doet dubbel aan;
   - een overstap is lang genoeg, en zegt of hij beschermd is, waar de koffer
     blijft, of er een nacht tussen zit en of u naar een andere plek moet;
   - heen, terug en elke overstap zijn een geheel: ook met honderden kopers
     tegelijk is geen stoel dubbel en geen order half;
   - valt er iets uit, dan is omboeken gratis waar de airline ervoor instaat, en
     staat er vooraf wat het kost waar dat niet zo is; ook als een deel gedekt is
     en een deel niet;
   - gaat het op de terugreis mis, dan krijgt de verzekeraar die keuzes ook; wat
     RTG dan niet kan lezen heet daar onbekend, en zijn polis houdt een wijziging
     nooit tegen;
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
const V = require('../server/kern/luchthaven/verbinding');
const { overstap } = require('../server/kern/luchthaven/overstap');
const { weegTerug } = require('../server/kern/luchthaven/gevolgen-terug');
const { maakReispolis } = require('../server/kern/reispolis');
const melding = require('./lib/meldingstub');
const { maakReisoverzicht } = require('../server/kern/reisoverzicht');

const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const S = key => ({ key });
let teller = 0;
const idem = () => 'ov-' + (++teller);
const plek = (label, meer) => Object.assign({ label, lat: 40, lng: 1 }, meer);

function wereld() {
  const db = { data: {} }, berichten = [], extra = {};
  let rij = Promise.resolve();
  const bewerkCollectie = (naam, fn) => (rij = rij.catch(() => {}).then(async () => { await null; const k = structuredClone(db.data[naam] || {}), uit = fn(k); db.data[naam] = k; return uit; }));
  const { lucht } = maakLuchthaven({ db, save() {}, bewerkCollectie, crypto, visumtaakVan: () => null,
    kern: () => Object.assign({ reiswereld: { komend: () => ({ komend: [], stil: [] }) }, ervaringLid: { agendaVoor: () => ({ dagen: [] }) }, agenda: { lijst: () => [] },
      reiswijzer: p => (p === 'Tokio' ? { ok: true, naam: 'Japan', visum: { tekst: 'visumvrij' } } : { status: 404 }), notify: melding((key, m) => berichten.push([key, m.title])),
      mobiliteitReis: { heelGevolg: () => ({ regels: [], bijkomend: 0 }), heelVolg: async () => ({ verzet: 0, mislukt: [] }) } }, extra) });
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
  /* het kenmerk zoals een zoekopdracht het op dit moment geeft */
  const kenmerk = id => { const vb = id && V.verbinding(db.data.luchthaven, id); return vb ? V.kenmerk(vb) : undefined; };
  const maak = (key, id, prijs, m = {}) => lucht.orderMaak(S(key), 'C ' + key, Object.assign({ id, aantal: 1, prijs, kenmerk: kenmerk(id), terugKenmerk: kenmerk(m.terug), idem: idem() }, m));
  const order = async key => (await lucht.mijnOrders(key)).orders[0];
  const wijzig = async (key, id, wens) => { const p = await lucht.orderVoorstel(S(key), id, wens); if (p.error) return p;
    return lucht.orderWijzig(S(key), id, Object.assign({ versie: p.voorstel.versie, verschil: p.voorstel.verschil, bijkomend: p.voorstel.gevolgen.bijkomend, kenmerk: p.voorstel.kenmerk, idem: idem() }, wens)); };
  /* de echte verzekeraarskant op dezelfde gegevens, met een gekoppelde polis */
  const polis = async (key, tot = 30) => { db.data.suppliers = [{ code: 'A', name: 'Verzekeraar A' }];
    const kern = { lucht, db }; kern.reisoverzicht = maakReisoverzicht({ kern }).reisoverzicht;
    const { reispolis } = maakReispolis({ kern, db, bewerkCollectie, crypto, schoon: (v, n) => String(v == null ? '' : v).trim().slice(0, n), keyVanCodenaam: async c => ({ key: c }), notify: melding(), notifySupplier: melding() });
    extra.reispolis = reispolis; goed(await reispolis.koppel(key, { id: goed(await reispolis.nodigUit('A', { codenaam: key, van: dag(0), tot: dag(tot) })).polis.id, ja: true })); return reispolis; };
  return { db, lucht, polis, extra, berichten, goed, weg, tussen, thuis, bezet, zoek, maak, order, wijzig };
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
  for (const [x, y] of [['trein', 'trein'], ['vlucht', 'bus'], ['boot', 'vlucht']]) assert.equal(overstap(a({ airline: 'Een', wijze: x }), b(90, { airline: 'Een', wijze: y })).bagage, 'zelf', x + ' op ' + y);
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

test('het krapste stuk bepaalt, ook als dat de terugvlucht is', async () => {
  for (const [sa, sb, sc] of [[13, 40, 40], [40, 13, 40], [40, 40, 13]]) {
    const w = wereld(), a = await w.weg('K1', 'Parijs', 5, '08:00', 90, { stoelen: sa }), b = await w.tussen('K2', 'Parijs', 'Oslo', 5, '13:00', 120, { stoelen: sb }), c = await w.thuis('K3', 'Oslo', 9, '18:00', 180, { stoelen: sc });
    const uit = await Promise.all(Array.from({ length: 60 }, (_, i) => w.maak('l' + i, a + '+' + b, 30000, { terug: c, aantal: 1 + (i % 3) })));
    assert.equal(uit.filter(x => x.ok).reduce((s, x) => s + x.order.reizigers.length, 0), 13); assert.ok(uit.filter(x => !x.ok).every(x => x.status === 409));
    for (const id of [a, b, c]) assert.equal(w.bezet(id), 13, [sa, sb, sc].join());
  }
  /* dertig losse heenreizen die tegelijk dezelfde kleine terugvlucht erbij willen */
  const w = wereld(), heen = await w.weg('K4', 'Oslo', 5, '10:00', 180), terug = await w.thuis('K5', 'Oslo', 9, '18:00', 180, { stoelen: 7 });
  const o = (await Promise.all(Array.from({ length: 30 }, (_, i) => w.maak('m' + i, heen, 10000)))).map(x => w.goed(x).order);
  const erbij = await Promise.all(o.map((x, i) => w.wijzig('m' + i, x.id, { soort: 'terug-erbij', vluchtId: terug })));
  assert.deepEqual([erbij.filter(x => x.ok).length, w.bezet(terug), w.bezet(heen)], [7, 7, 30]);
  for (const [i, x] of erbij.entries()) if (!x.ok) { const na = await w.order('m' + i); assert.deepEqual([x.status, na.terug, na.versie, na.totaal], [409, null, 1, 10000], 'wie misgrijpt houdt zijn heenreis zoals die was'); }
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

test('deels gedekt, deels verloren: de airline betaalt haar stuk, het lid alleen het zijne', async () => {
  const w = wereld(), E = { airline: 'Een' };
  const a = await w.weg('G1', 'Parijs', 5, '08:00', 90, E), b = await w.tussen('G2', 'Parijs', 'Oslo', 5, '10:45', 120, E), c = await w.tussen('G3', 'Oslo', 'Bergen', 5, '15:30', 60, { prijs: 7000, airline: 'Twee' });
  const b2 = await w.tussen('G4', 'Parijs', 'Oslo', 5, '15:00', 120, Object.assign({}, E, { prijs: 30000 })), c2 = await w.tussen('G5', 'Oslo', 'Bergen', 5, '20:00', 60, { prijs: 9000, airline: 'Twee' });
  const o = w.goed(await w.maak('x', [a, b, c].join('+'), 27000, { aantal: 2 })).order; assert.deepEqual(o.heen.delen.slice(1).map(d => d.overstap.beschermd), [true, false]);
  await w.lucht.vluchtVertraag('t', a, 60, 'mist'); assert.equal((await w.order('x')).status, 'overstap-gemist');
  const naar = [a, b2, c2].join('+'), p = (await w.lucht.orderVoorstel(S('x'), o.id, { soort: 'verplaats', vluchtId: naar })).voorstel;
  assert.deepEqual([p.verschil, p.kwijt], [18000, 14000], 'twee keer de nieuwe laatste vlucht erbij, twee keer de oude verloren'); assert.match(p.toelichting, /€ 140,00.*vervallen.*betaalt u zelf/);
  const na = w.goed(await w.wijzig('x', o.id, { soort: 'verplaats', vluchtId: naar })).order; assert.equal(na.totaal, 54000 + 18000);
  const deel = w.db.data.luchthaven.orders[0].reizigers[0].heen; assert.deepEqual([deel.prijzen.length, deel.prijzen[0], deel.prijzen.reduce((x, y) => x + y, 0), deel.kwijt], [3, 10000, 29000, 7000], 'wat gevlogen wordt en wat weg is, samen precies wat er betaald is');
  /* later alles annuleren: wat verloren was komt niet als tegoed terug */
  const weg = (await w.lucht.orderVoorstel(S('x'), o.id, { soort: 'annuleer' })).voorstel.terug; assert.equal(weg.kwijt, 14000); assert.equal(weg.zeker + weg.onbekend + weg.kwijt, 72000);
});

test('de terugreis valt uit of mist een overstap: het lid hoort het, en de verzekeraar krijgt precies die keuzes', async () => {
  const w = wereld(), heen = await w.weg('P1', 'Oslo', 5, '10:00', 180), t1 = await w.thuis('P2', 'Oslo', 9, '18:00', 180), t2 = await w.thuis('P3', 'Oslo', 10, '18:00', 180, { prijs: 25000 });
  const polis = await w.polis('x'), o = w.goed(await w.maak('x', heen, 20000, { terug: t1 })).order;
  const leg = async (id, versie) => { const b = { orderId: id }, k = w.goed(await polis.vraag(S('x'), b)); return w.goed(await polis.vraag(S('x'), Object.assign(b, { akkoord: true, versie: versie || k.versie, controle: k.controle }))).vraag; };
  w.goed(await w.lucht.vluchtStatus('t', t1, 'geannuleerd')); assert.deepEqual(w.berichten, [['x', 'Uw reis gaat niet door zoals geboekt']]);
  let nu = await w.order('x'); assert.deepEqual([nu.status, nu.terugStatus, nu.terugAlternatieven.map(x => x.id)], ['actief', 'vlucht-vervallen', [t2]]);
  const v = await leg(o.id); assert.deepEqual([v.reden, v.geschrapt, v.waarde], ['geschrapt', true, 20000]);
  assert.deepEqual(v.opties.map(x => [x.id, x.richting, x.kosten.vlucht, x.totaal]), [[t2, 'terug', 0, 0]], 'omboeken na een geschrapte terugvlucht kost niets, en dat ziet de verzekeraar ook');
  assert.equal(w.goed(await w.wijzig('x', o.id, { soort: 'verplaats', richting: 'terug', vluchtId: t2 })).order.totaal, 20000);
  assert.equal((await polis.mijn('x')).vragen[0].stand, 'vervallen', 'gekozen voordat er een antwoord was');

  /* een zelfstandige overstap op de terugweg die misgaat: dat kost wel geld */
  const y = wereld(), h = await y.weg('Q1', 'Oslo', 5, '10:00', 180), a = await y.tussen('Q2', 'Oslo', 'Parijs', 9, '08:00', 120, { airline: 'Een' }), b = await y.thuis('Q3', 'Parijs', 9, '14:30', 90, { airline: 'Twee' }), c = await y.thuis('Q4', 'Parijs', 9, '21:00', 90, { airline: 'Twee', prijs: 30000 });
  const pol = await y.polis('x'), r = y.goed(await y.maak('x', h, 30000, { terug: a + '+' + b })).order; assert.equal(r.terug.delen[1].overstap.beschermd, false);
  await y.lucht.vluchtVertraag('t', a, 150, 'mist'); nu = await y.order('x'); assert.deepEqual([nu.status, nu.terugStatus], ['actief', 'overstap-gemist']);
  const k = y.goed(await pol.vraag(S('x'), { orderId: r.id })), q = y.goed(await pol.vraag(S('x'), { orderId: r.id, akkoord: true, versie: k.versie, controle: k.controle })).vraag;
  assert.equal(q.reden, 'overstap-gemist'); assert.deepEqual(q.opties.map(x => [x.id, x.richting, x.nummer, x.kosten.vlucht]), [[a + '+' + c, 'terug', 'Q4', 30000]]);
  y.goed(await pol.antwoord('A', { id: q.id, dekt: { vlucht: true }, max: 20000, toelichting: 'Tot 200 euro.' }));
  const p = (await y.lucht.orderVoorstel(S('x'), r.id, { soort: 'verplaats', richting: 'terug', vluchtId: a + '+' + c })).voorstel;
  assert.match(p.gevolgen.regels.find(x => x.soort === 'verzekering').uitleg, /€ 300,00\. De verzekeraar zegt € 200,00 toe; u betaalt zelf € 100,00/);
  assert.equal(y.goed(await y.wijzig('x', r.id, { soort: 'verplaats', richting: 'terug', vluchtId: a + '+' + c })).order.totaal, 60000);
  assert.equal((await pol.mijn('x')).vragen[0].stand, 'gekozen'); assert.equal((await pol.overzicht('A')).kpi.toegezegd, 20000);
});

test('de polis van de heenreis geldt ook als de terugreis verandert, en een polis die later begint niet', async () => {
  for (const [tot, wel] of [[6, true], [4, false]]) {
    const w = wereld(), heen = await w.weg('V1', 'Oslo', 5, '10:00', 180), terug = await w.thuis('V2', 'Oslo', 9, '10:00', 180), later = await w.thuis('V3', 'Oslo', 9, '18:00', 180);
    const o = w.goed(await w.maak('x', heen, 20000, { terug })).order; await w.polis('x', tot);
    const regel = (await voorstel(w, 'x', o.id, { soort: 'verplaats', richting: 'terug', vluchtId: later })).voorstel.gevolgen.regels.find(r => r.soort === 'verzekering');
    assert.equal(/Verzekeraar A/.test(regel.titel + regel.uitleg), wel, 'gedekt tot dag ' + tot + ': ' + JSON.stringify(regel));
  }
});

test('negen reizigers met zeven overstappen: een late aansluiting boekt iedereen om, en de rest van de reis blijft staan', async () => {
  const w = wereld(), E = { airline: 'Een', stoelen: 9 }, stap = (nummer, i, uur) => (i ? w.tussen(nummer, 'S' + i, 'S' + (i + 1), 5 + Math.floor(uur / 24), String(uur % 24).padStart(2, '0') + ':00', 60, E) : w.weg(nummer, 'S1', 5, '06:00', 60, E)), ids = [];
  for (let i = 0; i < 8; i++) ids.push(await stap('N' + i, i, 6 + 3 * i));
  const zes = await stap('N6B', 6, 26), zeven = await stap('N7B', 7, 29), o = w.goed(await w.maak('x', ids.join('+'), 80000, { aantal: 9 })).order; assert.deepEqual([o.totaal, o.heen.overstappen, ids.map(w.bezet)], [720000, 7, Array(8).fill(9)]);
  await w.lucht.vluchtVertraag('t', ids[5], 100, 'mist'); const naar = ids.slice(0, 6).concat(zes, zeven).join('+'), mis = await w.order('x'); assert.deepEqual([mis.status, mis.alternatieven.map(x => x.id)], ['overstap-gemist', [naar]]);
  const na = w.goed(await w.wijzig('x', o.id, { soort: 'verplaats', vluchtId: naar })).order; assert.deepEqual([na.status, na.totaal, w.berichten.length], ['actief', 720000, 1]);
  assert.deepEqual([ids.map(w.bezet), w.bezet(zes), w.bezet(zeven)], [[9, 9, 9, 9, 9, 9, 0, 0], 9, 9]); assert.deepEqual(na.reizigers.map(r => r.boekingen.slice(0, 6)), o.reizigers.map(r => r.boekingen.slice(0, 6)), 'wie al een plaats had houdt diezelfde plaats');
});

test('wat niet te lezen is heet bij de verzekeraar onbekend, en een kapotte polis houdt een wijziging niet tegen', async () => {
  const w = wereld(), a = await w.weg('S1', 'Oslo', 5, '10:00', 180), b = await w.weg('S2', 'Oslo', 6, '10:00', 180, { prijs: 13000 });
  const polis = await w.polis('x'), o = w.goed(await w.maak('x', a, 10000)).order, vraag = async m => w.goed(await polis.vraag(S('x'), Object.assign({ orderId: o.id }, m)));
  const ritten = { heelGevolg: () => ({ regels: [], bijkomend: 700 }), heelVolg: async () => ({ verzet: 1, mislukt: [] }) };
  w.extra.mobiliteitReis = ritten; const k = await vraag(); assert.deepEqual([k.opties[0].kosten, k.opties[0].totaal], [{ vlucht: 3000, rit: 700, verblijf: 0 }, 3700]);
  assert.deepEqual([k.waarde, k.waardeMist], [10000, ['hotels', 'tafels', 'andere boekingen', 'vervoer'].map(x => x + ' (nu niet te lezen)')], 'de namen van het echte overzicht');
  w.extra.mobiliteitReis = { heelGevolg() { throw new Error('stuk'); } }; assert.deepEqual((await vraag()).opties[0].kosten, { vlucht: 3000, rit: null, verblijf: 0 });
  w.extra.reiswereld = { komend: () => ({ komend: [], stil: ['verblijven'] }) }; assert.deepEqual((await vraag()).opties[0].kosten, { vlucht: 3000, rit: null, verblijf: null });
  delete w.extra.reiswereld; w.extra.mobiliteitReis = ritten;
  const v = (await vraag({ akkoord: true, versie: k.versie, controle: k.controle })).vraag; w.goed(await polis.antwoord('A', { id: v.id, dekt: { vlucht: true, rit: true }, max: 5000, toelichting: 'Gedekt.' }));
  polis.koos = async () => { throw new Error('stuk'); };
  const r = w.goed(await w.wijzig('x', o.id, { soort: 'verplaats', vluchtId: b })); assert.deepEqual([r.order.vlucht.id, r.order.totaal, r.vervoer.verzet], [b, 13000, 1]);
  assert.deepEqual([(await polis.mijn('x')).vragen[0].stand, (await polis.overzicht('A')).kpi.toegezegd], ['vervallen', 0], 'niet vastgelegd is niet toegezegd');
});

test('een geschrapt stuk midden in de reis, en een order van voor de retourvluchten', async () => {
  const w = wereld(), a = await w.weg('M1', 'Parijs', 5, '08:00', 90), b = await w.tussen('M2', 'Parijs', 'Oslo', 5, '13:00', 120), c = await w.tussen('M3', 'Parijs', 'Oslo', 5, '17:00', 120, { prijs: 30000 });
  const o = w.goed(await w.maak('x', a + '+' + b, 20000)).order;
  w.goed(await w.lucht.vluchtStatus('t', b, 'geannuleerd')); assert.equal((await w.lucht.vluchtStatus('t', c, 'inchecken')).status, 409);
  assert.equal((await w.order('x')).status, 'vlucht-vervallen'); assert.deepEqual(w.berichten, [['x', 'Uw reis gaat niet door zoals geboekt']]);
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

test('de order houdt de prijs van het boeken; de munt van de vervoerder hoort bij zijn prijs van nu', async () => {
  const w = wereld(), a = await w.weg('WP1', 'Parijs', 5, '08:00', 90, { airline: 'Een', prijs: 8000, valuta: { code: 'GBP', bedrag: '70.00' } }), b = await w.tussen('WP2', 'Parijs', 'Lissabon', 5, '12:00', 150, { airline: 'Een', prijs: 4900 }), t = await w.thuis('WP3', 'Lissabon', 9, '20:00', 150, { prijs: 6000 });
  const o = w.goed(await w.maak('x', a + '+' + b, 18900, { terug: t, aantal: 2 })).order, zie = x => [x.heen.delen.map(d => [d.prijs, d.valuta && d.valuta.code]), x.terug.delen.map(d => d.prijs), x.totaal];
  assert.deepEqual(zie(o), [[[8000, 'GBP'], [4900, null]], [6000], 37800]);
  for (const [id, prijs] of [[a, 12000], [b, 100], [t, 9000]]) w.goed(await w.lucht.verkoopZet('t', id, { stoelen: 50, prijs }));
  assert.deepEqual(zie(await w.order('x')), [[[8000, null], [4900, null]], [6000], 37800], 'de verkoper vraagt nu iets anders, de reiziger niet');
  w.goed(await w.wijzig('x', o.id, { soort: 'reiziger-weg', nr: 1 })); assert.deepEqual(zie(await w.order('x')).slice(0, 2), [[[8000, null], [4900, null]], [6000]], 'ook als reiziger 1 er niet meer bij is');
  w.goed(await w.wijzig('x', o.id, { soort: 'annuleer' })); assert.deepEqual((await w.order('x')).heen.delen.map(d => d.prijs), [8000, 4900], 'en na te lezen als hij geannuleerd is');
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
    const partner = (await goed('/api/supplier/login', { username: 'rahul', password: 'Imran' })).token; assert.equal((await post('/api/lucht/elders/maak', been, partner)).status, 403, 'een andere zaak zet hier niets te koop');
    assert.equal((await post('/api/lucht/elders/maak', been, lid)).status, 401); await goed('/api/lucht/elders/maak', been, ops); assert.equal((await post('/api/lucht/elders/maak', been, ops)).status, 409);
    assert.equal((await post('/api/member/vluchten/zoek', { naar: 'Lissabon' })).status, 401);
    const z = await goed('/api/member/vluchten/zoek', { naar: 'lissabon', datum: dag(20), terugDatum: dag(24) }, lid); assert.ok(z.bestemmingen.includes('Lissabon'));
    /* zonder papieren geen andere vlucht erbij; van iets af kunt u altijd */
    const zonder = async soort => (await post('/api/member/vluchten/order/wijzig', { id: 'or_x', soort, versie: 1, idem: 'zp-' + soort }, lid)).status;
    assert.deepEqual([await zonder('terug-erbij'), await zonder('verplaats'), await zonder('annuleer'), await zonder('terug-weg')], [428, 428, 404, 404]);
    await goed('/api/onboarding/paspoort', { nummer: 'NX1234567', vervaldatum: '2032-01-01', nationaliteit: 'Nederlandse', geboortedatum: '1988-06-06' }, lid);
    const o = (await goed('/api/member/vluchten/order/maak', { id: z.heen.routes[0].id, terug: z.terug.routes[0].id, aantal: 2, prijs: 27000, kenmerk: z.heen.routes[0].kenmerk, terugKenmerk: z.terug.routes[0].kenmerk, idem: 'x1' }, lid)).order;
    assert.deepEqual([o.totaal, o.heen.overstappen, o.terug.naar], [54000, 1, 'RTG Airport']);
    const info = await goed('/api/member/vluchten/reisinfo', { id: o.reizigers[0].boekingen[0] }, lid); assert.match(JSON.stringify(info.antwoorden), /In Parijs heeft u 150 minuten/);
    const twee = await goed('/api/member/vluchten/reisinfo', { id: o.reizigers[0].boekingen[1] }, lid); assert.match(JSON.stringify(twee.antwoorden), /niet live/); assert.doesNotMatch(JSON.stringify(twee.antwoorden), /gate null/);
    const plan = await goed('/api/member/reisoverzicht', {}, lid); assert.equal(plan.reizen.length, 1, 'een reis, een nummer');
    /* een gemiste aansluiting, van de melding tot het akkoord */
    const later = await goed('/api/lucht/elders/maak', { ...been, nummer: 'OV4', tijd: '18:00', prijs: 30000 }, ops); assert.equal((await goed('/api/lucht/vlucht/vertraag', { id: a, minuten: 130, reden: 'mist' }, ops)).gemeld, true);
    const mis = (await goed('/api/member/vluchten/orders', {}, lid)).orders[0]; assert.deepEqual([mis.status, mis.alternatieven.map(x => x.id)], ['overstap-gemist', [a + '+' + later.vluchtId]]);
    const wens = { id: o.id, soort: 'verplaats', vluchtId: mis.alternatieven[0].id }, p = (await goed('/api/member/vluchten/order/voorstel', wens, lid)).voorstel; assert.deepEqual([p.verschil, p.kwijt, p.toelichting], [0, 0, 'U mist een beschermde overstap; omboeken kost u niets extra.']);
    const ja = { ...wens, versie: p.versie, verschil: p.verschil, bijkomend: p.gevolgen.bijkomend, kenmerk: p.kenmerk, idem: 'x2' }; assert.equal((await post('/api/member/vluchten/order/wijzig', { ...ja, kenmerk: undefined, idem: 'x3' }, lid)).status, 409);
    const na = (await goed('/api/member/vluchten/order/wijzig', ja, lid)).order; assert.deepEqual([na.status, na.totaal, na.versie], ['actief', 54000, 2]); assert.equal((await goed('/api/member/vluchten/order/wijzig', ja, lid)).order.versie, 2, 'nog een tik verandert niets');
    /* zoeken kost rekenwerk: na zestig keer in een minuut is het even genoeg */
    const keer = await Promise.all(Array.from({ length: 60 }, () => post('/api/member/vluchten/zoek', { naar: 'Lissabon', datum: dag(20) }, lid).then(r => r.status))); assert.deepEqual([keer.filter(x => x === 200).length, keer.filter(x => x === 429).length], [59, 1]);
    /* uw reizen zoeken bij pech ook, en hebben samen een eigen pot: hierboven ging er al drie keer iets uit */
    const lees = await Promise.all(Array.from({ length: 60 }, (_, i) => (i % 2 ? post('/api/member/vluchten/orders', {}, lid) : post('/api/member/vluchten/reisinfo', { id: o.reizigers[0].boekingen[0] }, lid)).then(r => r.status))); assert.deepEqual([lees.filter(x => x === 200).length, lees.filter(x => x === 429).length], [57, 3]);
  } finally { await stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); }
});

const zetVlucht = (w, id, m) => Object.assign(w.db.data.luchthaven.vluchten.find(v => v.id === id), m);
const voorstel = (w, key, id, wens) => w.lucht.orderVoorstel(S(key), id, wens);

test('een overstap op de minuut: een uur beschermd, de helft is gemist, een nacht ter plaatse, en wat de verkoper opgaf', () => {
  const t0 = Date.parse('2027-03-10T10:00:00Z'), a = (m = {}) => Object.assign({ naar: 'Parijs', aan: t0, halteNaar: 'CDG' }, m), b = (min, m = {}) => Object.assign({ op: t0 + min * 60000, halteVan: 'CDG' }, m), E = { airline: 'Een' };
  assert.deepEqual([overstap(a(E), b(59, E)).krap, overstap(a(E), b(60, E)).krap], [true, false], 'beschermd: precies een uur kan, een minuut minder niet');
  assert.deepEqual([overstap(a(E), b(29, E)).teKort, overstap(a(E), b(30, E)).teKort], [true, false], 'gemist is minder dan de helft');
  assert.equal(overstap(a({ minOverstap: 200 }), b(150)).krap, true, 'ook het minimum van de vlucht waarmee u aankomt');
  assert.equal(overstap(a({ samen: 'S1' }), b(90)).beschermd, false, 'een afspraak geldt alleen als ze allebei meedoen');
  assert.equal(overstap(a({ halteNaar: 'Schiphol', puntNaar: { lat: 52.309, lng: 4.764 } }), b(130, { halteVan: 'Amsterdam Schiphol', puntVan: { lat: 52.308, lng: 4.766 } })).wissel, null, 'dezelfde plek met een andere naam');
  assert.equal(overstap(a({ aan: t0 + 11 * 3600000 }), b(21 * 60)).nacht, true, 'tien uur wachten, door de nacht');
  assert.equal(overstap(a(), b(8 * 60)).nacht, false, 'acht uur wachten, overdag');
  assert.equal(overstap(a({ zoneNaar: 'Asia/Tokyo' }), b(10 * 60)).nacht, true, 'de nacht telt op de klok ter plaatse');
});

test('andere vluchten: de dichtstbijzijnde en van elke dag een, eerst binnen twee weken, nooit de eigen, een volle of een geschrapte', async () => {
  const w = wereld(), nu = await w.weg('N0', 'Oslo', 12, '10:00', 120), vroeg = await w.weg('N1', 'Oslo', 3, '10:00', 120), ver = await w.weg('N2', 'Oslo', 40, '10:00', 120), vol = await w.weg('N3', 'Oslo', 12, '14:00', 120, { stoelen: 1 });
  const o = w.goed(await w.maak('x', nu, 10000, { aantal: 2 })).order, ids = async () => (await w.order('x')).alternatieven.map(x => x.id);
  assert.deepEqual(await ids(), [vroeg, ver], 'binnen twee weken is er niets: dan verder, en de volle vlucht past niet');
  const rond = {}; for (const d of [8, 9, 10, 11, 13, 14]) rond[d] = await w.weg('R' + d, 'Oslo', d, '10:00', 120);
  assert.deepEqual(await ids(), [8, 9, 10, 11, 13, 14].map(d => rond[d]), 'de vijf die het dichtst bij het oude vertrek liggen, en de dag die dan nog ontbreekt');
  const druk = []; for (const uur of ['11', '12', '13', '15', '16', '17']) druk.push(await w.weg('D' + uur, 'Oslo', 12, uur + ':00', 120));
  assert.deepEqual(await ids(), [8, 9, 10, 11].map(d => rond[d]).concat(druk.slice(0, 5), [13, 14].map(d => rond[d])), 'elk uur een vlucht verdringt de andere dagen niet');
  for (const id of druk) w.goed(await w.lucht.vluchtStatus('t', id, 'geannuleerd'));
  w.goed(await w.lucht.vluchtStatus('t', rond[11], 'geannuleerd')); w.goed(await w.maak('x', rond[13], 10000));
  assert.deepEqual(await w.lucht.mijnOrders('x').then(r => r.orders.find(y => y.id === o.id).alternatieven.map(x => x.id)), [8, 9, 10, 14].map(d => rond[d]), 'niet wat geschrapt is, en niet waar u al op staat');
  const zoek = async (d, key, aantal) => (await w.zoek({ naar: 'Oslo', datum: dag(d), aantal }, key)).heen.routes.map(x => x.id);
  assert.deepEqual([await zoek(13, 'x', 1), await zoek(13, 'z', 1)], [[], [rond[13]]], 'waar u al op staat hoeft u niet nog eens te kiezen');
  assert.deepEqual([await zoek(11, 'z', 1), await zoek(40, 'z', 9)], [[], [ver]]); zetVlucht(w, ver, {}).verkoop.stoelen = 8; assert.deepEqual(await zoek(40, 'z', 9), [], 'een groep van negen past niet op acht stoelen');
});

test('andere vluchten: wat u al heeft verdringt een andere eerste vlucht niet', async () => {
  const w = wereld(), laatst = await w.tussen('L', 'Parijs', 'Oslo', 5, '15:00', 60);
  const f3 = await w.tussen('F3', 'Gent', 'Parijs', 5, '10:00', 60, { prijs: 8000 }), f2 = await w.tussen('F2', 'Gent', 'Parijs', 5, '08:00', 60, { prijs: 7000 }), f1 = await w.tussen('F1', 'Gent', 'Parijs', 5, '10:00', 60, { prijs: 5000 });
  w.goed(await w.maak('x', f1 + '+' + laatst, 15000));
  assert.deepEqual((await w.order('x')).alternatieven.map(x => x.id), [f2 + '+' + laatst, f3 + '+' + laatst]);
});

test('onderweg: alleen iets kiezen als er iets misging, met een overstap die kan, en wat gevlogen is blijft', async () => {
  const w = wereld(), E = { airline: 'Een' };
  const a = await w.weg('O1', 'Parijs', 5, '08:00', 60, E), a2 = await w.weg('O9', 'Parijs', 5, '08:30', 60, E), b = await w.tussen('O2', 'Parijs', 'Oslo', 5, '10:30', 60, E);
  const krap = await w.tussen('O3', 'Parijs', 'Oslo', 5, '12:30', 60, { airline: 'Twee' }), ruim = await w.tussen('O4', 'Parijs', 'Oslo', 5, '13:30', 60, { airline: 'Twee' });
  const o = w.goed(await w.maak('x', a + '+' + b, 20000)).order, kies = id => voorstel(w, 'x', o.id, { soort: 'verplaats', vluchtId: id });
  zetVlucht(w, a, { status: 'vertrokken' });
  assert.deepEqual([(await w.order('x')).status, (await w.order('x')).alternatieven], ['actief', []], 'er ging niets mis');
  assert.match((await kies(a + '+' + ruim)).error, /al vertrokken; de order verandert niet meer/);
  for (const soort of ['annuleer', 'verplaats']) assert.equal((await voorstel(w, 'x', o.id, { soort, vluchtId: a + '+' + ruim })).status, 409, soort);
  zetVlucht(w, a, { status: 'inchecken' }); w.goed(await w.lucht.vluchtVertraag('t', a, 120, 'mist')); zetVlucht(w, a, { status: 'vertrokken' });
  assert.deepEqual((await w.order('x')).alternatieven.map(x => x.id), [a + '+' + ruim], 'anderhalf uur is zelfstandig te kort');
  assert.deepEqual([(await kies(a + '+' + krap)).status, (await kies(a2 + '+' + ruim)).status, (await kies(a + '+' + ruim)).ok], [409, 404, true], 'te krap, een andere gevlogen vlucht, en wat wel kan');
  assert.deepEqual(await voorstel(w, 'x', o.id, { soort: 'annuleer' }), { status: 409, error: 'Deze vlucht is al vertrokken. Kies een andere vlucht voor de rest van uw reis. De rest annuleren kan hier nog niet; vraag dat de vervoerder.' });
});

test('een krappe overstap die gehaald is telt niet meer als gemist', async () => {
  const w = wereld(), E = { airline: 'Een' }, a = await w.weg('P1', 'Lyon', 5, '08:00', 60, E), b = await w.tussen('P2', 'Lyon', 'Parijs', 5, '10:30', 60, E), c = await w.tussen('P3', 'Parijs', 'Oslo', 5, '18:00', 60, E);
  w.goed(await w.maak('x', [a, b, c].join('+'), 30000)); w.goed(await w.lucht.vluchtVertraag('t', a, 75, 'mist'));
  assert.equal((await w.order('x')).status, 'overstap-gemist');
  zetVlucht(w, a, { status: 'vertrokken', datum: dag(-2) }); zetVlucht(w, b, { datum: dag(-2) });
  assert.equal((await w.order('x')).status, 'actief', 'meer dan een etmaal geleden: beide vluchten zijn gevlogen, en de derde haalt u ruim');
});

test('de terugreis en een late heenreis: gemist, gratis naar een andere als dezelfde airline vliegt, en ruim is ruim', async () => {
  const w = wereld(), E = { airline: 'Een' }, heen = await w.weg('Q1', 'Oslo', 5, '08:00', 120, E), terug = await w.thuis('Q2', 'Oslo', 5, '14:00', 120, E), later = await w.thuis('Q3', 'Oslo', 6, '18:00', 120, { airline: 'Een', prijs: 40000 });
  const o = w.goed(await w.maak('x', heen, 20000, { terug })).order; assert.deepEqual([o.status, o.terugStatus], ['actief', 'actief'], 'twee uur na de landing is op tijd');
  w.goed(await w.lucht.vluchtVertraag('t', heen, 100, 'mist'));
  const nu = await w.order('x'); assert.deepEqual([nu.status, nu.terugStatus, nu.terugAlternatieven.map(x => x.id)], ['actief', 'terugreis-gemist', [later]]); assert.deepEqual(w.berichten, [['x', 'U landt te laat voor uw terugreis']]);
  w.goed(await w.lucht.vluchtVertraag('t', heen, 10, 'mist')); assert.equal(w.berichten.length, 1, 'een tweede vertraging is geen tweede bericht');
  assert.equal((await w.lucht.orderLijst()).orders[0].status, 'terugreis-gemist', 'de medewerker ziet dat de terugreis misgaat');
  assert.deepEqual([(await voorstel(w, 'x', o.id, { soort: 'verplaats', richting: 'terug', vluchtId: later })).voorstel.verschil], [0], 'dezelfde airline boekt kosteloos om');
});

test('zonder bekende landing kan de terugreis pas een etmaal later, en ze gaat nooit voor de heenreis', async () => {
  const w = wereld(), v = w.goed(w.lucht.vluchtMaak('t', { nummer: 'U1', bestemming: 'Oslo', datum: dag(5), tijd: '08:00' })).vlucht.id; w.goed(await w.lucht.verkoopZet('t', v, { stoelen: 5, prijs: 10000 }));
  const zelfde = await w.thuis('U2', 'Oslo', 5, '23:00', 60), dagna = await w.thuis('U3', 'Oslo', 6, '23:00', 60), eerder = await w.thuis('U4', 'Oslo', 4, '23:00', 60);
  assert.equal((await w.maak('x', v, 20000, { terug: zelfde })).status, 409, 'we weten niet hoe laat u landt');
  const o = w.goed(await w.maak('x', v, 20000, { terug: dagna })).order;
  assert.match((await voorstel(w, 'x', o.id, { soort: 'verplaats', richting: 'terug', vluchtId: eerder })).error, /niet meer achter elkaar/); assert.deepEqual((await w.order('x')).terugAlternatieven, [], 'wat niet achter elkaar past staat er ook niet bij');
});

test('een terugreis erbij: per dag de voordeligste, en alleen wat past, aansluit en van en naar de goede plaats gaat', async () => {
  const w = wereld(), heen = await w.weg('E0', 'Oslo', 5, '10:00', 180), o = w.goed(await w.maak('x', heen, 10000, { aantal: 2 })).order;
  const goed = await w.thuis('E1', 'Oslo', 8, '18:00', 180, { prijs: 12000 }), duur = await w.thuis('E2', 'Oslo', 8, '21:00', 180, { prijs: 30000 }), klein = await w.thuis('E3', 'Oslo', 9, '18:00', 180, { stoelen: 1 });
  const bergen = await w.thuis('E4', 'Bergen', 8, '19:00', 180), gent = await w.tussen('E5', 'Oslo', 'Gent', 8, '09:00', 60), vroeg = await w.thuis('E6', 'Oslo', 5, '13:30', 60), los = await w.thuis('E7', 'Gent', 8, '11:30', 60), weg = await w.thuis('E8', 'Oslo', 10, '18:00', 180);
  w.goed(await w.lucht.vluchtStatus('t', weg, 'geannuleerd'));
  assert.deepEqual((await w.order('x')).terugOpties.map(x => x.id), [goed], 'per dag de voordeligste, en geen vlucht waar u niet samen op past');
  const erbij = id => voorstel(w, 'x', o.id, { soort: 'terug-erbij', vluchtId: id });
  for (const [wat, id, status] of [['vanaf Bergen', bergen, 404], ['naar Gent', gent, 404], ['voor de aankomst', vroeg, 409], ['zonder plaats voor twee', klein, 409], ['geschrapt', weg, 404], ['een half uur overstap', gent + '+' + los, 404]]) assert.equal((await erbij(id)).status, status, wat);
  assert.equal((await erbij(goed)).voorstel.verschil, 24000, 'voor twee reizigers');
  assert.equal(w.goed(await w.wijzig('x', o.id, { soort: 'terug-erbij', vluchtId: goed })).order.totaal, 44000);
  assert.match((await erbij(duur)).error, /al een terugreis/);
});

test('van twee vluchten kan er een niet: dan gaat de hele wijziging niet door, heen en terug', async () => {
  const w = wereld(), een = { stoelen: 1 }, a = await w.weg('N1', 'Parijs', 5, '08:00', 90), b = await w.tussen('N2', 'Parijs', 'Oslo', 5, '13:00', 60), a2 = await w.weg('N3', 'Parijs', 6, '08:00', 90);
  const goed = await w.tussen('N4', 'Parijs', 'Oslo', 6, '12:00', 60), dicht = await w.tussen('N5', 'Parijs', 'Oslo', 6, '13:00', 60), klein = await w.tussen('N6', 'Parijs', 'Oslo', 6, '14:00', 60, een), eigen = await w.tussen('N7', 'Parijs', 'Oslo', 6, '15:00', 60);
  const t = await w.tussen('N8', 'Oslo', 'Parijs', 9, '08:00', 60), tDicht = await w.thuis('N9', 'Parijs', 9, '14:00', 90), tKlein = await w.thuis('M1', 'Parijs', 9, '15:00', 90, een), tEigen = await w.thuis('M2', 'Parijs', 9, '16:00', 90), tGoed = await w.thuis('M3', 'Parijs', 9, '17:00', 90);
  const o = w.goed(await w.maak('x', a + '+' + b, 20000, { aantal: 2 })).order; w.goed(await w.maak('x', eigen, 10000)); w.goed(await w.maak('x', tEigen, 10000)); for (const id of [dicht, tDicht]) w.goed(await w.lucht.vluchtStatus('t', id, 'geannuleerd'));
  const naar = async wens => { const r = await voorstel(w, 'x', o.id, wens); return r.error ? [r.status, r.error] : r.voorstel.verschil; }, heen = id => naar({ soort: 'verplaats', vluchtId: id }), terug = id => naar({ soort: 'terug-erbij', vluchtId: t + '+' + id });
  assert.deepEqual(await heen(a + '+' + b), [404, 'Die vlucht is niet te kiezen.'], 'de reis die hij al heeft'); assert.deepEqual(await heen(a2 + '+' + dicht), [404, 'Die vlucht is niet te kiezen.']);
  assert.deepEqual(await heen(a2 + '+' + klein), [409, 'Op die vlucht is geen plaats voor iedereen in deze order.']); assert.deepEqual(await heen(a2 + '+' + eigen), [409, 'Er staat al een boeking van u op die vlucht.']); assert.equal(await heen(a2 + '+' + goed), 0);
  assert.deepEqual(await terug(tDicht), [404, 'Die terugreis is niet te kiezen.']); assert.deepEqual(await terug(tKlein), [409, 'Op deze terugreis is geen plaats voor iedereen in deze order.']); assert.deepEqual(await terug(tEigen), [409, 'Er staat al een boeking van u op die vlucht.']);
  assert.equal(await terug(tGoed), 40000); const na = w.goed(await w.wijzig('x', o.id, { soort: 'terug-erbij', vluchtId: t + '+' + tGoed })).order; assert.deepEqual([na.totaal, na.terugTotaal], [80000, 40000]);
  const p = (await voorstel(w, 'x', o.id, { soort: 'terug-weg' })).voorstel; assert.deepEqual([p.verschil, p.nieuwTotaal, p.terug.onbekend], [-40000, 40000, 40000], 'alleen de terugreis, van allebei de reizigers');
});

test('de uitleg bij pech noemt wat er echt gebeurde', async () => {
  const E = { airline: 'Een' }, zegt = async (doe, richting) => { const w = wereld(), a = await w.weg('U1', 'Parijs', 5, '08:00', 90, E), b = await w.tussen('U2', 'Parijs', 'Oslo', 5, '11:00', 60, E), b2 = await w.tussen('U3', 'Parijs', 'Oslo', 5, '15:00', 60, E), t = await w.thuis('U4', 'Oslo', 5, '20:00', 60, E), t2 = await w.thuis('U5', 'Oslo', 6, '20:00', 60, E);
    const o = w.goed(await w.maak('x', a + '+' + b, 30000, { terug: t })).order; w.goed(await doe(w, a, b)); const p = (await voorstel(w, 'x', o.id, richting ? { soort: 'verplaats', richting, vluchtId: t2 } : { soort: 'verplaats', vluchtId: a + '+' + b2 })).voorstel; assert.deepEqual([p.verschil, p.kwijt], [0, 0]); return p.toelichting.split(' Annuleert u')[0]; };
  assert.equal(await zegt((w, a, b) => w.lucht.vluchtStatus('t', b, 'geannuleerd')), 'De vervoerder heeft een deel geschrapt; omboeken kost u niets extra.');
  assert.equal(await zegt((w, a) => w.lucht.vluchtVertraag('t', a, 75, 'mist')), 'U mist een beschermde overstap; omboeken kost u niets extra.');
  assert.equal(await zegt((w, a, b) => w.lucht.vluchtVertraag('t', b, 440, 'mist'), 'terug'), 'U haalt uw terugreis niet door een late landing; omboeken kost u niets extra.');
});

test('wat het personeel van een order ziet: codenaam, allebei de nummers, en wat er mis is op de terugweg', async () => {
  const w = wereld(), a = await w.weg('Q1', 'Oslo', 5, '10:00', 180, { airline: 'Een' }), t = await w.thuis('Q2', 'Oslo', 8, '18:00', 180), bus = await w.tussen('Q3', 'Gent', 'Parijs', 5, '10:00', 60, { wijze: 'bus' });
  w.goed(await w.maak('x', a, 20000, { terug: t, aantal: 2 })); w.goed(await w.maak('y', bus, 10000)); let r = await w.lucht.orderLijst(); assert.equal(r.ok, true); assert.match(r.betaling, /niets afgerekend/);
  assert.deepEqual(r.verkoop.map(v => [v.nummer, v.wijze, v.van, v.naar, v.airline, v.bezet, v.vertraging]).sort(), [['Q1', 'vlucht', 'RTG Airport', 'Oslo', 'Een', 2, 0], ['Q2', 'vlucht', 'Oslo', 'RTG Airport', null, 2, 0], ['Q3', 'bus', 'Gent', 'Parijs', null, 1, 0]]);
  assert.deepEqual(r.orders.map(o => [o.codenaam, o.vlucht, o.status, o.totaal, o.reizigers, o.datum]), [['C y', 'Q3', 'actief', 10000, 1, dag(5)], ['C x', 'Q1 / Q2', 'actief', 40000, 2, dag(5)]]);
  w.goed(await w.lucht.vluchtStatus('t', t, 'geannuleerd')); r = await w.lucht.orderLijst(); assert.equal(r.orders[1].status, 'vlucht-vervallen', 'de heenreis is goed, de terugreis niet');
  w.goed(await w.lucht.vluchtStatus('t', a, 'geannuleerd')); w.goed(await w.lucht.vluchtVertraag('t', bus, 30, 'file')); r = await w.lucht.orderLijst(); assert.deepEqual([r.orders[1].status, r.verkoop.map(v => v.vertraging)], ['vlucht-vervallen', [30]]);
  /* wie van de twee is ingecheckt, en wat er met de order gebeurde: dat staat bij de goede reiziger en de goede dag */
  const g = await w.weg('Q4', 'Rome', 1, '23:50', 60), z = w.goed(await w.maak('z', g, 10000, { aantal: 2 })).order; w.goed(await w.lucht.vluchtStatus('t', g, 'inchecken')); w.goed(await w.lucht.incheck(S('z'), z.reizigers[1].boekingen[0], { koffers: 0 })); const zo = await w.order('z');
  assert.deepEqual([zo.reizigers.map(q => q.status), zo.historie.map(h => [h.vertrek, h.was, h.wordt])], [[z.reizigers[0].status, 'ingecheckt'], [[dag(1), null, 20000]]]); assert.notEqual(z.reizigers[0].status, 'ingecheckt');
  const weg = await w.thuis('Q5', 'Rome', 6, '10:00', 60); const q6 = await w.weg('Q6', 'Rome', 5, '12:00', 60); w.goed(await w.maak('q', q6, 20000, { terug: weg })); w.db.data.luchthaven.vluchten = w.db.data.luchthaven.vluchten.filter(v => v.id !== weg); const q = await w.order('q'); assert.deepEqual([q.status, q.terugStatus, q.terug], ['actief', 'onbekend', null], 'de terugvlucht is niet meer te vinden');
  w.goed(await w.lucht.vluchtStatus('t', q6, 'geannuleerd')); assert.equal((await w.lucht.orderLijst()).orders.find(y => y.codenaam === 'C q').status, 'vlucht-vervallen', 'wat er met de heenreis is gaat voor');
  w.db.data.luchthaven.orders = w.db.data.luchthaven.orders.filter(y => !['z', 'q'].includes(y.key));
  /* een vlucht die niet meer bestaat houdt de lijst niet tegen */
  w.db.data.luchthaven.vluchten = w.db.data.luchthaven.vluchten.filter(v => v.id !== bus); assert.deepEqual((await w.lucht.orderLijst()).orders.map(o => [o.codenaam, o.vlucht, o.datum]), [['C y', null, null], ['C x', 'Q1 / Q2', dag(5)]]);
});

test('wie, wat en wanneer: afmelden en annuleren met een terugreis, en de deuren', async () => {
  const w = wereld(), heen = await w.weg('D1', 'Oslo', 5, '10:00', 180, { terugDeel: 50 }), terug = await w.thuis('D2', 'Oslo', 8, '18:00', 180, { prijs: 20000, terugDeel: 100 }), porto = await w.weg('D3', 'Porto', 5, '12:00', 120);
  const los = w.goed(await w.maak('een', heen, 10000)).order;
  assert.match((await voorstel(w, 'een', los.id, { soort: 'reiziger-weg', nr: 1 })).error, /laatste reiziger/); for (const wens of [{ soort: 'terug-weg' }, { soort: 'verplaats', richting: 'terug', vluchtId: terug }]) assert.match((await voorstel(w, 'een', los.id, wens)).error, /geen terugreis/);
  assert.match((await voorstel(w, 'een', los.id, { soort: 'verplaats', vluchtId: porto })).error, /dezelfde bestemming/);
  const o = w.goed(await w.maak('x', heen, 30000, { aantal: 3, terug })).order; assert.equal((await voorstel(w, 'x', o.id, { soort: 'reiziger-weg', nr: 9 })).status, 404);
  const p = (await voorstel(w, 'x', o.id, { soort: 'reiziger-weg', nr: 2 })).voorstel; assert.deepEqual([p.verschil, p.terug.zeker, p.terug.kwijt], [-30000, 25000, 5000], 'heen en terug van een reiziger, niet van iedereen');
  assert.equal(w.goed(await w.wijzig('x', o.id, { soort: 'reiziger-weg', nr: 2 })).order.totaal, 60000); assert.deepEqual([w.bezet(heen), w.bezet(terug)], [3, 2]);
  assert.equal((await w.lucht.orderLijst()).orders.find(y => y.id === o.id).reizigers, 2, 'wie is afgemeld telt niet meer mee');
  w.goed(await w.wijzig('x', o.id, { soort: 'annuleer' })); assert.deepEqual([w.bezet(heen), w.bezet(terug)], [1, 0], 'ook de plaatsen op de terugreis komen vrij');
  for (const wens of [{ soort: 'annuleer' }, { soort: 'terug-erbij', vluchtId: terug }, { soort: 'reiziger-weg', nr: 1 }]) assert.match((await voorstel(w, 'x', o.id, wens)).error, /geannuleerd en verandert niet meer/);
});

test('wie is ingecheckt of al weg is, wijzigt niet zelf', async () => {
  const w = wereld(), kom = await w.thuis('I1', 'Oslo', 3, '18:00', 180), ga = await w.weg('I2', 'Oslo', 5, '10:00', 180), o = w.goed(await w.maak('x', kom, 20000, { terug: ga, aantal: 2 })).order;
  const deur = async re => { for (const wens of [{ soort: 'terug-weg' }, { soort: 'reiziger-weg', nr: 1 }, { soort: 'annuleer' }]) assert.match((await voorstel(w, 'x', o.id, wens)).error || 'ging door', re, wens.soort); };
  w.goed(await w.lucht.vluchtStatus('t', ga, 'inchecken')); w.goed(await w.lucht.incheck(S('x'), o.reizigers[0].boekingen[1], { koffers: 0 })); await deur(/ingecheckt.*balie/);
  zetVlucht(w, ga, { status: 'vertrokken' }); assert.match((await voorstel(w, 'x', o.id, { soort: 'terug-weg' })).error || 'ging door', /al vertrokken/);
  zetVlucht(w, kom, { datum: dag(-1) }); for (const wens of [{ soort: 'reiziger-weg', nr: 1 }, { soort: 'annuleer' }]) assert.match((await voorstel(w, 'x', o.id, wens)).error || 'ging door', /al vertrokken/, wens.soort);
});

test('het geld na een geschrapte vlucht: wat gedekt is kost niets, wat verloren is blijft verloren', async () => {
  const E = { airline: 'Een' }, T = { airline: 'Twee' }, duur = { prijs: 30000 };
  const reis = async (m2, uit) => { const w = wereld(), a = await w.weg('G1', 'Parijs', 5, '08:00', 60, E), b = await w.tussen('G2', 'Parijs', 'Oslo', 5, '13:00', 60, m2), c = await w.weg('G3', 'Parijs', 6, '08:00', 60, { ...E, ...duur }), d = await w.tussen('G4', 'Parijs', 'Oslo', 6, '13:00', 60, { ...m2, ...duur }), recht = await w.weg('G5', 'Oslo', 6, '09:00', 120, duur);
    const o = w.goed(await w.maak('x', a + '+' + b, 20000)).order; w.goed(await w.lucht.vluchtStatus('t', uit === 'a' ? a : b, 'geannuleerd')); return { w, o, langs: c + '+' + d, recht }; };
  const som = async (r, naar) => { const p = (await voorstel(r.w, 'x', r.o.id, { soort: 'verplaats', vluchtId: r[naar] })).voorstel; return [p.verschil, p.kwijt]; };
  const samen = await reis(E, 'a'); assert.deepEqual(await som(samen, 'langs'), [0, 0], 'dezelfde airline: ook de aansluiting gaat gratis mee');
  const apart = await reis(T, 'a'); assert.deepEqual(await som(apart, 'langs'), [30000, 10000], 'zelfstandig: het geschrapte stuk is gratis, de verloren aansluiting koopt u opnieuw');
  assert.deepEqual(await som(apart, 'recht'), [20000, 10000], 'komt de nieuwe route niet langs Parijs, dan telt de geschrapte vlucht als tegoed');
  const na = await reis(T, 'b'); assert.deepEqual(await som(na, 'recht'), [0, 0], 'na een storing staat er geen teruggave die niemand toezegde');
  /* wat verloren is, komt bij een volgende wijziging of bij annuleren niet terug */
  const { w, o } = apart, weer = await w.weg('G6', 'Oslo', 7, '09:00', 120); assert.equal(w.goed(await w.wijzig('x', o.id, { soort: 'verplaats', vluchtId: apart.recht })).order.totaal, 40000);
  assert.equal((await voorstel(w, 'x', o.id, { soort: 'annuleer' })).voorstel.terug.kwijt, 10000); w.goed(await w.lucht.vluchtStatus('t', apart.recht, 'geannuleerd'));
  assert.equal(w.goed(await w.wijzig('x', o.id, { soort: 'verplaats', vluchtId: weer })).order.totaal, 40000);
});

test('de voorwaarde bij annuleren: na een gewone ruil de strengste, na een schrapping die van uw kaartje, en gemist houdt zijn voorwaarde tot het vertrek', async () => {
  const w = wereld(), nul = await w.weg('V0', 'Oslo', 5, '10:00', 120, { terugDeel: 0 }), alles = await w.weg('V1', 'Oslo', 6, '10:00', 120, { terugDeel: 100 }), nog = await w.weg('V2', 'Oslo', 7, '10:00', 120, { terugDeel: 0 });
  const terug = async (key, id) => { const t = (await voorstel(w, key, id, { soort: 'annuleer' })).voorstel.terug; return [t.zeker, t.onbekend, t.kwijt]; };
  const o = w.goed(await w.maak('x', nul, 10000)).order; w.goed(await w.wijzig('x', o.id, { soort: 'verplaats', vluchtId: alles })); assert.deepEqual(await terug('x', o.id), [0, 0, 10000], 'een kaartje zonder teruggave wordt door ruilen geen geld');
  const p = w.goed(await w.maak('y', alles, 10000)).order, q = w.goed(await w.maak('q', nul, 10000)).order;
  w.goed(await w.lucht.vluchtStatus('t', nul, 'geannuleerd')); assert.deepEqual(await terug('q', q.id), [10000, 0, 0], 'de airline schrapte: alles terug, wat het kaartje ook zegt');
  w.goed(await w.lucht.vluchtStatus('t', alles, 'geannuleerd')); w.goed(await w.wijzig('y', p.id, { soort: 'verplaats', vluchtId: nog })); assert.deepEqual(await terug('y', p.id), [10000, 0, 0], 'gratis omgeboekt: uw eigen voorwaarde blijft');
  const E = { airline: 'Een', terugDeel: 100 }, a = await w.weg('V3', 'Parijs', 5, '08:00', 90, E), b = await w.tussen('V4', 'Parijs', 'Rome', 5, '10:45', 120, E), m = w.goed(await w.maak('m', a + '+' + b, 20000)).order;
  w.goed(await w.lucht.vluchtVertraag('t', a, 60, 'mist')); assert.deepEqual(await terug('m', m.id), [20000, 0, 0], 'een gemiste overstap: beide kaartjes zijn nog niet weg');
});

test('omboeken naar meer vluchten: geen cent kwijt', async () => {
  const w = wereld(), recht = await w.weg('C0', 'Oslo', 5, '10:00', 120), rij = [await w.weg('C1', 'Lyon', 6, '08:00', 60), await w.tussen('C2', 'Lyon', 'Parijs', 6, '11:00', 60), await w.tussen('C3', 'Parijs', 'Oslo', 6, '14:00', 60)];
  const o = w.goed(await w.maak('x', recht, 10000)).order; w.goed(await w.lucht.vluchtStatus('t', recht, 'geannuleerd'));
  assert.equal(w.goed(await w.wijzig('x', o.id, { soort: 'verplaats', vluchtId: rij.join('+') })).order.totaal, 10000);
});

test('een akkoord hoort bij de order die het lid zag, ook als de prijs toevallig gelijk is', async () => {
  const w = wereld(), a = await w.weg('A1', 'Oslo', 5, '10:00', 120), b = await w.weg('A2', 'Oslo', 6, '10:00', 120), c = await w.weg('A3', 'Oslo', 7, '10:00', 120), o = w.goed(await w.maak('x', a, 10000)).order;
  const p = (await voorstel(w, 'x', o.id, { soort: 'verplaats', vluchtId: b })).voorstel; w.goed(await w.wijzig('x', o.id, { soort: 'verplaats', vluchtId: c }));
  assert.equal((await w.lucht.orderWijzig(S('x'), o.id, { soort: 'verplaats', vluchtId: b, versie: p.versie, verschil: p.verschil, kenmerk: p.kenmerk, bijkomend: 0, idem: idem() })).status, 409);
  assert.deepEqual([w.bezet(b), w.bezet(c)], [0, 1]); assert.equal((await w.lucht.mijnVeilig('x')).boekingen.length, 1, 'vervangen boekingen staan niet meer bij Mijn reizen');
  /* Alleen de versie is oud: op een ander scherm kwam er een terugreis bij, en verder bleef alles gelijk. */
  const E = { airline: 'Een' }, h = await w.weg('A4', 'Oslo', 5, '14:00', 120, E), h2 = await w.weg('A5', 'Oslo', 6, '14:00', 120, E), t = await w.thuis('A6', 'Oslo', 9, '18:00', 120, E), q = w.goed(await w.maak('y', h, 10000)).order, wens = { soort: 'verplaats', vluchtId: h2 };
  const toen = (await voorstel(w, 'y', q.id, wens)).voorstel; w.goed(await w.wijzig('y', q.id, { soort: 'terug-erbij', vluchtId: t })); const nu = (await voorstel(w, 'y', q.id, wens)).voorstel; assert.deepEqual([nu.kenmerk, nu.verschil, nu.versie], [toen.kenmerk, toen.verschil, 2]);
  assert.equal((await w.lucht.orderWijzig(S('y'), q.id, Object.assign({ versie: 1, verschil: toen.verschil, kenmerk: toen.kenmerk, bijkomend: 0, idem: idem() }, wens))).status, 409); assert.deepEqual([w.bezet(h), w.bezet(h2)], [1, 0]);
});

test('reisinformatie per stuk: de overstap erna en ervoor, en bij een geschrapte terugreis andere terugvluchten', async () => {
  const w = wereld(), a = await w.weg('Y1', 'Parijs', 5, '08:00', 60), b = await w.tussen('Y2', 'Parijs', 'Oslo', 5, '11:30', 60); await w.weg('Y5', 'Oslo', 5, '09:00', 180);
  const terug = await w.thuis('Y3', 'Oslo', 8, '18:00', 60); await w.thuis('Y4', 'Oslo', 9, '18:00', 60);
  const [een, twee, drie] = w.goed(await w.maak('x', a + '+' + b, 30000, { terug })).order.reizigers[0].boekingen;
  const info = async id => Object.fromEntries((await w.lucht.reisinfo('x', id, (await w.lucht.mijnOrders('x')).orders)).antwoorden.map(x => [x.id, x.antwoord]));
  assert.match((await info(een))['op-tijd'], /In Parijs heeft u 150 minuten/); assert.match((await info(twee))['op-tijd'], /hiervoor 150 minuten in Parijs/);
  w.goed(await w.lucht.vluchtStatus('t', terug, 'geannuleerd')); assert.match((await info(drie)).hulp, /omboeken naar Y4 op/, 'een andere terugvlucht, geen andere heenvlucht');
});

test('wie is ingecheckt en door een schrapping toch annuleert, houdt geen werkende instapkaart over', async () => {
  const w = wereld(), a = await w.weg('X1', 'Parijs', 5, '08:00', 60), b = await w.tussen('X2', 'Parijs', 'Oslo', 5, '11:00', 60), o = w.goed(await w.maak('x', a + '+' + b, 20000)).order, een = o.reizigers[0].boekingen[0];
  w.goed(await w.lucht.vluchtStatus('t', a, 'inchecken')); w.goed(await w.lucht.incheck(S('x'), een, {})); w.goed(await w.lucht.vluchtStatus('t', b, 'geannuleerd'));
  const pas = async () => (await w.lucht.mijnVeilig('x')).boekingen.find(x => x.id === een), kaart = () => w.db.data.luchthaven.boekingen.find(x => x.id === een).toegang; assert.equal((await pas()).pass.stand, 'actief');
  w.goed(await w.wijzig('x', o.id, { soort: 'annuleer' })); assert.equal(await pas(), undefined, 'de vlucht staat niet meer tussen de eigen vluchten'); assert.ok(kaart().ingetrokken_at || kaart().stand === 'ingetrokken', JSON.stringify(kaart()));
});

test('waarom een andere vlucht niet kan staat er eerlijk bij: geschrapt, al geboekt of vol', async () => {
  const w = wereld(), a = await w.weg('W1', 'Oslo', 5, '08:00', 60), weg = await w.weg('W2', 'Oslo', 6, '08:00', 60), al = await w.weg('W3', 'Oslo', 7, '08:00', 60), vol = await w.weg('W4', 'Oslo', 8, '08:00', 60, { stoelen: 1 });
  const o = w.goed(await w.maak('x', a, 10000)).order; w.goed(await w.maak('x', al, 10000)); w.goed(await w.maak('y', vol, 10000)); w.goed(await w.lucht.vluchtStatus('t', weg, 'geannuleerd'));
  const fout = async id => (await voorstel(w, 'x', o.id, { soort: 'verplaats', vluchtId: id })).error;
  assert.match(await fout(weg), /niet te kiezen/); assert.match(await fout(al), /al een boeking van u/); assert.match(await fout(vol), /geen plaats voor iedereen/);
});

test('een nachtvlucht: de order zegt op welke dag u landt, op de klok ter plaatse', async () => {
  const w = wereld(), a = await w.weg('N1', 'Oslo', 5, '22:30', 180), o = w.goed(await w.maak('x', a, 10000)).order;
  assert.deepEqual([o.vlucht.datum, o.vlucht.landt], [dag(5), dag(6)]);
});
