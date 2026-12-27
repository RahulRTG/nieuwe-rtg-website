/* DE REIS VERSCHUIFT NOG EENS, met alles eromheen erbij: de echte vluchtorder, het
   echte reisoverzicht, de echte reispolis en de echte aanvragen van kamer en tafel.
   test/reis-gevolgen.test.js bewijst een wijziging; hier staat wat er daarna blijft
   kloppen:
   - loopt er al een aanvraag voor een kamer, dan lezen het lid en de verzekeraar na
     de tweede wijziging dezelfde kosten;
   - heeft het lid de extra nachten al geboekt, dan vraagt RTG er niets bij en gaat
     er nul euro naar de verzekeraar;
   - wie midden in de nacht landt, heeft een kamer vanaf de avond ervoor: die hoort
     bij de reis, ook als de vlucht daarna naar overdag gaat;
   - stelde de zaak een andere tijd voor, dan loopt die aanvraag nog: RTG trekt hem in
     als de eerste tafel weer past, en een laat ja boekt dan geen tweede;
   - koos het lid een rechtstreekse vlucht, dan blijft de kamer bij de oude overstap in
     beeld, en vraagt RTG er bij een volgende wijziging geen nieuwe voor aan; hetzelfde
     geldt als het lid zijn terugreis annuleert;
   - zegt een huis nee op een aanvraag die al is ingehaald, dan komt er geen kamer bij.
   Draai los: node --test test/reis-tweede-wijziging.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');
const { maakLuchthaven } = require('../server/kern/luchthaven');
const V = require('../server/kern/luchthaven/verbinding');
const { maakReiswereld } = require('../server/kern/reiswereld');
const { maakReispolis } = require('../server/kern/reispolis');
const melding = require('./lib/meldingstub');
const { maakReisoverzicht } = require('../server/kern/reisoverzicht');

const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10), nr = d => Math.round((Date.parse(d) - Date.parse(dag(0))) / 86400000);
const S = { key: 'lid', tier: 'rtg' }, stil = () => {}, plek = (label, meer) => Object.assign({ label, lat: 40, lng: 1 }, meer);
let teller = 0;

function wereld() {
  const huis = (code, price, city) => ({ code, name: 'Huis ' + code, type: 'hotel', city, rooms: [{ id: 'r', name: 'Kamer', price, available: true }, { id: 's', name: 'Suite', price: price + 60, available: true }] });
  const zaken = [huis('A', 100, 'Porto'), huis('THUIS', 80, 'Ibiza'), huis('L', 90, 'Lyon'), { code: 'V', name: 'Verzekeraar V', type: 'verzekeraar' }], vind = c => zaken.find(z => z.code === c);
  const db = { data: { suppliers: zaken, verblijven: [], reserveringen: [] } }, kern = { db, findSupplier: vind };
  let rij = Promise.resolve();
  const bewerkCollectie = (naam, fn) => (rij = rij.catch(() => {}).then(async () => { await null; const k = structuredClone(db.data[naam] || {}), uit = fn(k); db.data[naam] = k; return uit; }));
  Object.assign(kern, require('../server/kern/verblijf')({ db, save: stil, crypto, schoon: (x, n) => String(x || '').slice(0, n), findSupplier: vind, notify: stil, notifySupplier: stil, sseToSupplier: stil, sseToCustomer: stil }));
  Object.assign(kern, { agenda: { lijst: () => [] }, notify: melding(), reisbureau: { mijn: () => [] }, invoer: { mijnRegels: () => [] }, transactiesLid: { boekingenVanKlant: () => [] }, ervaringLid: { agendaVoor: () => ({ dagen: [] }), mijnReserveringen: () => [] },
    mobiliteitReis: { heelGevolg: () => ({ regels: [], bijkomend: 0 }), heelVolg: async () => ({ verzet: 0, mislukt: [] }), heelMijn: async () => ({ reizen: [] }) } });
  kern.lucht = maakLuchthaven({ db, save: stil, bewerkCollectie, crypto, visumtaakVan: () => null, kern: () => kern }).lucht;
  Object.assign(kern, maakReiswereld({ kern }));
  Object.assign(kern, maakReisoverzicht({ kern }));
  Object.assign(kern, maakReispolis({ kern, db, save: stil, bewerkCollectie, crypto, schoon: (v, m) => String(v == null ? '' : v).trim().slice(0, m), keyVanCodenaam: async c => (c === 'Zwaluw' ? { key: 'lid' } : null), notify: melding(), notifySupplier: melding() }));
  const goed = r => { assert.ok(r && r.ok, JSON.stringify(r)); return r; }, lucht = kern.lucht, P = kern.reispolis;
  const vlucht = async (m, verkoop) => { const v = goed(lucht.vluchtMaak('t', Object.assign({ nummer: 'X' + (++teller) }, m))).vlucht; goed(await lucht.verkoopZet('t', v.id, Object.assign({ stoelen: 50, prijs: 10000 }, verkoop))); return v.id; };
  const weg = (d, tijd = '10:00') => vlucht({ bestemming: 'Porto', datum: dag(d), tijd }, { aankomst: plek('Porto', { minuten: 120 }) }), thuis = d => vlucht({ soort: 'aankomst', bestemming: 'RTG Airport', datum: dag(d), tijd: '18:00' }, { vertrek: plek('Porto', { plaats: 'Porto', minuten: 120 }) });
  /* via Lyon, met een nacht ertussen */
  const via = async (d, tijd = '10:00') => { const een = await vlucht({ bestemming: 'Lyon', datum: dag(d), tijd }, { aankomst: plek('Lyon', { minuten: 120 }) }); return een + '+' + goed(await lucht.eldersMaak('t', { nummer: 'X' + (++teller), bestemming: 'Porto', datum: dag(d + 1), tijd: '10:00', stoelen: 50, prijs: 10000, vertrek: plek('Lyon', { plaats: 'Lyon' }), aankomst: plek('Porto', { minuten: 120 }) })).vluchtId; };
  const kenmerk = id => (id ? V.kenmerk(V.verbinding(db.data.luchthaven, id)) : undefined);
  const boek = async (id, terug) => goed(await lucht.orderMaak(S, 'Zwaluw', { id, terug, aantal: 1, prijs: 10000 * (id + (terug ? '+' + terug : '')).split('+').length, kenmerk: kenmerk(id), terugKenmerk: kenmerk(terug), idem: 'b' + (++teller) })).order.id;
  const slaap = (code, a, b, roomId = 'r', wie = S) => { const v = goed(kern.verblijfBoek(wie, 'Zwaluw', { supplierCode: code, roomId, aankomst: dag(a), vertrek: dag(b) })).verblijf; goed(kern.verblijfBeslis(vind(code), v.id, 'bevestig')); return v.id; };
  const kijk = async (id, w) => goed(await lucht.orderVoorstel(S, id, Object.assign({ soort: 'verplaats' }, w))).voorstel;
  const doe = async (id, w, kies = r => r.vervang) => { const p = await kijk(id, w); return goed(await lucht.orderWijzig(S, id, Object.assign({ soort: 'verplaats', versie: p.versie, verschil: p.verschil, kenmerk: p.kenmerk, bijkomend: p.gevolgen.bijkomend, idem: 'w' + (++teller), vervang: p.gevolgen.regels.filter(kies).map(r => r.vervang) }, w))); };
  const staat = () => db.data.verblijven.filter(v => v.customerKey === 'lid' && ['aangevraagd', 'bevestigd'].includes(v.status)).map(v => v.roomId + ' ' + nr(v.aankomst) + '-' + nr(v.vertrek) + ' ' + v.status).sort();
  const ja = () => { for (const v of db.data.verblijven.filter(x => x.status === 'aangevraagd')) goed(kern.verblijfBeslis(vind(v.supplierCode), v.id, 'bevestig')); };
  const polis = async () => { const p = goed(await P.nodigUit('V', { codenaam: 'Zwaluw', van: dag(0), tot: dag(60) })).polis; goed(await P.koppel('lid', { id: p.id, ja: true })); };
  const vraag = async orderId => { const k = goed(await P.vraag(S, { orderId })); return goed(await P.vraag(S, { orderId, akkoord: true, versie: k.versie, controle: k.controle })).vraag; };
  const overzicht = async () => { const r = await kern.reisoverzicht(S); assert.deepEqual(r.stil, []); return r.reizen[0]; };
  const kamers = async (id, w) => (await kijk(id, w)).gevolgen.regels.filter(r => r.soort === 'verblijf').map(r => [r.titel, nr(r.van) + '-' + nr(r.tot), r.uitkomst, r.vervang ? r.vervang.titel + ' ' + nr(r.vervang.van) + '-' + nr(r.vervang.tot) : r.uitleg]);
  return { kern, P, goed, weg, via, thuis, boek, db, vind, slaap, kijk, doe, staat, ja, polis, vraag, overzicht, kamers };
}

test('de kamer schuift een tweede keer op: het lid en de verzekeraar lezen dezelfde kosten', async () => {
  for (const keten of [false, true]) {
    const w = wereld(), a = await w.weg(10), b = await w.weg(11), c = await w.weg(13), id = await w.boek(a); w.slaap('A', 10, 13);
    if (keten) await w.doe(id, { vluchtId: b });                                       // de eerste aanvraag loopt nog
    w.slaap('A', 14, 15, 'r', { key: 'ander', tier: 'rtg' });                          // een ander heeft de gewone kamer: alleen de duurdere suite past
    await w.polis(); const v = await w.vraag(id); w.goed(await w.P.antwoord('V', { id: v.id, dekt: { vlucht: true, rit: true, verblijf: true }, max: 100000, toelichting: 'Alles is gedekt.' }));
    assert.equal(v.opties.find(o => o.id === c).kosten.verblijf, 18000); await w.doe(id, { vluchtId: c }); assert.deepEqual(w.staat(), ['r 10-13 bevestigd', 's 13-16 aangevraagd']);
    const na = (await w.P.mijn('lid')).vragen.find(x => x.id === v.id), o = na.opties.find(x => x.id === c); assert.deepEqual([na.stand, o.kosten.verblijf, o.vergoed, o.zelf], ['gekozen', 18000, 18000, 0], keten ? 'er liep al een aanvraag' : 'de eerste keer');
    assert.equal((await w.P.overzicht('V')).kpi.toegezegd, 18000);
  }
});

test('een latere terugreis: wat u al boekte telt mee, en RTG vraagt alleen wat er nog mist', async () => {
  const KLOPT = 'Geen gevolg.', geval = async (kamers, naar = 14) => { const w = wereld(), a = await w.weg(10), t = await w.thuis(12), t2 = await w.thuis(naar), id = await w.boek(a, t); for (const k of kamers) w.slaap(...k); return [w, id, await w.kamers(id, { vluchtId: t2, richting: 'terug' })]; };
  const [w, id, al] = await geval([['A', 10, 12], ['A', 12, 14, 's']]); assert.deepEqual(al, [['Kamer', '10-12', 'klopt', KLOPT], ['Suite', '12-14', 'klopt', KLOPT]]);
  await w.polis(); assert.deepEqual((await w.vraag(id)).opties.filter(o => o.richting === 'terug').map(o => [o.totaal, o.zelfRegelen]), [[0, 0]], 'en dus ook niets voor de verzekeraar');
  assert.deepEqual((await geval([['A', 10, 12], ['A', 12, 16, 's']]))[2].map(r => r[2]), ['klopt', 'klopt'], 'langer dan nodig'); assert.deepEqual((await geval([['A', 10, 12], ['A', 12, 14, 's']], 13))[2].map(r => r[2]), ['klopt', 'klopt'], 'een dag eerder terug dan de kamer duurt was al zo');
  assert.deepEqual((await geval([['A', 10, 12], ['A', 12, 13, 's']]))[2], [['Suite', '12-13', 'keuze', 'Huis A, Suite 12-14'], ['Kamer', '10-12', 'klopt', KLOPT]], 'een nacht te kort: alleen de laatste kamer wordt langer');
  assert.deepEqual((await geval([['A', 10, 14], ['A', 14, 16, 's']]))[2].map(r => r[2]), ['klopt', 'klopt'], 'een kamer vanaf de nieuwe terugreisdag hoort bij een volgende reis');
  /* een kamer thuis lost de nachten op de bestemming niet op */
  assert.deepEqual((await geval([['A', 10, 12], ['THUIS', 12, 14]]))[2].map(r => r.slice(0, 3).concat(/nog niet terug: u landt 2 nachten later/.test(r[3]) || r[3])).sort((x, y) => (x[2] < y[2] ? -1 : 1)), [['Kamer', '10-12', 'keuze', 'Huis A, Kamer 10-14'], ['Kamer', '12-14', 'zelf', true]]);
});

test('landen midden in de nacht: de kamer van de avond ervoor hoort bij de reis, ook als de vlucht daarna overdag gaat', async () => {
  const w = wereld(), nachts = await w.weg(11, '01:00'), later = await w.weg(13), id = await w.boek(nachts); w.slaap('A', 10, 14);
  const kamers = async () => { const r = await w.overzicht(); return [r.bedrag, r.diensten.filter(d => d.soort === 'verblijf').map(d => [nr(d.datum), d.signaal])]; };
  assert.deepEqual(await kamers(), [50000, [[10, 'vast']]]); await w.polis(); assert.deepEqual((v => [v.waarde, v.waardeMist])(await w.vraag(id)), [50000, []], 'de verzekeraar ziet de hele waarde');
  await w.doe(id, { vluchtId: later }, () => false); assert.deepEqual(await kamers(), [50000, [[10, 'vast']]], 'de kamer loopt door tot na de landing');
  /* en andersom: eerst overdag, dan een vlucht die om drie uur 's nachts landt; de aanvraag begint dan een nacht eerder */
  const x = wereld(), a = await x.weg(12), b = await x.weg(11, '01:00'), o = await x.boek(a); x.slaap('A', 12, 14); await x.doe(o, { vluchtId: b }); x.ja(); assert.deepEqual(x.staat(), ['r 10-12 bevestigd']); assert.deepEqual((r => [r.bedrag, r.tel.letOp])(await x.overzicht()), [30000, 0]);
});

test('eerder naar huis: een kamer van daarna blijft in het overzicht staan, met wat er niet past', async () => {
  const w = wereld(), a = await w.weg(2), t = await w.thuis(28), t2 = await w.thuis(20), id = await w.boek(a, t); w.slaap('A', 2, 20); w.slaap('A', 22, 28, 's');
  const zie = async () => (await w.overzicht()).diensten.filter(x => x.soort === 'verblijf').map(x => [x.titel, nr(x.datum), x.signaal]); assert.deepEqual(await zie(), [['Kamer', 2, 'vast'], ['Suite', 22, 'vast']]);
  await w.doe(id, { vluchtId: t2, richting: 'terug' }, () => false); assert.deepEqual(await zie(), [['Kamer', 2, 'vast'], ['Suite', 22, 'let-op']]);
});

test('van een route met een nacht ertussen naar rechtstreeks: de kamer daar blijft in beeld, en RTG vraagt er niets meer voor aan', async () => {
  const w = wereld(), via = await w.via(10), recht = await w.weg(11), later = await w.weg(13), via2 = await w.via(10, '14:00'), via3 = await w.via(12), id = await w.boek(via); w.slaap('L', 10, 11); w.slaap('A', 11, 14);
  const zie = async () => (await w.overzicht()).diensten.filter(d => ['verblijf', 'overstap'].includes(d.soort)).map(d => [d.titel, nr(d.datum), d.signaal, d.uitleg]), LANGS = 'Uw reis gaat hier niet meer langs.', IN_LYON = 'Uw nieuwe reis heeft deze nacht bij de overstap niet meer. Annuleer de kamer.';
  assert.deepEqual(await zie(), [['Kamer', 10, 'vast', null], ['Kamer', 11, 'vast', null]]); assert.deepEqual(await w.kamers(id, { vluchtId: recht }), [['Kamer', '10-11', 'zelf', IN_LYON], ['Kamer', '11-14', 'klopt', 'Geen gevolg.']]);
  await w.doe(id, { vluchtId: recht }); assert.deepEqual(await zie(), [['Kamer', 10, 'let-op', LANGS], ['Kamer', 11, 'vast', null]], 'annuleert het lid hem niet, dan leest het dat hier nog');
  /* en nog een keer opschuiven: voor Lyon vraagt RTG niets aan */
  assert.deepEqual(await w.kamers(id, { vluchtId: later }), [['Kamer', '10-11', 'zelf', IN_LYON], ['Kamer', '11-14', 'gaat-mee', 'Huis A, Kamer 13-16']]);
  /* toch weer over Lyon: dezelfde nacht past weer, een andere regelt het lid zelf */
  assert.deepEqual((await w.kamers(id, { vluchtId: via2 }))[0].slice(0, 3), ['Kamer', '10-11', 'klopt']); assert.deepEqual((await w.kamers(id, { vluchtId: via3 })).find(r => r[1] === '10-11').slice(2), ['zelf', 'Uw nacht bij de overstap valt nu op een andere dag.']);
  await w.doe(id, { vluchtId: via2 }); assert.deepEqual((await zie())[0], ['Kamer', 10, 'vast', null]); assert.deepEqual(w.staat(), ['r 10-11 bevestigd', 'r 11-14 bevestigd']);
  /* de kamer hoort weer bij de reis, dus nu schuift hij wel mee */
  assert.deepEqual((await w.kamers(id, { vluchtId: via3 })).find(r => r[1] === '10-11').slice(2), ['gaat-mee', 'Huis L, Kamer 12-13']);
});

test('de terugreis met een nacht ertussen geannuleerd: de kamer daar blijft in beeld', async () => {
  const w = wereld(), heen = await w.weg(10), een = w.goed(await w.kern.lucht.eldersMaak('t', { nummer: 'E1', bestemming: 'Lyon', datum: dag(14), tijd: '18:00', stoelen: 50, prijs: 10000, vertrek: plek('Porto', { plaats: 'Porto' }), aankomst: plek('Lyon', { minuten: 120 }) })).vluchtId;
  const twee = w.goed(w.kern.lucht.vluchtMaak('t', { nummer: 'T1', soort: 'aankomst', bestemming: 'RTG Airport', datum: dag(15), tijd: '12:00' })).vlucht.id; w.goed(await w.kern.lucht.verkoopZet('t', twee, { stoelen: 50, prijs: 10000, vertrek: plek('Lyon', { plaats: 'Lyon', minuten: 120 }) }));
  const id = await w.boek(heen, een + '+' + twee); w.slaap('A', 10, 14); w.slaap('L', 14, 15);
  const zie = async () => (await w.overzicht()).diensten.filter(d => ['verblijf', 'overstap'].includes(d.soort)).map(d => [d.titel, nr(d.datum), d.signaal, d.uitleg]); assert.deepEqual(await zie(), [['Kamer', 10, 'vast', null], ['Kamer', 14, 'vast', null]]);
  await w.doe(id, { soort: 'terug-weg' }, () => false); assert.deepEqual(await zie(), [['Kamer', 10, 'vast', null], ['Kamer', 14, 'let-op', 'Uw reis gaat hier niet meer langs.']], 'annuleert het lid hem niet, dan leest het dat hier nog');
});

test('een huis zegt nee op een aanvraag die al is ingehaald: er komt geen kamer naast de nieuwe', async () => {
  const w = wereld(), a = await w.weg(10), b = await w.weg(11), c = await w.weg(12), id = await w.boek(a), nee = v => w.goed(w.kern.verblijfBeslis(w.vind(v.supplierCode), v.id, 'weiger')), vraagt = van => w.db.data.verblijven.find(v => v.status === 'aangevraagd' && nr(v.aankomst) === van);
  w.db.data.suppliers.push({ code: 'B', name: 'Huis B', type: 'hotel', city: 'Porto', rooms: [{ id: 'r', name: 'Kamer', price: 100, available: true }] });   // daar kan RTG terecht na een nee
  w.goed(w.kern.verblijfBoek(S, 'Zwaluw', { supplierCode: 'A', roomId: 'r', aankomst: dag(10), vertrek: dag(13) })); await w.doe(id, { vluchtId: b }); assert.deepEqual(w.staat(), ['r 10-13 aangevraagd', 'r 11-14 aangevraagd']);
  nee(vraagt(10)); await w.doe(id, { vluchtId: c }); assert.deepEqual(w.staat(), ['r 11-14 aangevraagd', 'r 12-15 aangevraagd']);
  nee(vraagt(11)); assert.deepEqual(w.staat(), ['r 12-15 aangevraagd']);
  nee(vraagt(12)); assert.deepEqual([w.staat(), vraagt(12).supplierCode], [['r 12-15 aangevraagd'], 'B'], 'zegt ook dat huis nee, dan zoekt RTG door'); w.ja(); assert.deepEqual(w.staat(), ['r 12-15 bevestigd']);
});

test('over HTTP: de zaak stelde een andere tijd voor, en dan verschuift de reis nog eens', async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-tweede-')), srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, OFFICE_CODE: 'KANTOOR-TWEEDE-1' } });
  try {
    const post = (pad, body, token) => fetch(srv.base + pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
    const goed = async (...a) => { const r = await post(...a); assert.equal(r.status, 200, a[0] + ': ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
    const inlog = async code => { const m = (await goed('/api/supplier/roster', { code })).staff.find(x => x.role === 'manager'); return (await goed('/api/supplier/login', { code, staffId: m.id, pin: '1234' })).token; };
    const u = String(Date.now() % 1e8).padStart(8, '0'), mail = 'tw' + u + '@x.nl', lid = (await goed('/api/auth/register', { name: 'Reiziger', email: mail, phone: '06' + u, password: 'geheim123', geboortedatum: '1990-05-05', geslacht: 'v', pasApp: 'rtg' })).token;
    maakBetaaldRtgTestaccount(TMP, mail); await goed('/api/onboarding/paspoort', { nummer: 'NX' + u.slice(1), vervaldatum: '2032-01-01', nationaliteit: 'Nederlandse', geboortedatum: '1990-05-05' }, lid);
    const ops = await inlog('LUCHT'), balie = await inlog('KIKUNOI');
    const weg = async (nummer, d) => { const id = (await goed('/api/lucht/vlucht/maak', { nummer, soort: 'vertrek', bestemming: 'Ibiza', datum: dag(d), tijd: '10:00' }, ops)).vlucht.id; await goed('/api/lucht/verkoop/zet', { id, stoelen: 20, prijs: 10000, aankomst: { label: 'Aeroport Ibiza', lat: 38.873, lng: 1.373, minuten: 120 } }, ops); return id; };
    const a = await weg('RT851', 10), b = await weg('RT852', 11), c = await weg('RT853', 13), bord = (await goed('/api/member/vluchten/bord', {}, lid)).vluchten.find(v => v.id === a).verkoop;
    const order = (await goed('/api/member/vluchten/order/maak', { id: a, aantal: 1, prijs: bord.prijs, kenmerk: bord.kenmerk, idem: 'b' }, lid)).order.id, tafels = async () => (await goed('/api/reserveringen/mijn', {}, lid)).reserveringen;
    const wijzig = async (vluchtId, idem) => { const w = { id: order, soort: 'verplaats', vluchtId }, p = (await goed('/api/member/vluchten/order/voorstel', w, lid)).voorstel, r = await goed('/api/member/vluchten/order/wijzig', Object.assign({ versie: p.versie, verschil: p.verschil, kenmerk: p.kenmerk, bijkomend: p.gevolgen.bijkomend, idem, vervang: p.gevolgen.regels.filter(x => x.vervang).map(x => x.vervang) }, w), lid); return Object.assign(r, { zin: p.gevolgen.regels.filter(x => x.soort === 'reservering').map(x => x.uitleg).join() }); };
    const eet = async (d, meer) => (await goed('/api/reserveer', Object.assign({ supplierCode: 'KIKUNOI', datum: dag(d), tijd: '20:00', personen: 2 }, meer), lid)).reservering.id, anders = id => goed('/api/supplier/reservering/tegenvoorstel', { id, tijd: '21:30', geldigMin: 600 }, balie), stand = async () => (await tafels()).map(r => [nr(r.datum), r.tijd, r.status]).sort();
    await goed('/api/supplier/reservering/beslis', { id: await eet(10), action: 'bevestig' }, balie);
    /* een dag later; de zaak kan die dag alleen om half tien */
    await wijzig(b, 'w1'); const loopt = (await tafels()).find(r => r.status === 'aangevraagd').id; await anders(loopt);
    const tafel = (await goed('/api/member/reisoverzicht', {}, lid)).reizen.find(r => r.orderId === order).diensten.filter(d => d.soort === 'tafel').map(d => [nr(d.datum), d.signaal, d.stand]); assert.deepEqual(tafel, [[10, 'let-op', 'bevestigd'], [11, 'wacht', 'de zaak stelt deze tijd voor']], 'op de tiende bent u er nog niet');
    /* terug naar de eerste vlucht: de eerste tafel past weer, en een laat ja boekt er geen tweede bij */
    const terug = await wijzig(a, 'w2'); assert.match(terug.zin, /eerdere boeking past weer/); assert.equal(terug.vervangen.hersteld.length, 1); assert.deepEqual(await stand(), [[10, '20:00', 'bevestigd'], [11, '21:30', 'geannuleerd']]);
    assert.equal((await post('/api/reservering/tegenvoorstel', { id: loopt, akkoord: true }, lid)).status, 409); assert.deepEqual((await stand())[0], [10, '20:00', 'bevestigd']);
    /* of juist door naar een derde vlucht: RTG vraagt voor die dag opnieuw */
    await wijzig(b, 'w3'); await anders((await tafels()).find(r => r.status === 'aangevraagd').id); const derde = await wijzig(c, 'w4'); assert.equal(derde.vervangen.gevraagd.length, 1); assert.deepEqual((await stand()).filter(r => r[2] !== 'geannuleerd'), [[10, '20:00', 'bevestigd'], [13, '20:00', 'aangevraagd']]);
    /* een andere tijd niet aannemen is gratis, ook door gewoon te annuleren */
    const direct = await eet(16, { perDirect: true }); await anders(direct); const los = await goed('/api/reservering/annuleer', { id: direct }, lid); assert.equal(los.boeteCenten, 0);
    /* wist het lid zijn account, dan trekt RTG in wat het nog voor hem vroeg: na een nee van de zaak vraagt het nergens anders */
    await goed('/api/verblijf', { supplierCode: 'HOSHI', roomId: 'r1', aankomst: dag(13), vertrek: dag(15), personen: 2 }, lid); assert.equal((await wijzig(b, 'w5')).vervangen.gevraagd.length, 1, 'de kamer; de tafel waar RTG al om vroeg past nog');
    const open = [(await tafels()).find(r => r.status === 'aangevraagd').id, (await goed('/api/verblijf/mijn', {}, lid)).verblijven.find(v => v.aankomst === dag(11)).id], huis = await inlog('HOSHI'); await goed('/api/privacy/delete', {}, lid);
    for (const r of [await post('/api/supplier/reservering/beslis', { id: open[0], action: 'weiger' }, balie), await post('/api/supplier/verblijf/beslis', { id: open[1], actie: 'weiger' }, huis)]) { assert.equal(r.status, 409); assert.match(r.body.error, /is al geannuleerd/); }
  } finally { stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); }
});
